// 画面づくりの小さな道具
import { isConfirmButtonClass, playSfx, getSfxPlayCount } from "./sfx.js";

/**
 * 要素を作る。h("div", { class: "card", onclick }, "文字", 子要素...)
 * props の class / style（文字列）/ on〜（イベント）/ data-〜 / それ以外はプロパティとして入れる
 */
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "style") e.setAttribute("style", v);
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k.startsWith("data-") || k.startsWith("aria-") || k === "role" || k === "for") e.setAttribute(k, v);
    else e[k] = v;
  }
  append(e, children);
  return e;
}

function append(e, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(e, c);
    else e.append(c instanceof Node ? c : String(c));
  }
}

/** 要素の中身を入れ替える（null・undefined・false は無視する。replaceChildren は "null" と表示してしまうため） */
export function setChildren(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

/** ボタン（決定ボタンは押したときに pop 音を鳴らす。他の効果音が鳴った場合は重ねない） */
export function button(label, onclick, cls = "btn", extra = {}) {
  const { sfx, ...rest } = extra || {};
  const shouldPop = sfx !== undefined ? !!sfx : isConfirmButtonClass(cls);
  const onClick = (e) => {
    const before = getSfxPlayCount();
    const res = onclick ? onclick(e) : undefined;
    if (shouldPop && getSfxPlayCount() === before) playSfx("pop");
    return res;
  };
  return h("button", { class: cls, type: "button", ...rest, onclick: onClick }, label);
}

/** カード（見出しつき） */
export function card(title, ...children) {
  return h("section", { class: "card" }, title ? h("h2", {}, title) : null, ...children);
}

/** 0〜100 の横棒 */
export function meter(label, value, max = 100, opts = {}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return h("div", { class: "meter" + (opts.cls ? " " + opts.cls : "") },
    h("div", { class: "meter-head" }, h("span", {}, label), h("span", { class: "meter-value" }, opts.text ?? Math.round(value))),
    h("div", { class: "meter-track", role: "progressbar", "aria-valuenow": Math.round(value), "aria-valuemin": 0, "aria-valuemax": max },
      h("div", { class: "meter-fill", style: `width:${pct}%` })));
}

/** 小さい横棒（3つ横に並べる用）：見出し・数字・棒 */
export function miniMeter(label, value, max = 100, cls = "") {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return h("div", { class: "mini" + (cls ? " " + cls : "") },
    h("div", { class: "mini-label" }, label),
    h("div", { class: "mini-value" }, Math.round(value)),
    h("div", { class: "meter-track" }, h("div", { class: "meter-fill", style: `width:${pct}%` })));
}

/** 確認の小窓。返り値は Promise<boolean> */
export function confirmDialog(message, okLabel = "はい", cancelLabel = "やめる") {
  return new Promise((resolve) => {
    const close = (v) => { overlay.remove(); resolve(v); };
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        h("p", {}, message),
        h("div", { class: "dialog-buttons" },
          button(cancelLabel, () => close(false), "btn secondary"),
          button(okLabel, () => close(true)))));
    document.body.append(overlay);
  });
}

/** お知らせの小窓（OK だけ） */
export function alertDialog(message) {
  return new Promise((resolve) => {
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" }, h("p", {}, message), button("OK", () => { overlay.remove(); resolve(); })));
    document.body.append(overlay);
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let activeSheetClose = null;

function hasContent(x) {
  if (x === null || x === undefined || x === false) return false;
  if (Array.isArray(x)) return x.some(hasContent);
  return true;
}

/** 開いているボトムシートを静かに閉じる（画面遷移時などの後始末用） */
export function dismissBottomSheet() {
  if (typeof activeSheetClose === "function") {
    const fn = activeSheetClose;
    activeSheetClose = null;
    fn({ silent: true });
  }
}

/** 下から出るボトムシート。{ el, panel, close } を返す */
export function bottomSheet({ title, body, actions, onClose, noAnim = false, ariaLabel } = {}) {
  dismissBottomSheet();

  let closed = false;
  const close = ({ silent = false } = {}) => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    document.documentElement.classList.remove("sheet-open");
    document.body.classList.remove("sheet-open");
    overlay.remove();
    if (activeSheetClose === close) activeSheetClose = null;
    if (!silent && typeof onClose === "function") onClose();
  };

  const onKey = (e) => {
    if (e.key !== "Escape") return;
    if (document.querySelector(".overlay")) return; // 上に確認ダイアログが開いているときは閉じない
    e.preventDefault();
    close();
  };

  const panel = h("div", { class: "sheet-panel" },
    h("div", { class: "sheet-handle", "aria-hidden": "true" }, h("span", {})),
    hasContent(title) ? h("div", { class: "sheet-head" }, title) : null,
    hasContent(body) ? h("div", { class: "sheet-body" }, body) : null,
    hasContent(actions) ? h("div", { class: "sheet-actions" }, actions) : null);

  const overlay = h("div", {
    class: "sheet-overlay" + (noAnim ? " no-anim" : ""),
    role: "dialog",
    "aria-modal": "true",
    "aria-label": ariaLabel,
    onclick: (e) => {
      if (e.target === overlay) close();
    },
  }, panel);

  activeSheetClose = close;
  document.documentElement.classList.add("sheet-open");
  document.body.classList.add("sheet-open");
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);

  return { el: overlay, panel, close };
}
