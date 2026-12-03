// 監督（自動）の起用：守備位置つきのスタメン・打順・先発ローテ・継投の順番
import { CONFIG } from "../config.js";
import { battingRating, fieldingRating, pitchingRating, positionFit } from "./player.js";

export const DH = "指名打者";

/** 守備位置 pos を p が守るときの実際の守備力 */
export function effectiveFielding(p, pos, cfg = CONFIG) {
  return fieldingRating(p) * positionFit(p.pos, pos, cfg);
}

/** 守備位置 pos で使うときの価値（打力＋守備の大事さに応じた守備力）。スタメン選びと主人公の比較に使う */
export function positionValue(p, pos, cfg = CONFIG) {
  const W = cfg.league.positionWeight;
  const avgW = 1 / Object.keys(W).length;
  return battingRating(p) + 0.4 * ((W[pos] || 0) / avgW) * effectiveFielding(p, pos, cfg);
}

/** スタメン9人を決める。pre は先に決まっている [{ p, pos }]（主人公など）。返り値は [{ p, pos }] */
function assignPositions(fielders, cfg, pre = []) {
  const W = cfg.league.positionWeight;
  const order = Object.keys(W).sort((a, b) => W[b] - W[a]).filter((pos) => !pre.some((x) => x.pos === pos));
  const pool = fielders.filter((p) => !pre.some((x) => x.p === p));
  const out = pre.slice();
  for (const pos of order) {
    let best = -1, bestV = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const v = positionValue(p, pos, cfg);
      if (v > bestV) { bestV = v; best = i; }
    }
    if (best < 0) break;
    out.push({ p: pool[best], pos });
    pool.splice(best, 1);
  }
  // 指名打者：残りでいちばん打てる選手（主人公が指名打者で決まっていれば足さない）
  pool.sort((a, b) => battingRating(b) - battingRating(a));
  if (pool.length && !pre.some((x) => x.pos === DH)) out.push({ p: pool[0], pos: DH });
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

  let starters = pitchers.filter((p) => p.ab.stamina >= R.starterMinStamina).slice(0, R.rotation);
  if (starters.length < R.rotation) starters = pitchers.slice(0, R.rotation);
  const pen = pitchers.filter((p) => !starters.includes(p)).sort((a, b) => pitchingRating(b) - pitchingRating(a));

  // チームの守備力：守備位置の大事さで重みをつけた平均
  const W = cfg.league.positionWeight;
  let def = 0, wsum = 0;
  const byPos = {};
  for (const x of lineup) {
    byPos[x.pos] = x.p;
    if (W[x.pos]) { def += W[x.pos] * effectiveFielding(x.p, x.pos, cfg); wsum += W[x.pos]; }
  }
  def = wsum ? def / wsum : 50;
  const catcher = byPos["捕手"];

  return {
    lineup, // [{ p, pos }] 打順どおり
    bench,
    starter: starters.length ? starters[rot % starters.length] : pitchers[0],
    rotation: starters,
    closer: pen[0] || null,
    relievers: pen.slice(1),
    def,
    catcherArm: catcher ? catcher.ab.arm : 50,
    byPos,
  };
}
