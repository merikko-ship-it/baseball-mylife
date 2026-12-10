import { readFileSync } from "node:fs";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, finishWeek, advanceWeek, matesCandidates } from "../src/core/career.js";
import { availableActions } from "../src/core/hero/week.js";
import { createLeague, playDay, teamPlayers } from "../src/core/league/season.js";
import { seasonDays } from "../src/core/league/schedule.js";
import { ensurePosBattle, battleStanding, weeklyPosBattle } from "../src/core/hero/posBattle.js";
import { answerDilemma, pendingDilemma } from "../src/core/hero/dilemmas.js";
import { judgeManagerChanges, applyHeroManagerChange } from "../src/core/league/managers.js";
import { checkAchievements } from "../src/core/hero/achievements.js";
import { runWeeks, pendingTodo } from "../src/core/batch.js";
import { serialize, fromSaveObject } from "../src/core/save.js";
import {
  ensureDisciple,
  hasActiveDisciple,
  canTakeDisciple,
  discipleCandidates,
  pendingDiscipleOffer,
  maybeOfferDisciple,
  acceptDisciple,
  answerDiscipleOffer,
  teachableToDisciple,
  discipleTeachChance,
  tryTeachDiscipleSkill,
  checkDiscipleGraduation,
  checkDiscipleMilestones,
} from "../src/core/hero/disciple.js";
import { homeScreen, actionsScreen } from "../src/ui/screens/home.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "駒井 翔", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 };
const PITCHER = { name: "森 健太", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 0 };
const SPRING_W0 = phaseWeek("springCamp", 0, CONFIG);
const SEASON_W0 = phaseWeek("seasonFirst", 0, CONFIG);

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
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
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

function makeVeteranHero(seed, opts = HERO) {
  const G = newCareer(seed, opts);
  const p = heroOf(G);
  p.age = 29;
  p.years = 5;
  G.L.year = 6;
  return G;
}

function makeYoungTeammate(G, idx, { role = "f", age = 21, pos = "二塁手" } = {}) {
  const p = heroOf(G);
  const list = teamPlayers(G.L, p.teamId).filter((x) => !x.hero && x.role === role);
  const t = list[idx];
  t.age = age;
  t.pos = role === "p" ? "投手" : pos;
  t.level = "farm";
  return t;
}

export const tests = {
  "条件を満たさないと申し出がなく、28歳以上・一軍5年以上＋春季キャンプ第1週で申し出がある（1人だけ・mentored優先）"() {
    const G = newCareer("disc-cond-1", HERO);
    const p = heroOf(G);
    G.week = SPRING_W0;
    const rngBefore = JSON.stringify(G.rng.getState());
    // 若い・一軍年数不足では不可
    equal(canTakeDisciple(G), false, "22歳・1年目は不可");
    const sumEarly = advanceWeek(G, { action: "rest" });
    equal(pendingDiscipleOffer(p), null, "条件未達なら申し出が出ない");
    equal(sumEarly.discipleOffer, undefined);

    // 28歳だが一軍4年では不可
    p.age = 28;
    p.years = 4;
    equal(canTakeDisciple(G), false, "一軍4年は不可");

    // 28歳以上・一軍5年以上なら可
    p.years = 5;
    G.L.year = 6;
    equal(canTakeDisciple(G), true, "28歳・一軍5年以上なら可");

    // 候補に23歳以下の同じ役割が揃うよう調整し、mentored が1人目に優先されることを確認
    const y0 = makeYoungTeammate(G, 0, { role: "f", age: 21, pos: "遊撃手" });
    const y1 = makeYoungTeammate(G, 1, { role: "f", age: 22, pos: "三塁手" });
    p.life.mentored = { id: y1.id, name: y1.name, year: 5, pos: y1.pos };

    // 他の週（公式戦第1週）では出ない
    G.week = SEASON_W0;
    advanceWeek(G, { action: "rest" });
    equal(pendingDiscipleOffer(p), null, "春季キャンプ第1週以外は申し出が出ない");

    // 春季キャンプ第1週で申し出が出る
    p.life.campChoice = null;
    p.life.meetOffer = null;
    if (p.life.posBattle) p.life.posBattle.pending = null;
    G.week = SPRING_W0;
    const sumOffer = advanceWeek(G, { action: "rest" });
    const offer = pendingDiscipleOffer(p);
    ok(offer && offer.candidates.length === 2, "春季キャンプ第1週で2人の候補から申し出が出る");
    equal(offer.candidates[0].id, y1.id, "T-052 の mentored が候補1人目に優先される");
    ok(sumOffer.news.some((n) => n.type === "disciple"), "申し出のニュースが出る");
    if (p.life.posBattle) p.life.posBattle.pending = null;
    p.life.meetingDone = `${G.L.year}-springCamp`;
    equal(pendingTodo(G), "弟子入りの申し出", "おまかせ用 todo に出る");

    // 候補1人目を受けると1人だけ弟子になり、2人目はとれない
    const ansNews = answerDilemmaSafeCheck(G, offer.choices[0].id);
    ok(ansNews.some((n) => n.discipleId === y1.id), "選んだ若手が弟子になる");
    ok(hasActiveDisciple(p), "弟子が設定される");
    equal(p.life.disciple.id, y1.id);
    equal(canTakeDisciple(G), false, "すでに弟子がいるときは2人目をとれない");
    let threw = false;
    try { acceptDisciple(G, y0.id); } catch { threw = true; }
    ok(threw, "2人目を直接 accept しようとするとエラー");

    // 投手は投手の若手が優先される
    const Gp = makeVeteranHero("disc-cond-p", PITCHER);
    const py = makeYoungTeammate(Gp, 0, { role: "p", age: 20 });
    makeYoungTeammate(Gp, 1, { role: "p", age: 22 });
    const candsP = discipleCandidates(Gp);
    ok(candsP.length >= 1 && candsP.every((c) => c.role === "p"), `投手の弟子候補は投手優先: ${py.name}`);
    ok(typeof rngBefore === "string");
  },

  "行動2つと仲間練習：後輩に教える（pot上限まで+1〜2）・後輩と食事・仲間と練習×1.5"() {
    const G = makeVeteranHero("disc-act-1", HERO);
    const p = heroOf(G);
    const dp = makeYoungTeammate(G, 0, { role: "f", age: 21, pos: "遊撃手" });

    // 弟子なしでは行動が非表示
    ok(availableActions(p, SEASON_W0).find((x) => x.action.id === "teachDisciple").hidden, "弟子なしでは後輩に教えるが隠れる");
    ok(availableActions(p, SEASON_W0).find((x) => x.action.id === "discipleMeal").hidden, "弟子なしでは後輩と食事が隠れる");

    acceptDisciple(G, dp.id, CONFIG);
    ok(!availableActions(p, SEASON_W0).find((x) => x.action.id === "teachDisciple").hidden, "弟子がいると後輩に教えるが出る");
    ok(!availableActions(p, SEASON_W0).find((x) => x.action.id === "discipleMeal").hidden, "弟子がいると後輩と食事が出る");

    // 得意能力を contact に固定し pot までの上昇を確認
    for (const k of CONFIG.ability.keys) { dp.ab[k] = 40; dp.pot[k] = 42; }
    dp.ab.contact = 55;
    dp.pot.contact = 56; // 残り1だけ
    const mntBefore = p.life.exp.mnt;
    const tecBefore = p.life.exp.tec;
    const motBefore = p.life.motivation;
    G.week = SEASON_W0;

    const sumTeach = advanceWeek(G, { action: "teachDisciple" });
    ok(p.life.exp.mnt > mntBefore && p.life.exp.tec > tecBefore, "心と技の経験点が入る");
    ok(p.life.motivation >= motBefore - 2, "やる気が上がる（自然減衰よりプラス）");
    equal(dp.ab.contact, 56, "弟子の得意能力が pot(56) を超えて上がらない");
    equal(p.life.disciple.lessons, 1, "指導回数が増える");
    ok(sumTeach.rep.disciple && sumTeach.rep.disciple.gain === 1, "指導レポートが残る");
    equal(p.life.mates[dp.id], CONFIG.disciple.teachAffinity, "親密度が上がる");

    // 後輩と食事：お金が減り、親密度が大きく上がる
    const moneyBefore = p.life.money;
    const affBefore = p.life.mates[dp.id];
    const sumMeal = advanceWeek(G, { action: "discipleMeal" });
    ok(sumMeal.rep.cost >= 5 && sumMeal.rep.cost <= 12, "食事代がかかる");
    ok(p.life.money < moneyBefore, "貯金が減る");
    equal(p.life.mates[dp.id], affBefore + CONFIG.disciple.mealAffinity, "食事で親密度が上がる");

    // 「仲間と」練習の候補に弟子が入り、弟子と組むとライバルの ×1.5（potまで）伸びる
    const cands = matesCandidates(G);
    ok(cands.some((c) => c.id === dp.id && c.isDisciple && c.label === "弟子"), "仲間と練習の候補に弟子が入る");

    const rival = makeYoungTeammate(G, 1, { role: "f", age: 22 });
    rival.ab.power = 50; rival.pot.power = 90;
    dp.ab.power = 50; dp.pot.power = 90;
    p.life.rivals.list[0].id = rival.id;

    // 同じ条件で練習し、弟子の伸びがライバルの ×1.5 になることを確かめる
    const G2 = fromSaveObject(JSON.parse(serialize(G)));
    const p2 = heroOf(G2);
    const dp2 = G2.L.players[dp.id];
    const rv2 = G2.L.players[rival.id];
    G.week = phaseWeek("offseason", 0, CONFIG);
    G2.week = phaseWeek("offseason", 0, CONFIG);
    startWeek(G, { action: "slugging", mode: "mates", mateId: dp.id });
    const discGain = dp.ab.power - 50;
    startWeek(G2, { action: "slugging", mode: "mates", mateId: rival.id });
    const rivalGain = rv2.ab.power - 50;
    ok(discGain > 0 && rivalGain > 0, "弟子もライバルも成長する");
    ok(Math.abs(discGain - rivalGain * CONFIG.disciple.matesGainMul) < 1e-6, `弟子の伸び(${discGain})がライバル(${rivalGain})の×1.5`);
    ok(p2 && dp2);
  },

  "伝授（逆向き）：通常特能が主人公→弟子へ渡り、minus・極意特能・heroOnlyは渡らない"() {
    const G = makeVeteranHero("disc-teach-skill", HERO);
    const p = heroOf(G);
    const dp = makeYoungTeammate(G, 0, { role: "f", age: 21 });
    acceptDisciple(G, dp.id, CONFIG);
    dp.skills = {};
    p.skills = {
      spray: true,       // 通常 plus → 対象
      errorProne: true,  // minus → 対象外
      hitArtist: true,   // super & heroOnly → 対象外
      vsLefty: "A",      // grade（弟子より上）→ 対象
    };
    const list = teachableToDisciple(p, dp, CONFIG).map((d) => d.id);
    ok(list.includes("spray") && list.includes("vsLefty"), "通常特能と段階型が対象になる");
    ok(!list.includes("errorProne"), "minus は対象外");
    ok(!list.includes("hitArtist"), "極意特能・heroOnly は対象外");

    // 親密度が低いときは確率 0
    equal(discipleTeachChance(10, CONFIG), 0, "親密度が低いと伝授されない");
    p.life.mates[dp.id] = 100;
    ok(discipleTeachChance(100, CONFIG) > 0, "高親密度で伝授確率が上がる");

    // 確率 1.0 の設定で確実に伝授されること・極意特能が渡らないことを検証
    const cfgSure = { ...CONFIG, disciple: { ...CONFIG.disciple, teachSkillBaseChance: 1, teachSkillMaxChance: 1 } };
    const tRng = Rng.fromSeed("disc-skill-transfer");
    const res1 = tryTeachDiscipleSkill(p, dp, tRng, cfgSure);
    const res2 = tryTeachDiscipleSkill(p, dp, tRng, cfgSure);
    ok(res1 && res2, "主人公から弟子へ2つの通常特能が伝授された");
    ok(dp.skills.spray === true && dp.skills.vsLefty === "A", "弟子の skills に移った");
    ok(!dp.skills.errorProne && !dp.skills.hitArtist, "minus と極意特能は渡らない");
  },

  "卒業の3条件（30歳・移籍・引退）と実績「教え子たち」"() {
    const G = makeVeteranHero("disc-grad-1", HERO);
    const p = heroOf(G);

    // 1. 30歳で卒業
    const d1 = makeYoungTeammate(G, 0, { role: "f", age: 23 });
    acceptDisciple(G, d1.id, CONFIG);
    d1.age = 30;
    const g1 = checkDiscipleGraduation(G, CONFIG);
    ok(g1.length === 1 && g1[0].reason === "age", "30歳で卒業");
    equal(p.life.disciple, null);
    equal(p.life.disciplesPast.length, 1);

    // 2. 球団を離れる（移籍・トレード）で卒業
    const d2 = makeYoungTeammate(G, 1, { role: "f", age: 21 });
    acceptDisciple(G, d2.id, CONFIG);
    d2.teamId = 1;
    const g2 = checkDiscipleGraduation(G, CONFIG);
    ok(g2.length === 1 && g2[0].reason === "leftTeam", "球団を離れると卒業");
    equal(p.life.disciplesPast.length, 2);

    // 3. 引退（リーグから消える）で卒業 → 3人で実績「教え子たち」
    const d3 = makeYoungTeammate(G, 2, { role: "f", age: 22 });
    acceptDisciple(G, d3.id, CONFIG);
    const tpArr = G.L.teams[p.teamId].players;
    tpArr.splice(tpArr.indexOf(d3.id), 1);
    delete G.L.players[d3.id];
    const g3 = checkDiscipleGraduation(G, CONFIG);
    ok(g3.length === 1 && g3[0].reason === "retired", "引退で卒業");
    equal(p.life.disciplesPast.length, 3);

    const ach = checkAchievements(G, CONFIG, { year: G.L.year, week: G.week });
    ok(p.life.achievements.disciple_grad_3, "弟子3人卒業で実績「教え子たち」が取れる");
    ok(ach.unlocked.some((x) => x.def.id === "disciple_grad_3"));

    // 主人公自身のトレードでも卒業
    const d4 = makeYoungTeammate(G, 3, { role: "f", age: 21 });
    acceptDisciple(G, d4.id, CONFIG);
    p.life.dilemma = {
      kind: "trade", year: G.L.year, week: G.week, to: 1, pending: true,
      choices: [{ id: "go", label: "移籍" }, { id: "stay", label: "残留" }], safe: "stay",
    };
    const tNews = answerDilemma(G, "go", CONFIG);
    ok(pendingDiscipleOffer(p) === null && !hasActiveDisciple(p), "主人公トレードで弟子が卒業する");
    ok(tNews.some((n) => n.graduated && n.reason === "leftTeam"));
    ok(!pendingDilemma(p));
  },

  "弟子の節目（昇格・初本塁打・規定・AS・タイトル）・ごほうび・新聞・アルバム・名伯楽"() {
    const G = makeVeteranHero("disc-mile-1", HERO);
    const p = heroOf(G);
    const dp = makeYoungTeammate(G, 0, { role: "f", age: 21, pos: "遊撃手" });
    dp.level = "farm";
    dp.s = { ...dp.s, g: 0, pa: 0, hr: 0 };
    dp.c = { ...dp.c, hr: 0 };
    acceptDisciple(G, dp.id, CONFIG);

    // 一軍昇格・初本塁打・規定到達・オールスター・タイトルを一気に満たす
    const qPa = Math.round(CONFIG.league.qualify.paPerGame * seasonDays(CONFIG));
    dp.level = "active";
    dp.s.g = 120;
    dp.s.pa = qPa + 10;
    dp.s.hr = 12;
    G.L.allStar = { year: G.L.year, rosters: [[dp.id], []] };
    dp.titles = [{ year: G.L.year, name: "首位打者" }];

    const trustBefore = p.life.trust;
    const imageBefore = p.life.image;
    const bondLBefore = p.life.shards.bond.l;

    const mNews = checkDiscipleMilestones(G, CONFIG, { week: 40 });
    equal(mNews.length, 5, "5つの節目すべてを検出");
    ok(p.life.trust > trustBefore, "節目ごとに信頼度が増える");
    ok(p.life.image > imageBefore, "節目ごとにイメージが増える");
    equal(p.life.shards.bond.l, bondLBefore + 1, "タイトル獲得年に絆のかけら（大）を得る");

    // 新聞に「師匠の○○も目を細める」・性別不問
    const dIssues = G.paper.issues.filter((x) => x.kind === "disciple");
    equal(dIssues.length, 5, "節目ごとに新聞記事が作られる");
    ok(dIssues.every((iss) => (iss.head + iss.body.join("")).includes("師匠の駒井も目を細める")), "新聞に師匠の反応が出る");
    ok(dIssues.every((iss) => !/彼|彼女/.test(iss.head + iss.sub + iss.body.join(""))), "新聞が性別に関係ない文になっている");

    // アルバム
    ok(p.life.album.some((a) => a.kind === "discipleTitle"), "タイトルがアルバムに残る");
    ok(p.life.album.some((a) => a.kind === "discipleMilestone"), "節目がアルバムに残る");

    // 実績「名伯楽」
    checkAchievements(G, CONFIG, { year: G.L.year, week: 40 });
    ok(p.life.achievements.disciple_title, "弟子がタイトルを取ると実績「名伯楽」が取れる");
  },

  "ポジション争いの師弟対決（特別文・抜かれてもやる気が下がらない）"() {
    const G = makeVeteranHero("disc-pb-1", HERO);
    const p = heroOf(G);
    const dp = makeYoungTeammate(G, 0, { role: "f", age: 21, pos: "遊撃手" });
    acceptDisciple(G, dp.id, CONFIG);
    p.life.status = "starter";
    p.level = "active";
    p.life.playPos = "遊撃手";
    p.life.trust = 40;
    for (const k of CONFIG.ability.keys) { p.ab[k] = 55; dp.ab[k] = 85; }

    ensurePosBattle(G.L, p, 20, CONFIG);
    p.life.posBattle.rivalId = dp.id;
    p.life.posBattle.rivalName = dp.name;
    p.life.posBattle.kind = "defend";
    p.life.posBattle.pos = "遊撃手";

    const st = battleStanding(G.L, p, CONFIG, 20);
    equal(st.isDisciple, true, "師弟対決と判定される");
    equal(st.standing, "behind", "劣勢状態");
    ok(st.viewText.includes("師弟対決"), `劣勢時の特別文: ${st.viewText}`);

    // 弟子に抜かれたとき、やる気は下がらない
    const mot0 = 70;
    p.life.motivation = mot0;
    const pbNews = weeklyPosBattle(G, {}, null, CONFIG, { status: { from: "starter", to: "bench" } });
    equal(p.life.motivation, mot0, "弟子に抜かれてもやる気が下がらない");
    ok(pbNews.some((n) => n.isDisciple && n.text.includes("師弟対決")), "師弟対決の特別ニュース");

    // 非弟子の場合はやる気が下がる
    const G2 = makeVeteranHero("disc-pb-2", HERO);
    const p2 = heroOf(G2);
    const other = makeYoungTeammate(G2, 1, { role: "f", age: 24, pos: "遊撃手" });
    p2.life.status = "starter";
    p2.level = "active";
    p2.life.playPos = "遊撃手";
    p2.life.motivation = mot0;
    ensurePosBattle(G2.L, p2, 20, CONFIG);
    p2.life.posBattle.rivalId = other.id;
    p2.life.posBattle.rivalName = other.name;
    p2.life.posBattle.kind = "defend";
    weeklyPosBattle(G2, {}, null, CONFIG, { status: { from: "starter", to: "bench" } });
    ok(p2.life.motivation < mot0, "通常の相手ではやる気が下がる");
  },

  "引退した元弟子が監督になりやすく、就任時の信頼度ボーナスが効く"() {
    const G = makeVeteranHero("disc-mgr-1", HERO);
    const p = heroOf(G);
    const dp = makeYoungTeammate(G, 0, { role: "f", age: 29, pos: "遊撃手" });
    acceptDisciple(G, dp.id, CONFIG);
    dp.age = 30;
    checkDiscipleGraduation(G, CONFIG);

    // 元弟子をチームOBとして retiredAlumni に登録（自球団を最下位にする）
    G.L.retiredAlumni = [{ id: dp.id, year: G.L.year, name: dp.name, teamId: p.teamId, age: 35, role: "f" }];
    for (const T of G.L.teams) {
      T.rec = T.id === p.teamId
        ? { w: 40, l: 100, t: 3, rs: 400, ra: 700 }
        : { w: 80, l: 60, t: 3, rs: 600, ra: 500 };
    }

    let chosen = null;
    for (let i = 0; i < 40 && !chosen; i++) {
      const copy = fromSaveObject(JSON.parse(serialize(G)));
      const changes = judgeManagerChanges(copy.L, Rng.fromSeed(`mgr-disc-${i}`), CONFIG);
      const hit = changes.find((c) => c.teamId === p.teamId && c.next.fromPlayerId === dp.id);
      if (hit) chosen = { copy, hit };
    }
    ok(chosen, "元弟子が新監督に選ばれる");

    const hp = heroOf(chosen.copy);
    hp.life.trust = 50;
    const mNews = applyHeroManagerChange(chosen.copy, chosen.hit, CONFIG);
    const expectedTrust = 50 + CONFIG.managers.formerPlayerBondTrust;
    equal(hp.life.trust, expectedTrust, "元弟子の監督就任で信頼度ボーナスが加算される");
    ok(mNews[0].text.includes("元弟子"), "就任ニュースに元弟子の表記が出る");
  },

  "おまかせ（batch.js）：申し出は1人目を受け、教える行動は自動選択しない"() {
    const G = makeVeteranHero("disc-batch-1", HERO);
    const p = heroOf(G);
    const y0 = makeYoungTeammate(G, 0, { role: "f", age: 21, pos: "遊撃手" });
    makeYoungTeammate(G, 1, { role: "f", age: 22, pos: "二塁手" });
    G.week = SPRING_W0;

    // 春季キャンプ第1週を runWeeks で通過する
    const expectedFirst = discipleCandidates(G, CONFIG, Rng.fromSeed(`${G.seed}-disciple-offer-${G.L.year}-${SPRING_W0}`))[0];
    const res = runWeeks(G, { action: "rest" }, 2, CONFIG);
    ok(res.weeks.length === 2, "2週間進んだ");
    ok(hasActiveDisciple(p), "おまかせで申し出の候補1人目が自動で受諾される");
    equal(p.life.disciple.id, expectedFirst.id, "候補の1人目が自動で弟子になる");
    ok(res.weeks.every((w) => w.rep.action !== "teachDisciple" && w.rep.action !== "discipleMeal"), "教える行動は自動では選ばれない");
  },

  "古いセーブ互換・架空選手の数字不変・禁止語チェック"() {
    const G = makeVeteranHero("disc-save-1", HERO);
    const p = heroOf(G);
    const dp = makeYoungTeammate(G, 0, { role: "f", age: 21 });
    acceptDisciple(G, dp.id, CONFIG);
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].life.disciple;
    delete raw.L.players[raw.heroId].life.disciplesPast;
    delete raw.L.players[raw.heroId].life.discipleOffer;

    const rngBefore = JSON.stringify(raw.rng);
    const loaded = fromSaveObject(raw);
    const lp = heroOf(loaded);
    equal(lp.life.disciple, null, "古いセーブ読込で disciple が補完される");
    ok(Array.isArray(lp.life.disciplesPast), "古いセーブ読込で disciplesPast が配列で補完される");
    equal(JSON.stringify(loaded.rng.getState()), rngBefore, "古いセーブ読込で G.rng を消費しない");

    // リーグ進行の決定性（架空選手に影響しない）
    const runLeague = () => {
      const rng = Rng.fromSeed("disc-league-inv");
      const L = createLeague(rng, CONFIG);
      for (let i = 0; i < 12; i++) playDay(L, rng, {}, CONFIG);
      return L.teams.map((t) => `${t.rec.w}-${t.rec.l}-${t.rec.rs}-${t.rec.ra}`).join("|");
    };
    equal(runLeague(), runLeague(), "架空選手の試合計算が決定的に一致する");

    // 禁止語チェック（一般語のみ）
    const srcText = readFileSync(new URL("../src/core/hero/disciple.js", import.meta.url), "utf8")
      + readFileSync(new URL("../src/ui/screens/disciple.js", import.meta.url), "utf8");
    ok(!/スロット|パワプロ|NPB|ゴールデングラブ/.test(srcText), "禁止語が含まれていない");

    // maybeOfferDisciple も G.rng を消費しない
    const Gv = makeVeteranHero("disc-rng-check", HERO);
    makeYoungTeammate(Gv, 0, { role: "f", age: 21 });
    const state0 = JSON.stringify(Gv.rng.getState());
    maybeOfferDisciple(Gv, { phase: { id: "springCamp" }, weekInPhase: 0 }, CONFIG);
    equal(JSON.stringify(Gv.rng.getState()), state0, "maybeOfferDisciple は G.rng を消費しない");
    ok(ensureDisciple(lp) === null);
  },

  "UI：ホームに弟子1行表示・押すと能力成績カード・申し出ボタン・行動画面"() {
    const dom = makeDomMocks();
    try {
      const G = makeVeteranHero("disc-ui-1", HERO);
      const p = heroOf(G);
      const dp = makeYoungTeammate(G, 0, { role: "f", age: 22, pos: "二塁手" });
      dp.level = "farm";
      G.week = SPRING_W0;

      // 申し出があるときのホーム todo
      maybeOfferDisciple(G, { phase: { id: "springCamp" }, weekInPhase: 0 }, CONFIG);
      const app = {
        S: { G, settings: { peekHintSeen: true, speed: "fast" }, params: {} },
        go: () => {},
        save: async () => {},
        updateSettings: () => {},
        refresh: () => {},
      };
      const outOffer = homeScreen(app);
      const wrap1 = new dom.MockEl("div");
      wrap1.append(...outOffer.body);
      ok(wrap1.textContent.includes("弟子入りの申し出"), "ホームのやること欄に申し出ボタンが出る");

      // 弟子をとったあとのホーム1行と行動画面
      answerDiscipleOffer(G, `pick:${dp.id}`, CONFIG);
      const outHome = homeScreen(app);
      const wrap2 = new dom.MockEl("div");
      wrap2.append(...outHome.body);
      const bannerBtn = wrap2.querySelector(".disciple-banner");
      ok(bannerBtn, "ホームに弟子バナーが出る");
      ok(bannerBtn.textContent.includes(`🎓 弟子：${dp.name}（22歳・二軍）`), `弟子バナー文言: ${bannerBtn.textContent}`);

      // バナーを押すと弟子の選手カード（能力と成績）が開く
      bannerBtn.click();
      const peekSheet = dom.body.querySelector(".peek-sheet");
      ok(peekSheet, "弟子バナー押下で選手カードが開く");
      ok(peekSheet.textContent.includes(dp.name) && peekSheet.textContent.includes("弟子"), "選手カードに弟子の情報が出る");

      // 行動画面に「後輩に教える」「後輩と食事」が出る
      const actOut = actionsScreen(app);
      const wrap3 = new dom.MockEl("div");
      wrap3.append(...actOut.body);
      ok(wrap3.textContent.includes("後輩に教える") && wrap3.textContent.includes("後輩と食事"), "行動画面に2つの行動が出る");
    } finally {
      dom.restore();
    }
  },
};

function answerDilemmaSafeCheck(G, choice) {
  return answerDiscipleOffer(G, choice, CONFIG);
}
