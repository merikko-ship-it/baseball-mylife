// 選手のアイコン（SVG で描く。画像素材は使わない）
// 帽子とユニフォームは球団の色、胸に背番号、表情は体調で変わる
import { CONFIG } from "../core/config.js";

const NS = "http://www.w3.org/2000/svg";

/** SVG の文字に入れる前に、記号を無害な形にする（名前はプレイヤーが入力するため） */
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 色を暗くする（amount 0〜1） */
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.round(c * (1 - amount)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

// 体調ごとの口と眉（絶不調〜絶好調）
const MOUTH = [
  "M43 57 Q48 53 53 57", // 絶不調：への字
  "M43.5 56 Q48 54.5 52.5 56", // 不調
  "M44 55.5 L52 55.5", // 普通
  "M43 54 Q48 58 53 54", // 好調：にっこり
  "M43.5 54 Q48 60 52.5 54 Z", // 絶好調：口を開けて笑う
];
const BROW_TILT = [-2.5, -1.2, 0, 0, 0]; // マイナスで眉の内側が上がる（困り顔）

/** 背番号（前の版のセーブで番号がなければ、選手の番号から決まった形で出す） */
export function numberOf(p) {
  return p.number ?? ((p.id * 7) % 99) + 1;
}

/**
 * @param {object} p 選手（teamId・number を使う）
 * @param {object} opts { size, condition（0〜4） }
 */
export function avatar(p, opts = {}) {
  const t = CONFIG.teams[p.teamId] || { color: "#1f4a72", ink: "#ffffff", nickname: "?" };
  const size = opts.size || 64;
  const cond = opts.condition ?? 2;
  const number = numberOf(p);
  const dark = shade(t.color, 0.25);
  const skin = "#f2c8a2", skinShade = "#e2ae86";
  const tilt = BROW_TILT[cond];
  const svg = `
<svg xmlns="${NS}" viewBox="0 0 96 96" width="${size}" height="${size}" role="img" aria-label="${esc(p.name)}のアイコン">
  <circle cx="48" cy="48" r="48" fill="${t.color}" opacity="0.14"/>
  <path d="M14 96 C14 74 28 66 48 66 C68 66 82 74 82 96 Z" fill="${t.color}"/>
  <path d="M40 66 L48 76 L56 66" fill="none" stroke="${t.ink}" stroke-width="2.5" stroke-linejoin="round"/>
  <text x="48" y="92" text-anchor="middle" font-size="15" font-weight="800" font-family="-apple-system, sans-serif" fill="${t.ink}">${esc(number)}</text>
  <rect x="43" y="58" width="10" height="10" rx="3" fill="${skinShade}"/>
  <circle cx="30.5" cy="46" r="3.5" fill="${skinShade}"/>
  <circle cx="65.5" cy="46" r="3.5" fill="${skinShade}"/>
  <ellipse cx="48" cy="45" rx="17" ry="17.5" fill="${skin}"/>
  <path d="M30.5 37 C30.5 20 65.5 20 65.5 37 Z" fill="${t.color}"/>
  <path d="M29.5 36.5 Q48 40.5 66.5 36.5 L70 39.5 Q48 44.5 26 39.5 Z" fill="${dark}"/>
  <circle cx="48" cy="29" r="4.2" fill="${t.ink}" opacity="0.95"/>
  <circle cx="48" cy="29" r="2.2" fill="${t.color}"/>
  <path d="M38.5 ${46.5 - tilt} L44.5 ${46.5 + tilt}" stroke="#4a3a30" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M51.5 ${46.5 + tilt} L57.5 ${46.5 - tilt}" stroke="#4a3a30" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="41.5" cy="50" r="1.9" fill="#2b2b2b"/>
  <circle cx="54.5" cy="50" r="1.9" fill="#2b2b2b"/>
  <circle cx="37.5" cy="54" r="2.6" fill="#f29a8a" opacity="0.45"/>
  <circle cx="58.5" cy="54" r="2.6" fill="#f29a8a" opacity="0.45"/>
  <path d="${MOUTH[cond]}" fill="${cond === 4 ? "#e07b6c" : "none"}" stroke="#7a3b32" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
  const wrap = document.createElement("span");
  wrap.className = "avatar";
  wrap.innerHTML = svg.trim();
  return wrap;
}
