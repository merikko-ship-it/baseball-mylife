import { CONFIG } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek, expectedExp } from "../src/core/career.js";
import { runWeeks, batchTotals } from "../src/core/batch.js";
import { addExp } from "../src/core/hero/upgrade.js";
import { buyConsumable } from "../src/core/hero/items.js";
import { formatExpText } from "../src/ui/format.js";
import { formatGainText, homeScreen, actionsScreen } from "../src/ui/screens/home.js";
import { moneyScreen } from "../src/ui/screens/money.js";
import { summaryScreen } from "../src/ui/screens/week.js";
import { batchScreen } from "../src/ui/screens/batch.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };

function createMinimalDom() {
  class MockNode {
    constructor() {
      this.parentNode = null;
      this.childNodes = [];
    }
    append(...items) {
      for (const item of items) {
        if (item == null || item === false) continue;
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
    replaceChildren(...items) {
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      this.append(...items);
    }
    get children() {
      return this.childNodes.filter((c) => c.tagName);
    }
    get textContent() {
      return this.childNodes.map((c) => c.textContent).join("");
    }
    set textContent(v) {
      this.childNodes = [new MockText(String(v ?? ""))];
    }
  }
  class MockText extends MockNode {
    constructor(text) {
      super();
      this._text = text;
    }
    get textContent() { return this._text; }
    set textContent(v) { this._text = String(v ?? ""); }
  }
  class MockElement extends MockNode {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase();
      this.attrs = {};
      this.dataset = {};
      this.className = "";
      this.classList = {
        add: (...names) => {
          const s = new Set(this.className.split(/\s+/).filter(Boolean));
          for (const n of names) if (n) s.add(n);
          this.className = [...s].join(" ");
        },
        remove: (...names) => {
          const s = new Set(this.className.split(/\s+/).filter(Boolean));
          for (const n of names) s.delete(n);
          this.className = [...s].join(" ");
        },
        contains: (n) => this.className.split(/\s+/).includes(n),
      };
      this.innerHTML = "";
      this.style = "";
      this.listeners = new Map();
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      const s = this.listeners.get(type);
      if (s) s.delete(fn);
    }
    click() {
      if (typeof this.onclick === "function") this.onclick();
      const s = this.listeners.get("click");
      if (s) for (const fn of [...s]) fn({ target: this });
    }
  }
  const body = new MockElement("body");
  return {
    Node: MockNode,
    document: {
      body,
      createElement(tag) { return new MockElement(tag); },
      createTextNode(text) { return new MockText(text); },
      querySelector() { return null; },
      querySelectorAll() { return []; },
    },
  };
}

function collectText(nodes) {
  return (nodes || []).filter(Boolean).map((n) => n.textContent || "").join("\n");
}

function findElements(nodes, pred, out = []) {
  for (const n of nodes || []) {
    if (!n || typeof n !== "object") continue;
    if (pred(n)) out.push(n);
    if (Array.isArray(n.childNodes)) findElements(n.childNodes, pred, out);
  }
  return out;
}

export const tests = {
  "expectedExpが練習の経験点見込みを返し、乱数を消費しない": () => {
    const G = newCareer("exp-preview-1", HERO);
    const rngBefore = JSON.stringify(G.rng.getState());
    const expNormal = expectedExp(G, "batting", { mode: "normal" });
    const expHard = expectedExp(G, "batting", { mode: "hard" });
    const expRest = expectedExp(G, "rest");
    const expSpecialEmpty = expectedExp(G, "special");
    const expSpecialContact = expectedExp(G, "special", { target: "contact" });
    equal(JSON.stringify(G.rng.getState()), rngBefore, "expectedExpが乱数を消費した");

    ok((expNormal.tec || 0) > 0 && (expNormal.mnt || 0) > 0, "打撃練習の経験点見込みが正でない");
    ok((expHard.tec || 0) > (expNormal.tec || 0), "ハード練習の経験点が通常より多くない");
    equal(Object.keys(expRest).length, 0, "休養では経験点見込みが空であるべき");
    equal(Object.keys(expSpecialEmpty).length, 0, "対象未選択の特打は空であるべき");
    ok((expSpecialContact.tec || 0) > 0, "対象選択済みの特打で経験点見込みが出るべき");
  },

  "練習ボタンの見込み（formatGainText）が能力の伸びではなく経験点表示になる": () => {
    const G = newCareer("exp-preview-2", HERO);
    const p = heroOf(G);
    p.age = 26;
    const rngBefore = JSON.stringify(G.rng.getState());
    const txt = formatGainText(G, p, "batting", { mode: "normal" }, true);
    equal(JSON.stringify(G.rng.getState()), rngBefore, "formatGainTextが乱数を消費した");

    ok(txt.includes("技+") && txt.includes("心+"), `経験点ラベルで出ていない: ${txt}`);
    ok(!txt.includes("ミート") && !txt.includes("."), `前の能力伸び表記が混ざっている: ${txt}`);
    equal(formatGainText(G, p, "rest", {}, true), "", "休養は見込み文字が空");
    equal(formatExpText({ tec: 5, mnt: 2, str: 0 }), "技+5 心+2");
  },

  "週のまとめに経験点・試合分・かけら・ひらめき・能力強化ボタンが出て、空のgainsは出ない": () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const dom = createMinimalDom();
    globalThis.document = dom.document;
    globalThis.Node = dom.Node;
    try {
      const G = newCareer("exp-summary-1", HERO);
      const p = heroOf(G);
      const s = advanceWeek(G, { action: "batting", mode: "normal" });
      s.rep.exp = { tec: 5, mnt: 2 };
      s.rep.gameExp = { str: 1, agi: 1, tec: 1 };
      s.rep.shards = ["s"];
      s.rep.hint = { id: "chance", name: "チャンス", lv: 2 };
      s.rep.gains = {};
      addExp(p, { str: 50, agi: 50, tec: 50, mnt: 50 });

      const navCalls = [];
      const app = {
        S: {
          G,
          settings: { speed: "fast", showDuels: false },
          flow: { summary: s, pitchesBefore: null, practiceCutinShown: true, injuryFxShown: true, summaryHrFlashed: true },
        },
        go(screen, params) { navCalls.push({ screen, params }); },
      };

      const view = summaryScreen(app);
      const text = collectText(view.body);
      ok(text.includes("経験点 技+5 心+2"), `練習の経験点が出ていない:\n${text}`);
      ok(text.includes("試合 +3"), `試合分の経験点が出ていない:\n${text}`);
      ok(text.includes("🔷 栄光のかけら（小）を手に入れた"), `かけらが出ていない:\n${text}`);
      ok(text.includes("💡 「チャンス」のひらめき（Lv2）"), `ひらめきが出ていない:\n${text}`);
      ok(!text.includes("伸びにくいようだ"), "通常の経験点週に伸びない文言が出てしまった");

      const gainLists = findElements(view.body, (el) => el.className === "gain-list");
      equal(gainLists.length, 0, "rep.gainsが空なのにgain-listが出た");

      const upBtns = findElements(view.body, (el) => el.tagName === "BUTTON" && el.textContent === "💪 能力強化へ");
      equal(upBtns.length, 1, "能力強化へボタンが出ていない");
      upBtns[0].click();
      equal(navCalls.length, 1);
      equal(navCalls[0].screen, "upgrade");
      equal(navCalls[0].params.back, "home");
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },

  "まとめて進める：期間中の練習＋試合の経験点合計がbatchTotalsと画面に出る": () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const dom = createMinimalDom();
    globalThis.document = dom.document;
    globalThis.Node = dom.Node;
    try {
      const G = newCareer("exp-batch-1", HERO);
      const p = heroOf(G);
      const before = { trust: p.life.trust, money: p.life.money, ab: { ...p.ab }, year: G.L.year, week: G.week, pitches: null };
      const res = runWeeks(G, { action: "batting", mode: "normal" }, 3);
      res.weeks[0].rep.gameExp = { str: 2, tec: 1 };
      const totals = batchTotals(G, res, before);
      ok((totals.exp.tec || 0) > 0, "期間中の技経験点が合計されていない");
      ok((totals.exp.str || 0) >= 2, "試合分の経験点が合計されていない");

      const app = {
        S: {
          G,
          settings: { speed: "fast", showDuels: false },
          flow: { batch: { res, totals, before, n: 3 }, summary: res.weeks[res.weeks.length - 1], injuryFxShown: true },
        },
        go() {},
      };
      const view = batchScreen(app);
      const text = collectText(view.body);
      const expectedLine = `経験点 ${formatExpText(totals.exp, CONFIG)}`;
      ok(text.includes(expectedLine), `まとめて進める画面に経験点合計が出ていない: ${expectedLine}\n${text}`);
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },

  "消耗品を持っているとホーム・お金と暮らし・今週の行動画面に「🎒 持ち物を使う」ボタンが出る": () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const dom = createMinimalDom();
    globalThis.document = dom.document;
    globalThis.Node = dom.Node;
    try {
      const G = newCareer("item-use-ui-1", HERO);
      const p = heroOf(G);
      p.life.money = 500;
      buyConsumable(p, "drink");
      const app = {
        S: { G, settings: { speed: "fast", showDuels: false } },
        go() {},
        refresh() {},
        save: async () => {},
      };

      const homeView = homeScreen(app);
      const homeBtns = findElements(homeView.body, (el) => el.tagName === "BUTTON" && el.textContent.includes("🎒 持ち物を使う"));
      equal(homeBtns.length, 1, "ホーム画面に持ち物を使うボタンが出ていない");

      const moneyView = moneyScreen(app);
      const moneyBtns = findElements(moneyView.body, (el) => el.tagName === "BUTTON" && el.textContent.includes("🎒 持ち物を使う"));
      equal(moneyBtns.length, 1, "お金と暮らし画面に持ち物を使うボタンが出ていない");

      const actView = actionsScreen(app);
      const actBtns = findElements(actView.body, (el) => el.tagName === "BUTTON" && el.textContent.includes("🎒 持ち物を使う"));
      equal(actBtns.length, 1, "今週の行動画面に持ち物を使うボタンが出ていない");
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },
};
