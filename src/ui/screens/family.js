// 交際・結婚・家族の小窓（第2弾 L3）：出会い・プロポーズ・結婚式。計算は core/hero/family.js
import { h, button, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { acceptMeet, declineMeet, canPropose, propose, proposeChance, holdWedding, kindDef, traitDef, partnerOf, isMarried, stageName } from "../../core/hero/family.js";
import { money } from "../format.js";

const V = () => CONFIG.life.love;

/** 小窓を出す。options: [{ label, sub, disabled, onPick }] から1つ選んで「決める」 */
function pickDialog(text, options, okLabel, onOk, cancelLabel = "あとで", onCancel = null) {
  if (document.querySelector(".overlay")) return;
  let picked = null;
  const go = button(okLabel, async () => { overlay.remove(); await onOk(picked); }, "btn", { disabled: options.length > 0 });
  const list = h("div", { class: "camp-list" });
  for (const o of options) {
    const b = h("button", { class: "camp-opt", type: "button", disabled: !!o.disabled, "aria-pressed": "false", onclick: () => {
      picked = o.value;
      for (const y of list.children) y.setAttribute("aria-pressed", String(y === b));
      go.disabled = false;
    } }, h("span", { class: "camp-head" }, h("b", {}, o.label), h("span", { class: "small" }, o.right || "")), o.sub ? h("span", { class: "muted small" }, o.sub) : null);
    list.append(b);
  }
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      h("p", {}, text),
      options.length ? list : null,
      h("div", { class: "dialog-buttons", style: "margin-top:12px" },
        button(cancelLabel, async () => { overlay.remove(); if (onCancel) await onCancel(); }, "btn secondary"),
        go)));
  document.body.append(overlay);
}

const finish = async (app, msg) => { await app.save(); if (msg) await alertDialog(msg); app.refresh(); };

/** 出会い：会ってみるか */
export function meetDialog(app) {
  const p = heroOf(app.S.G), m = p.life.meetOffer;
  if (!m) return;
  pickDialog(`💐 ${kindDef(m.kind).name}の${m.name}さん。\n${traitDef(m.trait).name}らしい。\nまた会ってみる？`, [], "会ってみる",
    () => finish(app, acceptMeet(p)), "やめておく", () => { declineMeet(p); return finish(app, null); });
}

/** プロポーズ：指輪を選ぶ */
export function proposeDialog(app) {
  const G = app.S.G, p = heroOf(G), x = partnerOf(p);
  if (!canPropose(p)) return;
  const opts = V().rings.map((r) => ({
    value: r.id, label: r.name, right: money(r.price), disabled: p.life.money < r.price,
    sub: p.life.money < r.price ? "お金が足りない" : `うまくいく見込み ${Math.round(proposeChance(p, r.id) * 100)}%`,
  }));
  pickDialog(`💍 ${x.name}さんにプロポーズする？\n指輪を選ぶ（指輪のお金は、うまくいかなくても戻らない）`, opts, "伝える", async (id) => {
    const r = propose(p, id, G.rng);
    await finish(app, r.text);
    if (r.ok) weddingDialog(app);
  });
}

/** 結婚式：式の大きさを選ぶ */
export function weddingDialog(app) {
  const G = app.S.G, p = heroOf(G), x = partnerOf(p);
  if (!x || x.stage !== "engaged") return;
  const opts = V().weddings.map((w) => ({
    value: w.id, label: w.name, right: money(w.price), disabled: p.life.money < w.price,
    sub: p.life.money < w.price ? "お金が足りない" : `ファン +${w.fans.toLocaleString("ja-JP")}人`,
  }));
  pickDialog(`💒 ${x.name}さんとの結婚式。どんな式にする？\n結婚すると、家族の生活費（月${CONFIG.life.family.livingPerMonth}万円〜）がかかる。休養がよく効き、やる気が下がりにくくなる`, opts, "この式にする",
    (id) => finish(app, holdWedding(G, id)));
}

/** ホームの「やること」に出すボタン */
export function familyTodo(app, p, short) {
  const out = [];
  const x = partnerOf(p);
  if (p.life.meetOffer) out.push(button(short ? "💐 出会い" : "💐 出会いがあった", () => meetDialog(app), "btn small"));
  if (x && x.stage === "engaged") out.push(button(short ? "💒 結婚式" : "💒 結婚式を決める", () => weddingDialog(app), "btn small"));
  else if (canPropose(p)) out.push(button(short ? "💍 プロポーズ" : "💍 プロポーズする", () => proposeDialog(app), "btn small"));
  return out;
}

/** お金と暮らしの画面の「家族」の欄の中身 */
export function familyLines(p) {
  const life = p.life, x = partnerOf(p);
  const lines = [];
  if (isMarried(p)) {
    lines.push(`妻：${life.spouse.name}（${life.spouse.year}年目に結婚）`);
    const kids = life.children || [];
    lines.push(kids.length ? `子ども：${kids.map((k) => `${k.name}（${k.year}年目生まれ）`).join("・")}` : "子ども：まだいない");
  } else if (x) {
    lines.push(`${stageName(x)}：${x.name}さん（${traitDef(x.trait).name}）`);
    lines.push(x.stage === "engaged" ? "婚約中。結婚式を決めよう" : `親密度 ${Math.round(x.affinity)}/100${x.stage === "dating" ? `・付き合って${x.weeks || 0}週` : ""}`);
  } else lines.push("今はひとり。出会いは年に1〜2回ほど");
  return lines;
}
