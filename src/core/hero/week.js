// 主人公の1週間：行動（練習・休養・遊び）→ スロット → 試合の疲れ → ケガの判定 → 体調・やる気の変化
// 試合そのものは呼び出し側（M3 以降はリーグ）で行い、ここには「何試合出たか」だけを渡す
import { CONFIG } from "../config.js";
import { clamp } from "../league/player.js";
import { weekInfo } from "../calendar.js";
import { slotLuck, spinSlot, abilityGain, atCap } from "./slot.js";
import { practiceCue, injuryMul, recoveryBonus, conditionSwingMul } from "../league/skills.js";
import { heroKeys, addAbility, learnPitch, learnablePitches } from "./abilities.js";
import { restMul, playBonus, keepMotivationMul, lifeInjuryMul, lifeGrowthMul, lifeDeclineMul, lifeHealMul, lifeRecovery, gearBonus, campGrowthMul, campInjuryMul, clinicOk, holdClinic } from "./life.js";
import { partnerOf, isMarried, goOnDate, familyRestBonus, familyKeepMul } from "./family.js";
import { goGamble } from "./scandal.js";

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
    if (a.role && a.role !== (p.role || "f")) hidden = true; // 野手だけ・投手だけの練習
    if (a.winterOnly) hidden = hidden || !winter;
    else if (winter) { reason = "ウインターリーグ中"; hidden = true; }
    if (a.campOnly && !info.specialPractice) hidden = true;
    if (a.selfTrainingOnly && info.phase.id !== "selfTraining") hidden = true;
    if (a.mentor && !mentor) hidden = true;
    if (a.clinic && !clinicOk(p, week, cfg)) hidden = true; // 野球教室はオフと二軍の週だけ
    if (a.love === "date" && !partnerOf(p)) hidden = true; // デートは相手がいるときだけ
    if (a.love === "family" && !isMarried(p)) hidden = true;
    // ケガのときは、いつでも休養だけ（ウインターリーグ中でも）
    if (life.injury) {
      if (a.id === "rest") { hidden = false; reason = null; }
      else if (a.injuryOk && !hidden) reason = life.money < a.cost[1] ? "お金が足りない" : null;
      else if (!hidden) reason = "ケガで休養中";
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

/**
 * 1週間を進める（練習 → 試合の疲れ → 週末）。試合を別に進めるときは practiceWeek と finishHeroWeek を使う
 * @param {object} o { week, action, extra（居残り）, target（特打・特守で伸ばす能力）, pitch（投手：磨く球種・覚えたい球種）, games（この週に出た試合数） }
 * @returns その週のできごと（画面の「週のまとめ」に使う）
 */
export function playWeek(p, rng, o, cfg = CONFIG) {
  const rep = practiceWeek(p, rng, o, cfg);
  return finishHeroWeek(p, rng, rep, o.games || 0, cfg);
}

/** 週の前半：選んだ行動（練習ならスロット）。返り値は週の記録（finishHeroWeek に渡す） */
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
  const extra = !!o.extra && isPractice(a);
  const rep = {
    week: o.week, phase: info.phase.name, action: a.id, extra, forcedRest: wasInjured,
    spin: null, gains: {}, cost: 0,
    fatigueBefore: life.fatigue, conditionBefore: life.condition, motivationBefore: life.motivation,
    mentorBefore: life.mentor ? { id: life.mentor.id, affinity: life.mentor.affinity } : null, // 先輩との親密度の変化を週のまとめに出す
    injury: null, healed: false, games: 0,
  };

  // ---- 行動 ----
  if (isPractice(a)) {
    if (a.grows === "choose" && !heroKeys(p, cfg).includes(o.target)) throw new Error("特打・特守で伸ばす能力を選んでいない");
    const grows = growsOf(a, o.target, p, cfg);
    const keys = Object.keys(grows);
    const spin = spinSlot(rng, slotLuck(p, keys.length ? keys : ["breaking"], (a.slotBonus || 0) + gearBonus(p, cfg), cfg), cfg);
    const mul = info.growth * (extra ? cfg.extraPractice.growthMul : 1) * (a.growthMul || 1) * lifeGrowthMul(p, cfg) * campGrowthMul(p, o.week, cfg); // 専属トレーナー・自主トレの行き先
    // ウインターリーグはその場では伸びず、手ごたえをためて最後にまとめて効かせる
    if (a.grows === "winter") { rep.winterValue = spin.value; life.winter.score += spin.value; }
    for (const k of a.grows === "winter" ? [] : keys) {
      const g = abilityGain(p, k, spin, mul * grows[k], cfg);
      if (g > 0) {
        const d = addAbility(p, k, g, cfg, { pitch: o.pitch });
        if (d > 0) rep.gains[k] = d;
      }
    }
    // 投手の変化球の練習：どの球種を磨いたか
    if (keys.includes("breaking") && p.role === "p" && p.pitches) rep.pitch = (p.pitches.find((x) => x.name === o.pitch) || p.pitches.slice().sort((x, y) => y.lv - x.lv)[0]).name;
    // 新しい球種：スロットの目（時期・居残りの倍率込み）をためて、たまったら覚える
    if (a.grows === "newPitch") {
      life.pitchCue = (life.pitchCue || 0) + spin.value * mul;
      rep.pitchCue = life.pitchCue;
      if (life.pitchCue >= cfg.heroPitch.learn.need) {
        const x = learnPitch(p, o.pitch, rng, cfg);
        if (x) { rep.newPitch = x.name; life.pitchCue = 0; }
      }
    }
    rep.spin = { index: spin.index, value: spin.value, tier: spin.tier };
    // 金・虹で特殊能力のきっかけ。今の上限に届いた能力の練習は、ふつうの目でもきっかけになることがある
    rep.atCap = a.grows !== "winter" && keys.length > 0 && keys.every((k) => atCap(p, k, cfg));
    rep.skillEvents = practiceCue(p, rng, keys, spin, cfg, rep.atCap);
    if (rep.atCap) rep.capOpening = keys.some((k) => p.pot[k] - p.ab[k] > 0.5); // まだ本当の上限ではない
    const L = life.slotLog;
    L.spins++;
    if (spin.tier === "gold") L.gold++;
    if (spin.tier === "rainbow") L.rainbow++;
    if (spin.value <= 1) L.misses++;
    life.fatigue += a.fatigue * (extra ? cfg.extraPractice.fatigueMul : 1);
    life.motivation += cfg.motivation.practice;
  } else {
    life.fatigue += a.fatigue * (a.id === "rest" ? restMul(p, cfg) + familyRestBonus(p, cfg) : 1); // 住まい・家族で休養の効き目が変わる
    if (a.motivation) life.motivation += a.motivation + (a.id === "play" ? playBonus(p, cfg) : 0); // 住まい・車で遊びのやる気
    if (a.clinic && !wasInjured) rep.lifeNews = holdClinic(p, cfg); // 野球教室：ファンとイメージ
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
    life.money -= rep.cost;
    rep.lifeNews = [...(rep.lifeNews || []), ...d.news];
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
  // ---- 試合の疲れと、ふだんの回復 ----
  life.fatigue += p.role === "p" ? rep.pitchFatigue || 0 : rep.games * cfg.fatigue.perGame; // 投手は登板の疲れ（career.js で計算）
  life.fatigue -= cfg.fatigue.weeklyRecovery + recoveryBonus(p, cfg) + lifeRecovery(p, cfg);
  life.fatigue = clamp(life.fatigue, cfg.fatigue.min, cfg.fatigue.max);

  // ---- ケガの判定（休んでいる週はしない） ----
  if (!wasInjured && (isPractice(a) || rep.games > 0)) {
    const I = cfg.injury;
    if (life.fatigue > I.threshold) {
      const chance = (I.base + (life.fatigue - I.threshold) * I.perFatigue) * (a.injuryMul || 1) * injuryMul(p, cfg) * lifeInjuryMul(p, cfg) * campInjuryMul(p, rep.week, cfg);
      if (rng.chance(chance)) rep.injury = injure(p, rng, cfg);
    }
  }
  if (wasInjured) {
    life.injury.weeksLeft -= 1 + (a.healBonus || 0); // 治療院に通うと1週早く治る
    if (life.injury.weeksLeft <= 0) { life.injury = null; rep.healed = true; }
  }

  // ---- 体調とやる気 ----
  updateCondition(p, rng, a, cfg);
  const M = cfg.motivation;
  // 住まいによっては、やる気が高いときに下がりにくい
  life.motivation += (M.center - life.motivation) * M.drift * (life.motivation > M.center ? keepMotivationMul(p, cfg) * familyKeepMul(p, cfg) : 1);
  life.motivation = clamp(life.motivation, M.min, M.max);

  if (life.winter && life.winter.weeksLeft > 0) life.winter.weeksLeft--; // ケガで休んだ週も1週と数える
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
  p.life.injury = { id: sev.id, name: sev.name, weeksLeft: weeks, weeks };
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
export function heroYearEnd(p, rng, cfg = CONFIG) {
  p.age++;
  const D = cfg.decline;
  const start = D.start[p.gtype] + (p.longevity || 0); // 選手生命が長い区分は衰えが遅い
  const loss = {};
  if (p.age >= start) {
    for (const k of heroKeys(p, cfg)) {
      let d = D.base[0] + rng.next() * (D.base[1] - D.base[0]) + (p.age - start) * D.perYear;
      if (p.gtype === "genius") d *= D.geniusMul;
      d *= lifeDeclineMul(p, cfg); // 専属トレーナー
      loss[k] = addAbility(p, k, -d, cfg);
    }
  }
  return loss;
}
