// 登場人物（監督・コーチ・記者・交際相手・家族・スタッフ・社長・不動産屋・医師）の顔アイコン（純 SVG）
// 外見の決定は core/look.js の generatePersonFromSeed、描画はこのファイルで行う（あとで個別に差し替えやすい構成）
import { CONFIG } from "../core/config.js";
import { generatePersonFromSeed } from "../core/look.js";
import { renderMangaMark } from "./avatar.js";

export { generatePersonFromSeed };

const NS = "http://www.w3.org/2000/svg";
let pfUid = 0;

const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const KIND_LABELS = {
  manager: "監督",
  coach: "コーチ",
  reporter: "スポーツ紙の記者",
  tabloid: "週刊誌の記者",
  president: "球団社長",
  realtor: "不動産屋",
  doctor: "医師",
  staff: "専属スタッフ",
  partner: "交際相手",
  spouse: "配偶者",
  child: "子ども",
};

function bodyMetrics(bodyType, isF, childStage) {
  if (childStage === "baby") {
    return { fW: 40, jawY: 136, neckW: 18, shL: 52, shR: 148, shY: 162, eyeDx: 18, capSx: 0.92, headScale: 1.06 };
  }
  if (childStage === "toddler") {
    return { fW: 37, jawY: 137, neckW: 16, shL: 48, shR: 152, shY: 160, eyeDx: 17, capSx: 0.92, headScale: 1.0 };
  }
  if (childStage === "elementary") {
    return { fW: 36, jawY: 138, neckW: 17, shL: 45, shR: 155, shY: 157, eyeDx: 17, capSx: 0.94, headScale: 0.98 };
  }
  if (bodyType === "slim") {
    return isF
      ? { fW: 34, jawY: 138, neckW: 16, shL: 48, shR: 152, shY: 156, eyeDx: 16, capSx: 0.92, headScale: 1 }
      : { fW: 35, jawY: 141, neckW: 20, shL: 44, shR: 156, shY: 154, eyeDx: 17, capSx: 0.94, headScale: 1 };
  }
  if (bodyType === "muscular") {
    return isF
      ? { fW: 38, jawY: 140, neckW: 20, shL: 36, shR: 164, shY: 152, eyeDx: 18, capSx: 1.0, headScale: 1 }
      : { fW: 42, jawY: 144, neckW: 32, shL: 24, shR: 176, shY: 146, eyeDx: 19, capSx: 1.04, headScale: 1 };
  }
  if (bodyType === "chubby") {
    return isF
      ? { fW: 43, jawY: 143, neckW: 26, shL: 30, shR: 170, shY: 152, eyeDx: 19, capSx: 1.04, headScale: 1 }
      : { fW: 46, jawY: 146, neckW: 36, shL: 20, shR: 180, shY: 148, eyeDx: 20, capSx: 1.07, headScale: 1 };
  }
  return isF
    ? { fW: 37, jawY: 139, neckW: 18, shL: 42, shR: 158, shY: 154, eyeDx: 17, capSx: 0.96, headScale: 1 }
    : { fW: 40, jawY: 142, neckW: 26, shL: 34, shR: 166, shY: 150, eyeDx: 18, capSx: 1.0, headScale: 1 };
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

function renderFrontHair(hs, hasCap, fl, fr, hairHex, ageStage, hairColor, childStage, SM, SS) {
  if (childStage === "baby") {
    return `<path d="M90,56 Q96,42 104,50 Q112,42 114,58 Q102,54 90,56 Z" fill="${hairHex}" ${SS}/>`;
  }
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
  if (ageStage === "veteran" && hs !== "buzz" && hairColor !== "silver") {
    out += `<path d="M${fl + 2},78 L${fl + 6},87 M${fr - 2},78 L${fr - 6},87" stroke="#cbd5e1" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  return out;
}

function renderEyes(type, expr, isF, childStage, eyeL, eyeR, eyeY, INK, blink) {
  if (expr === "smile" && type === "bright") {
    return `<path d="M${eyeL - 7},${eyeY + 2} Q${eyeL},${eyeY - 7} ${eyeL + 7},${eyeY + 2}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M${eyeR - 7},${eyeY + 2} Q${eyeR},${eyeY - 7} ${eyeR + 7},${eyeY + 2}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;
  }
  const lashL = isF ? `<path d="M${eyeL - 5},${eyeY - 2} L${eyeL - 8},${eyeY - 5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : "";
  const lashR = isF ? `<path d="M${eyeR + 5},${eyeY - 2} L${eyeR + 8},${eyeY - 5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : "";
  const babyScale = childStage === "baby" ? 1.2 : 1;
  let inner = "";
  switch (type) {
    case "determined":
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="${5 * babyScale}" ry="${4.5 * babyScale}" fill="${INK}"/><circle cx="${eyeL + 1.6}" cy="${eyeY - 1.5}" r="1.6" fill="#ffffff"/>
        <path d="M${eyeL - 7},${eyeY - 4} L${eyeL + 6},${eyeY - 1}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="${5 * babyScale}" ry="${4.5 * babyScale}" fill="${INK}"/><circle cx="${eyeR + 1.6}" cy="${eyeY - 1.5}" r="1.6" fill="#ffffff"/>
        <path d="M${eyeR + 7},${eyeY - 4} L${eyeR - 6},${eyeY - 1}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
      break;
    case "bright":
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="${5.2 * babyScale}" ry="${5.8 * babyScale}" fill="${INK}"/><circle cx="${eyeL + 1.8}" cy="${eyeY - 2}" r="2" fill="#ffffff"/><circle cx="${eyeL - 1.5}" cy="${eyeY + 2}" r="1" fill="#ffffff"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="${5.2 * babyScale}" ry="${5.8 * babyScale}" fill="${INK}"/><circle cx="${eyeR + 1.8}" cy="${eyeY - 2}" r="2" fill="#ffffff"/><circle cx="${eyeR - 1.5}" cy="${eyeY + 2}" r="1" fill="#ffffff"/>`;
      break;
    case "cool":
      inner = `${lashL}<path d="M${eyeL - 7},${eyeY - 2} L${eyeL + 7},${eyeY - 2}" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M${eyeL - 4.8},${eyeY - 2} C${eyeL - 4.8},${eyeY + 4} ${eyeL + 4.8},${eyeY + 4} ${eyeL + 4.8},${eyeY - 2} Z" fill="${INK}"/><circle cx="${eyeL + 1.2}" cy="${eyeY}" r="1.2" fill="#ffffff"/>
        ${lashR}<path d="M${eyeR - 7},${eyeY - 2} L${eyeR + 7},${eyeY - 2}" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M${eyeR - 4.8},${eyeY - 2} C${eyeR - 4.8},${eyeY + 4} ${eyeR + 4.8},${eyeY + 4} ${eyeR + 4.8},${eyeY - 2} Z" fill="${INK}"/><circle cx="${eyeR + 1.2}" cy="${eyeY}" r="1.2" fill="#ffffff"/>`;
      break;
    case "gentle":
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY + 1}" rx="${4.2 * babyScale}" ry="${4.5 * babyScale}" fill="${INK}"/><circle cx="${eyeL + 1.4}" cy="${eyeY - 0.8}" r="1.5" fill="#ffffff"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY + 1}" rx="${4.2 * babyScale}" ry="${4.5 * babyScale}" fill="${INK}"/><circle cx="${eyeR + 1.4}" cy="${eyeY - 0.8}" r="1.5" fill="#ffffff"/>`;
      break;
    case "narrow":
      inner = `<path d="M${eyeL - 7},${eyeY + 1} Q${eyeL},${eyeY - 3} ${eyeL + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
        <path d="M${eyeR - 7},${eyeY + 1} Q${eyeR},${eyeY - 3} ${eyeR + 7},${eyeY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      break;
    default:
      inner = `${lashL}<ellipse cx="${eyeL}" cy="${eyeY}" rx="${4.4 * babyScale}" ry="${4.8 * babyScale}" fill="${INK}"/><circle cx="${eyeL + 1.5}" cy="${eyeY - 1.6}" r="1.5" fill="#ffffff"/>
        ${lashR}<ellipse cx="${eyeR}" cy="${eyeY}" rx="${4.4 * babyScale}" ry="${4.8 * babyScale}" fill="${INK}"/><circle cx="${eyeR + 1.5}" cy="${eyeY - 1.6}" r="1.5" fill="#ffffff"/>`;
  }
  return blink && type !== "narrow" ? `<g class="svg-eyes-blink">${inner}</g>` : inner;
}

function renderBrows(browType, expr, isF, eyeL, eyeR, eyeY, browCol) {
  const baseW = isF ? 2.4 : 3.4;
  const browW = browType === "thick" ? baseW + 1.8 : baseW;
  if (expr === "sad") {
    return `<path d="M${eyeL - 7},${eyeY - 8} Q${eyeL},${eyeY - 11} ${eyeL + 6},${eyeY - 13}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>
      <path d="M${eyeR + 7},${eyeY - 8} Q${eyeR},${eyeY - 11} ${eyeR - 6},${eyeY - 13}" fill="none" stroke="${browCol}" stroke-width="${browW}" stroke-linecap="round"/>`;
  }
  if (expr === "angry" || expr === "serious" || browType === "fierce") {
    return `<path d="M${eyeL - 7},${eyeY - 12} L${eyeL + 7},${eyeY - 7}" stroke="${browCol}" stroke-width="${browW + 0.5}" stroke-linecap="round"/>
      <path d="M${eyeR + 7},${eyeY - 12} L${eyeR - 7},${eyeY - 7}" stroke="${browCol}" stroke-width="${browW + 0.5}" stroke-linecap="round"/>`;
  }
  if (browType === "soft" || expr === "blush") {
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

function renderMouth(expr, kind, isF, hasFullBeard, mouthY, INK, SS) {
  const lipStroke = isF && expr !== "serious" && expr !== "angry" ? "#d9466a" : (hasFullBeard ? "#ffffff" : INK);
  if (expr === "smile") {
    return `<path d="M88,${mouthY - 1} Q100,${mouthY + 13} 112,${mouthY - 1} Z" fill="#ffffff" ${SS}/>`;
  }
  if (expr === "blush") {
    return `<path d="M92,${mouthY + 1} Q100,${mouthY + 8} 108,${mouthY + 1}" fill="none" stroke="${lipStroke}" stroke-width="2.8" stroke-linecap="round"/>`;
  }
  if (expr === "serious") {
    return `<path d="M90,${mouthY + 2} L110,${mouthY + 2}" stroke="${lipStroke}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (expr === "sad") {
    return `<path d="M91,${mouthY + 5} Q100,${mouthY} 109,${mouthY + 5}" fill="none" stroke="${lipStroke}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  if (expr === "angry") {
    return `<path d="M89,${mouthY + 5} Q100,${mouthY - 2} 111,${mouthY + 5}" fill="none" stroke="${lipStroke}" stroke-width="2.8" stroke-linecap="round"/>`;
  }
  if (kind === "tabloid") {
    return `<path d="M90,${mouthY + 2} Q102,${mouthY + 7} 112,${mouthY - 1}" fill="none" stroke="${lipStroke}" stroke-width="2.7" stroke-linecap="round"/>`;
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

function renderOutfit(person, M, skin, team, INK, SM, SS) {
  const shPath = `M${M.shL},204 C${M.shL + 4},${M.shY + 8} ${100 - M.neckW - 14},${M.shY} ${100 - M.neckW / 2},${M.shY - 2} L${100 + M.neckW / 2},${M.shY - 2} C${100 + M.neckW + 14},${M.shY} ${M.shR - 4},${M.shY + 8} ${M.shR},204 Z`;
  const style = person.outfitStyle;
  let baseCol = person.outfitColor || "#334155";
  let detail = "";

  if (person.outfitCategory === "uniform" || style === "manager-jacket" || style === "coach-jacket") {
    baseCol = team.color;
    detail = `<path d="M80,${M.shY - 2} Q100,${M.shY + 22} 120,${M.shY - 2} Z" fill="${INK}" ${SM}/>
      <path d="M77,${M.shY} Q100,${M.shY + 24} 100,204 M123,${M.shY} Q100,${M.shY + 24} 100,204" fill="none" stroke="${team.ink}" stroke-width="3.2" stroke-linecap="round"/>`;
    if (style === "coach-jacket" || person.extras.whistle) {
      detail += `<line x1="88" y1="${M.shY + 2}" x2="100" y2="${M.shY + 28}" stroke="${INK}" stroke-width="2.4"/>
        <line x1="112" y1="${M.shY + 2}" x2="100" y2="${M.shY + 28}" stroke="${INK}" stroke-width="2.4"/>
        <rect x="95" y="${M.shY + 26}" width="11" height="7" rx="3" fill="#e2e8f0" stroke="${INK}" stroke-width="2"/>`;
    }
  } else if (style === "president-suit" || style === "realtor-suit") {
    baseCol = style === "realtor-suit" ? "#1e3a5f" : "#334155";
    const tieCol = style === "president-suit" ? team.color : "#16a34a";
    detail = `<path d="M84,${M.shY - 2} L100,${M.shY + 34} L116,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
      <path d="M96,${M.shY + 8} L104,${M.shY + 8} L106,196 L100,202 L94,196 Z" fill="${tieCol}" ${SS}/>
      <path d="M74,${M.shY} L88,${M.shY + 20} L82,${M.shY + 24} L96,202 M126,${M.shY} L112,${M.shY + 20} L118,${M.shY + 24} L104,202" fill="none" stroke="#0f172a" stroke-width="2.6"/>`;
  } else if (style === "press") {
    detail = `<path d="M84,${M.shY - 2} L100,${M.shY + 28} L116,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
      <path d="M80,${M.shY} L94,180 M120,${M.shY} L106,180" stroke="#1e3a8a" stroke-width="3.2" stroke-linecap="round"/>
      <rect x="86" y="176" width="28" height="15" rx="3" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>
      <text x="100" y="186.5" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="7.5" fill="#1e3a8a">PRESS</text>`;
  } else if (style === "tabloid-jacket") {
    detail = `<path d="M84,${M.shY - 2} L100,${M.shY + 30} L116,${M.shY - 2} Z" fill="#f1f5f9" ${SS}/>
      <path d="M74,${M.shY} L88,${M.shY + 26} L88,204 M126,${M.shY} L112,${M.shY + 26} L112,204" fill="none" stroke="${INK}" stroke-width="2.6"/>
      <rect x="118" y="170" width="18" height="22" rx="2.5" fill="#fef08a" stroke="${INK}" stroke-width="2.2"/>
      <line x1="122" y1="177" x2="132" y2="177" stroke="${INK}" stroke-width="1.8"/>
      <line x1="122" y1="183" x2="130" y2="183" stroke="${INK}" stroke-width="1.8"/>`;
  } else if (style === "doctor-coat") {
    baseCol = "#f8fafc";
    detail = `<path d="M84,${M.shY - 2} L100,${M.shY + 30} L116,${M.shY - 2} Z" fill="#bae6fd" ${SS}/>
      <path d="M76,${M.shY} L90,${M.shY + 26} L90,204 M124,${M.shY} L110,${M.shY + 26} L110,204" fill="none" stroke="${INK}" stroke-width="2.6"/>
      <path d="M74,${M.shY + 4} C72,${M.shY + 30} 86,${M.shY + 36} 100,${M.shY + 36} C114,${M.shY + 36} 128,${M.shY + 30} 126,${M.shY + 4}" fill="none" stroke="#334155" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="100" cy="${M.shY + 36}" r="5" fill="#cbd5e1" stroke="${INK}" stroke-width="2"/>`;
  } else if (style === "labcoat") {
    baseCol = "#f8fafc";
    detail = `<path d="M84,${M.shY - 2} L100,${M.shY + 26} L116,${M.shY - 2} Z" fill="#dcfce7" ${SS}/>
      <rect x="116" y="170" width="19" height="24" rx="3" fill="#b45309" stroke="${INK}" stroke-width="2"/>
      <rect x="119" y="174" width="13" height="17" fill="#ffffff"/>`;
  } else if (style === "scrubs") {
    baseCol = "#0d9488";
    detail = `<path d="M83,${M.shY - 2} L100,${M.shY + 18} L117,${M.shY - 2}" fill="${skin.base}" ${SM}/>
      <rect x="115" y="176" width="16" height="16" rx="3" fill="#99f6e4" stroke="${INK}" stroke-width="2"/>`;
  } else if (style === "polo") {
    detail = `<path d="M78,${M.shY - 2} L92,${M.shY + 16} L100,${M.shY + 9} L108,${M.shY + 16} L122,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
      <line x1="100" y1="${M.shY + 9}" x2="100" y2="186" ${SS}/>`;
    if (person.extras.whistle) {
      detail += `<line x1="88" y1="${M.shY + 2}" x2="100" y2="${M.shY + 26}" stroke="${INK}" stroke-width="2.2"/>
        <rect x="95" y="${M.shY + 24}" width="10" height="6.5" rx="3" fill="#e2e8f0" stroke="${INK}" stroke-width="1.8"/>`;
    }
  } else if (style === "shop-apron") {
    baseCol = "#475569";
    detail = `<path d="M72,${M.shY + 10} L128,${M.shY + 10} L134,204 L66,204 Z" fill="${person.outfitColor || "#d97706"}" ${SM}/>
      <line x1="78" y1="${M.shY}" x2="78" y2="${M.shY + 12}" stroke="${person.outfitColor || "#d97706"}" stroke-width="5"/>
      <line x1="122" y1="${M.shY}" x2="122" y2="${M.shY + 12}" stroke="${person.outfitColor || "#d97706"}" stroke-width="5"/>`;
  } else if (style === "office-blazer") {
    detail = `<path d="M82,${M.shY - 2} L100,${M.shY + 30} L118,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
      <path d="M76,${M.shY} L92,${M.shY + 26} L100,204 M124,${M.shY} L108,${M.shY + 26} L100,204" fill="none" ${SM}/>`;
  } else if (style === "cardigan") {
    detail = `<path d="M80,${M.shY - 2} L120,${M.shY - 2} L114,204 L86,204 Z" fill="#ffffff" ${SS}/>
      <path d="M80,${M.shY} L90,204 M120,${M.shY} L110,204" fill="none" ${SM}/>`;
  } else if (style === "onepiece") {
    detail = `<path d="M80,${M.shY - 2} Q100,${M.shY + 16} 120,${M.shY - 2} Z" fill="${skin.base}" ${SS}/>
      <circle cx="100" cy="${M.shY + 16}" r="3.5" fill="#f43f5e" ${SS}/>`;
  } else if (style === "tshirt") {
    detail = `<path d="M80,${M.shY - 1} Q100,${M.shY + 16} 120,${M.shY - 1}" fill="${skin.base}" ${SM}/>`;
  } else if (style === "baby-bib") {
    detail = `<path d="M82,${M.shY - 1} Q100,${M.shY + 28} 118,${M.shY - 1} C120,${M.shY + 24} 112,${M.shY + 34} 100,${M.shY + 34} C88,${M.shY + 34} 80,${M.shY + 24} 82,${M.shY - 1} Z" fill="#ffffff" ${SS}/>
      <circle cx="100" cy="${M.shY + 18}" r="4" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>`;
  } else {
    detail = `<path d="M74,${M.shY + 2} Q100,${M.shY + 22} 126,${M.shY + 2}" fill="none" stroke="rgba(0,0,0,0.18)" stroke-width="6" stroke-linecap="round"/>
      <line x1="92" y1="${M.shY + 12}" x2="90" y2="190" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      <line x1="108" y1="${M.shY + 12}" x2="110" y2="190" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>`;
  }

  const necklaceSVG = person.extras.necklace
    ? `<path d="M84,${M.shY + 2} Q100,${M.shY + 18} 116,${M.shY + 2}" fill="none" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>
       <circle cx="100" cy="${M.shY + 10}" r="2.8" fill="#fde047" stroke="${INK}" stroke-width="1.6"/>`
    : "";

  return `<path d="${shPath}" fill="${baseCol}" ${SM}/>${detail}${necklaceSVG}`;
}

function renderCap(wearCap, hairStyle, capSx, team, INK, SM) {
  if (!wearCap) return "";
  const capOffsetY = hairStyle === "afro" ? -6 : 0;
  return `<g transform="translate(100, ${capOffsetY}) scale(${capSx}, 1) translate(-100, 0)">
    <path d="M50,75 Q100,62 152,75 Q138,83 100,80 Q64,82 50,75 Z" fill="${INK}" ${SM}/>
    <path d="M53,74 C53,36 74,26 100,26 C126,26 147,36 147,74 Z" fill="${team.color}" ${SM}/>
    <path d="M68,40 C76,34 88,32 98,32" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="4.5" stroke-linecap="round"/>
    <ellipse cx="100" cy="25" rx="6" ry="3.2" fill="${INK}"/>
    <path d="M50,75 C70,62 130,62 152,75 C132,71 68,71 50,75 Z" fill="${team.color}" ${SM}/>
    <circle cx="100" cy="52" r="7.5" fill="${team.ink}" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="100" cy="52" r="3.8" fill="${team.color}"/>
  </g>`;
}

function renderHeadAccessories(person, earL, earR, SM, SS) {
  let out = "";
  if (person.extras.earrings) {
    out += `<circle cx="${earL - 2}" cy="112" r="3.2" fill="#facc15" ${SS}/>
      <circle cx="${earR + 2}" cy="112" r="3.2" fill="#facc15" ${SS}/>`;
  }
  if (person.extras.hairRibbon) {
    out += `<circle cx="${earL - 1}" cy="76" r="5" fill="#f43f5e" ${SS}/>
      <circle cx="${earR + 1}" cy="76" r="5" fill="#f43f5e" ${SS}/>`;
  }
  if (person.extras.headband) {
    out += `<path d="M${earL - 1},68 Q100,46 ${earR + 1},68 L${earR - 3},58 Q100,40 ${earL + 3},58 Z" fill="#ffffff" ${SM}/>`;
  }
  return out;
}

function renderStandardNpcInner(person, opts, uid) {
  const L = CONFIG.look;
  const INK = L.outline;
  const SM = `stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"`;
  const SS = `stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
  const team = CONFIG.teams[opts.teamId] || { color: "#1f4a72", ink: "#ffffff" };
  const expr = L.people.expressions.includes(opts.expression) ? opts.expression : "normal";
  const isF = person.gender === "female";
  const size = Number.isFinite(opts.size) && opts.size > 0 ? opts.size : 64;
  const blink = opts.blink ?? (size >= L.blinkMinSize);

  const skin = L.skinTones.find((x) => x.id === person.skinTone) || L.skinTones[1];
  const hairHex = (L.hairColors.find((x) => x.id === person.hairColor) || L.hairColors[1]).hex;

  const M = bodyMetrics(person.bodyType, isF, person.childStage);
  const earL = 100 - M.fW;
  const earR = 100 + M.fW;
  const eyeL = 100 - M.eyeDx;
  const eyeR = 100 + M.eyeDx;
  const eyeY = person.childStage === "baby" ? 100 : 97;
  const mouthY = person.childStage === "baby" ? 120 : 121;
  const neckL = 100 - M.neckW / 2;

  const backHair = renderBackHair(person.hairStyle, earL, earR, hairHex, SM, SS);
  const bodySVG = renderOutfit(person, M, skin, team, INK, SM, SS);

  const facePath = isF || person.childStage === "baby" || person.childStage === "toddler"
    ? `M${earL},82 C${earL},118 ${100 - M.fW * 0.65},${M.jawY} 100,${M.jawY} C${100 + M.fW * 0.65},${M.jawY} ${earR},118 ${earR},82 C${earR},58 122,50 100,50 C78,50 ${earL},58 ${earL},82 Z`
    : `M${earL},82 C${earL},120 ${100 - M.fW * 0.78},${M.jawY} 100,${M.jawY} C${100 + M.fW * 0.78},${M.jawY} ${earR},120 ${earR},82 C${earR},58 122,50 100,50 C78,50 ${earL},58 ${earL},82 Z`;

  const faceBaseSVG = `<path d="M${neckL},132 L${neckL},${M.shY + 4} Q100,${M.shY + 12} ${neckL + M.neckW},${M.shY + 4} L${neckL + M.neckW},132 Z" fill="${skin.base}" ${SM}/>
    <path d="M${neckL + 1},136 Q100,147 ${neckL + M.neckW - 1},136 L${neckL + M.neckW - 1},144 Q100,152 ${neckL + 1},144 Z" fill="${skin.shadow}"/>
    <path d="M${earL + 1},94 C${earL - 9},92 ${earL - 10},112 ${earL + 1},112" fill="${skin.base}" ${SM}/>
    <path d="M${earR - 1},94 C${earR + 9},92 ${earR + 10},112 ${earR - 1},112" fill="${skin.base}" ${SM}/>
    <path d="${facePath}" fill="${skin.base}" ${SM}/>
    ${expr === "sad" ? `<path d="${facePath}" fill="url(#gloom-${uid})"/>` : ""}`;

  const blushOp = expr === "blush" ? 0.72 : expr === "sad" ? 0.1 : (isF || person.childStage ? 0.4 : 0.2);
  let skinDetails = `<ellipse cx="${eyeL - 6}" cy="${eyeY + 13}" rx="7.5" ry="4.2" fill="${skin.cheek}" opacity="${blushOp}"/>
    <ellipse cx="${eyeR + 6}" cy="${eyeY + 13}" rx="7.5" ry="4.2" fill="${skin.cheek}" opacity="${blushOp}"/>
    <path d="M99,104 Q97,110 101,111" fill="none" stroke="${skin.shadow}" stroke-width="2.2" stroke-linecap="round"/>`;
  if (expr === "blush") {
    skinDetails += `<g stroke="#f43f5e" stroke-width="1.6" opacity="0.65">
      <line x1="${eyeL - 9}" y1="${eyeY + 11}" x2="${eyeL - 12}" y2="${eyeY + 16}"/>
      <line x1="${eyeL - 4}" y1="${eyeY + 11}" x2="${eyeL - 7}" y2="${eyeY + 16}"/>
      <line x1="${eyeR + 4}" y1="${eyeY + 11}" x2="${eyeR + 1}" y2="${eyeY + 16}"/>
      <line x1="${eyeR + 9}" y1="${eyeY + 11}" x2="${eyeR + 6}" y2="${eyeY + 16}"/>
    </g>`;
  }
  if (person.ageStage === "veteran") {
    skinDetails += `<g stroke="${skin.shadow}" stroke-width="1.8" stroke-linecap="round">
      <path d="M${eyeL - 11},${eyeY + 1} L${eyeL - 15},${eyeY + 3} M${eyeR + 11},${eyeY + 1} L${eyeR + 15},${eyeY + 3}"/>
      <path d="M${eyeL - 3},${mouthY - 4} Q${eyeL - 5},${mouthY + 2} ${eyeL - 1},${mouthY + 6}" fill="none"/>
      <path d="M${eyeR + 3},${mouthY - 4} Q${eyeR + 5},${mouthY + 2} ${eyeR + 1},${mouthY + 6}" fill="none"/>
    </g>`;
  }

  const beardCol = person.ageStage === "veteran" && person.hairColor === "black" ? "#3b424d" : hairHex;
  const beardSVG = renderBeard(person.beard, beardCol, isF, earL, earR, M.jawY, mouthY, SM, SS);
  const eyesSVG = renderEyes(person.eyes, expr, isF, person.childStage, eyeL, eyeR, eyeY, INK, blink);
  const browCol = person.hairColor === "silver" || person.hairColor === "blonde" ? "#64748b" : hairHex;
  const browsSVG = renderBrows(person.brows, expr, isF, eyeL, eyeR, eyeY, browCol);
  const mouthSVG = renderMouth(expr, person.kind, isF, person.beard === "full-beard", mouthY, INK, SS);
  const eyewearSVG = renderEyewear(person.eyewear, earL, earR, eyeL, eyeR, eyeY, INK);

  const fl = earL - 2;
  const fr = earR + 2;
  const frontHair = renderFrontHair(person.hairStyle, person.wearCap, fl, fr, hairHex, person.ageStage, person.hairColor, person.childStage, SM, SS);
  const capSVG = renderCap(person.wearCap, person.hairStyle, M.capSx, team, INK, SM);
  const accSVG = renderHeadAccessories(person, earL, earR, SM, SS);

  const headContent = `${faceBaseSVG}${skinDetails}${beardSVG}${eyesSVG}${browsSVG}${mouthSVG}${eyewearSVG}${frontHair}${capSVG}${accSVG}`;
  const headWrapped = M.headScale !== 1
    ? `<g transform="translate(100, 110) scale(${M.headScale}) translate(-100, -110)">${headContent}</g>`
    : headContent;

  return `${backHair}${bodySVG}${headWrapped}`;
}

// 種類ごとの描画テーブル（あとで個別 SVG が届いたときに差し替えやすい）
const RENDERERS = {
  manager: renderStandardNpcInner,
  coach: renderStandardNpcInner,
  reporter: renderStandardNpcInner,
  tabloid: renderStandardNpcInner,
  president: renderStandardNpcInner,
  realtor: renderStandardNpcInner,
  doctor: renderStandardNpcInner,
  staff: renderStandardNpcInner,
  partner: renderStandardNpcInner,
  spouse: renderStandardNpcInner,
  child: renderStandardNpcInner,
};

/** 登場人物の内側 SVG 要素（200x200 座標系）を返す */
export function renderNpcInner(kind, person, opts = {}, uid = `pf_${++pfUid}`) {
  const fn = RENDERERS[person?.kind || kind] || renderStandardNpcInner;
  return fn(person, opts, uid);
}

/**
 * 登場人物の顔 SVG 文字列（viewBox 0 0 200 200）を返す。DOM を使わないので Node でもテストできる
 * @param {string} kind manager|coach|reporter|tabloid|president|realtor|doctor|staff|partner|spouse|child
 * @param {object} opts { seed, expression, size, teamId, variant, age, stage, gender, skinTone, hairColor, mark, blink }
 */
export function personSvg(kind, opts = {}) {
  const L = CONFIG.look;
  const INK = L.outline;
  const uid = `pf_${++pfUid}`;
  const person = generatePersonFromSeed(kind, opts);
  const size = Number.isFinite(opts.size) && opts.size > 0 ? opts.size : 64;
  const bg = opts.bg || person.bgColor || "#e2e8f0";
  const label = esc(opts.label || KIND_LABELS[person.kind] || "人物");
  const inner = renderNpcInner(person.kind, person, { ...opts, size }, uid);
  const markSVG = renderMangaMark(opts.mark, INK);

  return `<svg xmlns="${NS}" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="${label}の顔">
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
    ${inner}
  </g>
  <circle cx="100" cy="100" r="95" fill="none" stroke="rgba(30,41,59,0.14)" stroke-width="3"/>
  ${markSVG}
</svg>`;
}

/**
 * 登場人物の顔アイコン要素（<span class="avatar person-avatar">）を返す
 * @param {string} kind
 * @param {object} opts { seed, expression, size, teamId, variant, age, stage, gender, mark, blink }
 */
export function personFace(kind, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "avatar person-avatar";
  wrap.innerHTML = personSvg(kind, opts).trim();
  return wrap;
}
