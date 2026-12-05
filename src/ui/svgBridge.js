// ゲームのデータ（config / look）と SVG ジェネレーター（src/ui/svg）の橋渡し。DOM 不使用
import { CONFIG } from "../core/config.js";

export const DEFAULT_TEAM_ART = { color: "#1f4a72", ink: "#ffffff", letter: "" };

const EYE_MAP = {
  determined: "bright",
  narrow: "closed",
};

const BEARD_MAP = {
  "mustache-goatee": "goatee",
};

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
  const t = cfg.teams?.[teamId];
  if (!t) return { ...DEFAULT_TEAM_ART };
  return {
    color: t.color || DEFAULT_TEAM_ART.color,
    ink: t.ink || DEFAULT_TEAM_ART.ink,
    letter: typeof t.letter === "string" ? t.letter : "",
  };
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
