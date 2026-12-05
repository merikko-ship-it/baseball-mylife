// 選手の外見をシードから計算・正規化する。DOM は使わない
import { CONFIG } from "./config.js";
import { Rng } from "./rng.js";

function pickByWeight(rng, items, weightFn = (x) => x.weight) {
  return items[rng.weighted(items.map(weightFn))].id;
}

function validId(items, value, fallback) {
  return items.some((x) => x.id === value) ? value : fallback;
}

/** 年齢から世代区分（rookie / prime / veteran）を返す */
export function ageStageOf(age, cfg = CONFIG) {
  const L = cfg.look;
  if (typeof age !== "number" || !Number.isFinite(age)) return "prime";
  if (age >= L.veteranAge) return "veteran";
  if (age <= L.rookieAge) return "rookie";
  return "prime";
}

/**
 * シードと属性から決定論的に外見を生成する
 * @param {string|number} seed 選手 id など
 * @param {object} opts { gender, age, role }
 */
export function lookFromSeed(seed, opts = {}, cfg = CONFIG) {
  const L = cfg.look;
  const rng = Rng.fromSeed(`look:${seed ?? 0}`);
  const gender = opts.gender === "female" ? "female" : "male";
  const stage = ageStageOf(opts.age, cfg);

  const bodyType = pickByWeight(rng, L.bodyTypes, (x) => (gender === "female" ? (x.weightF ?? x.weight) : x.weight));
  const skinTone = pickByWeight(rng, L.skinTones);
  const darkSkin = skinTone === "brown" || skinTone === "deep";
  const hairColor = pickByWeight(rng, L.hairColors, (x) => (darkSkin ? (x.weightDark ?? x.weight) : x.weight));
  const hairStyle = pickByWeight(rng, L.hairStyles[gender]);
  const eyes = pickByWeight(rng, L.eyes);
  const brows = pickByWeight(rng, L.brows);

  const beardMul = stage === "rookie" ? L.beardRookieRate : stage === "veteran" ? L.beardVeteranMul : 1;
  const beardPicked = pickByWeight(rng, L.beards, (x) => (x.id === "none" ? x.weight : x.weight * beardMul));
  const beard = gender === "female" ? "none" : beardPicked;

  const eyewear = pickByWeight(rng, L.eyewears);
  const gear = {};
  for (const g of L.gears) {
    const rate = g.id === "eyeblack" && opts.role === "p" ? g.rate * L.pitcherEyeblackMul : g.rate;
    gear[g.id] = rng.chance(rate);
  }

  return { gender, bodyType, skinTone, hairColor, hairStyle, eyes, brows, beard, eyewear, gear };
}

/**
 * 任意の外見オブジェクトを CONFIG.look の範囲で正規化する（欠損・不正値は fallback で補う）
 */
export function normalizeLook(raw, fallback, cfg = CONFIG) {
  const L = cfg.look;
  const base = fallback || lookFromSeed(0, {}, cfg);
  const src = raw && typeof raw === "object" ? raw : {};
  const gender = src.gender === "female" ? "female" : src.gender === "male" ? "male" : base.gender;

  const styleList = L.hairStyles[gender];
  const styleFallback = styleList.some((x) => x.id === base.hairStyle) ? base.hairStyle : styleList[0].id;

  const gearSrc = src.gear && typeof src.gear === "object" ? src.gear : {};
  const gearBase = base.gear || {};
  const gear = {};
  for (const g of L.gears) {
    gear[g.id] = typeof gearSrc[g.id] === "boolean" ? gearSrc[g.id] : Boolean(gearBase[g.id]);
  }

  return {
    gender,
    bodyType: validId(L.bodyTypes, src.bodyType, base.bodyType),
    skinTone: validId(L.skinTones, src.skinTone, base.skinTone),
    hairColor: validId(L.hairColors, src.hairColor, base.hairColor),
    hairStyle: validId(styleList, src.hairStyle, styleFallback),
    eyes: validId(L.eyes, src.eyes, base.eyes),
    brows: validId(L.brows, src.brows, base.brows),
    beard: gender === "female" ? "none" : validId(L.beards, src.beard, base.beard),
    eyewear: validId(L.eyewears, src.eyewear, base.eyewear),
    gear,
  };
}

/**
 * 選手オブジェクトから外見を返す（p.look があれば優先して正規化、なければ選手 id から決める）
 */
export function lookOf(p, cfg = CONFIG) {
  const seed = p?.id ?? p?.name ?? 0;
  const gender = p?.look?.gender || p?.gender || "male";
  const base = lookFromSeed(seed, { gender, age: p?.age, role: p?.role }, cfg);
  return p?.look ? normalizeLook(p.look, base, cfg) : base;
}
