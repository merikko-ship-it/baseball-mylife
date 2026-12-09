// 海外の最先端クリニックの医師（T-028）：大きなケガをしたときに確率で新しい治療を勧める
// 計算のみ（DOM 不使用）。数値は CONFIG.doctor、乱数は Rng
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";

/** 新しい治療の費用（年俸の一定割合、最低保証あり） */
export function doctorCost(p, cfg = CONFIG) {
  const D = cfg.doctor;
  const unit = D.costUnit || 10;
  const salary = p?.life?.salary || 0;
  const raw = Math.round((salary * D.costRate) / unit) * unit;
  return Math.max(D.minCost, raw);
}

/** 治療成功後の残り週数（半分・切り上げ、最低1週） */
export function healedWeeksAfterDoctor(weeksLeft) {
  return Math.max(1, Math.ceil(weeksLeft / 2));
}

/** 返答待ちの案内（ケガが続いていれば返す。なければ null） */
export function pendingDoctor(p) {
  const offer = p?.life?.doctorOffer;
  const inj = p?.life?.injury;
  if (!offer || !offer.pending || !inj || !(inj.weeksLeft > 0) || inj.plan === "surgery") return null;
  return offer;
}

/** 治療を受けられるか { ok, reason, cost } */
export function canAcceptDoctor(p, cfg = CONFIG) {
  const offer = pendingDoctor(p);
  if (!offer) return { ok: false, reason: "案内が届いていない", cost: 0 };
  const cost = offer.cost ?? doctorCost(p, cfg);
  if ((p.life.money || 0) < cost) return { ok: false, reason: "お金が足りない", cost };
  return { ok: true, reason: null, cost };
}

/**
 * 大きなケガをしたときに、最先端クリニックの医師から案内を出すか判定する。
 * 1回のケガにつき1回まで（当たっても外れてもフラグを立てる）。
 */
export function maybeOfferDoctor(p, rng, cfg = CONFIG, meta = {}) {
  const inj = p?.life?.injury;
  if (!inj || inj.doctorChecked || inj.doctorDone || pendingDoctor(p)) return null;
  if (inj.plan === "surgery") {
    inj.doctorChecked = true;
    return null;
  }
  const D = cfg.doctor;
  const weeks = inj.weeksLeft ?? inj.weeks ?? 0;
  inj.doctorChecked = true;
  if (weeks < D.minWeeks) return null;
  if (!rng.chance(D.offerChance)) return null;

  const cost = doctorCost(p, cfg);
  const offer = {
    pending: true,
    cost,
    injuryName: inj.name,
    weeksBefore: inj.weeksLeft,
    year: meta.year ?? null,
    week: meta.week ?? null,
  };
  p.life.doctorOffer = offer;
  return offer;
}

/**
 * 医師の案内に答える（"accept" | "decline"）
 * @returns {{ choice: string, accepted: boolean, success: boolean, cost: number, weeksBefore: number, weeksAfter: number, news: Array }}
 */
export function answerDoctor(GOrP, choice, rng = null, cfg = CONFIG) {
  const G = GOrP && GOrP.L && GOrP.L.players ? GOrP : null;
  const p = G ? G.L.players[G.heroId] : GOrP;
  const offer = pendingDoctor(p);
  if (!offer) throw new Error("医師の案内が届いていない");

  const inj = p.life.injury;
  const before = inj.weeksLeft;

  if (choice === "decline") {
    p.life.doctorOffer = null;
    inj.doctorDone = true;
    inj.doctorChecked = true;
    return {
      choice: "decline",
      accepted: false,
      success: false,
      cost: 0,
      weeksBefore: before,
      weeksAfter: before,
      news: [{ type: "doctor", text: "海外の最先端クリニックの治療は見送り、ふつうに治すことにした" }],
    };
  }

  if (choice !== "accept") throw new Error(`選べない：${choice}`);

  const check = canAcceptDoctor(p, cfg);
  if (!check.ok) throw new Error(check.reason);

  const cost = check.cost;
  p.life.money -= cost;
  p.life.doctorOffer = null;
  inj.doctorDone = true;
  inj.doctorChecked = true;

  const useRng = rng || Rng.fromSeed(`${G?.seed || "doc"}-doc-ans-${offer.year ?? 0}-${offer.week ?? 0}-${p.life.injuries || 0}`);
  const success = useRng.chance(cfg.doctor.successChance);

  if (success) {
    const after = healedWeeksAfterDoctor(before);
    inj.weeksLeft = after;
    return {
      choice: "accept",
      accepted: true,
      success: true,
      cost,
      weeksBefore: before,
      weeksAfter: after,
      news: [{ type: "doctor", text: `最先端クリニックの新しい治療が奏功！（${cost.toLocaleString("ja-JP")}万円・残り${before}週 → ${after}週）` }],
    };
  }

  return {
    choice: "accept",
    accepted: true,
    success: false,
    cost,
    weeksBefore: before,
    weeksAfter: before,
    news: [{ type: "doctor", text: `最先端クリニックの新しい治療を受けたが、回復の早まりは見られなかった（${cost.toLocaleString("ja-JP")}万円・残り${before}週のまま）` }],
  };
}

/** 週を越したときに、未回答の案内を期限切れにする */
export function expireDoctorOffer(p) {
  const offer = p?.life?.doctorOffer;
  if (!offer) return [];
  const wasPending = !!offer.pending;
  p.life.doctorOffer = null;
  if (wasPending && p.life.injury) {
    p.life.injury.doctorDone = true;
    p.life.injury.doctorChecked = true;
    return [{ type: "doctor", text: "最先端クリニックの治療の案内は期限を過ぎ、見送った" }];
  }
  return [];
}
