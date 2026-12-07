import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, beginGame, stepGame, pitchOnce, advanceWeek, finishWeek } from "../src/core/career.js";
import { newCount, throwPitch, pinchInput, randomChoice, applyPlan, stayChance, isPinch, pitchMenu } from "../src/core/hero/pitchcall.js";
import { newMod } from "../src/core/league/game.js";
import { ok, equal } from "./assert.js";

const HERO = { role: "p", name: "試験 投手", hand: "右投右打", type: "stamina", draftClass: "corpHigh" };

/** 公式戦の週で、投手の主人公が一軍の先発ローテにいる状態にする */
function inSeason(seed) {
  const G = newCareer(seed, HERO);
  const p = heroOf(G);
  while (G.week < phaseWeek("seasonFirst", 1)) advanceWeek(G, { action: "rest" });
  Object.assign(p.life, { status: "core", pitchRole: "sp", trust: 70, injury: null, fatigue: 0 });
  p.level = "active"; p.injured = false;
  return G;
}

/** 主人公が投げる試合を1週分、answer(e) の答えで進める。出たできごとを返す */
function playWeek(G, answer) {
  startWeek(G, { action: "rest" });
  const evs = [];
  while (beginGame(G, { interactive: true })) {
    let e = stepGame(G, null);
    while (e.type !== "end") {
      evs.push(e);
      e = stepGame(G, answer(e));
    }
  }
  finishWeek(G);
  return evs;
}

export const tests = {
  "1球ずつ：でたらめに投げても打席は必ず終わり、四球・三振の割合がリーグに近い": () => {
    const G = inSeason("pc-rate");
    const p = heroOf(G);
    const bats = Object.values(G.L.players).filter((x) => x.role !== "p").slice(0, 60);
    const rng = Rng.fromSeed("pc-rate");
    const n = 3000;
    let bb = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const st = newCount();
      const ctx = { pitcher: p, batter: bats[i % bats.length], mod: newMod() };
      let guard = 0;
      while (!st.done) { throwPitch(st, randomChoice(rng, p), ctx, rng); ok(++guard < 40, "打席が終わらない"); }
      ok(st.balls <= 4 && st.strikes <= 3, "カウントがおかしい");
      ok(st.log.length > 0 && typeof st.log[0].text === "string");
      if (st.done === "BB") bb++;
      else if (st.done === "K") k++;
      else ok(st.inplay && typeof st.inplay.contact === "number", "打球の補正がない");
      const inp = pinchInput(st);
      equal(inp.pinch.force, st.done);
    }
    ok(bb / n > 0.03 && bb / n < 0.14, `四球率 ${bb / n}`);
    ok(k / n > 0.12 && k / n < 0.32, `三振率 ${k / n}`);
  },

  "1球ずつ：ボール球ばかりなら四球が増え、同じ乱数なら同じ結果": () => {
    const G = inSeason("pc-ball");
    const p = heroOf(G);
    const bt = Object.values(G.L.players).find((x) => x.role !== "p");
    const run = (seed, zone) => {
      const rng = Rng.fromSeed(seed);
      let bb = 0;
      const logs = [];
      for (let i = 0; i < 400; i++) {
        const st = newCount();
        while (!st.done) throwPitch(st, { pitch: "fast", zone }, { pitcher: p, batter: bt, mod: newMod() }, rng);
        if (st.done === "BB") bb++;
        logs.push(st.log.map((x) => x.text).join("/"));
      }
      return { bb, logs: logs.join("|") };
    };
    const a = run("same", "ball"), b = run("same", "ball"), c = run("same", "low");
    equal(a.logs, b.logs);
    ok(a.bb > c.bb * 2, `ボール球 ${a.bb} / 低め ${c.bb}`);
  },

  "ふだんの指示：配球・コースを決めると勝負球が変わり、読みの当たり外れが数えられる": () => {
    const G = inSeason("pc-plan");
    const p = heroOf(G);
    const bt = Object.values(G.L.players).find((x) => x.role !== "p");
    const rng = Rng.fromSeed("plan");
    let right = 0, wrong = 0;
    for (let i = 0; i < 200; i++) {
      const mod = newMod();
      const ctx = { pitcher: p, batter: bt, pitch: { kind: "break", name: "カーブ", lv: 2, loc: "out" }, mod };
      const r = applyPlan(mod, { mix: "fast", loc: "in", approach: "careful" }, ctx, rng);
      equal(ctx.pitch.kind, "fast"); equal(ctx.pitch.loc, "in");
      equal(r.right + r.wrong, 2);
      ok(mod.bbMul > 1, "歩かせてもいいのに四球が増えない");
      right += r.right; wrong += r.wrong;
    }
    ok(right > 0 && wrong > 0, `読み ${right}/${wrong}`);
    ok(isPinch([null, {}, null]) && !isPinch([{}, null, null]));
    ok(pitchMenu(p)[0].id === "fast" && pitchMenu(p).length >= 2);
  },

  "「もう1イニング」：信頼度が高いほど通りやすい": () => {
    const G = inSeason("pc-stay");
    const p = heroOf(G);
    p.life.trust = 20; const lo = stayChance(p);
    p.life.trust = 90; const hi = stayChance(p);
    ok(hi > lo && hi <= CONFIG.heroPitch.direct.stay.max, `${lo} → ${hi}`);
  },

  "試合：投手の主人公は打者ごとに止まり、指示・1球ずつ・降板の頼みが通る": () => {
    const G = inSeason("pc-game");
    const p = heroOf(G);
    let pas = 0, pinches = 0, forced = 0, plans = 0, pulls = 0, stays = 0;
    let lastForce = null;
    for (let w = 0; w < 3; w++) {
      const evs = playWeek(G, (e) => {
        if (e.type === "pull") { pulls++; return { stay: true }; }
        if (e.type === "paResult") {
          if (lastForce) { equal(e.info.after.ev === "BB" || e.info.after.ev === "K", true, `決まった結果にならない ${e.info.after.ev}`); forced++; }
          lastForce = null;
          ok(e.lines.length > 0, "実況がない");
          return null;
        }
        if (!e.info.pitching) return null;
        pas++;
        if (e.info.stay !== null) stays++;
        ok(e.info.opp && e.info.opp.hint, "打者の傾向が出ない");
        if (e.info.pinch) {
          pinches++;
          G.ws.session.count = null;
          let st;
          do st = pitchOnce(G, { pitch: "fast", zone: pinches % 2 ? "ball" : "low" }); while (!st.done);
          if (st.done !== "INPLAY") lastForce = st.done;
          return pinchInput(st);
        }
        plans++;
        return { plan: { mix: pas % 2 ? "fast" : "break", loc: pas % 3 ? "in" : "out", approach: null } };
      });
      if (p.life.fatigue > 60) p.life.fatigue = 0;
      ok(evs.length >= 0);
    }
    ok(pas > 20, `主人公が投げた打者 ${pas}`);
    ok(plans > 0 && pinches > 0, `指示 ${plans} / ピンチ ${pinches}`);
    ok(forced > 0, "1球ずつで決めた四球・三振がない");
    ok(pulls > 0 && stays > 0, `降板の頼み ${pulls} / 答え ${stays}`);
  },
};
