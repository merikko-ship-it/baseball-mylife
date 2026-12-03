// 投手の主人公の指示モード（第2弾 N4）。DOM は使わない。数値は config の heroPitch.direct と heroPitch.pinch
//   ふだん：打者ごとに「配球（直球中心・変化球中心）」「コース（内角・外角）」「勝負（勝負する・歩かせてもいい）」を決める
//           打者も投手のタイプと自分のタイプで狙いを決めていて、外れると打ちにくく、当たると打たれやすい（野手の指示の裏返し）
//   ピンチ（得点圏に走者）：1球ごとに球種とコースを選ぶ。四球・三振・打球のどれになるかをここで決め、
//           打球になったら安打か凡打かは試合の計算（game.js）に任せる
import { CONFIG } from "../config.js";
import { clamp, pitchingRating } from "../league/player.js";
import { fastballShare } from "../league/atbat.js";
import { pickBreaking, sortedPitches } from "../league/pitches.js";

const DI = (cfg) => cfg.heroPitch.direct;
const PN = (cfg) => cfg.heroPitch.pinch;
export const ZONE_NAME = { in: "内角", out: "外角", high: "高め", low: "低め", ball: "ボール球", middle: "真ん中" };

/** 打者の型：パワー型・ミート型・ふつう */
function batterKind(bt, cfg) {
  const g = DI(cfg).lean.typeGap;
  const d = bt.ab.power - bt.ab.contact;
  return d >= g ? "power" : d <= -g ? "contact" : "even";
}

/**
 * 打者の狙いの傾き。直球を待つ確率と、内角を待つ確率（ふだんの打者ごとの読み合い用）
 * @returns { fast, inside, hint }（hint は画面に出す一言）
 */
export function batterLean(bt, pitcher, cfg = CONFIG) {
  const L = DI(cfg).lean;
  const kind = batterKind(bt, cfg);
  const fast = clamp(fastballShare(pitcher, cfg) + (kind === "power" ? L.powerFast : 0), 0.2, 0.85);
  const inside = kind === "power" ? L.powerIn : kind === "contact" ? 1 - L.contactOut : 0.5;
  const hint = `${kind === "power" ? "長打のある打者" : kind === "contact" ? "当てるのがうまい打者" : "バランスのいい打者"}。${fast >= 0.6 ? "直球を待ちがち" : fast <= 0.4 ? "変化球を待ちがち" : "球種は五分"}・${inside >= 0.58 ? "内角に強い" : inside <= 0.42 ? "外角をよく打つ" : "コースは五分"}`;
  return { fast, inside, hint };
}

/** 打者の狙いを引く（ふだん） */
export function batterGuess(rng, bt, pitcher, cfg = CONFIG) {
  const l = batterLean(bt, pitcher, cfg);
  return { kind: rng.chance(l.fast) ? "fast" : "break", loc: rng.chance(l.inside) ? "in" : "out" };
}

/**
 * ふだんの指示を補正に入れる。勝負球（ctx.pitch）を指示に合わせて決め直す
 * @param plan { mix: "fast"|"break"|null, loc: "in"|"out"|null, approach: "careful"|null }
 * @returns { right, wrong, guess, pitch }
 */
export function applyPlan(mod, plan, ctx, rng, cfg = CONFIG) {
  const D = DI(cfg);
  const p = ctx.pitcher, bt = ctx.batter;
  let pitch = ctx.pitch;
  if (plan.mix === "fast") pitch = { kind: "fast", name: "ストレート", lv: 0, loc: pitch.loc };
  else if (plan.mix === "break") {
    const b = pickBreaking(rng, p, cfg);
    if (b) pitch = { kind: "break", name: b.name, lv: b.lv, loc: pitch.loc };
  }
  if (plan.loc) pitch = { ...pitch, loc: plan.loc };
  const guess = batterGuess(rng, bt, p, cfg);
  let right = 0, wrong = 0;
  if (plan.mix) (guess.kind === pitch.kind ? right++ : wrong++);
  if (plan.loc) (guess.loc === pitch.loc ? right++ : wrong++);
  mod.contact += right * D.right.contact + wrong * D.wrong.contact;
  mod.power += right * D.right.power + wrong * D.wrong.power;
  if (plan.loc === "in") { mod.hrMul *= D.inside.hrMul; mod.kMul *= D.inside.kMul; }
  if (plan.approach === "careful") { mod.bbMul *= D.careful.bbMul; mod.hitMul *= D.careful.hitMul; mod.hrMul *= D.careful.hrMul; }
  ctx.pitch = pitch;
  return { right, wrong, guess, pitch };
}

/** 「もう1イニング」が通る確率 */
export function stayChance(p, cfg = CONFIG) {
  const S = DI(cfg).stay;
  return clamp(S.base + (p.life ? p.life.trust : 50) * S.perTrust, 0, S.max);
}

/** ピンチか（得点圏に走者） */
export const isPinch = (bases) => !!(bases[1] || bases[2]);

// ---------------------------------------------------------------- ピンチの1球ごと

/** 投げられる球：ストレートと変化球（変化量つき） */
export function pitchMenu(p) {
  return [{ id: "fast", name: "ストレート", kind: "fast", lv: 0 }, ...sortedPitches(p).map((x) => ({ id: x.name, name: x.name, kind: "break", lv: x.lv }))];
}

/** 1打席の1球ごとの状態 */
export function newCount() {
  return { balls: 0, strikes: 0, log: [], done: null, inplay: null };
}

/** 打者の1球ごとの狙い（カウントで変わる） */
function pitchGuess(rng, bt, p, st, cfg) {
  const l = batterLean(bt, p, cfg);
  let fast = l.fast + (st.balls > st.strikes ? 0.1 : 0) - (st.strikes === 2 ? 0.05 : 0);
  const Z = PN(cfg).lean;
  const kind = batterKind(bt, cfg);
  const w = { in: Z.in + (kind === "power" ? 0.1 : 0), out: Z.out + (kind === "contact" ? 0.1 : 0), high: Z.high, low: Z.low };
  const keys = Object.keys(w);
  return { kind: rng.chance(clamp(fast, 0.15, 0.9)) ? "fast" : "break", zone: keys[rng.weighted(keys.map((k) => w[k]))] };
}

const COUNT_WORD = (st) => `${st.balls}ボール${st.strikes}ストライク`;

/**
 * 1球投げる
 * @param st newCount() の状態（書きかわる）
 * @param choice { pitch: "fast" か変化球の名前, zone: "in"|"out"|"high"|"low"|"ball" }
 * @param ctx 打席の前の ctx（batter, pitcher）
 * @returns st（st.done が "BB"|"K"|"INPLAY" なら打席の終わり。st.inplay に打球の補正）
 */
export function throwPitch(st, choice, ctx, rng, cfg = CONFIG) {
  if (st.done) return st;
  const C = PN(cfg);
  const p = ctx.pitcher, bt = ctx.batter;
  const menu = pitchMenu(p);
  const pc = menu.find((x) => x.id === choice.pitch) || menu[0];
  let zone = choice.zone in ZONE_NAME ? choice.zone : "out";
  const q = pitchingRating(p) + (ctx.mod ? ctx.mod.pitcher : 0);
  const con = bt.ab.contact;
  const n = st.log.length + 1;
  let text = `${n}球目、${ZONE_NAME[zone]}へ${pc.name}`;
  // 狙いがずれる
  if (zone !== "ball") {
    const M = C.miss;
    if (rng.chance(clamp(M.base - (p.ab.control - 50) * M.perControl, M.min, M.max))) {
      zone = rng.chance(M.ball) ? "ball" : "middle";
      text += zone === "ball" ? "…わずかに外れた" : "…甘く入った！";
    }
  }
  const guess = pitchGuess(rng, bt, p, st, cfg);
  let result;
  if (zone === "ball") {
    const H = C.chase;
    const pChase = clamp(H.base + (st.strikes === 2 ? H.twoStrikes : 0) + (q - con) * H.perDiff + (pc.kind === "break" ? pc.lv * H.perLv : 0), H.min, H.max);
    if (rng.chance(pChase)) {
      const u = rng.next();
      result = u < C.chaseResult.whiff ? "whiff" : u < C.chaseResult.whiff + C.chaseResult.foul ? "foul" : "weak";
    } else result = "ball";
  } else {
    const S = C.swing;
    const middle = zone === "middle";
    const pSwing = clamp(S.base + (st.strikes === 2 ? S.twoStrikes : 0) + (st.balls === 3 ? S.threeBalls : 0) + (middle ? S.middle : 0), 0.05, S.max);
    if (!rng.chance(pSwing)) result = !middle && rng.chance(clamp(S.edgeBall - (p.ab.control - 50) * S.edgePerControl, 0.1, 0.7)) ? "ball" : "called";
    else {
      const read = (guess.kind === pc.kind ? 1 : 0) + (guess.zone === zone ? 1 : 0);
      const W = C.whiff;
      const stuff = pc.kind === "break" ? pc.lv * W.perLv : (p.ab.velocity - 50) * W.perVelocity;
      const pWhiff = clamp(W.base + (q - con) * W.perDiff + stuff - read * W.perRead - (middle ? W.perRead : 0), W.min, W.max);
      if (rng.chance(pWhiff)) result = "whiff";
      else if (rng.chance(C.foul)) result = "foul";
      else {
        const K = C.contact;
        const m = read === 2 ? K.both : read === 1 ? K.one : K.none;
        result = "inplay";
        st.inplay = { contact: m.contact + (middle ? K.middle.contact : 0), power: m.power + (middle ? K.middle.power : 0) };
      }
      st.lastRead = { guess, read };
    }
  }
  if (result === "weak") { result = "inplay"; st.inplay = { ...C.contact.weak }; }
  // カウントを進める
  if (result === "ball") { st.balls++; text += st.balls >= 4 ? "。フォアボール" : "。ボール"; }
  else if (result === "called") { st.strikes++; text += st.strikes >= 3 ? "。見逃し三振！" : "。見逃してストライク"; }
  else if (result === "whiff") { st.strikes++; text += st.strikes >= 3 ? "。空振り三振！" : "。空振り"; }
  else if (result === "foul") { if (st.strikes < 2) st.strikes++; text += "。ファウル"; }
  else text += "。打った──";
  if (st.balls >= 4) st.done = "BB";
  else if (st.strikes >= 3) st.done = "K";
  else if (result === "inplay") st.done = "INPLAY";
  const readText = result === "inplay" || result === "whiff" ? `（打者の狙い：${guess.kind === "fast" ? "直球" : "変化球"}・${ZONE_NAME[guess.zone]}）` : "";
  st.log.push({ text: text + (st.done ? "" : `（${COUNT_WORD(st)}）`) + readText, result, zone, pitch: pc.name });
  return st;
}

/** 1球ごとに決めた打席を、試合の計算に渡す入力にする */
export function pinchInput(st) {
  return { pinch: { force: st.done, contact: st.inplay ? st.inplay.contact : 0, power: st.inplay ? st.inplay.power : 0, log: st.log.map((x) => x.text) } };
}

/** 自動で1球（試験・シミュレーション用）：球種とコースをでたらめに */
export function randomChoice(rng, p) {
  const menu = pitchMenu(p);
  return { pitch: rng.pick(menu).id, zone: rng.pick(["in", "out", "high", "low", "low", "ball"]) };
}
