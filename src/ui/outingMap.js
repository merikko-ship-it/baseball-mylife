// 仮の箱庭マップSVG。あとでユーザーの SVG ツールで本物の地図（src/ui/svg/mapSvg.js）ができたら差し替える

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shortSpotLabel(name) {
  const s = String(name || "");
  return s.length > 7 ? s.slice(0, 6) + "…" : s;
}

/**
 * 仮の箱庭マップSVGを生成する（renderTownMapSvg）
 * @param {object} opts { pref, season, spots, townLv, selectedSpotId, markers }
 */
export function renderTownMapSvg({
  pref,
  season = "spring",
  spots = [],
  townLv = 1,
  selectedSpotId = "",
  markers = {},
} = {}) {
  const theme = esc(pref?.theme || "#3b82f6");
  const prefName = esc(pref?.name || "街");

  const pinsHtml = (spots || []).map((spot) => {
    const unlocked = (spot.lv || 1) <= townLv;
    const isSel = spot.id === selectedSpotId;
    const marker = unlocked ? markers?.[spot.id] : null;
    const x = Number(spot.x) || 180;
    const y = Number(spot.y) || 170;
    const initial = unlocked ? esc(String(spot.name || "・").slice(0, 1)) : "？";
    const label = unlocked ? esc(shortSpotLabel(spot.name)) : `Lv.${spot.lv || 1}`;
    const fill = unlocked ? "#ffffff" : "#e2e8f0";
    const stroke = isSel ? "#2563eb" : unlocked ? theme : "#94a3b8";
    const strokeW = isSel ? 3.5 : 2;
    const textCol = unlocked ? "#0f172a" : "#64748b";

    const selRing = isSel
      ? `<circle cx="0" cy="0" r="21" fill="none" stroke="#93c5fd" stroke-width="3" />`
      : "";
    const badgeHtml = marker
      ? `<g transform="translate(13,-13)">
           <circle cx="0" cy="0" r="9" fill="#ec4899" stroke="#ffffff" stroke-width="1.5" />
           <text x="0" y="3.5" text-anchor="middle" font-size="9" font-weight="700" fill="#ffffff">${esc(marker.badge || "！")}</text>
         </g>`
      : "";

    return `
      <g class="town-map-pin${unlocked ? "" : " is-locked"}${isSel ? " is-selected" : ""}" data-map-spot="${esc(spot.id)}" transform="translate(${x},${y})" style="cursor:pointer">
        ${selRing}
        <circle cx="0" cy="0" r="16" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />
        <text x="0" y="5" text-anchor="middle" font-size="13" font-weight="700" fill="${textCol}">${initial}</text>
        <rect x="-42" y="19" width="84" height="15" rx="7" fill="rgba(255,255,255,0.88)" />
        <text x="0" y="30" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textCol}">${label}</text>
        ${badgeHtml}
      </g>
    `;
  }).join("");

  return `
    <svg class="town-map-svg" viewBox="0 0 375 340" width="375" height="340" role="img" aria-label="${prefName}マップ（${esc(season)}）">
      <rect x="6" y="6" width="363" height="328" rx="18" fill="${theme}" fill-opacity="0.14" stroke="${theme}" stroke-opacity="0.45" stroke-width="2" />
      <rect x="16" y="14" width="76" height="24" rx="10" fill="#ffffff" fill-opacity="0.88" stroke="${theme}" stroke-opacity="0.4" stroke-width="1" />
      <text x="54" y="30" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${prefName}</text>
      ${pinsHtml}
    </svg>
  `.trim();
}
