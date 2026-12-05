/**
 * mascotSvg.js — 野球マイライフ 球団マスコット（全身・透過）SVG ジェネレーター (viewBox: 0 0 200 200)
 *
 * export:
 * - mascotSvg({ motif, color, ink, letter, pose, seed })
 * - MASCOT_MOTIFS (18種)
 * - MASCOT_POSES ('normal' | 'cheer' | 'wave')
 *
 * 引数一覧:
 * @param {object} [options]
 * @param {string} [options.motif='bird']
 *   'bird'|'deer'|'bear'|'wolf'|'lion'|'tiger'|'cat'|'dog'|'rabbit'|
 *   'fish'|'dolphin'|'crab'|'turtle'|'dragon'|'star'|'sun'|'cloud'|'fruit'
 * @param {string} [options.color='#ea580c'] 球団の地の色
 * @param {string} [options.ink='#ffffff']   球団色上の文字・ライン色
 * @param {string} [options.letter='P']      胸のユニフォーム頭文字（1〜3文字）
 * @param {string} [options.pose='normal']   'normal' | 'cheer' | 'wave'
 * @param {number|string} [options.seed=1]   決定論シード値
 * @returns {string} 純SVG文字列（背景透過）
 */

import { INK, escXml, sanitizeLetter, shadeHex, autoInk } from './svgCore.js';

export const MASCOT_MOTIFS = [
  'bird', 'deer', 'bear', 'wolf', 'lion', 'tiger', 'cat', 'dog', 'rabbit',
  'fish', 'dolphin', 'crab', 'turtle', 'dragon', 'star', 'sun', 'cloud', 'fruit',
];

export const MASCOT_POSES = ['normal', 'cheer', 'wave'];

const MOTIF_PALETTE = {
  bird:    { fur: '#f97316', sub: '#fef3c7', accent: '#ef4444' },
  deer:    { fur: '#c68642', sub: '#fef3c7', accent: '#78350f' },
  bear:    { fur: '#9a5b32', sub: '#fde68a', accent: '#5c3317' },
  wolf:    { fur: '#64748b', sub: '#f1f5f9', accent: '#334155' },
  lion:    { fur: '#f59e0b', sub: '#fef3c7', accent: '#b45309' },
  tiger:   { fur: '#fb923c', sub: '#fef9c3', accent: '#1e293b' },
  cat:     { fur: '#f8fafc', sub: '#fce7f3', accent: '#94a3b8' },
  dog:     { fur: '#d99b52', sub: '#fef3c7', accent: '#7c4a1d' },
  rabbit:  { fur: '#ffffff', sub: '#fbcfe8', accent: '#f472b6' },
  fish:    { fur: '#38bdf8', sub: '#e0f2fe', accent: '#0284c7' },
  dolphin: { fur: '#60a5fa', sub: '#f8fafc', accent: '#2563eb' },
  crab:    { fur: '#ef4444', sub: '#fee2e2', accent: '#b91c1c' },
  turtle:  { fur: '#4ade80', sub: '#dcfce7', accent: '#15803d' },
  dragon:  { fur: '#10b981', sub: '#fef08a', accent: '#047857' },
  star:    { fur: '#facc15', sub: '#fef9c3', accent: '#eab308' },
  sun:     { fur: '#fbbf24', sub: '#fef3c7', accent: '#f97316' },
  cloud:   { fur: '#f8fafc', sub: '#e0f2fe', accent: '#93c5fd' },
  fruit:   { fur: '#fb7185', sub: '#ffe4e6', accent: '#22c55e' },
};

function renderArms(pose, fur, pawColor, motif) {
  const sw = 3.2;
  const isCrab = motif === 'crab';
  const clawL = isCrab
    ? `<path d="M40 100 C24 90, 26 70, 42 78 L38 86 L46 84 C52 94, 48 104, 40 100 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`
    : '';
  const clawR = isCrab
    ? `<path d="M160 100 C176 90, 174 70, 158 78 L162 86 L154 84 C148 94, 152 104, 160 100 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`
    : '';

  if (pose === 'cheer') {
    if (isCrab) {
      return `
        <path d="M62 126 L44 96" stroke="${fur}" stroke-width="14" stroke-linecap="round"/>
        <path d="M62 126 L44 96" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round"/>
        ${clawL}
        <path d="M138 126 L156 96" stroke="${fur}" stroke-width="14" stroke-linecap="round"/>
        <path d="M138 126 L156 96" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round"/>
        ${clawR}`;
    }
    return `
      <path d="M62 128 C44 114, 34 94, 42 82 C48 74, 60 80, 62 96 L70 116 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <circle cx="46" cy="84" r="9" fill="${pawColor}" stroke="${INK}" stroke-width="${sw}"/>
      <path d="M138 128 C156 114, 166 94, 158 82 C152 74, 140 80, 138 96 L130 116 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <circle cx="154" cy="84" r="9" fill="${pawColor}" stroke="${INK}" stroke-width="${sw}"/>`;
  }
  if (pose === 'wave') {
    return `
      <path d="M64 126 C48 134, 42 150, 52 156 C60 160, 68 148, 70 136 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <g class="wave">
        <path d="M136 124 C156 112, 168 92, 158 80 C150 72, 138 80, 136 96 L128 114 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
        ${isCrab ? clawR : `<circle cx="156" cy="82" r="9.5" fill="${pawColor}" stroke="${INK}" stroke-width="${sw}"/>`}
      </g>`;
  }
  // normal
  return `
    <path d="M64 126 C46 134, 42 152, 52 157 C60 161, 68 148, 70 136 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M136 126 C154 134, 158 152, 148 157 C140 161, 132 148, 130 136 Z" fill="${fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}

function renderBackProps(motif, p) {
  const sw = 3.2;
  if (motif === 'turtle') {
    return `
      <ellipse cx="100" cy="138" rx="48" ry="38" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}"/>
      <ellipse cx="100" cy="138" rx="38" ry="28" fill="#16a34a" stroke="${INK}" stroke-width="2.2"/>`;
  }
  if (motif === 'lion') {
    let petals = '';
    for (let i = 0; i < 12; i++) {
      const ang = (i * 30) * Math.PI / 180;
      const mx = 100 + Math.cos(ang) * 44;
      const my = 76 + Math.sin(ang) * 40;
      petals += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="15" fill="${p.accent}" stroke="${INK}" stroke-width="3"/>`;
    }
    return petals;
  }
  if (motif === 'sun') {
    let rays = '';
    for (let i = 0; i < 12; i++) {
      const ang = (i * 30) * Math.PI / 180;
      const x1 = 100 + Math.cos(ang) * 54;
      const y1 = 76 + Math.sin(ang) * 50;
      const x2 = 100 + Math.cos(ang + 0.16) * 38;
      const y2 = 76 + Math.sin(ang + 0.16) * 35;
      const x3 = 100 + Math.cos(ang - 0.16) * 38;
      const y3 = 76 + Math.sin(ang - 0.16) * 35;
      rays += `<polygon points="${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)}" fill="${p.accent}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
    }
    return rays;
  }
  if (motif === 'dragon') {
    return `
      <path d="M62 124 L32 104 L42 132 L30 144 L64 146 Z" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M138 124 L168 104 L158 132 L170 144 L136 146 Z" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  if (motif === 'cat' || motif === 'dog' || motif === 'wolf' || motif === 'tiger') {
    return `<path d="M134 156 C158 156, 170 138, 162 124" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
      <path d="M134 156 C158 156, 170 138, 162 124" fill="none" stroke="${p.fur}" stroke-width="5.5" stroke-linecap="round"/>`;
  }
  if (motif === 'fish' || motif === 'dolphin') {
    return `<path d="M132 148 L166 132 L158 152 L168 168 L132 158 Z" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  return '';
}

function renderHeadShape(motif, p, color, ink) {
  const sw = 3.2;
  let ears = '';
  let faceBase = `<ellipse cx="100" cy="76" rx="42" ry="37" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>`;
  let extraFace = '';

  if (motif === 'bird') {
    ears = `<path d="M84 42 L94 22 L102 36 L112 20 L118 42 Z" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    extraFace = `<polygon points="100,78 90,88 100,96 110,88" fill="#facc15" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
  } else if (motif === 'deer') {
    ears = `
      <path d="M76 44 L66 18 M70 30 L56 26 M72 24 L78 14" stroke="${p.accent}" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M124 44 L134 18 M130 30 L144 26 M128 24 L122 14" stroke="${p.accent}" stroke-width="5.5" stroke-linecap="round"/>
      <ellipse cx="60" cy="58" rx="12" ry="7" transform="rotate(-25 60 58)" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <ellipse cx="140" cy="58" rx="12" ry="7" transform="rotate(25 140 58)" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>`;
    extraFace = `<ellipse cx="100" cy="88" rx="18" ry="13" fill="${p.sub}" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="100" cy="83" rx="6" ry="4" fill="${INK}"/>`;
  } else if (motif === 'bear') {
    ears = `
      <circle cx="66" cy="48" r="14" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="66" cy="48" r="7" fill="${p.sub}"/>
      <circle cx="134" cy="48" r="14" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="134" cy="48" r="7" fill="${p.sub}"/>`;
    extraFace = `<ellipse cx="100" cy="88" rx="17" ry="13" fill="${p.sub}" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="100" cy="83" rx="6" ry="4" fill="${INK}"/>`;
  } else if (motif === 'wolf') {
    ears = `
      <polygon points="62,62 56,28 84,46" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="138,62 144,28 116,46" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    extraFace = `<path d="M62 82 Q100 108 138 82 Q128 114 100 113 Q72 114 62 82 Z" fill="${p.sub}"/>
      <polygon points="100,82 94,88 106,88" fill="${INK}"/>`;
  } else if (motif === 'lion') {
    ears = `
      <circle cx="68" cy="48" r="11" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="132" cy="48" r="11" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>`;
    extraFace = `<ellipse cx="100" cy="88" rx="16" ry="12" fill="${p.sub}" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="100,82 94,88 106,88" fill="${INK}"/>`;
  } else if (motif === 'tiger') {
    ears = `
      <circle cx="68" cy="46" r="12" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="132" cy="46" r="12" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>`;
    extraFace = `
      <path d="M90 42 L94 54 M100 40 L100 54 M110 42 L106 54" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M60 72 L72 74 M60 82 L72 82 M140 72 L128 74 M140 82 L128 82" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="100" cy="89" rx="16" ry="11" fill="${p.sub}" stroke="${INK}" stroke-width="2.2"/>
      <polygon points="100,83 94,89 106,89" fill="${INK}"/>`;
  } else if (motif === 'cat') {
    ears = `
      <polygon points="64,60 60,30 86,44" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="67,54 65,38 80,46" fill="${p.sub}"/>
      <polygon points="136,60 140,30 114,44" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="133,54 135,38 120,46" fill="${p.sub}"/>`;
    extraFace = `
      <path d="M58 80 L74 82 M58 88 L74 88 M142 80 L126 82 M142 88 L126 88" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      <polygon points="100,82 95,86 105,86" fill="#fb7185"/>`;
  } else if (motif === 'dog') {
    ears = `
      <ellipse cx="56" cy="74" rx="12" ry="22" transform="rotate(14 56 74)" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}"/>
      <ellipse cx="144" cy="74" rx="12" ry="22" transform="rotate(-14 144 74)" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}"/>`;
    extraFace = `<ellipse cx="100" cy="88" rx="17" ry="12" fill="${p.sub}" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="100" cy="82" rx="6.5" ry="4.2" fill="${INK}"/>`;
  } else if (motif === 'rabbit') {
    ears = `
      <ellipse cx="80" cy="28" rx="10" ry="24" transform="rotate(-10 80 28)" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <ellipse cx="80" cy="29" rx="5" ry="15" transform="rotate(-10 80 29)" fill="${p.sub}"/>
      <ellipse cx="120" cy="28" rx="10" ry="24" transform="rotate(10 120 28)" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
      <ellipse cx="120" cy="29" rx="5" ry="15" transform="rotate(10 120 29)" fill="${p.sub}"/>`;
    extraFace = `<polygon points="100,82 96,86 104,86" fill="#f472b6"/>`;
  } else if (motif === 'fish' || motif === 'dolphin') {
    ears = `<path d="M88 42 C96 20, 114 22, 114 42 Z" fill="${p.accent}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    extraFace = `<path d="M62 82 Q100 104 138 82 Q130 112 100 112 Q70 112 62 82 Z" fill="${p.sub}"/>`;
  } else if (motif === 'crab') {
    ears = `
      <line x1="82" y1="42" x2="76" y2="26" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="76" cy="24" r="9" fill="#ffffff" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="76" cy="24" r="4" fill="${INK}"/>
      <line x1="118" y1="42" x2="124" y2="26" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="124" cy="24" r="9" fill="#ffffff" stroke="${INK}" stroke-width="${sw}"/>
      <circle cx="124" cy="24" r="4" fill="${INK}"/>`;
    faceBase = `<ellipse cx="100" cy="78" rx="44" ry="34" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (motif === 'turtle') {
    faceBase = `<ellipse cx="100" cy="76" rx="40" ry="35" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>`;
  } else if (motif === 'dragon') {
    ears = `
      <path d="M74 44 L64 20 L84 38 Z" fill="#facc15" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M126 44 L136 20 L116 38 Z" fill="#facc15" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    extraFace = `<ellipse cx="100" cy="88" rx="18" ry="11" fill="${p.sub}" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="94" cy="85" r="2.2" fill="${INK}"/><circle cx="106" cy="85" r="2.2" fill="${INK}"/>`;
  } else if (motif === 'star') {
    faceBase = `<polygon points="100,22 115,54 150,58 124,82 132,116 100,99 68,116 76,82 50,58 85,54"
      fill="${p.fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else if (motif === 'cloud') {
    faceBase = `
      <path d="M62 96 C44 96, 42 70, 58 64 C56 44, 78 32, 94 42 C106 28, 134 36, 136 56 C154 60, 154 96, 134 96 Z"
        fill="${p.fur}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else if (motif === 'fruit') {
    ears = `
      <line x1="100" y1="39" x2="100" y2="24" stroke="#78350f" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="114" cy="28" rx="13" ry="7" transform="rotate(-24 114 28)" fill="${p.accent}" stroke="${INK}" stroke-width="2.8"/>`;
  }

  // ミニ野球帽（頭頂にちょこんと乗せる：star/crab/rabbitは斜め乗せで邪魔しない）
  const capAngle = (motif === 'rabbit' || motif === 'crab') ? 0 : -10;
  const capY = (motif === 'star' || motif === 'crab') ? 46 : 42;
  const miniCap = (motif === 'star' || motif === 'rabbit') ? '' : `
    <g transform="translate(100,${capY}) rotate(${capAngle})">
      <path d="M-20 4 C-20 -12, 20 -12, 20 4 Z" fill="${color}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M-24 4 Q0 -3 24 4 Q0 8 -24 4 Z" fill="${shadeHex(color, -0.2)}" stroke="${INK}" stroke-width="2.6"/>
      <circle cx="0" cy="-2" r="3" fill="${ink}"/>
    </g>`;

  // 共通のかわいい表情（crabは目が触角なのでほっぺと笑顔のみ）
  const eyes = motif === 'crab' ? '' : `
    <g class="blink">
      <circle cx="84" cy="72" r="5" fill="${INK}"/><circle cx="82.5" cy="70.5" r="1.8" fill="#ffffff"/>
      <circle cx="116" cy="72" r="5" fill="${INK}"/><circle cx="114.5" cy="70.5" r="1.8" fill="#ffffff"/>
    </g>`;
  const cheeks = `
    <ellipse cx="72" cy="82" rx="6.5" ry="4" fill="#fb7185" opacity="0.45"/>
    <ellipse cx="128" cy="82" rx="6.5" ry="4" fill="#fb7185" opacity="0.45"/>`;
  const smile = motif === 'bird' ? '' : `
    <path d="M90 92 Q100 102 110 92" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;

  return `${ears}${faceBase}${extraFace}${eyes}${cheeks}${smile}${miniCap}`;
}

/**
 * 球団マスコット（全身・背景透過）SVGを生成する
 */
export function mascotSvg({
  motif = 'bird',
  color = '#ea580c',
  ink = autoInk(color),
  letter = 'P',
  pose = 'normal',
  seed = 1,
} = {}) {
  const safeMotif = MASCOT_MOTIFS.includes(motif) ? motif : 'bird';
  const safePose = MASCOT_POSES.includes(pose) ? pose : 'normal';
  const safeLetter = sanitizeLetter(letter, 3);
  const p = MOTIF_PALETTE[safeMotif] || MOTIF_PALETTE.bird;
  const sw = 3.2;
  const cDark = shadeHex(color, -0.2);
  const fs = safeLetter.length === 1 ? 26 : (safeLetter.length === 2 ? 20 : 15);
  const _seedRef = seed; // deterministic signature reserved

  const backProps = renderBackProps(safeMotif, p);
  const arms = renderArms(safePose, p.fur, p.sub, safeMotif);
  const head = renderHeadShape(safeMotif, p, color, ink);

  // 接地影＋可愛い足（スパイク/靴）＋ユニフォーム着ぐるみ胴体
  const legs = `
    <ellipse cx="100" cy="186" rx="44" ry="8" fill="#0f172a" opacity="0.14"/>
    <rect x="74" y="162" width="18" height="18" rx="7" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
    <rect x="108" y="162" width="18" height="18" rx="7" fill="${p.fur}" stroke="${INK}" stroke-width="${sw}"/>
    <ellipse cx="82" cy="180" rx="14" ry="8" fill="${cDark}" stroke="${INK}" stroke-width="${sw}"/>
    <ellipse cx="118" cy="180" rx="14" ry="8" fill="${cDark}" stroke="${INK}" stroke-width="${sw}"/>`;

  const body = `
    <ellipse cx="100" cy="140" rx="40" ry="34" fill="${color}" stroke="${INK}" stroke-width="${sw}"/>
    <path d="M74 114 Q100 124 126 114" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M66 154 Q100 162 134 154" fill="none" stroke="${cDark}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="100" cy="142" r="20" fill="${ink}" fill-opacity="0.16"/>
    <text x="100" y="151" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif"
      font-size="${fs}" font-weight="900" fill="${ink}">${escXml(safeLetter)}</text>`;

  const cheerSparkles = safePose === 'cheer'
    ? `<g class="sparkle">
        <path d="M28 52 L31 60 L39 63 L31 66 L28 74 L25 66 L17 63 L25 60 Z" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>
        <path d="M172 48 L175 56 L183 59 L175 62 L172 70 L169 62 L161 59 L169 56 Z" fill="#facc15" stroke="${INK}" stroke-width="1.8"/>
      </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" data-seed="${escXml(_seedRef)}" role="img">
  ${backProps}
  ${legs}
  ${arms}
  ${body}
  ${head}
  ${cheerSparkles}
</svg>`;
}
