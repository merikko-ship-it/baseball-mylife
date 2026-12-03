import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { newCareer } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { breakingFromPitches, fitPitches, ensurePitches, pickBreaking, pitchEffect, pitchNames } from "../src/core/league/pitches.js";
import { choosePitch } from "../src/core/league/atbat.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "hs1" };
const pitchers = (G) => Object.values(G.L.players).filter((p) => p.role === "p");

export const tests = {
  "投手はみな変化球を1〜5つ、変化量1〜7で持ち、能力の「変化球」とおおよそ合う": () => {
    const G = newCareer("pitch1", HERO);
    const names = pitchNames();
    let err = 0;
    for (const p of pitchers(G)) {
      ok(p.pitches.length >= 1 && p.pitches.length <= 5, `球種の数 ${p.pitches.length}`);
      ok(new Set(p.pitches.map((x) => x.name)).size === p.pitches.length, "同じ球種が2つ");
      for (const x of p.pitches) ok(names.includes(x.name) && x.lv >= 1 && x.lv <= 7, `${x.name}${x.lv}`);
      err += Math.abs(breakingFromPitches(p.pitches) - p.ab.breaking);
    }
    ok(err / pitchers(G).length < 1.5, `変化球とのずれ ${err / pitchers(G).length}`);
    ok(Object.values(G.L.players).filter((p) => p.role === "f").every((p) => !p.pitches), "野手が球種を持っている");
  },

  "変化球が伸びると変化量が上がり、持っていた球種は消えない": () => {
    const G = newCareer("pitch2", HERO);
    const p = pitchers(G).find((x) => x.ab.breaking < 50);
    const before = p.pitches.map((x) => x.name);
    p.ab.breaking = 85;
    fitPitches(p);
    ok(before.every((n) => p.pitches.some((x) => x.name === n)), "球種が消えた");
    ok(breakingFromPitches(p.pitches) >= 80, `変化量が上がらない ${JSON.stringify(p.pitches)}`);
  },

  "球種は選手ごとに決まっていて、古いセーブ（球種なし）を読み込むと同じものが配られる": () => {
    const G = newCareer("pitch3", HERO);
    const want = Object.fromEntries(pitchers(G).map((p) => [p.id, JSON.stringify(p.pitches)]));
    const o = JSON.parse(serialize(G));
    for (const p of Object.values(o.L.players)) delete p.pitches;
    const G2 = deserialize(JSON.stringify(o));
    for (const p of pitchers(G2)) equal(JSON.stringify(p.pitches), want[p.id], `${p.name} の球種`);
  },

  "勝負球は変化量の大きい球種ほど選ばれ、変化量が大きいほど三振が増えて安打が減る": () => {
    const p = { id: 1, role: "p", ab: { velocity: 50, control: 50, stamina: 50, breaking: 60, mental: 50 }, pitches: [{ name: "スライダー", lv: 6 }, { name: "カーブ", lv: 1 }] };
    const rng = Rng.fromSeed("pick");
    let big = 0;
    for (let i = 0; i < 2000; i++) if (pickBreaking(rng, p).lv === 6) big++;
    ok(big > 1800, `変化量6が選ばれた回数 ${big}`);
    const hi = pitchEffect({ kind: "break", name: "スライダー", lv: 7 });
    const lo = pitchEffect({ kind: "break", name: "スライダー", lv: 1 });
    ok(hi.k > lo.k && hi.hit < lo.hit, "変化量の効きが逆");
    equal(pitchEffect({ kind: "fast", name: "ストレート", lv: 0 }), null);
    const c = choosePitch(rng, p);
    ok(c.kind === "fast" ? c.name === "ストレート" : p.pitches.some((x) => x.name === c.name && x.lv === c.lv));
  },

  "リーグ全体で平均すると、球種の補正はほぼ±0": () => {
    const G = newCareer("pitch5", HERO);
    const ps = pitchers(G).filter((p) => p.level === "active");
    const rng = Rng.fromSeed("avg");
    let k = 0, hit = 0, hr = 0;
    const N = 40000;
    for (let i = 0; i < N; i++) {
      const e = pitchEffect(choosePitch(rng, ps[i % ps.length])) || { k: 1, hit: 1, hr: 1 };
      k += e.k; hit += e.hit; hr += e.hr;
    }
    for (const [name, v] of [["三振", k], ["安打", hit], ["本塁打", hr]]) ok(Math.abs(v / N - 1) < 0.015, `${name}の補正の平均 ${(v / N).toFixed(3)}`);
  },
};
