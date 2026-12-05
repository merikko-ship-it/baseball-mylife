// 出会いイベントの人物一覧（T-039）：2人目以降はここに足す
import { OLD_MASTER_ENCOUNTER } from "./oldMaster.js";

export const ENCOUNTERS = [
  OLD_MASTER_ENCOUNTER,
];

/** id から出会いイベントの定義を引く */
export function getEncounterDef(id, defs = ENCOUNTERS) {
  return (defs || ENCOUNTERS).find((d) => d.id === id) || null;
}
