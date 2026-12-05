/**
 * itemSvg.js — 野球マイライフ 小物・バッジ・タイトル盾・行動アイコン SVG ジェネレーター (viewBox: 0 0 64 64)
 *
 * export:
 * - itemSvg(itemId, { color, ink, variant, number })
 * - ITEM_IDS   (コレクション・タイトル・表彰・装備・車・指輪等 37種)
 * - ACTION_IDS (練習・生活の行動アイコン 23種)
 *
 * 引数一覧:
 * @param {string} itemId
 *   [タイトル11種] 'title-battingAvg' | 'title-homeRuns' | 'title-rbi' | 'title-hits' | 'title-steals' |
 *                  'title-obp' | 'title-era' | 'title-wins' | 'title-strikeouts' | 'title-saves' | 'title-holds'
 *   [表彰5種]      'award-mvp' | 'award-rookie' | 'award-bestNine' | 'award-goldenGlove' | 'award-bestPitcher'
 *   [重要小物]     'captain' | 'legendNote' | 'intl-frame' | 'intl-goldMedal' | 'milestoneBall' | 'charityMedal'
 *   [車3種]        'car-domestic' | 'car-luxury' | 'car-supercar'
 *   [道具6種]      'gear-bat' | 'gear-glove' | 'gear-spikes' | 'gear-pitcherGlove' | 'gear-pitcherSpikes' | 'gear-undershirt'
 *   [恋愛・挙式]   'ring-1' | 'ring-2' | 'ring-3' | 'wedding-1' | 'wedding-2' | 'wedding-3'
 *   [練習アイコン12種] 'act-batting' | 'act-slugging' | 'act-baserunning' | 'act-defense' | 'act-weights' |
 *                      'act-pitching' | 'act-longToss' | 'act-roadwork' | 'act-breakingBall' | 'act-newPitch' |
 *                      'act-mental' | 'act-special'
 *   [生活アイコン11種] 'act-rest' | 'act-play' | 'act-mentorMeal' | 'act-trainer' | 'act-date' | 'act-family' |
 *                      'act-gamble' | 'act-clinic' | 'act-care' | 'act-mentorTraining' | 'act-winter'
 * @param {object} [options]
 * @param {string} [options.color]   球団色または行動台座の色（省略時は系統ごとの既定色）
 * @param {string} [options.ink]     文字・ライン色
 * @param {string} [options.variant] 'rounded'（既定） | 'circle'（行動アイコン台座の形）
 * @param {number|string} [options.number] milestoneBall用の数字（100, 1000, 2000 等）
 * @returns {string} 純SVG文字列（背景透過）
 */

import { INK, escXml, sanitizeNumber, shadeHex, autoInk } from './svgCore.js';

export const TITLE_IDS = [
  'title-battingAvg', 'title-homeRuns', 'title-rbi', 'title-hits', 'title-steals', 'title-obp',
  'title-era', 'title-wins', 'title-strikeouts', 'title-saves', 'title-holds',
];

export const AWARD_IDS = [
  'award-mvp', 'award-rookie', 'award-bestNine', 'award-goldenGlove', 'award-bestPitcher',
];

export const ITEM_IDS = [
  ...TITLE_IDS,
  ...AWARD_IDS,
  'captain', 'legendNote', 'intl-frame', 'intl-goldMedal',
  'car-domestic', 'car-luxury', 'car-supercar',
  'gear-bat', 'gear-glove', 'gear-spikes', 'gear-pitcherGlove', 'gear-pitcherSpikes', 'gear-undershirt',
  'milestoneBall',
  'ring-1', 'ring-2', 'ring-3',
  'wedding-1', 'wedding-2', 'wedding-3',
  'charityMedal',
];

export const PRACTICE_ACTION_IDS = [
  'act-batting', 'act-slugging', 'act-baserunning', 'act-defense', 'act-weights',
  'act-pitching', 'act-longToss', 'act-roadwork', 'act-breakingBall', 'act-newPitch',
  'act-mental', 'act-special',
];

export const LIFE_ACTION_IDS = [
  'act-rest', 'act-play', 'act-mentorMeal', 'act-trainer', 'act-date', 'act-family',
  'act-gamble', 'act-clinic', 'act-care', 'act-mentorTraining', 'act-winter',
];

export const ACTION_IDS = [...PRACTICE_ACTION_IDS, ...LIFE_ACTION_IDS];

const SW = 2.6;

/**
 * タイトル11種共通の盾ベース（文字なし・中絵柄で判別）
 */
function titleShield(inner, accent = '#2563eb') {
  return `
    <path d="M12 10 L32 5 L52 10 L50 35 C49 47, 40 55, 32 59 C24 55, 15 47, 14 35 Z"
      fill="#facc15" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M16 14 L32 10 L48 14 L46.5 34 C45.5 44, 38 50, 32 53.5 C26 50, 18.5 44, 17.5 34 Z"
      fill="${accent}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    ${inner}`;
}

function miniBall(x, y, r = 6.5) {
  return `
    <circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
    <path d="M${x - r * 0.45} ${y - r * 0.5} Q${x - r * 0.1} ${y} ${x - r * 0.45} ${y + r * 0.5} M${x + r * 0.45} ${y - r * 0.5} Q${x + r * 0.1} ${y} ${x + r * 0.45} ${y + r * 0.5}"
      fill="none" stroke="#ef4444" stroke-width="1.5" stroke-linecap="round"/>`;
}

function actionBase(bg, variant, inner) {
  const dark = shadeHex(bg, -0.2);
  const shape = variant === 'circle'
    ? `<circle cx="32" cy="32" r="28" fill="${bg}" stroke="${INK}" stroke-width="${SW}"/>
       <path d="M10 44 A24 24 0 0 0 54 44" fill="none" stroke="${dark}" stroke-width="4" opacity="0.45"/>`
    : `<rect x="4" y="4" width="56" height="56" rx="14" fill="${bg}" stroke="${INK}" stroke-width="${SW}"/>
       <path d="M8 46 Q32 56 56 46 L56 50 Q56 58 48 58 L16 58 Q8 58 8 50 Z" fill="${dark}" opacity="0.35"/>`;
  return `${shape}${inner}`;
}

function renderItemBody(itemId, { color, ink, variant, number }) {
  const c = color || '#ea580c';
  const iColor = ink || autoInk(c);
  const cDark = shadeHex(c, -0.22);

  // ==================== E1. タイトル11種 ====================
  if (itemId === 'title-battingAvg') {
    return titleShield(`
      <path d="M22 44 L42 20" stroke="#fde68a" stroke-width="5" stroke-linecap="round"/>
      <path d="M22 44 L42 20" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
      ${miniBall(25, 25, 6)}
      <path d="M25 14 L29 19 L32 14 L35 19 L39 14 L38 20 L26 20 Z" fill="#facc15" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`, '#dc2626');
  }
  if (itemId === 'title-homeRuns') {
    return titleShield(`
      <path d="M18 42 Q30 18 44 22" fill="none" stroke="#fef08a" stroke-width="3" stroke-dasharray="3 2" stroke-linecap="round"/>
      <line x1="18" y1="43" x2="46" y2="43" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      ${miniBall(41, 22, 6.5)}
      <path d="M25 36 C25 28, 34 28, 31 38" fill="#fb923c" stroke="${INK}" stroke-width="1.5"/>`, '#ea580c');
  }
  if (itemId === 'title-rbi') {
    return titleShield(`
      <polygon points="24,25 40,25 40,36 32,44 24,36" fill="#ffffff" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M32 15 L34 21 L40 22 L35 26 L36 31 L32 28 L28 31 L29 26 L24 22 L30 21 Z" fill="#facc15" stroke="${INK}" stroke-width="1.6"/>`, '#b91c1c');
  }
  if (itemId === 'title-hits') {
    return titleShield(`
      <line x1="19" y1="26" x2="31" y2="26" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="18" y1="34" x2="30" y2="34" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="20" y1="41" x2="31" y2="41" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
      ${miniBall(37, 33, 8)}`, '#e11d48');
  }
  if (itemId === 'title-steals') {
    return titleShield(`
      <rect x="26" y="34" width="14" height="14" rx="2" transform="rotate(45 33 41)" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
      <polygon points="34,15 24,30 32,30 28,42 41,26 33,26" fill="#fde047" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`, '#16a34a');
  }
  if (itemId === 'title-obp') {
    return titleShield(`
      <path d="M19 32 Q32 20 45 32 Q32 44 19 32 Z" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="32" cy="32" r="5.5" fill="#0ea5e9" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="32" cy="32" r="2.2" fill="${INK}"/>`, '#0284c7');
  }
  if (itemId === 'title-era') {
    return titleShield(`
      <path d="M23 20 L32 17 L41 20 L40 34 C39 40, 35 44, 32 46 C29 44, 25 40, 24 34 Z" fill="#e0f2fe" stroke="${INK}" stroke-width="2"/>
      ${miniBall(32, 31, 6)}`, '#1d4ed8');
  }
  if (itemId === 'title-wins') {
    return titleShield(`
      <path d="M22 39 C19 31, 21 23, 26 19 M42 39 C45 31, 43 23, 38 19" fill="none" stroke="#fde047" stroke-width="3.2" stroke-linecap="round"/>
      ${miniBall(32, 29, 7.5)}
      <path d="M26 42 L32 46 L38 42" fill="none" stroke="#fde047" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`, '#2563eb');
  }
  if (itemId === 'title-strikeouts') {
    return titleShield(`
      <path d="M21 21 L43 29 M21 31 L43 39" stroke="#fde047" stroke-width="3.2" stroke-linecap="round"/>
      ${miniBall(32, 31, 7.5)}
      <path d="M26 44 L32 39 L38 44" fill="none" stroke="#fb923c" stroke-width="3" stroke-linecap="round"/>`, '#4f46e5');
  }
  if (itemId === 'title-saves') {
    return titleShield(`
      <path d="M25 28 v-4 a7 7 0 0 1 14 0 v4" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
      <rect x="22" y="28" width="20" height="16" rx="4" fill="#fef08a" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="36" r="2.8" fill="${INK}"/>`, '#0f766e');
  }
  if (itemId === 'title-holds') {
    return titleShield(`
      <path d="M20 35 C24 27, 30 27, 32 31 C34 27, 40 27, 44 35" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
      ${miniBall(32, 24, 6.5)}
      <rect x="24" y="38" width="16" height="5" rx="2.5" fill="#fde047" stroke="${INK}" stroke-width="1.6"/>`, '#0891b2');
  }

  // ==================== E2. 表彰5種 ====================
  if (itemId === 'award-mvp') {
    return `
      <path d="M16 14 h32 v12 c0 11-7 18-16 18 s-16-7-16-18 z" fill="#facc15" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M16 18 c-8 0-8 12 0 14 M48 18 c8 0 8 12 0 14" fill="none" stroke="#eab308" stroke-width="4" stroke-linecap="round"/>
      <rect x="28" y="44" width="8" height="8" fill="#eab308" stroke="${INK}" stroke-width="2.2"/>
      <rect x="18" y="51" width="28" height="8" rx="3" fill="#78350f" stroke="${INK}" stroke-width="${SW}"/>
      <polygon points="32,19 34.5,25 41,25 36,29 38,35 32,31.5 26,35 28,29 23,25 29.5,25" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>`;
  }
  if (itemId === 'award-rookie') {
    return `
      <polygon points="22,40 16,58 26,53 30,58 32,44" fill="#2563eb" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="42,40 48,58 38,53 34,58 32,44" fill="#3b82f6" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="32" cy="27" r="19" fill="#fde047" stroke="${INK}" stroke-width="${SW}"/>
      <circle cx="32" cy="27" r="14" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>
      <path d="M32 35 V23 M32 26 C26 26, 24 20, 29 18 C32 20, 32 24, 32 26 Z M32 24 C38 24, 40 18, 35 16 C32 18, 32 22, 32 24 Z" fill="#22c55e" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  }
  if (itemId === 'award-bestNine') {
    return `
      <polygon points="32,6 56,22 47,54 17,54 8,22" fill="#facc15" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <polygon points="32,13 48,25 42,48 22,48 16,25" fill="#1e3a8a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <rect x="25" y="25" width="14" height="14" rx="2" transform="rotate(45 32 32)" fill="#fde047" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="32" r="3" fill="#ffffff"/>`;
  }
  if (itemId === 'award-goldenGlove') {
    return `
      <path d="M18 44 C12 34, 14 16, 22 14 C25 13, 27 20, 27 22 C28 14, 32 10, 36 12 C38 14, 38 22, 38 22 C41 14, 46 14, 48 18 C50 22, 46 28, 46 28 C52 24, 54 32, 49 40 C44 48, 38 54, 28 54 C22 54, 20 48, 18 44 Z"
        fill="#facc15" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M24 38 Q34 30 43 38" fill="none" stroke="#b45309" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="34" cy="36" r="5" fill="#fef08a" stroke="${INK}" stroke-width="2"/>`;
  }
  if (itemId === 'award-bestPitcher') {
    return `
      <path d="M20 12 h24 l-3 22 c-1 6-5 10-9 10 s-8-4-9-10 z" fill="#38bdf8" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <rect x="28" y="44" width="8" height="7" fill="#facc15" stroke="${INK}" stroke-width="2"/>
      <rect x="18" y="51" width="28" height="8" rx="3" fill="#1e293b" stroke="${INK}" stroke-width="${SW}"/>
      ${miniBall(32, 24, 7.5)}`;
  }

  // ==================== E3. キャプテン・ノート・国際・記念・寄付 ====================
  if (itemId === 'captain') {
    return `
      <circle cx="32" cy="32" r="25" fill="${c}" stroke="${INK}" stroke-width="3"/>
      <circle cx="32" cy="32" r="20" fill="none" stroke="${iColor}" stroke-width="2" stroke-dasharray="4 3"/>
      <text x="32" y="43" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="32" font-weight="900" fill="${iColor}">C</text>`;
  }
  if (itemId === 'legendNote') {
    return `
      <g class="sparkle">
        <circle cx="32" cy="32" r="26" fill="#fef08a" opacity="0.45"/>
        <path d="M52 10 L54 14 L58 16 L54 18 L52 22 L50 18 L46 16 L50 14 Z" fill="#facc15" stroke="${INK}" stroke-width="1.4"/>
      </g>
      <rect x="14" y="10" width="36" height="44" rx="4" fill="#d9b98b" stroke="${INK}" stroke-width="${SW}"/>
      <rect x="14" y="10" width="8" height="44" rx="2" fill="#8b5a2b" stroke="${INK}" stroke-width="2.2"/>
      <line x1="14" y1="19" x2="22" y2="19" stroke="#fef3c7" stroke-width="2.4"/>
      <line x1="14" y1="32" x2="22" y2="32" stroke="#fef3c7" stroke-width="2.4"/>
      <line x1="14" y1="45" x2="22" y2="45" stroke="#fef3c7" stroke-width="2.4"/>
      <rect x="28" y="17" width="15" height="22" rx="2" fill="#fef9c3" stroke="${INK}" stroke-width="2"/>
      <line x1="35" y1="21" x2="35" y2="35" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (itemId === 'intl-frame') {
    return `
      <rect x="8" y="8" width="48" height="48" rx="5" fill="#78350f" stroke="${INK}" stroke-width="${SW}"/>
      <rect x="13" y="13" width="38" height="38" rx="2" fill="#f1f5f9" stroke="${INK}" stroke-width="2"/>
      <path d="M22 20 L27 18 L37 18 L42 20 L46 27 L41 30 L39 27 L39 45 L25 45 L25 27 L23 30 L18 27 Z" fill="${c}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M25 28 L32 34 L39 28" fill="none" stroke="${iColor}" stroke-width="3"/>`;
  }
  if (itemId === 'intl-goldMedal') {
    return `
      <path d="M18 6 L28 30 L36 30 L46 6 L38 6 L32 21 L26 6 Z" fill="${c}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="32" cy="40" r="17" fill="#facc15" stroke="${INK}" stroke-width="${SW}"/>
      <circle cx="32" cy="40" r="12" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>
      <polygon points="32,31 34.5,37 41,37 36,41 38,47 32,43.5 26,47 28,41 23,37 29.5,37" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>`;
  }
  if (itemId === 'milestoneBall') {
    const num = sanitizeNumber(number ?? '1000', 5) || '100';
    const fs = num.length <= 3 ? 13 : (num.length === 4 ? 10.5 : 8.5);
    return `
      <path d="M18 54 L23 44 L41 44 L46 54 Z" fill="#78350f" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="32" cy="27" r="20" fill="#ffffff" stroke="${INK}" stroke-width="${SW}"/>
      <path d="M18 14 Q24 27 18 40 M46 14 Q40 27 46 40" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-dasharray="3 2" stroke-linecap="round"/>
      <text x="32" y="31.5" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="${fs}" font-weight="900" fill="${INK}">${escXml(num)}</text>`;
  }
  if (itemId === 'charityMedal') {
    return `
      <path d="M22 8 L28 28 L36 28 L42 8 Z" fill="#16a34a" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="32" cy="40" r="17" fill="#fde047" stroke="${INK}" stroke-width="${SW}"/>
      <path d="M32 48 C24 42, 22 36, 26 33 C28.5 31, 31 33, 32 35 C33 33, 35.5 31, 38 33 C42 36, 40 42, 32 48 Z" fill="#f43f5e" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  }

  // ==================== E4. 車3種（横向き） ====================
  if (itemId === 'car-domestic') {
    return `
      <path d="M10 42 L12 31 L20 22 L40 22 L48 31 L54 34 L54 44 L10 44 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M22 25 L38 25 L43 31 L18 31 Z" fill="#bae6fd" stroke="${INK}" stroke-width="2"/>
      <circle cx="20" cy="45" r="7" fill="#334155" stroke="${INK}" stroke-width="2.4"/><circle cx="20" cy="45" r="2.8" fill="#cbd5e1"/>
      <circle cx="44" cy="45" r="7" fill="#334155" stroke="${INK}" stroke-width="2.4"/><circle cx="44" cy="45" r="2.8" fill="#cbd5e1"/>`;
  }
  if (itemId === 'car-luxury') {
    return `
      <path d="M6 43 L9 32 L21 23 L42 23 L52 32 L58 34 L58 44 L6 44 Z" fill="#1e293b" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M23 26 L40 26 L47 32 L17 32 Z" fill="#93c5fd" stroke="${INK}" stroke-width="2"/>
      <line x1="14" y1="37" x2="50" y2="37" stroke="#facc15" stroke-width="2.2"/>
      <circle cx="18" cy="45" r="7" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/><circle cx="18" cy="45" r="3" fill="#facc15"/>
      <circle cx="46" cy="45" r="7" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/><circle cx="46" cy="45" r="3" fill="#facc15"/>`;
  }
  if (itemId === 'car-supercar') {
    return `
      <path d="M6 34 L12 34 L10 27 L5 27 Z" fill="${cDark}" stroke="${INK}" stroke-width="2"/>
      <path d="M6 44 L10 34 L24 27 L42 27 L58 36 L59 44 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M25 30 L40 30 L47 35 L21 35 Z" fill="#0f172a" stroke="${INK}" stroke-width="2"/>
      <circle cx="18" cy="45" r="7.5" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/><circle cx="18" cy="45" r="3.2" fill="#e2e8f0"/>
      <circle cx="47" cy="45" r="7.5" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/><circle cx="47" cy="45" r="3.2" fill="#e2e8f0"/>
      <path class="sparkle" d="M51 14 L53 19 L58 21 L53 23 L51 28 L49 23 L44 21 L49 19 Z" fill="#facc15" stroke="${INK}" stroke-width="1.4"/>`;
  }

  // ==================== E5. 道具6種 ====================
  if (itemId === 'gear-bat') {
    return `
      <g transform="translate(32,32) rotate(45)">
        <path d="M-5 -24 C-6 -10, -4 6, -3 18 L-6 22 L6 22 L3 18 C4 6, 6 -10, 5 -24 C3 -27, -3 -27, -5 -24 Z" fill="#d97706" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
        <rect x="-3.5" y="10" width="7" height="10" fill="#1e293b"/>
      </g>`;
  }
  if (itemId === 'gear-glove' || itemId === 'gear-pitcherGlove') {
    const gf = itemId === 'gear-pitcherGlove' ? c : '#b45309';
    return `
      <path d="M18 46 C12 34, 15 16, 23 14 C27 13, 28 21, 28 21 C30 12, 36 10, 39 14 C40 16, 39 22, 39 22 C43 14, 48 16, 49 21 C51 26, 47 32, 47 32 C53 30, 53 39, 47 45 C42 51, 35 55, 26 54 C21 53, 19 49, 18 46 Z"
        fill="${gf}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      ${itemId === 'gear-pitcherGlove'
        ? `<rect x="26" y="25" width="14" height="14" rx="3" fill="${shadeHex(gf, -0.2)}" stroke="${INK}" stroke-width="2"/>`
        : `<path d="M26 30 L40 30 M27 36 L39 36 M33 25 L33 40" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`}`;
  }
  if (itemId === 'gear-spikes' || itemId === 'gear-pitcherSpikes') {
    const sf = itemId === 'gear-pitcherSpikes' ? c : '#1e293b';
    return `
      <path d="M10 44 L13 24 L24 24 L31 32 L50 36 C55 37, 56 42, 54 45 L10 45 Z" fill="${sf}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <line x1="25" y1="31" x2="34" y2="35" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
      ${itemId === 'gear-pitcherSpikes' ? `<path d="M46 35 C53 36, 56 41, 54 45 L44 45 Z" fill="${iColor}" stroke="${INK}" stroke-width="2"/>` : ''}
      <polygon points="15,45 18,52 21,45" fill="#cbd5e1" stroke="${INK}" stroke-width="1.6"/>
      <polygon points="30,45 33,52 36,45" fill="#cbd5e1" stroke="${INK}" stroke-width="1.6"/>
      <polygon points="44,45 47,52 50,45" fill="#cbd5e1" stroke="${INK}" stroke-width="1.6"/>`;
  }
  if (itemId === 'gear-undershirt') {
    return `
      <path d="M22 14 L26 11 L38 11 L42 14 L56 26 L51 35 L43 29 L43 54 L21 54 L21 29 L13 35 L8 26 Z"
        fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M26 12 Q32 18 38 12" fill="none" stroke="${iColor}" stroke-width="2.8"/>`;
  }

  // ==================== E6. 指輪3段階 & 結婚式3段階 ====================
  if (itemId === 'ring-1' || itemId === 'ring-2' || itemId === 'ring-3') {
    const tier = itemId === 'ring-1' ? 1 : (itemId === 'ring-2' ? 2 : 3);
    const bandColor = tier === 1 ? '#cbd5e1' : (tier === 2 ? '#facc15' : '#e2e8f0');
    const gemR = tier === 1 ? 6 : (tier === 2 ? 9 : 13);
    return `
      <circle cx="32" cy="40" r="16" fill="none" stroke="${INK}" stroke-width="8"/>
      <circle cx="32" cy="40" r="16" fill="none" stroke="${bandColor}" stroke-width="4.2"/>
      <polygon points="32,${24 - gemR} ${32 + gemR * 0.85},${24 - gemR * 0.2} 32,${24 + gemR * 0.55} ${32 - gemR * 0.85},${24 - gemR * 0.2}"
        fill="#38bdf8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      ${tier === 3 ? `<path class="sparkle" d="M50 10 L52 14 L56 16 L52 18 L50 22 L48 18 L44 16 L48 14 Z" fill="#fef08a" stroke="${INK}" stroke-width="1.4"/>` : ''}`;
  }
  if (itemId === 'wedding-1') {
    return `
      <path d="M32 56 L32 30" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="24" cy="42" rx="7" ry="4" transform="rotate(-25 24 42)" fill="#22c55e" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="24" r="12" fill="#f43f5e" stroke="${INK}" stroke-width="${SW}"/>
      <path d="M27 24 Q32 18 37 24 Q32 29 27 24" fill="none" stroke="#fda4af" stroke-width="2.2"/>`;
  }
  if (itemId === 'wedding-2') {
    return `
      <polygon points="20,34 44,34 32,57" fill="#fef3c7" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <circle cx="22" cy="26" r="9" fill="#fb7185" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="42" cy="26" r="9" fill="#f9a8d4" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="32" cy="20" r="10" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="32" cy="30" r="8" fill="#fde047" stroke="${INK}" stroke-width="2.2"/>`;
  }
  if (itemId === 'wedding-3') {
    return `
      <path d="M12 56 V28 A20 20 0 0 1 52 28 V56" fill="none" stroke="#22c55e" stroke-width="8" stroke-linecap="round"/>
      <path d="M12 56 V28 A20 20 0 0 1 52 28 V56" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="16" cy="24" r="6" fill="#fb7185" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="12" r="7" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
      <circle cx="48" cy="24" r="6" fill="#f9a8d4" stroke="${INK}" stroke-width="2"/>
      <circle cx="24" cy="15" r="5" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="40" cy="15" r="5" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>`;
  }

  // ==================== F. 練習・行動アイコン23種 ====================
  const isPractice = PRACTICE_ACTION_IDS.includes(itemId);
  const actBg = color || (itemId === 'act-gamble' ? '#d97706' : (isPractice ? '#2563eb' : '#16a34a'));
  const v = variant === 'circle' ? 'circle' : 'rounded';

  if (itemId === 'act-batting') {
    return actionBase(actBg, v, `
      <path d="M16 48 L46 18" stroke="#fde68a" stroke-width="7" stroke-linecap="round"/>
      <path d="M16 48 L46 18" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
      ${miniBall(23, 23, 7.5)}`);
  }
  if (itemId === 'act-slugging') {
    return actionBase(actBg, v, `
      <path d="M14 48 L36 32" stroke="#f59e0b" stroke-width="7" stroke-linecap="round"/>
      <path d="M22 36 Q34 12 50 18" fill="none" stroke="#fef08a" stroke-width="3" stroke-dasharray="4 3" stroke-linecap="round"/>
      ${miniBall(48, 19, 6.5)}`);
  }
  if (itemId === 'act-baserunning') {
    return actionBase(actBg, v, `
      <rect x="34" y="34" width="14" height="14" rx="2" transform="rotate(45 41 41)" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
      <path d="M14 32 L26 32 L34 38 L14 38 Z" fill="#facc15" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="12" y1="22" x2="26" y2="22" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
      <line x1="16" y1="16" x2="32" y2="16" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>`);
  }
  if (itemId === 'act-defense') {
    return actionBase(actBg, v, `
      <path d="M15 44 C12 34, 16 20, 24 20 C29 20, 32 25, 34 25 C39 25, 42 32, 38 40 C34 46, 20 48, 15 44 Z" fill="#d97706" stroke="${INK}" stroke-width="2.4"/>
      <path d="M36 46 Q43 38 49 46" fill="none" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
      ${miniBall(46, 36, 6.5)}`);
  }
  if (itemId === 'act-weights') {
    return actionBase(actBg, v, `
      <line x1="16" y1="32" x2="48" y2="32" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
      <rect x="11" y="20" width="9" height="24" rx="3" fill="#1e293b" stroke="#ffffff" stroke-width="1.8"/>
      <rect x="44" y="20" width="9" height="24" rx="3" fill="#1e293b" stroke="#ffffff" stroke-width="1.8"/>`);
  }
  if (itemId === 'act-pitching') {
    return actionBase(actBg, v, `
      <circle cx="40" cy="36" r="14" fill="#b45309" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="40" cy="36" r="7" fill="#78350f"/>
      ${miniBall(22, 23, 8.5)}`);
  }
  if (itemId === 'act-longToss') {
    return actionBase(actBg, v, `
      <path d="M14 42 Q32 8 50 38" fill="none" stroke="#fef08a" stroke-width="3" stroke-dasharray="4 3" stroke-linecap="round"/>
      ${miniBall(48, 22, 6.5)}
      <circle cx="24" cy="44" r="9" fill="#38bdf8" stroke="${INK}" stroke-width="2.2"/>`);
  }
  if (itemId === 'act-roadwork') {
    return actionBase(actBg, v, `
      <polygon points="24,34 40,34 52,54 12,54" fill="#334155" stroke="${INK}" stroke-width="2"/>
      <line x1="32" y1="36" x2="32" y2="52" stroke="#fef08a" stroke-width="2.6" stroke-dasharray="4 3"/>
      <path d="M18 32 L22 20 L31 20 L36 27 L48 29 L48 34 L18 34 Z" fill="#f97316" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`);
  }
  if (itemId === 'act-breakingBall') {
    return actionBase(actBg, v, `
      <path d="M16 48 C16 24, 30 16, 46 22" fill="none" stroke="#fef08a" stroke-width="4" stroke-linecap="round"/>
      <polygon points="50,24 41,16 40,27" fill="#fef08a"/>
      ${miniBall(20, 44, 7.5)}`);
  }
  if (itemId === 'act-newPitch') {
    return actionBase(actBg, v, `
      <circle cx="32" cy="32" r="18" fill="#fef08a" opacity="0.35" class="sparkle"/>
      ${miniBall(32, 34, 14)}
      <text x="32" y="39" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="18" font-weight="900" fill="${INK}">?</text>`);
  }
  if (itemId === 'act-mental') {
    return actionBase(actBg, v, `
      <path d="M32 14 C24 24, 20 32, 24 40 C27 46, 37 46, 40 40 C44 32, 40 24, 32 14 Z" fill="#fb923c" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M32 24 C28 30, 28 38, 32 41 C36 38, 36 30, 32 24 Z" fill="#fef08a"/>
      <path d="M18 50 Q32 45 46 50" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>`);
  }
  if (itemId === 'act-special') {
    return actionBase(actBg, v, `
      <path d="M15 49 L49 15" stroke="#fde68a" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="34" cy="34" r="12" fill="#b45309" stroke="${INK}" stroke-width="2.4"/>
      <path d="M48 36 C52 42, 52 48, 47 48 C42 48, 42 42, 48 36 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2"/>`);
  }
  if (itemId === 'act-rest') {
    return actionBase(actBg, v, `
      <rect x="12" y="32" width="38" height="18" rx="9" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
      <path d="M18 37 Q31 41 44 37" fill="none" stroke="#cbd5e1" stroke-width="2.4" stroke-linecap="round"/>
      <text x="44" y="25" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="16" font-weight="900" fill="#fef08a">Z</text>
      <text x="33" y="29" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="900" fill="#fef08a">Z</text>`);
  }
  if (itemId === 'act-play') {
    return actionBase(actBg, v, `
      <rect x="14" y="24" width="12" height="26" fill="#0f172a" stroke="${INK}" stroke-width="2"/>
      <rect x="18" y="28" width="4" height="4" fill="#fef08a"/><rect x="18" y="36" width="4" height="4" fill="#fef08a"/>
      <rect x="28" y="26" width="22" height="24" rx="3" fill="#f43f5e" stroke="${INK}" stroke-width="2.4"/>
      <path d="M33 26 v-4 a6 6 0 0 1 12 0 v4" fill="none" stroke="#ffffff" stroke-width="2.6"/>`);
  }
  if (itemId === 'act-mentorMeal') {
    return actionBase(actBg, v, `
      <path class="steam" d="M24 22 Q22 16 26 12 M34 22 Q32 16 36 12 M43 22 Q41 16 45 12" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M14 31 h36 c0 12-8 19-18 19 s-18-7-18-19 z" fill="#ef4444" stroke="${INK}" stroke-width="2.4"/>
      <rect x="24" y="50" width="16" height="4" rx="1.5" fill="#b91c1c" stroke="${INK}" stroke-width="2"/>
      <line x1="20" y1="26" x2="52" y2="21" stroke="#fde68a" stroke-width="2.8" stroke-linecap="round"/>`);
  }
  if (itemId === 'act-trainer') {
    return actionBase(actBg, v, `
      <rect x="28" y="14" width="22" height="34" rx="3" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/>
      <rect x="34" y="11" width="10" height="5" rx="2" fill="#64748b" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="24" cy="36" r="12" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
      <line x1="24" y1="36" x2="24" y2="29" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="24" y1="36" x2="30" y2="36" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"/>`);
  }
  if (itemId === 'act-date') {
    return actionBase(actBg, v, `
      <path d="M32 30 C23 23, 21 15, 26 12 C29 10, 31 13, 32 15 C33 13, 35 10, 38 12 C43 15, 41 23, 32 30 Z" fill="#fb7185" stroke="${INK}" stroke-width="2.2"/>
      <rect x="14" y="34" width="14" height="14" rx="3" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
      <rect x="36" y="34" width="14" height="14" rx="3" fill="#fef3c7" stroke="${INK}" stroke-width="2.2"/>`);
  }
  if (itemId === 'act-family') {
    return actionBase(actBg, v, `
      <polygon points="14,30 32,14 50,30" fill="#f97316" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="18" y="30" width="28" height="20" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="26" cy="39" r="3.5" fill="${INK}"/><circle cx="38" cy="39" r="3.5" fill="${INK}"/>
      <path d="M22 49 L26 43 L32 45 L38 43 L42 49" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`);
  }
  if (itemId === 'act-gamble') {
    return actionBase(actBg, v, `
      <rect x="12" y="16" width="26" height="32" rx="3" fill="#fef9c3" stroke="${INK}" stroke-width="2.4"/>
      <line x1="17" y1="24" x2="33" y2="24" stroke="${INK}" stroke-width="2.4"/>
      <line x1="17" y1="31" x2="29" y2="31" stroke="#64748b" stroke-width="2.2"/>
      <circle cx="43" cy="40" r="11" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>
      <text x="43" y="45" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="900" fill="${INK}">$</text>`);
  }
  if (itemId === 'act-clinic') {
    return actionBase(actBg, v, `
      <circle cx="24" cy="34" r="13" fill="#b45309" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="44" cy="40" r="9" fill="#f59e0b" stroke="${INK}" stroke-width="2.2"/>
      ${miniBall(40, 20, 6)}`);
  }
  if (itemId === 'act-care') {
    return actionBase(actBg, v, `
      <rect x="15" y="18" width="34" height="28" rx="6" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
      <path d="M32 24 v16 M24 32 h16" stroke="#0ea5e9" stroke-width="5" stroke-linecap="round"/>`);
  }
  if (itemId === 'act-mentorTraining') {
    return actionBase(actBg, v, `
      <path d="M12 32 L15 20 L23 20 L28 26 L40 28 L40 33 L12 33 Z" fill="#ffffff" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M22 48 L25 36 L33 36 L38 42 L50 44 L50 49 L22 49 Z" fill="#facc15" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`);
  }
  if (itemId === 'act-winter') {
    return actionBase(actBg, v, `
      <path d="M24 50 Q26 36 29 24" fill="none" stroke="#92400e" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M29 24 Q18 16 14 24 M29 24 Q24 12 32 14 M29 24 Q40 14 44 22" fill="none" stroke="#86efac" stroke-width="4" stroke-linecap="round"/>
      ${miniBall(44, 41, 8)}`);
  }

  // フォールバック：シンプル野球ボール
  return miniBall(32, 32, 22);
}

/**
 * 小物・バッジ・タイトル・行動アイコン SVG を生成する
 */
export function itemSvg(itemId = 'award-mvp', options = {}) {
  const inner = renderItemBody(itemId, options);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img">
  ${inner}
</svg>`;
}
