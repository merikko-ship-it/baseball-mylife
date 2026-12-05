import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { weekInfo } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek, startWeek, finishWeek } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { finishWinter, lastLesson } from "../src/core/hero/events.js";
import { pendingTodo, runWeeks } from "../src/core/batch.js";
import { skillDef, forRole, grade } from "../src/core/league/skills.js";
import { issueList } from "../src/core/newspaper.js";
import {
  hasLegendNote,
  grantLegendNote,
  pendingMountainCamp,
  maybeOfferMountainCamp,
  expireMountainCampOffer,
  answerMountainCamp,
} from "../src/core/hero/mountainCamp.js";
import { personSvg } from "../src/ui/people.js";
import { renderItemSvg } from "../src/ui/svgBridge.js";
import { sceneViewHtml, pickWeekScene } from "../src/ui/scene.js";
import { createMountainCampReel } from "../src/ui/screens/mountainCamp.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "架空 健太", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const PITCHER = { role: "p", name: "架空 剛", hand: "右投右打", type: "fastball", draftClass: "col1" };
const FORBIDDEN_WORDS = ["医者", "手術", "薬", "クリニック", "博士"];

function assertNoForbiddenWords(text) {
  for (const w of FORBIDDEN_WORDS) {
    ok(!String(text).includes(w), `禁則語「${w}」が含まれている: ${text}`);
  }
}

function createSimpleMockDom() {
  class MockNode {}
  class El extends MockNode {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase();
      this.className = "";
      this.hidden = false;
      this.disabled = false;
      this.children = [];
      this.listeners = new Map();
      this.attrs = {};
      this.style = { transition: "", transform: "" };
      this.classList = {
        add: (...names) => {
          const cur = new Set(this.className.split(/\s+/).filter(Boolean));
          for (const n of names) if (n) cur.add(n);
          this.className = [...cur].join(" ");
        },
        contains: (name) => this.className.split(/\s+/).includes(name),
      };
    }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    append(...items) {
      for (const it of items) {
        if (it == null) continue;
        this.children.push(typeof it === "string" ? { textContent: it } : it);
      }
    }
    click() {
      if (this.onclick) this.onclick();
      for (const fn of this.listeners.get("click") || []) fn();
    }
  }
  return {
    MockNode,
    doc: {
      createElement: (tag) => new El(tag),
      createTextNode: (t) => ({ textContent: String(t) }),
    },
  };
}

function withDom(fn) {
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const mock = createSimpleMockDom();
  globalThis.document = mock.doc;
  globalThis.Node = mock.MockNode;
  try {
    return fn();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevNode === undefined) delete globalThis.Node;
    else globalThis.Node = prevNode;
  }
}

export const tests = {
  "CONFIG.mountainCampが揃っており、医者・手術・薬の表現がコードと文章に入っていない": () => {
    const M = CONFIG.mountainCamp;
    equal(M.annualChance, 0.25);
    equal(M.baseSuccessChance, 0.3);
    equal(M.noteSuccessChance, 0.95);
    equal(M.abilityChance, 0.6);
    equal(M.abilityGain[0], 8);
    equal(M.abilityGain[1], 15);
    equal(M.failInjuryChance, 0.5);
    equal(M.failInjuryWeeks[0], 3);
    equal(M.failInjuryWeeks[1], 6);
    equal(M.failAbilityLoss[0], 3);
    equal(M.failAbilityLoss[1], 5);

    const coreSrc = readFileSync(new URL("../src/core/hero/mountainCamp.js", import.meta.url), "utf8");
    const uiSrc = readFileSync(new URL("../src/ui/screens/mountainCamp.js", import.meta.url), "utf8");
    assertNoForbiddenWords(coreSrc);
    assertNoForbiddenWords(uiSrc);
  },

  "発生条件：オフの最終週を除く週で年1回まで、年間約25%・ケガ中やウインター中は出ず、未回答で期限切れ": () => {
    const G0 = newCareer("mcamp-phase", HERO);
    const p0 = heroOf(G0);
    // オフ以外（週0〜37）では出ない
    for (let w = 0; w < 38; w++) {
      equal(maybeOfferMountainCamp(G0, weekInfo(w), Rng.fromSeed(`hit-${w}`), CONFIG, { year: 1, week: w }), null);
    }
    // オフ最終週（week 40）では出ない
    equal(maybeOfferMountainCamp(G0, weekInfo(40), Rng.fromSeed("w40"), CONFIG, { year: 1, week: 40 }), null);

    // ウインターリーグ中は出ない
    p0.life.winter = { weeksLeft: 2, keys: ["contact", "power"], score: 3 };
    equal(maybeOfferMountainCamp(G0, weekInfo(38), Rng.fromSeed("win-block"), CONFIG, { year: 1, week: 38 }), null);
    p0.life.winter = null;

    // ケガ中は出ない
    p0.life.injury = { id: "minor", name: "軽傷", weeksLeft: 1, weeks: 1 };
    equal(maybeOfferMountainCamp(G0, weekInfo(38), Rng.fromSeed("inj-block"), CONFIG, { year: 1, week: 38 }), null);
    p0.life.injury = null;

    // 年間発生率（オフ2週を通じて約25%）
    let yearlyHits = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const G = newCareer(`mcamp-rate-${i}`, HERO);
      let got = false;
      for (const w of [38, 39]) {
        const off = maybeOfferMountainCamp(G, weekInfo(w), Rng.fromSeed(`r-${i}-${w}`), CONFIG, { year: 1, week: w });
        if (off) {
          got = true;
          // 同じ年に2回目は起きない
          equal(maybeOfferMountainCamp(G, weekInfo(39), Rng.fromSeed(`r2-${i}`), CONFIG, { year: 1, week: 39 }), null);
          break;
        }
      }
      if (got) yearlyHits++;
    }
    ok(yearlyHits >= 70 && yearlyHits <= 130, `年間発生回数が想定外: ${yearlyHits}/${N}`);

    // 未回答で次の週に進むと期限切れになる
    const Gexp = newCareer("mcamp-exp", HERO);
    while (Gexp.week < 38) advanceWeek(Gexp, { action: "rest" });
    const pExp = heroOf(Gexp);
    pExp.life.mountainCampYear = 1;
    pExp.life.mountainCampOffer = { pending: true, year: 1, week: 37 };
    startWeek(Gexp, { action: "rest" });
    const sExp = finishWeek(Gexp);
    equal(pendingMountainCamp(pExp), null);
    ok(sExp.news.some((n) => n.type === "mountainCamp" && n.action === "expired"), "期限切れニュースが出ていない");
  },

  "成功率と伝説の練習ノート：ノートなし約30%、ノートあり約95%で消費、使わなければ残り辞退もできる": () => {
    const N = 400;
    let baseSucc = 0;
    for (let i = 0; i < N; i++) {
      const G = newCareer(`mcamp-base-${i}`, HERO);
      const p = heroOf(G);
      p.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
      const r = answerMountainCamp(G, { choice: "accept", useNote: false }, Rng.fromSeed(`ans-b-${i}`));
      if (r.success) baseSucc++;
    }
    ok(baseSucc >= 95 && baseSucc <= 145, `通常成功率が30%前後でない: ${baseSucc}/${N}`);

    let noteSucc = 0;
    for (let i = 0; i < N; i++) {
      const G = newCareer(`mcamp-note-${i}`, HERO);
      const p = heroOf(G);
      p.life.legendNote = true;
      p.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
      const r = answerMountainCamp(G, { choice: "accept", useNote: true }, Rng.fromSeed(`ans-n-${i}`));
      equal(hasLegendNote(p), false, "使ったノートが消費されていない");
      equal(r.usedNote, true);
      if (r.success) noteSucc++;
    }
    ok(noteSucc >= 360 && noteSucc <= 395, `ノートあり成功率が95%前後でない: ${noteSucc}/${N}`);

    // ノートを持っていても使わずに受けると残る・辞退しても残る
    const Gkeep = newCareer("mcamp-keep", HERO);
    const pKeep = heroOf(Gkeep);
    pKeep.life.legendNote = true;
    pKeep.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
    answerMountainCamp(Gkeep, { choice: "accept", useNote: false }, Rng.fromSeed("k1"));
    equal(hasLegendNote(pKeep), true);

    pKeep.life.mountainCampOffer = { pending: true, year: 1, week: 39 };
    const dec = answerMountainCamp(Gkeep, "decline");
    equal(dec.accepted, false);
    equal(hasLegendNote(pKeep), true);
    equal(pendingMountainCamp(pKeep), null);
  },

  "成功の中身：能力+8〜15（伸びしろ残あり優先・伸びしろ超え可・最大値100を超えない）と特殊能力（金特級も候補）": () => {
    // 伸びしろ残あり優先・伸びしろ超え・最大値100上限
    const Gcap = newCareer("mcamp-cap", HERO);
    const pCap = heroOf(Gcap);
    for (const k of CONFIG.ability.keys) {
      pCap.ab[k] = 95;
      pCap.pot[k] = 95;
    }
    pCap.ab.power = 82;
    pCap.pot.power = 85; // これだけ伸びしろ残がある（+3だが+8〜15でpotを超えて90〜97になる）
    let hitPower = false;
    for (let i = 0; i < 60; i++) {
      const Gc = newCareer(`mcamp-cap-${i}`, HERO);
      const pc = heroOf(Gc);
      for (const k of CONFIG.ability.keys) { pc.ab[k] = 95; pc.pot[k] = 95; }
      pc.ab.power = 82; pc.pot.power = 85;
      pc.life.legendNote = true;
      pc.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
      const r = answerMountainCamp(Gc, "accept-note", Rng.fromSeed(`cap-ans-${i}`));
      if (r.success && r.reward === "ability") {
        equal(r.key, "power", "伸びしろ残ありの能力が優先されていない");
        ok(r.gain >= 8 && r.gain <= 15, `上がり幅が範囲外: ${r.gain}`);
        ok(pc.ab.power > pc.pot.power, "伸びしろ上限を超えられるはず");
        ok(pc.ab.power <= CONFIG.ability.max, "能力の最大値100を超えた");
        hitPower = true;
        break;
      }
    }
    ok(hitPower, "能力成功パターンを引けなかった");

    // すでに96の能力があっても最大値100を超えない
    for (let i = 0; i < 60; i++) {
      const Gmax = newCareer(`mcamp-max-${i}`, HERO);
      const pm = heroOf(Gmax);
      for (const k of CONFIG.ability.keys) { pm.ab[k] = 96; pm.pot[k] = 98; }
      pm.life.legendNote = true;
      pm.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
      const r = answerMountainCamp(Gmax, "accept-note", Rng.fromSeed(`max-ans-${i}`));
      if (r.success && r.reward === "ability") {
        ok(pm.ab[r.key] <= CONFIG.ability.max, `最大値100を超えた: ${pm.ab[r.key]}`);
        break;
      }
    }

    // 能力60% / 特殊能力40% と 上位型・金特級候補（野手・投手）
    let abCnt = 0, skCnt = 0, superCnt = 0;
    for (let i = 0; i < 200; i++) {
      const Gs = newCareer(`mcamp-mix-${i}`, i % 2 === 0 ? HERO : PITCHER);
      const ps = heroOf(Gs);
      ps.life.legendNote = true;
      ps.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
      const r = answerMountainCamp(Gs, "accept-note", Rng.fromSeed(`mix-${i}`));
      if (!r.success) continue;
      if (r.reward === "ability") abCnt++;
      else if (r.reward === "skill") {
        skCnt++;
        const d = skillDef(r.skillId);
        ok(d.kind !== "minus", "マイナス型が候補に入った");
        ok(forRole(d, ps.role), `役割に合わない特殊能力: ${d.id} for ${ps.role}`);
        if (d.kind === "super") superCnt++;
      }
    }
    ok(abCnt > 80 && skCnt > 45, `能力と特能の比率が偏っている: ab=${abCnt}, sk=${skCnt}`);
    ok(superCnt > 5, `上位型・金特級が候補に出ていない: ${superCnt}`);
  },

  "失敗の中身：ケガ（3〜6週）と能力ダウン（−3〜5）がほぼ半々で、能力最小値未満にならない": () => {
    let injCnt = 0, downCnt = 0;
    for (let i = 0; i < 200; i++) {
      const G = newCareer(`mcamp-fail-${i}`, i % 3 === 0 ? PITCHER : HERO);
      const p = heroOf(G);
      p.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
      const r = answerMountainCamp(G, { choice: "accept", useNote: false }, Rng.fromSeed(`fail-${i}`));
      if (r.success) continue;
      if (r.penalty === "injury") {
        injCnt++;
        ok(r.weeks >= 3 && r.weeks <= 6, `ケガ週数が3〜6でない: ${r.weeks}`);
        equal(p.life.injury.weeksLeft, r.weeks);
        equal(p.injured, true);
      } else if (r.penalty === "ability") {
        downCnt++;
        ok(r.loss >= 1 && r.loss <= 5, `能力ダウン幅が想定外: ${r.loss}`);
        ok(p.ab[r.key] >= CONFIG.ability.min, "能力が最小値を下回った");
      }
    }
    ok(injCnt >= 40 && downCnt >= 40, `失敗時のケガ・能力ダウン比率が偏っている: inj=${injCnt}, down=${downCnt}`);
  },

  "伝説の練習ノート：先輩の最後の教えとウインターリーグ大活躍で1冊まで入手できる": () => {
    // 1. ウインターリーグ：しきい値未満ではもらえず、大活躍でもらえ、2冊目は増えない
    const Gw = newCareer("mcamp-win-note", HERO);
    const pw = heroOf(Gw);
    pw.life.winter = { weeksLeft: 0, keys: ["contact", "power"], score: CONFIG.mountainCamp.winterGreatScore - 0.1 };
    const lowNews = finishWinter(pw);
    equal(hasLegendNote(pw), false);
    ok(!lowNews.some((n) => n.type === "mountainCamp"));

    pw.life.winter = { weeksLeft: 0, keys: ["contact", "power"], score: CONFIG.mountainCamp.winterGreatScore };
    const highNews = finishWinter(pw);
    equal(hasLegendNote(pw), true);
    ok(highNews.some((n) => n.type === "mountainCamp" && n.action === "note"));

    // 2冊目は増えない
    equal(grantLegendNote(pw, "winter"), null);

    // 2. 先輩の最後の教え
    let Gl = null;
    for (let i = 0; i < 30; i++) {
      const cand = newCareer(`mcamp-last-${i}`, HERO);
      if (heroOf(cand).life.mentor) { Gl = cand; break; }
    }
    ok(Gl, "先輩が見つからない");
    const pl = heroOf(Gl);
    const m = Gl.L.players[pl.life.mentor.id];
    const saved = { id: m.id, name: m.name, affinity: 80, ab: { ...m.ab }, skills: { ...(m.skills || {}) } };
    Gl.L.teams[m.teamId].players.splice(Gl.L.teams[m.teamId].players.indexOf(m.id), 1);
    delete Gl.L.players[m.id];
    const lNews = lastLesson(Gl, saved, Rng.fromSeed("ll-note"));
    equal(hasLegendNote(pl), true);
    ok(lNews.some((n) => n.type === "mountainCamp" && n.action === "note" && n.text.includes("伝説の練習ノート")));
  },

  "新聞見出しとまとめて進める（pendingTodo・停止判定）が連携する": () => {
    const G = newCareer("mcamp-news", HERO);
    const p = heroOf(G);
    p.life.legendNote = true;
    p.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
    equal(pendingTodo(G), "秘境の特訓の誘い");
    const r = answerMountainCamp(G, "accept-note", Rng.fromSeed("news-1"));
    const issues = issueList(G);
    ok(issues.some((x) => x.kind === "mountainCamp" && x.head.length > 0), "新聞に秘境の特訓の号がない");
    assertNoForbiddenWords(issues.find((x) => x.kind === "mountainCamp").head);
    assertNoForbiddenWords(r.news[0].text);

    // まとめて進める：他の「やること」を片づけた状態で誘いが出れば pendingTodo が返り、batch で止まる
    const Gb = newCareer("mcamp-batch", HERO);
    while (Gb.week < 38) advanceWeek(Gb, { action: "rest" });
    const pb = heroOf(Gb);
    pb.life.contract = null;
    pb.life.campChoice = false;
    pb.life.dilemma = null;
    pb.life.scandal = null;
    pb.life.winterOffer = false;
    pb.life.meetOffer = null;
    pb.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
    equal(pendingTodo(Gb), "秘境の特訓の誘い");
    // runWeeks の途中で誘いが出るシードを探して、止まることを確かめる
    let stopped = false;
    for (let i = 0; i < 40; i++) {
      const Gt = newCareer(`mcamp-stop-${i}`, HERO);
      while (Gt.week < 38) advanceWeek(Gt, { action: "rest" });
      const pt = heroOf(Gt);
      pt.life.contract = null;
      pt.life.campChoice = false;
      pt.life.dilemma = null;
      pt.life.scandal = null;
      pt.life.winterOffer = false;
      pt.life.meetOffer = null;
      const res = runWeeks(Gt, { action: "rest" }, 3);
      if (pendingMountainCamp(pt)) {
        ok(res.stop !== null, "秘境の特訓の誘いで runWeeks が止まらなかった");
        stopped = true;
        break;
      }
    }
    ok(stopped, "runWeeks 途中で秘境の特訓が発生するケースが見つからなかった");
  },

  "古いセーブ互換：legendNoteやmountainCampOfferがないセーブを読み込んでも壊れない": () => {
    const G = newCareer("mcamp-old-save", HERO);
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].life.legendNote;
    delete raw.L.players[raw.heroId].life.mountainCampOffer;
    delete raw.L.players[raw.heroId].life.mountainCampYear;
    const loaded = deserialize(JSON.stringify(raw));
    const p = heroOf(loaded);
    equal(hasLegendNote(p), false);
    equal(pendingMountainCamp(p), null);

    // ノート所持と誘い中状態の往復も保存される
    p.life.legendNote = true;
    p.life.mountainCampOffer = { pending: true, year: 1, week: 38 };
    const loaded2 = deserialize(serialize(loaded));
    equal(hasLegendNote(heroOf(loaded2)), true);
    equal(pendingMountainCamp(heroOf(loaded2)).week, 38);
  },

  "挿絵(mountainCamp)・顔(oldMaster)・小物(legendNote)・リール演出が破綻なく動作する": () => {
    const masterSvg = personSvg("oldMaster", { seed: "mountain-master", variant: "hanten", expression: "normal", size: 52 });
    ok(masterSvg.includes("<svg") && masterSvg.includes("</svg>"), "oldMaster SVGが不正");
    const noteSvg = renderItemSvg("legendNote", { size: 40, teamId: 0 });
    ok(noteSvg.includes("<svg") && noteSvg.includes("</svg>"), "legendNote SVGが不正");

    for (const variant of ["success", "fail"]) {
      const html = sceneViewHtml({
        sceneId: "mountainCamp",
        variant,
        time: "day",
        teamId: 0,
        people: [
          { pos: "left", kind: "oldMaster", opts: { seed: "mountain-master", variant: "hanten", expression: variant === "success" ? "smile" : "serious" } },
          { pos: "right", kind: "hero", player: heroOf(newCareer("mcamp-scene", HERO)), opts: { wearCap: false } },
        ],
      });
      ok(html.includes('class="scene-stage"'), `mountainCamp(${variant}) のscene-stageがない`);
      for (const t of CONFIG.teams) {
        ok(!html.includes(t.city) && !html.includes(t.nickname), "球団名が挿絵SVGに混入している");
      }
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      equal(new Set(ids).size, ids.length, "挿絵内のSVG IDが重複している");
    }

    const G = newCareer("mcamp-pick", HERO);
    const p = heroOf(G);
    const picked = pickWeekScene(G, { year: 1, week: 38, rep: { action: "rest" }, news: [{ type: "mountainCamp", action: "success", text: "成功" }] }, p);
    equal(picked.sceneOpts.sceneId, "mountainCamp");
    equal(picked.sceneOpts.variant, "success");

    // リール：fast なら即完了・通常時はタップで即停止
    withDom(() => {
      let fastDone = 0;
      const fastReel = createMountainCampReel({ success: true, reward: "ability", name: "パワー", gain: 10 }, {
        fast: true,
        onDone: () => fastDone++,
      });
      equal(fastDone, 1, "fast時に即完了していない");
      equal(fastReel.isDone(), true);

      let tapDone = 0;
      const normReel = createMountainCampReel({ success: false, penalty: "injury", weeks: 4 }, {
        fast: false,
        reducedMotion: false,
        durationMs: 2400,
        onDone: () => tapDone++,
      });
      equal(tapDone, 0);
      equal(normReel.isDone(), false);
      const winEl = normReel.el.children.find((c) => c.className && c.className.includes("mcamp-window"));
      ok(winEl, "リール窓がない");
      winEl.click();
      equal(tapDone, 1, "タップでリールが止まらない");
      equal(normReel.isDone(), true);
    });
  },
};
