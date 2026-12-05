// 投手の球速（km/h）と変化球の向きチャート・単一メーターの描画（SVG・外部ライブラリなし・DOM なしで生成可能）
import { CONFIG } from "../core/config.js";
import { velocityKmh } from "../core/hero/abilities.js";
import { sortedPitches } from "../core/league/pitches.js";

const OUTLINE = CONFIG.look.outline;
let pitchSvgUid = 0;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const DIR_FLIP = { L: "R", R: "L", DL: "DR", DR: "DL", UL: "UR", UR: "UL", D: "D" };

const DIR_META = {
  R: { angle: 0, arrow: "→", dx: 1, dy: 0 },
  L: { angle: 180, arrow: "←", dx: -1, dy: 0 },
  D: { angle: 90, arrow: "↓", dx: 0, dy: 1 },
  UR: { angle: -30, arrow: "↗", dx: Math.cos(-Math.PI / 6), dy: Math.sin(-Math.PI / 6) },
  UL: { angle: -150, arrow: "↖", dx: -Math.cos(-Math.PI / 6), dy: Math.sin(-Math.PI / 6) },
  DR: { angle: 42, arrow: "↘", dx: Math.cos((42 * Math.PI) / 180), dy: Math.sin((42 * Math.PI) / 180) },
  DL: { angle: 138, arrow: "↙", dx: -Math.cos((42 * Math.PI) / 180), dy: Math.sin((42 * Math.PI) / 180) },
};

/** 内部の球速値を km/h 表記にする */
export function formatVelocity(v, { compact = false, cfg = CONFIG } = {}) {
  const kmh = velocityKmh(v, cfg);
  return compact ? String(kmh) : `${kmh}km/h`;
}

/** 内部の球速の伸び幅を km/h 差分にする */
export function velocityDeltaKmh(dv, cfg = CONFIG) {
  return dv * cfg.heroPitch.kmh.per;
}

/** 次の +1km/h までの進み具合（0〜0.99）と表示用の % を返す */
export function velocityNextKmhProgress(v, cfg = CONFIG) {
  const K = cfg.heroPitch.kmh;
  const kmh = velocityKmh(v, cfg);
  const raw = K.base + K.per * v;
  const frac = clamp(raw - kmh + 0.5, 0, 0.99);
  return { kmh, frac, pct: Math.round(frac * 100) };
}

/** 内部の「変化球」の伸び幅を、対象球種の変化量（1〜7）の伸び目安へ換算する */
export function breakingLvGain(p, breakingDelta, pitchName = null, cfg = CONFIG) {
  const D = cfg.league.pitches.derive;
  if (!breakingDelta || breakingDelta <= 0) return 0;
  const list = Array.isArray(p?.pitches) ? p.pitches : [];
  if (!list.length) return breakingDelta / D.per;
  const sorted = list.slice().sort((a, b) => b.lv - a.lv);
  const first = (pitchName && list.find((x) => x.name === pitchName)) || sorted[0];
  const order = [first, ...sorted.filter((x) => x !== first)];
  for (const x of order) {
    if (x.lv < 7 - 1e-9) {
      const rank = sorted.indexOf(x);
      const per = D.per * (D.weights[rank] ?? D.weights[D.weights.length - 1]);
      return breakingDelta / per;
    }
  }
  const rank = sorted.indexOf(first);
  const per = D.per * (D.weights[rank] ?? D.weights[D.weights.length - 1]);
  return breakingDelta / per;
}

/** 狭い表向けの短い変化球表記（例：スラ5・フォ3） */
export function formatPitchSummary(p, { emptyText = "なし", cfg = CONFIG } = {}) {
  const list = sortedPitches(p);
  if (!list.length) return emptyText;
  const kinds = cfg.league.pitches.kinds;
  return list.map((x) => {
    const short = kinds[x.name]?.short || String(x.name || "").slice(0, 2);
    const lv = Math.floor((Number(x.lv) || 0) + 1e-9);
    return `${short}${lv}`;
  }).join("・");
}

/** 左投げかどうか */
export function isLeftHand(hand) {
  const h = String(hand || "");
  return h.startsWith("左") || h === "L"; // 主人公は「左投左打」など、架空・実在の選手は throws の "L"
}

/** 球種の曲がる向き（投手から見た方向。左投げは左右反転） */
export function pitchDirection(name, hand, cfg = CONFIG) {
  const raw = cfg.league.pitches.kinds[name]?.dir || "D";
  const key = isLeftHand(hand) ? (DIR_FLIP[raw] || raw) : raw;
  const meta = DIR_META[key] || DIR_META.D;
  return { key, ...meta };
}

function parseHex(hex) {
  if (typeof hex !== "string") return null;
  const raw = hex.trim().replace(/^#/, "");
  if (raw.length === 3) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (raw.length === 6) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

/** 2つの HEX カラーを t (0..1) で混ぜる */
export function mixHex(hexA, hexB, t) {
  const a = parseHex(hexA) || [255, 255, 255];
  const b = parseHex(hexB) || [46, 125, 79];
  const k = clamp(t, 0, 1);
  const toHex = (n) => Math.round(n).toString(16).padStart(2, "0");
  return `#${toHex(a[0] + (b[0] - a[0]) * k)}${toHex(a[1] + (b[1] - a[1]) * k)}${toHex(a[2] + (b[2] - a[2]) * k)}`;
}

function teamColorOf(teamId, cfg = CONFIG) {
  const t = Number.isInteger(teamId) ? cfg.teams?.[teamId] : null;
  return t?.color || "#2e7d4f";
}

/** 次のレベルまでの途中の丸：点線のふち＋途中の分だけ下から塗る（ふつうの丸と見分けやすく） */
function partialDot(cx, cy, r, color, frac, clipId) {
  const f = clamp(frac, 0, 1);
  const top = cy + r - 2 * r * f;
  return `<clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`
    + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff"/>`
    + `<rect x="${(cx - r).toFixed(1)}" y="${top.toFixed(1)}" width="${(2 * r).toFixed(1)}" height="${(cy + r - top).toFixed(1)}" fill="${color}" clip-path="url(#${clipId})"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${OUTLINE}" stroke-width="1.1" stroke-dasharray="2 1.6"/>`;
}

function dotColor(stepIndex, teamColor) {
  return mixHex("#ffffff", teamColor, 0.32 + (clamp(stepIndex, 0, 6) / 6) * 0.68);
}

/**
 * 変化球チャートの配置を計算する（テスト可能な純粋関数）
 * viewBox 340x220 基準
 */
export function layoutPitchChart(p, cfg = CONFIG) {
  const width = 340;
  const height = 220;
  const center = { x: 170, y: 92, r: 15 };
  const teamColor = teamColorOf(p?.teamId, cfg);
  const kmhText = formatVelocity(p?.ab?.velocity ?? 50, { cfg });
  const rawPitches = Array.isArray(p?.pitches) ? p.pitches.filter((x) => x && x.name) : [];

  // 向きごとにグループ化し、同じ向きが複数あるときは法線方向へずらす
  const groups = new Map();
  for (const x of rawPitches) {
    const dir = pitchDirection(x.name, p?.hand || p?.throws, cfg);
    if (!groups.has(dir.key)) groups.set(dir.key, { dir, items: [] });
    groups.get(dir.key).items.push(x);
  }

  const startDist = 24;
  const step = 11; // 2026-12-05 Claude：375px で小さく見えたので大きく
  const dotR = 4.5;
  const tipOffset = 7;
  const tracks = [];

  for (const { dir, items } of groups.values()) {
    const m = items.length;
    const gap = m === 2 ? 18 : 14;
    // 法線ベクトル（進行方向から右90度）
    const nx = -dir.dy;
    const ny = dir.dx;

    items.forEach((item, idx) => {
      const offset = (idx - (m - 1) / 2) * gap;
      const ox = center.x + nx * offset;
      const oy = center.y + ny * offset;
      const clampedLv = clamp(Number(item.lv) || 0, 0, 7);
      const full = Math.floor(clampedLv + 1e-9);
      const frac = clampedLv - full;

      const dots = [];
      for (let i = 0; i < full; i++) {
        const dist = startDist + i * step;
        dots.push({
          cx: ox + dir.dx * dist,
          cy: oy + dir.dy * dist,
          r: dotR,
          dist,
          stepIndex: i,
          partial: false,
          opacity: 1,
          color: dotColor(i, teamColor),
        });
      }
      if (frac >= 0.05 && full < 7) {
        const dist = startDist + full * step;
        dots.push({
          cx: ox + dir.dx * dist,
          cy: oy + dir.dy * dist,
          r: dotR,
          dist,
          stepIndex: full,
          partial: true,
          frac,
          opacity: clamp(0.28 + 0.48 * frac, 0.25, 0.78),
          color: dotColor(full, teamColor),
        });
      }

      const lastDist = dots.length ? dots[dots.length - 1].dist : startDist;
      const tipDist = lastDist + tipOffset;
      const tip = {
        x: ox + dir.dx * tipDist,
        y: oy + dir.dy * tipDist,
      };
      const lineStartDist = startDist - 4;
      const lineEndDist = Math.max(lineStartDist, tipDist - 2);

      let labelAnchor = "middle";
      let lx = tip.x;
      let ly = tip.y + 14;
      if (dir.key === "R" || dir.key === "UR" || dir.key === "DR") {
        labelAnchor = "start";
        lx = tip.x + 6;
        ly = dir.key === "UR" ? tip.y + 2 : dir.key === "DR" ? tip.y + 6 : tip.y + 4;
      } else if (dir.key === "L" || dir.key === "UL" || dir.key === "DL") {
        labelAnchor = "end";
        lx = tip.x - 6;
        ly = dir.key === "UL" ? tip.y + 2 : dir.key === "DL" ? tip.y + 6 : tip.y + 4;
      } else if (dir.key === "D") {
        if (m === 2) {
          // 2本並んだときは左右外側に逃がして文字の重なりを防ぐ
          const isLeft = ox < center.x;
          labelAnchor = isLeft ? "end" : "start";
          lx = isLeft ? tip.x - 5 : tip.x + 5;
          ly = tip.y + 13;
        } else if (m >= 3) {
          labelAnchor = "middle";
          lx = tip.x;
          ly = tip.y + 13 + (idx % 2) * 12;
        }
      }

      tracks.push({
        name: item.name,
        lv: clampedLv,
        displayLv: full,
        dirKey: dir.key,
        arrow: dir.arrow,
        angle: dir.angle,
        dx: dir.dx,
        dy: dir.dy,
        origin: { x: ox, y: oy },
        lineStart: { x: ox + dir.dx * lineStartDist, y: oy + dir.dy * lineStartDist },
        lineEnd: { x: ox + dir.dx * lineEndDist, y: oy + dir.dy * lineEndDist },
        tip,
        dots,
        label: {
          text: `${item.name} ${full}`,
          x: lx,
          y: ly,
          anchor: labelAnchor,
        },
      });
    });
  }

  return {
    width,
    height,
    center,
    teamColor,
    fastball: { label: "ストレート", kmhText, x: center.x, y: 20 },
    tracks,
  };
}

/** 投手の変化球チャート SVG 文字列を生成（DOM なしで動く） */
export function renderPitchChartSvg(p, opts = {}) {
  const cfg = opts.cfg || CONFIG;
  const L = layoutPitchChart(p, cfg);
  const id = ++pitchSvgUid;
  const ballGradId = `pc-${id}-ball`;
  const fastBgId = `pc-${id}-fast`;

  const trackSvg = L.tracks.map((tr, ti) => {
    const dotsSvg = tr.dots.map((d, di) => (d.partial
      ? partialDot(Number(d.cx.toFixed(1)), Number(d.cy.toFixed(1)), d.r, d.color, d.frac ?? 0.5, `pc-${id}-t${ti}-p${di}`)
      : `<circle cx="${d.cx.toFixed(1)}" cy="${d.cy.toFixed(1)}" r="${d.r}" fill="${d.color}" stroke="${OUTLINE}" stroke-width="1.2"/>`)).join("");

    return `<g data-pitch="${esc(tr.name)}" data-dir="${tr.dirKey}">
      <line x1="${tr.lineStart.x.toFixed(1)}" y1="${tr.lineStart.y.toFixed(1)}" x2="${tr.lineEnd.x.toFixed(1)}" y2="${tr.lineEnd.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
      ${dotsSvg}
      <path d="M-3,-3.5 L2.2,0 L-3,3.5" transform="translate(${tr.tip.x.toFixed(1)},${tr.tip.y.toFixed(1)}) rotate(${tr.angle})" fill="none" stroke="${OUTLINE}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="${tr.label.x.toFixed(1)}" y="${tr.label.y.toFixed(1)}" text-anchor="${tr.label.anchor}" font-size="10.5" font-weight="800" fill="${OUTLINE}">${esc(tr.label.text)}</text>
    </g>`;
  }).join("");

  const emptyNote = L.tracks.length === 0
    ? `<text x="${L.center.x}" y="${L.center.y + 42}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#64748b">変化球なし</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" role="img" aria-label="球速と変化球のチャート">
  <defs>
    <radialGradient id="${ballGradId}" cx="35%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="72%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </radialGradient>
    <linearGradient id="${fastBgId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#eef2f7"/>
    </linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="${L.width - 1}" height="${L.height - 1}" rx="10" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <g>
    <line x1="${L.center.x}" y1="33" x2="${L.center.x}" y2="${L.center.y - L.center.r - 3}" stroke="#cbd5e1" stroke-width="1.6" stroke-dasharray="2.5 2.5"/>
    <rect x="96" y="7" width="148" height="25" rx="12.5" fill="url(#${fastBgId})" stroke="${OUTLINE}" stroke-width="1.4"/>
    <text x="${L.center.x}" y="23.5" text-anchor="middle" font-size="11.5" font-weight="800" fill="${OUTLINE}">${esc(L.fastball.label)}　${esc(L.fastball.kmhText)}</text>
  </g>
  ${trackSvg}
  ${emptyNote}
  <g>
    <circle cx="${L.center.x}" cy="${L.center.y}" r="${L.center.r}" fill="url(#${ballGradId})" stroke="${OUTLINE}" stroke-width="1.7"/>
    <path d="M${L.center.x - 8},${L.center.y - 11} Q${L.center.x - 2},${L.center.y} ${L.center.x - 8},${L.center.y + 11}" fill="none" stroke="#dc2626" stroke-width="1.35" stroke-linecap="round"/>
    <path d="M${L.center.x + 8},${L.center.y - 11} Q${L.center.x + 2},${L.center.y} ${L.center.x + 8},${L.center.y + 11}" fill="none" stroke="#dc2626" stroke-width="1.35" stroke-linecap="round"/>
  </g>
</svg>`;
}

/** 週のまとめ用：変化球 1 本のメーター SVG 文字列を生成（DOM なしで動く） */
export function renderPitchMeterSvg(pitch, opts = {}) {
  const cfg = opts.cfg || CONFIG;
  const id = ++pitchSvgUid;
  const bgId = `pm-${id}-bg`;
  const teamColor = teamColorOf(opts.teamId, cfg);
  const name = pitch?.name || "";
  const dir = pitchDirection(name, opts.hand, cfg);
  const clampedLv = clamp(Number(pitch?.lv) || 0, 0, 7);
  const full = Math.floor(clampedLv + 1e-9);
  const frac = clampedLv - full;

  const dots = [];
  for (let i = 0; i < 7; i++) {
    const cx = 44 + i * 24;
    const cy = 17;
    const r = 7;
    if (i < full) {
      dots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${dotColor(i, teamColor)}" stroke="${OUTLINE}" stroke-width="1.3"/>`);
    } else if (i === full && frac >= 0.05) {
      dots.push(partialDot(cx, cy, r, dotColor(i, teamColor), frac, `pm-${id}-p${i}`));
    } else {
      dots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.2"/>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 34" role="img" aria-label="${esc(name || "変化球")} メーター">
  <defs>
    <linearGradient id="${bgId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#f8fafc"/>
    </linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="239" height="33" rx="8" fill="url(#${bgId})" stroke="#e2e8f0" stroke-width="1"/>
  <rect x="6" y="5" width="24" height="24" rx="6" fill="#ffffff" stroke="${OUTLINE}" stroke-width="1.3"/>
  <text x="18" y="21.5" text-anchor="middle" font-size="13" font-weight="800" fill="${OUTLINE}">${dir.arrow}</text>
  <line x1="44" y1="17" x2="188" y2="17" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
  ${dots.join("")}
  <text x="232" y="21.5" text-anchor="end" font-size="12" font-weight="800" fill="${OUTLINE}">${full}/7</text>
</svg>`;
}

/** DOM 要素：変化球チャート */
export function pitchChart(p, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "pitch-chart-wrap";
  wrap.innerHTML = renderPitchChartSvg(p, opts);
  return wrap;
}

/** DOM 要素：単一球種メーター */
export function pitchMeter(pitch, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "pitch-meter-wrap";
  wrap.innerHTML = renderPitchMeterSvg(pitch, opts);
  return wrap;
}
