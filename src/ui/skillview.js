// 特殊能力・作戦の傾向の見せ方（チップと一覧）
import { h, button } from "./dom.js";
import { CONFIG } from "../core/config.js";
import { skillList, skillDef, tendencyList } from "../core/league/skills.js";

/** 1つの特殊能力のチップ。段階型は「勝負どころ B」 */
export function skillChip(s) {
  const cls = s.kind === "super" ? "sk super" : s.kind === "plus" ? "sk plus" : s.kind === "minus" ? "sk minus" : `sk grade g-${s.label}`;
  return h("span", { class: cls }, s.label ? `${s.name} ${s.label}` : s.name);
}

/** 1つの作戦の傾向チップ */
export function tendencyChip(t) {
  return h("span", { class: "sk tendency" }, t.name);
}

/** ホーム用：1行に収まるだけ並べ、残りは「ほか○」 */
export function skillRow(p, max = 3) {
  const list = skillList(p);
  if (!list.length) return h("div", { class: "sk-row muted small" }, "特殊能力：なし（練習のひらめきや仲間からの伝授で覚える）");
  const shown = list.slice(0, max);
  return h("div", { class: "sk-row" }, shown.map(skillChip), list.length > max ? h("span", { class: "muted small" }, `ほか${list.length - max}`) : null);
}

/** ホーム用（作戦の傾向）：1つ以上選んでいるときだけ別行で出す */
export function tendencyRow(p, max = 3) {
  const list = tendencyList(p);
  if (!list.length) return null;
  const shown = list.slice(0, max);
  return h("div", { class: "sk-row td-row" },
    h("span", { class: "muted small" }, "傾向"),
    shown.map(tendencyChip),
    list.length > max ? h("span", { class: "muted small" }, `ほか${list.length - max}`) : null);
}

/** 成績の画面用：全部の一覧と説明、たまっているきっかけ */
export function skillTable(p) {
  const list = skillList(p);
  const cues = Object.entries((p.life && p.life.cues) || {}).filter(([id, v]) => v > 0 && skillDef(id));
  return [
    list.length
      ? h("ul", { class: "reasons sk-list" }, list.map((s) => h("li", {}, skillChip(s), h("span", { class: "muted small", style: "text-align:right" }, s.desc))))
      : h("p", { class: "muted small" }, "まだ持っていない。練習でひらめくと、きっかけがたまって覚えられる。仲間との練習で伝授されることもある。"),
    cues.length
      ? h("p", { class: "small", style: "margin:6px 0 0" }, "きっかけ：", cues.map(([id, v]) => `${skillDef(id).name} ${v}/${CONFIG.skills.cue.threshold}`).join("・"))
      : null,
  ];
}

/** 成績の画面用（作戦の傾向）：特殊能力とは別枠。説明付き一覧＋面談への導線 */
export function tendencyTable(p, opts = {}) {
  const list = tendencyList(p);
  return [
    list.length
      ? h("ul", { class: "reasons sk-list" }, list.map((t) => h("li", {}, tendencyChip(t), h("span", { class: "muted small", style: "text-align:right" }, t.desc))))
      : h("p", { class: "muted small" }, `まだ決めていない。監督との面談で選べる（最大${CONFIG.tendencies.hero.max}つ）。`),
    opts.canChange && opts.onMeet
      ? h("div", { style: "margin-top:10px" },
        button(list.length ? "🗣️ 監督と面談して変える" : "🗣️ 監督と面談して選ぶ", opts.onMeet, "btn small secondary"))
      : opts.periodText
        ? h("p", { class: "muted small", style: "margin:8px 0 0" }, `${opts.periodText}の監督との面談で変更できます`)
        : null,
  ];
}
