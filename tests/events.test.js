import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek, startWeek, finishWeek } from "../src/core/career.js";
import { ensureMentor, weeklyEvents, acceptWinter, declineWinter, finishWinter, lastLesson } from "../src/core/hero/events.js";
import { availableActions } from "../src/core/hero/week.js";
import { blankLine } from "../src/core/hero/trust.js";
import { capOf } from "../src/core/hero/slot.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "中堅手", hand: "右投右打", type: "speed", draftClass: "hs1" };
const perf = () => ({ active: blankLine(), farm: blankLine(), ex: blankLine(), post: blankLine(), allStar: blankLine() });

/** 先輩のいる選手生活を探す */
function withMentor(prefix) {
  for (let i = 0; i < 30; i++) {
    const G = newCareer(prefix + i, HERO);
    if (heroOf(G).life.mentor) return G;
  }
  throw new Error("先輩のいる選手生活が見つからない");
}

export const tests = {
  "先輩は同じ球団の32歳以上の野手から選ばれる": () => {
    const G = withMentor("m");
    const p = heroOf(G), m = G.L.players[p.life.mentor.id];
    ok(m.teamId === p.teamId && m.age >= CONFIG.events.mentor.minAge && m.role === "f" && !m.hero);
    ok(availableActions(p, 10).some((x) => x.action.id === "mentorMeal" && !x.hidden), "先輩と食事が選べない");
    ok(!availableActions(p, 10).find((x) => x.action.id === "mentorTraining").ok, "1月以外に先輩と自主トレができる");
    ok(availableActions(p, 0).find((x) => x.action.id === "mentorTraining").ok, "1月に先輩と自主トレができない");
  },

  "親密度が満タンになると指導を受け、親密度は0に戻る": () => {
    const G = withMentor("lesson");
    const p = heroOf(G);
    p.life.mentor.affinity = 99;
    const before = JSON.stringify([p.ab, p.skills]);
    const ev = weeklyEvents(G, { action: "mentorMeal", spin: null }, perf(), weekInfo(10), Rng.fromSeed("l"));
    ok(ev.news.some((n) => n.type === "lesson"), "指導がない");
    equal(p.life.mentor.affinity, 0);
    ok(JSON.stringify([p.ab, p.skills]) !== before || ev.news.some((n) => n.text.includes("残っていない")), "指導で何も変わらない");
  },

  "覚醒：ゲージが満タンでチャンスの一打があると目覚め、伸びしろの上限も上がる。最大2回": () => {
    const G = newCareer("awake", HERO);
    const p = heroOf(G);
    const rng = Rng.fromSeed("aw");
    let count = 0;
    for (let i = 0; i < 4; i++) {
      p.life.awake = { gauge: 100, count: p.life.awake ? p.life.awake.count : 0 };
      const pf = perf(); pf.active.clutch = 1;
      const potBefore = { ...p.pot };
      const roomBefore = Object.fromEntries(CONFIG.ability.keys.map((k) => [k, capOf(p, k) - p.ab[k]]));
      const ev = weeklyEvents(G, { action: "rest", spin: null }, pf, weekInfo(12), rng);
      if (ev.awakening) {
        count++;
        for (const c of ev.awakening) {
          // 覚醒の後も、練習で伸ばせる残りは減らない（本当の伸びしろに届いたときは別）
          const after = capOf(p, c.key) - p.ab[c.key];
          ok(after >= Math.min(roomBefore[c.key], p.pot[c.key] - p.ab[c.key]) - 1e-9, `${c.name} の練習の残りが減った ${roomBefore[c.key]} → ${after}`);
          ok(c.after >= c.before + CONFIG.events.awaken.gain[0] || c.after === CONFIG.ability.max, `${c.name} ${c.before}→${c.after}`);
          ok(p.pot[c.key] >= potBefore[c.key] + CONFIG.events.awaken.potBonus || p.pot[c.key] === 99, "伸びしろが上がらない");
        }
      }
    }
    equal(count, CONFIG.events.awaken.max, "覚醒の回数");
  },

  "ウインターリーグ：参加中は現地の試合だけ、オフの最後に2つの能力が伸び、春に疲れが残る": () => {
    const G = newCareer("winter", HERO);
    const p = heroOf(G);
    const wStart = phaseWeek("fallCamp", 0);
    while (G.week < wStart) advanceWeek(G, { action: "rest" });
    p.life.winterOffer = true;
    let threw = false;
    try { acceptWinter(G, ["power"]); } catch { threw = true; }
    ok(threw, "1つだけ選んで参加できてしまう");
    const keys = ["power", "speed"];
    acceptWinter(G, keys);
    const before = keys.map((k) => p.ab[k]);
    let wCount = 0;
    let gotYearEnd = false;
    while (G.L.year === 1) {
      const acts = availableActions(p, G.week).filter((x) => x.ok).map((x) => x.action.id);
      if (wCount < CONFIG.events.winter.weeks) {
        ok(acts.length === 1 && (acts[0] === "winter" || acts[0] === "rest"), `選べる行動 ${acts}`);
      }
      wCount++;
      const s = advanceWeek(G, { action: acts[0] });
      if (s.yearEnd) {
        gotYearEnd = true;
        ok(s.yearEnd.news.some((n) => n.type === "winter"), "帰国のお知らせがない");
      }
    }
    ok(gotYearEnd, "年の終わりが来ていない");
    equal(G.week, 0, "年が変わっていない");
    equal(p.life.winter, null);
    ok(keys.every((k, i) => p.ab[k] >= before[i]), "能力が下がった");
    ok(p.life.fatigue >= CONFIG.events.winter.carryFatigue, `春の疲れ ${p.life.fatigue}`);
  },

  "ウインターリーグの誘いを見送れる。答えないまま始まると見送り扱い": () => {
    const G = newCareer("winter2", HERO);
    const p = heroOf(G);
    p.life.winterOffer = true;
    declineWinter(G);
    equal(p.life.winterOffer, false);
    while (G.week < phaseWeek("fallCamp", 0)) advanceWeek(G, { action: "rest" });
    p.life.winterOffer = true;
    startWeek(G, { action: "rest" });
    equal(p.life.winterOffer, false);
    finishWeek(G);
  },

  "ウインターリーグの伸びは伸びしろの上限を超えない": () => {
    const G = newCareer("winter3", HERO);
    const p = heroOf(G);
    p.ab.power = p.pot.power - 2;
    p.life.winter = { weeksLeft: 0, keys: ["power", "speed"], score: 30 };
    finishWinter(p);
    ok(p.ab.power <= p.pot.power, "上限を超えた");
  },

  "若いうちのイベントは壁を破る：今の上限を越えて伸び、練習で伸ばせる残りは減らない": () => {
    const G = newCareer("wall", { ...HERO, draftClass: "hs1" });
    const p = heroOf(G);
    p.age = 19; p.gtype = "late";
    p.potBase.power = 45; p.pot.power = 85;
    p.ab.power = capOf(p, "power"); // 今の上限に届いている
    const roomBefore = capOf(p, "power") - p.ab.power;
    p.life.winter = { weeksLeft: 0, keys: ["power", "speed"], score: 30 };
    const abBefore = p.ab.power;
    finishWinter(p);
    ok(p.ab.power > abBefore + 1, `今の上限で止まった ${abBefore} → ${p.ab.power}`);
    ok(p.ab.power <= p.pot.power, "本当の伸びしろを超えた");
    ok(Math.abs(capOf(p, "power") - p.ab.power - roomBefore) < 1e-9, "練習で伸ばせる残りが変わった");
  },

  "2年目のオフに、コーチが成長の型を教えてくれる": () => {
    const G = newCareer("reveal", HERO);
    let found = null;
    for (let w = 0; w < weeksPerYear() * 2 && !found; w++) {
      const s = advanceWeek(G, { action: "rest" });
      found = s.news.find((n) => n.type === "coach" && n.text.includes("成長の型"));
    }
    ok(found, "成長の型の一言がない");
    ok(found.text.includes(CONFIG.growthTypeNames[heroOf(G).gtype]));
  },

  "先輩が引退したら、親密度が高ければ最後の教えを受ける": () => {
    const G = withMentor("last");
    const p = heroOf(G);
    const m = G.L.players[p.life.mentor.id];
    const saved = { id: m.id, name: m.name, affinity: 80, ab: { ...m.ab }, skills: { ...(m.skills || {}) }, face: { id: m.id, teamId: m.teamId, age: m.age } };
    equal(lastLesson(G, saved, Rng.fromSeed("x")).length, 0, "現役なのに最後の教え");
    const T = G.L.teams[m.teamId];
    T.players.splice(T.players.indexOf(m.id), 1);
    delete G.L.players[m.id];
    const out = lastLesson(G, saved, Rng.fromSeed("x"));
    ok(out.length >= 1 && out[0].text.includes("最後の教え"));
    ok(out.every((n) => n.mentor && n.mentor.id === m.id), "お知らせに引退した先輩の顔の情報がない");
    ok(ensureMentor(G) === null || ensureMentor(G).id !== m.id, "引退した先輩のまま");
  },
};
