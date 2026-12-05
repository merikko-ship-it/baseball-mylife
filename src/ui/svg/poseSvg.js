/**
 * poseSvg.js — 野球マイライフ 主人公の上半身ポーズ SVG ジェネレーター (v3顔パーツ完全共有 / viewBox: 0 0 240 240)
 *
 * export:
 * - poseSvg(poseId, { look, color, ink, letter, number, expression, outfit })
 * - renderProtagonistPose(poseId, opts)  // 既存互換エイリアス
 * - POSE_IDS (全14種)
 *
 * poseId 一覧:
 * - 拡張必須8種: 'draftPress' | 'retire' | 'captain' | 'nationalTeam' | 'awaken' | 'training' | 'wedding' | 'down'
 * - 定番互換6種: 'standing' | 'batting' | 'pitching' | 'homerun' | 'suit' | 'blush'
 */

import {
  INK, uid, escXml, sanitizeLetter, sanitizeNumber,
  shadeHex, autoInk, normalizeLook, resolveExpression, renderHeadV3,
} from './svgCore.js';

export const POSE_IDS = [
  'draftPress', 'retire', 'captain', 'nationalTeam', 'awaken', 'training', 'wedding', 'down',
  'standing', 'batting', 'pitching', 'homerun', 'suit', 'blush',
];

function renderHeldCap(x, y, rot, color, ink, letter) {
  const cDark = shadeHex(color, -0.2);
  const safeL = sanitizeLetter(letter, 3);
  const fs = safeL.length === 1 ? 13 : (safeL.length === 2 ? 10 : 8);
  return `<g transform="translate(${x},${y}) rotate(${rot})">
    <path d="M-24 6 C-24 -16, 24 -16, 24 6 Z" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-28 6 Q0 -2 28 6 Q0 12 -28 6 Z" fill="${cDark}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <text x="0" y="-2" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="${fs}" font-weight="900" fill="${ink}">${escXml(safeL)}</text>
  </g>`;
}

function renderUniformTorso(cx, topY, sh, color, ink, cDark, number, extra = '') {
  const safeNum = sanitizeNumber(number, 3);
  return `
    <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 14} C${cx - sh + 10} ${topY}, ${cx - 20} ${topY - 4}, ${cx - 12} ${topY - 2}
      L${cx + 12} ${topY - 2} C${cx + 20} ${topY - 4}, ${cx + sh - 10} ${topY}, ${cx + sh - 6} ${topY + 14} L${cx + sh} 238 Z"
      fill="${color}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M${cx - 15} ${topY - 2} Q${cx} ${topY + 16} ${cx + 15} ${topY - 2} Z" fill="#1e293b" stroke="${INK}" stroke-width="2.8"/>
    <path d="M${cx - 17} ${topY} Q${cx} ${topY + 24} ${cx} 238 M${cx + 17} ${topY} Q${cx} ${topY + 24} ${cx} 238"
      fill="none" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${topY + 40}" r="2.2" fill="${INK}"/>
    ${safeNum ? `<text x="${cx + 24}" y="${topY + 46}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="16" font-weight="900" fill="${ink}">${escXml(safeNum)}</text>` : ''}
    ${extra}`;
}

/**
 * 主人公の上半身ポーズ SVG (viewBox 0 0 240 240・背景透過)
 */
export function poseSvg(poseId = 'draftPress', options = {}) {
  const {
    look: rawLook = {},
    color = '#e85d22',
    ink = autoInk(color),
    letter = 'P',
    number = '1',
    expression: optExpr,
    outfit: optOutfit = '',
  } = options;

  const alias = { batter: 'batting', pitcher: 'pitching', casual: 'standing' };
  const resolvedId = alias[poseId] || poseId;
  const pid = POSE_IDS.includes(resolvedId) ? resolvedId : 'draftPress';
  const look = normalizeLook(rawLook, rawLook.seed ?? 101);
  const isFemale = look.gender === 'female';
  const skin = look.skin.base;
  const cDark = shadeHex(color, -0.22);
  const safeLetter = sanitizeLetter(letter, 3);
  const safeNum = sanitizeNumber(number, 3);
  const sw = 3.2;

  const defaultExprMap = {
    draftPress: 'smile', retire: 'smile', captain: 'serious', nationalTeam: 'serious',
    awaken: 'serious', training: 'angry', wedding: 'smile', down: 'sad',
    standing: 'normal', batting: 'serious', pitching: 'serious', homerun: 'smile',
    suit: 'smile', blush: 'blush',
  };
  const expr = optExpr ? resolveExpression(optExpr) : (defaultExprMap[pid] || look.expression || 'normal');
  const isCasualStanding = pid === 'standing' && (optOutfit === 'casual' || poseId === 'casual');

  let sh = isFemale ? 44 : 50;
  if (look.bodyType === 'slim') sh -= 5;
  else if (look.bodyType === 'muscular') sh += 5;
  else if (look.bodyType === 'chubby') sh += 10;

  let cap = { color, ink, letter: safeLetter, style: 'baseball' };
  if (['draftPress', 'suit', 'wedding', 'blush'].includes(pid) || isCasualStanding) {
    cap = null;
  } else if (pid === 'retire') {
    cap = null;
  } else if (pid === 'nationalTeam') {
    cap = { color, ink, letter: safeLetter, style: 'national' };
  } else if (pid === 'training') {
    cap = { color: '#f8fafc', ink: INK, letter: '', style: 'towel' };
  }

  // v3顔コアをそのまま利用（基準x=100, y=97 -> ポーズ座標x=120, y≈82へ平行移動＆0.88倍）
  const headParts = renderHeadV3({
    gender: look.gender,
    bodyType: look.bodyType,
    skin: look.skin,
    hairStyle: look.hairStyle,
    hairColor: look.hairColor,
    eyes: look.eyes,
    brows: look.brows,
    eyewear: look.eyewear,
    beard: look.beard,
    expression: expr,
    ageStage: look.age >= 36 ? 'elder' : 'adult',
    wrinkles: look.age >= 35,
    cap,
    extras: look.extras,
    showFx: pid === 'blush',
    openNeck: pid === 'wedding' && isFemale,
  });

  const cx = 120;
  const headDx = 32;
  const headDy = pid === 'down' ? 18 : (pid === 'retire' ? 6 : -2);
  const headRot = pid === 'down' ? 10 : (pid === 'retire' ? 9 : 0);
  const headTf = headRot !== 0
    ? `translate(${cx},124) rotate(${headRot}) translate(${-cx},-124) translate(${headDx},${headDy}) scale(0.88)`
    : `translate(${headDx},${headDy}) scale(0.88)`;

  const topY = pid === 'down' ? 148 : (pid === 'retire' ? 136 : 132);

  let bgAura = '';
  let bodySvg = '';
  let fgProps = '';

  if (pid === 'draftPress') {
    bodySvg = `
      <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 12} C${cx - sh + 12} ${topY - 2}, ${cx - 16} ${topY - 2}, ${cx - 11} ${topY - 2}
        L${cx + 11} ${topY - 2} C${cx + 16} ${topY - 2}, ${cx + sh - 12} ${topY - 2}, ${cx + sh - 6} ${topY + 12} L${cx + sh} 238 Z"
        fill="#1e293b" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="${cx - 13},${topY - 2} ${cx},${topY + 38} ${cx + 13},${topY - 2}" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
      ${isFemale
        ? `<circle cx="${cx}" cy="${topY + 16}" r="3.5" fill="${color}" stroke="${INK}" stroke-width="1.6"/>`
        : `<polygon points="${cx - 4},${topY + 6} ${cx + 4},${topY + 6} ${cx + 6},${topY + 42} ${cx},${topY + 50} ${cx - 6},${topY + 42}" fill="${color}" stroke="${INK}" stroke-width="2"/>`}
      <path d="M${cx - 22} ${topY + 2} L${cx - 12} ${topY + 30} L${cx} ${topY + 42} L${cx + 12} ${topY + 30} L${cx + 22} ${topY + 2}" fill="none" stroke="#475569" stroke-width="2.6"/>`;
    fgProps = `
      <path d="M${cx + sh - 8} ${topY + 24} L${cx + sh + 14} ${topY + 52} L${cx + 28} ${topY + 54}" fill="none" stroke="#1e293b" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${cx + sh - 8} ${topY + 24} L${cx + sh + 14} ${topY + 52} L${cx + 28} ${topY + 54}" fill="none" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
      ${renderHeldCap(cx + 32, topY + 40, -14, color, ink, safeLetter)}
      <circle cx="${cx + 26}" cy="${topY + 52}" r="9.5" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (pid === 'retire') {
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum);
    fgProps = `
      <path d="M${cx - sh + 8} ${topY + 26} L${cx - sh - 6} ${topY + 62} L${cx - 18} ${topY + 60}" fill="none" stroke="${color}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${cx - sh + 8} ${topY + 26} L${cx - sh - 6} ${topY + 62} L${cx - 18} ${topY + 60}" fill="none" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${cx + sh - 8} ${topY + 26} L${cx + sh + 6} ${topY + 62} L${cx + 18} ${topY + 60}" fill="none" stroke="${color}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${cx + sh - 8} ${topY + 26} L${cx + sh + 6} ${topY + 62} L${cx + 18} ${topY + 60}" fill="none" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
      ${renderHeldCap(cx, topY + 56, 4, color, ink, safeLetter)}
      <circle cx="${cx - 18}" cy="${topY + 60}" r="8.5" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="${cx + 18}" cy="${topY + 60}" r="8.5" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (pid === 'captain') {
    const cBadge = `
      <circle cx="${cx - 22}" cy="${topY + 32}" r="11" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>
      <text x="${cx - 22}" y="${topY + 37}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="900" fill="${INK}">C</text>`;
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum, cBadge);
    fgProps = `
      <path d="M${cx - sh + 4} ${topY + 42} Q${cx} ${topY + 54} ${cx + sh - 4} ${topY + 42} L${cx + sh - 10} ${topY + 68} Q${cx} ${topY + 78} ${cx - sh + 10} ${topY + 68} Z"
        fill="${cDark}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M${cx - 20} ${topY + 46} L${cx + 26} ${topY + 66}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="${cx + 28}" cy="${topY + 58}" rx="9" ry="7" fill="${skin}" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="${cx - 28}" cy="${topY + 64}" rx="9" ry="7" fill="${skin}" stroke="${INK}" stroke-width="2.6"/>`;
  } else if (pid === 'nationalTeam') {
    bodySvg = `
      <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 14} C${cx - sh + 10} ${topY}, ${cx - 20} ${topY - 4}, ${cx - 12} ${topY - 2}
        L${cx + 12} ${topY - 2} C${cx + 20} ${topY - 4}, ${cx + sh - 10} ${topY}, ${cx + sh - 6} ${topY + 14} L${cx + sh} 238 Z"
        fill="${color}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M${cx - 14} ${topY - 2} L${cx} ${topY + 16} L${cx + 14} ${topY - 2}" fill="none" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M${cx - sh + 6} ${topY + 28} L${cx} ${topY + 50} L${cx + sh - 6} ${topY + 28} L${cx + sh - 2} ${topY + 42} L${cx} ${topY + 64} L${cx - sh + 2} ${topY + 42} Z" fill="${ink}" opacity="0.92"/>
      <polygon points="${cx},${topY + 20} ${cx + 3},${topY + 28} ${cx + 11},${topY + 28} ${cx + 4.5},${topY + 33} ${cx + 7},${topY + 41} ${cx},${topY + 36} ${cx - 7},${topY + 41} ${cx - 4.5},${topY + 33} ${cx - 11},${topY + 28} ${cx - 3},${topY + 28}" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>`;
    fgProps = `
      <path d="M${cx + sh - 6} ${topY + 24} L${cx + sh + 18} ${topY + 44} L${cx + 38} ${topY + 26}" fill="none" stroke="${color}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${cx + sh - 6} ${topY + 24} L${cx + sh + 18} ${topY + 44} L${cx + 38} ${topY + 26}" fill="none" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="${cx + 24}" y="${topY + 8}" width="24" height="22" rx="8" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>
      <line x1="${cx + 30}" y1="${topY + 12}" x2="${cx + 30}" y2="${topY + 22}" stroke="${INK}" stroke-width="2.2"/>
      <line x1="${cx + 36}" y1="${topY + 12}" x2="${cx + 36}" y2="${topY + 22}" stroke="${INK}" stroke-width="2.2"/>
      <line x1="${cx + 42}" y1="${topY + 12}" x2="${cx + 42}" y2="${topY + 22}" stroke="${INK}" stroke-width="2.2"/>`;
  } else if (pid === 'awaken') {
    const auraId = uid('aura');
    bgAura = `
      <defs>
        <radialGradient id="${auraId}" cx="50%" cy="55%" r="52%">
          <stop offset="0%" stop-color="#fde047" stop-opacity="0.9"/>
          <stop offset="55%" stop-color="${color}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g class="sparkle">
        <circle cx="${cx}" cy="126" r="106" fill="url(#${auraId})"/>
        <path d="M54 220 L74 140 L52 152 L80 68 L94 114 L120 18 L146 114 L160 68 L188 152 L166 140 L186 220 Z" fill="#fef08a" opacity="0.55"/>
      </g>`;
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum);
    fgProps = `
      <g class="sparkle">
        <path d="M36 74 L40 84 L50 88 L40 92 L36 102 L32 92 L22 88 L32 84 Z" fill="#fef08a" stroke="${INK}" stroke-width="2"/>
        <path d="M204 60 L207 68 L215 71 L207 74 L204 82 L201 74 L193 71 L201 68 Z" fill="#fef08a" stroke="${INK}" stroke-width="2"/>
      </g>
      <rect x="${cx - 42}" y="${topY + 34}" width="22" height="20" rx="7" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>
      <rect x="${cx + 20}" y="${topY + 34}" width="22" height="20" rx="7" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (pid === 'training') {
    bodySvg = `
      <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 14} C${cx - sh + 10} ${topY}, ${cx - 18} ${topY - 4}, ${cx - 12} ${topY - 2}
        L${cx + 12} ${topY - 2} C${cx + 18} ${topY - 4}, ${cx + sh - 10} ${topY}, ${cx + sh - 6} ${topY + 14} L${cx + sh} 238 Z"
        fill="#475569" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <line x1="${cx}" y1="${topY + 8}" x2="${cx}" y2="238" stroke="#cbd5e1" stroke-width="3"/>
      <ellipse cx="${cx - 22}" cy="${topY + 46}" rx="12" ry="7" fill="#78350f" opacity="0.55"/>
      <ellipse cx="${cx + 26}" cy="${topY + 72}" rx="15" ry="8" fill="#78350f" opacity="0.55"/>`;
    fgProps = `
      <path d="M${cx - 30} ${topY + 2} L${cx + 42} 238" stroke="#d97706" stroke-width="14" stroke-linecap="round"/>
      <path d="M${cx - 30} ${topY + 2} L${cx + 42} 238" stroke="${INK}" stroke-width="3.2" stroke-dasharray="10 8" stroke-linecap="round"/>
      <rect x="${cx - 18}" y="${topY + 36}" width="22" height="20" rx="7" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>
      <rect x="${cx + 2}" y="${topY + 56}" width="22" height="20" rx="7" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>
      <path d="M62 64 C66 72, 66 78, 60 78 C54 78, 54 72, 62 64 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2"/>
      <path d="M180 56 C185 64, 185 70, 179 70 C173 70, 173 64, 180 56 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2"/>`;
  } else if (pid === 'wedding') {
    if (isFemale) {
      const nk = +(headParts.metrics.neckW * 0.44).toFixed(1);
      const nkY = +(-2 + 0.88 * (headParts.metrics.shY + 1)).toFixed(1);
      const skinSh = look.skin.shadow;
      const pearlPts = [
        [-17, nkY + 9, 2.2], [-12, nkY + 13, 2.4], [-6, nkY + 15.5, 2.6],
        [0, nkY + 16.5, 3.0],
        [6, nkY + 15.5, 2.6], [12, nkY + 13, 2.4], [17, nkY + 9, 2.2],
      ];
      const pearlsSvg = pearlPts.map(([dx, py, pr]) =>
        `<circle cx="${(cx + dx).toFixed(1)}" cy="${py.toFixed(1)}" r="${pr}" fill="#ffffff" stroke="${INK}" stroke-width="1.5"/>`
      ).join('');

      bgAura = `
        <path d="M${cx - 34} 42 C${cx - 66} 76, ${cx - 72} 152, ${cx - 64} 236 L${cx + 64} 236 C${cx + 72} 152, ${cx + 66} 76, ${cx + 34} 42 Q${cx} 24 ${cx - 34} 42 Z"
          fill="#ffffff" fill-opacity="0.72" stroke="#cbd5e1" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M${cx - 46} 76 C${cx - 56} 128, ${cx - 56} 184, ${cx - 50} 236 M${cx + 46} 76 C${cx + 56} 128, ${cx + 56} 184, ${cx + 50} 236"
          fill="none" stroke="#e2e8f0" stroke-width="2" opacity="0.85"/>`;

      bodySvg = `
        <path d="M${cx - nk} ${nkY - 5} L${cx - nk} ${nkY}
          C${cx - nk - 4} ${nkY + 6}, ${cx - sh + 6} ${topY + 8}, ${cx - sh} ${topY + 24}
          L${cx - sh - 6} 238 L${cx + sh + 6} 238 L${cx + sh} ${topY + 24}
          C${cx + sh - 6} ${topY + 8}, ${cx + nk + 4} ${nkY + 6}, ${cx + nk} ${nkY}
          L${cx + nk} ${nkY - 5} Z"
          fill="${skin}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M${cx - 24} ${nkY + 14} Q${cx - 12} ${nkY + 18} ${cx - 5} ${nkY + 15} M${cx + 24} ${nkY + 14} Q${cx + 12} ${nkY + 18} ${cx + 5} ${nkY + 15}"
          fill="none" stroke="${skinSh}" stroke-width="2" stroke-linecap="round" opacity="0.75"/>
        <path d="M${cx - sh - 4} ${topY + 24} C${cx - sh - 12} ${topY + 34}, ${cx - sh - 8} ${topY + 52}, ${cx - sh + 8} ${topY + 50} L${cx - sh + 14} ${topY + 32} Z"
          fill="#ffffff" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M${cx + sh + 4} ${topY + 24} C${cx + sh + 12} ${topY + 34}, ${cx + sh + 8} ${topY + 52}, ${cx + sh - 8} ${topY + 50} L${cx + sh - 14} ${topY + 32} Z"
          fill="#ffffff" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M${cx - sh + 6} ${topY + 32} Q${cx - 18} ${topY + 24} ${cx} ${topY + 37} Q${cx + 18} ${topY + 24} ${cx + sh - 6} ${topY + 32}
          L${cx + sh - 10} ${topY + 66} L${cx + sh + 8} 238 L${cx - sh - 8} 238 L${cx - sh + 10} ${topY + 66} Z"
          fill="#ffffff" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M${cx - sh + 8} ${topY + 38} Q${cx - 18} ${topY + 31} ${cx} ${topY + 43} Q${cx + 18} ${topY + 31} ${cx + sh - 8} ${topY + 38}"
          fill="none" stroke="#cbd5e1" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M${cx - sh + 10} ${topY + 64} Q${cx} ${topY + 71} ${cx + sh - 10} ${topY + 64} L${cx + sh - 8} ${topY + 74} Q${cx} ${topY + 81} ${cx - sh + 8} ${topY + 74} Z"
          fill="#fce7f3" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M${cx - 18} ${topY + 80} L${cx - 24} 236 M${cx + 18} ${topY + 80} L${cx + 24} 236"
          fill="none" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/>`;

      fgProps = `
        <path d="M${cx - 17} ${nkY + 9} Q${cx} ${nkY + 22} ${cx + 17} ${nkY + 9}" fill="none" stroke="${INK}" stroke-width="1.4"/>
        ${pearlsSvg}
        <g transform="translate(${cx}, 35)">
          <path d="M-16 4 L-12 -5 L-5 1 L0 -8 L5 1 L12 -5 L16 4 Z" fill="#fde047" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="0" cy="-2" r="2.6" fill="#38bdf8" stroke="${INK}" stroke-width="1.3"/>
          <circle cx="-11" cy="0" r="1.8" fill="#ffffff" stroke="${INK}" stroke-width="1.1"/>
          <circle cx="11" cy="0" r="1.8" fill="#ffffff" stroke="${INK}" stroke-width="1.1"/>
        </g>
        <path d="M${cx - sh + 2} ${topY + 50} L${cx - 26} 214 M${cx + sh - 2} ${topY + 50} L${cx + 26} 214"
          stroke="${skin}" stroke-width="12" stroke-linecap="round"/>
        <path d="M${cx - sh + 2} ${topY + 50} L${cx - 26} 214 M${cx + sh - 2} ${topY + 50} L${cx + 26} 214"
          stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
        <g transform="translate(${cx}, 208)">
          <path d="M-22 4 L0 30 L22 4 Z" fill="#86efac" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
          <circle cx="-13" cy="-1" r="10" fill="#fb7185" stroke="${INK}" stroke-width="2.4"/>
          <circle cx="13" cy="-1" r="10" fill="#f9a8d4" stroke="${INK}" stroke-width="2.4"/>
          <circle cx="0" cy="-8" r="11" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
          <circle cx="0" cy="4" r="9" fill="#fde047" stroke="${INK}" stroke-width="2.2"/>
          <circle cx="-18" cy="10" r="6" fill="${skin}" stroke="${INK}" stroke-width="2.4"/>
          <circle cx="18" cy="10" r="6" fill="${skin}" stroke="${INK}" stroke-width="2.4"/>
        </g>`;
    } else {
      bodySvg = `
        <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 12} C${cx - sh + 12} ${topY - 2}, ${cx - 18} ${topY - 2}, ${cx - 12} ${topY - 2}
          L${cx + 12} ${topY - 2} C${cx + 18} ${topY - 2}, ${cx + sh - 12} ${topY - 2}, ${cx + sh - 6} ${topY + 12} L${cx + sh} 238 Z"
          fill="#0f172a" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
        <polygon points="${cx - 14},${topY - 2} ${cx},${topY + 46} ${cx + 14},${topY - 2}" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
        <polygon points="${cx - 12},${topY + 6} ${cx},${topY + 13} ${cx - 12},${topY + 20}" fill="#e11d48" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="${cx + 12},${topY + 6} ${cx},${topY + 13} ${cx + 12},${topY + 20}" fill="#e11d48" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="${cx}" cy="${topY + 13}" r="3.5" fill="#be123c" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="${cx + 22}" cy="${topY + 34}" r="6" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
        <circle cx="${cx + 22}" cy="${topY + 34}" r="2.2" fill="#facc15"/>`;
    }
  } else if (pid === 'down') {
    bgAura = `
      <rect x="28" y="198" width="184" height="18" rx="5" fill="#92400e" stroke="${INK}" stroke-width="${sw}"/>
      <rect x="44" y="216" width="14" height="20" fill="#78350f" stroke="${INK}" stroke-width="2.8"/>
      <rect x="182" y="216" width="14" height="20" fill="#78350f" stroke="${INK}" stroke-width="2.8"/>`;
    bodySvg = `
      <path d="M${cx - sh + 4} 214 C${cx - sh} ${topY + 10}, ${cx - 22} ${topY - 2}, ${cx - 12} ${topY}
        L${cx + 12} ${topY} C${cx + 22} ${topY - 2}, ${cx + sh} ${topY + 10}, ${cx + sh - 4} 214 Z"
        fill="${color}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <line x1="${cx}" y1="${topY + 12}" x2="${cx}" y2="214" stroke="${ink}" stroke-width="2.6"/>`;
    fgProps = `
      <path d="M${cx - sh + 10} ${topY + 24} L${cx - 26} 210 M${cx + sh - 10} ${topY + 24} L${cx + 26} 210" stroke="${cDark}" stroke-width="14" stroke-linecap="round"/>
      <path d="M${cx - sh + 10} ${topY + 24} L${cx - 26} 210 M${cx + sh - 10} ${topY + 24} L${cx + 26} 210" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${cx - 22}" cy="210" r="8.5" fill="${skin}" stroke="${INK}" stroke-width="2.8"/>
      <circle cx="${cx + 22}" cy="210" r="8.5" fill="${skin}" stroke="${INK}" stroke-width="2.8"/>`;
  } else if (pid === 'batting') {
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum);
    fgProps = `
      <g transform="translate(174,162) rotate(-26)">
        <rect x="-12" y="-128" width="18" height="136" rx="8" fill="#d97706" stroke="${INK}" stroke-width="${sw}"/>
        <rect x="-8" y="-12" width="10" height="24" rx="3" fill="#1e293b"/>
      </g>
      <circle cx="152" cy="176" r="10" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="142" cy="188" r="10" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (pid === 'pitching') {
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum);
    fgProps = `
      <circle cx="164" cy="174" r="22" fill="#92400e" stroke="${INK}" stroke-width="${sw}"/>
      <path d="M150 174 Q164 162 178 174" fill="none" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="76" cy="164" r="11" fill="#ffffff" stroke="${INK}" stroke-width="2.8"/>
      <path d="M70 158 Q76 164 70 170 M82 158 Q76 164 82 170" fill="none" stroke="#ef4444" stroke-width="2"/>`;
  } else if (pid === 'homerun') {
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum);
    fgProps = `
      <path d="M${cx + sh - 6} ${topY + 20} L${cx + sh + 22} ${topY - 22}" stroke="${color}" stroke-width="18" stroke-linecap="round"/>
      <path d="M${cx + sh - 6} ${topY + 20} L${cx + sh + 22} ${topY - 22}" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round"/>
      <rect x="${cx + sh + 12}" y="${topY - 42}" width="22" height="22" rx="8" fill="${skin}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (pid === 'suit') {
    bodySvg = `
      <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 12} C${cx - sh + 12} ${topY - 2}, ${cx - 16} ${topY - 2}, ${cx - 11} ${topY - 2}
        L${cx + 11} ${topY - 2} C${cx + 16} ${topY - 2}, ${cx + sh - 12} ${topY - 2}, ${cx + sh - 6} ${topY + 12} L${cx + sh} 238 Z"
        fill="#1e293b" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="${cx - 13},${topY - 2} ${cx},${topY + 38} ${cx + 13},${topY - 2}" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
      <polygon points="${cx - 4},${topY + 6} ${cx + 4},${topY + 6} ${cx + 6},${topY + 42} ${cx},${topY + 50} ${cx - 6},${topY + 42}" fill="${color}" stroke="${INK}" stroke-width="2"/>`;
  } else if (pid === 'blush' || isCasualStanding) {
    const cc = look.outfitColor || (isFemale ? '#ec709b' : '#2563eb');
    const ccDark = shadeHex(cc, -0.22);
    bodySvg = `
      <path d="M${cx - sh} 238 L${cx - sh + 6} ${topY + 12} C${cx - sh + 12} ${topY - 2}, ${cx - 16} ${topY - 2}, ${cx - 11} ${topY - 2}
        L${cx + 11} ${topY - 2} C${cx + 16} ${topY - 2}, ${cx + sh - 12} ${topY - 2}, ${cx + sh - 6} ${topY + 12} L${cx + sh} 238 Z"
        fill="${cc}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M${cx - 22} ${topY - 2} Q${cx} ${topY + 18} ${cx + 22} ${topY - 2}" fill="none" stroke="${ccDark}" stroke-width="5" stroke-linecap="round"/>
      <line x1="${cx - 8}" y1="${topY + 14}" x2="${cx - 10}" y2="${topY + 42}" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      <line x1="${cx + 8}" y1="${topY + 14}" x2="${cx + 10}" y2="${topY + 42}" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>`;
  } else {
    bodySvg = renderUniformTorso(cx, topY, sh, color, ink, cDark, safeNum);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" role="img">
  ${headParts.defs ? `<defs>${headParts.defs}</defs>` : ''}
  ${bgAura}
  ${headParts.backHair ? `<g transform="${headTf}">${headParts.backHair}</g>` : ''}
  ${bodySvg}
  <g transform="${headTf}">${headParts.head}${headParts.capOverlay}${headParts.fxOverlay}</g>
  ${fgProps}
</svg>`;
}

export function renderProtagonistPose(poseId, opts) {
  return poseSvg(poseId, opts);
}
