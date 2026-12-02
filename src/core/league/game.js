// 1試合の計算。1打席ずつ「四球 → 三振 → 打球（安打か凡打）→ 安打の種類」の順に確率で決める。
// 指示モード・体調・特殊能力は hooks.beforePA で ctx.mod に補正を入れて効かせる。
import { CONFIG } from "../config.js";
import { clamp, pitchingRating, battingRating } from "./player.js";
import { buildLineup, effectiveFielding } from "./lineup.js";

/** 補正なし（hooks がないときに使い回す） */
const NO_MOD = Object.freeze({ contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, pitcher: 0 });

export function newMod() {
  return { ...NO_MOD };
}

/**
 * 1試合を行う
 * @param {object} L リーグ
 * @param {Rng} rng
 * @param {object} home { players, rot, teamId? }
 * @param {object} away 同上
 * @param {object} opts { stat: "s"|"fs"|"ps"|null（記録先）, hooks?: { beforePA, afterPA } }
 */
export function playGame(rng, home, away, opts = {}, cfg = CONFIG) {
  const C = cfg.league, P = C.pa, ST = C.steal, PI = C.pitching, ER = C.error;
  const key = opts.stat || null;
  const hooks = opts.hooks || null;

  const mkSide = (spec) => {
    const L = buildLineup(spec.players, spec.rot || 0, cfg, spec.force || null);
    // 一軍ベンチの代打：この試合で出番があるかを先に決め、打力のいちばん低い打順で終盤に出る
    let pinch = null;
    if (spec.pinch && L.lineup.length && rng.chance(spec.pinch.chance)) {
      let weak = 0;
      L.lineup.forEach((x, i) => { if (battingRating(x.p) < battingRating(L.lineup[weak].p)) weak = i; });
      pinch = { p: spec.pinch.p, slot: weak, fromInning: spec.pinch.fromInning, done: false };
    }
    return {
      spec, L, bi: 0, pinch,
      cur: L.starter, starter: L.starter, bf: 0, ra: 0,
      used: [L.starter], pen: L.relievers.slice(), closerUsed: false,
      winCand: null, loseCand: null, firstRelief: null, entry: {},
      startOuts: 0, line: [], h: 0, e: 0,
    };
  };
  const A = mkSide(away), H = mkSide(home);
  const sides = [A, H];
  const score = [0, 0];
  const st = (p) => (key ? p[key] : null);

  const sp = (S) => st(S.starter);
  if (key) {
    for (const S of sides) {
      sp(S).g++; sp(S).gs++;
      S.startOuts = sp(S).out;
      for (const x of S.L.lineup) {
        const s = st(x.p);
        s.g++;
        s.pos[x.pos] = (s.pos[x.pos] || 0) + 1;
      }
    }
  }

  const change = (F, np) => {
    F.cur = np; F.bf = 0; F.ra = 0; F.used.push(np);
    if (key) st(np).g++;
    if (!F.firstRelief) F.firstRelief = np;
    F.entry[np.id] = score[F === H ? 1 : 0] - score[F === H ? 0 : 1];
  };

  let inning = 1, walkoff = false;

  function half(b) {
    const B = sides[b], F = sides[1 - b];
    let outs = 0, runs = 0, unearned = false;
    let bases = [null, null, null];
    const lead = () => score[1 - b] - score[b];

    if (inning >= 9 && !F.closerUsed && F.L.closer && lead() >= PI.closerLeadMin && lead() <= PI.closerLeadMax && F.cur !== F.L.closer) {
      F.closerUsed = true;
      change(F, F.L.closer);
    }

    while (outs < 3) {
      // 継投
      let c = F.cur;
      if (c === F.starter) {
        const lim = PI.starterBatters + c.ab.stamina * PI.starterPerStamina;
        if (F.bf >= lim || F.ra >= PI.starterRuns || (F.ra >= PI.starterRunsAfter4th && inning >= 4)) {
          if (F.pen.length) change(F, F.pen.shift());
        }
      } else if (c !== F.L.closer && F.bf >= PI.relieverBatters && outs === 0 && !bases[0] && !bases[1] && !bases[2]) {
        if (F.pen.length) change(F, F.pen.shift());
      }
      c = F.cur;
      const ps = st(c);

      // 盗塁
      if (bases[0] && !bases[1]) {
        const s2 = ST.second, spd = bases[0].ab.speed;
        if (spd >= s2.minSpeed && rng.chance(stealAttempt(spd, s2))) {
          if (rng.chance(clamp(s2.success + (spd - 60) * s2.perSpeed + (F.L.catcherArm - 60) * s2.perArm, s2.min, s2.max))) {
            bases[1] = bases[0]; bases[0] = null;
            if (key) st(bases[1]).sb++;
          } else {
            if (key) st(bases[0]).cs++;
            bases[0] = null; outs++;
            if (ps) ps.out++;
            if (outs >= 3) break;
          }
        }
      } else if (bases[1] && !bases[2] && outs < 2) {
        const s3 = ST.third, spd = bases[1].ab.speed;
        if (spd >= s3.minSpeed && rng.chance(stealAttempt(spd, s3))) {
          if (rng.chance(clamp(s3.success + (spd - 70) * s3.perSpeed + (F.L.catcherArm - 60) * s3.perArm, s3.min, s3.max))) {
            bases[2] = bases[1]; bases[1] = null;
            if (key) st(bases[2]).sb++;
          } else {
            if (key) st(bases[1]).cs++;
            bases[1] = null; outs++;
            if (ps) ps.out++;
            if (outs >= 3) break;
          }
        }
      }

      // 打席（一軍ベンチの代打はここで入れ替える）
      const P2 = B.pinch;
      if (P2 && !P2.done && inning >= P2.fromInning && B.bi % B.L.lineup.length === P2.slot) {
        P2.done = true;
        B.L.lineup[P2.slot] = { p: P2.p, pos: "代打" };
        if (key) st(P2.p).g++;
      }
      const slot = B.L.lineup[B.bi % B.L.lineup.length];
      const bt = slot.p;
      B.bi++; F.bf++;
      const bs = st(bt);
      if (bs) bs.pa++;

      let mod = NO_MOD, ctx = null;
      if (hooks && hooks.beforePA) {
        mod = newMod();
        ctx = { batter: bt, pitcher: c, inning, top: b === 0, outs, bases: bases.slice(), score: score.slice(), batting: B.spec, fielding: F.spec, mod };
        hooks.beforePA(ctx);
      }

      const tired = Math.max(0, F.bf - P.fatigue.freeBatters - c.ab.stamina * P.fatigue.perStamina) * P.fatigue.perBatter;
      const q = (pitchingRating(c) + mod.pitcher) * (1 - tired);
      const con = bt.ab.contact + mod.contact, pw = bt.ab.power + mod.power;
      const spd = bt.ab.speed + mod.speed, men = bt.ab.mental + mod.mental;

      const pBB = clamp(P.bb.base + (c.ab.control - P.avg) * P.bb.control + (men - P.avg) * P.bb.mental, P.bb.min, P.bb.max) * mod.bbMul;
      const pK = clamp(P.k.base + soften(q - con, P.soft) * P.k.diff, P.k.min, P.k.max) * mod.kMul;
      const u = rng.next();
      let ev;
      if (u < pBB) ev = "BB";
      else if (u < pBB + pK) ev = "K";
      else {
        const pH = clamp(P.hit.base + soften(con - q, P.soft) * P.hit.diff + (F.L.def - P.avg) * P.hit.defense, P.hit.min, P.hit.max) * mod.hitMul;
        if (rng.chance(pH)) {
          const hr = clamp(P.hr.base + (pw - P.avg) * P.hr.power + (q - P.avg) * P.hr.pitcher, P.hr.min, P.hr.max) * mod.hrMul;
          const tr = clamp(P.triple.base + (spd - P.avg) * P.triple.speed, P.triple.min, P.triple.max);
          const t = rng.next();
          ev = t < hr ? "HR" : t < hr + P.double ? "2B" : t < hr + P.double + tr ? "3B" : "1B";
        } else {
          ev = "OUT";
          // 失策：打球が飛んだ野手で判定
          const pos = pickTarget(rng, ER.target);
          const fielder = F.L.byPos[pos];
          if (fielder) {
            const ef = effectiveFielding(fielder, pos, cfg);
            if (rng.chance(clamp(ER.base + (ef - P.avg) * ER.perFielding, ER.min, ER.max))) {
              ev = "ROE";
              F.e++;
              if (key) st(fielder).e++;
            }
          }
        }
      }

      const scored = [];
      let dp = false;
      if (ev === "BB") {
        if (bs) bs.bb++;
        if (ps) ps.bb++;
        if (bases[0]) {
          if (bases[1]) { if (bases[2]) scored.push(bases[2]); bases[2] = bases[1]; }
          bases[1] = bases[0];
        }
        bases[0] = bt;
      } else if (ev === "K") {
        if (bs) { bs.ab++; bs.so++; }
        if (ps) { ps.so++; ps.out++; }
        outs++;
      } else if (ev === "OUT") {
        if (bs) bs.ab++;
        if (bases[0] && outs < 2 && rng.chance(P.doublePlay)) {
          dp = true;
          outs += 2; bases[0] = null;
          if (ps) ps.out += 2;
          if (bs) bs.gidp++;
        } else {
          outs++;
          if (ps) ps.out++;
          if (outs < 3 && bases[2] && rng.chance(P.sacFly)) { scored.push(bases[2]); bases[2] = null; }
          if (outs < 3 && bases[1] && !bases[2] && rng.chance(P.advanceOnOut)) { bases[2] = bases[1]; bases[1] = null; }
        }
      } else if (ev === "ROE") {
        // 失策で出塁。走者はみな1つ進む
        if (bs) bs.ab++;
        if (bases[2]) scored.push(bases[2]);
        bases = [bt, bases[0], bases[1]];
        unearned = true;
      } else {
        if (bs) { bs.ab++; bs.h++; }
        if (ps) ps.h++;
        B.h++;
        if (ev === "HR") {
          if (bs) bs.hr++;
          if (ps) ps.hr++;
          for (const x of bases) if (x) scored.push(x);
          scored.push(bt);
          bases = [null, null, null];
        } else if (ev === "3B") {
          if (bs) bs.t++;
          for (const x of bases) if (x) scored.push(x);
          bases = [null, null, bt];
        } else if (ev === "2B") {
          if (bs) bs.d++;
          if (bases[2]) scored.push(bases[2]);
          if (bases[1]) scored.push(bases[1]);
          const r1 = bases[0];
          bases = [null, bt, null];
          if (r1) {
            const S2 = P.scoreFromFirstOnDouble;
            if (rng.chance(S2.base + (r1.ab.speed - P.avg) * S2.speed)) scored.push(r1);
            else bases[2] = r1;
          }
        } else {
          if (bases[2]) scored.push(bases[2]);
          let n3 = null, n2 = null;
          if (bases[1]) {
            const S1 = P.scoreFromSecondOnSingle;
            if (rng.chance(S1.base + (bases[1].ab.speed - P.avg) * S1.speed)) scored.push(bases[1]);
            else n3 = bases[1];
          }
          if (bases[0]) {
            const T = P.firstToThirdOnSingle;
            if (!n3 && rng.chance(T.base + (bases[0].ab.speed - P.avg) * T.speed)) n3 = bases[0];
            else n2 = bases[0];
          }
          bases = [bt, n2, n3];
        }
      }

      if (scored.length) {
        const before = score[b] - score[1 - b];
        score[b] += scored.length;
        runs += scored.length;
        F.ra += scored.length;
        if (key) {
          for (const x of scored) st(x).r++;
          if (ev !== "ROE") bs.rbi += scored.length;
          ps.r += scored.length;
          if (!unearned) ps.er += scored.length;
        }
        const after = score[b] - score[1 - b];
        if (before < 0 && after >= 0) { F.winCand = null; B.loseCand = null; }
        if (before <= 0 && after > 0) { B.winCand = B.cur; F.loseCand = F.cur; }
      }

      if (hooks && hooks.afterPA) hooks.afterPA(ctx || { batter: bt, pitcher: c, inning, top: b === 0 }, { ev, dp, scored: scored.length, outs, score: score.slice(), bases: bases.slice() });

      if (b === 1 && inning >= 9 && score[1] > score[0]) { walkoff = true; break; }
    }
    B.line.push(runs);
  }

  for (;;) {
    half(0);
    if (inning >= 9 && score[1] > score[0]) break; // 9回表終了でホームが勝っていれば裏はなし
    half(1);
    if (inning >= 9 && score[0] !== score[1]) break;
    if (inning >= C.maxInnings) break;
    inning++;
  }

  const res = {
    awayScore: score[0], homeScore: score[1], innings: inning, walkoff,
    line: [A.line, H.line], hits: [A.h, H.h], errors: [A.e, H.e],
    tie: score[0] === score[1],
    win: null, lose: null, save: null,
    lineups: [A.L.lineup, H.L.lineup],
    starters: [A.starter, H.starter],
  };

  if (!res.tie) {
    const W = score[1] > score[0] ? H : A, Lz = W === H ? A : H;
    let wp = W.winCand || W.starter;
    // 先発が5回（15アウト）未満で降りたら、勝ちは最初の救援投手に
    if (wp === W.starter && W.used.length > 1 && key && st(W.starter).out - W.startOuts < 15) wp = W.firstRelief || W.starter;
    const lp = Lz.loseCand || Lz.starter;
    const fin = W.cur;
    let sv = null;
    if (fin !== wp && fin === W.L.closer && W.entry[fin.id] !== undefined && W.entry[fin.id] >= PI.closerLeadMin && W.entry[fin.id] <= PI.closerLeadMax) sv = fin;
    res.win = wp; res.lose = lp; res.save = sv;
    if (key) {
      st(wp).w++;
      st(lp).l++;
      if (sv) st(sv).sv++;
    }
  }
  return res;
}

/** 差が knee を超えた分を slope 倍にする */
export function soften(d, S) {
  const a = Math.abs(d);
  return a <= S.knee ? d : Math.sign(d) * (S.knee + (a - S.knee) * S.slope);
}

/** 盗塁を試みる確率 */
export function stealAttempt(speed, S) {
  const x = clamp((speed - S.from) / (100 - S.from), 0, 1);
  return S.top * Math.pow(x, S.exp);
}

function pickTarget(rng, weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let u = rng.next() * total;
  for (const k in weights) {
    u -= weights[k];
    if (u < 0) return k;
  }
  return "遊撃手";
}
