// 第2弾 N5：投手の特殊能力・タイトル・契約更改・新聞
import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague, playFullSeason } from "../src/core/league/season.js";
import { newMod } from "../src/core/league/game.js";
import { applyPitcherSkills, stealAdjust, practiceCue, forRole } from "../src/core/league/skills.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { evaluate } from "../src/core/hero/contract.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const HERO = { role: "p", name: "試験 投手", hand: "右投右打", type: "fastball", draftClass: "corpHigh" };

export const tests = {
  "投手の特殊能力：場面で効く（得点圏・左打者・終盤・立ち上がり・球種）": () => {
    const c = { skills: { pPinch: "A", vsLeftyP: "B", rise: "A", closeout: true, slowStart: true, wild: true, pickoff: true } };
    const m1 = newMod();
    applyPitcherSkills(m1, c, { risp: true, lefty: true, inning: 8, firstOfStart: false, bf: 5, pitchKind: "fast" });
    ok(m1.pitcher > 10, `得点圏・左・終盤 ${m1.pitcher}`);
    ok(m1.kMul > 1 && m1.hrMul < 1, "球の伸びが効かない");
    ok(m1.bbMul > 1, "四球癖が効かない");
    const m2 = newMod();
    applyPitcherSkills(m2, c, { risp: false, lefty: false, inning: 1, firstOfStart: true, bf: 0, pitchKind: "break" });
    ok(m2.pitcher < 0, `立ち上がり難 ${m2.pitcher}`);
    equal(m2.kMul, 1);
    ok(stealAdjust({}, CONFIG, c).attemptMul < 1, "牽制上手で走られにくくならない");
  },

  "主人公の投手は投手用の特殊能力だけ覚える。入団時はタイプに合った段階型": () => {
    const G = newCareer("n5-learn", HERO);
    const p = heroOf(G);
    equal(p.skills.rise, "C");
    const rng = Rng.fromSeed("n5-learn");
    for (let i = 0; i < 300; i++) practiceCue(p, rng, ["velocity", "mental"], { tier: i % 2 ? "gold" : "rainbow" });
    const ids = Object.keys(p.skills);
    ok(ids.length >= 4, `覚えた数 ${ids.length}`);
    for (const id of ids) ok(forRole(CONFIG.skills.defs.find((d) => d.id === id), "p"), `野手の能力を覚えた ${id}`);
  },

  "1シーズン：最多ホールド・最高勝率・最優秀投手賞が決まる": () => {
    const L = createLeague(Rng.fromSeed("n5-season"));
    playFullSeason(L, Rng.fromSeed("n5-season-play"));
    const names = L.awards.titles.map((t) => t.title);
    ok(names.includes("最多ホールド"), "最多ホールドがない");
    ok(L.awards.bestPitcher.length === 2, "最優秀投手賞が両リーグにない");
    for (const t of L.awards.titles.filter((x) => x.title === "最高勝率")) ok(L.players[t.playerId].s.w >= 10, "10勝未満で最高勝率");
    for (const b of L.awards.bestPitcher) ok(L.players[b.playerId].titles.some((t) => t.name === "最優秀投手賞"));
  },

  "契約更改：先発と中継ぎで式が変わり、防御率が良いほど高い": () => {
    const G = newCareer("n5-contract", HERO);
    const p = heroOf(G), L = G.L;
    const sp = (er) => ({ g: 25, gs: 25, w: 12, l: 6, sv: 0, hld: 0, out: 540, er, r: er, h: 150, bb: 40, so: 150, hr: 12 });
    const good = evaluate(p, L, sp(50)), bad = evaluate(p, L, sp(90));
    ok(good.score > bad.score + 5, `防御率 ${good.score} / ${bad.score}`);
    ok(good.parts.some((x) => x.text.startsWith("先発")), "先発の内訳がない");
    const rp = evaluate(p, L, { g: 60, gs: 0, w: 3, l: 2, sv: 35, hld: 5, out: 180, er: 15, r: 15, h: 40, bb: 15, so: 70, hr: 3 });
    ok(rp.parts.some((x) => x.text === "35セーブ") && rp.parts.some((x) => x.text === "60登板"), JSON.stringify(rp.parts));
    ok(rp.score > 30, `抑えの評価 ${rp.score}`);
  },

  "新聞：投手の主人公が投げた日は投手の見出しになり、中面は投手部門": () => {
    const G = newCareer("n5-paper", HERO);
    const p = heroOf(G);
    for (let w = 0; w < 20; w++) advanceWeek(G, { action: p.life.fatigue > 60 || p.life.injury ? "rest" : "longToss" });
    const games = G.paper.issues.filter((x) => x.kind === "game");
    ok(games.length > 0, "投げた日の号がない");
    ok(games.every((x) => /登板/.test(x.box.season)), "成績ボックスが投手用でない");
    ok(games.some((x) => /失点|奪三振|勝目|勝利|完封|無失点/.test(x.head + x.sub)), games.map((x) => x.head).join("/"));
    const wk = G.paper.issues.find((x) => x.kind === "weekly" && x.leaders);
    equal(wk.leaders.map((x) => x[0]).join(","), "era,w,so");
  },

  "古いセーブ：架空の投手に特殊能力を配る（何度読み込んでも同じ）": () => {
    const G = newCareer("n5-old", HERO);
    const o = JSON.parse(serialize(G));
    delete o.L.pitcherSkills;
    for (const p of Object.values(o.L.players)) if (p.role === "p" && !p.hero) delete p.skills;
    const a = deserialize(JSON.stringify(o)), b = deserialize(JSON.stringify(o));
    const sk = (g) => JSON.stringify(Object.values(g.L.players).filter((p) => p.role === "p").map((p) => p.skills || null));
    equal(sk(a), sk(b));
    ok(Object.values(a.L.players).filter((p) => p.role === "p" && p.skills).length > 50, "配られていない");
  },
};
