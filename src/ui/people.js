// 登場人物（監督・コーチ・記者・交際相手・家族・スタッフ・社長・不動産屋・医師）の顔アイコン（SVG ジェネレーター経由）
import { CONFIG } from "../core/config.js";
import { generatePersonFromSeed } from "../core/look.js";
import { renderMangaMark } from "./avatar.js";
import { personSvg as apiPersonSvg } from "./svg/index.js";
import { teamArt, toStaffVariant, toPartnerVariant, toSvgLook, finalizeFaceSvg } from "./svgBridge.js";

export { generatePersonFromSeed };

/** 交際相手・配偶者のシードから顔アイコンと全身ポーズで共通の SVG 用 look を組み立てる */
export function partnerSvgLook(opts = {}) {
  const kind = opts.kind === "spouse" ? "spouse" : "partner";
  const seed = opts.seed ?? "partner-0";
  const variant = opts.variant || opts.meetKind;
  const generated = generatePersonFromSeed(kind, {
    seed,
    variant,
    teamId: opts.teamId,
    skinTone: opts.skinTone,
    hairColor: opts.hairColor,
  });
  const base = toSvgLook(generated);
  const extras = {
    ...base.look.extras,
    earrings: Boolean(generated.extras?.earrings),
    hairRibbon: Boolean(generated.extras?.hairRibbon),
    necklace: Boolean(generated.extras?.necklace),
  };
  return {
    gender: base.gender,
    skinTone: base.skinTone,
    hairColor: base.hairColor,
    look: {
      ...base.look,
      gender: base.gender,
      skinTone: base.skinTone,
      hairColor: base.hairColor,
      extras,
    },
    generated,
  };
}

const KIND_LABELS = {
  manager: "監督",
  coach: "コーチ",
  reporter: "スポーツ紙の記者",
  tabloid: "週刊誌の記者",
  president: "球団社長",
  realtor: "不動産屋",
  doctor: "医師",
  oldMaster: "謎の元名選手",
  staff: "専属スタッフ",
  partner: "交際相手",
  spouse: "配偶者",
  child: "子ども",
};

const CHILD_STAGE_AGE = {
  baby: 1,
  toddler: 4,
  elementary: 9,
  teen: 15,
};

/**
 * 登場人物の顔 SVG 文字列（viewBox 0 0 200 200）を返す。DOM を使わないので Node でもテストできる
 * @param {string} kind manager|coach|reporter|tabloid|president|realtor|doctor|staff|partner|spouse|child
 * @param {object} opts { seed, expression, size, teamId, variant, meetKind, age, stage, gender, skinTone, hairColor, bg, mark, blink, label }
 */
export function personSvg(kind, opts = {}) {
  const L = CONFIG.look;
  const P = L.people;
  const resolvedKind = P.kinds.includes(kind) ? kind : "reporter";
  const apiKind = resolvedKind === "spouse" ? "partner" : resolvedKind;

  const isTeamRole = resolvedKind === "manager" || resolvedKind === "coach" || resolvedKind === "president";
  const seed = opts.seed ?? (
    isTeamRole
      ? `${resolvedKind}-${opts.teamId ?? 0}`
      : (resolvedKind === "partner" || resolvedKind === "spouse")
        ? "partner-0"
        : resolvedKind === "staff"
          ? `staff-${opts.variant || 0}`
          : `${resolvedKind}-0`
  );

  const expression = P.expressions.includes(opts.expression) ? opts.expression : "normal";

  let variant;
  if (resolvedKind === "staff") variant = toStaffVariant(opts.variant);
  else if (resolvedKind === "partner" || resolvedKind === "spouse") variant = toPartnerVariant(opts.variant || opts.meetKind);
  else if (resolvedKind === "oldMaster") variant = opts.variant === "jersey" ? "jersey" : "hanten";

  const gender = (resolvedKind === "partner" || resolvedKind === "spouse")
    ? "female"
    : resolvedKind === "oldMaster"
      ? "male"
      : (opts.gender === "female" || opts.gender === "male" ? opts.gender : undefined);

  let age;
  if (Number.isFinite(opts.age)) age = opts.age;
  else if (resolvedKind === "child") age = CHILD_STAGE_AGE[opts.stage] ?? 4;
  else if (resolvedKind === "spouse") age = 30;

  const apiOpts = {
    seed,
    expression,
    bg: opts.bg ?? true,
  };

  if (isTeamRole || resolvedKind === "partner" || resolvedKind === "spouse") {
    const { color, ink, letter } = teamArt(opts.teamId);
    apiOpts.color = color;
    apiOpts.ink = ink;
    apiOpts.letter = letter;
  }
  if (resolvedKind === "partner" || resolvedKind === "spouse") {
    const pl = partnerSvgLook({
      kind: resolvedKind,
      seed,
      variant: opts.variant || opts.meetKind,
      teamId: opts.teamId,
      skinTone: opts.skinTone,
      hairColor: opts.hairColor,
    });
    apiOpts.gender = pl.gender;
    apiOpts.skinTone = pl.skinTone;
    apiOpts.hairColor = pl.hairColor;
    apiOpts.look = pl.look;
  }
  if (variant) apiOpts.variant = variant;
  if (gender) apiOpts.gender = gender;
  if (age !== undefined) apiOpts.age = age;
  if (opts.skinTone) apiOpts.skinTone = opts.skinTone;
  if (opts.hairColor) apiOpts.hairColor = opts.hairColor;

  const rawSvg = apiPersonSvg(apiKind, apiOpts);
  const size = Number.isFinite(opts.size) && opts.size > 0 ? opts.size : 64;
  const blink = opts.blink ?? (size >= L.blinkMinSize);
  const markSvg = renderMangaMark(opts.mark, L.outline);
  const label = opts.label || KIND_LABELS[resolvedKind] || "人物";

  return finalizeFaceSvg(rawSvg, {
    size,
    ariaLabel: `${label}の顔`,
    blink,
    markSvg,
  });
}

/**
 * 登場人物の顔アイコン要素（<span class="avatar person-avatar">）を返す
 * @param {string} kind
 * @param {object} opts { seed, expression, size, teamId, variant, age, stage, gender, skinTone, hairColor, mark, blink }
 */
export function personFace(kind, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "avatar person-avatar";
  wrap.innerHTML = personSvg(kind, opts).trim();
  return wrap;
}
