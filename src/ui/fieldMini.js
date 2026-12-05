// ミニ球場の SVG と打球軌道アニメーション（外部ライブラリなし・DOM なしで生成可能）
import { CONFIG } from "../core/config.js";
import { Rng } from "../core/rng.js";

const NS = "http://www.w3.org/2000/svg";
const OUTLINE = CONFIG.look.outline;

export const PLAY_TYPES = [
  "single",
  "double",
  "triple",
  "homerun",
  "groundout",
  "flyout",
  "strikeout",
  "walk",
];

// viewBox 360x225 上の守備 9 ポジション（P, C, 1B, 2B, SS, 3B, LF, CF, RF）
export const DEFENDER_POSITIONS = [
  { pos: "P", x: 180, y: 152 },
  { pos: "C", x: 180, y: 208 },
  { pos: "1B", x: 234, y: 134 },
  { pos: "2B", x: 204, y: 114 },
  { pos: "SS", x: 156, y: 114 },
  { pos: "3B", x: 126, y: 134 },
  { pos: "LF", x: 98, y: 90 },
  { pos: "CF", x: 180, y: 74 },
  { pos: "RF", x: 262, y: 90 },
];

// 塁上の走者位置（1塁・2塁・3塁）
export const BASE_POSITIONS = [
  { base: 1, x: 234, y: 152 },
  { base: 2, x: 180, y: 108 },
  { base: 3, x: 126, y: 152 },
];

const HOME_X = 180;
const HOME_Y = 196;

const TRAJECTORIES = {
  single: [
    { dirName: "レフト前", x: 106, y: 108, cx: 142, cy: 138 },
    { dirName: "左中間", x: 142, y: 96, cx: 160, cy: 132 },
    { dirName: "センター前", x: 182, y: 92, cx: 180, cy: 134 },
    { dirName: "右中間", x: 218, y: 96, cx: 200, cy: 132 },
    { dirName: "ライト前", x: 254, y: 108, cx: 218, cy: 138 },
  ],
  double: [
    { dirName: "レフト線", x: 62, y: 90, cx: 118, cy: 114 },
    { dirName: "左中間", x: 108, y: 72, cx: 138, cy: 94 },
    { dirName: "センター深め", x: 180, y: 62, cx: 180, cy: 88 },
    { dirName: "右中間", x: 252, y: 72, cx: 222, cy: 94 },
    { dirName: "ライト線", x: 298, y: 90, cx: 242, cy: 114 },
  ],
  triple: [
    { dirName: "左翼奥", hitX: 56, hitY: 84, endX: 76, endY: 74, cx: 114, cy: 104 },
    { dirName: "左中間フェンス際", hitX: 116, hitY: 62, endX: 142, endY: 57, cx: 144, cy: 84 },
    { dirName: "右中間フェンス際", hitX: 244, hitY: 62, endX: 218, endY: 57, cx: 216, cy: 84 },
    { dirName: "右翼奥", hitX: 304, hitY: 84, endX: 284, endY: 74, cx: 246, cy: 104 },
  ],
  homerun: [
    { dirName: "レフトスタンド", x: 54, y: 34, cx: 114, cy: 12, fw: [[296, 30], [244, 22]] },
    { dirName: "左中間スタンド", x: 106, y: 24, cx: 138, cy: 6, fw: [[296, 30], [246, 24]] },
    { dirName: "バックスクリーン", x: 180, y: 28, cx: 180, cy: 2, fw: [[68, 30], [292, 30]] },
    { dirName: "右中間スタンド", x: 254, y: 24, cx: 222, cy: 6, fw: [[64, 30], [114, 24]] },
    { dirName: "ライトスタンド", x: 306, y: 34, cx: 246, cy: 12, fw: [[64, 30], [116, 22]] },
  ],
  groundout: [
    { dirName: "三塁ゴロ", x: 126, y: 134, toFirst: true },
    { dirName: "遊撃ゴロ", x: 156, y: 114, toFirst: true },
    { dirName: "投ゴロ", x: 180, y: 152, toFirst: true },
    { dirName: "二塁ゴロ", x: 204, y: 114, toFirst: true },
    { dirName: "一塁ゴロ", x: 234, y: 134, toFirst: false },
  ],
  flyout: [
    { dirName: "左飛", x: 98, y: 90, cx: 132, cy: 68 },
    { dirName: "左中間飛", x: 138, y: 86, cx: 156, cy: 64 },
    { dirName: "中飛", x: 180, y: 74, cx: 180, cy: 56 },
    { dirName: "右中間飛", x: 222, y: 86, cx: 204, cy: 64 },
    { dirName: "右飛", x: 262, y: 90, cx: 228, cy: 68 },
  ],
  strikeout: [
    { dirName: "ストレート", ctrlX: 180 },
    { dirName: "左変化", ctrlX: 172 },
    { dirName: "右変化", ctrlX: 188 },
  ],
  walk: [
    { dirName: "外角左", endX: 166, endY: 198, ctrlX: 170 },
    { dirName: "外角右", endX: 194, endY: 198, ctrlX: 190 },
  ],
};

let fieldUid = 0;

/** #rrggbb / #rgb を指定係数で暗くした #rrggbb を返す */
export function darkenHex(hex, factor = 0.62) {
  if (typeof hex !== "string") return OUTLINE;
  const raw = hex.trim().replace(/^#/, "");
  let r, g, b;
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    r = parseInt(raw[0] + raw[0], 16);
    g = parseInt(raw[1] + raw[1], 16);
    b = parseInt(raw[2] + raw[2], 16);
  } else if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
  } else {
    return OUTLINE;
  }
  const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0.62));
  const toHex = (n) => Math.max(0, Math.min(255, Math.round(n * f))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** 試合の打席結果コードや実況テキストから描画用の8種類に分類する */
export function classifyPlay(ev, opts = {}) {
  if (typeof ev !== "string" || !ev) return null;
  if (PLAY_TYPES.includes(ev)) return ev;
  switch (ev) {
    case "1B":
    case "BUNT_HIT":
    case "ROE":
      return "single";
    case "2B":
      return "double";
    case "3B":
      return "triple";
    case "HR":
      return "homerun";
    case "K":
      return "strikeout";
    case "BB":
      return "walk";
    case "SAC":
    case "BUNT_FAIL":
      return "groundout";
    case "OUT": {
      const text = Array.isArray(opts.lines) ? opts.lines.join(" ") : String(opts.lines || "");
      if (text.includes("フライ") || text.includes("ライナー")) return "flyout";
      if (text.includes("ゴロ") || text.includes("ダブルプレー") || text.includes("併殺")) return "groundout";
      const rng = Rng.fromSeed(`field-out:${opts.seed ?? ""}:${opts.paNo ?? 0}`);
      return rng.pick(["groundout", "flyout"]);
    }
    case "INNING_OVER":
    default:
      return null;
  }
}

/** 打球種別とシード・打席番号から軌道プリセットを決定的に選ぶ */
export function pickTrajectory(playType, seed = "", paNo = 0, hint = "") {
  if (!PLAY_TYPES.includes(playType)) return null;
  const list = TRAJECTORIES[playType];
  const rng = Rng.fromSeed(`field-traj:${playType}:${paNo}:${seed}`);
  // 実況の文章に方向が書いてあれば、それに合う軌道から選ぶ（文章と絵を合わせる）
  const want = sideOf(hint);
  const idx = list.map((_, i) => i).filter((i) => want && sideOf(list[i].dirName) === want);
  const dirIndex = idx.length ? idx[rng.int(0, idx.length - 1)] : rng.int(0, list.length - 1);
  return { playType, dirIndex, ...list[dirIndex] };
}

/** 文章から打球の方向（left / leftCenter / center / rightCenter / right）を読む。なければ null */
export function sideOf(text) {
  const t = String(text || "");
  // いちばん先に出てくる方向の言葉を使う（「ライト前ヒット、一塁走者は三塁へ」はライト）
  const words = [
    ["leftCenter", /左中間/], ["rightCenter", /右中間/], ["left", /三遊間/], ["right", /一二塁間/],
    ["center", /センター|中堅|バックスクリーン|二塁ベース|ピッチャー|投手/],
    ["left", /レフト|左翼|サード|三塁|ショート|遊撃/],
    ["right", /ライト|右翼|ファースト|一塁|セカンド|二塁/],
  ];
  let best = null, at = Infinity;
  for (const [side, re] of words) {
    const m = re.exec(t);
    if (m && m.index < at) { best = side; at = m.index; }
  }
  return best;
}

function resolveTeam(teamId, teams) {
  const fromArg = teams && teams[teamId];
  const fromCfg = CONFIG.teams && CONFIG.teams[teamId];
  const t = fromArg || fromCfg || {};
  return {
    color: typeof t.color === "string" && t.color ? t.color : "#1e88e5",
    ink: typeof t.ink === "string" && t.ink ? t.ink : "#ffffff",
  };
}

function buildGroundBouncePath(tx, ty) {
  // ホームから目標点まで3回バウンドする軌道を作る
  const dx = tx - HOME_X;
  const dy = ty - HOME_Y;
  const p1x = (HOME_X + dx * 0.33).toFixed(1);
  const p1y = (HOME_Y + dy * 0.33).toFixed(1);
  const c1x = (HOME_X + dx * 0.17).toFixed(1);
  const c1y = (HOME_Y + dy * 0.17 - 10).toFixed(1);
  const p2x = (HOME_X + dx * 0.67).toFixed(1);
  const p2y = (HOME_Y + dy * 0.67).toFixed(1);
  const c2x = (HOME_X + dx * 0.50).toFixed(1);
  const c2y = (HOME_Y + dy * 0.50 - 7).toFixed(1);
  const c3x = (HOME_X + dx * 0.84).toFixed(1);
  const c3y = (HOME_Y + dy * 0.84 - 4).toFixed(1);
  return `M${HOME_X},${HOME_Y} Q${c1x},${c1y} ${p1x},${p1y} Q${c2x},${c2y} ${p2x},${p2y} Q${c3x},${c3y} ${tx},${ty}`;
}

function renderPlayEffect(traj) {
  if (!traj) return { arcSVG: "", burstSVG: "" };
  const p = traj.playType;

  if (p === "single") {
    return {
      arcSVG: `
        <path d="M${HOME_X},${HOME_Y} L${traj.x},${traj.y}" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="3" stroke-dasharray="4 4"/>
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${traj.cy} ${traj.x},${traj.y}" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(${traj.x}, ${traj.y})"><g class="anim-burst">
          <circle cx="0" cy="0" r="11" fill="none" stroke="#fde047" stroke-width="3"/>
          <circle cx="0" cy="0" r="5.5" fill="#ffffff" stroke="${OUTLINE}" stroke-width="1.8"/>
        </g></g>`,
    };
  }

  if (p === "double") {
    return {
      arcSVG: `
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${Math.round((HOME_Y + traj.y) / 2)} ${traj.x},${traj.y}" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="3" stroke-dasharray="4 4"/>
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${traj.cy} ${traj.x},${traj.y}" fill="none" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(${traj.x}, ${traj.y})"><g class="anim-burst">
          <circle cx="0" cy="0" r="14" fill="none" stroke="#38bdf8" stroke-width="3.5"/>
          <circle cx="0" cy="0" r="6" fill="#ffffff" stroke="${OUTLINE}" stroke-width="1.8"/>
        </g></g>`,
    };
  }

  if (p === "triple") {
    return {
      arcSVG: `
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${Math.round((HOME_Y + traj.hitY) / 2)} ${traj.hitX},${traj.hitY} L${traj.endX},${traj.endY}" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="3" stroke-dasharray="4 4"/>
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${traj.cy} ${traj.hitX},${traj.hitY} L${traj.endX},${traj.endY}" fill="none" stroke="#34d399" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(${traj.endX}, ${traj.endY})"><g class="anim-burst">
          <circle cx="0" cy="0" r="15" fill="none" stroke="#34d399" stroke-width="3.5"/>
          <circle cx="0" cy="0" r="6" fill="#ffffff" stroke="${OUTLINE}" stroke-width="1.8"/>
        </g></g>`,
    };
  }

  if (p === "homerun") {
    const fw = traj.fw
      .map(([fx, fy], i) => `
        <g transform="translate(${fx}, ${fy})"><g class="anim-burst" stroke="${i === 0 ? "#fb7185" : "#38bdf8"}" stroke-width="2.2" stroke-linecap="round">
          <line x1="0" y1="-12" x2="0" y2="12"/><line x1="-12" y1="0" x2="12" y2="0"/>
          <line x1="-8.5" y1="-8.5" x2="8.5" y2="8.5"/><line x1="8.5" y1="-8.5" x2="-8.5" y2="8.5"/>
        </g></g>`)
      .join("");
    return {
      arcSVG: `
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${Math.round((HOME_Y + traj.y) / 2) + 12} ${traj.x},${traj.y + 20}" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="3" stroke-dasharray="5 5"/>
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${traj.cy} ${traj.x},${traj.y}" fill="none" stroke="#facc15" stroke-width="5.2" stroke-dasharray="10 6" stroke-linecap="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(${traj.x}, ${traj.y})"><g class="anim-burst">
          <polygon points="0,-20 5,-6 19,-7 8,3 13,17 0,9 -13,17 -8,3 -19,-7 -5,-6" fill="#facc15" stroke="#ef4444" stroke-width="2.2"/>
          <circle cx="0" cy="0" r="5" fill="#ffffff" stroke="${OUTLINE}" stroke-width="1.6"/>
        </g></g>${fw}`,
    };
  }

  if (p === "groundout") {
    const groundPath = buildGroundBouncePath(traj.x, traj.y);
    const throwPath = traj.toFirst
      ? `<path d="M${traj.x},${traj.y} L234,152" fill="none" stroke="#f97316" stroke-width="2.6" stroke-dasharray="5 4" stroke-linecap="round" class="anim-ground-throw"/>`
      : "";
    return {
      arcSVG: `
        <path d="M${HOME_X},${HOME_Y} L${traj.x},${traj.y}" fill="none" stroke="rgba(0,0,0,0.22)" stroke-width="2.4" stroke-dasharray="3 3"/>
        <path d="${groundPath}" fill="none" stroke="#fb923c" stroke-width="3.6" stroke-linecap="round" class="anim-draw-arc"/>
        ${throwPath}`,
      burstSVG: `
        <g transform="translate(234, 152)"><g class="anim-badge-pop">
          <circle cx="0" cy="0" r="9" fill="${OUTLINE}" stroke="#ffffff" stroke-width="1.6"/>
          <path d="M-3.5,-3.5 L3.5,3.5 M3.5,-3.5 L-3.5,3.5" stroke="#fb923c" stroke-width="2.2" stroke-linecap="round"/>
        </g></g>`,
    };
  }

  if (p === "flyout") {
    const arcCy = traj.cy - 44;
    return {
      arcSVG: `
        <path d="M${HOME_X},${HOME_Y} L${traj.x},${traj.y}" fill="none" stroke="rgba(0,0,0,0.24)" stroke-width="2.6" stroke-dasharray="4 4"/>
        <path d="M${HOME_X},${HOME_Y} Q${traj.cx},${arcCy} ${traj.x},${traj.y}" fill="none" stroke="#cbd5e1" stroke-width="3.8" stroke-linecap="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(${traj.x}, ${traj.y})"><g class="anim-badge-pop">
          <circle cx="0" cy="0" r="10.5" fill="none" stroke="#f8fafc" stroke-width="2.4"/>
          <circle cx="0" cy="0" r="6" fill="${OUTLINE}" stroke="#ffffff" stroke-width="1.4"/>
          <path d="M-2.5,-2.5 L2.5,2.5 M2.5,-2.5 L-2.5,2.5" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
        </g></g>`,
    };
  }

  if (p === "strikeout") {
    return {
      arcSVG: `
        <path d="M180,152 Q${traj.ctrlX},174 ${HOME_X},${HOME_Y}" fill="none" stroke="#f8fafc" stroke-width="2.8" stroke-dasharray="4 3" stroke-linecap="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(180, 188)"><g class="anim-badge-pop">
          <path d="M-24,6 Q0,-16 24,4" fill="none" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" stroke-dasharray="6 4"/>
          <circle cx="0" cy="-16" r="14" fill="${OUTLINE}" stroke="#f8fafc" stroke-width="2"/>
          <text x="0" y="-11" text-anchor="middle" font-size="14" font-weight="900" fill="#facc15">K</text>
        </g></g>`,
    };
  }

  if (p === "walk") {
    return {
      arcSVG: `
        <path d="M180,152 Q${traj.ctrlX},175 ${traj.endX},${traj.endY}" fill="none" stroke="#94a3b8" stroke-width="2.4" stroke-dasharray="4 3" stroke-linecap="round"/>
        <path d="M${HOME_X},${HOME_Y} L234,152" fill="none" stroke="#4ade80" stroke-width="3.6" stroke-linecap="round" class="anim-draw-arc"/>`,
      burstSVG: `
        <g transform="translate(234, 152)"><g class="anim-badge-pop">
          <rect x="-15" y="-23" width="30" height="15" rx="7.5" fill="${OUTLINE}" stroke="#4ade80" stroke-width="1.8"/>
          <text x="0" y="-12.5" text-anchor="middle" font-size="8.5" font-weight="900" fill="#4ade80">四球</text>
        </g></g>`,
    };
  }

  return { arcSVG: "", burstSVG: "" };
}

/**
 * ミニ球場 SVG 文字列を生成する（DOM なし・Node 動作可能）
 * @param {object} opts
 * @returns {string}
 */
export function renderMiniFieldSvg(opts = {}) {
  const uid = ++fieldUid;
  const skyId = `fm-sky-${uid}`;
  const clipId = `fm-of-${uid}`;

  const homeTeamId = opts.homeTeamId ?? 0;
  const fieldingTeamId = opts.fieldingTeamId ?? homeTeamId;
  const battingTeamId = opts.battingTeamId ?? homeTeamId;
  const teams = opts.teams || CONFIG.teams;

  const home = resolveTeam(homeTeamId, teams);
  const fielding = resolveTeam(fieldingTeamId, teams);
  const batting = resolveTeam(battingTeamId, teams);
  const homeDark = darkenHex(home.color, 0.62);
  const dugoutDark = darkenHex(home.color, 0.65);

  const isDay = opts.timeOfDay === "day";
  const skyTop = isDay ? "#38bdf8" : "#0f172a";
  const skyBot = isDay ? "#bae6fd" : "#1e293b";
  const lampColor = isDay ? "#cbd5e1" : "#fef08a";
  const standOuter = isDay ? "#475569" : "#334155";
  const standInner = isDay ? "#64748b" : "#475569";

  const playType = classifyPlay(opts.playType ?? opts.ev, {
    lines: opts.lines,
    seed: opts.seed ?? "",
    paNo: opts.paNo ?? 0,
  });
  const lastLine = Array.isArray(opts.lines) ? String(opts.lines[opts.lines.length - 1] || "") : String(opts.lines || "");
  const traj = playType ? pickTrajectory(playType, opts.seed ?? "", opts.paNo ?? 0, lastLine) : null;
  const { arcSVG, burstSVG } = renderPlayEffect(traj);

  // 観客ドット（参考の円弧配置をシードなし決定論で生成）
  const crowdColors = [home.color, home.ink, "#facc15", "#38bdf8", "#f472b6", "#cbd5e1"];
  let crowdDots = "";
  for (let i = 0; i < 28; i++) {
    const angle = Math.PI + (i / 27) * Math.PI;
    const r1 = 158;
    const r2 = 172;
    const x1 = (180 + Math.cos(angle) * r1).toFixed(1);
    const y1 = (180 + Math.sin(angle) * (r1 * 0.88)).toFixed(1);
    const x2 = (180 + Math.cos(angle) * r2).toFixed(1);
    const y2 = (180 + Math.sin(angle) * (r2 * 0.88)).toFixed(1);
    if (Number(y1) < 118 && (Number(x1) < 130 || Number(x1) > 230)) {
      crowdDots += `<circle cx="${x1}" cy="${y1}" r="2.6" fill="${crowdColors[i % crowdColors.length]}" opacity="0.9"/>`;
    }
    if (Number(y2) < 104 && (Number(x2) < 126 || Number(x2) > 234)) {
      crowdDots += `<circle cx="${x2}" cy="${y2}" r="2.5" fill="${crowdColors[(i + 2) % crowdColors.length]}" opacity="0.8"/>`;
    }
  }

  // 守備 9 人（守備側の球団色の点）
  const defenders = DEFENDER_POSITIONS.map(({ pos, x, y }) => `
    <g data-defender="${pos}" transform="translate(${x}, ${y})">
      <ellipse cx="0" cy="4.2" rx="4.2" ry="1.8" fill="rgba(0,0,0,0.28)"/>
      <circle cx="0" cy="0" r="4.4" fill="${fielding.color}" stroke="${OUTLINE}" stroke-width="1.6"/>
      <path d="M-3.4,-1 C-2.8,-4.3 2.8,-4.3 3.4,-1 Z" fill="${fielding.ink}" opacity="0.9"/>
    </g>`).join("");

  // 塁上の走者（打席の結果のあとの状態・攻撃側の球団色、球団文字なし）
  const runners = Array.isArray(opts.runners) ? opts.runners : [false, false, false];
  const runnerDots = BASE_POSITIONS.map(({ base, x, y }, idx) => {
    if (!runners[idx]) return "";
    return `
      <g data-runner="${base}" transform="translate(${x}, ${y})">
        <circle cx="0" cy="0" r="9.5" fill="${batting.color}" opacity="0.32"/>
        <circle cx="0" cy="0" r="6" fill="${batting.color}" stroke="#ffffff" stroke-width="2.1"/>
        <circle cx="0" cy="0" r="2.1" fill="${batting.ink}"/>
      </g>`;
  }).join("");

  // スコア表示（球団名は書かず数字のみ）
  const hasScore = Array.isArray(opts.score) && opts.score.length >= 2 && Number.isFinite(Number(opts.score[0])) && Number.isFinite(Number(opts.score[1]));
  const visionBottom = hasScore
    ? `<text x="180" y="34" text-anchor="middle" font-family="monospace" font-size="9.5" font-weight="900" fill="#4ade80">${Number(opts.score[0])} - ${Number(opts.score[1])}</text>`
    : `<g fill="#4ade80" opacity="0.85">
        <circle cx="152" cy="31" r="1.6"/><circle cx="163" cy="31" r="1.6"/><circle cx="174" cy="31" r="1.6"/>
        <circle cx="186" cy="31" r="1.6"/><circle cx="197" cy="31" r="1.6"/><circle cx="208" cy="31" r="1.6"/>
      </g>`;

  const lampRows = [42, 49, 56, 63, 296, 303, 310, 317];
  const lampCircles = lampRows
    .map((lx) => `<circle cx="${lx}" cy="12" r="2.2"/><circle cx="${lx}" cy="20" r="2.2"/>`)
    .join("");

  const cls = opts.fast ? "field-mini-svg field-mini-fast" : "field-mini-svg";

  return `<svg xmlns="${NS}" viewBox="0 0 360 225" preserveAspectRatio="xMidYMid meet" class="${cls}" data-play="${playType || "idle"}" data-time="${isDay ? "day" : "night"}" role="img" aria-label="ミニ球場">
    <defs>
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${skyTop}"/>
        <stop offset="100%" stop-color="${skyBot}"/>
      </linearGradient>
      <clipPath id="${clipId}">
        <path d="M180,206 L24,88 Q180,10 336,88 Z"/>
      </clipPath>
    </defs>

    <rect width="360" height="225" fill="url(#${skyId})"/>
    <path d="M180,225 L-10,82 Q180,-34 370,82 Z" fill="${standOuter}"/>
    <path d="M180,218 L6,86 Q180,-16 354,86 Z" fill="${standInner}"/>
    ${crowdDots}

    <g stroke="${OUTLINE}" stroke-width="1.5">
      <rect x="34" y="6" width="38" height="20" rx="4" fill="#1e293b"/>
      <rect x="288" y="6" width="38" height="20" rx="4" fill="#1e293b"/>
      <g fill="${lampColor}" stroke="none">${lampCircles}</g>
    </g>

    <g>
      <line x1="120" y1="8" x2="120" y2="30" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round"/>
      <polygon points="120,9 103,13.5 120,18" fill="${home.color}" stroke="${OUTLINE}" stroke-width="1.2"/>
      <line x1="115" y1="12" x2="115" y2="15" stroke="${home.ink}" stroke-width="1.5"/>
      <line x1="240" y1="8" x2="240" y2="30" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round"/>
      <polygon points="240,9 257,13.5 240,18" fill="${home.color}" stroke="${OUTLINE}" stroke-width="1.2"/>
      <line x1="245" y1="12" x2="245" y2="15" stroke="${home.ink}" stroke-width="1.5"/>
    </g>

    <g>
      <rect x="132" y="5" width="96" height="36" rx="5" fill="#0f172a" stroke="${OUTLINE}" stroke-width="2"/>
      <rect x="133.5" y="6.5" width="93" height="33" rx="3.5" fill="none" stroke="#64748b" stroke-width="1"/>
      <rect x="138" y="10" width="84" height="12" rx="2" fill="${home.color}"/>
      <rect x="142" y="14.5" width="26" height="3" rx="1.5" fill="${home.ink}" opacity="0.9"/>
      <polygon points="180,12 184,16 180,20 176,16" fill="${home.ink}"/>
      <rect x="192" y="14.5" width="26" height="3" rx="1.5" fill="${home.ink}" opacity="0.9"/>
      ${visionBottom}
    </g>

    <path d="M180,206 L22,88 Q180,8 338,88 Z" fill="#b08968" stroke="${OUTLINE}" stroke-width="2"/>

    <g clip-path="url(#${clipId})">
      <path d="M180,206 L24,88 Q180,10 336,88 Z" fill="#236b3f"/>
      <g fill="#2e8550" opacity="0.65">
        <rect x="20" y="30" width="320" height="14"/>
        <rect x="20" y="58" width="320" height="14"/>
        <rect x="20" y="86" width="320" height="14"/>
        <rect x="20" y="114" width="320" height="14"/>
        <rect x="20" y="142" width="320" height="14"/>
        <rect x="20" y="170" width="320" height="14"/>
      </g>
      <path d="M24,88 Q180,14 336,88" fill="none" stroke="#b08968" stroke-width="11"/>
    </g>

    <path d="M24,88 Q180,10 336,88" fill="none" stroke="${homeDark}" stroke-width="6"/>
    <path d="M24,86 Q180,8 336,86" fill="none" stroke="#facc15" stroke-width="2.5"/>
    <text x="44" y="84" font-size="7" font-weight="900" fill="#fef08a">100m</text>
    <text x="180" y="55" text-anchor="middle" font-size="7.5" font-weight="900" fill="#fef08a">122m</text>
    <text x="316" y="84" text-anchor="end" font-size="7" font-weight="900" fill="#fef08a">100m</text>

    <line x1="25" y1="88" x2="25" y2="44" stroke="#facc15" stroke-width="3.2" stroke-linecap="round"/>
    <line x1="335" y1="88" x2="335" y2="44" stroke="#facc15" stroke-width="3.2" stroke-linecap="round"/>

    <path d="M180,214 L88,144 L106,130 L180,192 L254,130 L272,144 Z" fill="#c2956e" opacity="0.65"/>
    <rect x="92" y="168" width="28" height="9" rx="2" fill="#1e293b" stroke="#94a3b8" stroke-width="1" transform="rotate(36 106 172)"/>
    <rect x="240" y="168" width="28" height="9" rx="2" fill="${dugoutDark}" stroke="${home.ink}" stroke-width="1" transform="rotate(-36 254 172)"/>

    <path d="M180,206 L112,152 Q180,84 248,152 Z" fill="#d4a373" stroke="#b08968" stroke-width="1.5"/>
    <polygon points="180,118 222,152 180,186 138,152" fill="#2e8550"/>
    <polygon points="180,108 234,152 180,198 126,152" fill="none" stroke="#e2b88c" stroke-width="6"/>
    <line x1="180" y1="198" x2="25" y2="88" stroke="#ffffff" stroke-width="2" opacity="0.92"/>
    <line x1="180" y1="198" x2="335" y2="88" stroke="#ffffff" stroke-width="2" opacity="0.92"/>

    <circle cx="180" cy="152" r="11" fill="#d4a373" stroke="#b08968" stroke-width="1.2"/>
    <rect x="176" y="151" width="8" height="2.4" fill="#ffffff"/>

    <circle cx="180" cy="198" r="16" fill="#d4a373" stroke="#b08968" stroke-width="1.2"/>
    <rect x="169" y="191" width="6" height="12" fill="none" stroke="#ffffff" stroke-width="1.2"/>
    <rect x="185" y="191" width="6" height="12" fill="none" stroke="#ffffff" stroke-width="1.2"/>

    <polygon points="180,194 184,197 183,202 177,202 176,197" fill="#ffffff" stroke="${OUTLINE}" stroke-width="0.9"/>
    <rect x="176" y="104" width="8" height="8" fill="#ffffff" stroke="${OUTLINE}" stroke-width="0.9" transform="rotate(45 180 108)"/>
    <rect x="230" y="148" width="8" height="8" fill="#ffffff" stroke="${OUTLINE}" stroke-width="0.9" transform="rotate(45 234 152)"/>
    <rect x="122" y="148" width="8" height="8" fill="#ffffff" stroke="${OUTLINE}" stroke-width="0.9" transform="rotate(45 126 152)"/>

    ${defenders}
    ${runnerDots}
    ${arcSVG}
    ${burstSVG}
  </svg>`;
}

/** DOM 要素としてミニ球場ラッパーを返す */
export function fieldMini(opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = opts.timeOfDay === "day" ? "field-mini-wrap is-day" : "field-mini-wrap";
  wrap.innerHTML = renderMiniFieldSvg(opts).trim();
  return wrap;
}
