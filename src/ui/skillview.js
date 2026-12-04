// 特殊能力の見せ方（チップと一覧）
import { h } from "./dom.js";
import { CONFIG } from "../core/config.js";
import { skillList, skillDef } from "../core/league/skills.js";

/** 1つの特殊能力のチップ。段階型は「勝負どころ B」 */
export function skillChip(s) {
  const cls = s.kind === "super" ? "sk super" : s.kind === "plus" ? "sk plus" : s.kind === "minus" ? "sk minus" : `sk grade g-${s.label}`;
  return h("span", { class: cls }, s.label ? `${s.name} ${s.label}` : s.name);
}

/** ホーム用：1行に収まるだけ並べ、残りは「ほか○」 */
export function skillRow(p, max = 3) {
  const list = skillList(p);
  if (!list.length) return h("div", { class: "sk-row muted small" }, "特殊能力：なし（練習の金・虹できっかけがたまる）");
  const shown = list.slice(0, max);
  return h("div", { class: "sk-row" }, shown.map(skillChip), list.length > max ? h("span", { class: "muted small" }, `ほか${list.length - max}`) : null);
}

/** 成績の画面用：全部の一覧と説明、たまっているきっかけ */
export function skillTable(p) {
  const list = skillList(p);
  const cues = Object.entries((p.life && p.life.cues) || {}).filter(([id, v]) => v > 0 && skillDef(id));
  return [
    list.length
      ? h("ul", { class: "reasons sk-list" }, list.map((s) => h("li", {}, skillChip(s), h("span", { class: "muted small", style: "text-align:right" }, s.desc))))
      : h("p", { class: "muted small" }, "まだ持っていない。練習のスロットで金・虹が出ると、きっかけがたまって覚えられる。"),
    cues.length
      ? h("p", { class: "small", style: "margin:6px 0 0" }, "きっかけ：", cues.map(([id, v]) => `${skillDef(id).name} ${v}/${CONFIG.skills.cue.threshold}`).join("・"))
      : null,
  ];
}
