// src/core/hero/outing.js
// フェーズ2未実装部の最小互換（街の定義・なじみ度状態・球団本拠地ID解決）

import { CONFIG } from "../config.js";

const PREFS = [
  { id: "hokkaido", name: "札幌", labSkills: ["ironSoul", "iceHeart"] },
  { id: "miyagi", name: "仙台", labSkills: ["hawkEye", "pinpointMachine"] },
  { id: "niigata", name: "新潟", labSkills: ["unyieldingBat", "ironBody"] },
  { id: "tokyo", name: "東京", labSkills: ["grandStar", "legendWalkoff"] },
  { id: "kanagawa", name: "横浜", labSkills: ["bulletLiner", "doublePlayTrap"] },
  { id: "shizuoka", name: "静岡", labSkills: ["sonicLegs", "razorBreak"] },
  { id: "aichi", name: "名古屋", labSkills: ["gapSlicer", "noHomerWall"] },
  { id: "osaka", name: "大阪", labSkills: ["pulledThunder", "monsterHeavy"] },
  { id: "hyogo", name: "神戸", labSkills: ["fastballCrusher", "laserCanon"] },
  { id: "ehime", name: "松山", labSkills: ["curveMaster", "leftySeal"] },
  { id: "fukuoka", name: "福岡", labSkills: ["hitArtist", "leftyHunter"] },
  { id: "okinawa", name: "沖縄", labSkills: ["fieldWizard", "ironSoul"] },
];

const PREF_MAP = Object.fromEntries(PREFS.map((p) => [p.id, p]));
const CITY_TO_PREF = Object.fromEntries(PREFS.map((p) => [p.name, p.id]));

/** 街のなじみ度状態を取得（未訪問は Lv.0） */
export function getTownState(hero, prefId) {
  return hero?.life?.towns?.[prefId] || { lv: 0 };
}

/** 街IDから街設定 { id, name, labSkills } を返す */
export function getPrefConfig(prefId, cfg = CONFIG) {
  const fromCfg = cfg?.outing?.prefectures?.find((p) => p.id === prefId);
  if (fromCfg) return fromCfg;
  return PREF_MAP[prefId] || { id: prefId, name: prefId || "不明", labSkills: [] };
}

/** 球団IDから本拠地の街ID（prefId）を返す */
export function cityPrefId(teamId, cfg = CONFIG) {
  const teams = cfg?.teams || CONFIG.teams;
  const team = teams[teamId] || teams.find((t) => t.id === teamId);
  return (team && CITY_TO_PREF[team.city]) || "tokyo";
}
