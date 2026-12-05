// 選手のアイコン（SVG ジェネレーター経由で描く。外見は look.js、ユニと帽子は teamArt、表情は svgBridge で変換）
import { CONFIG } from "../core/config.js";
import { lookOf, normalizeLook } from "../core/look.js";
import { personSvg as apiPersonSvg } from "./svg/index.js";
import { teamArt, toSvgLook, expressionOf, finalizeFaceSvg } from "./svgBridge.js";

/** 背番号（前の版のセーブで番号がなければ、選手の id から決まった形で出す） */
export function numberOf(p) {
  const id = Number.isFinite(p?.id) ? Math.abs(Math.trunc(p.id)) : 0;
  return p?.number ?? ((id * 7) % 99) + 1;
}

/** 漫符（怒り・汗・ハート・ひらめき・青ざめ・キラキラ）の SVG パーツを返す */
export function renderMangaMark(mark, outline = CONFIG.look.outline) {
  if (!mark || mark === "none") return "";
  switch (mark) {
    case "anger":
      return `<g class="anim-manga-pulse" transform="translate(152, 26)">
        <path d="M2,10 Q10,10 10,2 M18,10 Q10,10 10,18 M2,18 Q10,18 10,26 M18,18 Q10,18 10,10" fill="none" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>
        <path d="M2,10 Q10,10 10,2 M18,10 Q10,10 10,18 M2,18 Q10,18 10,26 M18,18 Q10,18 10,10" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>
      </g>`;
    case "sweat":
      return `<g class="anim-manga-drip" transform="translate(156, 36)">
        <path d="M12,0 C12,0 24,18 12,26 C0,18 12,0 12,0 Z" fill="#38bdf8" stroke="${outline}" stroke-width="2.5"/>
        <ellipse cx="9" cy="15" rx="2" ry="4" fill="#ffffff" opacity="0.8"/>
      </g>`;
    case "heart":
      return `<g class="anim-manga-float" transform="translate(158, 26)">
        <path d="M16,8 C16,2 8,0 6,6 C4,0 -4,2 -4,8 C-4,16 6,23 6,23 C6,23 16,16 16,8 Z" fill="#f43f5e" stroke="${outline}" stroke-width="2.4"/>
      </g>`;
    case "idea":
      return `<g class="anim-manga-pulse" transform="translate(150, 18)">
        <circle cx="14" cy="14" r="11" fill="#fde047" stroke="${outline}" stroke-width="2.4"/>
        <rect x="10" y="24" width="8" height="6" rx="2" fill="#94a3b8" stroke="${outline}" stroke-width="2"/>
        <path d="M14,-4 L14,0 M28,14 L32,14 M0,14 L-4,14 M24,4 L27,1 M4,4 L1,1" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
      </g>`;
    case "gloom":
      return `<g class="anim-manga-tremble" stroke="#2563eb" stroke-width="3.2" stroke-linecap="round" opacity="0.85">
        <line x1="148" y1="22" x2="148" y2="56"/><line x1="158" y1="18" x2="158" y2="62"/>
        <line x1="168" y1="26" x2="168" y2="58"/><line x1="178" y1="22" x2="178" y2="52"/>
      </g>`;
    case "sparkle":
      return `<g class="anim-manga-pulse" fill="#facc15" stroke="${outline}" stroke-width="2" stroke-linejoin="round">
        <path d="M166,24 L170,12 L174,24 L186,28 L174,32 L170,44 L166,32 L154,28 Z"/>
        <path d="M28,40 L30,33 L32,40 L39,42 L32,44 L30,51 L28,44 L21,42 Z"/>
      </g>`;
    default:
      return "";
  }
}

/**
 * 選手アイコンの SVG 文字列（viewBox 0 0 200 200）を返す。DOM を使わないので Node でもテストできる
 * @param {object} p 選手（id・teamId・number・age・look などを使う）
 * @param {object} opts { size, condition（0〜4）, mark, blink, wearCap, injured, ageStage, age, look, expression, mood, bg }
 */
export function avatarSvg(p, opts = {}) {
  const rawLook = opts.look ? normalizeLook(opts.look, lookOf(p)) : lookOf(p);
  const { gender, skinTone, hairColor, look } = toSvgLook(rawLook);
  const { color, ink, letter } = teamArt(p?.teamId);
  const size = Number.isFinite(opts.size) && opts.size > 0 ? opts.size : 64;
  const injured = Boolean(opts.injured ?? (p?.injured || p?.life?.injury));
  const expression = expressionOf({
    condition: opts.condition,
    injured,
    expression: opts.expression || opts.mood,
  });
  const age = Number.isFinite(opts.age)
    ? opts.age
    : opts.ageStage === "veteran"
      ? 36
      : opts.ageStage === "rookie"
        ? 19
        : Number.isFinite(p?.age)
          ? p.age
          : 25;
  const wearCap = opts.wearCap ?? true;
  const bg = opts.bg ?? true;
  const seed = p?.id ?? p?.name ?? 0;

  const rawSvg = apiPersonSvg("player", {
    seed,
    look,
    gender,
    skinTone,
    hairColor,
    color,
    ink,
    letter,
    expression,
    age,
    wearCap,
    bg,
  });

  const blink = opts.blink ?? (size >= CONFIG.look.blinkMinSize);
  const markSvg = renderMangaMark(opts.mark, CONFIG.look.outline);
  return finalizeFaceSvg(rawSvg, {
    size,
    ariaLabel: `${p?.name || "選手"}のアイコン`,
    blink,
    markSvg,
  });
}

/**
 * @param {object} p 選手（id・teamId・number・age・look などを使う）
 * @param {object} opts { size, condition（0〜4）, mark, blink, wearCap }
 */
export function avatar(p, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "avatar";
  wrap.innerHTML = avatarSvg(p, opts).trim();
  return wrap;
}
