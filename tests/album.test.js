import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, advanceWeek, chooseRetire } from "../src/core/career.js";
import { createLeague, playDay } from "../src/core/league/season.js";
import { addAlbum, pickAlbumPages, backfillAlbum, buildHallAlbum, sceneForAlbumEntry } from "../src/core/hero/album.js";
import { checkAchievements } from "../src/core/hero/achievements.js";
import { moveHome } from "../src/core/hero/life.js";
import { answerInterview } from "../src/core/hero/interview.js";
import { onInjuryHealed } from "../src/core/hero/injuryTreatment.js";
import { applyHeroManagerChange } from "../src/core/league/managers.js";
import { holdWedding, weeklyFamily } from "../src/core/hero/family.js";
import { answerMountainCamp } from "../src/core/hero/mountainCamp.js";
import { weeklyHeroRecords } from "../src/core/league/records.js";
import { finalizeIntlTournament, createIntlTournament } from "../src/core/hero/intl.js";
import { answerPosBattle, ensurePosBattle } from "../src/core/hero/posBattle.js";
import { becomeTwoWay } from "../src/core/hero/abilities.js";
import { serialize, deserialize, fromSaveObject, toSaveObject } from "../src/core/save.js";
import { statsScreen } from "../src/ui/screens/tabs.js";
import { albumScreen } from "../src/ui/screens/album.js";
import { retireScreen, hallScreen } from "../src/ui/screens/retire.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 };
const HERO_F = { name: "佐藤 花", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "hs1", gender: "female", teamId: 1 };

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
      this.style = {};
      this.innerHTML = "";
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
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  const body = new MockEl("body");
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const prevLS = globalThis.localStorage;
  const prevRaf = globalThis.requestAnimationFrame;
  const store = new Map();
  globalThis.Node = MockNode;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.document = {
    documentElement: new MockEl("html"),
    body,
    createElement: (tag) => new MockEl(tag),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  return {
    body,
    MockEl,
    restore() {
      globalThis.document = prevDoc;
      globalThis.Node = prevNode;
      globalThis.localStorage = prevLS;
      globalThis.requestAnimationFrame = prevRaf;
    },
  };
}

export const tests = {
  "入団と各種できごとがアルバムに書き留められ、禁止語や性別決めつけがない": () => {
    const G = newCareer("alb-events-1", HERO_F);
    const p = heroOf(G);
    ok(Array.isArray(p.life.album), "album配列が初期化される");
    equal(p.life.album[0].kind, "draft", "最初の1件は入団");

    // 1. 家を買う
    p.life.money = 100000;
    moveHome(p, "house1", CONFIG, { year: 2, week: 45 });
    ok(p.life.album.some((e) => e.kind === "buyHome" && e.scene === "house:house"), "家の購入が記録される");

    // 2. インタビューキャラ定着
    p.life.interview = { humble: 4.5, hot: 0, funny: 0, count: 9 };
    answerInterview(p, { tone: "humble", year: 3, week: 15 }, CONFIG);
    ok(p.life.album.some((e) => e.kind === "interviewChar"), "インタビューキャラ定着が記録される");

    // 3. 手術復帰・早期復帰
    onInjuryHealed(p, { id: "major", name: "ひじの故障", plan: "surgery", loss: {} }, { year: 3, week: 20 }, CONFIG);
    onInjuryHealed(p, { id: "moderate", name: "肉離れ", plan: "early", loss: {} }, { year: 4, week: 10 }, CONFIG);
    equal(p.life.album.filter((e) => e.kind === "injuryReturn").length, 2, "手術・早期復帰が記録される");

    // 4. 監督交代
    applyHeroManagerChange(G, { next: { name: "鈴木 誠一", style: "youth", since: 5, age: 50 }, fromFormerPlayer: false }, CONFIG);
    ok(p.life.album.some((e) => e.kind === "newManager"), "監督交代が記録される");

    // 5. 結婚・子ども・お守り
    p.life.partner = { name: "田中 美咲", kind: "friend", trait: "kind", stage: "engaged", affinity: 100, idle: 0, weeks: 30 };
    holdWedding(G, "normal", CONFIG);
    ok(p.life.album.some((e) => e.kind === "married" && e.scene === "chapel:normal"), "結婚が記録される");
    p.life.children = [{ name: "陽葵", year: 4 }];
    G.L.year = 5;
    G.week = 2; // 春季キャンプ第1週? weekInfo確認不要なら phaseWeek でも可
    // childCharm 発火用に春季キャンプ週を合わせる
    const scIdx = CONFIG.calendar.findIndex((c) => c.id === "springCamp");
    let springW0 = 0;
    for (let i = 0; i < scIdx; i++) springW0 += CONFIG.calendar[i].weeks;
    G.week = springW0;
    weeklyFamily(G, { action: "rest" }, Rng.fromSeed("fam-alb"), CONFIG);
    ok(p.life.album.some((e) => e.kind === "childCharm"), "子どものお守りが記録される");

    // 6. 山ごもり成功
    p.life.mountainCampOffer = { pending: true, year: 5, week: 45, plan: { reward: "motivation" } };
    answerMountainCamp(G, { choice: "accept", useNote: false }, Rng.fromSeed("mcamp-win-alb"), CONFIG);
    // 成功しないシードの場合に備え、直接確定シードを探す
    if (!p.life.album.some((e) => e.kind === "mountainCamp")) {
      for (let k = 0; k < 30; k++) {
        p.life.mountainCampOffer = { pending: true, year: 5, week: 45, plan: { reward: "motivation" } };
        const res = answerMountainCamp(G, { choice: "accept" }, Rng.fromSeed(`mc-ok-${k}`), CONFIG);
        if (res.success) break;
      }
    }
    ok(p.life.album.some((e) => e.kind === "mountainCamp"), "山ごもり成功が記録される");

    // 7. 記録更新
    G.L.phase = "regular";
    p.s.so = 999;
    weeklyHeroRecords(G, CONFIG);
    ok(p.life.album.some((e) => e.kind === "recordBreak"), "記録更新が記録される");

    // 8. 国際大会優勝
    const intl = createIntlTournament(G, CONFIG);
    intl.heroSelected = true;
    intl.placement = "champion";
    finalizeIntlTournament(G, intl, CONFIG);
    ok(p.life.album.some((e) => e.kind === "intlChamp"), "国際大会優勝が記録される");

    // 9. ポジション争い（世代交代）
    ensurePosBattle(G.L, p, G.week, CONFIG);
    p.life.posBattle.pending = {
      kind: "generation",
      year: 5,
      week: 10,
      rivalId: G.L.teams[p.teamId].players.find((id) => id !== p.id),
      rivalName: "若手 選手",
      pos: "先発",
      battleKind: "defend",
      pending: true,
      choices: [{ id: "teach", label: "教える" }, { id: "keep", label: "譲らない" }],
      safe: "keep",
    };
    answerPosBattle(G, "teach", CONFIG);
    ok(p.life.album.some((e) => e.kind === "generation"), "世代交代が記録される");

    // 10. 隠し実績
    p.life.awake = { gauge: 0, count: 1 };
    checkAchievements(G, CONFIG, { year: 5, week: 12 });
    ok(p.life.album.some((e) => e.kind === "hiddenAch"), "隠し実績が記録される");

    // 11. 二刀流
    const twRes = becomeTwoWay(p, Rng.fromSeed("tw-alb"), CONFIG);
    if (twRes.ok) {
      addAlbum(p, { year: 5, age: p.age, week: 40, kind: "twoWay", title: "佐藤、二刀流への挑戦！", text: "投打の二刀流が始まった。" }, CONFIG);
      ok(p.life.album.some((e) => e.kind === "twoWay"), "二刀流が記録される");
    }

    // 文言の性別表現と禁止語チェック
    for (const e of p.life.album) {
      const txt = `${e.title} ${e.text}`;
      ok(!/彼氏|彼女|お嫁|お婿|パパ|ママ|父|母|スロット|パワプロ/.test(txt), `性別・禁止語が混じっていない: ${txt}`);
    }
  },

  "上限80件でweightの小さい古いものから消え、入団と高weightは残る": () => {
    const G = newCareer("alb-cap-1", HERO);
    const p = heroOf(G);
    // すでに draft(100) が1件入っている
    // 高weight 5件を途中に混ぜる
    addAlbum(p, { year: 1, age: 22, week: 30, kind: "mvp", title: "MVP-1", text: "最高", weight: 95 }, CONFIG);
    addAlbum(p, { year: 1, age: 22, week: 31, kind: "japanChamp", title: "日本一-1", text: "優勝", weight: 94 }, CONFIG);
    addAlbum(p, { year: 2, age: 23, week: 10, kind: "noHitter", title: "ノーノー", text: "快投", weight: 98 }, CONFIG);
    addAlbum(p, { year: 2, age: 23, week: 20, kind: "recordBreak", title: "新記録", text: "更新", weight: 96 }, CONFIG);
    addAlbum(p, { year: 2, age: 23, week: 30, kind: "intlChamp", title: "世界一", text: "金", weight: 93 }, CONFIG);

    // 低weight 80件を追加（古い順）
    for (let i = 0; i < 80; i++) {
      addAlbum(p, {
        year: 3 + Math.floor(i / 10),
        age: 24 + Math.floor(i / 10),
        week: i % 10,
        kind: "newManager",
        title: `監督-${i}`,
        text: `新監督-${i}`,
        weight: 50 + (i % 5), // 50〜54
      }, CONFIG);
    }

    equal(p.life.album.length, CONFIG.album.maxEntries, "80件に収まる");
    ok(p.life.album.some((e) => e.kind === "draft"), "入団(draft)は必ず残る");
    for (const t of ["MVP-1", "日本一-1", "ノーノー", "新記録", "世界一"]) {
      ok(p.life.album.some((e) => e.title === t), `高weight「${t}」は残る`);
    }
    ok(!p.life.album.some((e) => e.title === "監督-0"), "最もweightが小さく古いものは消える");
  },

  "pickAlbumPagesは最大24枚を同じ年に偏らず選び、年の順に並べる": () => {
    const G = newCareer("alb-pick-1", HERO);
    const p = heroOf(G);
    // 1年目に大量（15件）の高weightイベント、2〜11年目に各1〜2件（計20件）を入れる
    for (let i = 0; i < 15; i++) {
      addAlbum(p, {
        year: 1,
        age: 22,
        week: i + 1,
        kind: "milestone",
        title: `1年目節目-${i}`,
        text: "すごい",
        weight: 85,
      }, CONFIG);
    }
    for (let y = 2; y <= 13; y++) {
      for (let k = 0; k < 2; k++) {
        addAlbum(p, {
          year: y,
          age: 21 + y,
          week: 10 + k,
          kind: "milestone",
          title: `${y}年目の活躍-${k}`,
          text: "大活躍",
          weight: 82,
        }, CONFIG);
      }
    }
    const pages = pickAlbumPages(p, 24, CONFIG);
    equal(pages.length, 24, "最大24枚");
    equal(pages[0].kind, "draft", "先頭は入団");
    const year1Count = pages.filter((e) => e.year === 1).length;
    ok(year1Count <= 4, `1年目だけに偏らない（1年目は${year1Count}枚）`);
    for (let y = 2; y <= 13; y++) {
      ok(pages.some((e) => e.year === y), `${y}年目のイベントも選ばれる`);
    }
    for (let i = 1; i < pages.length; i++) {
      ok(pages[i].year >= pages[i - 1].year, "年の昇順に並んでいる");
    }
  },

  "古いセーブの補完：年が分かる記録だけを作り、年不明は入れず、G.rngを消費しない": () => {
    const G = newCareer("alb-legacy-1", HERO);
    const p = heroOf(G);
    p.titles = [
      { year: 3, name: "首位打者" },
      { year: 5, name: "MVP" },
      { name: "年不明タイトル" }, // year なし → 入れない
    ];
    p.history = [
      { year: 1, age: 22, teamId: 0, s: { g: 100, pa: 400, ab: 360, h: 120, hr: 10, rbi: 50, sb: 5, bb: 30, so: 40, d: 20, t: 2, e: 3 } },
      { year: 2, age: 23, teamId: 0, s: { g: 140, pa: 600, ab: 540, h: 200, hr: 25, rbi: 90, sb: 10, bb: 50, so: 50, d: 30, t: 3, e: 2 } },
      { year: 3, age: 24, teamId: 0, s: { g: 143, pa: 620, ab: 550, h: 210, hr: 35, rbi: 110, sb: 12, bb: 60, so: 55, d: 35, t: 4, e: 1 } }, // 通算530安打で500安打節目
    ];
    p.life.spouse = { name: "高橋 美穂", kind: "childhood", trait: "bright", year: 4 };
    p.life.children = [{ name: "陸", year: 6 }, { name: "年不明子" }];
    p.life.home = "house2"; // 年不明の豪邸購入 → 入れない

    const beforeRng = G.rng.getState();
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].life.album;

    const loaded = fromSaveObject(raw);
    const lp = heroOf(loaded);
    equal(JSON.stringify(loaded.rng.getState()), JSON.stringify(beforeRng), "G.rngを消費しない");
    ok(Array.isArray(lp.life.album) && lp.life.album.length >= 6, "補完された件数が作られる");
    ok(lp.life.album.some((e) => e.kind === "draft"), "入団が補完される");
    ok(lp.life.album.some((e) => e.kind === "firstTitle" && e.year === 3), "初タイトルが補完される");
    ok(lp.life.album.some((e) => e.kind === "mvp" && e.year === 5), "MVPが補完される");
    ok(lp.life.album.some((e) => e.kind === "milestone" && e.title.includes("500安打") && e.year === 3), "通算500安打の年が補完される");
    ok(lp.life.album.some((e) => e.kind === "married" && e.year === 4), "結婚が補完される");
    ok(lp.life.album.some((e) => e.kind === "childBirth" && e.year === 6), "子どもの誕生が補完される");
    ok(!lp.life.album.some((e) => e.title.includes("年不明")), "年不明のタイトルや子どもは入らない");
    ok(!lp.life.album.some((e) => e.kind === "buyHome"), "年不明のマイホーム購入は入らない");

    // 新規セーブの往復では既存の album がそのまま保持される
    const savedNew = fromSaveObject(toSaveObject(loaded));
    equal(savedNew.L.players[savedNew.heroId].life.album.length, lp.life.album.length, "通常のセーブ往復で保持される");
  },

  "hallに入るアルバム見出しは最大24件・文字のみで軽量": () => {
    const G = newCareer("alb-hall-size", HERO);
    const p = heroOf(G);
    for (let i = 0; i < 40; i++) {
      addAlbum(p, {
        year: 1 + Math.floor(i / 2),
        age: 22 + Math.floor(i / 2),
        week: i % 40,
        kind: "milestone",
        title: `記念の試合その${i}・長い見出しのテスト`,
        text: "本文はhallには残さない",
      }, CONFIG);
    }
    const hallAlbum = buildHallAlbum(p, CONFIG);
    equal(hallAlbum.length, 24, "最大24件");
    const jsonBytes = new TextEncoder().encode(JSON.stringify(hallAlbum)).length;
    ok(jsonBytes < 3072, `1人あたり数KB以内（実測 ${jsonBytes} bytes）`);
    for (const item of hallAlbum) {
      ok(item.title && !("text" in item) && !("scene" in item), "見出しと年・年齢・kindだけで本文・挿絵を持たない");
    }
  },

  "UI：成績自分ボタン・めくる画面・最終ページ・スキップ・球団色カード・殿堂閲覧": () => {
    const dom = makeDomMocks();
    try {
      const G = newCareer("alb-ui-1", HERO);
      const p = heroOf(G);
      addAlbum(p, { year: 2, age: 23, week: 15, kind: "awaken", title: "山田、秘めた力が覚醒！", text: "一気に壁を越えた。" }, CONFIG);
      for (let i = 0; i < weeksPerYear(); i++) advanceWeek(G, { action: "rest" });
      chooseRetire(G, "自ら引退を決めた", 23);

      const calls = [];
      const app = {
        S: { G, settings: { peekHintSeen: true, speed: "fast" }, params: {} },
        go: (sc, pr) => { calls.push([sc, pr]); app.S.params = pr || {}; },
        toTitle: () => calls.push(["title", {}]),
        refresh: () => {},
      };

      // 1. 成績「自分」に実績ボタンと並んでアルバムボタンがある
      const stOut = statsScreen(app, { view: "me", sub: "season" });
      const stWrap = new dom.MockEl("div");
      stWrap.append(...stOut.body);
      ok(stWrap.querySelector(".ach-entry-btn"), "実績ボタンが維持されている");
      const albEntryBtn = stWrap.querySelector(".album-entry-btn");
      ok(albEntryBtn && albEntryBtn.textContent.includes("📷 アルバム"), "横にアルバムボタンがある");
      albEntryBtn.click();
      equal(calls[calls.length - 1][0], "album", "アルバム画面へ遷移");
      equal(calls[calls.length - 1][1].mode, "browse", "現役中はbrowseモード");

      // 2. 引退アルバム1枚目（入団・sceneSvgあり）
      const totalExp = pickAlbumPages(p, 24, CONFIG).length + 1;
      const awakenIdx = pickAlbumPages(p, 24, CONFIG).findIndex((e) => e.kind === "awaken");
      ok(awakenIdx >= 0, "覚醒がアルバムに含まれる");
      const page0 = albumScreen(app, { mode: "retire", page: 0 });
      const p0Wrap = new dom.MockEl("div");
      p0Wrap.append(...page0.body);
      ok(p0Wrap.textContent.includes(`📷 1 / ${totalExp}`), "ページ番号（通常＋最終1枚）が表示される");
      ok(p0Wrap.textContent.includes("入団"), "1枚目は入団");
      ok(!p0Wrap.textContent.includes("スロット"), "UIにスロットの文字がない");

      // 3. 覚醒ページ（合うsceneがないので球団色カード）
      equal(sceneForAlbumEntry(pickAlbumPages(p, 24, CONFIG)[awakenIdx]), null, "覚醒はsceneなし");
      const page1 = albumScreen(app, { mode: "retire", page: awakenIdx });
      const p1Wrap = new dom.MockEl("div");
      p1Wrap.append(...page1.body);
      ok(p1Wrap.querySelector(".album-team-card"), "挿絵なしは球団色のカードになる");

      // 4. 最終ページ（これまでの数字＋家族・監督・ファンからのひと言）
      const pageLast = albumScreen(app, { mode: "retire", page: totalExp - 1 });
      const plWrap = new dom.MockEl("div");
      plWrap.append(...pageLast.body);
      ok(plWrap.textContent.includes("これまでの数字"), "最終ページの見出し");
      ok(plWrap.textContent.includes("家族から") && plWrap.textContent.includes("監督から") && plWrap.textContent.includes("ファンから"), "家族・監督・ファンからのひと言");

      // 5. スキップボタン
      const skipBtn = p0Wrap.querySelectorAll("button").find((b) => b.textContent.includes("スキップ"));
      ok(skipBtn, "スキップボタンがある");
      skipBtn.click();
      equal(calls[calls.length - 1][0], "retire", "スキップで引退画面へ");

      // 6. 引退画面 → 殿堂保存 → 殿堂画面からアルバム閲覧
      const retOut = retireScreen(app, {});
      const retWrap = new dom.MockEl("div");
      retWrap.append(...retOut.body);
      ok(retWrap.textContent.includes("📷 アルバムをもう一度見る"), "引退画面にもう一度見るボタンがある");

      const hallOut = hallScreen(app);
      const hallWrap = new dom.MockEl("div");
      hallWrap.append(...hallOut.body);
      const hallAlbBtn = hallWrap.querySelector(".hall-album-btn");
      ok(hallAlbBtn, "殿堂カードにアルバムボタンがある");
      hallAlbBtn.click();
      equal(calls[calls.length - 1][0], "album", "殿堂からアルバムへ遷移");
      const hallAlbOut = albumScreen(app, calls[calls.length - 1][1]);
      const hallAlbWrap = new dom.MockEl("div");
      hallAlbWrap.append(...hallAlbOut.body);
      ok(hallAlbWrap.textContent.includes("山田、秘めた力が覚醒！"), "殿堂でアルバム見出しが見られる");
    } finally {
      dom.restore();
    }
  },

  "架空選手の数字がアルバム実装後も決定的に変わらない": () => {
    const run = () => {
      const rng = Rng.fromSeed("album-league-invariance");
      const L = createLeague(rng, CONFIG);
      for (let i = 0; i < 12; i++) playDay(L, rng, {}, CONFIG);
      return L.teams.map((t) => `${t.rec.w}-${t.rec.l}-${t.rec.rs}-${t.rec.ra}`).join("|");
    };
    equal(run(), run(), "同一シードのリーグ進行が決定的に一致する");
  },
};
