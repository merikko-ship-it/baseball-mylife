// 主人公の1週間：行動（練習・休養・遊び）→ 確定の伸び → 試合の疲れ → ケガの判定 → 体調・やる気の変化
// 試合そのものは呼び出し側（M3 以降はリーグ）で行い、ここには「何試合出たか」だけを渡す
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";
import { weekInfo } from "../calendar.js";
import { slotLuck, tierProbabilities, greatChance, normalBaseValue, practiceGain, atCap, growthMultiplier, highValueMul } from "./slot.js";
import { addExp, addShard, addSkillHint, ensureExp } from "./upgrade.js";
import { practiceCue, injuryMul, recoveryBonus, conditionSwingMul } from "../league/skills.js";
import { heroKeys, addAbility, learnPitch, learnablePitches } from "./abilities.js";
import { restMul, playBonus, keepMotivationMul, lifeInjuryMul, lifeGrowthMul, lifeDeclineMul, lifeHealMul, lifeRecovery, gearBonus, campGrowthMul, campInjuryMul, clinicOk, holdClinic } from "./life.js";
import { partnerOf, isMarried, dateOptions, goOnDate, familyRestBonus, familyKeepMul } from "./family.js";
import { goGamble } from "./scandal.js";
import { mateBestKey, mateMatch, addMateAffinity, tryTeachSkill, isMateRival, applyRivalPracticeGain, isMateDisciple, applyDisciplePracticeGain } from "./mates.js";
import { hasActiveDisciple, performTeachDisciple, performDiscipleMeal, tryTeachDiscipleSkill } from "./disciple.js";
import { itemGrowthMul, itemInjuryMul, itemMotivationDropMul, tickItemEffects } from "./items.js";
import { tickPhase3Week } from "./hobbyCraftLab.js";
import { executeOuting, getPrefConfig } from "./outing.js";
import { treatmentInjuryMul, grantRehabExp, onInjuryHealed } from "./injuryTreatment.js";

export function actionById(id, cfg = CONFIG) {
  const a = cfg.actions.find((x) => x.id === id);
  if (!a) throw new Error(`行動がない: ${id}`);
  return a;
}

export const isPractice = (a) => a.grows !== null;

/**
 * その週に選べる行動。[{ action, ok, reason, hidden }]
 * hidden は「この時期には関係ないので画面に出さない」もの（キャンプ以外の特打、先輩がいないときの先輩の行動など）
 */
export function availableActions(p, week, cfg = CONFIG) {
  const info = weekInfo(week, cfg);
  const life = p.life;
  const winter = !!(life.winter && life.winter.weeksLeft > 0);
  const mentor = !!(life.mentor && life.mentor.id);
  return cfg.actions.map((a) => {
    let reason = null, hidden = false;
    if (a.role && !p.twoWay && a.role !== (p.role || "f")) hidden = true; // 野手だけ・投手だけの練習（二刀流は両方）
    if (a.winterOnly) hidden = hidden || !winter;
    else if (winter) { reason = "ウインターリーグ中"; hidden = true; }
    if (a.campOnly && !info.specialPractice) hidden = true;
    if (a.selfTrainingOnly && info.phase.id !== "selfTraining") hidden = true;
    if (a.mentor && !mentor) hidden = true;
    if (a.disciple && !hasActiveDisciple(p)) hidden = true;
    if (a.clinic && !clinicOk(p, week, cfg)) hidden = true; // 野球教室はオフと二軍の週だけ
    if (a.love === "date" && !partnerOf(p)) hidden = true; // デートは相手がいるときだけ
    if (a.love === "family" && !isMarried(p)) hidden = true;
    // ケガのときは、いつでも休養だけ（ウインターリーグ中でも）
    if (life.injury) {
      if (a.id === "rest") { hidden = false; reason = null; }
      else if (a.injuryOk && !hidden) reason = life.money < a.cost[1] ? "お金が足りない" : null;
      else if (!hidden) reason = "ケガで休養中";
    } else if (!hidden && !reason && a.love === "date") {
      if (!dateOptions(p, cfg).some((o) => o.ok)) reason = "お金が足りない";
    } else if (!hidden && !reason && a.cost && life.money < (a.gamble ? a.cost[0] : a.cost[1])) reason = "お金が足りない"; // 競馬・競艇はいちばん安い賭けができればよい
    if (!hidden && !reason && a.grows === "newPitch" && (!learnablePitches(p, cfg).length || (p.pitches || []).length >= cfg.heroPitch.learn.max)) reason = "変化球はこれ以上覚えられない";
    return { action: a, ok: !hidden && !reason, reason: reason || (hidden ? "この時期は選べない" : null), hidden };
  });
}

/** 疲れているのに練習しようとしている（「無理をしますか？」の確認が要る） */
export function needsConfirm(p, actionId, cfg = CONFIG) {
  return isPractice(actionById(actionId, cfg)) && p.life.fatigue > cfg.fatigue.warnAt;
}

/** 行動で伸びる能力と、その効き。特打・特守は選んだ能力、先輩との自主トレは先輩の得意な能力 */
function growsOf(a, target, p, cfg = CONFIG) {
  if (a.grows === "choose") return { [target]: 1 };
  if (a.grows === "newPitch") return {}; // 能力は伸びず、新しい球種の手ごたえがたまる
  if (a.grows === "mentor") {
    const k = p.life.mentor && p.life.mentor.bestKey;
    return { [heroKeys(p, cfg).includes(k) ? k : heroKeys(p, cfg)[0]]: 1 };
  }
  if (a.grows === "winter") return Object.fromEntries(((p.life.winter && p.life.winter.keys) || []).map((k) => [k, 1]));
  return a.grows || {};
}

function resolveMode(o, a, cfg) {
  if (!isPractice(a)) return "normal";
  const raw = o && o.mode ? o.mode : o && o.extra ? "hard" : "normal";
  return cfg.practice.modes[raw] ? raw : "normal";
}

function practiceParams(p, week, a, o, cfg) {
  const info = weekInfo(week, cfg);
  const mode = resolveMode(o, a, cfg);
  const modeCfg = cfg.practice.modes[mode];
  const grows = growsOf(a, o && o.target, p, cfg);
  const keys = Object.keys(grows);
  const luck = slotLuck(p, keys.length ? keys : ["breaking"], (a.luckBonus ?? a.slotBonus ?? 0) + gearBonus(p, cfg), cfg);
  const probs = tierProbabilities(luck, cfg);
  const gChance = greatChance(luck, mode, cfg);
  const baseVal = normalBaseValue(luck, mode, cfg);
  let mateInfo = null;
  let modeGrowthMul = modeCfg.growthMul;
  let fatigueMul = modeCfg.fatigueMul;
  if (mode === "mates") {
    const mate = o && o.mate ? o.mate : null;
    mateInfo = mateMatch(p, mate, grows, cfg);
    modeGrowthMul = !mate && o && o.mateMul != null ? o.mateMul : mateInfo.mul;
    fatigueMul = mateInfo.fatigueMul;
  }
  const mul = info.growth * modeGrowthMul * (a.growthMul || 1) * lifeGrowthMul(p, cfg) * campGrowthMul(p, week, cfg) * itemGrowthMul(p, cfg);
  return { info, mode, modeCfg, grows, keys, luck, probs, gChance, baseVal, mul, fatigueMul, mateInfo };
}

/**
 * 行動の伸びの目安（乱数を使わない・大成功なしのふだんの値）。ボタン表示用
 * @param {object} G 選手生活（または主人公 p）
 * @param {string} actionId 行動の id
 * @param {object} opts { week?, mode?, extra?, target?, mate?, mateId?, mateMul? }
 */
export function expectedGain(G, actionId, opts = {}, cfg = CONFIG) {
  const p = G && G.L && G.L.players ? G.L.players[G.heroId] : G;
  const week = opts.week ?? (G && G.week) ?? 0;
  const a = actionById(actionId, cfg);
  if (!isPractice(a) || a.grows === "winter" || a.grows === "newPitch") return {};
  if (a.grows === "choose" && !heroKeys(p, cfg).includes(opts.target)) return {};
  const resolved = opts.mode === "mates" && !opts.mate && opts.mateId != null && G && G.L && G.L.players
    ? { ...opts, mate: G.L.players[opts.mateId] || null }
    : opts;
  const { grows, keys, probs, baseVal, mul } = practiceParams(p, week, a, resolved, cfg);
  const out = {};
  for (const k of keys) out[k] = practiceGain(p, k, baseVal, mul * grows[k], probs.rainbow, cfg);
  return out;
}

/**
 * 行動で入る経験点の目安（乱数を使わない・大成功なしのふだんの値）。ボタン表示用
 * 端数の持ち越し・恒久ブースト・お守り3倍は表示では無視する
 * @param {object} G 選手生活（または主人公 p）
 * @param {string} actionId 行動の id
 * @param {object} opts { week?, mode?, extra?, target?, mate?, mateId?, mateMul? }
 */
export function expectedExp(G, actionId, opts = {}, cfg = CONFIG) {
  const p = G && G.L && G.L.players ? G.L.players[G.heroId] : G;
  const week = opts.week ?? (G && G.week) ?? 0;
  const a = actionById(actionId, cfg);
  if (!isPractice(a) || a.grows === "winter" || a.grows === "newPitch") return {};
  if (a.grows === "choose" && !heroKeys(p, cfg).includes(opts.target)) return {};
  const resolved = opts.mode === "mates" && !opts.mate && opts.mateId != null && G && G.L && G.L.players
    ? { ...opts, mate: G.L.players[opts.mateId] || null }
    : opts;
  const { grows, keys, baseVal, mul } = practiceParams(p, week, a, resolved, cfg);
  const out = {};
  for (const k of keys) {
    const ex = practiceExp(p, k, baseVal, mul * grows[k], cfg);
    for (const [ek, v] of Object.entries(ex)) out[ek] = (out[ek] || 0) + v;
  }
  return out;
}

/** 選択中の行動と仲間に対する得意一致・倍率を返す（UI表示用） */
export function mateMatchForAction(G, actionId, mateOrId, opts = {}, cfg = CONFIG) {
  const p = G && G.L && G.L.players ? G.L.players[G.heroId] : G;
  const mate = mateOrId && typeof mateOrId === "object"
    ? mateOrId
    : (mateOrId != null && G && G.L && G.L.players ? G.L.players[mateOrId] || null : null);
  const a = actionById(actionId, cfg);
  const M = cfg.practice.mates;
  if (!isPractice(a) || (a.grows === "choose" && !heroKeys(p, cfg).includes(opts.target))) {
    return { matched: false, mul: M.growthMul, fatigueMul: M.fatigueMul, bestKey: mate ? mateBestKey(mate, cfg) : null, diff: 0 };
  }
  return mateMatch(p, mate, growsOf(a, opts.target, p, cfg), cfg);
}

/**
 * 1週間を進める（練習 → 試合の疲れ → 週末）。試合を別に進めるときは practiceWeek と finishHeroWeek を使う
 * @param {object} o { week, action, mode（"normal"|"hard"|"mates"）, extra（互換：true で hard）, target（特打・特守で伸ばす能力）, pitch（投手：磨く球種・覚えたい球種）, games（この週に出た試合数） }
 * @returns その週のできごと（画面の「週のまとめ」に使う）
 */
export function playWeek(p, rng, o, cfg = CONFIG) {
  const rep = practiceWeek(p, rng, o, cfg);
  if (o.batGames !== undefined) rep.batGames = o.batGames;
  if (o.pitchGames !== undefined) rep.pitchGames = o.pitchGames;
  if (o.pitchStarts !== undefined) rep.pitchStarts = o.pitchStarts;
  return finishHeroWeek(p, rng, rep, o.games || 0, cfg);
}

/** 週の前半：選んだ行動（練習なら確定の伸び）。返り値は週の記録（finishHeroWeek に渡す） */
export function practiceWeek(p, rng, o, cfg = CONFIG) {
  const life = p.life;
  const info = weekInfo(o.week, cfg);
  const wasInjured = !!life.injury;
  const wanted = actionById(o.action || "rest", cfg);
  const a = wasInjured && !wanted.injuryOk ? actionById("rest", cfg) : wanted;
  if (!wasInjured || a.injuryOk) {
    const av = availableActions(p, o.week, cfg).find((x) => x.action.id === a.id);
    if (!av.ok) throw new Error(`${a.name}は選べない：${av.reason}`);
  }
  const mode = resolveMode(o, a, cfg);
  const extra = isPractice(a) && mode === "hard";
  const rep = {
    week: o.week, phase: info.phase.name, action: a.id, target: o.target || null, mode: isPractice(a) ? mode : null, extra, forcedRest: wasInjured,
    practiced: false, great: false, insight: false, mate: null, taught: null, gains: {}, gainFrac: {}, cost: 0,
    fatigueBefore: life.fatigue, conditionBefore: life.condition, motivationBefore: life.motivation,
    mentorBefore: life.mentor ? { id: life.mentor.id, affinity: life.mentor.affinity } : null, // 先輩との親密度の変化を週のまとめに出す
    injury: null, healed: false, games: 0,
  };

  // ---- 行動 ----
  if (isPractice(a)) {
    if (a.grows === "choose" && !heroKeys(p, cfg).includes(o.target)) throw new Error("特打・特守で伸ばす能力を選んでいない");
    const { grows, keys, probs, gChance, baseVal, mul, fatigueMul, mateInfo } = practiceParams(p, o.week, a, o, cfg);
    rep.practiced = true;
    const great = rng.chance(gChance);
    const val = great ? baseVal * cfg.practice.great.mul : baseVal;
    // ウインターリーグはその場では伸びず、手ごたえをためて最後にまとめて効かせる
    if (a.grows === "winter") {
      const wv = Math.round(val * 10) / 10;
      rep.winterValue = wv;
      life.winter.score = Math.round((life.winter.score + wv) * 10) / 10;
    }
    // フェーズ1（2026-12-07）：練習は能力を直接上げず、経験点をためる（能力強化の画面で使う）
    const equiv = {}; // 前の練習なら伸びた分（ライバルの伸びに使う）
    const expDelta = {};
    for (const k of a.grows === "winter" ? [] : keys) {
      const g = practiceGain(p, k, val, mul * grows[k], probs.rainbow, cfg);
      if (g > 0) equiv[k] = g;
      const ex = practiceExp(p, k, val, mul * grows[k], cfg);
      for (const ek in ex) expDelta[ek] = (expDelta[ek] || 0) + ex[ek];
      rep.gainFrac[k] = p.ab[k] >= cfg.ability.max - 1e-9 ? 0 : Math.max(0, p.ab[k] - Math.floor(p.ab[k] + 1e-9));
    }
    rep.exp = grantExp(p, expDelta, cfg);
    rep.equiv = equiv; // 前の仕組みなら伸びた分（見込み。テスト・ライバル用）
    if (keys.includes("breaking") && o.pitch) life.pitchFocus = o.pitch; // 変化球を強化したとき、この球種を磨く
    // 投手の変化球の練習：どの球種を磨いたか
    if (keys.includes("breaking") && (p.role === "p" || p.twoWay) && p.pitches && p.pitches.length) rep.pitch = (p.pitches.find((x) => x.name === o.pitch) || p.pitches.slice().sort((x, y) => y.lv - x.lv)[0]).name;
    // 新しい球種：確定の練習値（時期・ハードなどの倍率込み）をためて、たまったら覚える
    if (a.grows === "newPitch") {
      life.pitchCue = (life.pitchCue || 0) + val * mul;
      rep.pitchCue = life.pitchCue;
      if (life.pitchCue >= cfg.heroPitch.learn.need) {
        const x = learnPitch(p, o.pitch, rng, cfg);
        if (x) { rep.newPitch = x.name; life.pitchCue = 0; }
      }
    }
    // 大成功・ひらめきで特殊能力のきっかけ。今の上限に届いた能力の練習は、ふだんでもきっかけになることがある
    rep.atCap = a.grows !== "winter" && keys.length > 0 && keys.every((k) => atCap(p, k, cfg));
    // きっかけは、今までのスロットの金・虹と同じ確率で引く（覚える特殊能力の数を変えないため。大成功とは別。2026-12-05 Claude）
    const u = keys.length > 0 ? rng.next() : 1;
    const cueTier = u < probs.rainbow ? "rainbow" : u < probs.rainbow + probs.gold ? "gold" : "normal";
    const insight = cueTier !== "normal";
    rep.great = great;
    rep.skillEvents = practiceCue(p, rng, keys, { great: cueTier === "rainbow", insight: cueTier === "gold", atCap: rep.atCap }, cfg);
    rep.insight = insight && rep.skillEvents.length > 0;
    if (rep.atCap) rep.capOpening = false;
    const L = life.practiceLog || (life.practiceLog = { count: 0, great: 0, insight: 0, teach: 0 });
    L.count++;
    rep.shards = practiceShards(p, L.count, cfg);
    if (great) L.great++;
    if (great || rep.insight) rep.hint = practiceHint(p, keys, L.count, great ? 2 : 1, cfg);
    if (rep.insight) L.insight++;
    life.fatigue += a.fatigue * fatigueMul;
    if (mode === "mates") {
      life.motivation = clamp(life.motivation + cfg.practice.mates.motivationBonus, cfg.motivation.min, cfg.motivation.max);
      if (o && o.mate && mateInfo) {
        const mate = o.mate;
        rep.mate = { id: mate.id, name: mate.name, matched: mateInfo.matched, mul: mateInfo.mul };
        if (mateInfo.matched) {
          const taught = tryTeachSkill(p, mate, rng, cfg);
          if (taught) {
            rep.taught = taught;
            L.teach++;
          }
        }
        if (isMateDisciple(p, mate)) {
          const dRng = o.discipleRng || Rng.fromSeed(`${o.seed || "disc"}-disc-mates-${o.year || 1}-${o.week || 0}-${mate.id}`);
          const dTaught = tryTeachDiscipleSkill(p, mate, dRng, cfg);
          if (dTaught) rep.discipleTaught = dTaught;
          const dGain = applyDisciplePracticeGain(mate, equiv, cfg);
          if (Object.keys(dGain).length) rep.disciplePracticeGain = { id: mate.id, name: mate.name, gains: dGain };
          if (p.life.disciple) p.life.disciple.lessons = (p.life.disciple.lessons || 0) + 1;
        }
        addMateAffinity(p, mate, cfg);
        if (isMateRival(p, mate)) applyRivalPracticeGain(mate, equiv, cfg);
      }
    } else {
      life.motivation += cfg.motivation.practice;
    }
  } else {
    life.fatigue += a.fatigue * (a.id === "rest" ? restMul(p, cfg) + familyRestBonus(p, cfg) : 1); // 住まい・家族で休養の効き目が変わる
    if (a.motivation) life.motivation += a.motivation + ((a.id === "play" || a.id === "outing") ? playBonus(p, cfg) : 0); // 住まい・車で遊び／お出かけのやる気
    if (a.clinic && !wasInjured) rep.lifeNews = holdClinic(p, cfg); // 野球教室：ファンとイメージ
    if (a.id === "teachDisciple" && !wasInjured) {
      const dp = o.disciplePlayer || o.disciple || null;
      if (dp) {
        const dRng = o.discipleRng || Rng.fromSeed(`${o.seed || "disc"}-disc-teach-${o.year || 1}-${o.week || 0}-${dp.id}`);
        const dRes = performTeachDisciple(p, dp, dRng, cfg);
        if (dRes) {
          rep.disciple = dRes;
          rep.exp = dRes.exp;
          if (dRes.taught) rep.discipleTaught = dRes.taught;
        }
      }
    }
    if (a.id === "discipleMeal" && !wasInjured) {
      const dp = o.disciplePlayer || o.disciple || null;
      if (dp) {
        const mRes = performDiscipleMeal(p, dp, cfg);
        if (mRes) rep.discipleMeal = mRes;
      }
    }
  }
  // 競馬・競艇：賭けた額と払い戻し（cost は差し引きの損。勝てばマイナス）
  if (a.gamble && !wasInjured) {
    const g = goGamble(p, o.bet, rng, cfg);
    rep.cost = g.bet - g.payout;
    rep.gamble = { bet: g.bet, payout: g.payout, mul: g.mul };
    rep.lifeNews = [...(rep.lifeNews || []), ...g.news];
  } else
  // デート：行き先で費用と親密度が変わる
  if (a.love === "date" && !wasInjured) {
    const d = goOnDate(p, o.place, rng, cfg);
    rep.cost = d.cost;
    rep.place = d.place;
    rep.date = { place: d.place, reaction: d.reaction, gain: d.gain, affinityBefore: d.affinityBefore, affinityAfter: d.affinityAfter };
    life.money -= rep.cost;
    rep.lifeNews = [...(rep.lifeNews || []), ...d.news];
  } else
  // お出かけ（箱庭マップで選んだスポットの結果を反映）
  if (a.id === "outing" && !wasInjured) {
    if (o.outingResult) {
      rep.outing = o.outingResult;
      rep.cost = o.outingResult.cost || 0;
      rep.exp = o.outingResult.gainedExp || {};
    } else if (o.outing && o.outing.spot) {
      const res = executeOuting(p, o.outing.prefId, o.outing.spot, o.outing.opts || {}, cfg, () => rng.next());
      if (!res.ok) throw new Error(res.reason || "お出かけできません");
      const pref = getPrefConfig(o.outing.prefId, cfg);
      rep.outing = {
        ...res,
        prefId: o.outing.prefId,
        prefName: pref.name,
        spotId: o.outing.spot.id,
        spotName: o.outing.spot.name,
        spotType: o.outing.spot.type,
      };
      rep.cost = res.cost || 0;
      rep.exp = res.gainedExp || {};
    }
  } else
  // お金のかかる行動（遊び・食事・個人トレーナー・治療院）
  if (a.cost && (!wasInjured || a.injuryOk)) {
    rep.cost = rng.int(a.cost[0], a.cost[1]);
    life.money -= rep.cost;
  }

  return rep;
}

/** 週の後半：試合の疲れ、ふだんの回復、ケガの判定、体調とやる気の変化 */
export function finishHeroWeek(p, rng, rep, games, cfg = CONFIG) {
  const life = p.life;
  const a = actionById(rep.action, cfg);
  const wasInjured = rep.forcedRest;
  rep.games = games;
  // ---- 試合に出た分の経験点（疲れが少ないほど満額。フェーズ1） ----
  if (games > 0 || (p.twoWay && ((rep.batGames || 0) > 0 || (rep.pitchStarts || 0) > 0 || (rep.pitchGames || 0) > 0))) {
    rep.gameExp = matchExp(p, games, cfg, { batGames: rep.batGames, pitchGames: rep.pitchGames, pitchStarts: rep.pitchStarts });
  }
  // ---- 試合の疲れと、ふだんの回復 ----
  if (p.twoWay && (rep.pitchFatigue || 0) > 0) {
    const batOnly = Math.max(0, (rep.batGames ?? (p.role === "f" ? rep.games : 0)) - (rep.pitchGames || 0));
    const mul = batOnly > 0 ? (cfg.hero?.twoWay?.pitchFatigueMul ?? 0.6) : 1;
    life.fatigue += batOnly * cfg.fatigue.perGame + rep.pitchFatigue * mul;
  } else {
    life.fatigue += p.role === "p" ? rep.pitchFatigue || 0 : rep.games * cfg.fatigue.perGame; // 投手は登板の疲れ（career.js で計算）
  }
  life.fatigue -= cfg.fatigue.weeklyRecovery + recoveryBonus(p, cfg) + lifeRecovery(p, cfg);
  life.fatigue = clamp(life.fatigue, cfg.fatigue.min, cfg.fatigue.max);

  // ---- ケガの判定（休んでいる週はしない） ----
  if (!wasInjured && (isPractice(a) || rep.games > 0)) {
    const I = cfg.injury;
    if (life.fatigue > I.threshold) {
      const modeInj = rep.practiced && rep.mode && cfg.practice.modes[rep.mode] ? (cfg.practice.modes[rep.mode].injuryMul || 1) : 1;
      const chance = (I.base + (life.fatigue - I.threshold) * I.perFatigue) * (a.injuryMul || 1) * modeInj * injuryMul(p, cfg) * lifeInjuryMul(p, cfg) * campInjuryMul(p, rep.week, cfg) * itemInjuryMul(p, cfg) * antiAgingInjuryMul(p, rep.year, cfg) * treatmentInjuryMul(p, rep.year, rep.week, cfg);
      if (rng.chance(chance)) rep.injury = injure(p, rng, cfg);
    }
  }
  if (wasInjured) {
    if (life.injury.plan === "rest") {
      const rehab = grantRehabExp(p, cfg);
      if (Object.keys(rehab).length) {
        rep.rehabExp = rehab;
        rep.exp = rep.exp || {};
        for (const [k, v] of Object.entries(rehab)) rep.exp[k] = (rep.exp[k] || 0) + v;
      }
    }
    life.injury.weeksLeft -= 1 + (a.healBonus || 0); // 治療院に通うと1週早く治る
    if (life.injury.weeksLeft <= 0) {
      rep.healResult = onInjuryHealed(p, life.injury, { year: rep.year ?? 1, week: rep.week ?? 0, seed: rep.seed }, cfg);
      life.injury = null;
      rep.healed = true;
    }
  }

  // 子どもの「手づくりのお守り」（経験点3倍）の残り週
  if (life.childGiftBuffWeeks > 0) life.childGiftBuffWeeks--;
  tickPhase3Week(p);

  // ---- 体調とやる気 ----
  updateCondition(p, rng, a, cfg);
  if (rep.healResult?.conditionDelta) {
    life.condition = clamp(life.condition + rep.healResult.conditionDelta, 0, cfg.condition.levels.length - 1);
  }
  const M = cfg.motivation;
  // 住まいによっては、やる気が高いときに下がりにくい
  life.motivation += (M.center - life.motivation) * M.drift * (life.motivation > M.center ? keepMotivationMul(p, cfg) * familyKeepMul(p, cfg) * itemMotivationDropMul(p, cfg) : 1);
  life.motivation = clamp(life.motivation, M.min, M.max);

  if (life.winter && life.winter.weeksLeft > 0) life.winter.weeksLeft--; // ケガで休んだ週も1週と数える
  tickItemEffects(p);
  rep.fatigue = life.fatigue;
  rep.condition = life.condition;
  rep.motivation = life.motivation;
  p.injured = !!life.injury; // リーグの試合に出られるか
  return rep;
}

export function injure(p, rng, cfg = CONFIG) {
  const I = cfg.injury;
  const list = p.role === "p" ? I.pitcher : I.severities; // 投手は肩・ひじ
  const sev = list[rng.weighted(list.map((s) => s.weight))];
  const weeks = Math.max(1, Math.round(rng.int(sev.weeks[0], sev.weeks[1]) * lifeHealMul(p, cfg))); // 専属の治療師
  const loss = {};
  if (sev.abilityLoss) {
    const n = rng.int(sev.abilitiesHit[0], sev.abilitiesHit[1]);
    for (const k of rng.shuffle(sev.keys || heroKeys(p, cfg)).slice(0, n)) {
      const d = rng.int(sev.abilityLoss[0], sev.abilityLoss[1]);
      loss[k] = addAbility(p, k, -d, cfg);
    }
  }
  const minTreat = cfg.injuryTreatment?.minWeeks ?? 3;
  p.life.injury = {
    id: sev.id,
    name: sev.name,
    weeksLeft: weeks,
    weeks,
    ...(Object.keys(loss).length ? { loss } : {}),
    ...(weeks >= minTreat ? { pendingPlan: true } : {}),
  };
  p.life.injuries++;
  p.life.motivation += cfg.motivation.injury;
  return { id: sev.id, name: sev.name, weeks, loss };
}

function updateCondition(p, rng, a, cfg) {
  const C = cfg.condition, life = p.life;
  const swing = conditionSwingMul(p, cfg);
  const score = (life.motivation - 50) / 100 - Math.max(0, life.fatigue - C.fatigueFrom) / C.fatigueScale;
  let up = clamp((C.up + score * C.sens + (a.conditionUp || 0)) * swing, C.min * swing, C.max * swing);
  let down = clamp((C.down - score * C.sens) * swing, C.min * swing, C.max * swing);
  if (up + down > 1) { const s = 1 / (up + down); up *= s; down *= s; }
  const u = rng.next();
  if (u < up) life.condition = Math.min(C.levels.length - 1, life.condition + 1);
  else if (u < up + down) life.condition = Math.max(0, life.condition - 1);
}

/** 年の終わり：年齢を1つ足し、衰えの年齢を過ぎていれば能力が下がる。返り値は下がった量 */
export function heroYearEnd(p, rng, cfg = CONFIG, year = null) {
  p.age++;
  const D = cfg.decline;
  const start = D.start[p.gtype] + (p.longevity || 0); // 選手生命が長い区分は衰えが遅い
  const loss = {};
  if (p.age >= start) {
    for (const k of heroKeys(p, cfg)) {
      let d = D.base[0] + rng.next() * (D.base[1] - D.base[0]) + (p.age - start) * D.perYear;
      if (p.gtype === "genius") d *= D.geniusMul;
      d *= lifeDeclineMul(p, cfg); // 専属トレーナー
      if (year != null && p.life?.lab?.antiAgingYear === year && typeof cfg.lifeSystems?.lab?.antiAgingDeclineMul === "number") {
        d *= cfg.lifeSystems.lab.antiAgingDeclineMul;
      }
      loss[k] = addAbility(p, k, -d, cfg);
    }
  }
  return loss;
}

// ---------------------------------------------------------------- 経験点（フェーズ1・2026-12-07）

/** 経験点 +1 の費用（その能力の今の値の段階。得意・苦手は使うときに効く） */
function abilityTierCost(v, cfg) {
  const t = cfg.expGrowth.baseCostByVal;
  return (t.find((x) => Math.floor(v + 1e-9) <= x.max) || t[t.length - 1]).cost;
}

/** 成長の型と年齢による経験点の倍率（config.expGrowth.typeAgeMul を年齢間で直線補間） */
export function expTypeAgeMul(p, cfg = CONFIG) {
  const tbl = cfg.expGrowth?.typeAgeMul;
  if (!tbl) return 1;
  const pts = tbl[p.gtype] || tbl.normal;
  if (!Array.isArray(pts) || !pts.length) return 1;
  if (p.age <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [a1, v1] = pts[i], [a0, v0] = pts[i - 1];
    if (p.age <= a1) return v0 + ((v1 - v0) * (p.age - a0)) / (a1 - a0);
  }
  return pts[pts.length - 1][1];
}

/**
 * 練習1回で入る経験点 { str, tec, … }（小数のまま）。
 * 量＝前の練習の伸び（年齢と型・能力値に応じたブレーキまで込み）× 型×年齢倍率 × その能力の +1 の費用。
 * 配分は practiceBaseExp の比率
 */
export function practiceExp(p, k, value, mul, cfg = CONFIG) {
  const EG = cfg.expGrowth;
  if (!EG || !p.ab || p.ab[k] === undefined || p.ab[k] >= cfg.ability.max - 1e-9) return {};
  let g = value * mul * growthMultiplier(p, cfg) * expTypeAgeMul(p, cfg) * highValueMul(p.ab[k], cfg);
  const total = g * abilityTierCost(p.ab[k], cfg) * (EG.practiceExpScale ?? 1);
  const mix = EG.practiceBaseExp[k] || { mnt: 1 };
  const sum = Object.values(mix).reduce((x, y) => x + y, 0) || 1;
  const out = {};
  for (const [ek, w] of Object.entries(mix)) out[ek] = (total * w) / sum;
  return out;
}

/** 小数の経験点を端数を持ち越しながら加える（返り値は実際に入った整数の分） */
function grantExp(p, delta, cfg = CONFIG) {
  const life = ensureExp(p);
  const carry = life.expCarry || (life.expCarry = {});
  const whole = {};
  for (const [k, v] of Object.entries(delta)) {
    const x = (carry[k] || 0) + v;
    whole[k] = Math.floor(x + 1e-9);
    carry[k] = x - whole[k];
  }
  return addExp(p, whole, 1, cfg);
}

/** 試合に出た分の経験点 */
function matchExp(p, games, cfg, opts = {}) {
  const EG = cfg.expGrowth;
  if (!EG || !EG.matchBaseExp) return {};
  const f = p.life.fatigue;
  const row = EG.matchFatigueMul.find((r) => f <= r.maxFatigue) || EG.matchFatigueMul[EG.matchFatigueMul.length - 1];
  const ageMul = expTypeAgeMul(p, cfg);
  const delta = {};
  if (p.twoWay) {
    const batGames = opts.batGames ?? (p.role === "f" ? games : 0);
    const pitStarts = opts.pitchStarts ?? (p.role === "p" ? (opts.pitchGames ?? games) : 0);
    const pitGames = pitStarts > 0 ? pitStarts : (p.role === "p" ? (opts.pitchGames ?? 0) : 0);
    if (batGames > 0) {
      const bf = EG.matchBaseExp.f || {};
      for (const [k, v] of Object.entries(bf)) delta[k] = (delta[k] || 0) + v * batGames * row.mul * ageMul;
    }
    if (pitGames > 0) {
      const bp = EG.matchBaseExp.p || {};
      for (const [k, v] of Object.entries(bp)) delta[k] = (delta[k] || 0) + v * pitGames * row.mul * ageMul;
    }
    return Object.keys(delta).length ? grantExp(p, delta, cfg) : {};
  }
  const base = EG.matchBaseExp[p.role === "p" ? "p" : "f"] || {};
  for (const [k, v] of Object.entries(base)) delta[k] = v * games * row.mul * ageMul;
  return grantExp(p, delta, cfg);
}

/** 練習の累計回数の節目で栄光のかけら（生涯で1回ずつ） */
function practiceShards(p, count, cfg) {
  const PS = cfg.expGrowth && cfg.expGrowth.practiceShards;
  if (!PS) return null;
  const got = [];
  for (const size of ["s", "l"]) if ((PS[size] || []).includes(count)) { addShard(p, "glory", size); got.push(size); }
  return got.length ? got : null;
}

/** 大成功・ひらめきで、練習した能力に関係する特能のひらめき（習得の経験点が割引になる）。乱数は使わない */
function practiceHint(p, keys, count, lv, cfg) {
  const cand = cfg.skills.defs.filter((d) => p.twoWay || (d.role || "f") === p.role || d.role === "both")
    .filter((d) => d.kind !== "minus" && d.practice.some((k) => keys.includes(k)))
    .filter((d) => (d.kind === "grade" ? (p.skills?.[d.id] || "D") !== "A" : !p.skills?.[d.id]));
  if (!cand.length) return null;
  const d = cand[count % cand.length];
  addSkillHint(p, d.id, lv);
  return { id: d.id, name: d.name, lv: p.life.skillHints[d.id] };
}

/** アンチエイジング解析をした年のケガの確率の倍率（T-042） */
function antiAgingInjuryMul(p, year, cfg) {
  const m = cfg.lifeSystems?.lab?.antiAgingInjuryMul;
  return year != null && typeof m === "number" && p.life?.lab?.antiAgingYear === year ? m : 1;
}
