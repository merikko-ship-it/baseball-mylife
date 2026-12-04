// 監督（自動）の起用：守備位置つきのスタメン・打順・先発ローテ・継投の順番
import { CONFIG } from "../config.js";
import { battingRating, fieldingRating, pitchingRating, positionFit, positionWeightOf, OUTFIELD, OUTFIELD_ANY } from "./player.js";
import { teamDefBonus, closerRoleBonus, starterEvalMul, pinchHitEvalMul, pinchRunBonus, defSubBonus } from "./skills.js";

export const DH = "指名打者";

/** 守備位置 pos を p が守るときの実際の守備力 */
export function effectiveFielding(p, pos, cfg = CONFIG) {
  return fieldingRating(p) * positionFit(p.pos, pos, cfg);
}

/** 守備位置 pos で使うときの価値（打力＋守備の大事さに応じた守備力）。スタメン選びと主人公の比較に使う */
export function positionValue(p, pos, cfg = CONFIG) {
  const W = cfg.league.positionWeight;
  const avgW = 1 / Object.keys(W).length;
  return battingRating(p) + 0.4 * (positionWeightOf(pos, cfg) / avgW) * effectiveFielding(p, pos, cfg);
}

/** 外野3枠に入った「外野手」選手どうしを、中堅(守備+走力)・右翼(肩力)・左翼(残り)へ自動で割り振る */
function assignOutfieldSlots(out, pre, cfg) {
  const ofAny = cfg.outfieldPos || OUTFIELD_ANY;
  const flex = out.filter((x) => OUTFIELD.includes(x.pos) && x.p.pos === ofAny && !pre.some((pr) => pr.p === x.p));
  if (flex.length < 2) return;
  const A = cfg.league.outfieldAssign || { cfFielding: 1, cfSpeed: 1, rfArm: 1 };
  const slots = new Set(flex.map((x) => x.pos));
  const rest = flex.slice();
  const pickBest = (score) => {
    let bi = 0;
    for (let i = 1; i < rest.length; i++) if (score(rest[i].p) > score(rest[bi].p)) bi = i;
    return rest.splice(bi, 1)[0];
  };
  if (slots.has("中堅手") && rest.length) {
    pickBest((p) => p.ab.fielding * A.cfFielding + p.ab.speed * A.cfSpeed).pos = "中堅手";
  }
  if (slots.has("右翼手") && rest.length) {
    pickBest((p) => p.ab.arm * A.rfArm).pos = "右翼手";
  }
  if (slots.has("左翼手") && rest.length) {
    rest[0].pos = "左翼手";
  }
}

/** スタメン9人を決める。pre は先に決まっている [{ p, pos }]（主人公など）。返り値は [{ p, pos }] */
function assignPositions(fielders, cfg, pre = []) {
  const W = cfg.league.positionWeight;
  const ofAny = cfg.outfieldPos || OUTFIELD_ANY;
  // pre に「外野手」が来た場合は空き外野枠（中堅→右翼→左翼）へ仮配置し、あとで最適化する
  const fixedPre = [];
  const usedPre = new Set(pre.map((y) => y.pos));
  const normPre = pre.map((x) => {
    if (x.pos !== ofAny) { fixedPre.push(x); return x; }
    const slot = ["中堅手", "右翼手", "左翼手"].find((s) => !usedPre.has(s)) || "左翼手";
    usedPre.add(slot);
    return { p: x.p, pos: slot };
  });
  const order = Object.keys(W).sort((a, b) => W[b] - W[a]).filter((pos) => !normPre.some((x) => x.pos === pos));
  const pool = fielders.filter((p) => !normPre.some((x) => x.p === p));
  const out = normPre.slice();
  for (const pos of order) {
    let best = -1, bestV = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const v = positionValue(p, pos, cfg) * starterEvalMul(p, cfg);
      if (v > bestV) { bestV = v; best = i; }
    }
    if (best < 0) break;
    out.push({ p: pool[best], pos });
    pool.splice(best, 1);
  }
  assignOutfieldSlots(out, fixedPre, cfg);
  // 指名打者：残りでいちばん打てる選手（主人公が指名打者で決まっていれば足さない）
  pool.sort((a, b) => battingRating(b) * starterEvalMul(b, cfg) - battingRating(a) * starterEvalMul(a, cfg));
  if (pool.length && !normPre.some((x) => x.pos === DH)) out.push({ p: pool[0], pos: DH });
  return out;
}

/** 打順：1番は出塁と足、2番はミート、4番はパワー、3・5番は打力、残りは打力順 */
function battingOrder(starters) {
  const rest = starters.slice();
  const take = (score) => {
    let bi = 0;
    for (let i = 1; i < rest.length; i++) if (score(rest[i].p) > score(rest[bi].p)) bi = i;
    return rest.splice(bi, 1)[0];
  };
  const lead = take((p) => p.ab.contact + p.ab.speed);
  const two = take((p) => p.ab.contact * 1.2 + p.ab.mental * 0.3);
  const four = take((p) => p.ab.power);
  const three = take(battingRating);
  const five = take(battingRating);
  rest.sort((a, b) => battingRating(b.p) - battingRating(a.p));
  return [lead, two, three, four, five, ...rest].filter(Boolean);
}

/**
 * 1試合ぶんの起用を決める
 * @param {object[]} players その試合に出られる選手（一軍か二軍）
 * @param {number} rot 先発ローテの何番目か
 * @param {object} force 主人公の起用 { id, mode, pos? }。pos を省くと本来の守備位置。mode は
 *   "bench"（スタメンから外す）/ "start"（必ずスタメン）/ "top"（1〜5番）/ "bottom"（6〜9番）
 */
export function buildLineup(players, rot = 0, cfg = CONFIG, force = null) {
  const R = cfg.league.roster;
  let fielders = players.filter((p) => p.role === "f");
  const forced = force ? fielders.find((p) => p.id === force.id) : null;
  if (forced && force.mode === "bench") fielders = fielders.filter((p) => p !== forced);
  const pitchers = players
    .filter((p) => p.role === "p")
    .sort((a, b) => pitchingRating(b) + 0.25 * b.ab.stamina - (pitchingRating(a) + 0.25 * a.ab.stamina));

  const pre = forced && force.mode !== "bench" ? [{ p: forced, pos: force.pos || forced.pos }] : [];
  const lineup = battingOrder(assignPositions(fielders, cfg, pre));
  if (forced && (force.mode === "top" || force.mode === "bottom")) {
    const i = lineup.findIndex((x) => x.p === forced);
    if (force.mode === "top" && i > 4) lineup.splice(4, 0, lineup.splice(i, 1)[0]);
    if (force.mode === "bottom" && i >= 0 && i < 5) lineup.splice(5, 0, lineup.splice(i, 1)[0]);
  }
  const bench = players.filter((p) => p.role === "f" && !lineup.some((x) => x.p === p));

  const hasInitRole = pitchers.some((p) => p.pitchRole);
  let starters;
  if (hasInitRole) {
    // 実在データ初年度：起用適性「先発」を優先し、足りなければスタミナ・能力順で補う
    const spPool = pitchers.filter((p) => p.pitchRole === "sp");
    const otherPool = pitchers.filter((p) => p.pitchRole !== "sp");
    starters = spPool.slice(0, R.rotation);
    if (starters.length < R.rotation) {
      for (const p of otherPool) if (p.ab.stamina >= R.starterMinStamina && starters.length < R.rotation) starters.push(p);
    }
    if (starters.length < R.rotation) {
      for (const p of otherPool) if (!starters.includes(p) && starters.length < R.rotation) starters.push(p);
    }
  } else {
    starters = pitchers.filter((p) => p.ab.stamina >= R.starterMinStamina).slice(0, R.rotation);
    if (starters.length < R.rotation) starters = pitchers.slice(0, R.rotation);
  }
  const pen = pitchers.filter((p) => !starters.includes(p)).sort((a, b) => pitchingRating(b) - pitchingRating(a));
  const clIdx = hasInitRole ? pen.findIndex((p) => p.pitchRole === "cl") : -1;
  let closer = clIdx >= 0 ? pen[clIdx] : pen[0] || null;
  if (clIdx < 0 && pen.length) {
    let bestScore = -Infinity;
    for (const p of pen) {
      const s = pitchingRating(p) + closerRoleBonus(p, cfg);
      if (s > bestScore) { bestScore = s; closer = p; }
    }
  }
  const relievers = pen.filter((p) => p !== closer);

  // チームの守備力：守備位置の大事さで重みをつけた平均
  const L = {
    lineup, // [{ p, pos }] 打順どおり
    bench,
    starter: starters.length ? starters[rot % starters.length] : pitchers[0],
    rotation: starters,
    closer,
    relievers,
    def: 50,
    catcherArm: 50,
    byPos: {},
  };
  recalcDefense(L, cfg);
  return L;
}

/** 守備配置（byPos）・守備力（def）・捕手肩力（catcherArm）を再計算する（交代後にも使う） */
export function recalcDefense(L, cfg = CONFIG) {
  const W = cfg.league.positionWeight;
  let def = 0, wsum = 0;
  const byPos = {};
  for (const x of L.lineup) {
    if (x.pos && x.pos !== "代打") byPos[x.pos] = x.p;
    if (W[x.pos]) { def += W[x.pos] * effectiveFielding(x.p, x.pos, cfg); wsum += W[x.pos]; }
  }
  const catcher = byPos["捕手"];
  L.byPos = byPos;
  L.def = (wsum ? def / wsum : 50) + teamDefBonus(byPos, cfg);
  L.catcherArm = catcher ? catcher.ab.arm : 50;
  return L;
}

/** 自動の代打候補を選ぶ（記号 Y：tBenchBat） */
export function pickAutoPinchHitter(bench, slot, sit = {}, cfg = CONFIG) {
  const S = cfg && cfg.tendencies && cfg.tendencies.autoSub && cfg.tendencies.autoSub.pinchHit;
  if (!S || !bench || !bench.length || !slot || !slot.p || slot.p.hero) return null;
  if ((sit.inning ?? 1) < S.fromInning) return null;
  const lead = sit.lead ?? 0;
  if (lead < -S.maxBehind || lead > S.maxAhead) return null;
  const cands = bench.filter((p) => !p.hero && (slot.pos !== "捕手" || p.pos === "捕手"));
  if (!cands.length) return null;
  let best = null, bestScore = -Infinity;
  for (const p of cands) {
    const sc = battingRating(p) * pinchHitEvalMul(p, cfg);
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  return bestScore >= battingRating(slot.p) + S.minGain ? best : null;
}

/** 自動の代走候補を選ぶ（記号 Y：tLateLegs） */
export function pickAutoPinchRunner(bench, runner, slot, sit = {}, cfg = CONFIG) {
  const S = cfg && cfg.tendencies && cfg.tendencies.autoSub && cfg.tendencies.autoSub.pinchRun;
  if (!S || !bench || !bench.length || !runner || runner.hero) return null;
  if ((sit.inning ?? 1) < S.fromInning) return null;
  const lead = sit.lead ?? 0;
  if (lead < -S.maxBehind || lead > S.maxAhead) return null;
  const needCatcher = slot && slot.pos === "捕手";
  const cands = bench.filter((p) => !p.hero && p.ab.speed > runner.ab.speed && (!needCatcher || p.pos === "捕手"));
  if (!cands.length) return null;
  let best = null, bestScore = -Infinity;
  for (const p of cands) {
    const sc = p.ab.speed + pinchRunBonus(p, cfg);
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  return bestScore >= Math.max(S.minRunnerSpeed, runner.ab.speed + S.minSpeedGain) ? best : null;
}

/** 自動の守備固め候補を選ぶ（記号 Y：tLateGlove） */
export function pickAutoDefSub(bench, lineup, sit = {}, cfg = CONFIG) {
  const S = cfg && cfg.tendencies && cfg.tendencies.autoSub && cfg.tendencies.autoSub.defSub;
  if (!S || !bench || !bench.length || !lineup || !lineup.length) return null;
  if ((sit.inning ?? 1) < S.fromInning) return null;
  const lead = sit.lead ?? 0;
  if (lead < S.minLead || lead > S.maxLead) return null;
  const pool = bench.filter((p) => !p.hero);
  if (!pool.length) return null;
  let best = null;
  for (let i = 0; i < lineup.length; i++) {
    const slot = lineup[i];
    if (!slot || !slot.p || slot.p.hero || slot.pos === DH || slot.pos === "代打") continue;
    const curDef = effectiveFielding(slot.p, slot.pos, cfg);
    for (const cand of pool) {
      if (slot.pos === "捕手" && cand.pos !== "捕手") continue;
      const candDef = effectiveFielding(cand, slot.pos, cfg);
      if (candDef <= curDef) continue;
      const gain = candDef + defSubBonus(cand, cfg) - curDef;
      if (gain >= S.minDefGain && (!best || gain > best.gain)) {
        best = { slotIndex: i, sub: cand, pos: slot.pos, gain };
      }
    }
  }
  return best;
}
