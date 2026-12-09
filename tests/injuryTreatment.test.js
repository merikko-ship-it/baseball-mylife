import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { createLeague, playDay } from "../src/core/league/season.js";
import { runWeeks } from "../src/core/batch.js";
import { serialize, deserialize } from "../src/core/save.js";
import { injure } from "../src/core/hero/week.js";
import { maybeOfferDoctor, pendingDoctor } from "../src/core/hero/doctor.js";
import { ensurePosBattle } from "../src/core/hero/posBattle.js";
import {
  surgeryCost,
  earlyReturnWeeks,
  surgeryWeeks,
  canChooseTreatment,
  pendingTreatment,
  treatmentOptions,
  applyTreatment,
  injuryContextLines,
  injuryContextLine,
  treatmentInjuryMul,
  injuryPlanStatusText,
} from "../src/core/hero/injuryTreatment.js";
import { homeScreen } from "../src/ui/screens/home.js";
import { injuryTreatmentDialog } from "../src/ui/screens/injuryTreatment.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 };
const HERO_F = { name: "山田 花子", pos: "遊撃手", gender: "female", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 };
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
      this.disabled = false;
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = String(v);
      if (k === "disabled") this.disabled = v !== "false" && v != null;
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

function findChanceSeed(chance, wantHit) {
  for (let i = 0; i < 300; i++) {
    const s = `it-seed-${chance}-${wantHit}-${i}`;
    if (Rng.fromSeed(s).chance(chance) === wantHit) return s;
  }
  throw new Error("シードが見つからない");
}

export const tests = {
  "CONFIG.injuryTreatmentの設定と選べる条件（軽傷不可・中程度2択・重傷3択）"() {
    const T = CONFIG.injuryTreatment;
    equal(T.minWeeks, 3);
    equal(T.rest.rehabExp.mnt, 3);
    equal(T.early.weeksMul, 0.5);
    equal(T.early.riskWeeks, 8);
    equal(T.early.riskInjuryMul, 1.8);
    equal(T.early.oldInjuryChance.moderate, 0.3);
    equal(T.early.oldInjuryChance.major, 0.5);
    equal(T.surgery.weeksMul, 1.25);
    equal(T.surgery.costRate, 0.05);
    equal(T.surgery.minCost, 200);
    equal(T.surgery.cureOldInjuryChance, 0.5);

    const G = newCareer("it-cond-1", HERO);
    const p = heroOf(G);

    // 軽傷（2週）では選べない
    p.life.injury = { id: "minor", name: "軽傷", weeksLeft: 2, weeks: 2 };
    p.injured = true;
    equal(canChooseTreatment(p), false, "軽傷では選べない");
    equal(pendingTreatment(p), false);
    equal(treatmentOptions(G).eligible, false);

    // 中程度（4週）では「じっくり治す」「早く戻る」の2択
    p.life.injury = { id: "moderate", name: "中程度", weeksLeft: 4, weeks: 4, pendingPlan: true };
    equal(canChooseTreatment(p), true);
    equal(pendingTreatment(p), true);
    const modOpt = treatmentOptions(G);
    equal(modOpt.options.map((o) => o.id).join(","), "rest,early", "中程度は2択");

    // 重傷（8週）では「手術する」を含めた3択
    p.life.injury = { id: "major", name: "重傷", weeksLeft: 8, weeks: 8, loss: { contact: -4 }, pendingPlan: true };
    const majOpt = treatmentOptions(G);
    equal(majOpt.options.map((o) => o.id).join(","), "rest,early,surgery", "重傷は3択");
  },

  "じっくり治す：週数不変・休養中に毎週心の経験点・古傷は付かない"() {
    const G = newCareer("it-rest-1", HERO);
    const p = heroOf(G);
    p.life.injury = { id: "moderate", name: "中程度", weeksLeft: 3, weeks: 3, pendingPlan: true };
    p.injured = true;
    delete p.skills.oldInjury;

    const res = applyTreatment(G, "rest");
    equal(res.plan, "rest");
    equal(p.life.injury.plan, "rest");
    equal(p.life.injury.weeksLeft, 3);
    equal(pendingTreatment(p), false);
    ok(!p.skills.oldInjury, "じっくり治すでは古傷が付かない");

    const mntBefore = p.life.exp.mnt;
    const s1 = advanceWeek(G, { action: "rest" });
    ok(p.life.exp.mnt > mntBefore, "休養中に心の経験点が入る");
    ok((s1.rep.rehabExp?.mnt || 0) >= 3, "週のまとめにリハビリ経験点が記録される");
    ok(!p.skills.oldInjury, "療養後も古傷は付かない");
  },

  "早く戻る：週数が半分切り上げ・復帰後8週ケガ倍率1.8で9週目に戻る・調子1段ダウン"() {
    equal(earlyReturnWeeks(1), 1);
    equal(earlyReturnWeeks(3), 2);
    equal(earlyReturnWeeks(5), 3);

    const G = newCareer("it-early-1", HERO);
    const p = heroOf(G);
    G.week = 10;
    p.life.injury = { id: "moderate", name: "中程度", weeksLeft: 5, weeks: 5, pendingPlan: true };
    p.injured = true;
    delete p.skills.oldInjury;

    const noOldSeed = findChanceSeed(CONFIG.injuryTreatment.early.oldInjuryChance.moderate, false);
    const res = applyTreatment(G, "early", Rng.fromSeed(noOldSeed));
    equal(res.weeksAfter, 3, "5週の半分切り上げは3週");
    equal(p.life.injury.weeksLeft, 3);
    equal(p.life.injury.plan, "early");
    ok(Number.isFinite(p.life.injury.riskUntilWeek), "riskUntilWeekが設定される");
    ok(!p.skills.oldInjury, "非付与シードなら古傷が付かない");

    // 2週休むと残り1週
    advanceWeek(G, { action: "rest" });
    advanceWeek(G, { action: "rest" });
    equal(p.life.injury.weeksLeft, 1);

    // 復帰直前に調子を4に固定して、復帰週に1段下がるか確認（updateCondition が上がらない範囲でも下がる）
    p.life.condition = 4;
    const sHeal = advanceWeek(G, { action: "rest" });
    equal(sHeal.rep.healed, true, "3週目で治癒する");
    equal(p.life.injury, null);
    ok(p.life.condition <= 3, "復帰した週に調子が1段下がる");

    // 復帰した週の次の週から8週はケガしやすさ ×1.8（curAbs <= injuryRiskUntilWeek）
    equal(treatmentInjuryMul(p, G.L.year, G.week), 1.8, "復帰直後は1.8倍");
    const riskEnd = p.life.injuryRiskUntilWeek;
    const totalWeeks = weeksPerYear(CONFIG);
    // 8週間分（riskEnd まで）は 1.8、9週目（riskEnd + 1）は 1.0 に戻る
    const startAbs = (G.L.year - 1) * totalWeeks + G.week;
    for (let a = startAbs; a <= riskEnd; a++) {
      const y = Math.floor(a / totalWeeks) + 1;
      const w = a % totalWeeks;
      equal(treatmentInjuryMul(p, y, w), 1.8, `期間内(abs=${a})は1.8倍`);
    }
    const overAbs = riskEnd + 1;
    equal(treatmentInjuryMul(p, Math.floor(overAbs / totalWeeks) + 1, overAbs % totalWeeks), 1, "9週目は1.0に戻る");
    equal(p.life.injuryRiskUntilWeek, null, "期限切れ後はクリアされる");
  },

  "早く戻る：古傷が付く確率の分岐（中程度30%・重傷50%）と既所持時の非重複"() {
    const G1 = newCareer("it-old-1", HERO);
    const p1 = heroOf(G1);
    delete p1.skills.oldInjury;
    p1.life.injury = { id: "moderate", name: "中程度", weeksLeft: 4, weeks: 4, pendingPlan: true };
    const hitMod = findChanceSeed(0.3, true);
    const r1 = applyTreatment(G1, "early", Rng.fromSeed(hitMod));
    equal(r1.gotOldInjury, true);
    equal(p1.skills.oldInjury, true, "中程度30%の当たりで古傷が付く");

    // 既に古傷を持っていれば gotOldInjury は false
    p1.life.injury = { id: "major", name: "重傷", weeksLeft: 8, weeks: 8, pendingPlan: true };
    const hitMaj = findChanceSeed(0.5, true);
    const r2 = applyTreatment(G1, "early", Rng.fromSeed(hitMaj));
    equal(r2.gotOldInjury, false, "すでに古傷を持っていれば重複付与されない");

    // 重傷の50%ハズレ・当たり分岐
    const G2 = newCareer("it-old-2", HERO);
    const p2 = heroOf(G2);
    delete p2.skills.oldInjury;
    p2.life.injury = { id: "major", name: "重傷", weeksLeft: 8, weeks: 8, pendingPlan: true };
    const missMaj = findChanceSeed(0.5, false);
    const r3 = applyTreatment(G2, "early", Rng.fromSeed(missMaj));
    equal(r3.gotOldInjury, false);
    ok(!p2.skills.oldInjury, "重傷50%ハズレでは古傷が付かない");
  },

  "手術する：週数×1.25切り上げ・費用・お金不足不可・医師案内抑制・loss回復と古傷50%解消"() {
    equal(surgeryWeeks(8), 10);
    equal(surgeryWeeks(9), 12);

    const G = newCareer("it-surg-1", HERO);
    const p = heroOf(G);
    p.life.salary = 2000;
    equal(surgeryCost(p), 200, "年俸2000万円の5%は100万→最低200万円");
    p.life.salary = 12300;
    equal(surgeryCost(p), 620, "年俸12300万円の5%=615→10万円単位で620万円");

    // お金が足りないと選べない
    p.life.money = 500;
    p.life.injury = { id: "major", name: "重傷", weeksLeft: 8, weeks: 8, loss: { contact: -4 }, pendingPlan: true };
    const optLow = treatmentOptions(G).options.find((o) => o.id === "surgery");
    equal(optLow.ok, false);
    equal(optLow.reason, "お金が足りない");
    let threw = false;
    try { applyTreatment(G, "surgery"); } catch { threw = true; }
    ok(threw, "お金不足では手術を選べない");
    equal(p.life.money, 500);

    // お金あり＋古傷あり＋海外医師の案内あり → 手術で医師案内が消え、再案内も出ない
    p.life.money = 2000;
    p.skills.oldInjury = true;
    p.life.doctorOffer = { pending: true, cost: 1000, injuryName: "重傷", weeksBefore: 8 };
    const contactBefore = p.ab.contact;
    p.ab.contact = Math.max(1, contactBefore - 4);
    const actualLoss = p.ab.contact - contactBefore;
    p.life.injury.loss = { contact: actualLoss };

    const res = applyTreatment(G, "surgery");
    equal(res.cost, 620);
    equal(p.life.money, 1380, "費用が引かれる");
    equal(p.life.injury.weeksLeft, 10, "8週 × 1.25 = 10週");
    equal(p.life.doctorOffer, null, "手術を選んだら医師案内が消える");
    equal(pendingDoctor(p), null);
    equal(maybeOfferDoctor(p, Rng.fromSeed(findChanceSeed(0.4, true))), null, "手術後は医師案内が出ない");

    // 10週進めて完治させる（野手の能力回復を確認）
    for (let i = 0; i < 10; i++) advanceWeek(G, { action: "rest" });
    equal(p.life.injury, null);
    ok(Math.abs(p.ab.contact - contactBefore) < 1e-6, "手術で治ったときにlossが戻る");
    equal(p.life.surgeryReturnYear, 1, "手術復帰年が記録される");

    // 古傷50%解消の分岐（当たるケース・残るケースを rng で確認）
    const Gp = newCareer("it-surg-pit", PITCHER);
    const pp = heroOf(Gp);
    pp.life.salary = 10000;
    pp.life.money = 3000;
    pp.skills.oldInjury = true;
    const velBefore = pp.ab.velocity;
    pp.ab.velocity = Math.max(1, velBefore - 5);
    pp.life.injury = { id: "major", name: "肩の故障", weeksLeft: 2, weeks: 12, loss: { velocity: pp.ab.velocity - velBefore }, pendingPlan: true };
    applyTreatment(Gp, "surgery");
    // 治癒時の RNG を制御するため onInjuryHealed の効果ではなく finishHeroWeek の経路をシード違いで確認
    // 直接 weeksLeft を 1 にして進行（finishHeroWeek 内の rng は G.seed 由来なので両方出るシードが存在）
    let curedSeen = false;
    let keptSeen = false;
    for (let i = 0; i < 30 && (!curedSeen || !keptSeen); i++) {
      const Gt = newCareer(`cure-branch-${i}`, HERO);
      const pt = heroOf(Gt);
      pt.life.money = 2000;
      pt.skills.oldInjury = true;
      pt.life.injury = { id: "major", name: "重傷", weeksLeft: 1, weeks: 8, plan: "surgery", loss: { power: -3 } };
      pt.injured = true;
      advanceWeek(Gt, { action: "rest" });
      if (pt.skills.oldInjury) keptSeen = true;
      else curedSeen = true;
    }
    ok(curedSeen && keptSeen, "手術時の古傷50%解消がシードにより両方に分岐する");
    // 投手も velocity が戻る
    for (let i = 0; i < 3; i++) advanceWeek(Gp, { action: "rest" });
    ok(Math.abs(pp.ab.velocity - velBefore) < 1e-6, "投手の球速lossも手術で戻る");
  },

  "状況の一行：優勝争い・記録挑戦中・ポジション争い・タイトル争い"() {
    const G = newCareer("it-ctx-1", HERO);
    const p = heroOf(G);
    const lg = CONFIG.teams[p.teamId].league;
    const sameLg = G.L.teams.filter((t) => t.league === lg);

    // 優勝争いの最中（公式戦終盤・首位と2ゲーム差）
    G.L.phase = "regular";
    G.L.day = 120;
    G.week = phaseWeek("seasonSecond", -3, CONFIG);
    const topTeam = sameLg.find((t) => t.id !== p.teamId);
    for (const t of sameLg) t.rec = { w: 60, l: 65, t: 0, rs: 420, ra: 460 };
    topTeam.rec = { w: 75, l: 50, t: 0, rs: 500, ra: 420 };
    G.L.teams[p.teamId].rec = { w: 73, l: 52, t: 0, rs: 480, ra: 430 };

    // 記録に挑戦中（連続安打）
    G.L.streaks.hit[p.id] = 24;
    p.life.hitStreak = 24;

    // タイトル争い中（一軍で本塁打1位）
    p.level = "active";
    p.life.status = "starter";
    p.s.pa = 400;
    p.s.ab = 360;
    p.s.h = 110;
    p.s.hr = 45;

    // ポジション争い：劣勢
    ensurePosBattle(G.L, p, G.week, CONFIG);
    const rivalTeam = sameLg.find((t) => t.id !== p.teamId);
    p.life.posBattle.rivalId = rivalTeam.players[0];
    const rival = G.L.players[p.life.posBattle.rivalId];
    rival.role = "f";
    rival.pos = p.pos;
    for (const k of CONFIG.ability.keys) { rival.ab[k] = 95; p.ab[k] = 45; }

    const lines = injuryContextLines(G);
    const kinds = new Set(lines.map((x) => x.kind));
    ok(kinds.has("pennant"), "優勝争いの最中が出る");
    ok(kinds.has("record"), "記録に挑戦中が出る");
    ok(kinds.has("title"), "タイトル争い中が出る");
    ok(kinds.has("posBattle"), "ポジション争いが出る");
    ok(injuryContextLine(G).includes("優勝争いの最中"), "最優先の1行が返る");
  },

  "新聞の見出し：男女共通表現・禁止語なし"() {
    for (const heroDef of [HERO, HERO_F]) {
      for (const plan of ["rest", "early", "surgery"]) {
        const G = newCareer(`it-news-${heroDef.gender || "m"}-${plan}`, heroDef);
        const p = heroOf(G);
        p.life.money = 5000;
        p.life.injury = { id: "major", name: "重傷", weeksLeft: 8, weeks: 8, loss: { power: -3 }, pendingPlan: true };
        const res = applyTreatment(G, plan);
        ok(res.issue && res.issue.head, "新聞記事が作られる");
        const txt = `${res.issue.head} ${res.issue.sub} ${res.issue.body.join(" ")}`;
        ok(!/スロット|虹|博士|彼女|彼氏|男|女/.test(txt), `不適切・性別固定表現なし: ${txt}`);
      }
    }
  },

  "おまかせ（runWeeks）ではケガ時にじっくり治すを自動で選び、止まらない追加待機にならない"() {
    const G = newCareer("it-batch-1", HERO);
    const p = heroOf(G);
    // 1週目で確実にケガを起こすため疲労MAX＋ケガ確率高めの状態で1週進める
    p.life.fatigue = 100;
    const origThreshold = CONFIG.injury.threshold;
    const origBase = CONFIG.injury.base;
    CONFIG.injury.threshold = 0;
    CONFIG.injury.base = 10;
    try {
      const res = runWeeks(G, { action: "batting" }, 3);
      ok(res.weeks.length >= 1, "1週進んでケガで止まる");
      equal(res.stop, "ケガをした");
      if (p.life.injury && (p.life.injury.weeks ?? 0) >= 3) {
        equal(p.life.injury.plan, "rest", "おまかせでは自動でじっくり治すが選ばれる");
        equal(pendingTreatment(p), false, "未選択のまま残らない");
      }
    } finally {
      CONFIG.injury.threshold = origThreshold;
      CONFIG.injury.base = origBase;
    }
  },

  "実績「不屈のカムバック」：手術復帰した同じ年に一軍に戻ると達成・別年では未達成"() {
    // 同じ年に一軍に戻る → 達成
    const G1 = newCareer("it-ach-1", HERO);
    const p1 = heroOf(G1);
    p1.life.money = 3000;
    p1.life.injury = { id: "major", name: "重傷", weeksLeft: 1, weeks: 8, plan: "surgery", loss: { contact: -3 } };
    p1.injured = true;
    p1.level = "active";
    p1.life.status = "bench";
    const s1 = advanceWeek(G1, { action: "rest" });
    equal(s1.rep.healed, true);
    ok(p1.life.achievements.surgery_comeback, "同じ年に一軍にいれば不屈のカムバック達成");

    // 手術復帰した年に二軍のまま、翌年一軍に上がった場合は未達成
    const G2 = newCareer("it-ach-2", HERO);
    const p2 = heroOf(G2);
    p2.life.surgeryReturnYear = 1;
    G2.L.year = 2;
    p2.level = "active";
    p2.life.status = "bench";
    advanceWeek(G2, { action: "rest" });
    ok(!p2.life.achievements.surgery_comeback, "別の年に一軍に戻った場合は付かない");
  },

  "古いセーブ互換（plan・lossなしでも壊れずrng非消費）と架空選手の試合計算不変"() {
    const G = newCareer("it-save-1", HERO);
    const p = heroOf(G);
    p.life.injury = { id: "major", name: "重傷", weeksLeft: 4, weeks: 4 };
    p.injured = true;

    const loaded = deserialize(serialize(G));
    const lp = heroOf(loaded);
    equal(pendingTreatment(lp), false, "古いセーブでは選択小窓が出ない");
    equal(lp.life.injury.plan, undefined, "planなし＝いつもの");
    equal(JSON.stringify(loaded.rng.getState()), JSON.stringify(G.rng.getState()), "読み込みでrng非消費");

    const s = advanceWeek(loaded, { action: "rest" });
    equal(s.rep.forcedRest, true);
    equal(lp.life.injury.weeksLeft, 3, "通常どおり1週減る");

    // 架空選手の試合計算・ケガが不変（同じシードの2リーグで結果一致）
    const L1 = createLeague(Rng.fromSeed("it-npc-inv"));
    const L2 = createLeague(Rng.fromSeed("it-npc-inv"));
    const r1 = Rng.fromSeed("it-npc-day");
    const r2 = Rng.fromSeed("it-npc-day");
    for (let d = 0; d < 10; d++) {
      playDay(L1, r1);
      playDay(L2, r2);
    }
    equal(JSON.stringify(L1.teams.map((t) => t.rec)), JSON.stringify(L2.teams.map((t) => t.rec)), "架空リーグの勝敗が不変");
  },

  "UI：小窓（状況1行・お金不足手術の無効化）とホームの治し方表示"() {
    const dom = makeDomMocks();
    try {
      const G = newCareer("it-ui-1", HERO);
      const p = heroOf(G);
      G.L.phase = "regular";
      G.L.day = 120;
      G.week = phaseWeek("seasonSecond", -3, CONFIG);
      const lg = CONFIG.teams[p.teamId].league;
      const sameLg = G.L.teams.filter((t) => t.league === lg);
      const topTeam = sameLg.find((t) => t.id !== p.teamId);
      for (const t of sameLg) t.rec = { w: 60, l: 65, t: 0, rs: 420, ra: 460 };
      topTeam.rec = { w: 75, l: 50, t: 0, rs: 500, ra: 420 };
      G.L.teams[p.teamId].rec = { w: 74, l: 51, t: 0, rs: 490, ra: 430 };

      p.life.salary = 10000;
      p.life.money = 100; // 手術500万円に足りない
      p.life.injury = { id: "major", name: "重傷", weeksLeft: 8, weeks: 8, loss: { contact: -4 }, pendingPlan: true };
      p.injured = true;

      const app = {
        S: { G, settings: { speed: "fast", peekHintSeen: true }, params: {} },
        go: () => {},
        refresh: () => {},
        save: async () => {},
      };

      injuryTreatmentDialog(app);
      const dialog = dom.body.querySelector(".dialog");
      ok(dialog, "治し方選択の小窓が開く");
      const ctxEl = dialog.querySelector(".injury-context-line");
      ok(ctxEl && ctxEl.textContent.includes("優勝争いの最中"), "小窓に状況の1行が出る");

      const opts = dialog.querySelectorAll(".camp-opt");
      equal(opts.length, 3, "重傷なので3つの選択肢が出る");
      equal(opts[2].disabled, true, "お金不足の手術ボタンはdisabledになる");
      ok(opts[2].textContent.includes("お金が足りない"), "お金不足の理由が表示される");

      // 小窓を消してホーム画面に治し方が表示されるか確認
      dom.body.querySelector(".overlay").remove();
      p.life.injury.pendingPlan = false;
      p.life.injury.plan = "surgery";
      p.life.injury.weeksLeft = 5;

      const homeOut = homeScreen(app);
      const wrap = new dom.MockEl("div");
      wrap.append(...homeOut.body);
      ok(wrap.textContent.includes("🩹 手術後のリハビリ"), "ホームのケガ表示に治し方が出る");
      ok(injuryPlanStatusText(p.life.injury, true).includes("🩹 手術後のリハビリ あと5週"), "短縮表示も正しい");
    } finally {
      dom.restore();
    }
  },
};
