/**
 * sceneSvg.js — 野球マイライフ 16:9 シーン背景 SVG ジェネレーター (viewBox: 0 0 640 360)
 *
 * export:
 * - sceneSvg(sceneId, { time, color, ink, letter, variant, seed })
 * - renderSceneSVG(sceneId, opts)  // 既存互換エイリアス
 * - SCENE_IDS (25種)
 * - SCENE_VARIANTS (variantを持つシーンの一覧)
 * - SCENE_TIMES ('day' | 'evening' | 'night')
 *
 * 設計ルール:
 * - 不透明の16:9背景。人物は描かず、左(x≈140)・中央(x≈320)・右(x≈500)にキャラを重ねられる構図
 * - 輪郭線: #1e293b / フラットポップ調 / グラデーションは空・光のみ
 * - SVG内に日本語文字なし。英数1〜3文字の球団頭文字 letter のみ使用可
 * - idは毎回 uid() で一意化、乱数は mulberry32(seed) のみ使用
 */

import {
  INK, uid, mulberry32, escXml, sanitizeLetter, shadeHex, autoInk,
} from './svgCore.js';

export const SCENE_TIMES = ['day', 'evening', 'night'];

export const SCENE_IDS = [
  'draft', 'dorm', 'managerRoom', 'retireCeremony', 'officeRoom', 'mountainCamp',
  'intlStadium', 'intlCeremony', 'realtorShop', 'house', 'clinic', 'fanDay',
  'farmField', 'tropicalField', 'themePark', 'onsen', 'proposal', 'chapel',
  'tabloidCover', 'modernGym', 'nursery', 'raceTrack', 'cmStudio',
  'baseballClinic', 'allStar',
];

export const SCENE_VARIANTS = {
  retireCeremony: ['batter', 'pitcher'],
  mountainCamp: ['success', 'fail'],
  intlStadium: ['group', 'final'],
  realtorShop: ['shop', 'viewing'],
  house: ['apartment', 'luxury', 'house', 'mansion', 'estate'],
  chapel: ['plain', 'normal', 'gorgeous'],
  raceTrack: ['horse', 'boat'],
};

function skyPalette(time) {
  if (time === 'evening') {
    return { top: '#7c2d12', mid: '#f97316', bot: '#fde68a', hill: '#9a3412', star: false, sun: '#fef08a' };
  }
  if (time === 'night') {
    return { top: '#020617', mid: '#0f172a', bot: '#1e293b', hill: '#0f172a', star: true, sun: '#fef9c3' };
  }
  return { top: '#0284c7', mid: '#38bdf8', bot: '#bae6fd', hill: '#15803d', star: false, sun: '#fef08a' };
}

function makeSky(time, rng, h = 220) {
  const skyId = uid('sky');
  const p = skyPalette(time);
  let extras = '';
  if (p.star) {
    for (let i = 0; i < 24; i++) {
      const sx = (rng() * 620 + 10).toFixed(1);
      const sy = (rng() * (h - 30) + 12).toFixed(1);
      const sr = (rng() * 1.4 + 0.8).toFixed(1);
      extras += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#fef9c3" opacity="${(0.45 + rng() * 0.5).toFixed(2)}"/>`;
    }
  } else {
    extras = `
      <g opacity="${time === 'evening' ? 0.55 : 0.85}">
        <path d="M72 64 C72 52, 92 48, 102 56 C112 46, 134 50, 136 64 Z" fill="#ffffff"/>
        <path d="M476 52 C476 40, 496 36, 506 44 C518 34, 542 40, 544 52 Z" fill="#ffffff"/>
      </g>`;
  }
  return {
    defs: `<linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.top}"/>
      <stop offset="60%" stop-color="${p.mid}"/>
      <stop offset="100%" stop-color="${p.bot}"/>
    </linearGradient>`,
    rect: `<rect x="0" y="0" width="640" height="${h}" fill="url(#${skyId})"/>${extras}`,
    p,
  };
}

function lightTower(x, y, lit = true) {
  const glow = lit ? '#fef9c3' : '#cbd5e1';
  return `<g>
    <path d="M${x - 10} ${y + 76} L${x - 5} ${y} L${x + 5} ${y} L${x + 10} ${y + 76} Z" fill="#475569" stroke="${INK}" stroke-width="2.2"/>
    <rect x="${x - 24}" y="${y - 26}" width="48" height="28" rx="4" fill="#1e293b" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="${x - 14}" cy="${y - 17}" r="3.2" fill="${glow}"/><circle cx="${x - 5}" cy="${y - 17}" r="3.2" fill="${glow}"/>
    <circle cx="${x + 5}" cy="${y - 17}" r="3.2" fill="${glow}"/><circle cx="${x + 14}" cy="${y - 17}" r="3.2" fill="${glow}"/>
    <circle cx="${x - 14}" cy="${y - 7}" r="3.2" fill="${glow}"/><circle cx="${x - 5}" cy="${y - 7}" r="3.2" fill="${glow}"/>
    <circle cx="${x + 5}" cy="${y - 7}" r="3.2" fill="${glow}"/><circle cx="${x + 14}" cy="${y - 7}" r="3.2" fill="${glow}"/>
  </g>`;
}

function fakeFlag(x, y, c1, c2, shape = 0) {
  let sym = '';
  if (shape === 0) sym = `<circle cx="${x + 17}" cy="${y + 11}" r="5.5" fill="${c2}"/>`;
  else if (shape === 1) sym = `<polygon points="${x},${y} ${x + 17},${y + 11} ${x},${y + 22}" fill="${c2}"/>`;
  else if (shape === 2) sym = `<rect x="${x}" y="${y + 8}" width="34" height="6" fill="${c2}"/>`;
  else sym = `<polygon points="${x + 17},${y + 5} ${x + 23},${y + 11} ${x + 17},${y + 17} ${x + 11},${y + 11}" fill="${c2}"/>`;
  return `
    <line x1="${x}" y1="${y - 2}" x2="${x}" y2="${y + 42}" stroke="#94a3b8" stroke-width="2.4"/>
    <rect x="${x}" y="${y}" width="34" height="22" rx="2" fill="${c1}" stroke="${INK}" stroke-width="2"/>
    ${sym}`;
}

function confettiLayer(rng, goldOnly = false, count = 34) {
  const palette = goldOnly ? ['#fde047', '#facc15', '#fef08a', '#f59e0b'] : ['#fde047', '#fb7185', '#38bdf8', '#4ade80', '#ffffff', '#f97316'];
  let out = '<g class="confetti">';
  for (let i = 0; i < count; i++) {
    const x = (rng() * 610 + 15).toFixed(1);
    const y = (rng() * 240 + 14).toFixed(1);
    const rot = Math.floor(rng() * 180);
    const col = palette[i % palette.length];
    out += `<rect x="${x}" y="${y}" width="10" height="5" rx="1.5" fill="${col}" transform="rotate(${rot} ${x} ${y})" opacity="0.92"/>`;
  }
  return out + '</g>';
}

function makeWindowClip(x, y, w, h, time, rng, innerExtra = '') {
  const skyId = uid('hsky');
  const clipId = uid('hwin');
  const p = skyPalette(time);
  let skyDeco = '';
  if (p.star) {
    skyDeco += `<circle cx="${(x + w * 0.82).toFixed(1)}" cy="${(y + h * 0.22).toFixed(1)}" r="${Math.min(12, h * 0.09).toFixed(1)}" fill="#fef9c3" opacity="0.92"/>`;
    for (let i = 0; i < 14; i++) {
      const sx = (x + 8 + rng() * (w - 16)).toFixed(1);
      const sy = (y + 8 + rng() * (h * 0.56)).toFixed(1);
      const sr = (0.9 + rng() * 1.1).toFixed(1);
      skyDeco += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#fef9c3" opacity="${(0.45 + rng() * 0.5).toFixed(2)}"/>`;
    }
  } else {
    const cOp = time === 'evening' ? 0.52 : 0.86;
    const sunY = time === 'evening' ? y + h * 0.44 : y + h * 0.22;
    skyDeco += `<circle cx="${(x + w * 0.78).toFixed(1)}" cy="${sunY.toFixed(1)}" r="${Math.min(16, h * 0.11).toFixed(1)}" fill="${p.sun}" opacity="${time === 'evening' ? 0.85 : 0.9}"/>`;
    skyDeco += `<g opacity="${cOp}" fill="#ffffff">
      <path d="M${(x + w * 0.14).toFixed(1)} ${(y + h * 0.28).toFixed(1)} C${(x + w * 0.14).toFixed(1)} ${(y + h * 0.2).toFixed(1)}, ${(x + w * 0.26).toFixed(1)} ${(y + h * 0.18).toFixed(1)}, ${(x + w * 0.31).toFixed(1)} ${(y + h * 0.24).toFixed(1)} C${(x + w * 0.37).toFixed(1)} ${(y + h * 0.18).toFixed(1)}, ${(x + w * 0.46).toFixed(1)} ${(y + h * 0.22).toFixed(1)}, ${(x + w * 0.46).toFixed(1)} ${(y + h * 0.28).toFixed(1)} Z"/>
    </g>`;
  }
  return {
    defs: `<linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.top}"/>
        <stop offset="60%" stop-color="${p.mid}"/>
        <stop offset="100%" stop-color="${p.bot}"/>
      </linearGradient>
      <clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`,
    content: `<g clip-path="url(#${clipId})">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${skyId})"/>
        ${skyDeco}
        ${innerExtra}
      </g>`,
    p,
  };
}

function makePennant(x, y, w, h, color, ink) {
  return `<g>
    <line x1="${x}" y1="${y - 2}" x2="${x}" y2="${y + h + 2}" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <polygon points="${x + 2},${y} ${x + w},${y + h / 2} ${x + 2},${y + h}" fill="${color}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="${x + 2},${y} ${x + 12},${y + 3} ${x + 12},${y + h - 3} ${x + 2},${y + h}" fill="${ink}" opacity="0.9"/>
    <circle cx="${(x + w * 0.44).toFixed(1)}" cy="${(y + h / 2).toFixed(1)}" r="${Math.max(2.5, h * 0.14).toFixed(1)}" fill="${ink}"/>
  </g>`;
}

function renderHouseVariant(variant, { time, color, ink, rng, cDark, cLight }) {
  const isNight = time === 'night';
  const isEve = time === 'evening';
  const lit = isNight || isEve;

  // 1. apartment（ワンルームの賃貸マンション）
  if (variant === 'apartment') {
    const wallCol = isNight ? '#cbd5e1' : (isEve ? '#f1e4d1' : '#f8f5ee');
    const sideWallCol = isNight ? '#b4c2d4' : (isEve ? '#e3d2bc' : '#ece6da');
    const floorCol = isNight ? '#9a846b' : (isEve ? '#cfa97e' : '#e2c49c');
    const floorLine = isNight ? '#7c6954' : (isEve ? '#b38b5e' : '#c7a477');
    const lampId = uid('aplp');

    let roofs = '';
    const houseSpecs = [
      [196, 118, 46, 52], [244, 110, 52, 60], [298, 120, 48, 50],
      [348, 106, 54, 64], [404, 118, 40, 52],
    ];
    houseSpecs.forEach(([hx, hy, hw, hh], idx) => {
      const hShift = Math.round((rng() - 0.5) * 8);
      const yTop = hy + hShift;
      const bodyFill = isNight ? '#334155' : (idx % 2 === 0 ? '#e2e8f0' : '#fef3c7');
      const roofFill = isNight ? '#1e293b' : (idx % 2 === 0 ? '#64748b' : '#b45309');
      const winCol = lit && rng() > 0.3 ? '#fde047' : '#94a3b8';
      roofs += `
        <rect x="${hx}" y="${yTop}" width="${hw}" height="${hh + 20}" fill="${bodyFill}" stroke="${INK}" stroke-width="1.6"/>
        <polygon points="${hx - 4},${yTop + 2} ${hx + hw / 2},${yTop - 16} ${hx + hw + 4},${yTop + 2}" fill="${roofFill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="${hx + 9}" y="${yTop + 12}" width="10" height="12" rx="1" fill="${winCol}" stroke="${INK}" stroke-width="1.2"/>
        <rect x="${hx + hw - 19}" y="${yTop + 12}" width="10" height="12" rx="1" fill="${winCol}" stroke="${INK}" stroke-width="1.2"/>`;
    });
    const outside = `
      <line x1="234" y1="60" x2="234" y2="168" stroke="#475569" stroke-width="2.4"/>
      <line x1="224" y1="68" x2="244" y2="68" stroke="#475569" stroke-width="2"/>
      <path d="M196 68 Q312 82 428 66" fill="none" stroke="#475569" stroke-width="1.2" opacity="0.7"/>
      ${roofs}`;

    const win = makeWindowClip(196, 44, 232, 122, time, rng, outside);
    const defs = `${win.defs}
      <linearGradient id="${lampId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef9c3" stop-opacity="${isNight ? '0.42' : (isEve ? '0.24' : '0')}"/>
        <stop offset="100%" stop-color="#fef9c3" stop-opacity="0"/>
      </linearGradient>`;

    const body = `
      <rect width="640" height="360" fill="${wallCol}"/>
      <polygon points="0,0 56,24 56,232 0,270" fill="${sideWallCol}" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="640,0 584,24 584,232 640,270" fill="${sideWallCol}" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="0,0 640,0 584,24 56,24" fill="${isNight ? '#94a3b8' : '#e2e8f0'}" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="0,270 56,232 584,232 640,270 640,360 0,360" fill="${floorCol}" stroke="${INK}" stroke-width="2.6"/>
      <g stroke="${floorLine}" stroke-width="1.6" opacity="0.75">
        <line x1="16" y1="264" x2="624" y2="264"/>
        <line x1="0" y1="296" x2="640" y2="296"/>
        <line x1="0" y1="330" x2="640" y2="330"/>
      </g>
      <rect x="192" y="40" width="240" height="130" rx="3" fill="#ffffff" stroke="${INK}" stroke-width="2.8"/>
      ${win.content}
      <line x1="312" y1="44" x2="312" y2="166" stroke="${INK}" stroke-width="3"/>
      <line x1="196" y1="118" x2="428" y2="118" stroke="#94a3b8" stroke-width="2"/>
      <rect x="192" y="40" width="240" height="130" rx="3" fill="none" stroke="${INK}" stroke-width="2.8"/>
      <path d="M192 40 H218 L212 170 H192 Z" fill="#e7dcc8" stroke="${INK}" stroke-width="2.2"/>
      <path d="M406 40 H432 V170 H412 Z" fill="#e7dcc8" stroke="${INK}" stroke-width="2.2"/>
      <g>
        <rect x="64" y="46" width="110" height="44" rx="2" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
        <line x1="119" y1="46" x2="119" y2="90" stroke="${INK}" stroke-width="2"/>
        <rect x="64" y="90" width="110" height="58" fill="#f1f5f9" stroke="${INK}" stroke-width="2"/>
        <line x1="64" y1="110" x2="174" y2="110" stroke="#cbd5e1" stroke-width="1.4"/>
        <line x1="64" y1="130" x2="174" y2="130" stroke="#cbd5e1" stroke-width="1.4"/>
        <rect x="62" y="148" width="116" height="84" rx="2" fill="#e2e8f0" stroke="${INK}" stroke-width="2.6"/>
        <rect x="62" y="148" width="116" height="10" fill="#cbd5e1" stroke="${INK}" stroke-width="2"/>
        <path d="M84 148 V136 C84 130, 96 130, 96 136" fill="none" stroke="#64748b" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="128" y="140" width="26" height="8" rx="2" fill="#334155" stroke="${INK}" stroke-width="1.8"/>
        <rect x="12" y="144" width="42" height="106" rx="4" fill="#f8fafc" stroke="${INK}" stroke-width="2.6"/>
        <line x1="12" y1="186" x2="54" y2="186" stroke="${INK}" stroke-width="2.2"/>
      </g>
      <g>
        ${makePennant(470, 62, 62, 26, color, ink)}
        <rect x="448" y="170" width="134" height="66" rx="6" fill="#92400e" stroke="${INK}" stroke-width="2.6"/>
        <rect x="454" y="182" width="122" height="52" rx="6" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
        <rect x="528" y="176" width="42" height="18" rx="7" fill="#f8fafc" stroke="${INK}" stroke-width="2.2"/>
        <rect x="454" y="196" width="122" height="40" rx="5" fill="#475569" stroke="${INK}" stroke-width="2.4"/>
        <rect x="454" y="206" width="122" height="10" fill="${color}"/>
        <rect x="466" y="186" width="24" height="18" rx="4" fill="${color}" stroke="${INK}" stroke-width="2"/>
        <line x1="472" y1="195" x2="484" y2="195" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>
      </g>
      <ellipse cx="320" cy="304" rx="92" ry="26" fill="#f8fafc" stroke="${color}" stroke-width="3.5"/>
      <g>
        <rect x="176" y="302" width="114" height="14" rx="4" fill="#b45309" stroke="${INK}" stroke-width="2.4"/>
        <line x1="188" y1="316" x2="184" y2="342" stroke="#78350f" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="278" y1="316" x2="282" y2="342" stroke="#78350f" stroke-width="4.5" stroke-linecap="round"/>
        <rect x="200" y="290" width="12" height="12" rx="2" fill="${color}" stroke="${INK}" stroke-width="1.8"/>
      </g>
      <ellipse cx="320" cy="18" rx="34" ry="8" fill="${lit ? '#fef9c3' : '#f8fafc'}" stroke="${INK}" stroke-width="2.2"/>
      ${lit ? `<polygon points="286,20 354,20 500,320 140,320" fill="url(#${lampId})"/>` : ''}`;
    return { defs, body };
  }

  // 2. luxury（高級マンション・高層階）
  if (variant === 'luxury') {
    const wallCol = isNight ? '#1e293b' : (isEve ? '#cfc6be' : '#e2e8f0');
    const floorCol = isNight ? '#423125' : (isEve ? '#7d5b40' : '#9c7554');
    const floorLine = isNight ? '#2b2018' : (isEve ? '#634630' : '#7d5b3e');
    const coveId = uid('lxcv');
    const tvGlowId = uid('lxtv');
    const lampGlowId = uid('lxlp');

    let city = `<rect x="108" y="182" width="424" height="48" fill="${isNight ? '#0f172a' : (isEve ? '#9a3412' : '#0284c7')}" opacity="0.72"/>`;
    for (let i = 0; i < 14; i++) {
      const bx = 110 + i * 31;
      const bw = 24 + Math.floor(rng() * 8);
      const bh = 38 + Math.floor(rng() * 88);
      const by = 204 - bh;
      const bFill = isNight ? '#0f172a' : (isEve ? '#334155' : '#475569');
      city += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh + 10}" fill="${bFill}" stroke="#1e293b" stroke-width="1.4"/>`;
      if (lit) {
        for (let wy = by + 8; wy < 194; wy += 13) {
          if (rng() > 0.34) {
            city += `<rect x="${bx + 4}" y="${wy}" width="5" height="5" fill="${rng() > 0.25 ? '#fde047' : '#38bdf8'}" opacity="0.88"/>`;
          }
          if (bw > 22 && rng() > 0.34) {
            city += `<rect x="${bx + 14}" y="${wy}" width="5" height="5" fill="${rng() > 0.25 ? '#fde047' : '#38bdf8'}" opacity="0.88"/>`;
          }
        }
      }
    }
    city += `<polygon points="310,204 320,76 330,204" fill="${isNight ? '#334155' : '#64748b'}" stroke="#1e293b" stroke-width="1.4"/>
      <circle cx="320" cy="76" r="2.8" fill="${lit ? '#ef4444' : '#94a3b8'}"/>`;
    if (isNight) {
      city += `<line x1="154" y1="210" x2="246" y2="210" stroke="#fde047" stroke-width="2" opacity="0.45"/>
        <line x1="340" y1="216" x2="452" y2="216" stroke="#38bdf8" stroke-width="2" opacity="0.45"/>`;
    }

    const win = makeWindowClip(108, 30, 424, 198, time, rng, city);
    const defs = `${win.defs}
      <linearGradient id="${coveId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fde68a" stop-opacity="${isNight ? '0.52' : (isEve ? '0.32' : '0.08')}"/>
        <stop offset="100%" stop-color="#fde68a" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="${tvGlowId}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="${isNight ? '0.45' : (isEve ? '0.26' : '0')}"/>
        <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${lampGlowId}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="${isNight ? '0.55' : (isEve ? '0.35' : '0')}"/>
        <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
      </radialGradient>`;

    const body = `
      <rect width="640" height="360" fill="${wallCol}"/>
      <rect x="0" y="0" width="640" height="26" fill="${isNight ? '#0f172a' : '#cbd5e1'}" stroke="${INK}" stroke-width="2.4"/>
      <rect x="40" y="22" width="560" height="6" rx="2" fill="${lit ? '#fef08a' : '#f8fafc'}"/>
      <rect x="40" y="28" width="560" height="58" fill="url(#${coveId})"/>
      <rect x="0" y="228" width="640" height="132" fill="${floorCol}" stroke="${INK}" stroke-width="2.6"/>
      <g stroke="${floorLine}" stroke-width="1.6" opacity="0.65">
        <line x1="0" y1="260" x2="640" y2="260"/><line x1="0" y1="296" x2="640" y2="296"/>
        <line x1="0" y1="334" x2="640" y2="334"/>
      </g>
      <rect x="104" y="26" width="432" height="206" rx="4" fill="#0f172a" stroke="${INK}" stroke-width="3"/>
      ${win.content}
      <line x1="248" y1="30" x2="248" y2="228" stroke="#1e293b" stroke-width="4"/>
      <line x1="392" y1="30" x2="392" y2="228" stroke="#1e293b" stroke-width="4"/>
      <rect x="104" y="26" width="432" height="206" rx="4" fill="none" stroke="${INK}" stroke-width="3"/>
      <polygon points="108,228 532,228 572,276 68,276" fill="${isNight ? '#38bdf8' : '#ffffff'}" opacity="${isNight ? '0.07' : '0.16'}"/>
      <rect x="196" y="282" width="248" height="62" rx="10" fill="#f1f5f9" stroke="${INK}" stroke-width="2.2"/>
      <rect x="206" y="290" width="228" height="46" rx="6" fill="none" stroke="${color}" stroke-width="3.5"/>
      <g>
        <circle cx="46" cy="112" r="46" fill="url(#${lampGlowId})"/>
        <line x1="46" y1="126" x2="46" y2="248" stroke="#64748b" stroke-width="4"/>
        <polygon points="30,126 38,94 54,94 62,126" fill="${lit ? '#fef3c7' : '#f8fafc'}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="12" y="198" width="166" height="58" rx="12" fill="#334155" stroke="${INK}" stroke-width="2.8"/>
        <rect x="12" y="232" width="166" height="30" rx="8" fill="#475569" stroke="${INK}" stroke-width="2.6"/>
        <rect x="26" y="210" width="32" height="26" rx="6" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
        <line x1="34" y1="223" x2="50" y2="223" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
        <rect x="126" y="212" width="30" height="24" rx="6" fill="${cLight}" stroke="${INK}" stroke-width="2.2"/>
        <line x1="24" y1="262" x2="24" y2="274" stroke="${INK}" stroke-width="4"/>
        <line x1="166" y1="262" x2="166" y2="274" stroke="${INK}" stroke-width="4"/>
      </g>
      <g>
        <rect x="466" y="114" width="154" height="106" rx="12" fill="url(#${tvGlowId})"/>
        <rect x="480" y="126" width="132" height="78" rx="5" fill="#0f172a" stroke="${INK}" stroke-width="2.8"/>
        <rect x="486" y="132" width="120" height="66" rx="2" fill="#1e293b"/>
        <rect x="464" y="220" width="162" height="44" rx="4" fill="#334155" stroke="${INK}" stroke-width="2.6"/>
        <line x1="518" y1="220" x2="518" y2="264" stroke="${INK}" stroke-width="2"/>
        <line x1="572" y1="220" x2="572" y2="264" stroke="${INK}" stroke-width="2"/>
        <rect x="476" y="212" width="18" height="8" rx="2" fill="${color}" stroke="${INK}" stroke-width="1.8"/>
        <ellipse cx="604" cy="206" rx="8" ry="14" fill="#e2e8f0" stroke="${INK}" stroke-width="2"/>
      </g>`;
    return { defs, body };
  }

  // 3. house（一戸建て：木の床のリビング・掃き出し窓の外に小さな庭・ダイニングテーブル）
  if (variant === 'house') {
    const wallCol = isNight ? '#b5a897' : (isEve ? '#fae6c8' : '#fffbeb');
    const floorCol = isNight ? '#876849' : (isEve ? '#cc9c64' : '#e0b67d');
    const floorLine = isNight ? '#695038' : (isEve ? '#ad7f4b' : '#c2945a');
    const lampId = uid('hslp');

    const garden = `
      <rect x="164" y="166" width="312" height="72" fill="${isNight ? '#14532d' : '#4ade80'}"/>
      <line x1="164" y1="166" x2="476" y2="166" stroke="#78350f" stroke-width="10"/>
      <line x1="164" y1="154" x2="476" y2="154" stroke="#92400e" stroke-width="5"/>
      <g stroke="#78350f" stroke-width="3">
        <line x1="192" y1="146" x2="192" y2="176"/><line x1="238" y1="146" x2="238" y2="176"/>
        <line x1="284" y1="146" x2="284" y2="176"/><line x1="356" y1="146" x2="356" y2="176"/>
        <line x1="402" y1="146" x2="402" y2="176"/><line x1="448" y1="146" x2="448" y2="176"/>
      </g>
      <circle cx="212" cy="136" r="28" fill="${isNight ? '#166534' : '#16a34a'}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="207" y="158" width="10" height="22" fill="#78350f" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="428" cy="142" r="24" fill="${isNight ? '#166534' : '#22c55e'}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="424" y="160" width="8" height="20" fill="#78350f" stroke="${INK}" stroke-width="1.8"/>
      <ellipse cx="290" cy="212" rx="22" ry="7" fill="#e2e8f0" stroke="${INK}" stroke-width="1.6"/>
      <ellipse cx="348" cy="222" rx="24" ry="8" fill="#e2e8f0" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="246" cy="196" r="5" fill="#fb7185"/><circle cx="260" cy="192" r="5" fill="#facc15"/>
      <circle cx="386" cy="194" r="5" fill="#fb7185"/><circle cx="400" cy="198" r="5" fill="#facc15"/>
      <rect x="372" y="168" width="6" height="24" fill="#334155"/>
      <circle cx="375" cy="166" r="6" fill="${lit ? '#fef08a' : '#e2e8f0'}" stroke="${INK}" stroke-width="1.6"/>`;

    const win = makeWindowClip(164, 42, 312, 194, time, rng, garden);
    const defs = `${win.defs}
      <linearGradient id="${lampId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="${isNight ? '0.45' : (isEve ? '0.28' : '0')}"/>
        <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
      </linearGradient>`;

    const body = `
      <rect width="640" height="360" fill="${wallCol}"/>
      <rect x="0" y="0" width="640" height="20" fill="#92400e" stroke="${INK}" stroke-width="2.4"/>
      <rect x="0" y="236" width="640" height="124" fill="${floorCol}" stroke="${INK}" stroke-width="2.6"/>
      <g stroke="${floorLine}" stroke-width="1.8" opacity="0.7">
        <line x1="0" y1="266" x2="640" y2="266"/><line x1="0" y1="298" x2="640" y2="298"/>
        <line x1="0" y1="332" x2="640" y2="332"/>
      </g>
      <rect x="160" y="38" width="320" height="202" rx="3" fill="#78350f" stroke="${INK}" stroke-width="3"/>
      ${win.content}
      <line x1="320" y1="42" x2="320" y2="236" stroke="#78350f" stroke-width="5"/>
      <line x1="320" y1="42" x2="320" y2="236" stroke="${INK}" stroke-width="1.8"/>
      <rect x="160" y="38" width="320" height="202" rx="3" fill="none" stroke="${INK}" stroke-width="3"/>
      <path d="M156 38 H186 Q178 136 168 240 H156 Z" fill="#fef3c7" stroke="${INK}" stroke-width="2.2"/>
      <path d="M454 38 H484 V240 H472 Q462 136 454 38 Z" fill="#fef3c7" stroke="${INK}" stroke-width="2.2"/>
      ${!isNight ? `<polygon points="168,236 472,236 520,300 120,300" fill="${isEve ? '#fdba74' : '#ffffff'}" opacity="${isEve ? '0.18' : '0.24'}"/>` : ''}
      <ellipse cx="320" cy="312" rx="116" ry="32" fill="#fefce8" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="320" cy="312" rx="102" ry="24" fill="none" stroke="${color}" stroke-width="3.5" stroke-dasharray="10 5"/>
      <g>
        <line x1="88" y1="20" x2="88" y2="76" stroke="${INK}" stroke-width="2.6"/>
        <path d="M64 94 Q88 68 112 94 Z" fill="#f59e0b" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        ${lit ? `<polygon points="66,94 110,94 156,246 20,246" fill="url(#${lampId})"/>` : ''}
        <rect x="18" y="196" width="34" height="58" rx="4" fill="#92400e" stroke="${INK}" stroke-width="2.4"/>
        <rect x="118" y="196" width="34" height="58" rx="4" fill="#92400e" stroke="${INK}" stroke-width="2.4"/>
        <rect x="10" y="220" width="146" height="18" rx="4" fill="#b45309" stroke="${INK}" stroke-width="2.6"/>
        <rect x="52" y="220" width="62" height="18" fill="${color}"/>
        <line x1="56" y1="229" x2="110" y2="229" stroke="${ink}" stroke-width="2.2"/>
        <line x1="22" y1="238" x2="22" y2="288" stroke="#78350f" stroke-width="5"/>
        <line x1="144" y1="238" x2="144" y2="288" stroke="#78350f" stroke-width="5"/>
        <ellipse cx="83" cy="214" rx="16" ry="7" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
        <circle cx="77" cy="210" r="4.5" fill="#ef4444"/><circle cx="88" cy="210" r="4.5" fill="#facc15"/>
      </g>
      <g>
        ${makePennant(508, 48, 68, 28, color, ink)}
        <rect x="504" y="96" width="44" height="36" rx="3" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
        <rect x="510" y="102" width="32" height="24" fill="#bae6fd"/>
        <rect x="560" y="96" width="44" height="36" rx="3" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
        <rect x="566" y="102" width="32" height="24" fill="#dcfce7"/>
        <rect x="498" y="172" width="128" height="74" rx="4" fill="#b45309" stroke="${INK}" stroke-width="2.6"/>
        <rect x="506" y="182" width="52" height="24" rx="2" fill="#d97706" stroke="${INK}" stroke-width="1.8"/>
        <rect x="566" y="182" width="52" height="24" rx="2" fill="#d97706" stroke="${INK}" stroke-width="1.8"/>
        <rect x="506" y="212" width="112" height="26" rx="2" fill="#92400e" stroke="${INK}" stroke-width="1.8"/>
        <path d="M520 172 L526 150 H544 L550 172 Z" fill="#fef3c7" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="596" cy="148" r="18" fill="#22c55e" stroke="${INK}" stroke-width="2.2"/>
        <polygon points="586,162 606,162 602,174 590,174" fill="#f97316" stroke="${INK}" stroke-width="2"/>
        <rect x="514" y="264" width="108" height="30" rx="8" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/>
        <rect x="546" y="256" width="34" height="20" rx="6" fill="${color}" stroke="${INK}" stroke-width="2"/>
      </g>`;
    return { defs, body };
  }

  // 4. mansion（豪邸：吹き抜け・シャンデリア・大きな階段・暖炉・トロフィー棚）
  if (variant === 'mansion') {
    const wallCol = isNight ? '#5c5349' : (isEve ? '#e8d8c3' : '#f5efe6');
    const upperWallCol = isNight ? '#4a423a' : (isEve ? '#dcc8ae' : '#ebe2d3');
    const floorCol = isNight ? '#593d27' : (isEve ? '#8f603a' : '#ad7b4e');
    const floorLine = isNight ? '#3d291a' : (isEve ? '#6e4728' : '#8a5d36');
    const chandId = uid('mnch');
    const fireId = uid('mnfr');
    const archClipId = uid('mnac');
    const skyId = uid('mnsk');
    const sp = skyPalette(time);

    let archSkyDeco = '';
    if (sp.star) {
      for (let i = 0; i < 12; i++) {
        archSkyDeco += `<circle cx="${(224 + rng() * 192).toFixed(1)}" cy="${(28 + rng() * 110).toFixed(1)}" r="${(1 + rng() * 1.1).toFixed(1)}" fill="#fef9c3" opacity="0.85"/>`;
      }
    }
    const defs = `
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${sp.top}"/>
        <stop offset="60%" stop-color="${sp.mid}"/>
        <stop offset="100%" stop-color="${sp.bot}"/>
      </linearGradient>
      <clipPath id="${archClipId}">
        <path d="M218 228 V96 A102 80 0 0 1 422 96 V228 Z"/>
      </clipPath>
      <radialGradient id="${chandId}" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="${isNight ? '0.62' : (isEve ? '0.38' : '0.1')}"/>
        <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${fireId}" cx="50%" cy="60%" r="55%">
        <stop offset="0%" stop-color="#fb923c" stop-opacity="${isNight ? '0.58' : (isEve ? '0.42' : '0.2')}"/>
        <stop offset="100%" stop-color="#fb923c" stop-opacity="0"/>
      </radialGradient>`;

    let rails = '';
    for (let x = 14; x < 194; x += 20) {
      rails += `<line x1="${x}" y1="78" x2="${x}" y2="104" stroke="#78350f" stroke-width="3.2"/>`;
    }
    for (let x = 450; x < 632; x += 20) {
      rails += `<line x1="${x}" y1="78" x2="${x}" y2="104" stroke="#78350f" stroke-width="3.2"/>`;
    }

    let steps = '';
    for (let i = 0; i < 7; i++) {
      const sy = 114 + i * 19;
      const swStep = 94 + i * 14;
      steps += `<rect x="0" y="${sy}" width="${swStep}" height="19" fill="#fef3c7" stroke="${INK}" stroke-width="2.2"/>
        <rect x="26" y="${sy}" width="${Math.max(44, swStep - 54)}" height="19" fill="${cDark}" opacity="0.85"/>
        <line x1="26" y1="${sy + 2}" x2="26" y2="${sy + 17}" stroke="#facc15" stroke-width="2"/>`;
    }

    const body = `
      <rect width="640" height="360" fill="${wallCol}"/>
      <rect x="0" y="0" width="640" height="106" fill="${upperWallCol}"/>
      <rect x="0" y="246" width="640" height="114" fill="${floorCol}" stroke="${INK}" stroke-width="2.6"/>
      <g stroke="${floorLine}" stroke-width="1.6" opacity="0.6">
        <line x1="0" y1="274" x2="640" y2="274"/><line x1="0" y1="306" x2="640" y2="306"/>
        <line x1="0" y1="340" x2="640" y2="340"/>
        <line x1="160" y1="246" x2="100" y2="360"/><line x1="320" y1="246" x2="320" y2="360"/>
        <line x1="480" y1="246" x2="540" y2="360"/>
      </g>
      <g clip-path="url(#${archClipId})">
        <rect x="218" y="16" width="204" height="212" fill="url(#${skyId})"/>
        ${archSkyDeco}
        <circle cx="254" cy="196" r="44" fill="${isNight ? '#14532d' : '#15803d'}"/>
        <circle cx="388" cy="192" r="48" fill="${isNight ? '#14532d' : '#16a34a'}"/>
      </g>
      <path d="M218 228 V96 A102 80 0 0 1 422 96 V228 Z" fill="none" stroke="${INK}" stroke-width="3.2"/>
      <line x1="320" y1="16" x2="320" y2="228" stroke="${INK}" stroke-width="2.6"/>
      <line x1="218" y1="118" x2="422" y2="118" stroke="${INK}" stroke-width="2.6"/>
      <path d="M204 20 H232 Q224 120 214 236 H204 Z" fill="#7c2d12" stroke="${INK}" stroke-width="2.4"/>
      <path d="M408 20 H436 V236 H426 Q416 120 408 20 Z" fill="#7c2d12" stroke="${INK}" stroke-width="2.4"/>
      <g>
        <rect x="0" y="102" width="198" height="12" fill="#78350f" stroke="${INK}" stroke-width="2.4"/>
        <rect x="0" y="74" width="198" height="7" fill="#b45309" stroke="${INK}" stroke-width="2"/>
        <rect x="442" y="102" width="198" height="12" fill="#78350f" stroke="${INK}" stroke-width="2.4"/>
        <rect x="442" y="74" width="198" height="7" fill="#b45309" stroke="${INK}" stroke-width="2"/>
        ${rails}
      </g>
      <g>
        ${steps}
        <path d="M88 104 C132 146, 166 196, 194 248" fill="none" stroke="#78350f" stroke-width="9" stroke-linecap="round"/>
        <path d="M88 104 C132 146, 166 196, 194 248" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="194" cy="242" r="7" fill="#facc15" stroke="${INK}" stroke-width="2"/>
      </g>
      <g>
        <circle cx="484" cy="218" r="66" fill="url(#${fireId})"/>
        <rect x="442" y="146" width="84" height="100" rx="3" fill="#e2e8f0" stroke="${INK}" stroke-width="2.8"/>
        <rect x="436" y="138" width="96" height="12" rx="3" fill="#f8fafc" stroke="${INK}" stroke-width="2.6"/>
        <rect x="458" y="182" width="52" height="64" rx="22" fill="#1e293b" stroke="${INK}" stroke-width="2.4"/>
        <path d="M484 196 C474 210, 468 226, 474 238 H494 C500 226, 494 210, 484 196 Z" fill="#f97316"/>
        <path d="M484 208 C479 218, 478 230, 484 238 C490 230, 489 218, 484 208 Z" fill="#fef08a"/>
        <rect x="462" y="114" width="44" height="20" rx="3" fill="#fde68a" stroke="#b45309" stroke-width="2.6"/>
      </g>
      <g>
        <rect x="540" y="114" width="90" height="134" rx="4" fill="#451a03" stroke="${INK}" stroke-width="2.8"/>
        <rect x="547" y="122" width="76" height="36" fill="${lit ? '#fef9c3' : '#fef3c7'}" stroke="${INK}" stroke-width="1.8"/>
        <rect x="547" y="164" width="76" height="36" fill="${lit ? '#fef9c3' : '#fef3c7'}" stroke="${INK}" stroke-width="1.8"/>
        <rect x="547" y="206" width="76" height="36" fill="${lit ? '#fef9c3' : '#fef3c7'}" stroke="${INK}" stroke-width="1.8"/>
        ${makePennant(554, 127, 56, 22, color, ink)}
        <path d="M558 172 h18 v12 c0 6-4 10-9 10 s-9-4-9-10 z" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>
        <rect x="562" y="194" width="10" height="5" fill="#78350f"/>
        <path d="M592 174 h16 v10 c0 5-3.5 9-8 9 s-8-4-8-9 z" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>
        <rect x="595" y="193" width="10" height="5" fill="#78350f"/>
        <circle cx="568" cy="226" r="9" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>
        <polygon points="592,236 602,214 612,236" fill="#facc15" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      </g>
      <rect x="176" y="282" width="288" height="64" rx="8" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/>
      <rect x="184" y="289" width="272" height="50" rx="5" fill="none" stroke="${color}" stroke-width="4.5"/>
      <rect x="194" y="296" width="252" height="36" rx="3" fill="none" stroke="#eab308" stroke-width="2"/>
      <g>
        <circle cx="320" cy="54" r="98" fill="url(#${chandId})"/>
        <line x1="320" y1="0" x2="320" y2="34" stroke="#b45309" stroke-width="4"/>
        <path d="M262 54 Q320 76 378 54" fill="none" stroke="#eab308" stroke-width="4"/>
        <path d="M284 36 Q320 50 356 36" fill="none" stroke="#eab308" stroke-width="3.2"/>
        <circle cx="264" cy="48" r="6" fill="${lit ? '#fef08a' : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="292" cy="58" r="6" fill="${lit ? '#fef08a' : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="320" cy="64" r="7.5" fill="${lit ? '#fef08a' : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="348" cy="58" r="6" fill="${lit ? '#fef08a' : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="376" cy="48" r="6" fill="${lit ? '#fef08a' : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/>
      </g>`;
    return { defs, body };
  }

  // 5. estate（大豪邸：プール＆広い庭・大理石の床・ホームシアター大画面・ワインセラー＆バーカウンター）
  if (variant === 'estate') {
    const wallCol = isNight ? '#1e293b' : (isEve ? '#dfd5c8' : '#f1f5f9');
    const marbleCol = isNight ? '#94a3b8' : (isEve ? '#e8dfd5' : '#f8fafc');
    const marbleGrid = isNight ? '#64748b' : (isEve ? '#cbbba8' : '#cbd5e1');
    const poolGlowId = uid('espl');
    const screenGlowId = uid('essc');
    const barGlowId = uid('esbr');
    const chandId = uid('esch');

    const poolWater = isNight ? '#06b6d4' : (isEve ? '#0891b2' : '#38bdf8');
    const outsideEstate = `
      <rect x="192" y="138" width="256" height="44" fill="${isNight ? '#14532d' : '#22c55e'}"/>
      <path d="M214 148 Q220 116 228 96" fill="none" stroke="#78350f" stroke-width="5" stroke-linecap="round"/>
      <path d="M228 96 Q204 88 196 102 M228 96 Q226 78 244 86 M228 96 Q248 96 254 110" fill="none" stroke="${isNight ? '#166534' : '#16a34a'}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M424 148 Q418 116 410 98" fill="none" stroke="#78350f" stroke-width="5" stroke-linecap="round"/>
      <path d="M410 98 Q434 90 442 104 M410 98 Q412 80 394 88 M410 98 Q390 98 384 112" fill="none" stroke="${isNight ? '#166534' : '#16a34a'}" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="320" cy="134" r="24" fill="${isNight ? '#15803d' : '#4ade80'}"/>
      <rect x="192" y="172" width="256" height="60" fill="${isNight ? '#475569' : '#e2e8f0'}"/>
      <polygon points="210,180 430,180 444,224 196,224" fill="${poolWater}" stroke="#ffffff" stroke-width="3"/>
      ${isNight ? `<polygon points="210,180 430,180 444,224 196,224" fill="url(#${poolGlowId})"/>` : ''}
      <line x1="230" y1="194" x2="292" y2="194" stroke="#ffffff" stroke-width="3" opacity="0.7" stroke-linecap="round"/>
      <line x1="336" y1="208" x2="412" y2="208" stroke="#ffffff" stroke-width="3" opacity="0.7" stroke-linecap="round"/>
      <line x1="258" y1="216" x2="314" y2="216" stroke="#ffffff" stroke-width="2.2" opacity="0.55" stroke-linecap="round"/>`;

    const win = makeWindowClip(192, 26, 256, 206, time, rng, outsideEstate);

    let bottles = '';
    const bPalette = ['#14532d', '#7f1d1d', '#1e3a8a', '#78350f', '#065f46'];
    for (let row = 0; row < 3; row++) {
      const ry = 60 + row * 34;
      bottles += `<line x1="478" y1="${ry + 18}" x2="620" y2="${ry + 18}" stroke="#b45309" stroke-width="3.5"/>`;
      for (let col = 0; col < 7; col++) {
        if (rng() > 0.14) {
          const bx = 486 + col * 19;
          const bCol = bPalette[Math.floor(rng() * bPalette.length)];
          bottles += `
            <rect x="${bx}" y="${ry + 4}" width="9" height="14" rx="2" fill="${bCol}" stroke="${INK}" stroke-width="1.3"/>
            <rect x="${bx + 2.5}" y="${ry - 2}" width="4" height="7" fill="${bCol}" stroke="${INK}" stroke-width="1.1"/>
            <rect x="${bx + 1.5}" y="${ry + 8}" width="6" height="4" fill="#fef3c7"/>`;
        }
      }
    }

    const defs = `${win.defs}
      <radialGradient id="${poolGlowId}" cx="50%" cy="55%" r="55%">
        <stop offset="0%" stop-color="#67e8f9" stop-opacity="0.75"/>
        <stop offset="100%" stop-color="#06b6d4" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${screenGlowId}" cx="50%" cy="50%" r="58%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="${isNight ? '0.45' : (isEve ? '0.26' : '0.1')}"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${barGlowId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fde047" stop-opacity="${isNight ? '0.42' : (isEve ? '0.26' : '0.08')}"/>
        <stop offset="100%" stop-color="#fde047" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="${chandId}" cx="50%" cy="40%" r="55%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="${isNight ? '0.52' : (isEve ? '0.32' : '0.08')}"/>
        <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
      </radialGradient>`;

    const body = `
      <rect width="640" height="360" fill="${wallCol}"/>
      <rect x="0" y="0" width="640" height="24" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/>
      <line x1="20" y1="22" x2="620" y2="22" stroke="${lit ? '#fde047' : '#eab308'}" stroke-width="3.5"/>
      <rect x="0" y="232" width="640" height="128" fill="${marbleCol}" stroke="${INK}" stroke-width="2.6"/>
      <g stroke="${marbleGrid}" stroke-width="1.6" opacity="0.8">
        <line x1="0" y1="264" x2="640" y2="264"/><line x1="0" y1="302" x2="640" y2="302"/>
        <line x1="0" y1="342" x2="640" y2="342"/>
        <line x1="120" y1="232" x2="32" y2="360"/><line x1="220" y1="232" x2="176" y2="360"/>
        <line x1="320" y1="232" x2="320" y2="360"/><line x1="420" y1="232" x2="464" y2="360"/>
        <line x1="520" y1="232" x2="608" y2="360"/>
      </g>
      <path d="M188 260 Q256 244 334 274 M396 292 Q458 278 518 310" fill="none" stroke="#eab308" stroke-width="1.4" opacity="0.28"/>
      <rect x="188" y="24" width="264" height="210" fill="#0f172a" stroke="${INK}" stroke-width="3"/>
      ${win.content}
      <line x1="320" y1="26" x2="320" y2="232" stroke="#94a3b8" stroke-width="2.4" opacity="0.7"/>
      <rect x="188" y="24" width="264" height="210" fill="none" stroke="#eab308" stroke-width="3"/>
      <polygon points="196,232 444,232 484,284 156,284" fill="${isNight ? '#22d3ee' : '#38bdf8'}" opacity="${isNight ? '0.16' : '0.12'}"/>
      <g>
        <rect x="172" y="24" width="18" height="210" fill="#f8fafc" stroke="${INK}" stroke-width="2.4"/>
        <rect x="168" y="24" width="26" height="10" rx="2" fill="#eab308" stroke="${INK}" stroke-width="2"/>
        <rect x="168" y="224" width="26" height="10" rx="2" fill="#eab308" stroke="${INK}" stroke-width="2"/>
        <rect x="450" y="24" width="18" height="210" fill="#f8fafc" stroke="${INK}" stroke-width="2.4"/>
        <rect x="446" y="24" width="26" height="10" rx="2" fill="#eab308" stroke="${INK}" stroke-width="2"/>
        <rect x="446" y="224" width="26" height="10" rx="2" fill="#eab308" stroke="${INK}" stroke-width="2"/>
      </g>
      <g>
        <rect x="6" y="34" width="160" height="202" rx="4" fill="#1e293b" stroke="${INK}" stroke-width="2.6"/>
        <rect x="10" y="54" width="152" height="114" rx="8" fill="url(#${screenGlowId})"/>
        <rect x="14" y="64" width="144" height="88" rx="4" fill="#020617" stroke="#eab308" stroke-width="2.4"/>
        <rect x="20" y="70" width="132" height="76" rx="2" fill="#0f172a"/>
        <polygon points="20,146 62,102 102,130 130,96 152,126 152,146" fill="#0284c7" opacity="0.42"/>
        <circle cx="116" cy="88" r="8" fill="#fef08a" opacity="0.65"/>
        <rect x="34" y="160" width="104" height="10" rx="3" fill="#334155" stroke="${INK}" stroke-width="1.8"/>
        <rect x="14" y="176" width="20" height="58" rx="3" fill="#0f172a" stroke="${INK}" stroke-width="2"/>
        <circle cx="24" cy="194" r="5" fill="#475569"/><circle cx="24" cy="214" r="6" fill="#475569"/>
        <rect x="138" y="176" width="20" height="58" rx="3" fill="#0f172a" stroke="${INK}" stroke-width="2"/>
        <circle cx="148" cy="194" r="5" fill="#475569"/><circle cx="148" cy="214" r="6" fill="#475569"/>
        <rect x="38" y="182" width="96" height="48" rx="3" fill="#334155" stroke="${INK}" stroke-width="2.2"/>
        <rect x="8" y="274" width="128" height="58" rx="12" fill="#334155" stroke="${INK}" stroke-width="2.8"/>
        <rect x="22" y="284" width="32" height="24" rx="6" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
        <line x1="30" y1="296" x2="46" y2="296" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="64" y="286" width="28" height="22" rx="6" fill="${cLight}" stroke="${INK}" stroke-width="2"/>
      </g>
      <g>
        <rect x="472" y="34" width="156" height="138" rx="4" fill="#29150c" stroke="#eab308" stroke-width="2.6"/>
        <rect x="476" y="38" width="148" height="130" fill="url(#${barGlowId})"/>
        ${bottles}
        <line x1="472" y1="168" x2="628" y2="168" stroke="#eab308" stroke-width="2"/>
        <rect x="468" y="186" width="164" height="66" rx="4" fill="#0f172a" stroke="${INK}" stroke-width="2.8"/>
        <rect x="464" y="180" width="172" height="12" rx="3" fill="#f8fafc" stroke="#eab308" stroke-width="2.2"/>
        <line x1="474" y1="196" x2="626" y2="196" stroke="${lit ? '#fde047' : '#eab308'}" stroke-width="3"/>
        <path d="M510 180 V168 M504 162 H516 L512 170 H508 Z" fill="#e0f2fe" stroke="${INK}" stroke-width="1.6"/>
        <path d="M582 180 V168 M576 162 H588 L584 170 H580 Z" fill="#e0f2fe" stroke="${INK}" stroke-width="1.6"/>
        <g>
          <line x1="504" y1="262" x2="504" y2="296" stroke="#eab308" stroke-width="4"/>
          <ellipse cx="504" cy="296" rx="14" ry="4" fill="#334155" stroke="${INK}" stroke-width="1.8"/>
          <rect x="488" y="250" width="32" height="13" rx="6" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
          <line x1="576" y1="262" x2="576" y2="296" stroke="#eab308" stroke-width="4"/>
          <ellipse cx="576" cy="296" rx="14" ry="4" fill="#334155" stroke="${INK}" stroke-width="1.8"/>
          <rect x="560" y="250" width="32" height="13" rx="6" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
        </g>
      </g>
      <ellipse cx="320" cy="316" rx="112" ry="30" fill="#ffffff" stroke="#eab308" stroke-width="3.5"/>
      <ellipse cx="320" cy="316" rx="96" ry="22" fill="none" stroke="${color}" stroke-width="3.5"/>
      <g>
        <circle cx="320" cy="40" r="84" fill="url(#${chandId})"/>
        <line x1="292" y1="24" x2="292" y2="42" stroke="#eab308" stroke-width="2.2"/>
        <line x1="348" y1="24" x2="348" y2="42" stroke="#eab308" stroke-width="2.2"/>
        <ellipse cx="320" cy="44" rx="48" ry="10" fill="none" stroke="#eab308" stroke-width="4.5"/>
        <ellipse cx="320" cy="44" rx="48" ry="10" fill="none" stroke="${lit ? '#fef9c3' : '#ffffff'}" stroke-width="2" stroke-dasharray="6 6"/>
      </g>`;
    return { defs, body };
  }

  return null;
}

/**
 * 16:9 シーン背景 SVG を生成する
 */
export function sceneSvg(sceneId = 'draft', options = {}) {
  const {
    time: rawTime = 'day',
    color = '#ea580c',
    ink = autoInk(color),
    letter = 'P',
    variant = '',
    seed = 1,
  } = options;

  const sid = SCENE_IDS.includes(sceneId) ? sceneId : 'draft';
  const time = SCENE_TIMES.includes(rawTime) ? rawTime : 'day';
  const rng = mulberry32(`${sid}:${time}:${variant}:${seed}`);
  const cDark = shadeHex(color, -0.22);
  const cLight = shadeHex(color, 0.35);
  const safeL = sanitizeLetter(letter, 3);
  const sw = 2.6;

  let defs = '';
  let body = '';

  // 1. draft（ドラフト会議）
  if (sid === 'draft') {
    const patId = uid('chk');
    defs = `<pattern id="${patId}" width="64" height="64" patternUnits="userSpaceOnUse">
      <rect width="64" height="64" fill="#ffffff"/>
      <rect width="32" height="32" fill="${color}" opacity="0.88"/>
      <rect x="32" y="32" width="32" height="32" fill="${color}" opacity="0.88"/>
      <text x="16" y="22" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="900" fill="${ink}" opacity="0.85">${escXml(safeL)}</text>
      <text x="48" y="54" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="900" fill="${ink}" opacity="0.85">${escXml(safeL)}</text>
    </pattern>`;
    let boardCards = '';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        boardCards += `<rect x="${436 + c * 42}" y="${48 + r * 30}" width="34" height="20" rx="3" fill="${r === 0 && c === 0 ? '#fde047' : '#f8fafc'}" stroke="${INK}" stroke-width="1.6"/>`;
      }
    }
    body = `
      <rect width="640" height="360" fill="#0f172a"/>
      <rect x="32" y="24" width="380" height="236" rx="8" fill="url(#${patId})" stroke="${INK}" stroke-width="3"/>
      <rect x="424" y="24" width="188" height="142" rx="8" fill="#1e293b" stroke="${INK}" stroke-width="3"/>
      <rect x="434" y="34" width="168" height="8" rx="3" fill="${color}"/>
      ${boardCards}
      <rect x="0" y="264" width="640" height="96" fill="#f8fafc" stroke="${INK}" stroke-width="3"/>
      <rect x="0" y="264" width="640" height="16" fill="${cDark}"/>
      <g stroke="${INK}" stroke-width="2.4">
        <line x1="252" y1="264" x2="262" y2="234"/><ellipse cx="264" cy="228" rx="7" ry="11" fill="#334155"/>
        <line x1="320" y1="264" x2="320" y2="232"/><ellipse cx="320" cy="226" rx="7" ry="11" fill="#334155"/>
        <line x1="388" y1="264" x2="378" y2="234"/><ellipse cx="376" cy="228" rx="7" ry="11" fill="#334155"/>
      </g>
      <g class="flash">
        <path d="M84 52 L89 66 L103 71 L89 76 L84 90 L79 76 L65 71 L79 66 Z" fill="#ffffff"/>
        <path d="M558 198 L562 210 L574 214 L562 218 L558 230 L554 218 L542 214 L554 210 Z" fill="#fef08a"/>
        <path d="M366 44 L369 54 L379 57 L369 60 L366 70 L363 60 L353 57 L363 54 Z" fill="#ffffff"/>
      </g>`;
  }

  // 2. dorm（球団の寮）
  else if (sid === 'dorm') {
    const sky = makeSky(time, rng, 175);
    defs = sky.defs;
    body = `
      <rect width="640" height="360" fill="#fef9ec"/>
      <rect x="0" y="256" width="640" height="104" fill="#d4a373" stroke="${INK}" stroke-width="2.6"/>
      <line x1="0" y1="286" x2="640" y2="286" stroke="#b07d4f" stroke-width="1.6"/>
      <line x1="0" y1="320" x2="640" y2="320" stroke="#b07d4f" stroke-width="1.6"/>
      <g>
        <rect x="44" y="42" width="160" height="128" rx="4" fill="#ffffff" stroke="${INK}" stroke-width="3"/>
        <rect x="52" y="50" width="144" height="112" fill="${sky.p.mid}"/>
        <line x1="124" y1="50" x2="124" y2="162" stroke="${INK}" stroke-width="3"/>
        <line x1="52" y1="106" x2="196" y2="106" stroke="${INK}" stroke-width="2.6"/>
      </g>
      <line x1="418" y1="74" x2="582" y2="74" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
      <rect x="434" y="74" width="132" height="58" rx="4" fill="${color}" stroke="${INK}" stroke-width="2.6"/>
      <line x1="434" y1="86" x2="566" y2="86" stroke="${ink}" stroke-width="3"/>
      <line x1="434" y1="120" x2="566" y2="120" stroke="${ink}" stroke-width="3"/>
      <text x="500" y="111" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="900" fill="${ink}">${escXml(safeL)}</text>
      <rect x="18" y="214" width="150" height="72" rx="8" fill="#ffffff" stroke="${INK}" stroke-width="2.8"/>
      <rect x="18" y="236" width="150" height="48" rx="6" fill="#3b82f6" stroke="${INK}" stroke-width="2.6"/>
      <rect x="28" y="204" width="54" height="22" rx="8" fill="#f8fafc" stroke="${INK}" stroke-width="2.4"/>
      <rect x="466" y="198" width="152" height="84" rx="4" fill="#92400e" stroke="${INK}" stroke-width="2.8"/>
      <rect x="478" y="212" width="128" height="26" rx="2" fill="#b45309" stroke="${INK}" stroke-width="2"/>
      <g transform="translate(190,308)">
        <line x1="0" y1="0" x2="46" y2="0" stroke="#94a3b8" stroke-width="6" stroke-linecap="round"/>
        <rect x="-8" y="-12" width="12" height="24" rx="3" fill="#1e293b" stroke="${INK}" stroke-width="2"/>
        <rect x="42" y="-12" width="12" height="24" rx="3" fill="#1e293b" stroke="${INK}" stroke-width="2"/>
      </g>`;
  }

  // 3. managerRoom（監督室）
  else if (sid === 'managerRoom') {
    body = `
      <rect width="640" height="360" fill="#e2e8f0"/>
      <rect x="0" y="248" width="640" height="112" fill="#94a3b8" stroke="${INK}" stroke-width="2.6"/>
      <rect x="34" y="34" width="210" height="136" rx="6" fill="#ffffff" stroke="${INK}" stroke-width="3"/>
      <rect x="42" y="44" width="84" height="84" rx="4" fill="#dcfce7" stroke="${INK}" stroke-width="1.8"/>
      <polygon points="84,56 112,86 84,116 56,86" fill="none" stroke="${INK}" stroke-width="2"/>
      <circle cx="84" cy="58" r="3" fill="${color}"/><circle cx="110" cy="86" r="3" fill="${color}"/><circle cx="58" cy="86" r="3" fill="${color}"/>
      <g stroke="#64748b" stroke-width="2.4" stroke-linecap="round">
        <line x1="142" y1="54" x2="226" y2="54"/><line x1="142" y1="68" x2="220" y2="68"/>
        <line x1="142" y1="82" x2="224" y2="82"/><line x1="142" y1="96" x2="216" y2="96"/>
        <line x1="142" y1="110" x2="226" y2="110"/><line x1="142" y1="124" x2="210" y2="124"/>
      </g>
      <rect x="444" y="34" width="166" height="170" rx="6" fill="#78350f" stroke="${INK}" stroke-width="3"/>
      <rect x="454" y="46" width="146" height="64" fill="#fef3c7" stroke="${INK}" stroke-width="2"/>
      <rect x="454" y="122" width="146" height="70" fill="#fef3c7" stroke="${INK}" stroke-width="2"/>
      <path d="M476 70 h22 v16 c0 8-5 12-11 12 s-11-4-11-12 z" fill="#facc15" stroke="${INK}" stroke-width="2"/>
      <rect x="480" y="98" width="14" height="8" fill="#1e293b"/>
      <circle cx="536" cy="86" r="14" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="562,62 590,74 562,86" fill="${color}" stroke="${INK}" stroke-width="2"/>
      <rect x="110" y="256" width="420" height="104" rx="8" fill="#7c2d12" stroke="${INK}" stroke-width="3"/>
      <rect x="128" y="272" width="384" height="12" rx="4" fill="#9a3412"/>`;
  }

  // 4. retireCeremony（引退セレモニー：batter / pitcher）
  else if (sid === 'retireCeremony') {
    const spotId = uid('spot');
    const isPitcher = variant === 'pitcher';
    defs = `<linearGradient id="${spotId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#fef9c3" stop-opacity="0.06"/>
    </linearGradient>`;
    body = `
      <rect width="640" height="360" fill="#020617"/>
      ${lightTower(104, 62, true)}${lightTower(536, 62, true)}
      <path d="M0 140 Q320 104 640 140 L640 218 L0 218 Z" fill="#1e293b" stroke="${INK}" stroke-width="2.6"/>
      <rect x="0" y="218" width="640" height="142" fill="#14532d"/>
      ${isPitcher
        ? `<ellipse cx="320" cy="306" rx="136" ry="38" fill="#b45309" stroke="${INK}" stroke-width="2.6"/>
           <rect x="296" y="294" width="48" height="9" rx="2" fill="#ffffff" stroke="${INK}" stroke-width="2"/>`
        : `<path d="M160 360 L240 254 L400 254 L480 360 Z" fill="#b45309" stroke="${INK}" stroke-width="2.6"/>
           <polygon points="296,296 344,296 344,312 320,326 296,312" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
           <rect x="228" y="276" width="52" height="54" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.8"/>
           <rect x="360" y="276" width="52" height="54" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.8"/>`}
      <polygon points="260,0 380,0 470,360 170,360" fill="url(#${spotId})"/>
      <g transform="translate(524,302) rotate(-14)">
        <polygon points="-22,6 22,6 0,48" fill="#fef3c7" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="-14" cy="-2" r="12" fill="#fb7185" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="14" cy="-2" r="12" fill="#facc15" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="0" cy="-12" r="13" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="0" cy="4" r="10" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
      </g>`;
  }

  // 5. officeRoom（球団社長室・契約更改）
  else if (sid === 'officeRoom') {
    const sky = makeSky(time, rng, 190);
    defs = sky.defs;
    body = `
      <rect width="640" height="360" fill="#f1f5f9"/>
      <rect x="64" y="28" width="512" height="174" rx="6" fill="#0f172a" stroke="${INK}" stroke-width="3"/>
      <rect x="72" y="36" width="496" height="158" fill="${sky.p.mid}"/>
      <path d="M72 134 Q320 108 568 134 L568 194 L72 194 Z" fill="#16a34a"/>
      <ellipse cx="320" cy="176" rx="90" ry="20" fill="#d97706" opacity="0.85"/>
      <rect x="278" y="88" width="84" height="32" rx="4" fill="#1e293b" stroke="${INK}" stroke-width="2"/>
      <line x1="238" y1="36" x2="238" y2="194" stroke="${INK}" stroke-width="3"/>
      <line x1="402" y1="36" x2="402" y2="194" stroke="${INK}" stroke-width="3"/>
      <rect x="0" y="224" width="640" height="136" fill="#78350f" stroke="${INK}" stroke-width="2.6"/>
      <rect x="26" y="220" width="166" height="86" rx="14" fill="#451a03" stroke="${INK}" stroke-width="3"/>
      <rect x="38" y="246" width="142" height="44" rx="8" fill="#7c2d12" stroke="${INK}" stroke-width="2.4"/>
      <rect x="448" y="220" width="166" height="86" rx="14" fill="#451a03" stroke="${INK}" stroke-width="3"/>
      <rect x="460" y="246" width="142" height="44" rx="8" fill="#7c2d12" stroke="${INK}" stroke-width="2.4"/>
      <rect x="206" y="286" width="228" height="58" rx="8" fill="#e0f2fe" fill-opacity="0.86" stroke="${INK}" stroke-width="2.8"/>`;
  }

  // 6. mountainCamp（秘境の特訓：success 朝日 / fail 嵐）
  else if (sid === 'mountainCamp') {
    const isFail = variant === 'fail';
    const skyId = uid('msky');
    defs = `<linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${isFail ? '#0f172a' : '#f97316'}"/>
      <stop offset="55%" stop-color="${isFail ? '#334155' : '#fbbf24'}"/>
      <stop offset="100%" stop-color="${isFail ? '#64748b' : '#fef3c7'}"/>
    </linearGradient>`;
    let weather = '';
    if (isFail) {
      weather = `<polygon points="480,10 448,88 476,88 456,156 512,72 482,72" fill="#fef08a" stroke="${INK}" stroke-width="2"/>`;
      for (let i = 0; i < 28; i++) {
        const rx = (rng() * 640).toFixed(1);
        const ry = (rng() * 320).toFixed(1);
        weather += `<line x1="${rx}" y1="${ry}" x2="${(+rx - 14).toFixed(1)}" y2="${(+ry + 36).toFixed(1)}" stroke="#bae6fd" stroke-width="2" opacity="0.55"/>`;
      }
    } else {
      weather = `<circle cx="320" cy="142" r="54" fill="#fef08a" opacity="0.92"/>`;
    }
    body = `
      <rect width="640" height="360" fill="url(#${skyId})"/>
      ${weather}
      <polygon points="0,240 120,96 260,210 410,84 550,196 640,126 640,360 0,360" fill="${isFail ? '#1e293b' : '#14532d'}" stroke="${INK}" stroke-width="2.6"/>
      <path d="M466 138 L526 138 L546 276 L450 276 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2.4"/>
      <line x1="484" y1="146" x2="478" y2="266" stroke="#ffffff" stroke-width="4" opacity="0.8"/>
      <line x1="506" y1="146" x2="514" y2="266" stroke="#ffffff" stroke-width="4" opacity="0.8"/>
      <ellipse cx="498" cy="276" rx="64" ry="16" fill="#e0f2fe" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="32,188 106,138 180,188" fill="#78350f" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <rect x="46" y="188" width="120" height="74" fill="#92400e" stroke="${INK}" stroke-width="2.8"/>
      <rect x="92" y="216" width="32" height="46" fill="#451a03" stroke="${INK}" stroke-width="2.2"/>
      <rect x="0" y="262" width="640" height="98" fill="#4d7c0f" stroke="${INK}" stroke-width="2.6"/>
      <rect x="234" y="274" width="172" height="16" rx="4" fill="#94a3b8" stroke="${INK}" stroke-width="2.2"/>
      <rect x="218" y="294" width="204" height="18" rx="4" fill="#94a3b8" stroke="${INK}" stroke-width="2.2"/>
      <rect x="34" y="302" width="112" height="28" rx="12" fill="#92400e" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="144" cy="316" rx="8" ry="14" fill="#fde68a" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="556" cy="318" rx="34" ry="18" fill="#1e293b" stroke="${INK}" stroke-width="2.8"/>
      <ellipse cx="556" cy="316" rx="15" ry="8" fill="#4d7c0f" stroke="${INK}" stroke-width="2"/>`;
  }

  // 7. intlStadium（国際大会スタジアム：group / final）
  else if (sid === 'intlStadium') {
    const isFinal = variant === 'final';
    const sky = makeSky(isFinal ? 'night' : time, rng, 175);
    defs = sky.defs;
    const flagSpecs = [
      ['#2563eb', '#facc15', 0], ['#16a34a', '#ffffff', 1], ['#dc2626', '#fde047', 2],
      ['#7c3aed', '#ffffff', 3], ['#0d9488', '#fef08a', 0], ['#ea580c', '#ffffff', 1],
    ];
    let flags = '';
    flagSpecs.forEach(([c1, c2, sh], idx) => {
      flags += fakeFlag(44 + idx * 96, 76, c1, c2, sh);
    });
    const finalBeams = isFinal
      ? `<polygon points="100,0 180,0 260,260 60,260" fill="#fde047" opacity="0.16"/>
         <polygon points="460,0 540,0 580,260 380,260" fill="#fde047" opacity="0.16"/>`
      : '';
    body = `
      ${sky.rect}${finalBeams}
      <path d="M0 132 Q320 90 640 132 L640 230 L0 230 Z" fill="#1e293b" stroke="${INK}" stroke-width="3"/>
      <path d="M0 164 Q320 130 640 164" fill="none" stroke="${isFinal ? '#facc15' : color}" stroke-width="8"/>
      ${flags}
      <rect x="0" y="230" width="640" height="130" fill="#16a34a" stroke="${INK}" stroke-width="2.6"/>
      <rect x="0" y="256" width="640" height="24" fill="#15803d" opacity="0.5"/>
      <rect x="0" y="304" width="640" height="28" fill="#15803d" opacity="0.5"/>
      <path d="M210 360 Q320 278 430 360 Z" fill="#d97706" stroke="${INK}" stroke-width="2.4"/>`;
  }

  // 8. intlCeremony（国際大会優勝・表彰台＆金紙吹雪）
  else if (sid === 'intlCeremony') {
    const glowId = uid('icg');
    defs = `<radialGradient id="${glowId}" cx="50%" cy="35%" r="55%">
      <stop offset="0%" stop-color="#fef08a" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </radialGradient>`;
    body = `
      <rect width="640" height="360" fill="#0f172a"/>
      <rect width="640" height="360" fill="url(#${glowId})"/>
      <path d="M120 264 A200 180 0 0 1 520 264" fill="none" stroke="#facc15" stroke-width="10"/>
      <rect x="0" y="256" width="640" height="104" fill="#15803d" stroke="${INK}" stroke-width="2.6"/>
      <rect x="130" y="276" width="110" height="72" rx="4" fill="#e2e8f0" stroke="${INK}" stroke-width="2.8"/>
      <rect x="240" y="246" width="160" height="102" rx="4" fill="#facc15" stroke="${INK}" stroke-width="3"/>
      <rect x="400" y="290" width="110" height="58" rx="4" fill="#fb923c" stroke="${INK}" stroke-width="2.8"/>
      <text x="185" y="318" text-anchor="middle" font-family="system-ui,sans-serif" font-size="26" font-weight="900" fill="${INK}">2</text>
      <text x="320" y="302" text-anchor="middle" font-family="system-ui,sans-serif" font-size="34" font-weight="900" fill="${INK}">1</text>
      <text x="455" y="328" text-anchor="middle" font-family="system-ui,sans-serif" font-size="24" font-weight="900" fill="${INK}">3</text>
      ${confettiLayer(rng, true, 42)}`;
  }

  // 9. realtorShop（不動産屋：shop 店内 / viewing 内見の部屋）
  else if (sid === 'realtorShop') {
    if (variant === 'viewing') {
      const sky = makeSky(time, rng, 210);
      defs = sky.defs;
      body = `
        <rect width="640" height="360" fill="#ffffff"/>
        <rect x="86" y="32" width="468" height="196" rx="4" fill="${sky.p.mid}" stroke="${INK}" stroke-width="3"/>
        <line x1="242" y1="32" x2="242" y2="228" stroke="${INK}" stroke-width="3"/>
        <line x1="398" y1="32" x2="398" y2="228" stroke="${INK}" stroke-width="3"/>
        <rect x="0" y="238" width="640" height="122" fill="#fde68a" stroke="${INK}" stroke-width="2.6"/>
        <polygon points="86,238 242,238 190,360 20,360" fill="#ffffff" opacity="0.28"/>`;
    } else {
      let plans = '';
      for (let i = 0; i < 4; i++) {
        const px = 42 + i * 144;
        plans += `
          <rect x="${px}" y="36" width="116" height="142" rx="4" fill="#ffffff" stroke="${INK}" stroke-width="2.6"/>
          <rect x="${px + 10}" y="46" width="96" height="16" rx="2" fill="#16a34a"/>
          <rect x="${px + 14}" y="72" width="88" height="86" fill="#f8fafc" stroke="${INK}" stroke-width="2"/>
          <line x1="${px + 58}" y1="72" x2="${px + 58}" y2="158" stroke="${INK}" stroke-width="1.8"/>
          <line x1="${px + 14}" y1="116" x2="${px + 102}" y2="116" stroke="${INK}" stroke-width="1.8"/>`;
      }
      body = `
        <rect width="640" height="360" fill="#ecfdf5"/>
        ${plans}
        <rect x="0" y="246" width="640" height="114" fill="#ffffff" stroke="${INK}" stroke-width="3"/>
        <rect x="0" y="246" width="640" height="18" fill="#16a34a"/>`;
    }
  }

  // 10. house（住まい：5グレード室内差分 / 未指定・未知variantは従来の一戸建て外観にフォールバック）
  else if (sid === 'house') {
    const customHouse = renderHouseVariant(variant, { time, color, ink, rng, cDark, cLight });
    if (customHouse) {
      defs = customHouse.defs;
      body = customHouse.body;
    } else {
      const sky = makeSky(time, rng, 240);
      defs = sky.defs;
      const winLit = time === 'night' ? '#fef08a' : '#bae6fd';
      body = `
        ${sky.rect}
        <rect x="0" y="236" width="640" height="124" fill="#4ade80" stroke="${INK}" stroke-width="2.6"/>
        <polygon points="274,274 366,274 410,360 230,360" fill="#e2e8f0" stroke="${INK}" stroke-width="2.2"/>
        <rect x="174" y="138" width="292" height="136" fill="#fffbeb" stroke="${INK}" stroke-width="3"/>
        <polygon points="148,144 320,56 492,144" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <rect x="292" y="200" width="56" height="74" rx="4" fill="#92400e" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="338" cy="240" r="3.5" fill="#facc15"/>
        <rect x="204" y="164" width="58" height="48" rx="4" fill="${winLit}" stroke="${INK}" stroke-width="2.6"/>
        <rect x="378" y="164" width="58" height="48" rx="4" fill="${winLit}" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="88" cy="194" r="40" fill="#16a34a" stroke="${INK}" stroke-width="2.8"/>
        <rect x="81" y="226" width="14" height="32" fill="#78350f" stroke="${INK}" stroke-width="2.4"/>
        <circle cx="556" cy="204" r="34" fill="#16a34a" stroke="${INK}" stroke-width="2.8"/>
        <rect x="550" y="230" width="12" height="28" fill="#78350f" stroke="${INK}" stroke-width="2.4"/>
        <line x1="0" y1="274" x2="256" y2="274" stroke="#ffffff" stroke-width="8"/>
        <line x1="384" y1="274" x2="640" y2="274" stroke="#ffffff" stroke-width="8"/>`;
    }
  }

  // 11. clinic（最先端クリニック：ガラス張り＆光る輪の装置）
  else if (sid === 'clinic') {
    const ringId = uid('clr');
    defs = `<radialGradient id="${ringId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>`;
    body = `
      <rect width="640" height="360" fill="#f0f9ff"/>
      <rect x="24" y="24" width="592" height="206" rx="10" fill="#e0f2fe" stroke="${INK}" stroke-width="2.8"/>
      <line x1="210" y1="24" x2="210" y2="230" stroke="#94a3b8" stroke-width="2.4"/>
      <line x1="430" y1="24" x2="430" y2="230" stroke="#94a3b8" stroke-width="2.4"/>
      <rect x="0" y="236" width="640" height="124" fill="#e2e8f0" stroke="${INK}" stroke-width="2.6"/>
      <circle cx="486" cy="178" r="88" fill="url(#${ringId})" class="sparkle"/>
      <circle cx="486" cy="178" r="64" fill="none" stroke="#ffffff" stroke-width="20"/>
      <circle cx="486" cy="178" r="64" fill="none" stroke="${INK}" stroke-width="2.8"/>
      <circle cx="486" cy="178" r="52" fill="none" stroke="#38bdf8" stroke-width="6" class="sparkle"/>
      <rect x="378" y="220" width="200" height="24" rx="10" fill="#ffffff" stroke="${INK}" stroke-width="2.6"/>
      <rect x="52" y="84" width="122" height="82" rx="6" fill="#0f172a" stroke="${INK}" stroke-width="2.6"/>
      <polyline points="64,128 84,128 94,104 106,148 118,120 132,128 162,128" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // 12. fanDay（ファン感謝デー：出店・風船・中央にマスコット空き枠）
  else if (sid === 'fanDay') {
    const sky = makeSky(time, rng, 170);
    defs = sky.defs;
    let flags = '';
    const fc = [color, '#facc15', '#38bdf8', '#fb7185', '#4ade80'];
    for (let i = 0; i < 14; i++) {
      flags += `<polygon points="${i * 48},42 ${i * 48 + 44},42 ${i * 48 + 22},72" fill="${fc[i % fc.length]}" stroke="${INK}" stroke-width="2"/>`;
    }
    body = `
      ${sky.rect}
      <path d="M0 144 Q320 116 640 144 L640 220 L0 220 Z" fill="#334155" stroke="${INK}" stroke-width="2.6"/>
      <rect x="0" y="220" width="640" height="140" fill="#22c55e" stroke="${INK}" stroke-width="2.6"/>
      <rect x="26" y="182" width="136" height="92" fill="#ffffff" stroke="${INK}" stroke-width="2.6"/>
      <path d="M18 182 L32 150 L156 150 L170 182 Z" fill="${color}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <rect x="26" y="232" width="136" height="42" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/>
      <rect x="478" y="182" width="136" height="92" fill="#ffffff" stroke="${INK}" stroke-width="2.6"/>
      <path d="M470 182 L484 150 L608 150 L622 182 Z" fill="#2563eb" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <rect x="478" y="232" width="136" height="42" fill="#e0f2fe" stroke="${INK}" stroke-width="2.4"/>
      <line x1="196" y1="142" x2="196" y2="210" stroke="${INK}" stroke-width="2"/>
      <circle cx="196" cy="126" r="18" fill="${color}" stroke="${INK}" stroke-width="2.4"/>
      <line x1="444" y1="136" x2="444" y2="206" stroke="${INK}" stroke-width="2"/>
      <circle cx="444" cy="118" r="18" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>
      ${flags}`;
  }

  // 13. farmField（二軍練習場）
  else if (sid === 'farmField') {
    const sky = makeSky('day', rng, 185);
    defs = sky.defs;
    let fence = '';
    for (let x = 20; x < 640; x += 26) {
      fence += `<line x1="${x}" y1="158" x2="${x}" y2="212" stroke="#475569" stroke-width="1.6" opacity="0.6"/>`;
    }
    body = `
      ${sky.rect}
      <path d="M0 176 Q140 120 290 162 Q460 112 640 166 L640 212 L0 212 Z" fill="#4d7c0f" stroke="${INK}" stroke-width="2.4"/>
      <polygon points="24,212 46,144 214,144 236,212" fill="#cbd5e1" stroke="${INK}" stroke-width="2.6"/>
      <line x1="36" y1="166" x2="224" y2="166" stroke="${INK}" stroke-width="2.2"/>
      <line x1="30" y1="188" x2="230" y2="188" stroke="${INK}" stroke-width="2.2"/>
      <rect x="0" y="158" width="640" height="54" fill="none" stroke="${INK}" stroke-width="2.4"/>
      ${fence}
      <rect x="0" y="212" width="640" height="148" fill="#22c55e" stroke="${INK}" stroke-width="2.6"/>
      <path d="M120 360 Q320 250 520 360 Z" fill="#d97706" stroke="${INK}" stroke-width="2.4"/>`;
  }

  // 14. tropicalField（ウインターリーグ・南国の球場）
  else if (sid === 'tropicalField') {
    const sky = makeSky(time, rng, 196);
    defs = sky.defs;
    const palm = (px, py, flip = 1) => `
      <g transform="translate(${px},${py}) scale(${flip},1)">
        <path d="M0 90 Q10 45 22 0" fill="none" stroke="#92400e" stroke-width="12" stroke-linecap="round"/>
        <path d="M22 0 Q-14 -14 -28 14 M22 0 Q-4 -28 24 -22 M22 0 Q56 -20 66 8 M22 0 Q48 4 54 28" fill="none" stroke="#16a34a" stroke-width="10" stroke-linecap="round"/>
      </g>`;
    body = `
      ${sky.rect}
      <rect x="0" y="168" width="640" height="52" fill="#06b6d4"/>
      <line x1="40" y1="186" x2="140" y2="186" stroke="#ffffff" stroke-width="3" opacity="0.65" stroke-linecap="round"/>
      <line x1="440" y1="194" x2="560" y2="194" stroke="#ffffff" stroke-width="3" opacity="0.65" stroke-linecap="round"/>
      ${palm(68, 128, 1)}${palm(572, 124, -1)}
      <rect x="0" y="212" width="640" height="24" fill="${color}" stroke="${INK}" stroke-width="2.6"/>
      <rect x="0" y="236" width="640" height="124" fill="#22c55e" stroke="${INK}" stroke-width="2.6"/>
      <path d="M160 360 Q320 270 480 360 Z" fill="#f59e0b" stroke="${INK}" stroke-width="2.4"/>`;
  }

  // 15. themePark（デート：テーマパーク）
  else if (sid === 'themePark') {
    const sky = makeSky(time, rng, 240);
    defs = sky.defs;
    let gondolas = '';
    for (let i = 0; i < 8; i++) {
      const a = (i * 45) * Math.PI / 180;
      const gx = 488 + Math.cos(a) * 86;
      const gy = 148 + Math.sin(a) * 86;
      gondolas += `<line x1="488" y1="148" x2="${gx.toFixed(1)}" y2="${gy.toFixed(1)}" stroke="#ffffff" stroke-width="2.2"/>
        <circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="9" fill="${i % 2 === 0 ? '#fb7185' : '#38bdf8'}" stroke="${INK}" stroke-width="2"/>`;
    }
    body = `
      ${sky.rect}
      <path d="M444 268 L488 148 L532 268" fill="none" stroke="#64748b" stroke-width="8" stroke-linecap="round"/>
      <circle cx="488" cy="148" r="86" fill="none" stroke="#ffffff" stroke-width="5"/>
      <circle cx="488" cy="148" r="86" fill="none" stroke="${INK}" stroke-width="2.2"/>
      ${gondolas}
      <circle cx="488" cy="148" r="12" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>
      <polygon points="48,180 144,120 240,180" fill="#f43f5e" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="96,180 144,120 192,180" fill="#fef08a" stroke="${INK}" stroke-width="2.4"/>
      <rect x="64" y="180" width="160" height="72" fill="#fffbeb" stroke="${INK}" stroke-width="2.6"/>
      <line x1="100" y1="180" x2="100" y2="252" stroke="#facc15" stroke-width="4"/>
      <line x1="144" y1="180" x2="144" y2="252" stroke="#facc15" stroke-width="4"/>
      <line x1="188" y1="180" x2="188" y2="252" stroke="#facc15" stroke-width="4"/>
      <rect x="0" y="252" width="640" height="108" fill="#fbcfe8" stroke="${INK}" stroke-width="2.6"/>`;
  }

  // 16. onsen（温泉・和室から見える庭と湯けむり）
  else if (sid === 'onsen') {
    const sky = makeSky(time, rng, 200);
    defs = sky.defs;
    body = `
      ${sky.rect}
      <path d="M0 176 Q180 122 360 166 Q510 124 640 170 L640 246 L0 246 Z" fill="#14532d"/>
      <ellipse cx="320" cy="236" rx="210" ry="38" fill="#7dd3fc" stroke="${INK}" stroke-width="2.6"/>
      <g class="steam" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.72">
        <path d="M232 222 Q220 190 238 164"/><path d="M320 218 Q334 184 316 154"/><path d="M408 224 Q396 194 414 166"/>
      </g>
      <rect x="122" y="176" width="24" height="44" fill="#94a3b8" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="108,176 134,158 160,176" fill="#64748b" stroke="${INK}" stroke-width="2.2"/>
      <rect x="128" y="182" width="12" height="12" fill="#fef08a"/>
      <rect x="0" y="0" width="58" height="360" fill="#fef9c3" stroke="${INK}" stroke-width="3"/>
      <rect x="582" y="0" width="58" height="360" fill="#fef9c3" stroke="${INK}" stroke-width="3"/>
      <rect x="0" y="276" width="640" height="84" fill="#d9f99d" stroke="${INK}" stroke-width="3"/>
      <rect x="0" y="270" width="640" height="12" fill="#78350f" stroke="${INK}" stroke-width="2.4"/>`;
  }

  // 17. proposal（プロポーズ：夜景の展望台＆手前の指輪置きスペース）
  else if (sid === 'proposal') {
    const sky = makeSky('night', rng, 236);
    defs = sky.defs;
    let skyline = '';
    for (let i = 0; i < 16; i++) {
      const bx = i * 42;
      const bh = 44 + Math.floor(rng() * 88);
      skyline += `<rect x="${bx}" y="${236 - bh}" width="38" height="${bh}" fill="#0f172a" stroke="#1e293b" stroke-width="1.6"/>`;
      for (let wy = 236 - bh + 10; wy < 224; wy += 16) {
        if (rng() > 0.35) skyline += `<rect x="${bx + 7}" y="${wy}" width="7" height="7" fill="#fde047" opacity="0.85"/>`;
        if (rng() > 0.35) skyline += `<rect x="${bx + 22}" y="${wy}" width="7" height="7" fill="#38bdf8" opacity="0.75"/>`;
      }
    }
    body = `
      ${sky.rect}
      <circle cx="520" cy="64" r="24" fill="#fef9c3" opacity="0.9"/>
      ${skyline}
      <rect x="0" y="236" width="640" height="124" fill="#1e293b"/>
      <line x1="0" y1="246" x2="640" y2="246" stroke="#94a3b8" stroke-width="6"/>
      <rect x="0" y="294" width="640" height="66" fill="#334155" stroke="${INK}" stroke-width="2.8"/>
      <ellipse cx="320" cy="328" rx="68" ry="16" fill="#fef08a" opacity="0.22" class="sparkle"/>`;
  }

  // 18. chapel（結婚式チャペル：plain / normal / gorgeous）
  else if (sid === 'chapel') {
    const tier = variant === 'gorgeous' ? 3 : (variant === 'plain' ? 1 : 2);
    body = `
      <rect width="640" height="360" fill="#fffbeb"/>
      <path d="M250 220 V96 A70 70 0 0 1 390 96 V220 Z" fill="#bae6fd" stroke="${INK}" stroke-width="3"/>
      <line x1="320" y1="26" x2="320" y2="220" stroke="${INK}" stroke-width="2.6"/>
      <line x1="250" y1="126" x2="390" y2="126" stroke="${INK}" stroke-width="2.6"/>
      <circle cx="320" cy="86" r="22" fill="#fde047" stroke="${INK}" stroke-width="2.2"/>
      <rect x="0" y="232" width="640" height="128" fill="#fef3c7" stroke="${INK}" stroke-width="2.6"/>
      <polygon points="244,232 396,232 468,360 172,360" fill="${tier === 3 ? '#e11d48' : '#ffffff'}" stroke="${INK}" stroke-width="2.4"/>
      <rect x="24" y="256" width="150" height="32" rx="4" fill="#92400e" stroke="${INK}" stroke-width="2.6"/>
      <rect x="466" y="256" width="150" height="32" rx="4" fill="#92400e" stroke="${INK}" stroke-width="2.6"/>`;
    if (tier >= 2) {
      body += `
        <circle cx="176" cy="256" r="11" fill="#fb7185" stroke="${INK}" stroke-width="2"/>
        <circle cx="464" cy="256" r="11" fill="#fb7185" stroke="${INK}" stroke-width="2"/>
        <polygon points="250,26 390,26 480,360 160,360" fill="#fef9c3" opacity="0.22"/>`;
    }
    if (tier === 3) {
      body += `
        <path d="M180 232 V110 A140 96 0 0 1 460 110 V232" fill="none" stroke="#22c55e" stroke-width="12"/>
        <circle cx="204" cy="94" r="14" fill="#fb7185" stroke="${INK}" stroke-width="2"/>
        <circle cx="320" cy="18" r="16" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
        <circle cx="436" cy="94" r="14" fill="#f9a8d4" stroke="${INK}" stroke-width="2"/>
        <circle cx="262" cy="40" r="12" fill="#fde047" stroke="${INK}" stroke-width="2"/>
        <circle cx="378" cy="40" r="12" fill="#fde047" stroke="${INK}" stroke-width="2"/>
        ${confettiLayer(rng, false, 24)}`;
    }
  }

  // 19. tabloidCover（週刊誌表紙風：文字なし見出し帯＋モノクロ写真枠）
  else if (sid === 'tabloidCover') {
    body = `
      <rect width="640" height="360" fill="#f8fafc"/>
      <rect x="18" y="18" width="604" height="324" rx="6" fill="#ffffff" stroke="${INK}" stroke-width="4"/>
      <rect x="32" y="30" width="576" height="44" rx="4" fill="#dc2626" stroke="${INK}" stroke-width="2.6"/>
      <rect x="46" y="42" width="180" height="20" rx="3" fill="#ffffff" opacity="0.9"/>
      <rect x="180" y="92" width="280" height="224" rx="4" fill="#e2e8f0" stroke="${INK}" stroke-width="3.5"/>
      <rect x="190" y="102" width="260" height="204" fill="#cbd5e1"/>
      <rect x="32" y="96" width="128" height="34" rx="3" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>
      <rect x="32" y="144" width="128" height="22" rx="3" fill="#1e293b"/>
      <rect x="32" y="176" width="112" height="18" rx="3" fill="#dc2626"/>
      <rect x="480" y="96" width="128" height="34" rx="3" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>
      <rect x="480" y="144" width="128" height="22" rx="3" fill="#1e293b"/>
      <rect x="480" y="176" width="112" height="18" rx="3" fill="#dc2626"/>
      <g fill="${INK}">
        <rect x="524" y="280" width="4" height="34"/><rect x="532" y="280" width="8" height="34"/>
        <rect x="544" y="280" width="3" height="34"/><rect x="551" y="280" width="6" height="34"/>
        <rect x="562" y="280" width="4" height="34"/><rect x="570" y="280" width="9" height="34"/>
        <rect x="583" y="280" width="4" height="34"/>
      </g>`;
  }

  // 20. modernGym（海外の最新ジム）
  else if (sid === 'modernGym') {
    const sky = makeSky(time, rng, 190);
    defs = sky.defs;
    body = `
      <rect width="640" height="360" fill="#1e293b"/>
      <rect x="30" y="24" width="580" height="178" rx="6" fill="${sky.p.mid}" stroke="${INK}" stroke-width="3"/>
      <line x1="220" y1="24" x2="220" y2="202" stroke="#334155" stroke-width="4"/>
      <line x1="420" y1="24" x2="420" y2="202" stroke="#334155" stroke-width="4"/>
      <rect x="0" y="214" width="640" height="146" fill="#334155" stroke="${INK}" stroke-width="2.6"/>
      <rect x="0" y="282" width="640" height="54" fill="#16a34a" opacity="0.85"/>
      <line x1="0" y1="309" x2="640" y2="309" stroke="#ffffff" stroke-width="2.6" stroke-dasharray="14 10"/>
      <rect x="44" y="120" width="12" height="140" fill="#0f172a" stroke="${INK}" stroke-width="2"/>
      <rect x="148" y="120" width="12" height="140" fill="#0f172a" stroke="${INK}" stroke-width="2"/>
      <line x1="30" y1="162" x2="174" y2="162" stroke="#cbd5e1" stroke-width="6"/>
      <circle cx="34" cy="162" r="16" fill="${color}" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="170" cy="162" r="16" fill="${color}" stroke="${INK}" stroke-width="2.4"/>
      <rect x="470" y="210" width="140" height="46" rx="4" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="496" cy="212" r="10" fill="#64748b" stroke="${INK}" stroke-width="2"/>
      <circle cx="540" cy="212" r="12" fill="#64748b" stroke="${INK}" stroke-width="2"/>
      <circle cx="586" cy="212" r="14" fill="#64748b" stroke="${INK}" stroke-width="2"/>`;
  }

  // 21. nursery（新生児室・ガラス越しのベビーベッド）
  else if (sid === 'nursery') {
    body = `
      <rect width="640" height="360" fill="#fff1f2"/>
      <rect x="34" y="28" width="572" height="288" rx="10" fill="#fefce8" stroke="#94a3b8" stroke-width="8"/>
      <rect x="206" y="186" width="228" height="94" rx="8" fill="#ffffff" stroke="${INK}" stroke-width="3"/>
      <rect x="216" y="236" width="208" height="34" rx="6" fill="#fbcfe8" stroke="${INK}" stroke-width="2.2"/>
      <g stroke="${INK}" stroke-width="2.4">
        <line x1="238" y1="186" x2="238" y2="274"/><line x1="270" y1="186" x2="270" y2="274"/>
        <line x1="302" y1="186" x2="302" y2="274"/><line x1="334" y1="186" x2="334" y2="274"/>
        <line x1="366" y1="186" x2="366" y2="274"/><line x1="398" y1="186" x2="398" y2="274"/>
      </g>
      <line x1="320" y1="36" x2="320" y2="96" stroke="#94a3b8" stroke-width="2.6"/>
      <line x1="264" y1="96" x2="376" y2="96" stroke="#94a3b8" stroke-width="3"/>
      <circle cx="268" cy="120" r="10" fill="#fde047" stroke="${INK}" stroke-width="2"/>
      <circle cx="320" cy="126" r="10" fill="#38bdf8" stroke="${INK}" stroke-width="2"/>
      <circle cx="372" cy="120" r="10" fill="#fb7185" stroke="${INK}" stroke-width="2"/>
      <polygon points="84,34 156,34 84,310 38,310" fill="#ffffff" opacity="0.34"/>
      <polygon points="178,34 204,34 132,310 106,310" fill="#ffffff" opacity="0.22"/>`;
  }

  // 22. raceTrack（ギャンブル：horse 競馬場 / boat 競艇場）
  else if (sid === 'raceTrack') {
    const isBoat = variant === 'boat';
    const sky = makeSky(time, rng, 160);
    defs = sky.defs;
    body = `
      ${sky.rect}
      <path d="M0 156 L40 94 L600 94 L640 156 Z" fill="#e2e8f0" stroke="${INK}" stroke-width="2.8"/>
      <rect x="196" y="102" width="248" height="44" rx="4" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="236" cy="124" r="6" fill="#22c55e"/><circle cx="268" cy="124" r="6" fill="#ef4444"/><circle cx="300" cy="124" r="6" fill="#facc15"/>
      ${isBoat
        ? `<rect x="0" y="160" width="640" height="200" fill="#0284c7" stroke="${INK}" stroke-width="2.6"/>
           <path d="M40 220 Q160 208 280 220 T520 220" fill="none" stroke="#bae6fd" stroke-width="4" opacity="0.7"/>
           <path d="M90 278 Q220 264 360 278 T610 278" fill="none" stroke="#bae6fd" stroke-width="4" opacity="0.7"/>
           <polygon points="150,248 164,218 178,248" fill="#ef4444" stroke="${INK}" stroke-width="2.4"/>
           <polygon points="464,248 478,218 492,248" fill="#facc15" stroke="${INK}" stroke-width="2.4"/>`
        : `<rect x="0" y="160" width="640" height="200" fill="#22c55e" stroke="${INK}" stroke-width="2.6"/>
           <rect x="0" y="218" width="640" height="68" fill="#d97706" opacity="0.65"/>
           <line x1="0" y1="216" x2="640" y2="216" stroke="#ffffff" stroke-width="7"/>
           <line x1="0" y1="288" x2="640" y2="288" stroke="#ffffff" stroke-width="7"/>
           <rect x="314" y="170" width="12" height="122" fill="#ef4444" stroke="${INK}" stroke-width="2.2"/>
           <circle cx="320" cy="170" r="12" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>`}`;
  }

  // 23. cmStudio（CM撮影スタジオ：グリーンバック＋照明＋カメラ）
  else if (sid === 'cmStudio') {
    body = `
      <rect width="640" height="360" fill="#1e293b"/>
      <path d="M96 42 H544 V250 Q544 282 512 282 H128 Q96 282 96 250 Z" fill="#22c55e" stroke="${INK}" stroke-width="3"/>
      <line x1="40" y1="28" x2="600" y2="28" stroke="#64748b" stroke-width="8"/>
      <polygon points="150,28 180,28 190,54 140,54" fill="#334155" stroke="${INK}" stroke-width="2.4"/>
      <polygon points="140,54 190,54 240,170 90,170" fill="#fef9c3" opacity="0.18"/>
      <polygon points="460,28 490,28 500,54 450,54" fill="#334155" stroke="${INK}" stroke-width="2.4"/>
      <polygon points="450,54 500,54 550,170 400,170" fill="#fef9c3" opacity="0.18"/>
      <rect x="26" y="218" width="66" height="44" rx="6" fill="#0f172a" stroke="${INK}" stroke-width="2.6"/>
      <polygon points="92,226 116,216 116,264 92,254" fill="#334155" stroke="${INK}" stroke-width="2.4"/>
      <line x1="58" y1="262" x2="36" y2="354" stroke="#64748b" stroke-width="6"/>
      <line x1="58" y1="262" x2="80" y2="354" stroke="#64748b" stroke-width="6"/>
      <g transform="translate(544,296) rotate(-10)">
        <rect x="-32" y="-18" width="64" height="44" rx="3" fill="#0f172a" stroke="${INK}" stroke-width="2.4"/>
        <rect x="-32" y="-26" width="64" height="12" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
        <line x1="-18" y1="-26" x2="-10" y2="-14" stroke="${INK}" stroke-width="5"/>
        <line x1="2" y1="-26" x2="10" y2="-14" stroke="${INK}" stroke-width="5"/>
        <line x1="22" y1="-26" x2="30" y2="-14" stroke="${INK}" stroke-width="5"/>
      </g>`;
  }

  // 24. baseballClinic（野球教室・小さな子どもシルエット）
  else if (sid === 'baseballClinic') {
    const sky = makeSky(time, rng, 178);
    defs = sky.defs;
    const kidSil = (kx, ky) => `
      <g fill="#334155" opacity="0.72">
        <circle cx="${kx}" cy="${ky - 16}" r="7"/>
        <path d="M${kx - 9} ${ky + 8} Q${kx} ${ky - 8} ${kx + 9} ${ky + 8} Z"/>
      </g>`;
    body = `
      ${sky.rect}
      <path d="M0 170 Q320 144 640 170 L640 202 L0 202 Z" fill="#15803d"/>
      <rect x="0" y="202" width="640" height="158" fill="#4ade80" stroke="${INK}" stroke-width="2.6"/>
      <path d="M120 360 Q320 264 520 360 Z" fill="#eab308" opacity="0.65"/>
      ${kidSil(76, 232)}${kidSil(112, 236)}${kidSil(148, 234)}
      ${kidSil(494, 234)}${kidSil(530, 236)}${kidSil(566, 232)}
      <rect x="530" y="286" width="54" height="44" rx="4" fill="${color}" stroke="${INK}" stroke-width="2.6"/>
      <circle cx="545" cy="284" r="7" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="560" cy="282" r="7" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="572" cy="285" r="7" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>`;
  }

  // 25. allStar（オールスター：特別装飾スタンド＆花火）
  else if (sid === 'allStar') {
    const sky = makeSky('night', rng, 178);
    defs = sky.defs;
    const starPts = (sx, sy, r) => {
      let pts = '';
      for (let i = 0; i < 10; i++) {
        const ang = (i * 36 - 90) * Math.PI / 180;
        const rad = i % 2 === 0 ? r : r * 0.44;
        pts += `${(sx + Math.cos(ang) * rad).toFixed(1)},${(sy + Math.sin(ang) * rad).toFixed(1)} `;
      }
      return `<polygon points="${pts.trim()}" fill="#facc15" stroke="${INK}" stroke-width="2"/>`;
    };
    body = `
      ${sky.rect}
      <g class="sparkle" stroke-width="2.6" stroke-linecap="round">
        <g stroke="#fb7185" transform="translate(116,68)">
          <line x1="0" y1="-26" x2="0" y2="-10"/><line x1="0" y1="10" x2="0" y2="26"/>
          <line x1="-26" y1="0" x2="-10" y2="0"/><line x1="10" y1="0" x2="26" y2="0"/>
          <line x1="-18" y1="-18" x2="-8" y2="-8"/><line x1="8" y1="8" x2="18" y2="18"/>
          <line x1="18" y1="-18" x2="8" y2="-8"/><line x1="-8" y1="8" x2="-18" y2="18"/>
        </g>
        <g stroke="#38bdf8" transform="translate(524,62)">
          <line x1="0" y1="-24" x2="0" y2="-9"/><line x1="0" y1="9" x2="0" y2="24"/>
          <line x1="-24" y1="0" x2="-9" y2="0"/><line x1="9" y1="0" x2="24" y2="0"/>
          <line x1="-16" y1="-16" x2="-7" y2="-7"/><line x1="7" y1="7" x2="16" y2="16"/>
          <line x1="16" y1="-16" x2="7" y2="-7"/><line x1="-7" y1="7" x2="-16" y2="16"/>
        </g>
      </g>
      ${lightTower(70, 80, true)}${lightTower(570, 80, true)}
      <path d="M0 144 Q320 104 640 144 L640 232 L0 232 Z" fill="#1e293b" stroke="${INK}" stroke-width="3"/>
      <path d="M0 174 Q320 142 640 174" fill="none" stroke="#facc15" stroke-width="8"/>
      <path d="M0 184 Q320 152 640 184" fill="none" stroke="#38bdf8" stroke-width="5"/>
      ${starPts(320, 118, 28)}${starPts(214, 134, 16)}${starPts(426, 134, 16)}
      <rect x="0" y="232" width="640" height="128" fill="#15803d" stroke="${INK}" stroke-width="2.6"/>
      <path d="M180 360 Q320 272 460 360 Z" fill="#b45309" stroke="${INK}" stroke-width="2.4"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360" role="img">
  ${defs ? `<defs>${defs}</defs>` : ''}
  ${body}
</svg>`;
}

export function renderSceneSVG(sceneId, opts) {
  return sceneSvg(sceneId, opts);
}
