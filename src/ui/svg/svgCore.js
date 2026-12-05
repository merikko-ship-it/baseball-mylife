/**
 * svgCore.js — 野球マイライフ 共通SVGユーティリティ & v3絵柄 顔パーツ描画エンジン
 *
 * 特徴:
 * - baseball_svg_avatar_v3.html の可愛い顔・髪型17種・縦長瞳・まつ毛・肌影鼻・立体帽子の絵柄をそのまま継承
 * - v3のキー名指定（'light', 'darkBrown', 'great', 'chubby' 等）と、拡張仕様のHEX・英語指定の両方を自動吸収
 * - 純SVG文字列返却（DOM不使用・Node.js / iPhone Safari両対応）
 * - 輪郭線: #1e293b / 固定id禁止（uid()一意化）/ Math.random()禁止（Mulberry32）
 * - SVG内に日本語文字・外部フォント・外部画像・アニメ定義なし（CSSクラス名のみ付与）
 */

export const INK = '#1e293b';

export const HAIR_COLORS = {
  black:      { id: 'black',      hex: '#1f2937' },
  darkBrown:  { id: 'darkBrown',  hex: '#4a3222' },
  brown:      { id: 'brown',      hex: '#7c4a2d' },
  lightBrown: { id: 'lightBrown', hex: '#b07543' },
  blonde:     { id: 'blonde',     hex: '#e5b84b' },
  ashGray:    { id: 'ashGray',    hex: '#64748b' },
  silver:     { id: 'silver',     hex: '#cbd5e1' },
  wineRed:    { id: 'wineRed',    hex: '#9f2b3e' },
  pink:       { id: 'pink',       hex: '#e88ca5' },
  navyBlue:   { id: 'navyBlue',   hex: '#2c4a7c' },
};

export const HAIR_COLOR_LIST = Object.values(HAIR_COLORS).map((x) => x.hex);

export const SKIN_TONES = {
  pale:   { id: 'pale',   base: '#fdece0', shadow: '#e6c6b0', cheek: '#ff96a8' },
  light:  { id: 'light',  base: '#fad4b4', shadow: '#dfa981', cheek: '#ff8da1' },
  warm:   { id: 'warm',   base: '#efb388', shadow: '#cc895c', cheek: '#e87a7a' },
  tanned: { id: 'tanned', base: '#d7905d', shadow: '#b06b3c', cheek: '#cf6464' },
  brown:  { id: 'brown',  base: '#a6643c', shadow: '#7e4625', cheek: '#a34a4a' },
  deep:   { id: 'deep',   base: '#6f3e23', shadow: '#4c2915', cheek: '#7a3535' },
};

export const SKIN_TONE_LIST = Object.values(SKIN_TONES).map((x) => x.base);

export const OUTFIT_COLORS = [
  { id: 'orange',   hex: '#e85d22' },
  { id: 'navy',     hex: '#1b365d' },
  { id: 'green',    hex: '#2f7d4a' },
  { id: 'crimson',  hex: '#c82829' },
  { id: 'sky',      hex: '#2b82c9' },
  { id: 'pink',     hex: '#ec709b' },
  { id: 'lavender', hex: '#9b72cf' },
  { id: 'yellow',   hex: '#e0a82e' },
  { id: 'beige',    hex: '#d6bfa2' },
  { id: 'white',    hex: '#f8fafc' },
  { id: 'charcoal', hex: '#374151' },
  { id: 'mint',     hex: '#4db89c' },
];

export const CLOTHING_COLORS = OUTFIT_COLORS.map((x) => x.hex);

export const OUTFIT_STYLES = {
  uniform: [
    { id: 'jersey-solid' },
    { id: 'jersey-stripe' },
    { id: 'jersey-raglan' },
  ],
  casual: [
    { id: 'hoodie' },
    { id: 'tshirt' },
    { id: 'polo' },
    { id: 'knit' },
    { id: 'jacket' },
    { id: 'cardigan' },
    { id: 'onepiece' },
    { id: 'aloha' },
  ],
  formal: [
    { id: 'suit' },
    { id: 'office-blazer' },
  ],
  work: [
    { id: 'nurse' },
    { id: 'shop-apron' },
    { id: 'press' },
    { id: 'idol' },
  ],
};

export const CASUAL_OUTFITS = OUTFIT_STYLES.casual.map((x) => x.id);
export const JOB_OUTFITS = [...OUTFIT_STYLES.formal, ...OUTFIT_STYLES.work].map((x) => x.id);
export const ALL_OUTFITS = [...CASUAL_OUTFITS, ...JOB_OUTFITS];

export const HAIRSTYLES = {
  male: [
    { id: 'short' },
    { id: 'spiky' },
    { id: 'center-part' },
    { id: 'mash' },
    { id: 'slick-back' },
    { id: 'afro' },
    { id: 'long-hair' },
    { id: 'mohawk' },
    { id: 'buzz' },
  ],
  female: [
    { id: 'bob' },
    { id: 'long-straight' },
    { id: 'ponytail' },
    { id: 'twintails' },
    { id: 'wavy-long' },
    { id: 'bun' },
    { id: 'side-tail' },
    { id: 'short-bob' },
  ],
};

export const MALE_HAIR_STYLES = HAIRSTYLES.male.map((x) => x.id);
export const FEMALE_HAIR_STYLES = HAIRSTYLES.female.map((x) => x.id);
export const ALL_HAIR_STYLES = [...FEMALE_HAIR_STYLES, ...MALE_HAIR_STYLES];

export const BODY_TYPES = ['slim', 'normal', 'muscular', 'chubby'];
export const EXPRESSIONS = ['normal', 'smile', 'blush', 'serious', 'sad', 'angry'];
export const EYE_STYLES = ['normal', 'bright', 'determined', 'cool', 'gentle', 'closed', 'wink'];
export const BROW_STYLES = ['normal', 'thick', 'fierce', 'soft'];
export const BEARD_STYLES = ['none', 'stubble', 'mustache', 'goatee', 'mustache-goatee', 'full-beard', 'chin'];
export const EYEWEAR_STYLES = ['none', 'round-glasses', 'square-glasses', 'sunglasses', 'cap-goggles'];
export const EXTRA_KEYS = ['earrings', 'hairRibbon', 'idolHeadset', 'eyeBlack', 'necklace', 'bandage', 'headband', 'bubblegum'];

let _idCounter = 0;

export function uid(prefix = 'ml') {
  _idCounter += 1;
  return `${prefix}_${_idCounter}`;
}

export function resetUidCounter(val = 0) {
  _idCounter = val;
}

export function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.floor(seed) >>> 0) || 1;
  }
  const s = String(seed ?? '1');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

export function mulberry32(seed) {
  let a = hashSeed(seed);
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeLetter(letter, max = 3) {
  const cleaned = String(letter ?? 'P').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, max);
  return cleaned || 'P';
}

export function sanitizeNumber(num, max = 5) {
  return String(num ?? '').replace(/[^0-9]/g, '').slice(0, max);
}

export function shadeHex(hex, amount = -0.18) {
  const m = String(hex || '#64748b').match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return '#475569';
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  let r = parseInt(h.slice(0, 2), 16);
  let g = parseInt(h.slice(2, 4), 16);
  let b = parseInt(h.slice(4, 6), 16);
  if (amount >= 0) {
    r = Math.round(r + (255 - r) * amount);
    g = Math.round(g + (255 - g) * amount);
    b = Math.round(b + (255 - b) * amount);
  } else {
    const f = 1 + amount;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  const toHex = (n) => clamp(n, 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function autoInk(hex, fallback = '#ffffff') {
  const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.68 ? '#1e293b' : '#ffffff';
}

/**
 * 肌色解決（v3キー名 'light' 等 と HEX '#fad4b4' の両方を受け取る）
 */
export function resolveSkin(val) {
  if (!val) return SKIN_TONES.light;
  if (typeof val === 'object' && val.base) return val;
  if (SKIN_TONES[val]) return SKIN_TONES[val];
  if (String(val).startsWith('#')) {
    const found = Object.values(SKIN_TONES).find((s) => s.base.toLowerCase() === String(val).toLowerCase());
    if (found) return found;
    return { id: 'custom', base: val, shadow: shadeHex(val, -0.15), cheek: '#ff8da1' };
  }
  return SKIN_TONES.light;
}

/**
 * 髪色解決（v3キー名 'darkBrown' 等 と HEX '#4a3222' の両方を受け取る）
 */
export function resolveHairHex(val) {
  if (!val) return HAIR_COLORS.darkBrown.hex;
  if (HAIR_COLORS[val]) return HAIR_COLORS[val].hex;
  if (String(val).startsWith('#')) return val;
  return HAIR_COLORS.darkBrown.hex;
}

/**
 * 髪・ヒゲ用の縁取り色（黒髪は #1e293b、それ以外は髪色を暗くした同系色）
 */
export function getHairStroke(hairHex) {
  const m = String(hairHex || '').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return INK;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.19) return INK;
  return shadeHex(hairHex, -0.38);
}

/**
 * 体型・目・メガネ・ヒゲ・表情のエイリアス吸収
 */
export function resolveBodyType(val) {
  const map = { slim: 'slim', normal: 'normal', muscular: 'muscular', stocky: 'muscular', chubby: 'chubby', heavy: 'chubby' };
  return map[val] || 'normal';
}

export function resolveEyeStyle(val) {
  const map = {
    normal: 'normal', round: 'normal', standard: 'normal',
    bright: 'bright',
    determined: 'determined', sharp: 'determined',
    cool: 'cool', calm: 'cool',
    gentle: 'gentle',
    closed: 'closed', narrow: 'closed',
    wink: 'wink',
  };
  return map[val] || 'normal';
}

export function resolveBrows(val) {
  const map = {
    normal: 'normal', standard: 'normal',
    thick: 'thick', bold: 'thick',
    fierce: 'fierce', sharp: 'fierce',
    soft: 'soft', thin: 'soft', gentle: 'soft', arched: 'soft',
  };
  return map[val] || 'normal';
}

export function resolveEyewear(val) {
  const map = {
    none: 'none',
    'round-glasses': 'round-glasses', round: 'round-glasses',
    'square-glasses': 'square-glasses', glasses: 'square-glasses', black_rim: 'square-glasses',
    sunglasses: 'sunglasses', shades: 'sunglasses',
    'cap-goggles': 'cap-goggles', capGoggles: 'cap-goggles', goggles: 'cap-goggles',
  };
  return map[val] || 'none';
}

export function resolveBeard(val) {
  const map = {
    none: 'none',
    stubble: 'stubble',
    mustache: 'mustache',
    goatee: 'goatee',
    'mustache-goatee': 'mustache-goatee',
    mustache_goatee: 'mustache-goatee',
    'full-beard': 'full-beard',
    full: 'full-beard',
    chin: 'chin',
  };
  return map[val] || 'none';
}

export function resolveExpression(expr, mood) {
  const raw = expr || mood || 'normal';
  const map = {
    normal: 'normal',
    smile: 'smile', great: 'smile', cheer: 'smile', kocho: 'smile', zekkocho: 'smile',
    blush: 'blush',
    serious: 'serious', shinken: 'serious',
    sad: 'sad', slump: 'sad', injured: 'sad', fucho: 'sad', zekkufucho: 'sad', kega: 'sad',
    angry: 'angry',
  };
  return map[raw] || 'normal';
}

export function resolveHairStyle(val, gender = 'male') {
  const alias = {
    long: gender === 'female' ? 'long-straight' : 'long-hair',
    wavy: 'wavy-long',
    parted: 'center-part',
    sideTail: 'side-tail',
    mullet: 'long-hair',
    dreads: 'afro',
    pompadour: 'slick-back',
    hime: 'long-straight',
  };
  const v = alias[val] || val;
  if (ALL_HAIR_STYLES.includes(v)) return v;
  return gender === 'female' ? 'bob' : 'short';
}

/**
 * seed と look オーバーライドから統一外見オブジェクトを生成（v3互換＋拡張対応）
 */
export function normalizeLook(raw = {}, seed = 1) {
  const rng = mulberry32(seed);
  const gender = raw.gender === 'female' ? 'female' : (raw.gender === 'male' ? 'male' : (rng() < 0.25 ? 'female' : 'male'));
  const bodyType = raw.bodyType || raw.body ? resolveBodyType(raw.bodyType || raw.body) : pick(rng, BODY_TYPES);
  const skinKey = raw.skinTone || raw.skin || pick(rng, ['pale', 'light', 'warm', 'tanned']);
  const skin = resolveSkin(skinKey);
  const hairPool = gender === 'female' ? FEMALE_HAIR_STYLES : MALE_HAIR_STYLES;
  const hairStyle = raw.hairStyle || raw.hair ? resolveHairStyle(raw.hairStyle || raw.hair, gender) : pick(rng, hairPool);
  const hairColorKey = raw.hairColor || pick(rng, ['black', 'darkBrown', 'brown', 'lightBrown', 'blonde']);
  const hairHex = resolveHairHex(hairColorKey);
  const eyes = raw.eyes || raw.eyeStyle ? resolveEyeStyle(raw.eyes || raw.eyeStyle) : pick(rng, EYE_STYLES);
  const browPool = gender === 'female' ? ['normal', 'soft', 'normal', 'fierce'] : BROW_STYLES;
  const brows = raw.brows || raw.browStyle ? resolveBrows(raw.brows || raw.browStyle) : pick(rng, browPool);
  const eyewear = raw.eyewear || raw.glasses ? resolveEyewear(raw.eyewear || raw.glasses) : (rng() < 0.14 ? pick(rng, ['round-glasses', 'square-glasses', 'sunglasses']) : 'none');
  const beard = raw.beard ? resolveBeard(raw.beard) : (gender === 'male' && rng() < 0.2 ? pick(rng, ['stubble', 'mustache', 'goatee', 'mustache-goatee']) : 'none');
  const expression = resolveExpression(raw.expression, raw.mood);
  const age = typeof raw.age === 'number' ? raw.age : (raw.ageGroup === 'veteran' ? 36 : (raw.ageGroup === 'rookie' ? 19 : 25));

  const extras = {
    earrings: false,
    hairRibbon: false,
    idolHeadset: false,
    eyeBlack: false,
    necklace: false,
    bandage: false,
    headband: false,
    bubblegum: false,
    ...(raw.extras || {}),
  };
  if (raw.gear === 'eyeblack' || raw.gear === 'eyeback') extras.eyeBlack = true;
  if (raw.gear === 'bandage' || raw.mood === 'injured') extras.bandage = true;
  if (raw.gear === 'headband') extras.headband = true;
  if (raw.gear === 'gum') extras.bubblegum = true;
  if (raw.gear === 'necklace') extras.necklace = true;

  const outfitStyle = raw.outfitStyle || raw.outfit || '';
  const outfitColor = raw.outfitColor || raw.clothColor || pick(rng, CLOTHING_COLORS);

  return {
    gender, bodyType, skin, skinTone: skin.base, hairStyle, hairColor: hairHex, hairColorKey,
    eyes, brows, eyewear, beard, expression, age, extras, outfitStyle, outfitColor,
  };
}

/**
 * 体型・年齢ごとの骨格メトリクス（v3 の viewBox 200x200 基準を完全継承＋子ども4段階を追加）
 */
export function getFaceMetrics(gender = 'male', bodyType = 'normal', ageStage = 'adult') {
  const isF = gender === 'female';
  if (ageStage === 'baby') {
    return { fW: 39, jawY: 135, neckW: 16, shL: 52, shR: 148, shY: 155, eyeDx: 16, eyeY: 102, mouthY: 121, capSx: 0.94, headTopY: 56 };
  }
  if (ageStage === 'toddler') {
    return { fW: 38, jawY: 136, neckW: 16, shL: 49, shR: 151, shY: 155, eyeDx: 16, eyeY: 100, mouthY: 121, capSx: 0.94, headTopY: 54 };
  }
  if (ageStage === 'elementary') {
    return { fW: 37, jawY: 138, neckW: 17, shL: 46, shR: 154, shY: 154, eyeDx: 17, eyeY: 99, mouthY: 121, capSx: 0.95, headTopY: 52 };
  }
  if (ageStage === 'teen') {
    return isF
      ? { fW: 35, jawY: 138, neckW: 16, shL: 46, shR: 154, shY: 155, eyeDx: 17, eyeY: 97, mouthY: 121, capSx: 0.94, headTopY: 50 }
      : { fW: 36, jawY: 140, neckW: 20, shL: 42, shR: 158, shY: 153, eyeDx: 17, eyeY: 97, mouthY: 121, capSx: 0.96, headTopY: 50 };
  }
  if (bodyType === 'slim') {
    return isF
      ? { fW: 34, jawY: 138, neckW: 16, shL: 48, shR: 152, shY: 156, eyeDx: 16, eyeY: 97, mouthY: 121, capSx: 0.92, headTopY: 50 }
      : { fW: 35, jawY: 141, neckW: 20, shL: 44, shR: 156, shY: 154, eyeDx: 17, eyeY: 97, mouthY: 121, capSx: 0.94, headTopY: 50 };
  }
  if (bodyType === 'muscular') {
    return isF
      ? { fW: 38, jawY: 140, neckW: 20, shL: 36, shR: 164, shY: 152, eyeDx: 18, eyeY: 97, mouthY: 121, capSx: 1.0, headTopY: 50 }
      : { fW: 42, jawY: 144, neckW: 32, shL: 24, shR: 176, shY: 146, eyeDx: 19, eyeY: 97, mouthY: 121, capSx: 1.04, headTopY: 50 };
  }
  if (bodyType === 'chubby') {
    return isF
      ? { fW: 43, jawY: 143, neckW: 26, shL: 30, shR: 170, shY: 152, eyeDx: 19, eyeY: 97, mouthY: 121, capSx: 1.04, headTopY: 50 }
      : { fW: 46, jawY: 146, neckW: 36, shL: 20, shR: 180, shY: 148, eyeDx: 20, eyeY: 97, mouthY: 121, capSx: 1.07, headTopY: 50 };
  }
  return isF
    ? { fW: 37, jawY: 139, neckW: 18, shL: 42, shR: 158, shY: 154, eyeDx: 17, eyeY: 97, mouthY: 121, capSx: 0.96, headTopY: 50 }
    : { fW: 40, jawY: 142, neckW: 26, shL: 34, shR: 166, shY: 150, eyeDx: 18, eyeY: 97, mouthY: 121, capSx: 1.0, headTopY: 50 };
}

/**
 * v3 絵柄の顔・髪・帽子・小物描画コア（基準座標: 200x200 中心 x=100）
 * personSvg と poseSvg の両方から共有して呼び出すため、アイコンとポーズの顔が100%一致する。
 *
 * @returns {{ defs: string, backHair: string, head: string, capOverlay: string, fxOverlay: string, metrics: object }}
 */
export function renderHeadV3(opts = {}) {
  const {
    gender = 'male',
    bodyType = 'normal',
    skin: optSkin,
    skinTone,
    hairStyle = 'short',
    hairColor = '#4a3222',
    eyes = 'normal',
    brows = 'normal',
    eyewear = 'none',
    beard = 'none',
    expression = 'normal',
    ageStage = 'adult', // 'baby' | 'toddler' | 'elementary' | 'teen' | 'adult' | 'elder'
    wrinkles = false,
    cap = null, // { color, ink, letter, style?: 'baseball' | 'national' | 'towel' | 'kerchief' }
    extras = {},
    showFx = false,
    openNeck = false,
  } = opts;

  const isF = gender === 'female';
  const isChild = ageStage === 'baby' || ageStage === 'toddler' || ageStage === 'elementary';
  const skin = resolveSkin(optSkin || skinTone);
  const hairHex = resolveHairHex(hairColor);
  const hairStroke = getHairStroke(hairHex);
  const M = getFaceMetrics(gender, bodyType, ageStage);
  const SM = `stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"`;
  const SS = `stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
  const SHM = `stroke="${hairStroke}" stroke-width="3.0" stroke-linecap="round" stroke-linejoin="round"`;
  const SHS = `stroke="${hairStroke}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"`;
  // 後ろ髪の縁取り（髪色と同色。暗め縁取りへ戻したい場合はここを SHM に変更するだけ）
  const SHB = `stroke="${hairHex}" stroke-width="3.0" stroke-linecap="round" stroke-linejoin="round"`;

  const earL = 100 - M.fW;
  const earR = 100 + M.fW;
  const eyeL = 100 - M.eyeDx;
  const eyeR = 100 + M.eyeDx;
  const eyeY = M.eyeY;
  const mouthY = M.mouthY;
  const hs = resolveHairStyle(hairStyle, gender);
  const hasCap = !!(cap && cap.style !== 'none');
  const gloomId = uid('glm');

  const defs = expression === 'sad'
    ? `<linearGradient id="${gloomId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2563eb" stop-opacity="0.42"/>
        <stop offset="60%" stop-color="#2563eb" stop-opacity="0.1"/>
        <stop offset="100%" stop-color="#2563eb" stop-opacity="0"/>
      </linearGradient>`
    : '';

  // 1. 後ろ髪（縁取りも髪色と同色 SHB。戻す場合は SHB を SHM に変更）
  let backHair = '';
  if (ageStage === 'baby') {
    backHair = '';
  } else if (hs === 'long-straight' || hs === 'long-hair') {
    backHair = `<path d="M${earL - 8},76 C${earL - 16},114 ${earL - 14},158 ${earL - 2},176 L${earR + 2},176 C${earR + 14},158 ${earR + 16},114 ${earR + 8},76 C${earR},42 126,34 100,34 C74,34 ${earL},42 ${earL - 8},76 Z" fill="${hairHex}" ${SHB}/>`;
  } else if (hs === 'wavy-long') {
    backHair = `<path d="M${earL - 10},78 C${earL - 22},102 ${earL - 10},126 ${earL - 18},150 C${earL - 22},164 ${earL - 8},178 ${earL + 4},178 L${earR - 4},178 C${earR + 8},178 ${earR + 22},164 ${earR + 18},150 C${earR + 10},126 ${earR + 22},102 ${earR + 10},78 C${earR + 2},42 126,34 100,34 C74,34 ${earL - 2},42 ${earL - 10},78 Z" fill="${hairHex}" ${SHB}/>`;
  } else if (hs === 'bob') {
    backHair = `<path d="M${earL - 9},80 C${earL - 14},110 ${earL - 10},134 ${earL + 4},142 L${earR - 4},142 C${earR + 10},134 ${earR + 14},110 ${earR + 9},80 C${earR},42 126,36 100,36 C74,36 ${earL},42 ${earL - 9},80 Z" fill="${hairHex}" ${SHB}/>`;
  } else if (hs === 'short-bob') {
    backHair = `<path d="M${earL - 7},78 C${earL - 10},100 ${earL - 6},118 ${earL + 4},124 L${earR - 4},124 C${earR + 6},118 ${earR + 10},100 ${earR + 7},78 C${earR},44 124,38 100,38 C76,38 ${earL},44 ${earL - 7},78 Z" fill="${hairHex}" ${SHB}/>`;
  } else if (hs === 'ponytail') {
    const ty = hasCap ? 70 : 66;
    const crownBase = !hasCap
      ? `<path d="M${earL - 4},84 C${earL - 6},48 74,38 100,38 C126,38 ${earR + 6},48 ${earR + 4},84 Z" fill="${hairHex}" ${SHB}/>`
      : '';
    backHair = `
      <path d="M${earR - 6},${ty} C${earR + 26},${ty - 6} ${earR + 34},104 ${earR + 16},144 C${earR + 6},134 ${earR + 8},106 ${earR - 4},88 Z" fill="${hairHex}" ${SHB}/>
      <circle cx="${earR - 2}" cy="${ty + 4}" r="6" fill="${cap?.color || '#ec4899'}" ${SS}/>
      ${crownBase}`;
  } else if (hs === 'twintails') {
    const ty = hasCap ? 80 : 74;
    const crownBase = !hasCap
      ? `<path d="M${earL - 4},84 C${earL - 6},48 74,38 100,38 C126,38 ${earR + 6},48 ${earR + 4},84 Z" fill="${hairHex}" ${SHB}/>`
      : '';
    backHair = `
      <path d="M${earL + 2},${ty} C${earL - 24},${ty - 2} ${earL - 30},114 ${earL - 14},144 C${earL - 4},136 ${earL - 4},112 ${earL + 4},94 Z" fill="${hairHex}" ${SHB}/>
      <path d="M${earR - 2},${ty} C${earR + 24},${ty - 2} ${earR + 30},114 ${earR + 14},144 C${earR + 4},136 ${earR + 4},112 ${earR - 4},94 Z" fill="${hairHex}" ${SHB}/>
      <circle cx="${earL - 2}" cy="${ty + 4}" r="5.5" fill="${cap?.color || '#f43f5e'}" ${SS}/>
      <circle cx="${earR + 2}" cy="${ty + 4}" r="5.5" fill="${cap?.color || '#f43f5e'}" ${SS}/>
      ${crownBase}`;
  } else if (hs === 'side-tail') {
    const crownBase = !hasCap
      ? `<path d="M${earL - 4},84 C${earL - 6},48 74,38 100,38 C126,38 ${earR + 6},48 ${earR + 4},84 Z" fill="${hairHex}" ${SHB}/>`
      : '';
    backHair = `
      <path d="M${earL + 4},88 C${earL - 20},98 ${earL - 22},144 ${earL - 6},172 C${earL + 6},164 ${earL + 10},136 ${earL + 12},110 Z" fill="${hairHex}" ${SHB}/>
      <circle cx="${earL}" cy="92" r="5.5" fill="${cap?.color || '#f59e0b'}" ${SS}/>
      ${crownBase}`;
  } else if (hs === 'bun') {
    const crownBase = !hasCap
      ? `<path d="M${earL - 4},84 C${earL - 6},48 74,38 100,38 C126,38 ${earR + 6},48 ${earR + 4},84 Z" fill="${hairHex}" ${SHB}/>`
      : '';
    backHair = hasCap
      ? `<circle cx="${earR + 4}" cy="112" r="12" fill="${hairHex}" ${SHB}/><circle cx="${earL - 4}" cy="112" r="12" fill="${hairHex}" ${SHB}/>`
      : `<circle cx="100" cy="34" r="19" fill="${hairHex}" ${SHB}/><path d="M84,42 Q100,48 116,42" fill="none" stroke="#f43f5e" stroke-width="4" stroke-linecap="round"/>${crownBase}`;
  } else if (hs === 'afro') {
    backHair = `<path d="M52,110 C34,106 28,84 40,70 C34,52 48,34 70,34 C82,22 108,20 122,30 C144,26 164,40 164,62 C176,76 174,102 154,110 Z" fill="${hairHex}" ${SHB}/>`;
  }

  // 2. 耳 & 輪郭（v3 のやわらかい丸み＋子どものほっぺ）
  const neckL = 100 - M.neckW / 2;
  const jawK = isChild ? 0.8 : (isF ? 0.65 : 0.78);
  const facePath = `M${earL},82 C${earL},${isChild ? 118 : 119} ${100 - M.fW * jawK},${M.jawY} 100,${M.jawY} C${100 + M.fW * jawK},${M.jawY} ${earR},${isChild ? 118 : 119} ${earR},82 C${earR},${M.headTopY + 8} 122,${M.headTopY} 100,${M.headTopY} C78,${M.headTopY} ${earL},${M.headTopY + 8} ${earL},82 Z`;

  const earringsSVG = extras.earrings && !isChild
    ? `<circle cx="${earL - 2}" cy="112" r="3.4" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>
       <circle cx="${earR + 2}" cy="112" r="3.4" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>`
    : '';

  const neckSvg = openNeck
    ? `<path d="M${neckL},132 L${neckL},${M.shY + 5} L${neckL + M.neckW},${M.shY + 5} L${neckL + M.neckW},132 Z" fill="${skin.base}"/>
    <path d="M${neckL},132 L${neckL},${M.shY + 1} M${neckL + M.neckW},132 L${neckL + M.neckW},${M.shY + 1}" fill="none" ${SM}/>`
    : `<path d="M${neckL},132 L${neckL},${M.shY + 4} Q100,${M.shY + 12} ${neckL + M.neckW},${M.shY + 4} L${neckL + M.neckW},132 Z" fill="${skin.base}" ${SM}/>`;

  const faceBase = `
    ${neckSvg}
    <path d="M${neckL + 1},136 Q100,147 ${neckL + M.neckW - 1},136 L${neckL + M.neckW - 1},144 Q100,152 ${neckL + 1},144 Z" fill="${skin.shadow}"/>
    <path d="M${earL + 1},94 C${earL - 9},92 ${earL - 10},112 ${earL + 1},112" fill="${skin.base}" ${SM}/>
    <path d="M${earR - 1},94 C${earR + 9},92 ${earR + 10},112 ${earR - 1},112" fill="${skin.base}" ${SM}/>
    ${earringsSVG}
    <path d="${facePath}" fill="${skin.base}" ${SM}/>
    ${expression === 'sad' ? `<path d="${facePath}" fill="url(#${gloomId})"/>` : ''}`;

  // 3. チーク・肌影色の控えめな鼻・シワ・アイブラック・絆創膏
  const blushOp = expression === 'blush' ? 0.78 : (isChild ? 0.52 : (isF ? 0.45 : 0.22));
  let skinDetails = `
    <ellipse cx="${eyeL - 6}" cy="${eyeY + 13}" rx="7.5" ry="4.2" fill="${skin.cheek}" opacity="${blushOp}"/>
    <ellipse cx="${eyeR + 6}" cy="${eyeY + 13}" rx="7.5" ry="4.2" fill="${skin.cheek}" opacity="${blushOp}"/>
    ${expression === 'blush' ? `<g stroke="#f43f5e" stroke-width="1.6" opacity="0.65">
      <line x1="${eyeL - 9}" y1="${eyeY + 11}" x2="${eyeL - 12}" y2="${eyeY + 16}"/><line x1="${eyeL - 4}" y1="${eyeY + 11}" x2="${eyeL - 7}" y2="${eyeY + 16}"/>
      <line x1="${eyeR + 4}" y1="${eyeY + 11}" x2="${eyeR + 1}" y2="${eyeY + 16}"/><line x1="${eyeR + 9}" y1="${eyeY + 11}" x2="${eyeR + 6}" y2="${eyeY + 16}"/>
    </g>` : ''}
    ${isChild
      ? `<circle cx="100" cy="${eyeY + 11}" r="1.7" fill="${skin.shadow}"/>`
      : `<path d="M99,104 Q97,110 101,111" fill="none" stroke="${skin.shadow}" stroke-width="2.4" stroke-linecap="round"/>`}`;

  if (wrinkles || ageStage === 'elder') {
    skinDetails += `
      <g stroke="${skin.shadow}" stroke-width="1.9" stroke-linecap="round">
        <path d="M${eyeL - 11},${eyeY + 1} L${eyeL - 15},${eyeY + 3} M${eyeR + 11},${eyeY + 1} L${eyeR + 15},${eyeY + 3}"/>
        <path d="M${eyeL - 3},${mouthY - 4} Q${eyeL - 5},${mouthY + 2} ${eyeL - 1},${mouthY + 6}" fill="none"/>
        <path d="M${eyeR + 3},${mouthY - 4} Q${eyeR + 5},${mouthY + 2} ${eyeR + 1},${mouthY + 6}" fill="none"/>
      </g>`;
  }

  if (extras.eyeBlack && !isChild) {
    skinDetails += `
      <rect x="${eyeL - 7}" y="${eyeY + 9}" width="14" height="4.2" rx="2" fill="${INK}" transform="rotate(6 ${eyeL} ${eyeY + 11})"/>
      <rect x="${eyeR - 7}" y="${eyeY + 9}" width="14" height="4.2" rx="2" fill="${INK}" transform="rotate(-6 ${eyeR} ${eyeY + 11})"/>`;
  }

  if (extras.bandage) {
    skinDetails += `
      <g transform="translate(${eyeR - 2}, ${eyeY + 14}) rotate(-16)">
        <rect x="0" y="0" width="18" height="8.5" rx="3.5" fill="#fff8f0" stroke="${INK}" stroke-width="2"/>
        <rect x="5.5" y="1.2" width="7" height="6" fill="#f2d4b3"/>
      </g>`;
  }

  // 4. ヒゲ（7種：none / stubble / mustache / goatee / mustache-goatee / full-beard / chin）
  let beardSVG = '';
  const bKey = resolveBeard(beard);
  if (!isF && !isChild && bKey !== 'none') {
    const mustachePath = `<path d="M86,${mouthY - 4} Q100,${mouthY - 12} 114,${mouthY - 4} Q106,${mouthY - 0.5} 100,${mouthY - 3} Q94,${mouthY - 0.5} 86,${mouthY - 4} Z" fill="${hairHex}" ${SHS}/>`;
    const goateePath = `<path d="M90,${mouthY + 10} Q100,${mouthY + 13} 110,${mouthY + 10} C108,${mouthY + 21} 92,${mouthY + 21} 90,${mouthY + 10} Z" fill="${hairHex}" ${SHS}/>`;
    if (bKey === 'stubble') {
      beardSVG = `<g fill="${hairHex}" opacity="0.58">
        <circle cx="76" cy="126" r="1.5"/><circle cx="83" cy="133" r="1.5"/><circle cx="91" cy="137" r="1.5"/>
        <circle cx="100" cy="138" r="1.5"/><circle cx="109" cy="137" r="1.5"/><circle cx="117" cy="133" r="1.5"/><circle cx="124" cy="126" r="1.5"/>
      </g>`;
    } else if (bKey === 'mustache') {
      beardSVG = mustachePath;
    } else if (bKey === 'goatee') {
      beardSVG = goateePath;
    } else if (bKey === 'mustache-goatee') {
      beardSVG = `${mustachePath}${goateePath}`;
    } else if (bKey === 'chin') {
      beardSVG = `
        <path d="M84,${mouthY + 6} C84,${M.jawY + 11} 116,${M.jawY + 11} 116,${mouthY + 6} Q100,${mouthY + 12} 84,${mouthY + 6} Z" fill="${hairHex}" ${SHM}/>
        ${mustachePath}`;
    } else if (bKey === 'full-beard') {
      const fbOuter = `M${earL},86 C${earL - 1},122 ${100 - M.fW * 0.72},${M.jawY + 6} 100,${M.jawY + 6}
        C${100 + M.fW * 0.72},${M.jawY + 6} ${earR + 1},122 ${earR},86
        L${earR - 6},86 C${earR - 6},104 ${earR - 9},112 114,${mouthY - 6}
        Q100,${mouthY - 12} 86,${mouthY - 6}
        C${earL + 9},112 ${earL + 6},104 ${earL + 6},86 Z`;
      const fbMouthOpen = `M88,${mouthY - 1} Q100,${mouthY - 4} 112,${mouthY - 1} C113,${mouthY + 8} 107,${mouthY + 11} 100,${mouthY + 11} C93,${mouthY + 11} 87,${mouthY + 8} 88,${mouthY - 1} Z`;
      beardSVG = `<path d="${fbOuter}" fill="${hairHex}" ${SHM}/><path d="${fbMouthOpen}" fill="${skin.base}" stroke="${hairStroke}" stroke-width="1.8"/>`;
    }
  }

  // 5. 目（7種：normal / bright / determined / cool / gentle / closed / wink）
  const lashL = isF && !isChild ? `<path d="M${eyeL - 5},${eyeY - 2} L${eyeL - 8},${eyeY - 5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : '';
  const lashR = isF && !isChild ? `<path d="M${eyeR + 5},${eyeY - 2} L${eyeR + 8},${eyeY - 5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : '';
  const eKey = resolveEyeStyle(eyes);

  let eyesSVG = '';
  if (expression === 'smile' && (eKey === 'gentle' || isChild)) {
    eyesSVG = `
      <path d="M${eyeL - 7},${eyeY + 2} Q${eyeL},${eyeY - 7} ${eyeL + 7},${eyeY + 2}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M${eyeR - 7},${eyeY + 2} Q${eyeR},${eyeY - 7} ${eyeR + 7},${eyeY + 2}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;
  } else if (eKey === 'closed') {
    eyesSVG = `
      <path d="M${eyeL - 7},${eyeY + 1} Q${eyeL},${eyeY - 3} ${eyeL + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M${eyeR - 7},${eyeY + 1} Q${eyeR},${eyeY - 3} ${eyeR + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  } else if (eKey === 'wink') {
    eyesSVG = `<g class="blink">
      ${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="4.6" ry="5" fill="${INK}"/><circle cx="${eyeL + 1.5}" cy="${eyeY - 1.5}" r="1.6" fill="#ffffff"/>
      <path d="M${eyeR - 7},${eyeY + 1} Q${eyeR},${eyeY - 5} ${eyeR + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
    </g>`;
  } else if (eKey === 'determined') {
    const detLashL = isF && !isChild ? `<path d="M${eyeL - 8.2},${eyeY - 5.2} L${eyeL - 10.6},${eyeY - 7.6}" stroke="${INK}" stroke-width="2.1" stroke-linecap="round"/>` : '';
    const detLashR = isF && !isChild ? `<path d="M${eyeR + 8.2},${eyeY - 5.2} L${eyeR + 10.6},${eyeY - 7.6}" stroke="${INK}" stroke-width="2.1" stroke-linecap="round"/>` : '';
    eyesSVG = `<g class="blink">
      <ellipse cx="${eyeL + 0.6}" cy="${eyeY + 1.0}" rx="3.5" ry="3.7" fill="${INK}"/>
      <circle cx="${eyeL + 1.7}" cy="${eyeY - 0.3}" r="1.3" fill="#ffffff"/>
      <path d="M${eyeL - 8.5},${eyeY - 5.4} L${eyeL + 7.2},${eyeY - 1.0}" fill="none" stroke="${INK}" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M${eyeL - 6.6},${eyeY + 3.6} Q${eyeL + 0.6},${eyeY + 5.2} ${eyeL + 5.8},${eyeY + 2.4}" fill="none" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/>
      ${detLashL}
      <ellipse cx="${eyeR - 0.6}" cy="${eyeY + 1.0}" rx="3.5" ry="3.7" fill="${INK}"/>
      <circle cx="${eyeR - 1.7}" cy="${eyeY - 0.3}" r="1.3" fill="#ffffff"/>
      <path d="M${eyeR + 8.5},${eyeY - 5.4} L${eyeR - 7.2},${eyeY - 1.0}" fill="none" stroke="${INK}" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M${eyeR + 6.6},${eyeY + 3.6} Q${eyeR - 0.6},${eyeY + 5.2} ${eyeR - 5.8},${eyeY + 2.4}" fill="none" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/>
      ${detLashR}
    </g>`;
  } else if (eKey === 'bright' || isChild) {
    const erx = isChild ? 5.4 : 5.2;
    const ery = isChild ? 6.0 : 5.8;
    eyesSVG = `<g class="blink">
      ${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="${erx}" ry="${ery}" fill="${INK}"/><circle cx="${eyeL + 1.8}" cy="${eyeY - 2}" r="2" fill="#ffffff"/><circle cx="${eyeL - 1.5}" cy="${eyeY + 2}" r="1" fill="#ffffff"/>
      ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="${erx}" ry="${ery}" fill="${INK}"/><circle cx="${eyeR + 1.8}" cy="${eyeY - 2}" r="2" fill="#ffffff"/><circle cx="${eyeR - 1.5}" cy="${eyeY + 2}" r="1" fill="#ffffff"/>
    </g>`;
  } else if (eKey === 'cool') {
    eyesSVG = `<g class="blink">
      ${lashL}<path d="M${eyeL - 7},${eyeY - 2} L${eyeL + 7},${eyeY - 2}" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M${eyeL - 4.8},${eyeY - 2} C${eyeL - 4.8},${eyeY + 4} ${eyeL + 4.8},${eyeY + 4} ${eyeL + 4.8},${eyeY - 2} Z" fill="${INK}"/><circle cx="${eyeL + 1.2}" cy="${eyeY}" r="1.2" fill="#ffffff"/>
      ${lashR}<path d="M${eyeR - 7},${eyeY - 2} L${eyeR + 7},${eyeY - 2}" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M${eyeR - 4.8},${eyeY - 2} C${eyeR - 4.8},${eyeY + 4} ${eyeR + 4.8},${eyeY + 4} ${eyeR + 4.8},${eyeY - 2} Z" fill="${INK}"/><circle cx="${eyeR + 1.2}" cy="${eyeY}" r="1.2" fill="#ffffff"/>
    </g>`;
  } else if (eKey === 'gentle') {
    eyesSVG = `<g class="blink">
      ${lashL}<ellipse cx="${eyeL}" cy="${eyeY + 1}" rx="4.3" ry="4.6" fill="${INK}"/><circle cx="${eyeL + 1.4}" cy="${eyeY - 0.8}" r="1.5" fill="#ffffff"/>
      ${lashR}<ellipse cx="${eyeR}" cy="${eyeY + 1}" rx="4.3" ry="4.6" fill="${INK}"/><circle cx="${eyeR + 1.4}" cy="${eyeY - 0.8}" r="1.5" fill="#ffffff"/>
    </g>`;
  } else {
    eyesSVG = `<g class="blink">
      ${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="4.5" ry="4.9" fill="${INK}"/><circle cx="${eyeL + 1.5}" cy="${eyeY - 1.6}" r="1.6" fill="#ffffff"/>
      ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="4.5" ry="4.9" fill="${INK}"/><circle cx="${eyeR + 1.5}" cy="${eyeY - 1.6}" r="1.6" fill="#ffffff"/>
    </g>`;
  }

  // 6. 眉（4種：normal / thick / fierce / soft ＋ 表情による差分変形）
  const browKey = resolveBrows(brows);
  const browCol = hairStroke;
  const baseBrowW = ageStage === 'elder' ? 3.8 : (isF || isChild ? 2.6 : 3.4);
  let bOuterY = eyeY - 10.5;
  let bInnerY = eyeY - 10.5;
  let bCtrlY = eyeY - 13.5;
  let browW = baseBrowW;

  if (browKey === 'thick') {
    bOuterY = eyeY - 11.8;
    bInnerY = eyeY - 11.2;
    bCtrlY = eyeY - 13.6;
    browW = +(baseBrowW * 2.05).toFixed(1);
  } else if (browKey === 'fierce') {
    bOuterY = eyeY - 15.2;
    bInnerY = eyeY - 7.8;
    bCtrlY = eyeY - 11.6;
    browW = +(baseBrowW + 0.9).toFixed(1);
  } else if (browKey === 'soft') {
    bOuterY = eyeY - 7.8;
    bInnerY = eyeY - 12.6;
    bCtrlY = eyeY - 12.0;
    browW = Math.max(1.9, +(baseBrowW * 0.72).toFixed(1));
  }

  if (expression === 'angry') {
    bOuterY -= 2.2;
    bInnerY += 4.2;
    bCtrlY += 0.5;
  } else if (expression === 'serious') {
    bOuterY -= 1.0;
    bInnerY += 2.6;
    bCtrlY += 0.2;
  } else if (expression === 'sad') {
    bOuterY += 2.6;
    bInnerY -= 2.2;
    bCtrlY += 0.2;
  } else if (expression === 'smile') {
    bOuterY -= 0.8;
    bInnerY -= 0.6;
    bCtrlY -= 1.0;
  } else if (expression === 'blush') {
    bOuterY += 0.6;
    bInnerY -= 0.5;
  }

  bOuterY = +clamp(bOuterY, eyeY - 18.0, eyeY - 5.4).toFixed(1);
  bInnerY = +clamp(bInnerY, eyeY - 16.5, eyeY - 5.4).toFixed(1);
  bCtrlY = +clamp(bCtrlY, eyeY - 19.0, eyeY - 6.0).toFixed(1);

  const browsSVG = `
    <path d="M${eyeL - 8},${bOuterY} Q${eyeL},${bCtrlY} ${eyeL + 7.5},${bInnerY}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>
    <path d="M${eyeR + 8},${bOuterY} Q${eyeR},${bCtrlY} ${eyeR - 7.5},${bInnerY}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>`;

  // 7. 口 & ガム風船
  const lipStroke = isF && expression !== 'serious' && expression !== 'angry' ? '#d9466a' : INK;
  let mouthSVG = '';
  if (expression === 'smile') {
    mouthSVG = `<path d="M87,${mouthY - 2} Q100,${mouthY + 13} 113,${mouthY - 2} Z" fill="#ffffff" ${SS}/>`;
  } else if (expression === 'blush') {
    mouthSVG = `<path d="M92,${mouthY + 1} Q100,${mouthY + 8} 108,${mouthY + 1}" fill="none" stroke="${lipStroke}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else if (expression === 'sad') {
    mouthSVG = `
      <path d="M89,${mouthY + 4} Q94,${mouthY} 99,${mouthY + 4} T111,${mouthY + 4}" fill="none" stroke="${lipStroke}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M${earR - 4},80 C${earR - 4},80 ${earR + 2},90 ${earR - 4},94 C${earR - 10},90 ${earR - 4},80 ${earR - 4},80 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2"/>`;
  } else if (expression === 'serious') {
    mouthSVG = `<path d="M90,${mouthY + 2} L110,${mouthY + 2}" stroke="${lipStroke}" stroke-width="3" stroke-linecap="round"/>`;
  } else if (expression === 'angry') {
    mouthSVG = `<path d="M89,${mouthY + 4} Q100,${mouthY - 5} 111,${mouthY + 4} Z" fill="#ffffff" ${SS}/>`;
  } else {
    mouthSVG = `<path d="M91,${mouthY + 1} Q100,${mouthY + 8} 109,${mouthY + 1}" fill="none" stroke="${lipStroke}" stroke-width="2.8" stroke-linecap="round"/>`;
  }

  const gumSVG = extras.bubblegum && !isChild
    ? `<circle cx="112" cy="${mouthY + 3}" r="10.5" fill="#f472b6" stroke="${INK}" stroke-width="2.4"/>
       <ellipse cx="109" cy="${mouthY}" rx="3" ry="1.8" fill="#ffffff" opacity="0.75" transform="rotate(-25 109 ${mouthY})"/>`
    : '';

  // 8. メガネ・サングラス（顔の上）
  let eyewearSVG = '';
  const ew = resolveEyewear(eyewear);
  if (ew === 'round-glasses') {
    eyewearSVG = `
      <g stroke="#334155" stroke-width="2.6" fill="rgba(255,255,255,0.2)">
        <line x1="${earL + 1}" y1="${eyeY - 1}" x2="${eyeL - 12}" y2="${eyeY - 1}"/>
        <line x1="${eyeR + 12}" y1="${eyeY - 1}" x2="${earR - 1}" y2="${eyeY - 1}"/>
        <circle cx="${eyeL}" cy="${eyeY}" r="12"/><circle cx="${eyeR}" cy="${eyeY}" r="12"/>
        <path d="M${eyeL + 12},${eyeY - 1} Q100,${eyeY - 4} ${eyeR - 12},${eyeY - 1}" fill="none"/>
      </g>`;
  } else if (ew === 'square-glasses') {
    eyewearSVG = `
      <g stroke="${INK}" stroke-width="3.2" fill="rgba(255,255,255,0.22)">
        <line x1="${earL + 1}" y1="${eyeY - 2}" x2="${eyeL - 13}" y2="${eyeY - 2}"/>
        <line x1="${eyeR + 13}" y1="${eyeY - 2}" x2="${earR - 1}" y2="${eyeY - 2}"/>
        <rect x="${eyeL - 13}" y="${eyeY - 9}" width="26" height="17" rx="4"/>
        <rect x="${eyeR - 13}" y="${eyeY - 9}" width="26" height="17" rx="4"/>
        <line x1="${eyeL + 13}" y1="${eyeY - 2}" x2="${eyeR - 13}" y2="${eyeY - 2}"/>
      </g>`;
  } else if (ew === 'sunglasses') {
    eyewearSVG = `
      <g>
        <line x1="${earL + 1}" y1="${eyeY - 4}" x2="${earR - 1}" y2="${eyeY - 4}" stroke="${INK}" stroke-width="3.5"/>
        <path d="M${eyeL - 14},${eyeY - 6} L${eyeL + 13},${eyeY - 6} C${eyeL + 13},${eyeY + 9} ${eyeL + 4},${eyeY + 11} ${eyeL - 3},${eyeY + 10} C${eyeL - 11},${eyeY + 9} ${eyeL - 14},${eyeY + 4} ${eyeL - 14},${eyeY - 6} Z" fill="#1e293b" stroke="${INK}" stroke-width="2.8"/>
        <path d="M${eyeR - 13},${eyeY - 6} L${eyeR + 14},${eyeY - 6} C${eyeR + 14},${eyeY + 4} ${eyeR + 11},${eyeY + 9} ${eyeR + 3},${eyeY + 10} C${eyeR - 4},${eyeY + 11} ${eyeR - 13},${eyeY + 9} ${eyeR - 13},${eyeY - 6} Z" fill="#1e293b" stroke="${INK}" stroke-width="2.8"/>
        <line x1="${eyeL - 8}" y1="${eyeY - 2}" x2="${eyeL - 2}" y2="${eyeY + 6}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
        <line x1="${eyeR - 8}" y1="${eyeY - 2}" x2="${eyeR - 2}" y2="${eyeY + 6}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      </g>`;
  }

  // 9. 前髪＆トップ髪（同系色の暗め縁取り SHM / SHS で統一）
  const fl = earL - 2;
  const fr = earR + 2;
  const w = M.fW;
  let frontHair = '';
  if (ageStage === 'baby') {
    frontHair = `<path d="M94,58 Q100,44 106,58 Q112,50 110,61" fill="none" stroke="${hairHex}" stroke-width="4" stroke-linecap="round"/>`;
  } else if (hs === 'buzz') {
    if (!hasCap) {
      frontHair = `
        <path d="M${earL + 1},90 L${earL + 1},82 C${earL + 1},${M.headTopY + 8} 78,${M.headTopY} 100,${M.headTopY} C122,${M.headTopY} ${earR - 1},${M.headTopY + 8} ${earR - 1},82 L${earR - 1},90 L${earR - 5},82 C${earR - 8},73 ${(100 + w * 0.52).toFixed(1)},68 100,68 C${(100 - w * 0.52).toFixed(1)},68 ${earL + 8},73 ${earL + 5},82 Z"
          fill="${hairHex}" fill-opacity="0.44" stroke="none"/>
        <path d="M${earL},82 C${earL},${M.headTopY + 8} 78,${M.headTopY} 100,${M.headTopY} C122,${M.headTopY} ${earR},${M.headTopY + 8} ${earR},82"
          fill="none" ${SM}/>`;
    } else {
      frontHair = `
        <path d="M${earL + 1},74 L${earL + 6},74 L${earL + 5},84 L${earL + 1},90 Z M${earR - 1},74 L${earR - 6},74 L${earR - 5},84 L${earR - 1},90 Z"
          fill="${hairHex}" fill-opacity="0.44" stroke="none"/>`;
    }
  } else if (hs === 'mohawk') {
    frontHair = !hasCap
      ? `<path d="M90,74 L94,46 L100,24 L106,46 L110,74 Z" fill="${hairHex}" ${SHM}/>`
      : `<path d="M${fl + 4},78 Q100,72 ${fr - 4},78" fill="none" stroke="${hairHex}" stroke-width="4"/>`;
  } else if (hs === 'spiky') {
    if (!hasCap) {
      frontHair = `<path d="M${earL - 3},86 L${earL - 13},66 L${earL - 7},56 L${earL - 10},40 L${(100 - w * 0.65).toFixed(1)},42 L${(100 - w * 0.52).toFixed(1)},24 L${(100 - w * 0.24).toFixed(1)},38 L102,18 L${(100 + w * 0.28).toFixed(1)},38 L${(100 + w * 0.56).toFixed(1)},25 L${(100 + w * 0.68).toFixed(1)},43 L${earR + 10},42 L${earR + 7},56 L${earR + 13},67 L${earR + 3},86 L${earR - 4},75 L${(100 + w * 0.42).toFixed(1)},87 L${(100 + w * 0.16).toFixed(1)},73 L98,88 L${(100 - w * 0.24).toFixed(1)},73 L${(100 - w * 0.48).toFixed(1)},86 L${earL + 4},75 Z" fill="${hairHex}" ${SHM}/>`;
    } else {
      frontHair = `<path d="M${fl - 3},74 L${fl - 5},85 L${fl + 4},79 L${fl + 8},90 L${(100 - w * 0.42).toFixed(1)},78 L${(100 - w * 0.18).toFixed(1)},88 L100,76 L${(100 + w * 0.2).toFixed(1)},88 L${(100 + w * 0.44).toFixed(1)},78 L${fr - 8},90 L${fr - 4},79 L${fr + 5},85 L${fr + 3},74 Z" fill="${hairHex}" ${SHM}/>`;
    }
  } else if (hs === 'center-part') {
    if (!hasCap) {
      frontHair = `
        <path d="M${fl - 4},92 C${fl - 8},54 ${(100 - w * 0.55).toFixed(1)},34 98,36 Q100,40 102,36 C${(100 + w * 0.55).toFixed(1)},34 ${fr + 8},54 ${fr + 4},92 C${fr - 3},84 ${(100 + w * 0.48).toFixed(1)},70 ${(100 + w * 0.22).toFixed(1)},66 C${(100 + w * 0.12).toFixed(1)},64 103,58 100,52 C97,58 ${(100 - w * 0.12).toFixed(1)},64 ${(100 - w * 0.22).toFixed(1)},66 C${(100 - w * 0.48).toFixed(1)},70 ${fl + 3},84 ${fl - 4},92 Z" fill="${hairHex}" ${SHM}/>
        <path d="M100,38 L100,52 M93,50 Q${(100 - w * 0.46).toFixed(1)},56 ${fl + 3},78 M107,50 Q${(100 + w * 0.46).toFixed(1)},56 ${fr - 3},78" fill="none" stroke="${hairStroke}" stroke-width="2.1" stroke-linecap="round" opacity="0.6"/>`;
    } else {
      frontHair = `
        <path d="M${fl - 2},74 L${fl - 3},90 C${fl + 10},86 ${(100 - w * 0.32).toFixed(1)},80 96,74 Z" fill="${hairHex}" ${SHM}/>
        <path d="M${fr + 2},74 L${fr + 3},90 C${fr - 10},86 ${(100 + w * 0.32).toFixed(1)},80 104,74 Z" fill="${hairHex}" ${SHM}/>`;
    }
  } else if (hs === 'mash') {
    frontHair = !hasCap
      ? `<path d="M${fl - 4},88 C${fl - 6},50 74,38 100,38 C126,38 ${fr + 6},50 ${fr + 4},88 Q100,82 ${fl - 4},88 Z" fill="${hairHex}" ${SHM}/>`
      : `<path d="M${fl - 2},75 L${fl},89 Q100,83 ${fr},89 L${fr + 2},75 Z" fill="${hairHex}" ${SHM}/>`;
  } else if (hs === 'slick-back') {
    if (!hasCap) {
      frontHair = `
        <path d="M${earL},88 L${earL - 3},64 C${earL - 5},42 ${(100 - w * 0.55).toFixed(1)},28 100,29 C${(100 + w * 0.55).toFixed(1)},28 ${earR + 5},42 ${earR + 3},64 L${earR},88 L${earR - 4},74 Q${earR - 8},64 ${(100 + w * 0.45).toFixed(1)},66 Q100,69 ${(100 - w * 0.45).toFixed(1)},66 Q${earL + 8},64 ${earL + 4},74 Z" fill="${hairHex}" ${SHM}/>
        <path d="M100,66 Q100,48 100,34 M${(100 - w * 0.34).toFixed(1)},65 Q${(100 - w * 0.38).toFixed(1)},48 ${(100 - w * 0.24).toFixed(1)},35 M${(100 + w * 0.34).toFixed(1)},65 Q${(100 + w * 0.38).toFixed(1)},48 ${(100 + w * 0.24).toFixed(1)},35 M${(100 - w * 0.64).toFixed(1)},65 Q${(100 - w * 0.68).toFixed(1)},50 ${(100 - w * 0.52).toFixed(1)},40 M${(100 + w * 0.64).toFixed(1)},65 Q${(100 + w * 0.68).toFixed(1)},50 ${(100 + w * 0.52).toFixed(1)},40" fill="none" stroke="${hairStroke}" stroke-width="2.1" stroke-linecap="round" opacity="0.68"/>`;
    } else {
      frontHair = `
        <path d="M${earL - 1},74 L${earL + 5},74 L${earL + 3},89 L${earL - 1},85 Z M${earR + 1},74 L${earR - 5},74 L${earR - 3},89 L${earR + 1},85 Z" fill="${hairHex}" ${SHS}/>`;
    }
  } else {
    // 後ろ髪と別レイヤーの髪型（'long-hair' / 'afro' / 女性全8種）は前髪の縁取りを髪色と同じ色にして継ぎ目の二重線を消す
    const isLayeredHair = hs === 'long-hair' || hs === 'afro' || FEMALE_HAIR_STYLES.includes(hs);
    const frontStrokeAttr = isLayeredHair
      ? `stroke="${hairHex}" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"`
      : SHM;
    frontHair = !hasCap
      ? `<path d="M${fl - 2},84 C${fl - 4},48 74,38 100,38 C126,38 ${fr + 4},48 ${fr + 2},84 C${fr - 6},74 ${fr - 14},74 ${fr - 18},82 C112,72 102,72 96,82 C88,72 78,74 74,82 C${fl + 10},74 ${fl + 4},76 ${fl - 2},84 Z" fill="${hairHex}" ${frontStrokeAttr}/>`
      : `<path d="M${fl},76 C${fl - 1},88 ${fl + 4},92 ${fl + 8},85 C${fl + 14},76 86,76 92,84 C100,75 110,76 116,84 C122,76 ${fr - 12},78 ${fr - 8},86 C${fr - 4},92 ${fr + 1},88 ${fr},76 Z" fill="${hairHex}" ${frontStrokeAttr}/>`;
  }

  if ((wrinkles || ageStage === 'elder') && hs !== 'buzz' && hairHex !== '#cbd5e1' && hairHex !== '#e2e8f0') {
    frontHair += `<path d="M${fl + 2},78 L${fl + 6},87 M${fr - 2},78 L${fr - 6},87" stroke="#cbd5e1" stroke-width="3.2" stroke-linecap="round"/>`;
  }

  // 10. 頭部アクセサリー（ヘアリボン・ハチマキ・アイドルヘッドセット）
  let headAcc = '';
  if (extras.headband && !hasCap) {
    headAcc += `<path d="M${fl - 1},68 Q100,62 ${fr + 1},68 L${fr + 1},77 Q100,71 ${fl - 1},77 Z" fill="#ffffff" ${SM}/>`;
  }
  if (extras.hairRibbon && !hasCap) {
    headAcc += `
      <g transform="translate(${earR - 14}, 54) rotate(20)">
        <path d="M0,0 L-10,-6 L-10,6 Z M0,0 L10,-6 L10,6 Z" fill="#f43f5e" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="0" cy="0" r="3" fill="#fda4af" stroke="${INK}" stroke-width="1.8"/>
      </g>`;
  }
  if (extras.idolHeadset) {
    headAcc += `<path d="M${earL - 2},106 Q${earL + 4},122 92,122" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><circle cx="92" cy="122" r="2.8" fill="${INK}"/>`;
  }

  // 11. 帽子・手ぬぐい・三角巾（v3 の立体クラウン＋ツヤ線）
  let capOverlay = '';
  if (hasCap) {
    const capCol = cap.color || '#e85d22';
    const capInk = cap.ink || autoInk(capCol);
    const letter = sanitizeLetter(cap.letter, 3);
    const fs = letter.length === 1 ? 24 : (letter.length === 2 ? 19 : 14);

    if (cap.style === 'towel') {
      capOverlay = `
        <path d="M${fl - 1},74 C${fl},46 126,40 100,40 C74,40 ${fr},46 ${fr + 1},74 Q100,65 ${fl - 1},74 Z" fill="#f8fafc" ${SM}/>
        <path d="M${fl + 2},68 Q100,61 ${fr - 2},68" fill="none" stroke="#94a3b8" stroke-width="2.4"/>
        <path d="M${fr - 2},65 L${fr + 12},58 L${fr + 9},71 Z" fill="#f8fafc" ${SS}/>`;
    } else if (cap.style === 'kerchief') {
      const kc = cap.color || '#f59e0b';
      capOverlay = `
        <path d="M${fl - 2},74 C${fl + 4},34 ${fr - 4},34 ${fr + 2},74 Q100,63 ${fl - 2},74 Z" fill="${kc}" ${SM}/>
        <path d="M${fl},71 Q100,61 ${fr},71" fill="none" stroke="${shadeHex(kc, -0.18)}" stroke-width="3"/>`;
    } else {
      const natLine = cap.style === 'national'
        ? `<path d="M56,66 Q100,56 144,66" fill="none" stroke="${capInk}" stroke-width="3.6"/>`
        : '';
      const capGoggles = ew === 'cap-goggles'
        ? `<g>
            <line x1="56" y1="58" x2="144" y2="58" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
            <rect x="66" y="48" width="29" height="19" rx="7" fill="#0ea5e9" stroke="${INK}" stroke-width="2.6"/>
            <rect x="105" y="48" width="29" height="19" rx="7" fill="#0ea5e9" stroke="${INK}" stroke-width="2.6"/>
            <line x1="72" y1="52" x2="79" y2="62" stroke="#ffffff" stroke-width="2" opacity="0.75"/>
            <line x1="111" y1="52" x2="118" y2="62" stroke="#ffffff" stroke-width="2" opacity="0.75"/>
          </g>`
        : '';

      capOverlay = `
        <g transform="translate(100, 0) scale(${M.capSx}, 1) translate(-100, 0)">
          <path d="M50,75 Q100,62 152,75 Q138,83 100,80 Q64,82 50,75 Z" fill="#1e293b" ${SM}/>
          <path d="M53,74 C53,36 74,26 100,26 C126,26 147,36 147,74 Z" fill="${capCol}" ${SM}/>
          <path d="M68,40 C76,34 88,32 98,32" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="4.5" stroke-linecap="round"/>
          ${natLine}
          <ellipse cx="100" cy="25" rx="6" ry="3.2" fill="${INK}"/>
          <path d="M50,75 C70,62 130,62 152,75 C132,71 68,71 50,75 Z" fill="${capCol}" ${SM}/>
          ${ew !== 'cap-goggles' ? `<text x="100" y="59" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="${fs}" fill="${capInk}" stroke="${INK}" stroke-width="1.6" paint-order="stroke">${escXml(letter)}</text>` : ''}
          ${capGoggles}
        </g>`;
    }
  }

  // 12. 任意エフェクト（照れハート / 笑顔キラキラ）
  let fxOverlay = '';
  if (showFx) {
    if (expression === 'blush') {
      fxOverlay = `<g class="sparkle" fill="#f43f5e" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">
        <path d="M164,54 C164,48 156,46 154,52 C152,46 144,48 144,54 C144,61 154,67 154,67 C154,67 164,61 164,54 Z"/>
        <path d="M38,44 C38,40 33,39 32,43 C31,39 26,40 26,44 C26,48 32,52 32,52 C32,52 38,48 38,44 Z"/>
      </g>`;
    } else if (expression === 'smile') {
      fxOverlay = `<g class="sparkle" fill="#facc15" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">
        <path d="M26,56 L29,46 L32,56 L42,59 L32,62 L29,72 L26,62 L16,59 Z"/>
        <path d="M168,46 L170,38 L172,46 L180,48 L172,50 L170,58 L168,50 L160,48 Z"/>
      </g>`;
    }
  }

  const head = `${faceBase}${skinDetails}${beardSVG}${eyesSVG}${browsSVG}${mouthSVG}${gumSVG}${eyewearSVG}${frontHair}${headAcc}`;
  return { defs, backHair, head, capOverlay, fxOverlay, metrics: M };
}
