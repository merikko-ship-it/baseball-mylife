import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { createLeague, playDay, teamPlayers } from "../src/core/league/season.js";
import { buildLineup, positionValue, DH } from "../src/core/league/lineup.js";
import { pitchingRating } from "../src/core/league/player.js";
import { matchesRival, matchesRivalPitcher, weeklyTrust, blankLine } from "../src/core/hero/trust.js";
import { serialize, deserialize, fromSaveObject } from "../src/core/save.js";
import { weeklyIssue } from "../src/core/newspaper.js";
import { pendingTodo } from "../src/core/batch.js";
import {
  findBattleRival,
  ensurePosBattle,
  battleStanding,
  pendingPosBattle,
  answerPosBattle,
  startWeekPosBattle,
  resolvePosBattleWeek,
  weeklyPosBattle,
} from "../src/core/hero/posBattle.js";
import { homeScreen } from "../src/ui/screens/home.js";
import { posBattleBanner, posBattleCompareSheet, posBattleTodo } from "../src/ui/screens/posBattle.js";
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
    querySelector(sel) {
      const cls = sel.startsWith(".") ? sel.slice(1) : null;
      const walk = (node) => {
        for (const ch of node.children) {
          if (cls ? ch.classList.contains(cls) : ch.tagName.toLowerCase() === sel.toLowerCase()) return ch;
          const hit = walk(ch);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this);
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
    querySelector: (sel) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return () => {
    globalThis.document = prevDoc;
    globalThis.Node = prevNode;
  };
}

export const tests = {
  "相手選び：ベンチ・二軍の野手は matchesRival のスタメン（DH 含む）になる": () => {
    const G = newCareer("pb-chase-f", HERO);
    const p = heroOf(G);
    p.life.status = "bench";
    p.level = "active";
    const m1 = matchesRival(G.L, p);
    const r1 = findBattleRival(G.L, p);
    ok(m1.rival && r1 && r1.rival.id === m1.rival.id, "ベンチ時の相手が matchesRival と一致しない");
    equal(r1.kind, "chase");

    // 守備が弱く打力が高い場合、DH 枠で狙うときは DH のスタメンになる
    p.ab.contact = 88; p.ab.power = 88;
    p.ab.fielding = 20; p.ab.arm = 20;
    const others = teamPlayers(G.L, p.teamId, "active").filter((x) => x !== p && !x.injured);
    const lu = buildLineup(others, 0, CONFIG);
    const ss = lu.lineup.find((e) => e.pos === "遊撃手").p;
    ss.ab.contact = 95; ss.ab.power = 95; ss.ab.fielding = 95; ss.ab.arm = 95;
    const m2 = matchesRival(G.L, p);
    equal(m2.pos, DH);
    const r2 = findBattleRival(G.L, p);
    ok(r2 && r2.pos === DH && r2.rival.id === m2.rival.id, "DH 争いの相手が一致しない");
  },

  "相手選び：投手は先発ローテ最下位が相手になり、中継ぎ・抑えは対象外": () => {
    const G = newCareer("pb-pitcher", PITCHER);
    const p = heroOf(G);
    p.ab.stamina = 70; // 先発適性
    p.life.status = "bench";
    p.level = "active";
    const mp = matchesRivalPitcher(G.L, p);
    equal(mp.role, "sp");
    const rp = findBattleRival(G.L, p);
    ok(rp && mp.rival && rp.rival.id === mp.rival.id, "先発ローテ最下位が相手にならない");

    // 中継ぎ（抑え）は対象外
    p.ab.stamina = 30;
    p.life.pitchRole = "rp";
    equal(findBattleRival(G.L, p), null, "中継ぎが対象外になっていない");
    p.life.status = "core";
    equal(findBattleRival(G.L, p), null, "抑えが対象外になっていない");
  },

  "相手選び：スタメンで評価-8以内の控え・二軍がいれば追う相手（30歳以上は25歳以下を優先）": () => {
    const G = newCareer("pb-defend", HERO);
    const p = heroOf(G);
    p.life.status = "starter";
    p.level = "active";
    p.life.playPos = "遊撃手";
    p.age = 32;
    const heroV = positionValue(p, "遊撃手", CONFIG);

    // 同じ遊撃手の控え・二軍を探して能力を調整
    const benchPool = teamPlayers(G.L, p.teamId).filter((x) => x.role === "f" && !x.hero && !x.injured);
    for (const x of benchPool) { x.age = 28; x.ab.contact = 20; x.ab.power = 20; x.ab.fielding = 20; }
    const vet = benchPool[0];
    const young = benchPool[1];
    vet.level = "farm"; vet.pos = "遊撃手"; vet.age = 29;
    vet.ab.contact = 78; vet.ab.power = 78; vet.ab.fielding = 78;
    young.level = "farm"; young.pos = "遊撃手"; young.age = 22;
    young.ab.contact = 62; young.ab.power = 62; young.ab.fielding = 62;
    // young の評価を heroV - 5 程度に調整
    while (positionValue(young, "遊撃手", CONFIG) < heroV - 5) {
      young.ab.contact = Math.min(99, young.ab.contact + 2);
      young.ab.fielding = Math.min(99, young.ab.fielding + 2);
    }
    const r = findBattleRival(G.L, p);
    ok(r && r.kind === "defend" && r.rival.id === young.id, `30歳以上で25歳以下が優先されていない: ${r?.rival?.age}`);

    // 若手が -8 より大きく離れていればベテランが選ばれる
    young.ab.contact = 10; young.ab.power = 10; young.ab.fielding = 10;
    const rVet = findBattleRival(G.L, p);
    ok(rVet && rVet.rival.id === vet.id, "若手が圏外のときに近い控えが選ばれない");
  },

  "優勢・互角・劣勢の判定と比べるデータ": () => {
    const G = newCareer("pb-standing", HERO);
    const p = heroOf(G);
    p.life.status = "bench";
    p.level = "active";
    ensurePosBattle(G.L, p, G.week);
    const r = G.L.players[p.life.posBattle.rivalId];

    // 劣勢（能力不足・信頼不足）
    p.ab.contact = 25; p.ab.power = 25; p.ab.fielding = 25;
    p.life.trust = 35;
    const s1 = battleStanding(G.L, p, CONFIG, G.week);
    equal(s1.standing, "behind");
    equal(s1.standingLabel, "劣勢");

    // 互角（能力互角・信頼45）
    p.ab = { ...r.ab };
    p.life.trust = 45;
    const s2 = battleStanding(G.L, p, CONFIG, G.week);
    equal(s2.standing, "even");
    equal(s2.standingLabel, "互角");

    // 優勢（能力互角以上・信頼60以上）
    p.life.trust = 65;
    const s3 = battleStanding(G.L, p, CONFIG, G.week);
    equal(s3.standing, "ahead");
    equal(s3.standingLabel, "優勢");
  },

  "できごと1・2・5：相手好調・声かけ・世代交代の効果": () => {
    const G = newCareer("pb-events", HERO);
    const p = heroOf(G);
    p.age = 31;
    p.life.status = "starter";
    p.level = "active";
    const pb = ensurePosBattle(G.L, p, G.week);
    const r = teamPlayers(G.L, p.teamId).find((x) => x.role === "f" && !x.hero);
    r.age = 21;
    pb.rivalId = r.id; pb.rivalName = r.name; pb.kind = "defend"; pb.pos = "遊撃手";

    // 1. 相手が好調（居残り練習）
    const fat0 = p.life.fatigue;
    const exp0 = p.life.exp.tec;
    pb.pending = { kind: "rivalHot", year: 1, week: 1, rivalId: r.id, rivalName: r.name, pos: "遊撃手", pending: true, choices: [{ id: "extra" }, { id: "pace" }], safe: "pace" };
    const n1 = answerPosBattle(G, "extra");
    equal(n1.length, 1);
    ok(p.life.fatigue > fat0 && p.life.exp.tec > exp0, "居残り練習で疲労と経験点が増えていない");

    // 2. 声かけ（教え合う）
    const rCon0 = r.ab.contact;
    const sh0 = p.life.shards.bond.s;
    pb.pending = { kind: "talk", year: 1, week: 2, rivalId: r.id, rivalName: r.name, pos: "遊撃手", pending: true, choices: [{ id: "share" }, { id: "distance" }], safe: "distance" };
    answerPosBattle(G, "share");
    ok(r.ab.contact > rCon0, "教え合いで相手能力が上がっていない");
    equal(p.life.shards.bond.s, sh0 + CONFIG.posBattle.talk.bondShards, "絆のかけら小が増えていない");

    // 5. 世代交代（教える）
    const rFld0 = r.ab.fielding;
    const shL0 = p.life.shards.bond.l;
    pb.pending = { kind: "generation", year: 1, week: 3, rivalId: r.id, rivalName: r.name, pos: "遊撃手", pending: true, choices: [{ id: "teach" }, { id: "keep" }], safe: "keep" };
    answerPosBattle(G, "teach");
    ok(r.ab.fielding > rFld0, "世代交代で若手が伸びていない");
    equal(p.life.shards.bond.l, shL0 + CONFIG.posBattle.generation.bondShardsL, "絆のかけら大が増えていない");
    ok(p.life.mentored && p.life.mentored.id === r.id, "life.mentored に記録されていない");
  },

  "できごと3：監督の直接対決の勝ち負けで信頼が動き、週のまとめに決着文が出る": () => {
    const G = newCareer("pb-showdown", HERO);
    const p = heroOf(G);
    p.life.status = "bench";
    p.level = "active";
    G.week = phaseWeek("seasonFirst", 1);
    const pb = ensurePosBattle(G.L, p, G.week);
    const r = G.L.players[pb.rivalId];
    r.s = { ...r.s, pa: 10, ab: 10, h: 1, d: 0, t: 0, hr: 0, bb: 0 };

    // 勝ちパターン
    pb.pending = { kind: "showdown", year: G.L.year, week: G.week, rivalId: r.id, rivalName: r.name, pos: pb.pos, pending: true, choices: [{ id: "allOut" }, { id: "steady" }], safe: "steady" };
    answerPosBattle(G, "steady");
    // 相手の今週成績は 10打数1安打（OPS .200）
    r.s.pa += 10; r.s.ab += 10; r.s.h += 1;
    const trust0 = p.life.trust;
    const perfWin = { active: { ...blankLine(), pa: 12, ab: 10, h: 5, hr: 1, bb: 2 } };
    const trustObj = { delta: 0, reasons: [] };
    const winNews = resolvePosBattleWeek(G, perfWin, trustObj, { batGames: 3, pitchGames: 0 }, { games: "league" });
    ok(p.life.trust > trust0, "直接対決の勝利で信頼が上がっていない");
    ok(winNews.some((n) => n.text.includes("直接対決") && n.text.includes(r.name)), "勝利の一文がない");

    // 負けパターン
    pb.pending = { kind: "showdown", year: G.L.year, week: G.week, rivalId: r.id, rivalName: r.name, pos: pb.pos, pending: true, choices: [{ id: "allOut" }, { id: "steady" }], safe: "steady" };
    answerPosBattle(G, "steady");
    r.s.pa += 10; r.s.ab += 8; r.s.h += 5; r.s.hr += 2; r.s.bb += 2; // OPS 2.075
    const trust1 = p.life.trust;
    const perfLose = { active: { ...blankLine(), pa: 10, ab: 10, h: 1 } };
    const loseNews = resolvePosBattleWeek(G, perfLose, { delta: 0, reasons: [] }, { batGames: 3, pitchGames: 0 }, { games: "league" });
    ok(p.life.trust < trust1, "直接対決の敗戦で信頼が下がっていない");
    ok(loseNews.some((n) => n.text.includes("直接対決")), "敗戦の一文がない");
  },

  "相手がケガ（できごと4＋選び直し）・移籍・引退で相手を選び直す": () => {
    const G = newCareer("pb-reselect", HERO);
    const p = heroOf(G);
    p.life.status = "bench";
    p.level = "active";
    G.week = phaseWeek("seasonFirst", 1);
    const pb = ensurePosBattle(G.L, p, G.week);
    const r1 = G.L.players[pb.rivalId];

    // ケガ：できごと4が発火しつつ、相手は健康な別人へ切り替わる
    r1.injured = true;
    const injNews = weeklyPosBattle(G, {}, null, CONFIG, {});
    ok(injNews.some((n) => n.text.includes(r1.name) && n.text.includes("ケガ")), "ライバル負傷の知らせがない");
    const d = pendingPosBattle(p);
    ok(d && d.kind === "rivalInjury" && d.rivalId === r1.id, "できごと4が出ていない");
    equal(pendingTodo(G), "ポジション争い");
    ok(pb.rivalId !== r1.id, "ケガした相手から選び直されていない");

    // 「見舞いに行く」で親密度・やる気・新聞記事フラグ
    const mot0 = p.life.motivation;
    answerPosBattle(G, "visit");
    ok(p.life.mates[r1.id] > 0 && p.life.motivation > mot0 && p.life.paperPosBattleVisit, "見舞いの効果が反映されていない");

    // 「チャンスと思う」で信頼の上がり方＋
    pb.pending = { kind: "rivalInjury", year: G.L.year, week: G.week, rivalId: r1.id, rivalName: r1.name, pos: "遊撃手", pending: true, choices: [{ id: "chance" }, { id: "visit" }], safe: "visit" };
    answerPosBattle(G, "chance");
    const tr = { delta: 3, reasons: [] };
    const b0 = p.life.trust;
    const boostNews = resolvePosBattleWeek(G, {}, tr, { batGames: 3, pitchGames: 0 }, { games: "league" });
    ok(p.life.trust > b0 && tr.delta > 3 && boostNews.length > 0, "ケガ好機ボーナスが効いていない");

    // 移籍・引退で選び直し
    const r2 = G.L.players[pb.rivalId];
    const fromTeam = G.L.teams[p.teamId];
    const toId = (p.teamId + 1) % 12;
    fromTeam.players = fromTeam.players.filter((id) => id !== r2.id);
    G.L.teams[toId].players.push(r2.id);
    r2.teamId = toId;
    weeklyPosBattle(G, {}, null, CONFIG, {});
    ok(pb.rivalId !== r2.id, "移籍後に選び直されていない");

    const r3Id = pb.rivalId;
    fromTeam.players = fromTeam.players.filter((id) => id !== r3Id);
    delete G.L.players[r3Id];
    weeklyPosBattle(G, {}, null, CONFIG, {});
    ok(pb.rivalId !== r3Id, "引退後に選び直されていない");
  },

  "ポジションが動いたら決着のニュース・新聞が出て、次の相手を探す": () => {
    const G = newCareer("pb-settle", HERO);
    const p = heroOf(G);
    p.life.status = "bench";
    p.level = "active";
    G.week = phaseWeek("seasonFirst", 3);
    const pb = ensurePosBattle(G.L, p, 0);
    const oldRivalId = pb.rivalId;
    const oldRivalName = pb.rivalName;

    // ベンチ → スタメン（相手の能力が十分低いケースを想定して status を渡す）
    p.life.status = "starter";
    p.life.playPos = "遊撃手";
    const news = weeklyPosBattle(G, {}, null, CONFIG, { status: { from: "bench", to: "starter", reason: `${oldRivalName}からポジションを奪ってスタメンに` } });
    ok(news.some((n) => n.text.includes(oldRivalName) && n.text.includes("週間")), `決着ニュースに相手名と週数がない: ${news.map((n) => n.text)}`);
    ok(p.life.paperPosBattle && p.life.paperPosBattle.rivalName === oldRivalName, "新聞用の決着記録がない");

    const sum = { week: G.week, status: { from: "bench", to: "starter", reason: `${oldRivalName}からポジションを奪ってスタメンに` }, news, paperPosBattle: p.life.paperPosBattle };
    const iss = weeklyIssue(G, sum);
    ok(iss.sub.includes(oldRivalName) && iss.sub.includes("週間"), `新聞副題に相手名・週数がない: ${iss.sub}`);
    ok(pb.rivalId !== oldRivalId, "決着後に次の相手を探していない");
  },

  "古いセーブ互換（rng 非消費）・架空選手の試合計算不変・UI表示と禁止語チェック": () => {
    // 1. 古いセーブ互換
    const G = newCareer("pb-save", HERO);
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].life.posBattle;
    const rngState = JSON.stringify(raw.rng);
    const restored = fromSaveObject(raw);
    equal(JSON.stringify(restored.rng.getState()), rngState, "migrate で rng を消費した");
    ok(heroOf(restored).life.posBattle && heroOf(restored).life.posBattle.rivalId != null, "life.posBattle が補完されていない");
    const round = deserialize(serialize(restored));
    ok(heroOf(round).life.posBattle, "往復セーブで posBattle が消えた");

    // 2. 架空選手の試合計算が不変（posBattle 関数を呼んでもリーグ rng・試合結果が変わらない）
    const rngA = Rng.fromSeed("pb-inv");
    const LA = createLeague(rngA);
    const rngB = Rng.fromSeed("pb-inv");
    const LB = createLeague(rngB);
    for (let d = 0; d < 5; d++) { playDay(LA, rngA, { farm: false }); playDay(LB, rngB, { farm: false }); }
    const pB = Object.values(LB.players).find((x) => x.role === "f");
    pB.life = { status: "bench", trust: 45, recent: [], posBattle: null };
    ensurePosBattle(LB, pB, 1);
    battleStanding(LB, pB, CONFIG, 1);
    equal(JSON.stringify(rngB.getState()), JSON.stringify(rngA.getState()), "posBattle がリーグ乱数を消費した");
    playDay(LA, rngA, { farm: false });
    playDay(LB, rngB, { farm: false });
    equal(LA.teams[0].rec.rs, LB.teams[0].rec.rs, "架空選手の試合結果が変わった");

    // 3. UI 描画と禁止語チェック
    const cleanup = makeDomMocks();
    try {
      const p = heroOf(restored);
      p.life.status = "bench";
      p.level = "active";
      ensurePosBattle(restored.L, p, restored.week);
      p.life.posBattle.pending = {
        kind: "talk", year: restored.L.year, week: restored.week,
        rivalId: p.life.posBattle.rivalId, rivalName: p.life.posBattle.rivalName, pos: "遊撃手",
        pending: true, text: "テスト", choices: [{ id: "share", label: "教え合う", sub: "テスト" }, { id: "distance", label: "一線を引く", sub: "テスト" }], safe: "distance",
      };
      const app = {
        S: { G: restored, settings: { speed: "fast" } },
        go: () => {},
        refresh: () => {},
        save: async () => {},
      };
      const hm = homeScreen(app);
      const htmlText = hm.body.map((n) => n?.textContent || "").join("\n");
      ok(htmlText.includes("ポジション争い：vs "), "ホームにポジション争いの一行がない");
      const banner = posBattleBanner(app);
      ok(banner && banner.textContent.includes("vs "), "バナー描画が不正");
      posBattleCompareSheet(app);
      const sheet = globalThis.document.querySelector(".sheet-overlay");
      ok(sheet && sheet.textContent.includes("監督の見立て"), "比べるシートが開いていない");
      const todos = posBattleTodo(app, p, false);
      equal(todos.length, 1);
      const allText = htmlText + sheet.textContent + todos[0].textContent;
      ok(!allText.includes("スロット") && !allText.includes("虹"), "UI に禁止語が含まれている");
    } finally {
      cleanup();
    }
  },
};
