// 1試合の計算。1打席ずつ「四球 → 三振 → 打球（安打か凡打）→ 安打の種類」の順に確率で決める。
// 指示モード・体調・特殊能力は hooks.beforePA で ctx.mod に補正を入れて効かせる。
//
// 試合は「途中で止められる形」（ジェネレーター）で書いてある。hooks.pauseAt(ctx) が true を返した打席では
//   打席の前：yield { type: "pa", ctx }          → next(入力) で再開。入力は ctx.input に入る
//   打席の後：yield { type: "paResult", ctx, r } → next() で再開
// で止まる。止めずに最後まで回すのが playGame（今までどおりの使い方）。
import { CONFIG } from "../config.js";
import { clamp, pitchingRating, battingRating } from "./player.js";
import { buildLineup, effectiveFielding, recalcDefense, pickAutoPinchHitter, pickAutoPinchRunner, pickAutoDefSub } from "./lineup.js";
import { ensureBatStats, ensurePitStats } from "./stats.js";
import {
  applyBatterSkills, applyPitcherSkills, stealAdjust, runningAdjust, extraBaseOutRate, sacFlyMul, doublePlayMul,
  advanceOnOutMul, buntAdjust, errorMul, has, starterBattersLimit, relieverBattersLimit, shouldHoldFifth,
  shouldUseCloser, isOneBatterDone, pickRelieverIndex, findOneBatterReliever,
  applyAutoBattingStyle, chooseAutoTactic, rollGameForm,
} from "./skills.js";
import { choosePitch } from "./atbat.js";
import { pitchEffect } from "./pitches.js";
import { getCraftGearBonus } from "../hero/hobbyCraftLab.js";

/** 補正なし（hooks がないときに使い回す） */
const NO_PITCH = Object.freeze({ k: 1, hit: 1, hr: 1 });
const NO_MOD = Object.freeze({ contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, doubleMul: 1, pitcher: 0, tactic: null, force: null });

export function newMod() {
  return { ...NO_MOD };
}

/**
 * 1試合を最後まで行う
 * @param {Rng} rng
 * @param {object} home { players, rot, teamId?, force?, pinch? }
 * @param {object} away 同上
 * @param {object} opts { stat: "s"|"fs"|"ps"|null（記録先）, hooks?: { beforePA, afterPA, pauseAt } }
 */
export function playGame(rng, home, away, opts = {}, cfg = CONFIG) {
  const it = gameIter(rng, home, away, opts, cfg);
  let r = it.next();
  while (!r.done) r = it.next(undefined);
  return r.value;
}

/** 1試合を、主人公の打席で止められる形で行う（使い方はファイルの先頭） */
export function* gameIter(rng, home, away, opts = {}, cfg = CONFIG) {
  const C = cfg.league, P = C.pa, ST = C.steal, PI = C.pitching, ER = C.error, T = C.tactics;
  const key = opts.stat || null;
  const hooks = opts.hooks || null;
  const month = opts.month ?? null;
  const postseason = opts.postseason ?? (key === "ps");
  const intl = !!opts.intl;
  const batterHits = new Map();
  const batterHr = new Map();
  const seenMatchups = new Map();
  const gameForm = new Map();
  const formOf = (p) => {
    if (!p) return 0;
    if (p.hero) return (p.life && cfg.condition && cfg.condition.abilityEffect[p.life.condition]) || 0;
    if (!gameForm.has(p)) gameForm.set(p, rollGameForm(rng, p, cfg));
    return gameForm.get(p);
  };

  const mkSide = (spec) => {
    // 投手の主人公の起用 spec.heroPitch = { p, mode }：
    //   start 先発 / closer 抑え / setup 8回のリード（同点）/ middle 6〜7回の接戦 / mopup 大差の試合 / out 投げない
    const hp = spec.heroPitch || null;
    const L = hp && hp.p.role === "p"
      ? (spec.force && spec.force.id === hp.p.id
        ? buildLineup(spec.players, spec.rot || 0, cfg, spec.force, { excludePitcherId: hp.p.id })
        : buildLineup(spec.players.filter((x) => x !== hp.p), spec.rot || 0, cfg, spec.force || null))
      : buildLineup(spec.players, spec.rot || 0, cfg, spec.force || null);
    if (hp && hp.mode === "start") L.starter = hp.p;
    if (hp && hp.mode === "closer") { if (L.closer) L.relievers.unshift(L.closer); L.closer = hp.p; }
    // 先発の指定（ライバルの投手を主人公の球団との試合に）と、休ませたい投手（中○日に足りない）
    if (spec.starter && L.starter !== spec.starter && spec.players.includes(spec.starter)) {
      L.relievers = L.relievers.filter((x) => x !== spec.starter);
      if (L.closer === spec.starter) L.closer = L.relievers.shift() || null;
      L.starter = spec.starter;
    } else if (spec.avoid && L.starter === spec.avoid && L.rotation.length > 1) {
      L.starter = L.rotation[(L.rotation.indexOf(spec.avoid) + 1) % L.rotation.length];
    }
    // 一軍ベンチの代打：この試合で出番があるかを先に決め、打力のいちばん低い打順で終盤に出る
    let pinch = null;
    if (spec.pinch && L.lineup.length && rng.chance(spec.pinch.chance)) {
      let weak = 0;
      L.lineup.forEach((x, i) => { if (battingRating(x.p) < battingRating(L.lineup[weak].p)) weak = i; });
      pinch = { p: spec.pinch.p, slot: weak, fromInning: spec.pinch.fromInning, done: false };
    }
    const protectedBench = new Set();
    if (spec.force && spec.force.mode === "bench") protectedBench.add(spec.force.id);
    if (spec.pinch && spec.pinch.p) protectedBench.add(spec.pinch.p.id);
    return {
      spec, L, bi: 0, pinch, bench: L.bench.filter((p) => !p.hero && !protectedBench.has(p.id)),
      heroRelief: hp && (hp.mode === "setup" || hp.mode === "middle" || hp.mode === "mopup") ? hp : null, exit: {},
      cur: L.starter, starter: L.starter, bf: 0, ra: 0,
      used: [L.starter], pen: L.relievers.slice(), closerUsed: false,
      winCand: null, loseCand: null, firstRelief: null, entry: {},
      startOuts: 0, line: [], h: 0, e: 0,
      inningRa: 0, justAllowedRun: false,
      prevPitchName: null, entryInning: 1, enteredMidInning: false, enteredWithRunners: false,
    };
  };
  const A = mkSide(away), H = mkSide(home);
  const sides = [A, H];
  const score = [0, 0];
  const bst = (p) => (key ? (p.role === "p" ? (p.twoWay ? ensureBatStats(p, key) : null) : p[key]) : null);
  const pst = (p) => (key ? (p.role === "p" ? p[key] : (p.twoWay ? ensurePitStats(p, key) : null)) : null);

  const sp = (S) => pst(S.starter);
  if (key) {
    for (const S of sides) {
      sp(S).g++; sp(S).gs++;
      S.startOuts = sp(S).out;
      for (const x of S.L.lineup) {
        const s = bst(x.p);
        s.g++;
        s.pos[x.pos] = (s.pos[x.pos] || 0) + 1;
      }
    }
  }

  const leadOf = (F) => score[F === H ? 1 : 0] - score[F === H ? 0 : 1];
  const change = (F, np, entryOpts = null) => {
    F.exit[F.cur.id] = leadOf(F); // 降りたときのリード（ホールド・セーブ失敗の判定）
    F.cur = np; F.bf = 0; F.ra = 0; F.inningRa = 0; F.justAllowedRun = false; F.used.push(np);
    F.prevPitchName = null;
    F.entryInning = inning;
    F.enteredMidInning = !!(entryOpts && entryOpts.midInning);
    F.enteredWithRunners = !!(entryOpts && entryOpts.runnersOnEntry);
    if (key) pst(np).g++;
    if (!F.firstRelief) F.firstRelief = np;
    F.entry[np.id] = score[F === H ? 1 : 0] - score[F === H ? 0 : 1];
  };

  let inning = 1, walkoff = false;

  /** 盗塁の成功率（二塁・三塁） */
  const stealSuccess = (spd, S, catcherArm, from, runner, pitcher) => clamp(S.success + (spd - from) * S.perSpeed + (catcherArm - 60) * S.perArm + (runner ? stealAdjust(runner, cfg, pitcher).success : 0), S.min, S.max);

  function* half(b) {
    const B = sides[b], F = sides[1 - b];
    let outs = 0, runs = 0, unearned = false;
    let bases = [null, null, null];
    F.inningRa = 0;
    F.justAllowedRun = false;
    const lead = () => score[1 - b] - score[b];

    if (shouldUseCloser(F, inning, lead(), true, cfg)) {
      F.closerUsed = true;
      change(F, F.L.closer, { midInning: false, runnersOnEntry: false });
    }
    // 投手の主人公の中継ぎ：場面が合えば、回の頭から出る
    const HR = F.heroRelief;
    if (HR && F.cur !== HR.p && !F.used.includes(HR.p)) {
      const ld = lead();
      const go = HR.mode === "setup" ? inning === 8 && ld >= 0 && ld <= PI.closerLeadMax
        : HR.mode === "middle" ? inning >= 6 && inning <= 7 && ld >= -2 && ld <= 2
          : inning >= 6 && (ld <= -3 || ld >= 5);
      if (go) change(F, HR.p, { midInning: false, runnersOnEntry: false });
    }
    // 記号 Y（守備固め）：終盤リード時にベンチの守備要員を入れる
    if (F.bench.length) {
      const ds = pickAutoDefSub(F.bench, F.L.lineup, { inning, lead: lead() }, cfg);
      const dsChance = cfg.tendencies && cfg.tendencies.autoSub && cfg.tendencies.autoSub.defSub.chance;
      if (ds && dsChance && rng.chance(dsChance)) {
        F.bench.splice(F.bench.indexOf(ds.sub), 1);
        F.L.lineup[ds.slotIndex] = { p: ds.sub, pos: ds.pos };
        recalcDefense(F.L, cfg);
        if (key) { const s = bst(ds.sub); s.g++; s.pos[ds.pos] = (s.pos[ds.pos] || 0) + 1; }
      }
    }

    while (outs < 3) {
      // 継投
      let c = F.cur;
      const runnersNow = !!(bases[0] || bases[1] || bases[2]);
      const atStart = outs === 0 && !runnersNow;
      const ld = lead();
      const P2 = B.pinch;
      const nextSlotIdx = B.bi % B.L.lineup.length;
      const nextBt = (P2 && !P2.done && inning >= P2.fromInning && nextSlotIdx === P2.slot) ? P2.p : B.L.lineup[nextSlotIdx].p;
      const batterLefty = nextBt.bats === "L";
      let wantPull = false;
      if (c === F.starter) {
        const lim = starterBattersLimit(c, cfg);
        const holdFifth = shouldHoldFifth(c, inning, ld, cfg);
        wantPull = (!holdFifth && F.bf >= lim) || F.ra >= PI.starterRuns || (F.ra >= PI.starterRunsAfter4th && inning >= 4);
      } else if (c !== F.L.closer) {
        if (isOneBatterDone(c, F.bf, cfg)) wantPull = true;
        else if (F.bf >= relieverBattersLimit(c, cfg) && atStart) wantPull = true;
      }
      let preferCloser = false;
      let preferOneBatter = false;
      if (!wantPull && c !== F.L.closer && shouldUseCloser(F, inning, ld, false, cfg)) {
        wantPull = true;
        preferCloser = true;
      }
      if (!wantPull && c !== F.L.closer && !(F.heroRelief && c === F.heroRelief.p) && !(hooks && hooks.askPull && hooks.askPull(c)) && F.pen.length) {
        if (findOneBatterReliever(F.pen, c, { inning, batterLefty, runners: runnersNow, isStarter: c === F.starter }, cfg) >= 0) {
          wantPull = true;
          preferOneBatter = true;
        }
      }
      if (wantPull && (preferCloser || F.pen.length) && F.stayInning !== inning) {
        // 投手の主人公（実況・指示）：降板の前に「もう1イニング（回の途中なら、この回は最後まで）」と頼める。
        // 通ればこの回の終わりまで続投。通るかは hooks.grantStay が決める
        let keep = false;
        if (hooks && hooks.askPull && hooks.askPull(c)) {
          const ans = yield { type: "pull", ctx: { pitcher: c, inning, top: b === 0, outs, atStart, bases: bases.slice(), score: score.slice(), batting: B.spec, fielding: F.spec } };
          if (ans && ans.stay && hooks.grantStay(c)) { F.stayInning = inning; keep = true; }
        }
        if (!keep) {
          if (preferCloser || (!preferOneBatter && shouldUseCloser(F, inning, ld, false, cfg))) {
            F.closerUsed = true;
            change(F, F.L.closer, { midInning: !atStart, runnersOnEntry: runnersNow });
          } else {
            const idx = pickRelieverIndex(F.pen, { inning, lead: ld, batterLefty }, cfg, pitchingRating);
            const np = F.pen.splice(idx, 1)[0];
            change(F, np, { midInning: !atStart, runnersOnEntry: runnersNow });
          }
        }
      }
      c = F.cur;
      const ps = pst(c);

      // 次の打者（一軍ベンチの代打はここで入れ替える）
      const curSlotIdx = B.bi % B.L.lineup.length;
      let heroPinchUsed = false;
      if (P2 && !P2.done && inning >= P2.fromInning && curSlotIdx === P2.slot) {
        P2.done = true;
        heroPinchUsed = true;
        B.L.lineup[P2.slot] = { p: P2.p, pos: "代打", pinchHit: true };
        recalcDefense(B.L, cfg);
        if (key) bst(P2.p).g++;
      }
      // 記号 Y（自動代打）：主人公の代打が出ていないとき、架空ベンチから代打を出す
      if (!heroPinchUsed && B.bench.length) {
        const ph = pickAutoPinchHitter(B.bench, B.L.lineup[curSlotIdx], { inning, lead: score[b] - score[1 - b] }, cfg);
        const phChance = cfg.tendencies && cfg.tendencies.autoSub && cfg.tendencies.autoSub.pinchHit.chance;
        if (ph && phChance && rng.chance(phChance)) {
          B.bench.splice(B.bench.indexOf(ph), 1);
          B.L.lineup[curSlotIdx] = { p: ph, pos: B.L.lineup[curSlotIdx].pos, pinchHit: true };
          recalcDefense(B.L, cfg);
          if (key) bst(ph).g++;
        }
      }
      // 記号 Y（自動代走）：終盤の接戦でベンチから俊足の代走を出す
      if (B.bench.length) {
        const prChance = cfg.tendencies && cfg.tendencies.autoSub && cfg.tendencies.autoSub.pinchRun.chance;
        for (const bi of [1, 0, 2]) {
          const runner = bases[bi];
          if (!runner) continue;
          const rIdx = B.L.lineup.findIndex((x) => x.p === runner);
          const pr = pickAutoPinchRunner(B.bench, runner, rIdx >= 0 ? B.L.lineup[rIdx] : null, { inning, lead: score[b] - score[1 - b] }, cfg);
          if (pr && prChance && rng.chance(prChance)) {
            B.bench.splice(B.bench.indexOf(pr), 1);
            bases[bi] = pr;
            if (rIdx >= 0) {
              B.L.lineup[rIdx] = { p: pr, pos: B.L.lineup[rIdx].pos };
              recalcDefense(B.L, cfg);
            }
            if (key) bst(pr).g++;
            break;
          }
        }
      }
      const slot = B.L.lineup[curSlotIdx];
      const bt = slot.p;

      // 打席の前：止める打席なら入力を待ち、補正を決める
      let mod = NO_MOD, ctx = null, paused = false;
      const pitForm = formOf(c);
      // 勝負球（球種で三振・安打の出やすさが少し変わる）。どのモードでも試合の乱数で決めるので、結果の出方はモードで変わらない
      const pitch = choosePitch(rng, c, cfg, { batter: bt, form: pitForm });
      let pe = pitchEffect(pitch, cfg) || NO_PITCH;
      if (hooks) {
        ctx = {
          batter: bt, pitcher: c, inning, top: b === 0, outs, bases: bases.slice(), score: score.slice(),
          batting: B.spec, fielding: F.spec, catcherArm: F.L.catcherArm, order: (B.bi % B.L.lineup.length) + 1, mod: null, input: null, pitch,
        };
        if (hooks.pauseAt && hooks.pauseAt(ctx)) {
          paused = true;
          ctx.input = yield { type: "pa", ctx };
        }
        if (hooks.beforePA) {
          mod = newMod();
          ctx.mod = mod;
          hooks.beforePA(ctx);
          if (ctx.pitch !== pitch) pe = pitchEffect(ctx.pitch, cfg) || NO_PITCH; // 投手の主人公が配球を決めたとき
        }
      }
      const finalPitch = ctx && ctx.pitch ? ctx.pitch : pitch;
      const pitchKind = finalPitch.kind;
      const pitchLoc = finalPitch.loc;
      const order = (B.bi % B.L.lineup.length) + 1;
      const nextBatter = B.L.lineup.length > 1 ? B.L.lineup[(B.bi + 1) % B.L.lineup.length].p : null;
      const firstMatchup = !(seenMatchups.get(c) && seenMatchups.get(c).has(bt));
      const batLead = score[b] - score[1 - b], pitLead = -batLead;
      const risp = !!(bases[1] || bases[2]), runners = !!(bases[0] || bases[1] || bases[2]), basesFull = !!(bases[0] && bases[1] && bases[2]);
      const onSecond = !!bases[1];
      const catcher = F.L.byPos["捕手"] || null;
      const runnerOn1st = bases[0] || null;
      const runnerOn3rd = !!bases[2];
      // 記号 Z：架空選手の試合ごとの調子補正
      if (!bt.hero) {
        const batForm = formOf(bt);
        if (batForm) {
          if (mod === NO_MOD) mod = newMod();
          mod.contact += batForm; mod.power += batForm; mod.speed += batForm;
        }
      }
      if (!c.hero && pitForm) {
        if (mod === NO_MOD) mod = newMod();
        mod.pitcher += pitForm;
      }
      // 職人の工房の装備補正（主人公が試合に出たときだけ。p.ab には足さない）
      if (bt.hero && cfg?.lifeSystems?.craft) {
        const gb = getCraftGearBonus(bt, cfg).abBonus;
        if (gb.contact || gb.power || gb.speed) {
          if (mod === NO_MOD) mod = newMod();
          mod.contact += gb.contact || 0;
          mod.power += gb.power || 0;
          mod.speed += gb.speed || 0;
        }
      }
      if (c.hero && cfg?.lifeSystems?.craft) {
        const gb = getCraftGearBonus(c, cfg).abBonus;
        const pitBonus = ((gb.control || 0) + (gb.velocity || 0)) / 2;
        if (pitBonus) {
          if (mod === NO_MOD) mod = newMod();
          mod.pitcher += pitBonus;
        }
      }
      // 記号 X：自動の打ち方・自動の作戦（打撃の指示モードでは使わない）
      const manualBatter = !!(ctx && ctx.input && !ctx.input.plan && !ctx.input.pinch);
      if (!manualBatter) {
        if (bt.tendencies) {
          if (mod === NO_MOD) mod = newMod();
          applyAutoBattingStyle(mod, bt, cfg);
        }
        if (!mod.tactic && !mod.force) {
          const autoTac = chooseAutoTactic(rng, bt, { bases, outs, inning, lead: batLead }, cfg);
          if (autoTac) {
            if (mod === NO_MOD) mod = newMod();
            mod.tactic = autoTac;
            if (autoTac === "hitAndRun") { mod.contact += C.direct.hitAndRun.contact; mod.kMul *= C.direct.hitAndRun.kMul; }
          }
        }
      }
      // 打者の特殊能力（得点圏・左投手・回の先頭・勝負球の種別とコース・場面など）
      if (bt.skills || (nextBatter && has(nextBatter, "presence")) || (B.cur && (has(B.cur, "noSupport") || has(B.cur, "callSupport")))) {
        if (mod === NO_MOD) mod = newMod();
        applyBatterSkills(mod, bt, {
          risp, basesFull, onSecond, leadoff: outs === 0 && !runners, lefty: c.throws === "L", pitchKind, pitchLoc,
          inning, lead: batLead, outs, bottom: b === 1,
          gameHits: batterHits.get(bt) || 0, gameHr: batterHr.get(bt) || 0, firstMatchup,
          home: b === 1 && B.spec.allStar == null && !intl, month, order, pinchHit: !!slot.pinchHit,
          postseason, intl, oppTeamId: F.spec.teamId ?? null, nextBatter, pitcher: c, teamPitcher: B.cur,
        }, cfg);
      }
      // 投手の特殊能力（第2弾 N5〜・一塁走者・捕手の効果も含む）
      if (c.skills || (catcher && catcher.skills) || (runnerOn1st && has(runnerOn1st, "pest"))) {
        if (mod === NO_MOD) mod = newMod();
        applyPitcherSkills(mod, c, {
          risp, runners, lefty: bt.bats === "L",
          sameSide: c.throws === bt.bats,
          inning, firstOfStart: c === F.starter && inning === 1, isStarter: c === F.starter, bf: F.bf, pitchKind, pitchLoc,
          lead: pitLead, outs, firstMatchup, month, postseason, intl,
          oppTeamId: B.spec.teamId ?? null, inningRuns: F.inningRa, justAllowedRun: F.justAllowedRun, gameRuns: F.ra,
          catcher, runnerOn1st, runnerOn3rd,
          pitchChanged: !!(F.prevPitchName && finalPitch.name !== F.prevPitchName),
          prevPitchName: F.prevPitchName, pitchName: finalPitch.name,
          reliefMultiInning: c !== F.starter && inning > F.entryInning,
          midInningEntry: c !== F.starter && F.enteredMidInning && inning === F.entryInning,
          firstBatterWithRunners: c !== F.starter && F.enteredWithRunners && F.bf === 0 && inning === F.entryInning,
        }, cfg);
      }
      const tactic = mod.tactic;
      const pre = []; // 打席の前のできごと（盗塁など。実況用）

      // 盗塁（作戦の盗塁は必ず走る。エンドランのときは打席の中で走る）
      if (tactic === "steal" && bases[0] && !bases[1]) {
        const spd = bases[0].ab.speed;
        const runner = bases[0];
        if (rng.chance(stealSuccess(spd, ST.second, F.L.catcherArm, 60, runner, c))) {
          bases[1] = bases[0]; bases[0] = null;
          if (key) bst(bases[1]).sb++;
          pre.push({ type: "steal", base: 2, ok: true, runner });
        } else {
          if (key) bst(bases[0]).cs++;
          bases[0] = null; outs++;
          if (ps) ps.out++;
          pre.push({ type: "steal", base: 2, ok: false, runner });
        }
      } else if (tactic === "steal" && bases[1] && !bases[2]) {
        const spd = bases[1].ab.speed;
        const runner = bases[1];
        if (rng.chance(stealSuccess(spd, ST.third, F.L.catcherArm, 70, runner, c))) {
          bases[2] = bases[1]; bases[1] = null;
          if (key) bst(bases[2]).sb++;
          pre.push({ type: "steal", base: 3, ok: true, runner });
        } else {
          if (key) bst(bases[1]).cs++;
          bases[1] = null; outs++;
          if (ps) ps.out++;
          pre.push({ type: "steal", base: 3, ok: false, runner });
        }
      } else if (tactic !== "hitAndRun" && tactic !== "bunt") {
        if (bases[0] && !bases[1]) {
          const s2 = ST.second, spd = bases[0].ab.speed;
          if (spd >= s2.minSpeed && rng.chance(stealAttempt(spd, s2) * stealAdjust(bases[0], cfg, c, bt).attemptMul)) {
            const runner = bases[0];
            if (rng.chance(stealSuccess(spd, s2, F.L.catcherArm, 60, runner, c))) {
              bases[1] = bases[0]; bases[0] = null;
              if (key) bst(bases[1]).sb++;
              pre.push({ type: "steal", base: 2, ok: true, runner });
            } else {
              if (key) bst(bases[0]).cs++;
              bases[0] = null; outs++;
              if (ps) ps.out++;
              pre.push({ type: "steal", base: 2, ok: false, runner });
            }
          }
        } else if (bases[1] && !bases[2] && outs < 2) {
          const s3 = ST.third, spd = bases[1].ab.speed;
          if (spd >= s3.minSpeed && rng.chance(stealAttempt(spd, s3) * stealAdjust(bases[1], cfg, c, bt).attemptMul)) {
            const runner = bases[1];
            if (rng.chance(stealSuccess(spd, s3, F.L.catcherArm, 70, runner, c))) {
              bases[2] = bases[1]; bases[1] = null;
              if (key) bst(bases[2]).sb++;
              pre.push({ type: "steal", base: 3, ok: true, runner });
            } else {
              if (key) bst(bases[1]).cs++;
              bases[1] = null; outs++;
              if (ps) ps.out++;
              pre.push({ type: "steal", base: 3, ok: false, runner });
            }
          }
        }
      }
      if (outs >= 3) {
        // 盗塁死で攻撃が終わった（この打者は次の回の先頭）
        if (paused) yield { type: "paResult", ctx, r: { ev: "INNING_OVER", pre, dp: false, scored: 0, outs, score: score.slice(), bases: bases.slice() } };
        break;
      }

      // 打席
      B.bi++; F.bf++;
      F.prevPitchName = finalPitch.name;
      if (slot.pinchHit) slot.pinchHit = false;
      let seen = seenMatchups.get(c);
      if (!seen) { seen = new Set(); seenMatchups.set(c, seen); }
      seen.add(bt);
      const bs = bst(bt);
      if (bs) bs.pa++;

      const tired = Math.max(0, F.bf - P.fatigue.freeBatters - c.ab.stamina * P.fatigue.perStamina) * P.fatigue.perBatter;
      const q = (pitchingRating(c) + mod.pitcher) * (1 - tired);
      const con = bt.ab.contact + mod.contact, pw = bt.ab.power + mod.power;
      const spd = bt.ab.speed + mod.speed, men = bt.ab.mental + mod.mental;

      const scored = [];
      let dp = false, sacFly = false, ev;
      const runnersOn = !!(bases[0] || bases[1] || bases[2]);

      if (tactic === "bunt" && runnersOn && outs < 2) {
        // ---- バント ----
        const ba = buntAdjust(bt, c, F.L.byPos, cfg);
        const pHit = clamp(T.buntHit.base + (spd - P.avg) * T.buntHit.speed + ba.buntHit, T.buntHit.min, T.buntHit.max);
        const pOk = clamp(T.bunt.base + (con - P.avg) * T.bunt.contact + ba.bunt, T.bunt.min, T.bunt.max);
        const u = rng.next();
        if (u < pHit) {
          ev = "BUNT_HIT";
          if (bs) { bs.ab++; bs.h++; }
          if (ps) ps.h++;
          B.h++;
          if (bases[2]) scored.push(bases[2]);
          bases = [bt, bases[0], bases[1]];
        } else if (u < pHit + pOk) {
          ev = "SAC";
          if (bs) bs.sac = (bs.sac || 0) + 1;
          outs++;
          if (ps) ps.out++;
          if (bases[2]) scored.push(bases[2]);
          bases = [null, bases[0], bases[1]];
        } else {
          ev = "BUNT_FAIL";
          // いちばん先の走者がアウト、打者は一塁へ、ほかの走者は1つ進む
          if (bs) bs.ab++;
          outs++;
          if (ps) ps.out++;
          const lead3 = bases[2] ? 2 : bases[1] ? 1 : 0;
          const nb = [bt, null, null];
          for (let i = 0; i < 3; i++) if (bases[i] && i !== lead3) nb[i + 1 < 3 ? i + 1 : 2] = bases[i];
          bases = nb;
        }
      } else {
        const hitAndRun = tactic === "hitAndRun" && bases[0] && outs < 2;
        const pBB = clamp(P.bb.base + (c.ab.control - P.avg) * P.bb.control + (men - P.avg) * P.bb.mental, P.bb.min, P.bb.max) * mod.bbMul;
        const pK = clamp(P.k.base + soften(q - con, P.soft) * P.k.diff, P.k.min, P.k.max) * mod.kMul * pe.k;
        // 1球ごとに決めた打席（投手の主人公のピンチ）は、四球・三振・打球の別が先に決まっている
        const u = mod.force ? (mod.force === "BB" ? -1 : mod.force === "K" ? pBB : 2) : rng.next();
        if (u < pBB) ev = "BB";
        else if (u < pBB + pK) ev = "K";
        else {
          const pH = clamp(P.hit.base + soften(con - q, P.soft) * P.hit.diff + (F.L.def - P.avg) * P.hit.defense, P.hit.min, P.hit.max) * mod.hitMul * pe.hit;
          if (rng.chance(pH)) {
            const hr = clamp(P.hr.base + (pw - P.avg) * P.hr.power + (q - P.avg) * P.hr.pitcher, P.hr.min, P.hr.max) * mod.hrMul * pe.hr;
            const tr = clamp(P.triple.base + (spd - P.avg) * P.triple.speed, P.triple.min, P.triple.max);
            const db = P.double * (mod.doubleMul ?? 1);
            const t = rng.next();
            ev = t < hr ? "HR" : t < hr + db ? "2B" : t < hr + db + tr ? "3B" : "1B";
          } else {
            ev = "OUT";
            // 失策：打球が飛んだ野手で判定
            const pos = pickTarget(rng, ER.target);
            const fielder = F.L.byPos[pos];
            if (fielder) {
              const ef = effectiveFielding(fielder, pos, cfg);
              if (rng.chance(clamp(ER.base + (ef - P.avg) * ER.perFielding, ER.min, ER.max) * errorMul(fielder, cfg, { pitcher: c, bases }))) {
                ev = "ROE";
                F.e++;
                if (key) bst(fielder).e++;
              }
            }
          }
        }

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
          // エンドランの空振り：一塁走者はそのまま盗塁の形に
          if (hitAndRun && outs < 3) {
            const runner = bases[0];
            if (rng.chance(stealSuccess(runner.ab.speed, ST.second, F.L.catcherArm, 60, runner, c))) {
              if (!bases[1]) { bases[1] = runner; bases[0] = null; if (key) bst(runner).sb++; pre.push({ type: "steal", base: 2, ok: true, runner, hitAndRun: true }); }
            } else {
              bases[0] = null; outs++;
              if (ps) ps.out++;
              if (key) bst(runner).cs++;
              pre.push({ type: "steal", base: 2, ok: false, runner, hitAndRun: true });
            }
          }
        } else if (ev === "OUT") {
          if (bs) bs.ab++;
          if (hitAndRun) {
            // エンドランの凡打：走者がスタートしているので併殺にならず、走者はみな1つ進む
            outs++;
            if (ps) ps.out++;
            if (outs < 3) {
              const [r1, r2, r3] = bases;
              let n3 = r3;
              if (r2) { if (r3) scored.push(r3); n3 = r2; } // 二塁走者が三塁へ。三塁にいた走者は押し出されてかえる
              bases = [null, r1, n3];
            }
          } else if (bases[0] && outs < 2 && rng.chance(clamp(P.doublePlay * doublePlayMul(bt, c, cfg), 0, 1))) {
            dp = true;
            outs += 2; bases[0] = null;
            if (ps) ps.out += 2;
            if (bs) bs.gidp++;
          } else {
            outs++;
            if (ps) ps.out++;
            if (outs < 3 && bases[2] && rng.chance(clamp(P.sacFly * sacFlyMul(bases[2], cfg), 0, 1))) {
              const outP = extraBaseOutRate(bases[2], cfg, { byPos: F.L.byPos, toHome: true });
              if (outP > 0 && rng.chance(outP)) {
                outs++;
                if (ps) ps.out++;
                bases[2] = null;
              } else {
                scored.push(bases[2]);
                bases[2] = null;
                sacFly = true;
              }
            }
            if (outs < 3 && bases[1] && !bases[2] && rng.chance(clamp(P.advanceOnOut * advanceOnOutMul(bt, cfg), 0, 1))) {
              bases[2] = bases[1]; bases[1] = null;
            }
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
              // エンドランならスタートを切っているので必ずかえる
              if (hitAndRun) {
                scored.push(r1);
              } else if (rng.chance(clamp(S2.base + (r1.ab.speed - P.avg) * S2.speed + runningAdjust(r1, cfg, { byPos: F.L.byPos }), 0, 1))) {
                const outP = extraBaseOutRate(r1, cfg, { byPos: F.L.byPos, toHome: true });
                if (outP > 0 && rng.chance(outP)) { outs++; if (ps) ps.out++; }
                else scored.push(r1);
              } else {
                bases[2] = r1;
              }
            }
          } else {
            if (bases[2]) scored.push(bases[2]);
            let n3 = null, n2 = null;
            if (bases[1]) {
              const S1 = P.scoreFromSecondOnSingle;
              if (hitAndRun) {
                scored.push(bases[1]);
              } else if (rng.chance(clamp(S1.base + (bases[1].ab.speed - P.avg) * S1.speed + runningAdjust(bases[1], cfg, { byPos: F.L.byPos, fromSecondToHome: true }), 0, 1))) {
                const outP = extraBaseOutRate(bases[1], cfg, { byPos: F.L.byPos, toHome: true });
                if (outP > 0 && rng.chance(outP)) { outs++; if (ps) ps.out++; }
                else scored.push(bases[1]);
              } else {
                n3 = bases[1];
              }
            }
            if (bases[0]) {
              const TS = P.firstToThirdOnSingle;
              // エンドランなら一塁走者は三塁まで
              if (!n3 && hitAndRun) {
                n3 = bases[0];
              } else if (!n3 && outs < 3 && rng.chance(clamp(TS.base + (bases[0].ab.speed - P.avg) * TS.speed + runningAdjust(bases[0], cfg, { byPos: F.L.byPos }), 0, 1))) {
                const outP = extraBaseOutRate(bases[0], cfg, { byPos: F.L.byPos, toHome: false });
                if (outP > 0 && rng.chance(outP)) { outs++; if (ps) ps.out++; }
                else n3 = bases[0];
              } else {
                n2 = bases[0];
              }
            }
            bases = [bt, n2, n3];
          }
        }
      }

      if (ev === "1B" || ev === "2B" || ev === "3B" || ev === "HR" || ev === "BUNT_HIT") {
        batterHits.set(bt, (batterHits.get(bt) || 0) + 1);
        if (ev === "HR") batterHr.set(bt, (batterHr.get(bt) || 0) + 1);
      }

      if (scored.length) {
        const before = score[b] - score[1 - b];
        score[b] += scored.length;
        runs += scored.length;
        F.ra += scored.length;
        F.inningRa += scored.length;
        F.justAllowedRun = true;
        if (key) {
          for (const x of scored) bst(x).r++;
          if (ev !== "ROE" && ev !== "BUNT_FAIL") bs.rbi += scored.length;
          ps.r += scored.length;
          if (!unearned) ps.er += scored.length;
        }
        const after = score[b] - score[1 - b];
        if (before < 0 && after >= 0) { F.winCand = null; B.loseCand = null; }
        if (before <= 0 && after > 0) { B.winCand = B.cur; F.loseCand = F.cur; }
      } else {
        F.justAllowedRun = false;
      }

      const r = { ev, pre, dp, sacFly, scored: scored.length, scoredPlayers: scored, outs, score: score.slice(), bases: bases.slice() };
      if (hooks && hooks.afterPA) hooks.afterPA(ctx || { batter: bt, pitcher: c, inning, top: b === 0 }, r);
      if (paused) yield { type: "paResult", ctx, r };

      if (b === 1 && inning >= 9 && score[1] > score[0]) { walkoff = true; break; }
    }
    B.line.push(runs);
  }

  for (;;) {
    yield* half(0);
    if (inning >= 9 && score[1] > score[0]) break; // 9回表終了でホームが勝っていれば裏はなし
    yield* half(1);
    if (inning >= 9 && score[0] !== score[1]) break;
    if (inning >= (opts.maxInnings || C.maxInnings)) break;
    inning++;
  }

  const res = {
    awayScore: score[0], homeScore: score[1], innings: inning, walkoff,
    line: [A.line, H.line], hits: [A.h, H.h], errors: [A.e, H.e],
    tie: score[0] === score[1],
    win: null, lose: null, save: null,
    lineups: [A.L.lineup, H.L.lineup],
    starters: [A.starter, H.starter],
    cg: [A, H].filter((S) => S.used.length === 1).map((S) => S.starter.id), // 完投した先発（第2弾 N5、新聞用）
  };

  if (!res.tie) {
    const W = score[1] > score[0] ? H : A, Lz = W === H ? A : H;
    let wp = W.winCand || W.starter;
    // 先発が5回（15アウト）未満で降りたら、勝ちは最初の救援投手に
    if (wp === W.starter && W.used.length > 1 && key && pst(W.starter).out - W.startOuts < 15) wp = W.firstRelief || W.starter;
    const lp = Lz.loseCand || Lz.starter;
    const fin = W.cur;
    let sv = null;
    if (fin !== wp && fin === W.L.closer && W.entry[fin.id] !== undefined && W.entry[fin.id] >= PI.closerLeadMin && W.entry[fin.id] <= PI.closerLeadMax) sv = fin;
    res.win = wp; res.lose = lp; res.save = sv;
    if (key) {
      pst(wp).w++;
      pst(lp).l++;
      if (sv) pst(sv).sv++;
    }
  }
  // ホールドとセーブ失敗：リード1〜3点（closerLeadMin〜Max）で出た救援投手が、
  // リードを保って降りればホールド（勝ち・セーブがついた投手は除く）、リードを失えばセーブ失敗
  res.holds = []; res.blown = [];
  for (const S of sides) {
    S.exit[S.cur.id] = leadOf(S);
    for (const x of S.used) {
      const e = S.entry[x.id];
      if (x === S.starter || e === undefined || e < PI.closerLeadMin || e > PI.closerLeadMax) continue;
      if (S.exit[x.id] <= 0) { res.blown.push(x); if (key) pst(x).bs = (pst(x).bs || 0) + 1; }
      else if (x !== res.win && x !== res.save) { res.holds.push(x); if (key) pst(x).hld = (pst(x).hld || 0) + 1; }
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
