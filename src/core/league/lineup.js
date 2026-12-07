// 監督（自動）の起用：守備位置つきのスタメン・打順・先発ローテ・継投の順番
import { CONFIG } from "../config.js";
import { battingRating, fieldingRating, pitchingRating, positionFit, positionWeightOf, overall, OUTFIELD, OUTFIELD_ANY } from "./player.js";
import { teamDefBonus, closerRoleBonus, starterEvalMul, pinchHitEvalMul, pinchRunBonus, defSubBonus } from "./skills.js";
import { getCraftGearBonus } from "../hero/hobbyCraftLab.js";
import { twoWayPitchMode, canTwoWayBat, twoWayBatPos, twoWayBatTier } from "../hero/abilities.js";

export const DH = "指名打者";

/** 守備位置 pos を p が守るときの実際の守備力 */
export function effectiveFielding(p, pos, cfg = CONFIG) {
  const craftFielding = p.hero && cfg?.lifeSystems?.craft ? (getCraftGearBonus(p, cfg).abBonus.fielding || 0) : 0;
  const fitFrom = p.role === "p" && p.twoWay && p.subPos ? p.subPos : p.pos;
  return (fieldingRating(p) + craftFielding) * positionFit(fitFrom, pos, cfg);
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
  const flex = out.filter((x) => OUTFIELD.includes(x.pos) && (x.p.pos === ofAny || (x.p.twoWay && x.p.subPos === ofAny)) && !pre.some((pr) => pr.p === x.p));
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
export function buildLineup(players, rot = 0, cfg = CONFIG, force = null, opts = null) {
  const R = cfg.league.roster;
  let fielders = players.filter((p) => p.role === "f");
  let forced = force ? fielders.find((p) => p.id === force.id) : null;
  if (!forced && force) {
    const tw = players.find((p) => p.id === force.id && p.twoWay);
    if (tw) {
      forced = tw;
      if (force.mode !== "bench") fielders = [...fielders, tw];
    }
  }
  if (forced && force.mode === "bench") fielders = fielders.filter((p) => p !== forced);
  const excludePitcherId = opts?.excludePitcherId ?? null;
  const pitchers = players
    .filter((p) => p.role === "p" && p.id !== excludePitcherId)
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

function heroForceForLineup(hp, level, cfg = CONFIG) {
  if (!hp) return null;
  if (hp.role === "p") {
    if (!hp.twoWay || !canTwoWayBat(hp, cfg)) return null;
    const pos = twoWayBatPos(hp, cfg);
    if (level === "farm") return { id: hp.id, mode: "start", pos };
    const st = twoWayBatTier(hp, cfg);
    if (st === "starter") return { id: hp.id, mode: "bottom", pos };
    if (st === "core") return { id: hp.id, mode: "top", pos };
    return null;
  }
  if (hp.role !== "f") return null;
  if (level === "farm") return { id: hp.id, mode: "start" };
  const st = hp.life?.status;
  if (st === "bench") return { id: hp.id, mode: "bench" };
  if (st === "starter") return { id: hp.id, mode: "bottom", pos: hp.life?.playPos };
  if (st === "core") return { id: hp.id, mode: "top", pos: hp.life?.playPos };
  return null;
}

function heroPitchRoleOf(p, level, cfg) {
  const life = p.life || {};
  const st = life.status;
  const farm = level === "farm" || st === "farm" || st === "ikusei";
  if (!farm) return life.pitchRole || "sp";
  const P = cfg.trust?.pitch;
  if (P) {
    const w = life.roleWish;
    if (w === "sp" && (life.trust ?? 0) >= P.wishTrust && p.ab.stamina >= P.spWishStamina) return "sp";
    if (w === "rp" && (life.trust ?? 0) >= P.wishTrust) return "rp";
    return p.ab.stamina >= P.spStamina ? "sp" : "rp";
  }
  return p.ab.stamina >= cfg.league.roster.starterMinStamina ? "sp" : "rp";
}

function sortRosterList(players) {
  return players.slice().sort((a, b) => overall(b) - overall(a) || a.id - b.id);
}

/**
 * 球団の一軍・二軍ごとの起用（スタメン・控え・ローテ・抑え・中継ぎ）と選手一覧を返す（読み取り専用）
 * @param {object} L リーグ状態
 * @param {number} teamId 球団ID
 * @param {object} opts { level?: "active" | "farm" }
 */
export function teamDepthChart(L, teamId, opts = {}, cfg = CONFIG) {
  const level = opts.level === "farm" ? "farm" : "active";
  const T = L?.teams?.[teamId];
  const emptyGroup = () => ({ fielders: [], pitchers: [], all: [] });
  if (!T) {
    return { teamId, level, lineup: [], bench: [], rotation: [], closer: null, relievers: [], injured: [], active: emptyGroup(), farm: emptyGroup() };
  }

  const allTeam = T.players.map((id) => L.players[id]).filter(Boolean);
  const activeRaw = allTeam.filter((p) => p.level === "active");
  const farmRaw = allTeam.filter((p) => p.level === "farm");
  const targetRaw = level === "farm" ? farmRaw : activeRaw;
  const injured = sortRosterList(targetRaw.filter((p) => p.injured));
  const pool = targetRaw.filter((p) => !p.injured);

  const hero = pool.find((p) => p.hero) || null;
  const force = hero ? heroForceForLineup(hero, level, cfg) : null;
  const heroPitcher = hero && hero.role === "p" ? hero : null;
  const lu = heroPitcher
    ? (force
      ? buildLineup(pool, 0, cfg, force, { excludePitcherId: heroPitcher.id })
      : buildLineup(pool.filter((p) => p !== heroPitcher), 0, cfg, null))
    : buildLineup(pool, 0, cfg, force);

  const rotation = lu.rotation.slice();
  let closer = lu.closer;
  const relievers = lu.relievers.slice();

  if (heroPitcher) {
    const R = cfg.league.roster;
    const st = heroPitcher.life?.status;
    const role = heroPitchRoleOf(heroPitcher, level, cfg);
    const asStarter = role === "sp" && (level === "farm" || st === "starter" || st === "core");
    if (asStarter) {
      if (st === "core") rotation.unshift(heroPitcher);
      else rotation.push(heroPitcher);
      while (rotation.length > R.rotation) {
        const bumped = rotation.pop();
        if (bumped === heroPitcher) {
          rotation.splice(Math.max(0, R.rotation - 1), 1, heroPitcher);
          break;
        }
        relievers.unshift(bumped);
      }
    } else if (level === "active" && st === "core") {
      if (closer) relievers.unshift(closer);
      closer = heroPitcher;
    } else if (st === "starter") {
      relievers.unshift(heroPitcher);
    } else {
      relievers.push(heroPitcher);
    }
  } else if (hero && hero.twoWay && hero.role === "f") {
    const twMode = twoWayPitchMode(hero, cfg);
    const R = cfg.league.roster;
    const st = hero.life?.status;
    if (twMode === "sp") {
      if (st === "core") rotation.unshift(hero);
      else rotation.push(hero);
      while (rotation.length > R.rotation) {
        const bumped = rotation.pop();
        if (bumped === hero) {
          rotation.splice(Math.max(0, R.rotation - 1), 1, hero);
          break;
        }
        relievers.unshift(bumped);
      }
    } else if (twMode === "rp") {
      if (st === "starter" || st === "core") relievers.unshift(hero);
      else relievers.push(hero);
    }
  }

  const makeGroup = (list, orderPitchers = false) => {
    const fielders = sortRosterList(list.filter((p) => p.role === "f" || (p.hero && p.twoWay && canTwoWayBat(p, cfg))));
    let pitchers;
    if (orderPitchers) {
      const seen = new Set();
      pitchers = [];
      for (const x of [...rotation, closer, ...relievers].filter(Boolean)) {
        if (!seen.has(x.id) && list.includes(x)) {
          seen.add(x.id);
          pitchers.push(x);
        }
      }
      for (const x of sortRosterList(list.filter((p) => p.role === "p" || (p.hero && p.twoWay && twoWayPitchMode(p, cfg))))) {
        if (!seen.has(x.id)) pitchers.push(x);
      }
    } else {
      pitchers = sortRosterList(list.filter((p) => p.role === "p" || (p.hero && p.twoWay && twoWayPitchMode(p, cfg))));
    }
    return { fielders, pitchers, all: [...fielders, ...pitchers] };
  };

  return {
    teamId,
    level,
    lineup: lu.lineup,
    bench: lu.bench,
    rotation,
    closer,
    relievers,
    injured,
    active: makeGroup(activeRaw, level === "active"),
    farm: makeGroup(farmRaw, level === "farm"),
  };
}

/** 投手の役割（"先発" | "中継ぎ" | "抑え"）を返す */
export function pitcherRoleOf(p, depth = null, cfg = CONFIG) {
  if (!p) return "中継ぎ";
  if (depth) {
    if (depth.closer && depth.closer.id === p.id) return "抑え";
    if (Array.isArray(depth.rotation) && depth.rotation.some((x) => x && x.id === p.id)) return "先発";
    if (Array.isArray(depth.relievers) && depth.relievers.some((x) => x && x.id === p.id)) return "中継ぎ";
  }
  if (p.hero) {
    if (p.twoWay && p.role === "f") {
      return twoWayPitchMode(p, cfg) === "sp" ? "先発" : "中継ぎ";
    }
    const st = p.life?.status;
    if (p.level === "active" && st === "core" && p.life?.pitchRole !== "sp") return "抑え";
    return heroPitchRoleOf(p, p.level || "active", cfg) === "sp" ? "先発" : "中継ぎ";
  }
  if (p.pitchRole === "cl") return "抑え";
  if (p.pitchRole === "sp") return "先発";
  if (p.pitchRole === "rp") return "中継ぎ";
  return (p.ab?.stamina ?? 0) >= cfg.league.roster.starterMinStamina ? "先発" : "中継ぎ";
}
