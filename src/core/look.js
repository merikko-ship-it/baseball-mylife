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
    brows: validId(L.brows, src.brows, "normal"), // 眉は 2026-12-05 にジェネレーターが対応。保存された外見に眉がなければ標準に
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

/** 年齢から子どもの成長段階（baby / toddler / elementary / teen）を返す */
export function childStageOf(age, cfg = CONFIG) {
  const stages = cfg.look.people?.childStages || [
    { id: "baby", maxAge: 2 },
    { id: "toddler", maxAge: 6 },
    { id: "elementary", maxAge: 12 },
    { id: "teen", maxAge: 99 },
  ];
  if (typeof age !== "number" || !Number.isFinite(age)) return "toddler";
  for (const s of stages) {
    if (age <= s.maxAge) return s.id;
  }
  return "teen";
}

function pickFromIds(rng, items, ids) {
  const list = items.filter((x) => ids.includes(x.id));
  return list.length ? rng.pick(list).id : items[0].id;
}

/**
 * 登場人物（監督・コーチ・記者・社長・不動産屋・医師・スタッフ・交際相手・配偶者・子ども）の外見をシードから決定する
 * @param {string} kind
 * @param {object} opts { seed, teamId, variant, meetKind, age, stage, gender, skinTone, hairColor }
 */
export function generatePersonFromSeed(kind, opts = {}, cfg = CONFIG) {
  const L = cfg.look;
  const P = L.people;
  const resolvedKind = P.kinds.includes(kind) ? kind : "reporter";

  // 監督・社長・コーチは球団 id で球団ごとに別人、配偶者は交際相手と同じシードを引き継ぐ
  const useTeamSeed = resolvedKind === "manager" || resolvedKind === "president" || resolvedKind === "coach";
  const seedKey = useTeamSeed ? (opts.seed ?? opts.teamId ?? 0) : (opts.seed ?? 0);
  const rngKind = resolvedKind === "spouse" ? "partner" : resolvedKind;
  const rng = Rng.fromSeed(`person:${rngKind}:${seedKey}`);

  let gender = opts.gender === "female" || opts.gender === "male" ? opts.gender : "male";
  if (resolvedKind === "partner" || resolvedKind === "spouse") gender = "female";
  else if (resolvedKind === "oldMaster") gender = "male";
  else if (resolvedKind === "reporter") gender = opts.gender || (rng.chance(0.55) ? "female" : "male");
  else if (resolvedKind === "staff") gender = opts.gender || (rng.chance(0.45) ? "female" : "male");
  else if (resolvedKind === "realtor" || resolvedKind === "doctor") gender = opts.gender || (rng.chance(0.3) ? "female" : "male");
  else if (resolvedKind === "tabloid") gender = opts.gender || (rng.chance(0.2) ? "female" : "male");
  else if (resolvedKind === "president") gender = opts.gender || (rng.chance(0.15) ? "female" : "male");
  else if (resolvedKind === "child") gender = opts.gender || (rng.chance(0.5) ? "female" : "male");

  let ageStage = "prime";
  if (resolvedKind === "manager" || resolvedKind === "president" || resolvedKind === "oldMaster") ageStage = "veteran";
  else if (resolvedKind === "coach") ageStage = rng.chance(0.65) ? "veteran" : "prime";
  else if (resolvedKind === "partner" || resolvedKind === "spouse" || resolvedKind === "child") ageStage = "rookie";

  const childStage = resolvedKind === "child" ? (opts.stage || childStageOf(opts.age, cfg)) : null;

  let bodyType = pickByWeight(rng, L.bodyTypes, (x) => (gender === "female" ? (x.weightF ?? x.weight) : x.weight));
  if (resolvedKind === "partner" || resolvedKind === "spouse") {
    bodyType = pickFromIds(rng, L.bodyTypes, ["slim", "normal", "normal"]);
  } else if (resolvedKind === "child") {
    bodyType = childStage === "baby" || childStage === "toddler" ? "normal" : pickFromIds(rng, L.bodyTypes, ["slim", "normal"]);
  }

  let skinTone = pickByWeight(rng, L.skinTones);
  if (resolvedKind === "coach" && rng.chance(0.55)) {
    skinTone = pickFromIds(rng, L.skinTones, ["warm", "tanned"]);
  }
  if (opts.skinTone && L.skinTones.some((x) => x.id === opts.skinTone)) {
    skinTone = opts.skinTone;
  }

  const darkSkin = skinTone === "brown" || skinTone === "deep";
  let hairColor = pickByWeight(rng, L.hairColors, (x) => (darkSkin ? (x.weightDark ?? x.weight) : x.weight));
  if (resolvedKind === "manager" || resolvedKind === "president") {
    hairColor = pickFromIds(rng, L.hairColors, ["black", "darkBrown", "ashGray", "silver"]);
  } else if (resolvedKind === "oldMaster") {
    hairColor = pickFromIds(rng, L.hairColors, ["silver", "ashGray"]);
  } else if (resolvedKind === "doctor" || resolvedKind === "realtor" || resolvedKind === "reporter" || resolvedKind === "staff") {
    hairColor = pickFromIds(rng, L.hairColors, ["black", "darkBrown", "brown", "ashGray"]);
  } else if (resolvedKind === "child") {
    hairColor = pickFromIds(rng, L.hairColors, ["black", "darkBrown", "brown", "lightBrown"]);
  }
  if (opts.hairColor && L.hairColors.some((x) => x.id === opts.hairColor)) {
    hairColor = opts.hairColor;
  }

  let hairStyle = pickByWeight(rng, L.hairStyles[gender]);
  if (resolvedKind === "manager" || resolvedKind === "president") {
    hairStyle = gender === "female"
      ? pickFromIds(rng, L.hairStyles.female, ["bob", "short-bob", "bun"])
      : pickFromIds(rng, L.hairStyles.male, ["short", "slick-back", "center-part"]);
  } else if (resolvedKind === "oldMaster") {
    hairStyle = pickFromIds(rng, L.hairStyles.male, ["slick-back", "long-hair", "short"]);
  } else if (resolvedKind === "doctor") {
    hairStyle = gender === "female"
      ? pickFromIds(rng, L.hairStyles.female, ["bob", "short-bob", "ponytail", "bun"])
      : pickFromIds(rng, L.hairStyles.male, ["short", "center-part", "slick-back"]);
  } else if (resolvedKind === "realtor" || resolvedKind === "reporter") {
    hairStyle = gender === "female"
      ? pickFromIds(rng, L.hairStyles.female, ["bob", "short-bob", "ponytail", "long-straight"])
      : pickFromIds(rng, L.hairStyles.male, ["short", "center-part", "mash"]);
  } else if (resolvedKind === "child") {
    hairStyle = gender === "female"
      ? pickFromIds(rng, L.hairStyles.female, ["short-bob", "bob", "twintails", "ponytail"])
      : pickFromIds(rng, L.hairStyles.male, ["short", "mash", "spiky"]);
  }

  let eyes = pickByWeight(rng, L.eyes);
  if (resolvedKind === "tabloid") eyes = pickFromIds(rng, L.eyes, ["cool", "narrow", "determined"]);
  else if (resolvedKind === "realtor") eyes = pickFromIds(rng, L.eyes, ["normal", "gentle", "bright"]);
  else if (resolvedKind === "child") eyes = pickFromIds(rng, L.eyes, ["bright", "normal", "gentle"]);

  let brows = pickByWeight(rng, L.brows);
  if (resolvedKind === "manager") brows = pickFromIds(rng, L.brows, ["thick", "fierce", "normal"]);
  else if (resolvedKind === "realtor") brows = pickFromIds(rng, L.brows, ["soft", "normal"]);

  let beard = "none";
  if (gender === "male") {
    if (resolvedKind === "manager") beard = rng.chance(0.55) ? pickFromIds(rng, L.beards, ["mustache", "goatee", "mustache-goatee", "stubble"]) : "none";
    else if (resolvedKind === "oldMaster") beard = pickFromIds(rng, L.beards, ["full-beard", "mustache-goatee", "goatee"]);
    else if (resolvedKind === "tabloid") beard = rng.chance(0.5) ? pickFromIds(rng, L.beards, ["stubble", "goatee"]) : "none";
    else if (resolvedKind === "president" || resolvedKind === "coach") beard = rng.chance(0.25) ? pickFromIds(rng, L.beards, ["mustache", "stubble"]) : "none";
    else if (resolvedKind === "child") beard = "none";
    else beard = rng.chance(0.15) ? "stubble" : "none";
  }

  let eyewear = "none";
  if (resolvedKind === "president") eyewear = rng.chance(0.7) ? pickFromIds(rng, L.eyewears, ["square-glasses", "round-glasses"]) : "none";
  else if (resolvedKind === "doctor") eyewear = rng.chance(0.45) ? pickFromIds(rng, L.eyewears, ["square-glasses", "round-glasses"]) : "none";
  else if (resolvedKind === "tabloid") eyewear = rng.chance(0.45) ? pickFromIds(rng, L.eyewears, ["sunglasses", "square-glasses"]) : "none";
  else if (resolvedKind === "child") eyewear = childStage === "baby" || childStage === "toddler" ? "none" : (rng.chance(0.12) ? "round-glasses" : "none");
  else if (resolvedKind === "manager" || resolvedKind === "coach") eyewear = rng.chance(0.2) ? "square-glasses" : "none";
  else eyewear = rng.chance(0.22) ? pickFromIds(rng, L.eyewears, ["square-glasses", "round-glasses"]) : "none";

  let variant = opts.variant || opts.meetKind || null;
  let outfitCategory = "casual";
  let outfitStyle = "hoodie";
  let outfitColor = rng.pick(P.outfitColors);
  let wearCap = false;
  let bgColor = P.bgByKind[resolvedKind] || "#e2e8f0";
  const extras = {
    earrings: gender === "female" && resolvedKind !== "child" && rng.chance(0.35),
    hairRibbon: false,
    necklace: false,
    headband: false,
    clipboard: false,
    whistle: false,
    stethoscope: false,
    notepad: false,
  };

  if (resolvedKind === "manager") {
    outfitCategory = "uniform";
    outfitStyle = "manager-jacket";
    wearCap = true;
  } else if (resolvedKind === "coach") {
    outfitCategory = "uniform";
    outfitStyle = "coach-jacket";
    wearCap = true;
    extras.whistle = true;
  } else if (resolvedKind === "reporter") {
    outfitCategory = "work";
    outfitStyle = "press";
    outfitColor = rng.pick(["#38bdf8", "#2563eb", "#0ea5e9", "#64748b"]);
  } else if (resolvedKind === "tabloid") {
    outfitCategory = "work";
    outfitStyle = "tabloid-jacket";
    outfitColor = rng.pick(["#64748b", "#57534e", "#475569", "#78716c"]);
    extras.notepad = true;
  } else if (resolvedKind === "president") {
    outfitCategory = "formal";
    outfitStyle = "president-suit";
    outfitColor = "#334155";
  } else if (resolvedKind === "realtor") {
    outfitCategory = "formal";
    outfitStyle = "realtor-suit";
    outfitColor = "#1e3a5f";
    extras.clipboard = true;
  } else if (resolvedKind === "oldMaster") {
    variant = variant === "jersey" ? "jersey" : "hanten";
    outfitCategory = "casual";
    outfitStyle = variant;
    outfitColor = variant === "jersey" ? "#475569" : "#92400e";
    bgColor = P.bgByKind.oldMaster || "#fef3c7";
  } else if (resolvedKind === "doctor") {
    outfitCategory = "work";
    outfitStyle = "doctor-coat";
    outfitColor = "#f8fafc";
    extras.stethoscope = true;
  } else if (resolvedKind === "staff") {
    const pickedStaff = P.staffKinds.find((x) => x.id === variant) || rng.pick(P.staffKinds);
    variant = pickedStaff.id;
    outfitCategory = pickedStaff.outfitCategory;
    outfitStyle = pickedStaff.outfitStyle;
    outfitColor = pickedStaff.outfitColor;
    Object.assign(extras, pickedStaff.extras);
  } else if (resolvedKind === "partner" || resolvedKind === "spouse") {
    const meetKeys = Object.keys(P.partnerOutfits);
    variant = variant && P.partnerOutfits[variant] ? variant : rng.pick(meetKeys);
    const po = P.partnerOutfits[variant];
    outfitCategory = po.outfitCategory;
    outfitStyle = po.outfitStyle;
    outfitColor = po.outfitColor || outfitColor;
    wearCap = !!po.wearCap;
    bgColor = resolvedKind === "spouse" ? P.bgByKind.spouse : po.bgColor;
    Object.assign(extras, po.extras);
    if (resolvedKind === "spouse") extras.necklace = true;
  } else if (resolvedKind === "child") {
    variant = childStage;
    if (childStage === "baby") {
      outfitCategory = "child";
      outfitStyle = "baby-bib";
      outfitColor = gender === "female" ? "#f9a8d4" : "#93c5fd";
    } else if (childStage === "toddler") {
      outfitCategory = "casual";
      outfitStyle = "tshirt";
      outfitColor = rng.pick(["#f59e0b", "#38bdf8", "#ec4899", "#22c55e"]);
    } else if (childStage === "elementary") {
      outfitCategory = "casual";
      outfitStyle = gender === "female" ? "onepiece" : "polo";
      outfitColor = rng.pick(["#2563eb", "#e11d48", "#16a34a", "#f59e0b"]);
    } else {
      outfitCategory = "formal";
      outfitStyle = "office-blazer";
      outfitColor = "#1e3a5f";
    }
  }

  return {
    kind: resolvedKind,
    gender,
    ageStage,
    childStage,
    variant,
    bodyType,
    skinTone,
    hairColor,
    hairStyle,
    eyes,
    brows,
    beard,
    eyewear,
    outfitCategory,
    outfitStyle,
    outfitColor,
    wearCap,
    bgColor,
    extras,
  };
}
