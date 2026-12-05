import { readFileSync } from "node:fs";
import { bottomSheet, dismissBottomSheet, h } from "../src/ui/dom.js";
import { ok, equal } from "./assert.js";

function createMockDom() {
  class MockNode {
    constructor() {
      this.parentNode = null;
      this.childNodes = [];
    }
    append(...items) {
      for (const item of items) {
        const node = item instanceof MockNode ? item : new MockText(String(item));
        node.parentNode = this;
        this.childNodes.push(node);
      }
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
  }

  class MockText extends MockNode {
    constructor(text) {
      super();
      this.textContent = text;
    }
  }

  class MockClassList {
    constructor(el) {
      this.el = el;
      this.set = new Set();
    }
    _syncFrom(str) {
      this.set = new Set(String(str || "").split(/\s+/).filter(Boolean));
    }
    add(...names) {
      for (const n of names) if (n) this.set.add(n);
      if (this.el) this.el._className = [...this.set].join(" ");
    }
    remove(...names) {
      for (const n of names) this.set.delete(n);
      if (this.el) this.el._className = [...this.set].join(" ");
    }
    contains(name) {
      return this.set.has(name);
    }
  }

  class MockElement extends MockNode {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase();
      this.attrs = {};
      this.listeners = new Map();
      this._className = "";
      this.classList = new MockClassList(this);
    }
    get className() {
      return this._className;
    }
    set className(v) {
      this._className = String(v || "");
      this.classList._syncFrom(this._className);
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = v;
    }
    getAttribute(k) {
      return this.attrs[k] ?? null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      const set = this.listeners.get(type);
      if (set) set.delete(fn);
    }
    dispatchEvent(ev) {
      ev.target = ev.target ?? this;
      const set = this.listeners.get(ev.type);
      if (!set) return;
      for (const fn of [...set]) fn(ev);
    }
  }

  const docListeners = new Map();
  const documentElement = new MockElement("html");
  const body = new MockElement("body");

  const hasClass = (node, cls) => node instanceof MockElement && node.classList.contains(cls);
  const findFirst = (root, pred) => {
    for (const c of root.childNodes) {
      if (pred(c)) return c;
      const found = findFirst(c, pred);
      if (found) return found;
    }
    return null;
  };

  const doc = {
    documentElement,
    body,
    createElement(tag) {
      return new MockElement(tag);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = docListeners.get(type);
      if (set) set.delete(fn);
    },
    dispatchEvent(ev) {
      const set = docListeners.get(ev.type);
      if (!set) return;
      for (const fn of [...set]) fn(ev);
    },
    querySelector(sel) {
      if (!sel.startsWith(".")) return null;
      const cls = sel.slice(1);
      return findFirst(body, (n) => hasClass(n, cls));
    },
  };

  return { MockNode, doc };
}

function withMockDom(fn) {
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const { MockNode, doc } = createMockDom();
  globalThis.document = doc;
  globalThis.Node = MockNode;
  try {
    return fn(doc);
  } finally {
    dismissBottomSheet();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevNode === undefined) delete globalThis.Node;
    else globalThis.Node = prevNode;
  }
}

export const tests = {
  "style.cssにボトムシートのスタイルとz-index階層が定義されている": () => {
    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    const tokens = [
      ".sheet-overlay",
      ".sheet-panel",
      "85dvh",
      ".sheet-handle",
      ".sheet-head",
      ".sheet-body",
      ".sheet-actions",
      "var(--safe-b)",
      "sheet-open",
      ".no-anim",
      "@keyframes sheetSlideUp",
      "prefers-reduced-motion",
    ];
    for (const token of tokens) {
      ok(css.includes(token), `css/style.css に ${token} がない`);
    }

    const overlayMatch = /\.overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
    const sheetMatch = /\.sheet-overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
    ok(overlayMatch && sheetMatch, "z-index 定義が見つからない");
    ok(Number(sheetMatch[1]) < Number(overlayMatch[1]), "sheet-overlay の z-index が .overlay より小さい必要がある");
  },

  "bottomSheetの開閉・背景タップ・Escape・確認ダイアログ優先が正しく動く": () => {
    withMockDom((doc) => {
      let closedCount = 0;
      const s1 = bottomSheet({
        title: "見出し",
        body: h("p", {}, "本文"),
        actions: h("button", { type: "button" }, "実行"),
        noAnim: true,
        onClose: () => { closedCount++; },
      });

      ok(doc.body.childNodes.includes(s1.el), "body に .sheet-overlay が追加されていない");
      ok(s1.el.classList.contains("no-anim"), "noAnim: true で no-anim が付く");
      ok(doc.documentElement.classList.contains("sheet-open"), "html に sheet-open が付く");
      ok(doc.body.classList.contains("sheet-open"), "body に sheet-open が付く");

      // 背景タップで閉じ、onClose が呼ばれる
      s1.el.dispatchEvent({ type: "click", target: s1.el });
      equal(closedCount, 1);
      ok(!doc.body.childNodes.includes(s1.el), "背景タップで削除される");
      ok(!doc.documentElement.classList.contains("sheet-open"), "閉じると html の sheet-open が外れる");
      ok(!doc.body.classList.contains("sheet-open"), "閉じると body の sheet-open が外れる");

      // 上に .overlay がある間は Escape で閉じない
      let escClosed = 0;
      const s2 = bottomSheet({
        title: "確認テスト",
        body: null,
        actions: h("button", { type: "button" }, "OK"),
        onClose: () => { escClosed++; },
      });
      ok(!doc.querySelector(".sheet-body"), "body が null のときは .sheet-body を作らない");

      const confirmOverlay = doc.createElement("div");
      confirmOverlay.className = "overlay";
      doc.body.append(confirmOverlay);

      let prevented = false;
      doc.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() { prevented = true; } });
      equal(escClosed, 0);
      equal(prevented, false);
      ok(doc.body.childNodes.includes(s2.el), "確認ダイアログ中は Escape でシートが閉じない");

      // .overlay を外すと Escape で閉じる
      confirmOverlay.remove();
      doc.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() { prevented = true; } });
      equal(escClosed, 1);
      equal(prevented, true);
      ok(!doc.body.childNodes.includes(s2.el), "Escape でシートが閉じる");
    });
  },

  "bottomSheetの多重表示防止とdismissBottomSheetのサイレント終了が動く": () => {
    withMockDom((doc) => {
      let firstClosed = 0;
      let secondClosed = 0;
      const first = bottomSheet({
        title: "1枚目",
        body: [null, false],
        onClose: () => { firstClosed++; },
      });
      ok(!doc.querySelector(".sheet-body"), "空配列だけのときは .sheet-body を作らない");

      const second = bottomSheet({
        title: "2枚目",
        body: h("div", {}, "中身"),
        onClose: () => { secondClosed++; },
      });
      equal(firstClosed, 0);
      ok(!doc.body.childNodes.includes(first.el), "連続呼び出しで前のシートが除去される");
      ok(doc.body.childNodes.includes(second.el), "新しいシートが表示される");

      dismissBottomSheet();
      equal(secondClosed, 0);
      ok(!doc.body.childNodes.includes(second.el), "dismissBottomSheet で除去される");
      ok(!doc.documentElement.classList.contains("sheet-open"), "dismissBottomSheet 後に sheet-open が外れる");
      ok(!doc.body.classList.contains("sheet-open"), "dismissBottomSheet 後に body の sheet-open が外れる");
    });
  },
};
