import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { makeSchedule, seasonDays } from "../src/core/league/schedule.js";
import { playGame } from "../src/core/league/game.js";
import { createLeague, playFullSeason, offseason, teamPlayers, standings } from "../src/core/league/season.js";
import { buildLineup, effectiveFielding } from "../src/core/league/lineup.js";
import { fieldingRating, positionFit, positionWeightOf, OUTFIELD, OUTFIELD_ANY } from "../src/core/league/player.js";
import { avg } from "../src/core/league/stats.js";
import { ok, equal } from "./assert.js";

const sameLeague = (a, b) => CONFIG.teams[a].league === CONFIG.teams[b].league;

export const tests = {
  "日程：各球団143試合、同じリーグの相手と25試合ずつ、交流戦は3試合ずつ": () => {
    const S = makeSchedule();
    equal(S.length, seasonDays());
    const vs = {};
    const games = new Array(12).fill(0), home = new Array(12).fill(0);
    for (const day of S) {
      const seen = new Set();
      for (const [h, a] of day) {
        ok(!seen.has(h) && !seen.has(a), "同じ日に2試合ある");
        seen.add(h); seen.add(a);
        games[h]++; games[a]++; home[h]++;
        const k = Math.min(h, a) + "-" + Math.max(h, a);
        vs[k] = (vs[k] || 0) + 1;
      }
    }
    games.forEach((g) => equal(g, 143));
    for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) equal(vs[a + "-" + b], sameLeague(a, b) ? 25 : 3, `${a}対${b}`);
    home.forEach((h) => ok(h >= 68 && h <= 75, `本拠地の試合数 ${h}`));
  },

  "試合：同じシードなら同じ結果": () => {
    const L1 = createLeague(Rng.fromSeed("g")), L2 = createLeague(Rng.fromSeed("g"));
    const side = (L, t) => ({ players: teamPlayers(L, t, "active"), rot: 0 });
    const r1 = playGame(Rng.fromSeed(5), side(L1, 0), side(L1, 1), { stat: "s" });
    const r2 = playGame(Rng.fromSeed(5), side(L2, 0), side(L2, 1), { stat: "s" });
    equal(JSON.stringify(r1.line), JSON.stringify(r2.line));
  },

  "試合：イニングごとの得点の合計と、成績の数字が合う": () => {
    const rng = Rng.fromSeed("box");
    const L = createLeague(rng);
    const res = playGame(rng, { players: teamPlayers(L, 0, "active") }, { players: teamPlayers(L, 1, "active") }, { stat: "s" });
    equal(res.line[0].reduce((a, b) => a + b, 0), res.awayScore);
    equal(res.line[1].reduce((a, b) => a + b, 0), res.homeScore);
    let runs = 0, h = 0;
    for (const t of [0, 1]) for (const p of teamPlayers(L, t, "active")) if (p.role === "f") {
      runs += p.s.r; h += p.s.h;
      ok(p.s.pa === p.s.ab + p.s.bb + (p.s.sac || 0), `${p.name} 打席 ${p.s.pa} ≠ 打数 ${p.s.ab} + 四球 ${p.s.bb} + 犠打 ${p.s.sac || 0}`);
    }
    equal(runs, res.awayScore + res.homeScore);
    equal(h, res.hits[0] + res.hits[1]);
    if (!res.tie) ok(res.win && res.lose, "勝ち投手・負け投手がいる");
  },

  "試合：打席の補正（hooks）が効く": () => {
    const rng = Rng.fromSeed("hook");
    const L = createLeague(rng);
    const hero = teamPlayers(L, 0, "active").find((p) => p.role === "f");
    const run = (bonus) => {
      for (const p of Object.values(L.players)) p.s.ab = p.s.h = p.s.pa = 0;
      const hooks = { beforePA: (ctx) => { if (ctx.batter === hero) ctx.mod.contact += bonus; } };
      let ab = 0, h = 0;
      for (let i = 0; i < 150; i++) {
        hero.s.ab = hero.s.h = 0;
        playGame(rng, { players: teamPlayers(L, 0, "active") }, { players: teamPlayers(L, 1, "active") }, { stat: "s", hooks });
        ab += hero.s.ab; h += hero.s.h;
      }
      return h / ab;
    };
    const base = run(0), boosted = run(40);
    ok(boosted > base + 0.05, `補正なし ${base.toFixed(3)} → あり ${boosted.toFixed(3)}`);
  },

  "1シーズン：全球団143試合、ポストシーズンで日本一が決まる、タイトルがある": () => {
    const rng = Rng.fromSeed("season");
    const L = createLeague(rng);
    playFullSeason(L, rng);
    for (const T of L.teams) equal(T.rec.w + T.rec.l + T.rec.t, 143);
    ok(L.post.done && L.post.champion !== null, "日本一が決まっていない");
    const seeds = L.post.seeds.flat();
    ok(seeds.includes(L.post.champion), "上位3球団以外が日本一");
    for (const s of L.post.series) ok(s.winner === s.high || s.winner === s.low);
    for (const lg of [0, 1]) {
      ok(L.awards.titles.some((t) => t.league === lg && t.title === "首位打者"));
      ok(L.awards.mvp.some((t) => t.league === lg));
      equal(L.awards.goldGlove.filter((t) => t.league === lg).length, 8, "守備の名手賞は8つ");
      equal(standings(L, lg)[0].teamId, L.awards.champions[lg]);
    }
    ok(L.allStar && L.allStar.games.length === 2, "オールスター2試合");
    const top = L.awards.titles.find((t) => t.title === "首位打者");
    ok(top.value > 0.28 && top.value < 0.4, `首位打者の打率 ${top.value}`);
  },

  "オフ：人数（野手30・投手30）と一軍（野手13・投手12、捕手2人以上）を保つ": () => {
    const rng = Rng.fromSeed("off");
    const L = createLeague(rng);
    for (let y = 0; y < 3; y++) {
      playFullSeason(L, rng, { farm: false });
      offseason(L, rng);
    }
    equal(L.year, 4);
    for (const T of L.teams) {
      const ps = teamPlayers(L, T.id);
      equal(ps.filter((p) => p.role === "f").length, 30);
      equal(ps.filter((p) => p.role === "p").length, 30);
      const act = teamPlayers(L, T.id, "active");
      equal(act.filter((p) => p.role === "f").length, 13);
      equal(act.filter((p) => p.role === "p").length, 12);
      ok(act.filter((p) => p.pos === "捕手").length >= 2, "一軍の捕手が足りない");
      for (const p of ps) equal(p.s.g, 0, "成績が新しいシーズンで0に戻っていない");
    }
  },

  "リーグ全体の打率がおおむね目安どおり（1シーズン）": () => {
    const rng = Rng.fromSeed("avg");
    const L = createLeague(rng);
    playFullSeason(L, rng, { farm: false, postseason: false });
    let ab = 0, h = 0;
    for (const p of Object.values(L.players)) if (p.role === "f") { ab += p.s.ab; h += p.s.h; }
    const a = avg({ ab, h });
    ok(a > 0.225 && a < 0.27, `打率 ${a.toFixed(3)}`);
  },

  "外野手：左中右のどこを守っても守備力が減らず、設定は3位置の平均": () => {
    ok(!CONFIG.positions.includes(OUTFIELD_ANY), "主人公作成用の positions には外野手を混ぜない");
    for (const pos of OUTFIELD) equal(positionFit(OUTFIELD_ANY, pos), CONFIG.league.positionFit.same, `外野手→${pos}`);
    const avgW = OUTFIELD.reduce((s, k) => s + CONFIG.league.positionWeight[k], 0) / 3;
    ok(Math.abs(positionWeightOf(OUTFIELD_ANY) - avgW) < 1e-9, "positionWeight の平均が一致");
    const prof = CONFIG.league.positionProfile[OUTFIELD_ANY];
    ok(Math.abs(prof.power - 2 / 3) < 1e-9 && Math.abs(prof.speed - 4 / 3) < 1e-9 && Math.abs(prof.arm - 4 / 3) < 1e-9, "positionProfile の平均が一致");
  },

  "外野手：3人の外野手が中堅(守備+走力)・右翼(肩)・左翼(残り)に自動で割り振られ、守備力が減らない": () => {
    const mk = (id, pos, ab) => ({ id, name: `選手${id}`, role: "f", pos, ab: { contact: 72, power: 72, speed: 65, arm: 72, fielding: 75, mental: 65, ...ab } });
    const pit = (id) => ({ id, name: `投手${id}`, role: "p", pos: "投手", ab: { velocity: 65, control: 65, stamina: 70, breaking: 65, mental: 60 } });
    const cfGuy = mk(101, OUTFIELD_ANY, { contact: 66, power: 58, speed: 88, fielding: 86, arm: 60 });
    const rfGuy = mk(102, OUTFIELD_ANY, { contact: 68, power: 70, speed: 62, fielding: 62, arm: 92 });
    const lfGuy = mk(103, OUTFIELD_ANY, { contact: 76, power: 84, speed: 50, fielding: 48, arm: 52 });
    const team = [
      mk(1, "捕手", {}), mk(2, "一塁手", {}), mk(3, "二塁手", {}), mk(4, "三塁手", {}), mk(5, "遊撃手", {}),
      mk(6, "一塁手", { contact: 78, power: 82, fielding: 30, arm: 40 }), // DH
      cfGuy, rfGuy, lfGuy,
      ...Array.from({ length: 8 }, (_, i) => pit(200 + i)),
    ];
    const lu = buildLineup(team, 0);
    equal(lu.byPos["中堅手"].id, cfGuy.id, "守備と走力が高い外野手が中堅手");
    equal(lu.byPos["右翼手"].id, rfGuy.id, "肩力が高い外野手が右翼手");
    equal(lu.byPos["左翼手"].id, lfGuy.id, "残りの外野手が左翼手");
    for (const pos of OUTFIELD) {
      const p = lu.byPos[pos];
      equal(effectiveFielding(p, pos), fieldingRating(p), `${pos}の守備力が減らない`);
    }

    // 専任の中堅手がいる場合は専任を維持し、残りの外野手2人を右翼・左翼に割り振る
    const fixedCf = mk(104, "中堅手", { contact: 72, power: 70, speed: 82, fielding: 85, arm: 70 });
    const lu2 = buildLineup([
      mk(1, "捕手", {}), mk(2, "一塁手", {}), mk(3, "二塁手", {}), mk(4, "三塁手", {}), mk(5, "遊撃手", {}),
      mk(6, "一塁手", { contact: 78, power: 82, fielding: 30, arm: 40 }),
      fixedCf, rfGuy, lfGuy,
      ...Array.from({ length: 8 }, (_, i) => pit(200 + i)),
    ], 0);
    equal(lu2.byPos["中堅手"].id, fixedCf.id, "専任の中堅手はそのまま");
    equal(lu2.byPos["右翼手"].id, rfGuy.id, "残り2人のうち肩が高いほうが右翼手");
    equal(lu2.byPos["左翼手"].id, lfGuy.id, "残りが左翼手");
  },
};
