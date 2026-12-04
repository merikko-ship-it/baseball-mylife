// 第2弾 N6：投手のイベント（覚醒・先輩・ウインターリーグ）と引退・称号・セーブの概要
import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { newCareer, heroOf, chooseRetire } from "../src/core/career.js";
import { weeklyEvents, ensureMentor, acceptWinter, finishWinter } from "../src/core/hero/events.js";
import { retirementCheck, honorTitle } from "../src/core/hero/retire.js";
import { blankPitchLine } from "../src/core/hero/trust.js";
import { blankPitching } from "../src/core/league/stats.js";
import { saveSummary } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const HERO = { role: "p", name: "試験 投手", hand: "右投右打", type: "fastball", draftClass: "col1" };
const R = CONFIG.retire;
const line = (o) => ({ ...blankPitchLine(), ...o });
const info = { phase: { id: "regular" } };
const setAll = (p, v) => { for (const k of Object.keys(p.ab)) if (k !== "breaking") p.ab[k] = v; };
const season = (G, s) => ({ year: G.L.year, age: heroOf(G).age, teamId: heroOf(G).teamId, s: { ...blankPitching(), ...s } });

export const tests = {
  "覚醒：投手は勝ち・セーブがきっかけになり、新しい球種に目覚めることもある": () => {
    let withPitch = 0, total = 0;
    for (let i = 0; i < 30; i++) {
      const G = newCareer(`n6-aw-${i}`, HERO);
      const p = heroOf(G);
      G.week = 20;
      p.life.awake = { gauge: 100, count: 0 };
      const n = p.pitches.length;
      const ev = weeklyEvents(G, { action: "rest" }, { active: line({ g: 1, w: 1, out: 18 }) }, info, Rng.fromSeed(`n6-aw-r${i}`));
      ok(ev.awakening, "勝ったのに覚醒しない");
      total++;
      const np = ev.awakening.find((c) => c.pitch);
      if (np) {
        withPitch++;
        equal(p.pitches.length, n + 1);
        ok(p.pitches.some((x) => x.name === np.pitch), "覚えた球種がない");
        ok(ev.news.some((x) => x.text.includes(`新球種「${np.pitch}」`)), "知らせに新球種がない");
      }
      for (const c of ev.awakening.filter((c) => !c.pitch)) ok(CONFIG.league.pitcherKeys.includes(c.key), `投手の能力でない ${c.key}`);
    }
    ok(withPitch > 5 && withPitch < total, `新球種 ${withPitch}/${total}`);
  },

  "覚醒ゲージ：二軍で抑えているのに上がれない投手はたまる": () => {
    const G = newCareer("n6-farm", HERO);
    const p = heroOf(G);
    G.week = 20;
    p.life.status = "farm";
    p.life.awake = { gauge: 0, count: 0 };
    weeklyEvents(G, { action: "rest" }, { farm: line({ g: 1, out: 27, r: 0, er: 0 }) }, info, Rng.fromSeed("n6-farm"));
    ok(p.life.awake.gauge > 0, "たまらない");
    const g0 = p.life.awake.gauge;
    weeklyEvents(G, { action: "rest" }, { farm: line({ g: 1, out: 27, r: 9, er: 9 }) }, info, Rng.fromSeed("n6-farm2"));
    equal(p.life.awake.gauge, g0, "打たれたのにたまった");
  },

  "先輩はベテラン投手で、ウインターリーグは投手の能力を伸ばす": () => {
    const G = newCareer("n6-mentor", HERO);
    const p = heroOf(G);
    const m = ensureMentor(G);
    ok(m && G.L.players[m.id].role === "p", "先輩が投手でない");
    p.life.winterOffer = true;
    acceptWinter(G, ["velocity", "control"]);
    p.life.winter.score = 40;
    const before = { v: p.ab.velocity, c: p.ab.control };
    const news = finishWinter(p);
    ok(p.ab.velocity > before.v && p.ab.control > before.c, "伸びない");
    ok(news[0].text.includes("球速"), news[0].text);
  },

  "引退の判定：投手は防御率と登板数で見る": () => {
    const G = newCareer("n6-ret", HERO);
    const p = heroOf(G);
    p.age = R.offerAge;
    setAll(p, 50);
    p.history = [season(G, { g: 30, gs: 0, out: 120, er: 30 })]; // 防御率 6.75
    equal(retirementCheck(G, null)?.type, "offer");
    p.history = [season(G, { g: 30, gs: 0, out: 120, er: 10 })]; // 防御率 2.25
    equal(retirementCheck(G, null), null, "抑えているのに勧められた");
    p.history = [season(G, { g: 5, gs: 5, out: 90, er: 10 })];
    equal(retirementCheck(G, null)?.type, "offer", "登板が少ないのに勧められない");
  },

  "引退のまとめと称号：投手の通算成績・年度別・投手の称号": () => {
    const G = newCareer("n6-sum", HERO);
    const p = heroOf(G);
    p.history = [season(G, { g: 25, gs: 25, w: 12, l: 7, out: 500, er: 50, so: 160 }), { ...season(G, { g: 60, sv: 40, w: 3, l: 2, out: 190, er: 15, so: 80 }), year: G.L.year + 1 }];
    const r = chooseRetire(G, "自ら引退を決めた", 35);
    equal(r.role, "p");
    equal(r.career.w, 15);
    equal(r.career.sv, 40);
    equal(r.seasons[0].era, "2.70");
    ok(!/安打|本塁打/.test(r.honor), r.honor);
    ok(honorTitle({ ...blankPitching(), w: 210, g: 400, out: 9000 }, {}, 18).includes("210勝"));
    ok(honorTitle({ ...blankPitching(), sv: 260, g: 600, out: 2000 }, {}, 15).includes("260セーブ"));
    ok(honorTitle({ ...blankPitching(), w: 80, out: 3000 }, { 最優秀投手賞: 2 }, 12).includes("最優秀投手賞2回"));
    equal(honorTitle({ ...blankPitching() }, {}, 3), "夢を追いかけた野球人");
  },

  "セーブ枠の概要：投手は登板と防御率、立場は投手の呼び名": () => {
    const G = newCareer("n6-meta", HERO);
    const p = heroOf(G);
    ok(saveSummary(G).career.includes("登板"), saveSummary(G).career);
    p.c = { ...blankPitching(), g: 30, w: 8, l: 4, out: 300, er: 30 };
    p.life.status = "core";
    const s = saveSummary(G);
    ok(s.career.includes("8勝4敗") && s.career.includes("防御率2.70"), s.career);
    ok(s.status !== "主力", s.status);
  },
};
