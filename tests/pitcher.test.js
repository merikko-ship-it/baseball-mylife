import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague } from "../src/core/league/season.js";
import { createHero } from "../src/core/hero/create.js";
import { playWeek, availableActions, heroYearEnd } from "../src/core/hero/week.js";
import { breakingRaw, addAbility, velocityKmh, heroKeys } from "../src/core/hero/abilities.js";
import { capOf } from "../src/core/hero/slot.js";
import { autoSpendExp } from "../src/core/hero/upgradeApply.js";
import { ok, equal } from "./assert.js";

const make = (seed, o = {}) => {
  const rng = Rng.fromSeed(seed);
  const L = createLeague(rng);
  const p = createHero(L, rng, { role: "p", name: "試験 投手", hand: "左投左打", type: "fastball", draftClass: "hs1", ...o });
  return { L, p, rng };
};
const near = (a, b) => Math.abs(a - b) < 1e-6;

export const tests = {
  "投手の主人公：投手の5項目と、最初の変化球2つ（変化球派は3つ）。変化球は球種から計算される": () => {
    for (const t of CONFIG.pitcherTypes) {
      const { p } = make("make-" + t.id, { type: t.id, pitches: ["フォーク"] });
      equal(p.role, "p"); equal(p.pos, "投手"); equal(p.throws, "L");
      equal(Object.keys(p.ab).sort().join(), CONFIG.league.pitcherKeys.slice().sort().join());
      equal(p.pitches.length, CONFIG.heroPitch.startPitches + (t.extraPitch || 0), `${t.name}の球種の数`);
      ok(p.pitches.some((x) => x.name === "フォーク"), "選んだ球種がない");
      ok(near(p.ab.breaking, breakingRaw(p.pitches)), "変化球が球種と合わない");
      ok(heroKeys(p).every((k) => p.pot[k] >= p.ab[k]), "伸びしろが今の能力より下");
    }
    equal(velocityKmh(1), 121); equal(velocityKmh(100), 170);
  },

  "投手は投手の練習だけ、野手は野手の練習だけ選べる": () => {
    const { L, p, rng } = make("menu");
    const f = createHero(L, rng, { name: "試験 野手", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "hs1" });
    const shown = (x) => availableActions(x, 10).filter((a) => !a.hidden).map((a) => a.action.id);
    ok(shown(p).includes("pitching") && shown(p).includes("breakingBall") && !shown(p).includes("batting"), `投手 ${shown(p)}`);
    ok(shown(f).includes("batting") && !shown(f).includes("pitching"), `野手 ${shown(f)}`);
    ok(shown(p).includes("rest") && shown(p).includes("mental"), "共通の行動がない");
  },

  "変化球の練習：選んだ球種の変化量が上がり、変化球も上がる。今の上限は超えない": () => {
    const { p, rng } = make("brk");
    const name = p.pitches[1].name;
    const before = p.pitches[1].lv, br = p.ab.breaking;
    let w = 10;
    for (let i = 0; i < 30; i++) {
      p.life.fatigue = 0;
      playWeek(p, rng, { week: w++, action: "breakingBall", pitch: name });
      autoSpendExp(p); // 2026-12-07：練習は経験点。使うと選んだ球種が磨かれる
      ok(p.ab.breaking <= capOf(p, "breaking") + 0.5, "今の上限を大きく超えた");
      ok(p.pitches.every((x) => x.lv <= 7 && x.lv >= 1), "変化量が1〜7の外");
    }
    ok(p.pitches.find((x) => x.name === name).lv > before, "選んだ球種が伸びない");
    ok(p.ab.breaking > br && near(p.ab.breaking, breakingRaw(p.pitches)), "変化球が球種と合わない");
  },

  "変化量が7の球種を磨くと、伸びた分はほかの球種に回る": () => {
    const { p } = make("spill");
    p.pitches = [{ name: "フォーク", lv: 7 }, { name: "カーブ", lv: 2 }];
    p.ab.breaking = breakingRaw(p.pitches);
    const d = addAbility(p, "breaking", 4, CONFIG, { pitch: "フォーク" });
    ok(near(d, 4), `伸びた量 ${d}`);
    equal(p.pitches[0].lv, 7);
    ok(p.pitches[1].lv > 2, "ほかの球種に回らない");
  },

  "新しい球種：練習を続けると覚え、変化球が5つになると選べない": () => {
    const { p, rng } = make("learn");
    let learned = 0, w = 12;
    for (let i = 0; i < 80 && p.pitches.length < CONFIG.heroPitch.learn.max; i++) {
      p.life.fatigue = 0;
      const r = playWeek(p, rng, { week: w++ % 30 + 8, action: "newPitch", pitch: "チェンジアップ" });
      if (r.newPitch) { learned++; ok(p.pitches.find((x) => x.name === r.newPitch).lv === 1, "変化量1から始まらない"); }
    }
    ok(learned >= 3, `覚えた数 ${learned}`);
    ok(p.pitches.some((x) => x.name === "チェンジアップ"), "選んだ球種を覚えていない");
    equal(p.pitches.length, CONFIG.heroPitch.learn.max);
    const a = availableActions(p, 12).find((x) => x.action.id === "newPitch");
    ok(!a.ok && a.reason.includes("これ以上"), "5つでもまだ選べる");
  },

  "投手のケガは肩・ひじ。衰えると変化球は球種ごとに下がる": () => {
    const { p, rng } = make("inj");
    const names = new Set(CONFIG.injury.pitcher.map((s) => s.name));
    let found = null, w = 10;
    for (let i = 0; i < 400 && !found; i++) {
      p.life.injury = null; p.life.fatigue = 100;
      const r = playWeek(p, rng, { week: w++ % 30 + 8, action: "pWeights" });
      if (r.injury) found = r.injury;
    }
    ok(found && names.has(found.name), `ケガ ${found && found.name}`);
    p.age = 36;
    const br = p.ab.breaking;
    heroYearEnd(p, rng);
    ok(p.ab.breaking < br && near(p.ab.breaking, breakingRaw(p.pitches)), "衰えで変化球が球種と合わない");
    ok(p.pitches.every((x) => x.lv >= 1), "変化量が1より下");
  },
};
