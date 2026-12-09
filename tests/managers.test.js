import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { createLeague, playDay } from "../src/core/league/season.js";
import { weeklyTrust, blankLine, blankPitchLine, matchesRival } from "../src/core/hero/trust.js";
import { battleStanding } from "../src/core/hero/posBattle.js";
import { moveTeam } from "../src/core/hero/dilemmas.js";
import { managerChangeIssue } from "../src/core/newspaper.js";
import { checkAchievements } from "../src/core/hero/achievements.js";
import { pendingTodo } from "../src/core/batch.js";
import { serialize, fromSaveObject } from "../src/core/save.js";
import {
  MANAGER_STYLE_IDS,
  managerOf,
  managerStyleName,
  managerTenure,
  changeProbability,
  judgeManagerChanges,
  applyHeroManagerChange,
  runPostseasonManagerChanges,
  pendingManagerInterview,
  answerManagerInterview,
  expireManagerInterview,
  heroPosEvalBonus,
} from "../src/core/league/managers.js";
import { teamRosterView } from "../src/ui/screens/teamRoster.js";
import { managerInterviewTodo } from "../src/ui/screens/manager.js";
import { homeScreen } from "../src/ui/screens/home.js";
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
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return () => {
    globalThis.document = prevDoc;
    globalThis.Node = prevNode;
  };
}

export const tests = {
  "全球団に監督がおり、名前・スタイル・就任年・年齢を持つ": () => {
    const G = newCareer("mgr-init-1", HERO);
    for (const T of G.L.teams) {
      const m = managerOf(G.L, T.id);
      ok(m && typeof m.name === "string" && m.name.includes(" "), `球団${T.id}の監督名`);
      ok(MANAGER_STYLE_IDS.includes(m.style), `球団${T.id}のスタイル有効: ${m.style}`);
      equal(m.since, 1);
      ok(m.age >= CONFIG.managers.ageRange[0] && m.age <= CONFIG.managers.ageRange[1]);
    }

    const rng = Rng.fromSeed("mgr-league-only");
    const L = createLeague(rng, CONFIG);
    for (const T of L.teams) {
      const m = managerOf(L, T.id);
      ok(m && m.name && MANAGER_STYLE_IDS.includes(m.style), `createLeague でも球団${T.id}に監督がいる`);
    }
  },

  "交代判定：最下位は高確率で交代、優勝は交代せず、Aクラスは6年目から15%": () => {
    equal(changeProbability(1, 10, true), 0);
    equal(changeProbability(6, 1, true), 0); // 日本一など優勝なら交代しない
    equal(changeProbability(6, 1, false), 0.6);
    equal(changeProbability(5, 1, false), 0.25);
    equal(changeProbability(2, 5, false), 0);
    equal(changeProbability(2, 6, false), 0.15);

    const G = newCareer("mgr-change-prob", HERO);
    const L = G.L;
    // リーグ0の順位を確定：0位(1位・優勝), 1(2位), 2(3位), 3(4位), 4(5位), 5(最下位)
    for (let i = 0; i < 6; i++) {
      L.teams[i].rec = { w: 90 - i * 10, l: 50 + i * 10, t: 3, rs: 600, ra: 500 };
    }
    for (let i = 6; i < 12; i++) {
      L.teams[i].rec = { w: 90 - (i - 6) * 10, l: 50 + (i - 6) * 10, t: 3, rs: 600, ra: 500 };
    }
    L.awards = { champions: [0, 6] };
    L.post = { done: true, champion: 0 };

    let lastChanges = 0;
    let fifthChanges = 0;
    let champChanges = 0;
    const N = 80;
    for (let k = 0; k < N; k++) {
      const copy = structuredClone(L);
      const res = judgeManagerChanges(copy, Rng.fromSeed(`mgr-prob-${k}`), CONFIG);
      if (res.some((c) => c.teamId === 0)) champChanges++;
      if (res.some((c) => c.teamId === 5)) lastChanges++;
      if (res.some((c) => c.teamId === 4)) fifthChanges++;
    }
    equal(champChanges, 0, "優勝球団は一度も交代しない");
    ok(lastChanges > fifthChanges && lastChanges >= 35, `最下位は高い確率で交代する: ${lastChanges}/${N} vs 5位 ${fifthChanges}/${N}`);
  },

  "元選手選出と師弟・親交ボーナス（+10）、交代時の信頼度50寄せとアピール期間": () => {
    const G = newCareer("mgr-alumni-1", HERO);
    const p = heroOf(G);
    const L = G.L;
    L.retiredAlumni = [
      { id: 901, year: 1, name: "小川 健太", teamId: p.teamId, age: 39, role: "f" },
    ];
    p.life.mentored = { id: 901, name: "小川 健太", year: 1, pos: "遊撃手" };
    p.life.trust = 80;

    // 必ず元選手が選ばれる固定乱数モック
    const fakeRng = {
      chance: () => true,
      pick: (arr) => arr[0],
      int: (a) => a,
    };
    const L2 = L;
    for (let i = 0; i < 6; i++) L2.teams[i].rec = { w: 80 - i * 5, l: 60 + i * 5, t: 3, rs: 500, ra: 500 };
    L2.teams[p.teamId].rec = { w: 40, l: 100, t: 3, rs: 400, ra: 700 }; // 最下位
    L2.awards = { champions: [1, 6] };
    L2.post = { done: true, champion: 1 };

    const changes = judgeManagerChanges(L2, fakeRng, CONFIG);
    const heroCh = changes.find((c) => c.teamId === p.teamId);
    ok(heroCh && heroCh.fromFormerPlayer, "元選手から監督が選ばれた");
    equal(heroCh.next.fromPlayerId, 901);

    const news = applyHeroManagerChange(G, heroCh, CONFIG);
    ok(news.some((n) => n.type === "manager"));
    // 信頼度: 50 + (80 - 50) * 0.5 = 65、親交ボーナス +10 -> 75
    equal(p.life.trust, 75, "50寄せ(65) + 師弟ボーナス(+10) = 75");
    equal(p.life.managerAppealYear, 2, "翌年がアピール期間");
    equal(p.life.managerChanges, 1);

    // 翌年の春季キャンプ全週でアピール期間（×1.5）が効く
    L.year = 2;
    L.managers[p.teamId].style = "pitching"; // 野手に干渉しないスタイルで検証
    p.life.status = "starter";
    p.life.trust = 50;
    const trCamp = weeklyTrust(p, { active: blankLine(), farm: blankLine(), ex: blankLine(), post: blankLine() }, { action: "special", practiced: true, games: 0 }, { phase: { id: "springCamp" }, weekInPhase: 0 }, CONFIG, L);
    // special(+2) + campPractice(+1) = 3、アピール期間 ×1.5 で +4.5
    equal(trCamp.delta, 4.5, "春季キャンプでアピール期間 ×1.5 が効く");
    ok(trCamp.reasons.some((r) => r.text.includes("アピール期間")), "理由行にアピール期間が出る");
  },

  "6つのスタイルの倍率が主人公の信頼度にだけ効き、移籍先スタイルも効く": () => {
    const basePerf = () => ({ active: { ...blankLine(), pa: 15, ab: 13, h: 6, hr: 2, bb: 2, games: 4 }, farm: blankLine(), ex: blankLine(), post: blankLine() });
    const neutralInfo = { phase: { id: "seasonFirst" }, weekInPhase: 0 };

    // 1. 若手重視：25歳以下 ×1.3、30歳以上 ×0.85
    const G1 = newCareer("mgr-style-youth", HERO);
    const p1 = heroOf(G1);
    G1.L.managers[p1.teamId].style = "youth";
    p1.age = 22; p1.life.trust = 50;
    const tYoung = weeklyTrust(p1, basePerf(), { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    p1.age = 32; p1.life.trust = 50;
    const tVet = weeklyTrust(p1, basePerf(), { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    ok(tYoung.delta > tVet.delta, `若手重視で22歳(${tYoung.delta}) > 32歳(${tVet.delta})`);

    // 2. 実績重視：主力の低下 ×0.7、二軍・控えの上昇 ×0.85
    G1.L.managers[p1.teamId].style = "veteran";
    const badPerf = { active: { ...blankLine(), pa: 15, ab: 15, h: 1, games: 4 }, farm: blankLine(), ex: blankLine(), post: blankLine() };
    p1.age = 26; p1.life.status = "core"; p1.life.trust = 60;
    const tCoreNeg = weeklyTrust(p1, badPerf, { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    p1.life.status = "bench"; p1.life.trust = 40;
    const tBenchUp = weeklyTrust(p1, basePerf(), { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    ok(tCoreNeg.reasons.some((r) => r.text.includes("実績重視") && r.value > 0), "主力の下がりが和らぐ");
    ok(tBenchUp.reasons.some((r) => r.text.includes("実績重視") && r.value < 0), "控えの上がりが抑えられる");

    // 3. 打撃重視：OPS ×1.25、失策 ×1.5
    G1.L.managers[p1.teamId].style = "offense";
    const errPerf = { active: { ...blankLine(), pa: 15, ab: 13, h: 6, hr: 2, bb: 2, e: 1, games: 4 }, farm: blankLine(), ex: blankLine(), post: blankLine() };
    p1.life.status = "starter"; p1.life.trust = 50;
    const tOff = weeklyTrust(p1, errPerf, { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    ok(tOff.reasons.some((r) => r.text.includes("打撃重視") && r.value > 0), "打撃重視のOPS上昇補正が入る");
    const errOnlyPerf = { active: { ...blankLine(), pa: 15, ab: 15, h: 3, bb: 1, e: 2, games: 4 }, farm: blankLine(), ex: blankLine(), post: blankLine() };
    G1.L.managers[p1.teamId].style = "youth";
    p1.age = 27;
    const tErrBase = weeklyTrust(p1, errOnlyPerf, { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    G1.L.managers[p1.teamId].style = "offense";
    const tErrOff = weeklyTrust(p1, errOnlyPerf, { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    ok(tErrOff.delta < tErrBase.delta, "打撃重視で失策の低下が ×1.5 になる");

    // 4. 守備・走塁重視：特守・好守・盗塁 ×1.4、成績 ×0.9
    G1.L.managers[p1.teamId].style = "defense";
    const defPerf = { active: { ...blankLine(), pa: 15, ab: 14, h: 4, bb: 1, sb: 2, goodField: 2, games: 4 }, farm: blankLine(), ex: blankLine(), post: blankLine() };
    p1.life.trust = 50;
    const tDef = weeklyTrust(p1, defPerf, { action: "special", target: "fielding", games: 4 }, neutralInfo, CONFIG, G1.L);
    ok(tDef.reasons.some((r) => r.text.includes("守備・走塁重視")), "守備・走塁重視の補正が入る");

    // 5. 投手重視：投手の成績 ×1.25
    const Gp = newCareer("mgr-style-pit", PITCHER);
    const pp = heroOf(Gp);
    Gp.L.managers[pp.teamId].style = "pitching";
    pp.life.trust = 50;
    const pitPerf = { active: { ...blankPitchLine(), g: 1, gs: 1, out: 21, er: 1, r: 1, w: 1 }, farm: blankPitchLine(), ex: blankPitchLine(), post: blankPitchLine() };
    const tPit = weeklyTrust(pp, pitPerf, { action: "pitching", games: 1 }, neutralInfo, CONFIG, Gp.L);
    ok(tPit.reasons.some((r) => r.text.includes("投手重視") && r.value > 0), "投手重視で投手成績が伸びる");

    // 6. 練習の虫：キャンプ練習・特打/特守 ×1.5、休養続き ×1.5
    G1.L.managers[p1.teamId].style = "practice";
    p1.life.trust = 50;
    p1.life.restStreak = 0;
    const tPrac = weeklyTrust(p1, { active: blankLine(), farm: blankLine(), ex: blankLine(), post: blankLine() }, { action: "special", practiced: true, games: 0 }, { phase: { id: "springCamp" }, weekInPhase: 1 }, CONFIG, G1.L);
    equal(tPrac.delta, 4.5, "練習の虫で特打＋キャンプ練習が ×1.5");
    p1.life.restStreak = 2;
    const tRest = weeklyTrust(p1, { active: blankLine(), farm: blankLine(), ex: blankLine(), post: blankLine() }, { action: "rest", forcedRest: false, games: 0 }, neutralInfo, CONFIG, G1.L);
    equal(tRest.delta, -3, "練習の虫で休養続きが ×1.5");

    // 7. 主人公以外にスタイルは効かない（hero=false は補正 0）
    const npc = G1.L.players[G1.L.teams[0].players.find((id) => id !== p1.id)];
    npc.life = { status: "starter", trust: 50, restStreak: 2, recent: [] };
    const tNpc = weeklyTrust(npc, { active: blankLine(), farm: blankLine(), ex: blankLine(), post: blankLine() }, { action: "rest", forcedRest: false, games: 0 }, neutralInfo, CONFIG, G1.L);
    equal(tNpc.delta, -2, "非主人公はスタイル倍率を受けない");

    // 8. 移籍したら移籍先の監督スタイルが効く
    const destTeam = (p1.teamId + 1) % 12;
    G1.L.managers[destTeam].style = "offense";
    moveTeam(G1, destTeam);
    const tMoved = weeklyTrust(p1, basePerf(), { action: "batting", games: 4 }, neutralInfo, CONFIG, G1.L);
    ok(tMoved.reasons.some((r) => r.text.includes("打撃重視")), "移籍先の監督スタイルが効く");
  },

  "新監督との面談・新聞見出し・球団タブ・見立て名・実績・UI表示": () => {
    const G = newCareer("mgr-ui-story", HERO);
    const p = heroOf(G);
    const L = G.L;

    // 2回監督が変わると実績「3人の監督に仕えた」が取れる
    G.week = phaseWeek("postseason", -1);
    for (let i = 0; i < 6; i++) L.teams[i].rec = { w: 80 - i * 5, l: 60 + i * 5, t: 3, rs: 500, ra: 500 };
    L.teams[p.teamId].rec = { w: 40, l: 100, t: 3, rs: 400, ra: 700 };
    L.awards = { champions: [1, 6] };
    L.post = { done: true, champion: 1 };
    const fixedRng = { chance: () => true, pick: (a) => a[0], int: (a) => a };
    const r1 = runPostseasonManagerChanges(G, CONFIG, fixedRng);
    ok(r1.heroChanged && pendingManagerInterview(p), "面談が出た");
    equal(pendingTodo(G), "新監督との面談");

    // ポジション選択の面談回答
    const pos = p.pos;
    const ivNews = answerManagerInterview(G, "position");
    ok(ivNews[0].text.includes(pos), "直訴ニュースが出る");
    equal(heroPosEvalBonus(p, pos, L.year + 1), CONFIG.managers.interview.posEvalBonus);

    // もう1回交代させると実績達成
    L.year += 1;
    L.managerCheckYear = null;
    const r2 = runPostseasonManagerChanges(G, CONFIG, fixedRng);
    ok(r2.heroChanged);
    equal(p.life.managerChanges, 2);
    checkAchievements(G, CONFIG, { year: L.year, week: G.week });
    ok(p.life.achievements.three_managers, "実績「3人の監督に仕えた」を取得");

    // 新聞見出し：主人公球団は pr=3、他球団のみなら pr=6、性別表現なし
    const issHero = managerChangeIssue(G, r2.changes, CONFIG);
    equal(issHero.pr, 3, "主人公球団の交代は大見出し(pr=3)");
    ok(issHero.head.includes("新監督に") && issHero.head.includes(r2.changes.find((c) => c.teamId === p.teamId).next.name));
    ok(!/男|女|彼|彼女/.test(issHero.head + issHero.sub + issHero.body.join("")), "性別に関係ない言い方");

    const otherOnly = r2.changes.filter((c) => c.teamId !== p.teamId);
    if (otherOnly.length) {
      const issOther = managerChangeIssue(G, otherOnly, CONFIG);
      equal(issOther.pr, 6, "他球団のみの交代は pr=6");
    }

    // 未回答で年を越すと自動解決
    ok(pendingManagerInterview(p));
    const expNews = expireManagerInterview(G, CONFIG);
    equal(pendingManagerInterview(p), null);
    ok(expNews.length > 0);

    // T-052 見立ての文に監督の名前が入る
    p.life.status = "bench";
    p.level = "active";
    const st = battleStanding(L, p, CONFIG, G.week);
    ok(st && st.viewText.includes("監督"), "見立てに監督名が入る");

    // UI 確認（球団タブの一行・ホームのやることボタン・禁止語なし）
    const cleanup = makeDomMocks();
    try {
      // 再度面談を出してホームのボタン確認
      applyHeroManagerChange(G, r2.changes.find((c) => c.teamId === p.teamId), CONFIG);
      const app = { S: { G, settings: { speed: "fast" } }, go: () => {}, refresh: () => {}, save: async () => {} };
      const todoBtns = managerInterviewTodo(app, p, false);
      equal(todoBtns[0].textContent, "🧢 新監督との面談");
      const hm = homeScreen(app);
      const hmText = hm.body.map((n) => n?.textContent || "").join("\n");
      ok(hmText.includes("新監督との面談"), "ホームのやることに新監督との面談がある");

      const rosterEls = teamRosterView(app, G, { teamId: p.teamId });
      const rosterText = rosterEls.map((n) => n?.textContent || "").join("\n");
      const curMgr = managerOf(L, p.teamId);
      ok(rosterText.includes(`監督：${curMgr.name}（${managerStyleName(curMgr.style)}・${managerTenure(curMgr, L.year)}年目）`), `球団タブに監督行がある: ${rosterText}`);
      ok(!rosterText.includes("スロット") && !hmText.includes("スロット"), "UI に禁止語がない");
      // matchesRival もエラーなく動く
      ok(typeof matchesRival(L, p, CONFIG).ok === "boolean");
    } finally {
      cleanup();
    }
  },

  "古いセーブ互換（since はその年・rng 非消費）・架空選手の試合計算不変": () => {
    // 古いセーブ互換
    const G = newCareer("mgr-save-legacy", HERO);
    G.L.year = 4;
    const raw = JSON.parse(serialize(G));
    delete raw.L.managers;
    const rngState = JSON.stringify(raw.rng);
    const restored = fromSaveObject(raw);
    equal(JSON.stringify(restored.rng.getState()), rngState, "migrate で rng を消費しない");
    for (const T of restored.L.teams) {
      const m = managerOf(restored.L, T.id);
      ok(m && m.name && MANAGER_STYLE_IDS.includes(m.style), "古いセーブで全12球団の監督が補完される");
      equal(m.since, 4, "補完された監督の since はその年");
    }

    // 架空選手の試合計算が不変
    const rngA = Rng.fromSeed("mgr-invariance");
    const LA = createLeague(rngA, CONFIG);
    const rngB = Rng.fromSeed("mgr-invariance");
    const LB = createLeague(rngB, CONFIG);
    equal(JSON.stringify(rngA.getState()), JSON.stringify(rngB.getState()));
    for (let d = 0; d < 10; d++) {
      playDay(LA, rngA, { farm: false }, CONFIG);
      playDay(LB, rngB, { farm: false }, CONFIG);
    }
    equal(LA.teams[0].rec.rs, LB.teams[0].rec.rs);
    equal(LA.teams[0].rec.w, LB.teams[0].rec.w);

    // 1年目の終わりを advanceWeek で通過しても落ちない
    const G2 = newCareer("mgr-yearend-advance", HERO);
    const p2 = heroOf(G2);
    p2.history = p2.history || [];
    G2.week = weeksPerYear(CONFIG) - 1;
    G2.L.phase = "post";
    G2.L.post = { done: true, champion: 1 };
    const sum = advanceWeek(G2, { action: "rest" });
    ok(sum.yearEnd, "年の終わりを通過できる");
  },
};
