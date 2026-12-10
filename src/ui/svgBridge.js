// ゲームのデータ（config / look）と SVG ジェネレーター（src/ui/svg）の橋渡し。DOM 不使用
import { CONFIG } from "../core/config.js";
import { intlTeamById } from "../core/hero/intl.js";
import { itemSvg as apiItemSvg, mascotSvg as apiMascotSvg } from "./svg/index.js";

export const DEFAULT_TEAM_ART = { color: "#1f4a72", ink: "#ffffff", letter: "" };

// ゲームの値 → ジェネレーターの値（2026-12-05 ジェネレーター更新で 熱血の目・眉・口＋あごヒゲ に対応したので、残るずれは糸目だけ）
const EYE_MAP = {
  narrow: "closed",
};

const BEARD_MAP = {};

export const STAFF_VARIANT_MAP = {
  nutrition: "nutritionist",
  nutritionist: "nutritionist",
  trainer: "trainer",
  therapist: "therapist",
};

export const PARTNER_VARIANT_MAP = {
  childhood: "childhood",
  announcer: "announcer",
  shop: "shop",
  fan: "fan",
  friend: "friend",
};

const escAttr = (x) =>
  String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 球団の色と頭文字（日本語の球団名は含めない。実在データで letter がなければ空） */
export function teamArt(teamId, cfg = CONFIG) {
  const t = cfg.teams?.[teamId] || intlTeamById(teamId, cfg);
  if (!t) return { ...DEFAULT_TEAM_ART };
  return {
    color: t.color || DEFAULT_TEAM_ART.color,
    ink: t.ink || DEFAULT_TEAM_ART.ink,
    letter: typeof t.letter === "string" ? t.letter : "",
  };
}

/** 球団のマスコット情報（motif・mascotName）。実在データ等で mascot がなければ null */
export function teamMascot(teamId, cfg = CONFIG) {
  const t = cfg.teams?.[teamId];
  if (!t || typeof t.mascot !== "string") return null;
  const motif = t.mascot.trim();
  if (!motif) return null;
  const name = typeof t.mascotName === "string" ? t.mascotName.trim() : "";
  return { motif, name };
}

/** 球団マスコットの SVG 文字列を返す（mascot がなければ空文字） */
export function renderMascotSvg(teamId, { pose = "normal", size = 48, seed, cfg = CONFIG, ariaLabel = "", decorative = true } = {}) {
  const m = teamMascot(teamId, cfg);
  if (!m) return "";
  const art = teamArt(teamId, cfg);
  const safePose = pose === "cheer" || pose === "wave" ? pose : "normal";
  const raw = apiMascotSvg({
    motif: m.motif,
    color: art.color,
    ink: art.ink,
    letter: art.letter,
    pose: safePose,
    seed: seed ?? `mascot-${teamId}-${m.motif}-${safePose}`,
  });
  return finalizeItemSvg(raw, { size, ariaLabel, decorative });
}

/** ゲームの外見（look.js の形）を SVG API の引数（gender・skinTone・hairColor・look）へ変換する */
export function toSvgLook(rawLook) {
  const src = rawLook && typeof rawLook === "object" ? rawLook : {};
  const gender = src.gender === "female" ? "female" : "male";
  const gear = src.gear && typeof src.gear === "object" ? src.gear : {};
  const rawEyes = src.eyes || "normal";
  const rawBeard = gender === "female" ? "none" : (src.beard || "none");

  return {
    gender,
    skinTone: src.skinTone || "light",
    hairColor: src.hairColor || "black",
    look: {
      bodyType: src.bodyType || "normal",
      hairStyle: src.hairStyle || (gender === "female" ? "ponytail" : "short"),
      eyes: EYE_MAP[rawEyes] || rawEyes,
      brows: src.brows || "normal",
      eyewear: src.eyewear || "none",
      beard: BEARD_MAP[rawBeard] || rawBeard,
      extras: {
        eyeBlack: Boolean(gear.eyeblack),
        necklace: Boolean(gear.necklace),
        bandage: Boolean(gear.bandage),
        headband: Boolean(gear.bandana),
        bubblegum: Boolean(gear.bubblegum),
      },
    },
  };
}

/** 体調・ケガ・明示指定から SVG API 用の expression を返す */
export function expressionOf({ condition, injured, expression } = {}) {
  if (typeof expression === "string" && expression) return expression;
  if (injured) return "injured";
  const cond = Number.isFinite(condition) ? Math.max(0, Math.min(4, Math.round(condition))) : 2;
  if (cond <= 1) return "sad";
  if (cond === 2) return "normal";
  return "smile";
}

/** ゲーム内のスタッフ種別を SVG API の variant へ変換する */
export function toStaffVariant(variant) {
  return STAFF_VARIANT_MAP[variant];
}

/** ゲーム内の交際相手出会い方を SVG API の variant へ変換する */
export function toPartnerVariant(variant) {
  return PARTNER_VARIANT_MAP[variant];
}

/** ジェネレーターが返した SVG 文字列にサイズ・aria-label・まばたき制御・漫符を適用する */
export function finalizeFaceSvg(svg, { size = 64, ariaLabel = "", blink = true, markSvg = "" } = {}) {
  let out = String(svg).trim();

  out = out.replace(/^<svg\b([^>]*)>/, (_, attrs) => {
    const cleaned = attrs
      .replace(/\s+(?:width|height|aria-label)="[^"]*"/g, "")
      .trim();
    const labelAttr = ariaLabel ? ` aria-label="${escAttr(ariaLabel)}"` : "";
    return `<svg${cleaned ? " " + cleaned : ""} width="${size}" height="${size}"${labelAttr}>`;
  });

  if (!blink) {
    out = out.replace(/\s+class="([^"]*)"/g, (full, cls) => {
      const rest = cls
        .split(/\s+/)
        .filter((c) => c && c !== "blink");
      return rest.length ? ` class="${rest.join(" ")}"` : "";
    });
  }

  if (markSvg) {
    out = out.replace(/<\/svg>\s*$/, `${markSvg}\n</svg>`);
  }

  return out;
}

export const ACTION_SVG_MAP = {
  batting: "act-batting",
  slugging: "act-slugging",
  baserunning: "act-baserunning",
  defense: "act-defense",
  weights: "act-weights",
  pitching: "act-pitching",
  longToss: "act-longToss",
  roadwork: "act-roadwork",
  breakingBall: "act-breakingBall",
  newPitch: "act-newPitch",
  pWeights: "act-weights",
  mental: "act-mental",
  special: "act-special",
  rest: "act-rest",
  play: "act-play",
  outing: "act-play",
  mentorMeal: "act-mentorMeal",
  teachDisciple: "act-mentorTraining",
  discipleMeal: "act-mentorMeal",
  trainer: "act-trainer",
  date: "act-date",
  family: "act-family",
  gamble: "act-gamble",
  clinic: "act-clinic",
  care: "act-care",
  mentorTraining: "act-mentorTraining",
  winter: "act-winter",
};

export const ACTION_EMOJI_FALLBACK = {
  normal: "⚾",
  hard: "🔥",
  mates: "🤝",
};

export const TITLE_ITEM_MAP = {
  "首位打者": "title-battingAvg",
  "本塁打王": "title-homeRuns",
  "打点王": "title-rbi",
  "最多安打": "title-hits",
  "盗塁王": "title-steals",
  "最高出塁率": "title-obp",
  "最優秀防御率": "title-era",
  "最多勝": "title-wins",
  "最多奪三振": "title-strikeouts",
  "最多セーブ": "title-saves",
  "最多ホールド": "title-holds",
  "最優秀中継ぎ": "title-holds",
  "最高勝率": "title-wins",
  "MVP": "award-mvp",
  "新人王": "award-rookie",
  "ベストナイン": "award-bestNine",
  "守備の名手賞": "award-goldenGlove",
  "最優秀投手賞": "award-bestPitcher",
  "社会貢献賞": "charityMedal",
};

/** タイトル・表彰名（「ベストナイン（遊）」「首位打者2回」等も含む）から SVG の itemId を引く */
export function titleItemId(name) {
  if (typeof name !== "string") return null;
  let base = name.trim();
  if (!base) return null;
  base = base.replace(/\s*\d+回$/, "").replace(/（[^）]+）$/, "").replace(/\s*\d+回$/, "").trim();
  return TITLE_ITEM_MAP[base] || null;
}

/** 車（オブジェクトまたは id）を SVG の itemId へ変換する */
export function carItemId(car) {
  const id = typeof car === "string" ? car : car?.id;
  const price = typeof car === "object" && car ? Number(car.price) : NaN;
  if (id === "super" || (Number.isFinite(price) && price >= 3000)) return "car-supercar";
  if (id === "sedan" || (Number.isFinite(price) && price >= 1000)) return "car-luxury";
  return "car-domestic";
}

const GEAR_ITEM_MAP = {
  f: { bat: "gear-bat", glove: "gear-glove", spikes: "gear-spikes" },
  p: { glove: "gear-pitcherGlove", spikes: "gear-pitcherSpikes", shirt: "gear-undershirt" },
};

/** 特注の道具（id・役割）を SVG の itemId へ変換する */
export function gearItemId(id, role = "f") {
  const table = role === "p" ? GEAR_ITEM_MAP.p : GEAR_ITEM_MAP.f;
  return table[id] || null;
}

/** 小物・行動アイコンの SVG 文字列にサイズ・アクセシビリティ属性を適用する */
export function finalizeItemSvg(svg, { size = 24, ariaLabel = "", decorative = true } = {}) {
  let out = String(svg).trim();
  out = out.replace(/^<svg\b([^>]*)>/, (_, attrs) => {
    const cleaned = attrs
      .replace(/\s+(?:width|height|role|aria-label|aria-hidden)="[^"]*"/g, "")
      .trim();
    const a11y = ariaLabel
      ? ` role="img" aria-label="${escAttr(ariaLabel)}"`
      : decorative
        ? ` aria-hidden="true"`
        : "";
    return `<svg${cleaned ? " " + cleaned : ""} width="${size}" height="${size}"${a11y}>`;
  });
  return out;
}

/** 小物・盾・行動アイコンの SVG 文字列を返す（teamId があれば球団色を渡す） */
export function renderItemSvg(itemId, { size = 24, teamId, color, ink, variant, number, ariaLabel = "", decorative = true } = {}) {
  const apiOpts = {};
  if (color) {
    apiOpts.color = color;
    if (ink) apiOpts.ink = ink;
  } else if (teamId !== undefined && teamId !== null) {
    const art = teamArt(teamId);
    apiOpts.color = art.color;
    apiOpts.ink = art.ink;
  }
  if (variant) apiOpts.variant = variant;
  if (number !== undefined && number !== null) apiOpts.number = number;
  const raw = apiItemSvg(itemId, apiOpts);
  return finalizeItemSvg(raw, { size, ariaLabel, decorative });
}

export function isActionSvg(id) {
  return Boolean(ACTION_SVG_MAP[id]);
}

/** 行動 ID からアイコン文字列（API にある23種+pWeights は丸角SVG、それ以外は絵文字）を返す */
export function actionIconSvg(id, opts = {}) {
  const itemId = ACTION_SVG_MAP[id];
  if (itemId) {
    return renderItemSvg(itemId, {
      variant: "rounded",
      size: opts.size ?? 24,
      ...opts,
    });
  }
  return ACTION_EMOJI_FALLBACK[id] || "";
}

const BATTER_CAREER_MILESTONES = [
  { key: "h", label: "安打", list: [500, 1000, 1500, 2000, 2500, 3000] },
  { key: "hr", label: "本塁打", list: [100, 200, 300, 400, 500, 600, 700, 800] },
];

const PITCHER_CAREER_MILESTONES = [
  { key: "w", label: "勝", list: [50, 100, 150, 200] },
  { key: "so", label: "奪三振", list: [500, 1000, 1500, 2000, 2500, 3000] },
  { key: "sv", label: "セーブ", list: [100, 200, 250, 300] },
];

/** 通算成績から到達済みの節目（各項目の最大値）を返す */
export function careerMilestones(careerStats, isPitcher = false) {
  if (!careerStats || typeof careerStats !== "object") return [];
  const defs = isPitcher ? PITCHER_CAREER_MILESTONES : BATTER_CAREER_MILESTONES;
  const out = [];
  for (const { key, label, list } of defs) {
    const val = careerStats[key] || 0;
    let reached = 0;
    for (const m of list) {
      if (val >= m) reached = m;
    }
    if (reached > 0) {
      out.push({ key, number: reached, label: `通算${reached}${label}` });
    }
  }
  return out;
}
