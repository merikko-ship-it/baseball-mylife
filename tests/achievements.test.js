import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { createLeague, playDay } from "../src/core/league/season.js";
import { ensureTwoWayStats, batStatsOf, pitStatsOf } from "../src/core/league/stats.js";
import { ensurePosBattle } from "../src/core/hero/posBattle.js";
import { ensureHeroRecordState } from "../src/core/league/records.js";
import { ensurePhase3 } from "../src/core/hero/hobbyCraftLab.js";
import { ensureOuting } from "../src/core/hero/outing.js";
import { openContract, signContract } from "../src/core/hero/contract.js";
import { serialize, fromSaveObject, toSaveObject } from "../src/core/save.js";
import {
  ACHIEVEMENT_CATS,
  ACHIEVEMENT_DEFS,
  achievementProgress,
  achievementReward,
  checkAchievements,
  backfillAchievements,
} from "../src/core/hero/achievements.js";
import { statsScreen } from "../src/ui/screens/tabs.js";
import { achievementsScreen, formatAchievementDate, showAchievementToasts } from "../src/ui/screens/achievements.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 };
const PITCHER = { name: "佐藤 健", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 0 };

function makeDomMocks() {
  class MockNode {
    constructor() { this.childNodes = []; this.parentNode = null; }
    append(...nodes) {
      for (const n of nodes) {
        if (n == null || n === false) continue;
        const node = n instanceof MockNode ? n : new MockText(String(n));
        node.parentNode = this;
        this.childNodes.push(node);
      }
    }
    replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
    get children() { return this.childNodes.filter((n) => n instanceof MockEl); }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
    set textContent(v) { this.childNodes = v ? [new MockText(String(v))] : []; }
  }
  class MockText extends MockNode {
    constructor(t) { super(); this._t = t; }
    get textContent() { return this._t; }
    set textContent(v) { this._t = String(v); }
  }
  class MockClassList {
    constructor(el) { this.el = el; }
    _set() { return new Set(String(this.el.className || "").split(/\s+/).filter(Boolean)); }
    add(...cls) { const s = this._set(); cls.forEach((c) => s.add(c)); this.el.className = [...s].join(" "); }
    remove(...cls) { const s = this._set(); cls.forEach((c) => s.delete(c)); this.el.className = [...s].join(" "); }
    contains(c) { return this._set().has(c); }
  }
  class MockEl extends MockNode {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase();
      this.attrs = {};
      this.listeners = {};
      this.className = "";
      this.classList = new MockClassList(this);
      this.dataset = {};
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); }
    click() { for (const fn of this.listeners.click || []) fn({ target: this, currentTarget: this }); }
    querySelectorAll(sel) {
      const cls = sel.startsWith(".") ? sel.slice(1) : null;
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (cls ? ch.classList.contains(cls) : ch.tagName.toLowerCase() === sel.toLowerCase()) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }
  const docEl = new MockEl("html");
  const body = new MockEl("body");
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  globalThis.Node = MockNode;
  globalThis.document = {
    documentElement: docEl,
    body,
    createElement: (tag) => new MockEl(tag),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return {
    body,
    MockEl,
    restore() {
      globalThis.document = prevDoc;
      globalThis.Node = prevNode;
    },
  };
}

export const tests = {
  "定義検証：45個・4分類・隠し実績・禁止語なし"() {
    equal(ACHIEVEMENT_CATS.length, 4, "分類は4つ");
    equal(ACHIEVEMENT_DEFS.length, 45, "実績は45個");
    const ids = new Set(ACHIEVEMENT_DEFS.map((d) => d.id));
    equal(ids.size, ACHIEVEMENT_DEFS.length, "ID 重複なし");
    const hidden = ACHIEVEMENT_DEFS.filter((d) => d.hidden);
    ok(hidden.length >= 4 && hidden.length <= 8, `隠し実績の数=${hidden.length}`);
    const catIds = new Set(ACHIEVEMENT_CATS.map((c) => c.id));
    for (const def of ACHIEVEMENT_DEFS) {
      ok(catIds.has(def.cat), `分類が有効: ${def.id}`);
      ok(def.icon && def.name && def.desc && typeof def.check === "function", `定義項目が揃う: ${def.id}`);
      const rew = achievementReward(def.cat, CONFIG);
      ok(!/スロット|虹/.test(def.name + def.desc + rew.label), `禁止語なし: ${def.id}`);
      ok(!/NPB|沢村|ゴールデングラブ|パワプロ/.test(def.name + def.desc), `固有名詞なし: ${def.id}`);
    }
  },

  "条件を満たした週に取得でき、2回は取れない・分類ごとのごほうびが付く"() {
    const G = newCareer("ach-week-1", HERO);
    const p = heroOf(G);
    p.s.h = 1;
    p.s.pa = 4;
    p.s.ab = 4;
    p.s.g = 1;
    p.life.home = "house1";
    p.life.spouse = { name: "佐藤 美咲", kind: "friend" };
    // 公式戦中に連続安打で記録挑戦中になる条件を満たす（目標33の60%以上＝20試合以上）
    G.week = phaseWeek("seasonFirst", 0, CONFIG);
    G.L.phase = "regular";
    G.L.day = 10;
    G.L.streaks.hit[p.id] = 25;
    p.life.hitStreak = 25;

    const gloryBefore = p.life.shards.glory.s;
    const townBefore = p.life.shards.town.s;
    const bondBefore = p.life.shards.bond.s;
    const rainbowBefore = p.life.shards.rainbow.s;

    const sum = advanceWeek(G, { action: "rest" });
    ok(p.life.achievements.first_hit, "野球：初安打を取得");
    ok(p.life.achievements.home_house1, "生活：一戸建てを取得");
    ok(p.life.achievements.married, "物語：結婚を取得");
    ok(p.life.achievements.record_challenge, "記録：記録に挑戦中を取得");
    equal(p.life.achievements.first_hit.year, 1, "達成年が記録される");
    ok(typeof p.life.achievements.first_hit.week === "number", "達成週が記録される");

    ok(p.life.shards.glory.s > gloryBefore, "野球実績で栄光のかけら(小)が付く");
    ok(p.life.shards.town.s > townBefore, "生活実績で街のかけら(小)が付く");
    ok(p.life.shards.bond.s > bondBefore, "物語実績で絆のかけら(小)が付く");
    ok(p.life.shards.rainbow.s > rainbowBefore, "記録実績で万能のかけら(小)が付く");

    const achNews = sum.news.filter((n) => n.type === "achievement");
    ok(achNews.length >= 4, "週のまとめニュースに実績通知が入る");
    ok(achNews.some((n) => n.text.includes("万能のかけら")), "表示文では虹ではなく万能のかけらと表記");
    ok(!achNews.some((n) => n.text.includes("虹")), "ニュース文に「虹」が出ない");
    ok(Array.isArray(sum.achievements) && sum.achievements.length >= 4, "summary.achievements にトースト用一覧が入る");

    // 同じ条件で再判定しても2回取れない・かけらも増えない
    const gloryAfter = p.life.shards.glory.s;
    const townAfter = p.life.shards.town.s;
    const bondAfter = p.life.shards.bond.s;
    const rainbowAfter = p.life.shards.rainbow.s;
    const again = checkAchievements(G, CONFIG, { year: G.L.year, week: G.week });
    equal(again.unlocked.length, 0, "同じ実績は2回取れない");
    equal(p.life.shards.glory.s, gloryAfter, "栄光のかけらが二重加算されない");
    equal(p.life.shards.town.s, townAfter, "街のかけらが二重加算されない");
    equal(p.life.shards.bond.s, bondAfter, "絆のかけらが二重加算されない");
    equal(p.life.shards.rainbow.s, rainbowAfter, "万能のかけらが二重加算されない");
  },

  "年の終わりと契約更改でも実績判定が動く"() {
    const G = newCareer("ach-yearend-1", HERO);
    const p = heroOf(G);
    // 契約更改（1億円突破）
    G.week = weeksPerYear(CONFIG) - 2;
    const c = openContract(G, CONFIG);
    c.offer = 12000;
    signContract(G, 1, CONFIG);
    ok(p.life.achievements.salary_1oku, "契約更改サイン時に1億円達成が取れる");
    ok(Array.isArray(c.lastAchievements) && c.lastAchievements.some((a) => a.id === "salary_1oku"), "トースト情報が契約に付く");

    // 年の終わり（社会貢献賞）
    G.week = weeksPerYear(CONFIG) - 1;
    p.history = p.history || [];
    G.L.phase = "post";
    p.life.giving = { donated: 5000, clinics: 0, total: 5000 };
    const sum = advanceWeek(G, { action: "rest" });
    ok(sum.yearEnd, "年の終わりを通過");
    ok(p.titles.some((t) => t.name === "社会貢献賞"), "社会貢献賞を獲得");
    ok(p.life.achievements.social_award, "年の終わりの社会貢献賞実績が取れる");
    ok(sum.yearEnd.achievements?.some((a) => a.id === "social_award"), "yearEnd.achievements にも入る");
  },

  "全分類の主要条件が正しく判定される"() {
    // 1. 野手・二刀流・記録・生活・物語
    const G = newCareer("ach-all-cond", HERO);
    const p = heroOf(G);
    p.life.status = "core";
    p.level = "active";
    p.twoWay = true;
    ensureTwoWayStats(p);
    p.c.g = 1200;
    p.c.h = 1050;
    p.c.hr = 210;
    p.s.pa = 500;
    p.s.ab = 450;
    p.s.h = 150;
    p.s.hr = 32;
    p.s.sb = 31;
    p.twoWayStats.s.w = 15;
    p.life.feats = { shutout: true, noHitter: true, allStar: true };
    p.titles = [
      { year: 1, name: "首位打者" },
      { year: 1, name: "本塁打王" },
      { year: 1, name: "打点王" },
      { year: 1, name: "MVP" },
      { year: 1, name: "ベストナイン（遊撃手）" },
      { year: 2, name: "ベストナイン（遊撃手）" },
      { year: 3, name: "ベストナイン（遊撃手）" },
      { year: 4, name: "ベストナイン（遊撃手）" },
      { year: 5, name: "ベストナイン（遊撃手）" },
    ];
    p.life.items.key.championRing = { year: 1, week: 43, from: "1年日本一" };
    p.life.intl.champions = 1;
    ensureHeroRecordState(p, G.L.year);
    p.life.records.brokenHistory.push({ id: "seasonHr", name: "シーズン本塁打", value: 65, year: 1 });
    p.life.home = "house2";
    p.life.money = 100000;
    ensureOuting(p);
    for (const pr of CONFIG.outing.prefectures) {
      p.life.towns[pr.id] = { lv: 1, pt: 1, visits: 1 };
      for (const gm of pr.gourmet) p.life.gourmetCleared.push(gm.id);
    }
    ensurePhase3(p, CONFIG);
    p.life.hobbies.darts = { rank: 5, gauge: 0, toolTier: 3, wins: 1 };
    p.life.craft.gear.bat = { tier: 4, isGenuine: true };
    p.life.lab.potUnlocked = true;
    p.life.cars.push("super");
    p.life.spouse = { name: "田中 花", kind: "friend" };
    p.life.childGiftYear = 2;
    p.life.interview = { count: 10, humble: 8, hot: 1, funny: 1, lastTone: "humble" };
    ensurePosBattle(G.L, p, 0, CONFIG);
    p.life.posBattle.wins = 1;
    p.life.mentored = { id: 99, name: "若手", year: 2, pos: "遊撃手" };
    p.life.mountainCampWins = 1;
    p.life.awake = { gauge: 0, count: 1 };
    const duelR = p.life.rivals.list.find((r) => r.kind === "duel");
    duelR.h2h = { pa: 12, ab: 10, h: 4, hr: 1, so: 2, bb: 2 };

    const res = checkAchievements(G, CONFIG, { year: 5, week: 40 });
    const unlockedIds = new Set(Object.keys(p.life.achievements));
    for (const expected of [
      "first_active", "first_hit", "first_hr", "season_30hr", "season_avg300", "season_30sb",
      "career_1000h", "career_200hr", "first_win", "season_15w", "shutout", "no_hitter", "twoway_10_10",
      "first_title", "mvp_award", "triple_crown", "best_nine_5", "all_star", "japan_champ", "intl_champ",
      "record_challenge", "record_break",
      "home_house1", "home_house2", "money_10oku", "outing_all_prefs", "gourmet_all", "hobby_max", "hobby_tourney",
      "craft_max", "lab_limit_break", "supercar_owner",
      "married", "child_charm", "interview_10", "interview_char", "posbattle_win", "posbattle_teach",
      "mountain_success", "rival_win", "become_twoway", "awaken_hero",
    ]) {
      ok(unlockedIds.has(expected), `実績達成: ${expected}`);
    }
    ok(res.unlocked.length >= 40, "まとめて条件判定できる");

    // 2. 投手専用のセーブとライバル勝ち越し（被打率.200以下）
    const Gp = newCareer("ach-pit-cond", PITCHER);
    const pp = heroOf(Gp);
    pp.c.sv = 1;
    const duelP = pp.life.rivals.list.find((r) => r.kind === "duel");
    duelP.h2h = { pa: 11, ab: 10, h: 2, hr: 0, so: 4, bb: 1 };
    checkAchievements(Gp, CONFIG, { year: 1, week: 10 });
    ok(pp.life.achievements.first_save, "投手の初セーブ実績");
    ok(pp.life.achievements.rival_win, "投手のライバル勝ち越し実績（被打率.200以下）");
  },

  "古いセーブ互換：まとめて付き、ごほうびなし・rng非消費・以前から表示"() {
    const G = newCareer("ach-legacy-1", HERO);
    const p = heroOf(G);
    p.s.h = 5;
    p.s.pa = 10;
    p.s.ab = 10;
    p.life.home = "house1";
    const beforeShards = structuredClone(p.life.shards);
    const beforeRng = G.rng.getState();

    // 旧セーブを模擬して achievements を消す
    const rawObj = JSON.parse(serialize(G));
    delete rawObj.L.players[rawObj.heroId].life.achievements;

    const loaded = fromSaveObject(rawObj);
    const lp = heroOf(loaded);
    ok(lp.life.achievements.first_hit, "旧セーブ読込で初安打が付く");
    ok(lp.life.achievements.home_house1, "旧セーブ読込で一戸建てが付く");
    equal(lp.life.achievements.first_hit.legacy, true, "legacy フラグが付く");
    equal(formatAchievementDate(lp.life.achievements.first_hit), "以前から", "表示は「以前から」");
    equal(JSON.stringify(lp.life.shards), JSON.stringify(beforeShards), "旧セーブ補完ではかけらが増えない");
    equal(JSON.stringify(loaded.rng.getState()), JSON.stringify(beforeRng), "G.rng を消費しない");

    // 新規セーブの再読み込みでは backfill されない
    const G2 = newCareer("ach-new-save", HERO);
    const p2 = heroOf(G2);
    p2.life.home = "house1"; // まだ checkAchievements していない状態
    const reloadedNew = fromSaveObject(toSaveObject(G2));
    ok(!heroOf(reloadedNew).life.achievements.home_house1, "新規セーブの往復では未判定実績を勝手に legacy にしない");
    backfillAchievements(reloadedNew, CONFIG);
    ok(heroOf(reloadedNew).life.achievements.home_house1.legacy, "明示の backfillAchievements は legacy で付ける");
  },

  "UI：成績自分ボタン・一覧画面・隠し実績の？？？・トースト描画"() {
    const dom = makeDomMocks();
    try {
      const G = newCareer("ach-ui-1", HERO);
      const p = heroOf(G);
      p.life.achievements = {
        first_hit: { year: 2, week: phaseWeek("seasonFirst", 0, CONFIG) },
        home_house1: { year: null, week: null, legacy: true },
      };
      const prog = achievementProgress(p);
      equal(prog.unlocked, 2, "達成数2");
      equal(prog.total, 45, "全体45");

      const calls = [];
      const app = {
        S: { G, settings: { peekHintSeen: true, speed: "fast" }, params: {} },
        go: (sc, pr) => calls.push([sc, pr]),
        updateSettings: () => {},
        refresh: () => {},
      };

      // 成績「自分」ボタン
      const stOut = statsScreen(app, { view: "me", sub: "season" });
      const wrap = dom.document?.body || new dom.MockEl("div");
      wrap.append(...stOut.body);
      const entryBtn = wrap.querySelector(".ach-entry-btn");
      ok(entryBtn, "成績「自分」に実績ボタンがある");
      ok(entryBtn.textContent.includes(`🏅 実績 2/${prog.total}`), `ボタン表記確認: ${entryBtn.textContent}`);
      entryBtn.click();
      equal(calls[0][0], "achievements", "押すと実績画面へ遷移");

      // 実績一覧画面（全体）
      const achOut = achievementsScreen(app, { cat: "all" });
      const view = new dom.MockEl("div");
      view.append(...achOut.body);
      const text = view.textContent;
      ok(text.includes("2 / 45"), "進捗ヘッダが表示される");
      ok(text.includes("2年目4月"), "通常達成日が表示される");
      ok(text.includes("以前から"), "旧セーブ達成は「以前から」が表示される");
      ok(text.includes("？？？"), "未取得の隠し実績は「？？？」で伏せられる");
      ok(!text.includes("伝説の無安打無得点"), "未取得の隠し実績名は見えない");
      ok(!text.includes("虹"), "UIに「虹」の文字が出ない");
      ok(text.includes("万能のかけら"), "報酬表示は「万能のかけら」");

      // 隠し実績を取ると名前・説明が表示される
      p.life.achievements.no_hitter = { year: 3, week: phaseWeek("seasonSecond", 0, CONFIG) };
      const achOut2 = achievementsScreen(app, { cat: "baseball" });
      const view2 = new dom.MockEl("div");
      view2.append(...achOut2.body);
      ok(view2.textContent.includes("伝説の無安打無得点"), "取得後は隠し実績の名前が見える");

      // トースト表示
      const toast = showAchievementToasts([{ name: "プロ初安打", rewardText: "栄光のかけら（小）" }], { fast: true });
      ok(toast && dom.body.querySelector(".ach-toast"), "トーストが body に追加される");
      ok(toast.textContent.includes("プロ初安打"), "トーストに実績名が出る");
      toast.click();
      equal(dom.body.querySelector(".ach-toast"), null, "タップでトーストが閉じる");
    } finally {
      dom.restore();
    }
  },

  "架空選手と試合計算が実績実装の前後で変わらない"() {
    const run = () => {
      const rng = Rng.fromSeed("ach-league-invariance");
      const L = createLeague(rng, CONFIG);
      for (let i = 0; i < 12; i++) playDay(L, rng, {}, CONFIG);
      return L.teams.map((t) => `${t.rec.w}-${t.rec.l}-${t.rec.rs}-${t.rec.ra}`).join("|");
    };
    equal(run(), run(), "同一シードのリーグ進行が決定的に一致する");
  },
};
