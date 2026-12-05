// 選手のアイコン（SVG で描く。画像素材は使わない）
// 外見は look.js（p.look または選手 id から決定）、ユニと帽子は球団の色、表情は体調で変わる
import { CONFIG } from "../core/config.js";
import { ageStageOf, lookOf, normalizeLook } from "../core/look.js";

const NS = "http://www.w3.org/2000/svg";
let svgUid = 0;

/** SVG の文字に入れる前に、記号を無害な形にする（名前はプレイヤーが入力するため） */
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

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

function bodyMetrics(bodyType, isF) {
  if (bodyType === "slim") {
    return isF
      ? { fW: 34, jawY: 138, neckW: 16, shL: 48, shR: 152, shY: 156, eyeDx: 16, capSx: 0.92 }
      : { fW: 35, jawY: 141, neckW: 20, shL: 44, shR: 156, shY: 154, eyeDx: 17, capSx: 0.94 };
  }
  if (bodyType === "muscular") {
    return isF
      ? { fW: 38, jawY: 140, neckW: 20, shL: 36, shR: 164, shY: 152, eyeDx: 18, capSx: 1.0 }
      : { fW: 42, jawY: 144, neckW: 32, shL: 24, shR: 176, shY: 146, eyeDx: 19, capSx: 1.04 };
  }
  if (bodyType === "chubby") {
    return isF
      ? { fW: 43, jawY: 143, neckW: 26, shL: 30, shR: 170, shY: 152, eyeDx: 19, capSx: 1.04 }
      : { fW: 46, jawY: 146, neckW: 36, shL: 20, shR: 180, shY: 148, eyeDx: 20, capSx: 1.07 };
  }
  return isF
    ? { fW: 37, jawY: 139, neckW: 18, shL: 42, shR: 158, shY: 154, eyeDx: 17, capSx: 0.96 }
    : { fW: 40, jawY: 142, neckW: 26, shL: 34, shR: 166, shY: 150, eyeDx: 18, capSx: 1.0 };
}

function renderBackHair(hs, earL, earR, hairHex, SM, SS) {
  if (hs === "long-straight" || hs === "long-hair") {
    return `<path d="M${earL - 8},76 C${earL - 16},114 ${earL - 14},158 ${earL - 2},176 L${earR + 2},176 C${earR + 14},158 ${earR + 16},114 ${earR + 8},76 C${earR},42 126,34 100,34 C74,34 ${earL},42 ${earL - 8},76 Z" fill="${hairHex}" ${SM}/>`;
  }
  if (hs === "wavy-long") {
    return `<path d="M${earL - 10},78 C${earL - 22},102 ${earL - 10},126 ${earL - 18},150 C${earL - 22},164 ${earL - 8},178 ${earL + 4},178 L${earR - 4},178 C${earR + 8},178 ${earR + 22},164 ${earR + 18},150 C${earR + 10},126 ${earR + 22},102 ${earR + 10},78 C${earR + 2},42 126,34 100,34 C74,34 ${earL - 2},42 ${earL - 10},78 Z" fill="${hairHex}" ${SM}/>`;
  }
  if (hs === "bob") {
    return `<path d="M${earL - 9},80 C${earL - 14},110 ${earL - 10},134 ${earL + 4},142 L${earR - 4},142 C${earR + 10},134 ${earR + 14},110 ${earR + 9},80 C${earR},42 126,36 100,36 C74,36 ${earL},42 ${earL - 9},80 Z" fill="${hairHex}" ${SM}/>`;
  }
  if (hs === "short-bob") {
    return `<path d="M${earL - 7},78 C${earL - 10},100 ${earL - 6},118 ${earL + 4},124 L${earR - 4},124 C${earR + 6},118 ${earR + 10},100 ${earR + 7},78 C${earR},44 124,38 100,38 C76,38 ${earL},44 ${earL - 7},78 Z" fill="${hairHex}" ${SM}/>`;
  }
  if (hs === "ponytail") {
    return `<path d="M${earR - 6},66 C${earR + 26},60 ${earR + 34},104 ${earR + 16},144 C${earR + 6},134 ${earR + 8},106 ${earR - 4},88 Z" fill="${hairHex}" ${SM}/>
      <circle cx="${earR - 2}" cy="70" r="6" fill="#ec4899" ${SS}/>`;
  }
  if (hs === "twintails") {
    return `<path d="M${earL + 2},74 C${earL - 24},72 ${earL - 30},112 ${earL - 14},142 C${earL - 4},134 ${earL - 4},110 ${earL + 4},92 Z" fill="${hairHex}" ${SM}/>
      <path d="M${earR - 2},74 C${earR + 24},72 ${earR + 30},112 ${earR + 14},142 C${earR + 4},134 ${earR + 4},110 ${earR - 4},92 Z" fill="${hairHex}" ${SM}/>
      <circle cx="${earL - 2}" cy="78" r="5.5" fill="#f43f5e" ${SS}/>
      <circle cx="${earR + 2}" cy="78" r="5.5" fill="#f43f5e" ${SS}/>`;
  }
  if (hs === "side-tail") {
    return `<path d="M${earL + 4},88 C${earL - 20},98 ${earL - 22},144 ${earL - 6},172 C${earL + 6},164 ${earL + 10},136 ${earL + 12},110 Z" fill="${hairHex}" ${SM}/>
      <circle cx="${earL}" cy="92" r="5.5" fill="#f59e0b" ${SS}/>`;
  }
  if (hs === "bun") {
    return `<circle cx="100" cy="34" r="19" fill="${hairHex}" ${SM}/>
      <path d="M84,42 Q100,48 116,42" fill="none" stroke="#f43f5e" stroke-width="4" stroke-linecap="round"/>`;
  }
  if (hs === "afro") {
    return `<path d="M52,110 C34,106 28,84 40,70 C34,52 48,34 70,34 C82,22 108,20 122,30 C144,26 164,40 164,62 C176,76 174,102 154,110 Z" fill="${hairHex}" ${SM}/>`;
  }
  return "";
}

function renderEyes(type, cond, isF, eyeL, eyeR, eyeY, INK, blink) {
  if (cond === 4) {
    return `<path d="M${eyeL - 7},${eyeY + 2} Q${eyeL},${eyeY - 7} ${eyeL + 7},${eyeY + 2}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M${eyeR - 7},${eyeY + 2} Q${eyeR},${eyeY - 7} ${eyeR + 7},${eyeY + 2}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;
  }
  const lashL = isF ? `<path d="M${eyeL - 5},${eyeY - 2} L${eyeL - 8},${eyeY - 5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : "";
  const lashR = isF ? `<path d="M${eyeR + 5},${eyeY - 2} L${eyeR + 8},${eyeY - 5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : "";
  let inner = "";
  switch (type) {
    case "determined":
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="5" ry="4.5" fill="${INK}"/><circle cx="${eyeL + 1.6}" cy="${eyeY - 1.5}" r="1.6" fill="#ffffff"/>
        <path d="M${eyeL - 7},${eyeY - 4} L${eyeL + 6},${eyeY - 1}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="5" ry="4.5" fill="${INK}"/><circle cx="${eyeR + 1.6}" cy="${eyeY - 1.5}" r="1.6" fill="#ffffff"/>
        <path d="M${eyeR + 7},${eyeY - 4} L${eyeR - 6},${eyeY - 1}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
      break;
    case "bright":
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="5.2" ry="5.8" fill="${INK}"/><circle cx="${eyeL + 1.8}" cy="${eyeY - 2}" r="2" fill="#ffffff"/><circle cx="${eyeL - 1.5}" cy="${eyeY + 2}" r="1" fill="#ffffff"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="5.2" ry="5.8" fill="${INK}"/><circle cx="${eyeR + 1.8}" cy="${eyeY - 2}" r="2" fill="#ffffff"/><circle cx="${eyeR - 1.5}" cy="${eyeY + 2}" r="1" fill="#ffffff"/>`;
      break;
    case "cool":
      inner = `${lashL}<path d="M${eyeL - 7},${eyeY - 2} L${eyeL + 7},${eyeY - 2}" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M${eyeL - 4.8},${eyeY - 2} C${eyeL - 4.8},${eyeY + 4} ${eyeL + 4.8},${eyeY + 4} ${eyeL + 4.8},${eyeY - 2} Z" fill="${INK}"/><circle cx="${eyeL + 1.2}" cy="${eyeY}" r="1.2" fill="#ffffff"/>
        ${lashR}<path d="M${eyeR - 7},${eyeY - 2} L${eyeR + 7},${eyeY - 2}" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M${eyeR - 4.8},${eyeY - 2} C${eyeR - 4.8},${eyeY + 4} ${eyeR + 4.8},${eyeY + 4} ${eyeR + 4.8},${eyeY - 2} Z" fill="${INK}"/><circle cx="${eyeR + 1.2}" cy="${eyeY}" r="1.2" fill="#ffffff"/>`;
      break;
    case "gentle":
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY + 1}" rx="4.2" ry="4.5" fill="${INK}"/><circle cx="${eyeL + 1.4}" cy="${eyeY - 0.8}" r="1.5" fill="#ffffff"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY + 1}" rx="4.2" ry="4.5" fill="${INK}"/><circle cx="${eyeR + 1.4}" cy="${eyeY - 0.8}" r="1.5" fill="#ffffff"/>`;
      break;
    case "narrow":
      inner = `<path d="M${eyeL - 7},${eyeY + 1} Q${eyeL},${eyeY - 3} ${eyeL + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
        <path d="M${eyeR - 7},${eyeY + 1} Q${eyeR},${eyeY - 3} ${eyeR + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      break;
    default:
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="4.4" ry="4.8" fill="${INK}"/><circle cx="${eyeL + 1.5}" cy="${eyeY - 1.6}" r="1.5" fill="#ffffff"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="4.4" ry="4.8" fill="${INK}"/><circle cx="${eyeR + 1.5}" cy="${eyeY - 1.6}" r="1.5" fill="#ffffff"/>`;
  }
  return blink ? `<g class="svg-eyes-blink">${inner}</g>` : inner;
}

function renderBrows(browType, cond, isF, eyeL, eyeR, eyeY, browCol, serious = false) {
  const baseW = isF ? 2.4 : 3.4;
  const browW = browType === "thick" ? baseW + 1.8 : baseW;
  if (serious) {
    return `<path d="M${eyeL - 7},${eyeY - 12} L${eyeL + 7},${eyeY - 7}" stroke="${browCol}" stroke-width="${browW + 0.5}" stroke-linecap="round"/>
      <path d="M${eyeR + 7},${eyeY - 12} L${eyeR - 7},${eyeY - 7}" stroke="${browCol}" stroke-width="${browW + 0.5}" stroke-linecap="round"/>`;
  }
  if (cond <= 1) {
    return `<path d="M${eyeL - 7},${eyeY - 8} Q${eyeL},${eyeY - 11} ${eyeL + 6},${eyeY - 13}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>
      <path d="M${eyeR + 7},${eyeY - 8} Q${eyeR},${eyeY - 11} ${eyeR - 6},${eyeY - 13}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>`;
  }
  if (browType === "fierce") {
    return `<path d="M${eyeL - 7},${eyeY - 12} L${eyeL + 7},${eyeY - 7}" stroke="${browCol}" stroke-width="${browW + 0.5}" stroke-linecap="round"/>
      <path d="M${eyeR + 7},${eyeY - 12} L${eyeR - 7},${eyeY - 7}" stroke="${browCol}" stroke-width="${browW + 0.5}" stroke-linecap="round"/>`;
  }
  if (browType === "soft") {
    return `<path d="M${eyeL - 7},${eyeY - 9} Q${eyeL},${eyeY - 12} ${eyeL + 6},${eyeY - 11}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>
      <path d="M${eyeR + 7},${eyeY - 9} Q${eyeR},${eyeY - 12} ${eyeR - 6},${eyeY - 11}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>`;
  }
  return `<path d="M${eyeL - 7},${eyeY - 10} Q${eyeL},${eyeY - 13} ${eyeL + 7},${eyeY - 10}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>
    <path d="M${eyeR - 7},${eyeY - 10} Q${eyeR},${eyeY - 13} ${eyeR + 7},${eyeY - 10}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>`;
}

function renderBeard(beard, hairHex, isF, earL, earR, jawY, mouthY, SM, SS) {
  if (isF || !beard || beard === "none") return "";
  if (beard === "stubble") {
    return `<g fill="${hairHex}" opacity="0.55">
      <circle cx="76" cy="126" r="1.3"/><circle cx="83" cy="133" r="1.3"/><circle cx="91" cy="137" r="1.3"/>
      <circle cx="100" cy="138" r="1.3"/><circle cx="109" cy="137" r="1.3"/><circle cx="117" cy="133" r="1.3"/><circle cx="124" cy="126" r="1.3"/>
    </g>`;
  }
  if (beard === "mustache") {
    return `<path d="M87,${mouthY - 4} Q100,${mouthY - 11} 113,${mouthY - 4} Q106,${mouthY - 1} 100,${mouthY - 3} Q94,${mouthY - 1} 87,${mouthY - 4} Z" fill="${hairHex}" ${SS}/>`;
  }
  if (beard === "goatee") {
    return `<path d="M91,${mouthY + 10} Q100,${mouthY + 13} 109,${mouthY + 10} C107,${mouthY + 20} 93,${mouthY + 20} 91,${mouthY + 10} Z" fill="${hairHex}" ${SS}/>`;
  }
  if (beard === "mustache-goatee") {
    return `<path d="M87,${mouthY - 4} Q100,${mouthY - 11} 113,${mouthY - 4} Q106,${mouthY - 1} 100,${mouthY - 3} Q94,${mouthY - 1} 87,${mouthY - 4} Z" fill="${hairHex}" ${SS}/>
      <path d="M91,${mouthY + 10} Q100,${mouthY + 13} 109,${mouthY + 10} C107,${mouthY + 20} 93,${mouthY + 20} 91,${mouthY + 10} Z" fill="${hairHex}" ${SS}/>`;
  }
  if (beard === "full-beard") {
    return `<path d="M${earL + 1},104 C${earL},132 76,${jawY + 5} 100,${jawY + 5} C124,${jawY + 5} ${earR},132 ${earR - 1},104 C${earR - 6},114 114,116 106,115 Q100,112 94,115 C86,116 ${earL + 6},114 ${earL + 1},104 Z" fill="${hairHex}" ${SM}/>`;
  }
  return "";
}

function renderMouth(cond, isF, hasFullBeard, mouthY, earR, hideSweat, INK, SS, serious = false) {
  const lipStroke = isF && !serious ? "#d9466a" : (hasFullBeard ? "#ffffff" : INK);
  if (serious) {
    return `<path d="M90,${mouthY + 2} L110,${mouthY + 2}" stroke="${hasFullBeard ? "#ffffff" : INK}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (cond === 4) {
    return `<path d="M87,${mouthY - 2} Q100,${mouthY + 14} 113,${mouthY - 2} Z" fill="#ffffff" ${SS}/>`;
  }
  if (cond === 3) {
    return `<path d="M90,${mouthY} Q100,${mouthY + 10} 110,${mouthY}" fill="none" stroke="${lipStroke}" stroke-width="2.9" stroke-linecap="round"/>`;
  }
  if (cond === 1) {
    return `<path d="M91,${mouthY + 5} Q100,${mouthY} 109,${mouthY + 5}" fill="none" stroke="${lipStroke}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  if (cond === 0) {
    const drop = hideSweat ? "" : `<path d="M${earR - 4},80 C${earR - 4},80 ${earR + 2},90 ${earR - 4},94 C${earR - 10},90 ${earR - 4},80 ${earR - 4},80 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2"/>`;
    return `<path d="M89,${mouthY + 4} Q94,${mouthY} 99,${mouthY + 4} T111,${mouthY + 4}" fill="none" stroke="${lipStroke}" stroke-width="2.6" stroke-linecap="round"/>${drop}`;
  }
  return `<path d="M91,${mouthY + 1} Q100,${mouthY + 7} 109,${mouthY + 1}" fill="none" stroke="${lipStroke}" stroke-width="2.8" stroke-linecap="round"/>`;
}

function renderEyewear(eyewear, earL, earR, eyeL, eyeR, eyeY, INK) {
  if (eyewear === "round-glasses") {
    return `<g stroke="#334155" stroke-width="2.6" fill="rgba(255,255,255,0.2)">
      <line x1="${earL + 1}" y1="${eyeY - 1}" x2="${eyeL - 12}" y2="${eyeY - 1}"/>
      <line x1="${eyeR + 12}" y1="${eyeY - 1}" x2="${earR - 1}" y2="${eyeY - 1}"/>
      <circle cx="${eyeL}" cy="${eyeY}" r="12"/><circle cx="${eyeR}" cy="${eyeY}" r="12"/>
      <path d="M${eyeL + 12},${eyeY - 1} Q100,${eyeY - 4} ${eyeR - 12},${eyeY - 1}" fill="none"/>
    </g>`;
  }
  if (eyewear === "square-glasses") {
    return `<g stroke="${INK}" stroke-width="3.2" fill="rgba(255,255,255,0.22)">
      <line x1="${earL + 1}" y1="${eyeY - 2}" x2="${eyeL - 13}" y2="${eyeY - 2}"/>
      <line x1="${eyeR + 13}" y1="${eyeY - 2}" x2="${earR - 1}" y2="${eyeY - 2}"/>
      <rect x="${eyeL - 13}" y="${eyeY - 9}" width="26" height="17" rx="4"/>
      <rect x="${eyeR - 13}" y="${eyeY - 9}" width="26" height="17" rx="4"/>
      <line x1="${eyeL + 13}" y1="${eyeY - 2}" x2="${eyeR - 13}" y2="${eyeY - 2}"/>
    </g>`;
  }
  if (eyewear === "sunglasses") {
    return `<g>
      <line x1="${earL + 1}" y1="${eyeY - 4}" x2="${earR - 1}" y2="${eyeY - 4}" stroke="${INK}" stroke-width="3.5"/>
      <path d="M${eyeL - 14},${eyeY - 6} L${eyeL + 13},${eyeY - 6} C${eyeL + 13},${eyeY + 9} ${eyeL + 4},${eyeY + 11} ${eyeL - 3},${eyeY + 10} C${eyeL - 11},${eyeY + 9} ${eyeL - 14},${eyeY + 4} ${eyeL - 14},${eyeY - 6} Z" fill="${INK}" stroke="${INK}" stroke-width="2.8"/>
      <path d="M${eyeR - 13},${eyeY - 6} L${eyeR + 14},${eyeY - 6} C${eyeR + 14},${eyeY + 4} ${eyeR + 11},${eyeY + 9} ${eyeR + 3},${eyeY + 10} C${eyeR - 4},${eyeY + 11} ${eyeR - 13},${eyeY + 9} ${eyeR - 13},${eyeY - 6} Z" fill="${INK}" stroke="${INK}" stroke-width="2.8"/>
      <line x1="${eyeL - 8}" y1="${eyeY - 2}" x2="${eyeL - 2}" y2="${eyeY + 6}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      <line x1="${eyeR - 8}" y1="${eyeY - 2}" x2="${eyeR - 2}" y2="${eyeY + 6}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
    </g>`;
  }
  return "";
}

function renderFrontHair(hs, hasCap, fl, fr, hairHex, stage, hairColor, SM, SS) {
  let out = "";
  if (hs === "buzz") {
    out = `<path d="M${fl + 3},76 C${fl + 14},64 84,56 100,56 C116,56 ${fr - 14},64 ${fr - 3},76 C${fr - 12},70 116,68 100,68 C84,68 ${fl + 12},70 ${fl + 3},76 Z" fill="${hairHex}" ${SS}/>`;
  } else if (hs === "mohawk") {
    out = !hasCap
      ? `<path d="M90,74 L94,46 L100,24 L106,46 L110,74 Z" fill="${hairHex}" ${SM}/>`
      : `<path d="M${fl + 4},78 Q100,72 ${fr - 4},78" fill="none" stroke="${hairHex}" stroke-width="4"/>`;
  } else if (hs === "spiky") {
    out = !hasCap
      ? `<path d="M${fl - 2},82 L${fl - 6},58 L${fl + 10},64 L76,40 L92,56 L104,34 L116,54 L132,42 L${fr - 6},64 L${fr + 6},58 L${fr + 2},82 L${fr - 8},74 L120,86 L104,74 L92,86 L76,74 Z" fill="${hairHex}" ${SM}/>`
      : `<path d="M${fl},76 L${fl + 6},90 L${fl + 16},78 L88,88 L100,76 L112,88 L${fr - 16},78 L${fr - 6},90 L${fr},76 Z" fill="${hairHex}" ${SM}/>`;
  } else if (hs === "center-part") {
    out = `<path d="M${fl - 2},86 C${fl - 4},52 74,40 100,40 C126,40 ${fr + 4},52 ${fr + 2},86 C${fr - 6},76 114,68 100,66 C86,68 ${fl + 6},76 ${fl - 2},86 Z" fill="${hairHex}" ${SM}/>`;
  } else if (hs === "mash") {
    out = `<path d="M${fl - 4},88 C${fl - 6},50 74,38 100,38 C126,38 ${fr + 6},50 ${fr + 4},88 Q100,82 ${fl - 4},88 Z" fill="${hairHex}" ${SM}/>`;
  } else if (hs === "slick-back") {
    out = `<path d="M${fl},82 C${fl - 2},48 74,38 100,38 C126,38 ${fr + 2},48 ${fr},82 C${fr - 6},68 118,62 100,62 C82,62 ${fl + 6},68 ${fl},82 Z" fill="${hairHex}" ${SM}/>`;
  } else {
    out = !hasCap
      ? `<path d="M${fl - 2},84 C${fl - 4},48 74,38 100,38 C126,38 ${fr + 4},48 ${fr + 2},84 C${fr - 6},74 ${fr - 14},74 ${fr - 18},82 C112,72 102,72 96,82 C88,72 78,74 74,82 C${fl + 10},74 ${fl + 4},76 ${fl - 2},84 Z" fill="${hairHex}" ${SM}/>`
      : `<path d="M${fl},76 C${fl - 1},88 ${fl + 4},92 ${fl + 8},85 C${fl + 14},76 86,76 92,84 C100,75 110,76 116,84 C122,76 ${fr - 12},78 ${fr - 8},86 C${fr - 4},92 ${fr + 1},88 ${fr},76 Z" fill="${hairHex}" ${SM}/>`;
  }
  if (stage === "veteran" && hs !== "buzz" && hairColor !== "silver") {
    out += `<path d="M${fl + 2},78 L${fl + 6},87 M${fr - 2},78 L${fr - 6},87" stroke="#cbd5e1" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  return out;
}

/**
 * 選手アイコンの SVG 文字列（viewBox 0 0 200 200）を返す。DOM を使わないので Node でもテストできる
 * @param {object} opts { size, condition（0〜4）, mark, captain, blink, wearCap, injured, ageStage, look, expression, mood }
 */
export function avatarSvg(p, opts = {}) {
  const L = CONFIG.look;
  const INK = L.outline;
  const SM = `stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"`;
  const SS = `stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
  const uid = `av_${++svgUid}`;

  const look = opts.look ? normalizeLook(opts.look, lookOf(p)) : lookOf(p);
  const isF = look.gender === "female";
  const t = CONFIG.teams[p?.teamId] || { color: "#1f4a72", ink: "#ffffff" };
  const size = Number.isFinite(opts.size) && opts.size > 0 ? opts.size : 64;
  const serious = (opts.expression || opts.mood) === "serious";
  const cond = Math.max(0, Math.min(4, Math.round(Number.isFinite(opts.condition) ? opts.condition : 2)));
  const injured = Boolean(opts.injured ?? (p?.injured || p?.life?.injury));
  const stage = opts.ageStage || ageStageOf(p?.age);
  const num = numberOf(p);
  const label = esc(p?.name || "選手");
  const captain = Boolean(opts.captain ?? p?.captain);
  const hasCap = opts.wearCap ?? true;
  const blink = (opts.blink ?? (size >= L.blinkMinSize)) && (serious || cond !== 4) && look.eyes !== "narrow" && look.eyes !== "closed";

  const skin = L.skinTones.find((x) => x.id === look.skinTone) || L.skinTones[1];
  const hairHex = (L.hairColors.find((x) => x.id === look.hairColor) || L.hairColors[1]).hex;

  const condBg = serious ? "#e2e8f0" : (cond === 4 ? "#dcfce7" : cond === 3 ? "#e0f2fe" : cond === 1 ? "#fef3c7" : cond === 0 ? "#dbeafe" : (isF ? "#fdf2f8" : "#e2e8f0"));
  const bg = injured ? "#ffe4e6" : condBg;

  const M = bodyMetrics(look.bodyType, isF);
  const earL = 100 - M.fW;
  const earR = 100 + M.fW;
  const eyeL = 100 - M.eyeDx;
  const eyeR = 100 + M.eyeDx;
  const eyeY = 97;
  const mouthY = 121;
  const neckL = 100 - M.neckW / 2;

  const backHair = renderBackHair(look.hairStyle, earL, earR, hairHex, SM, SS);

  const shPath = `M${M.shL},204 C${M.shL + 4},${M.shY + 8} ${100 - M.neckW - 14},${M.shY} ${100 - M.neckW / 2},${M.shY - 2} L${100 + M.neckW / 2},${M.shY - 2} C${100 + M.neckW + 14},${M.shY} ${M.shR - 4},${M.shY + 8} ${M.shR},204 Z`;
  const necklaceSVG = look.gear.necklace
    ? `<path d="M82,${M.shY + 2} Q100,${M.shY + 22} 118,${M.shY + 2}" fill="none" stroke="#f59e0b" stroke-width="3.5" stroke-dasharray="4 2.5" stroke-linecap="round"/>
       <circle cx="100" cy="${M.shY + 13}" r="3.2" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>`
    : "";
  const captainSVG = captain
    ? `<rect x="124" y="160" width="18" height="18" rx="4" fill="#facc15" stroke="${INK}" stroke-width="2"/>
       <text x="133" y="173" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="12" font-weight="900" fill="${INK}">C</text>`
    : "";
  const bodySVG = `<path d="${shPath}" fill="${t.color}" ${SM}/>
    <path d="M80,${M.shY - 2} Q100,${M.shY + 22} 120,${M.shY - 2} Z" fill="${INK}" ${SM}/>
    <path d="M77,${M.shY} Q100,${M.shY + 24} 123,${M.shY}" fill="none" stroke="${t.ink}" stroke-width="3.4" stroke-linecap="round"/>
    <text x="100" y="189" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="900" font-size="22" fill="${t.ink}">${esc(num)}</text>
    ${necklaceSVG}${captainSVG}`;

  const facePath = isF
    ? `M${earL},82 C${earL},118 ${100 - M.fW * 0.65},${M.jawY} 100,${M.jawY} C${100 + M.fW * 0.65},${M.jawY} ${earR},118 ${earR},82 C${earR},58 122,50 100,50 C78,50 ${earL},58 ${earL},82 Z`
    : `M${earL},82 C${earL},120 ${100 - M.fW * 0.78},${M.jawY} 100,${M.jawY} C${100 + M.fW * 0.78},${M.jawY} ${earR},120 ${earR},82 C${earR},58 122,50 100,50 C78,50 ${earL},58 ${earL},82 Z`;
  const chubbyChin = look.bodyType === "chubby"
    ? `<path d="M84,${M.jawY - 9} Q100,${M.jawY - 3} 116,${M.jawY - 9}" fill="none" stroke="${skin.shadow}" stroke-width="2.4" stroke-linecap="round"/>`
    : "";
  const faceBaseSVG = `<path d="M${neckL},132 L${neckL},${M.shY + 4} Q100,${M.shY + 12} ${neckL + M.neckW},${M.shY + 4} L${neckL + M.neckW},132 Z" fill="${skin.base}" ${SM}/>
    <path d="M${neckL + 1},136 Q100,147 ${neckL + M.neckW - 1},136 L${neckL + M.neckW - 1},144 Q100,152 ${neckL + 1},144 Z" fill="${skin.shadow}"/>
    <path d="M${earL + 1},94 C${earL - 9},92 ${earL - 10},112 ${earL + 1},112" fill="${skin.base}" ${SM}/>
    <path d="M${earR - 1},94 C${earR + 9},92 ${earR + 10},112 ${earR - 1},112" fill="${skin.base}" ${SM}/>
    <path d="${facePath}" fill="${skin.base}" ${SM}/>${chubbyChin}
    ${cond === 0 && !serious ? `<path d="${facePath}" fill="url(#gloom-${uid})"/>` : ""}`;

  const blushOp = cond === 0 && !serious ? 0.1 : (isF ? 0.42 : 0.22);
  let skinDetails = `<ellipse cx="${eyeL - 6}" cy="${eyeY + 13}" rx="7.5" ry="4.2" fill="${skin.cheek}" opacity="${blushOp}"/>
    <ellipse cx="${eyeR + 6}" cy="${eyeY + 13}" rx="7.5" ry="4.2" fill="${skin.cheek}" opacity="${blushOp}"/>
    <path d="M99,104 Q97,110 101,111" fill="none" stroke="${skin.shadow}" stroke-width="2.4" stroke-linecap="round"/>`;
  if (stage === "veteran") {
    skinDetails += `<g stroke="${skin.shadow}" stroke-width="1.8" stroke-linecap="round">
      <path d="M${eyeL - 11},${eyeY + 1} L${eyeL - 15},${eyeY + 3} M${eyeR + 11},${eyeY + 1} L${eyeR + 15},${eyeY + 3}"/>
      <path d="M${eyeL - 3},${mouthY - 4} Q${eyeL - 5},${mouthY + 2} ${eyeL - 1},${mouthY + 6}" fill="none"/>
      <path d="M${eyeR + 3},${mouthY - 4} Q${eyeR + 5},${mouthY + 2} ${eyeR + 1},${mouthY + 6}" fill="none"/>
    </g>`;
  }
  if (look.gear.eyeblack) {
    skinDetails += `<rect x="${eyeL - 7}" y="${eyeY + 9}" width="14" height="4.2" rx="2" fill="${INK}" transform="rotate(6 ${eyeL} ${eyeY + 11})"/>
      <rect x="${eyeR - 7}" y="${eyeY + 9}" width="14" height="4.2" rx="2" fill="${INK}" transform="rotate(-6 ${eyeR} ${eyeY + 11})"/>`;
  }
  if (look.gear.bandage || injured) {
    skinDetails += `<g transform="translate(${eyeR - 2}, ${eyeY + 14}) rotate(-16)">
      <rect x="0" y="0" width="18" height="8.5" rx="3.5" fill="#fff8f0" stroke="${INK}" stroke-width="2"/>
      <rect x="5.5" y="1.2" width="7" height="6" fill="#f2d4b3"/>
    </g>`;
  }

  const beardCol = stage === "veteran" && look.hairColor === "black" ? "#3b424d" : hairHex;
  const beardSVG = renderBeard(look.beard, beardCol, isF, earL, earR, M.jawY, mouthY, SM, SS);
  const eyesSVG = renderEyes(look.eyes, serious ? 2 : cond, isF, eyeL, eyeR, eyeY, INK, blink);
  const browCol = look.hairColor === "silver" || look.hairColor === "blonde" ? "#64748b" : hairHex;
  const browsSVG = renderBrows(look.brows, cond, isF, eyeL, eyeR, eyeY, browCol, serious);
  const mouthSVG = renderMouth(cond, isF, look.beard === "full-beard", mouthY, earR, opts.mark === "sweat", INK, SS, serious);
  const gumSVG = look.gear.bubblegum
    ? `<circle cx="113" cy="${mouthY + 3}" r="11" fill="#f472b6" stroke="${INK}" stroke-width="2.2"/>
       <ellipse cx="109" cy="${mouthY - 1}" rx="3.2" ry="2" fill="#ffffff" opacity="0.72" transform="rotate(-28 109 ${mouthY - 1})"/>`
    : "";
  const eyewearSVG = renderEyewear(look.eyewear, earL, earR, eyeL, eyeR, eyeY, INK);

  const fl = earL - 2;
  const fr = earR + 2;
  const frontHair = renderFrontHair(look.hairStyle, hasCap, fl, fr, hairHex, stage, look.hairColor, SM, SS);
  const bandanaSVG = look.gear.bandana
    ? `<path d="M${fr - 3},71 C${fr + 11},73 ${fr + 16},83 ${fr + 12},92 C${fr + 7},88 ${fr + 2},83 ${fr - 3},79 Z" fill="#334155" ${SS}/>
       <path d="M${fl - 1},70 Q100,79 ${fr + 1},70 L${fr + 1},80 Q100,89 ${fl - 1},80 Z" fill="#334155" ${SM}/>`
    : "";

  const capOffsetY = look.hairStyle === "afro" ? -6 : 0;
  const capGoggles = look.eyewear === "cap-goggles"
    ? `<line x1="56" y1="58" x2="144" y2="58" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
       <rect x="66" y="48" width="29" height="19" rx="7" fill="#0ea5e9" stroke="${INK}" stroke-width="2.6"/>
       <rect x="105" y="48" width="29" height="19" rx="7" fill="#0ea5e9" stroke="${INK}" stroke-width="2.6"/>
       <line x1="72" y1="52" x2="79" y2="62" stroke="#ffffff" stroke-width="2" opacity="0.75"/>
       <line x1="111" y1="52" x2="118" y2="62" stroke="#ffffff" stroke-width="2" opacity="0.75"/>`
    : `<circle cx="100" cy="52" r="7.5" fill="${t.ink}" stroke="${INK}" stroke-width="1.8"/>
       <circle cx="100" cy="52" r="3.8" fill="${t.color}"/>`;
  const capSVG = hasCap
    ? `<g transform="translate(100, ${capOffsetY}) scale(${M.capSx}, 1) translate(-100, 0)">
        <path d="M50,75 Q100,62 152,75 Q138,83 100,80 Q64,82 50,75 Z" fill="${INK}" ${SM}/>
        <path d="M53,74 C53,36 74,26 100,26 C126,26 147,36 147,74 Z" fill="${t.color}" ${SM}/>
        <path d="M68,40 C76,34 88,32 98,32" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="4.5" stroke-linecap="round"/>
        <ellipse cx="100" cy="25" rx="6" ry="3.2" fill="${INK}"/>
        <path d="M50,75 C70,62 130,62 152,75 C132,71 68,71 50,75 Z" fill="${t.color}" ${SM}/>
        ${capGoggles}
      </g>`
    : "";

  const markSVG = renderMangaMark(opts.mark, INK);

  return `<svg xmlns="${NS}" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="${label}のアイコン">
  <defs>
    <clipPath id="clip-${uid}"><circle cx="100" cy="100" r="95"/></clipPath>
    <linearGradient id="gloom-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2563eb" stop-opacity="0.5"/>
      <stop offset="60%" stop-color="#2563eb" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#2563eb" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <g clip-path="url(#clip-${uid})">
    <circle cx="100" cy="100" r="97" fill="${bg}"/>
    ${backHair}${bodySVG}${faceBaseSVG}${skinDetails}${beardSVG}${eyesSVG}${browsSVG}${mouthSVG}${gumSVG}${eyewearSVG}${frontHair}${bandanaSVG}${capSVG}
  </g>
  <circle cx="100" cy="100" r="95" fill="none" stroke="rgba(30,41,59,0.14)" stroke-width="3"/>
  ${markSVG}
</svg>`;
}

/**
 * @param {object} p 選手（id・teamId・number・age・look などを使う）
 * @param {object} opts { size, condition（0〜4）, mark, captain, blink, wearCap }
 */
export function avatar(p, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "avatar";
  wrap.innerHTML = avatarSvg(p, opts).trim();
  return wrap;
}
