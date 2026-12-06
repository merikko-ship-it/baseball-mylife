import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { createLeague, teamPlayers } from "../src/core/league/season.js";
import { buildLineup, teamDepthChart, pitcherRoleOf } from "../src/core/league/lineup.js";
import { applyRosterPack, clearRosterPack } from "../src/core/roster.js";
import { blankBatting, blankPitching } from "../src/core/league/stats.js";
import { bottomSheet, dismissBottomSheet, h } from "../src/ui/dom.js";
import {
  PEEK_HOLD_MS,
  handLabel,
  careerStatsOf,
  findPlayerIdByName,
  linkPlayerNames,
  renderPlayerCardContent,
  openPlayerPeek,
  dismissPlayerPeek,
  initPlayerPeek,
} from "../src/ui/peek.js";
import { teamRosterView } from "../src/ui/screens/teamRoster.js";
import { ok, equal, deepEqual } from "./assert.js";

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
    get textContent() {
      return this.childNodes.map((c) => c.textContent).join("");
    }
    set textContent(v) {
      this.childNodes = v === "" || v == null ? [] : [new MockText(String(v))];
    }
  }

  class MockText extends MockNode {
    constructor(text) {
      super();
      this._text = text;
    }
    get textContent() {
      return this._text;
    }
    set textContent(v) {
      this._text = String(v ?? "");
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
      this._innerHTML = "";
    }
    get className() {
      return this._className;
    }
    set className(v) {
      this._className = String(v || "");
      this.classList._syncFrom(this._className);
    }
    get innerHTML() {
      return this._innerHTML;
    }
    set innerHTML(v) {
      this._innerHTML = String(v || "");
      this.childNodes = [];
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = v;
    }
    getAttribute(k) {
      return this.attrs[k] ?? null;
    }
    closest(sel) {
      const m = /^\[([^\]]+)\]$/.exec(sel);
      if (!m) return null;
      const attr = m[1];
      let cur = this;
      while (cur) {
        if (cur.getAttribute && cur.getAttribute(attr) != null) return cur;
        cur = cur.parentNode;
      }
      return null;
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
  const findAll = (root, pred, out = []) => {
    for (const c of root.childNodes) {
      if (pred(c)) out.push(c);
      findAll(c, pred, out);
    }
    return out;
  };

  const doc = {
    documentElement,
    body,
    createElement(tag) {
      return new MockElement(tag);
    },
    addEventListener(type, fn, capture = false) {
      const key = `${type}:${capture ? "cap" : "bub"}`;
      if (!docListeners.has(key)) docListeners.set(key, new Set());
      docListeners.get(key).add(fn);
    },
    removeEventListener(type, fn, capture = false) {
      const key = `${type}:${capture ? "cap" : "bub"}`;
      const set = docListeners.get(key);
      if (set) set.delete(fn);
    },
    dispatchEvent(ev) {
      for (const phase of ["cap", "bub"]) {
        const set = docListeners.get(`${ev.type}:${phase}`);
        if (!set) continue;
        for (const fn of [...set]) {
          fn(ev);
          if (ev._stoppedImmediate) return;
        }
      }
    },
    querySelector(sel) {
      if (!sel.startsWith(".")) return null;
      const cls = sel.slice(1);
      return findFirst(body, (n) => hasClass(n, cls));
    },
    querySelectorAll(sel) {
      if (!sel.startsWith(".")) return [];
      const cls = sel.slice(1);
      return findAll(body, (n) => hasClass(n, cls));
    },
  };

  return { MockNode, MockElement, doc };
}

async function withMockDom(fn) {
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const { MockNode, doc } = createMockDom();
  globalThis.document = doc;
  globalThis.Node = MockNode;
  try {
    return await fn(doc);
  } finally {
    dismissPlayerPeek();
    dismissBottomSheet();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevNode === undefined) delete globalThis.Node;
    else globalThis.Node = prevNode;
  }
}

function collectHtml(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(collectHtml).join("");
  if (node._innerHTML) return node._innerHTML + node.childNodes.map(collectHtml).join("");
  if (node._text !== undefined) return node._text;
  return (node.childNodes || []).map(collectHtml).join("");
}

function makeApp(G, screen = "stats") {
  const calls = [];
  return {
    calls,
    S: {
      screen,
      params: {},
      G,
      settings: { speed: "fast", peekHintSeen: false },
    },
    go(scr, params = {}) {
      calls.push({ type: "go", scr, params });
      this.S.screen = scr;
      this.S.params = params;
    },
    updateSettings(patch) {
      Object.assign(this.S.settings, patch);
    },
  };
}

export const tests = {
  "teamDepthChartがbuildLineupと同じスタメン・ローテを返し、ケガ人や主人公起用を反映して状態を変えない": () => {
    const L = createLeague(Rng.fromSeed("depth1"));
    const npcTeamId = 2;
    const beforeSnap = JSON.stringify(L.teams[npcTeamId]);
    const luPool = teamPlayers(L, npcTeamId, "active").filter((p) => !p.injured);
    const expected = buildLineup(luPool, 0, CONFIG, null);
    const depth = teamDepthChart(L, npcTeamId, { level: "active" });

    deepEqual(depth.lineup.map((x) => [x.p.id, x.pos]), expected.lineup.map((x) => [x.p.id, x.pos]));
    deepEqual(depth.rotation.map((p) => p.id), expected.rotation.map((p) => p.id));
    equal(depth.closer?.id, expected.closer?.id);
    deepEqual(depth.relievers.map((p) => p.id), expected.relievers.map((p) => p.id));
    equal(JSON.stringify(L.teams[npcTeamId]), beforeSnap, "teamDepthChart は L を変更しない");

    // ケガ人はスタメン・ローテから外れ injured に入る
    const injTarget = depth.lineup[0].p;
    injTarget.injured = true;
    const depthAfterInj = teamDepthChart(L, npcTeamId, { level: "active" });
    ok(!depthAfterInj.lineup.some((x) => x.p.id === injTarget.id), "ケガ人はスタメンに入らない");
    ok(depthAfterInj.injured.some((p) => p.id === injTarget.id), "ケガ人は injured に入る");

    // 主人公（野手）の bench / core 起用が反映される
    const Gf = newCareer(Rng.fromSeed("depth-hero-f"), { name: "森 健太", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 });
    const hf = heroOf(Gf);
    hf.level = "active";
    hf.life.status = "bench";
    const dBench = teamDepthChart(Gf.L, 0, { level: "active" });
    ok(!dBench.lineup.some((x) => x.p.id === hf.id), "一軍ベンチの主人公はスタメンから外れる");
    ok(dBench.bench.some((p) => p.id === hf.id), "一軍ベンチの主人公は控えに入る");

    hf.life.status = "core";
    hf.life.playPos = "遊撃手";
    const dCore = teamDepthChart(Gf.L, 0, { level: "active" });
    const coreIdx = dCore.lineup.findIndex((x) => x.p.id === hf.id);
    ok(coreIdx >= 0 && coreIdx <= 4, `主力の主人公は1〜5番に入る（実際: ${coreIdx + 1}）`);

    // 主人公（投手）の先発・抑え・中継ぎ
    const Gp = newCareer(Rng.fromSeed("depth-hero-p"), { role: "p", name: "佐藤 剛", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 1 });
    const hp = heroOf(Gp);
    hp.level = "active";
    hp.life.status = "core";
    hp.life.pitchRole = "sp";
    const dSp = teamDepthChart(Gp.L, 1, { level: "active" });
    equal(dSp.rotation[0].id, hp.id, "主力先発はローテ1番手");
    equal(pitcherRoleOf(hp, dSp), "先発");

    hp.life.pitchRole = "rp";
    const dCl = teamDepthChart(Gp.L, 1, { level: "active" });
    equal(dCl.closer?.id, hp.id, "主力中継ぎは抑え");
    equal(pitcherRoleOf(hp, dCl), "抑え");
  },

  "peek純粋関数（投打・通算成績の二重計上防止・名前逆引き・文章内リンク）が正しく動く": async () => {
    equal(handLabel({ throws: "L", bats: "S" }), "左投両打");
    equal(handLabel({ throws: "R", bats: "L" }), "右投左打");

    const batP = { role: "f", s: { ...blankBatting(), g: 10, pa: 40, ab: 35, h: 12 }, c: { ...blankBatting(), g: 50, pa: 200, ab: 180, h: 50 } };
    equal(careerStatsOf({ phase: "regular" }, batP).h, 62, "シーズン中は c + s");
    equal(careerStatsOf({ phase: "post" }, batP).h, 50, "ポストシーズン以降は c を二重加算しない");

    const L = createLeague(Rng.fromSeed("peek-link"));
    const players = Object.values(L.players);
    const p1 = players[0];
    const p2 = players.find((x) => x.teamId !== p1.teamId && x.name !== p1.name);
    p1.name = "黒田 博樹";
    p2.name = "A.スミス(仮)";
    equal(findPlayerIdByName(L, "黒田", p1.teamId), p1.id);
    equal(findPlayerIdByName(L, p2.name), p2.id);

    await withMockDom(() => {
      const G = { L, heroId: p1.id };
      const nodes = linkPlayerNames(`${p1.name}と${p2.name}の対決。黒田が抑えた`, G, { contextPlayers: [p1] });
      ok(Array.isArray(nodes), "一致箇所があればノード配列を返す");
      const pids = nodes.filter((n) => typeof n !== "string").map((n) => n.getAttribute("data-pid"));
      deepEqual(pids, [String(p1.id), String(p2.id), String(p1.id)]);
    });
  },

  "renderPlayerCardContentが野手・投手（球速km/h・変化球SVG・特能・ケガ・成績）を描画し実在データ名に切り替わる": async () => {
    const G = newCareer(Rng.fromSeed("peek-card"), { name: "テスト 太郎", pos: "捕手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 });
    const players = Object.values(G.L.players);
    const npcFielder = players.find((x) => !x.hero && x.role === "f" && x.teamId === 1);
    npcFielder.number = 55;
    npcFielder.injured = true;
    npcFielder.skills = { clutch: "A" };
    npcFielder.s = { ...blankBatting(), g: 30, pa: 120, ab: 100, h: 32, hr: 5, rbi: 18 };

    const npcPitcher = players.find((x) => !x.hero && x.role === "p" && x.teamId === 1);
    npcPitcher.ab.velocity = 70;
    npcPitcher.skills = { pPinch: "B" };
    npcPitcher.s = { ...blankPitching(), g: 12, gs: 12, w: 6, l: 2, out: 210, er: 21, so: 72 };

    await withMockDom(() => {
      const fc = renderPlayerCardContent(G, npcFielder);
      const fTitle = collectHtml(fc.title);
      const fBody = collectHtml(fc.body);
      ok(fTitle.includes(npcFielder.name), "野手の名前が出る");
      ok(fTitle.includes("#55"), "背番号が出る");
      ok(fTitle.includes("ケガ中"), "ケガ中表示が出る");
      ok(fBody.includes("ミート") && fBody.includes("守備力"), "野手能力6項目が出る");
      ok(fBody.includes("勝負どころ A"), "本作の特殊能力名が出る");
      ok(fBody.includes(".320"), "今季一軍成績が出る");

      const pc = renderPlayerCardContent(G, npcPitcher);
      const pBody = collectHtml(pc.body);
      ok(pBody.includes("km/h"), "投手は球速km/h表示");
      ok(pBody.includes("<svg") && pBody.includes("変化球のチャート"), "投手は変化球チャートSVGを含む");
      ok(pBody.includes("ピンチの粘り B"), "投手特殊能力が出る");

      // 実在データ読み込み中は元の特殊能力名で表示される
      try {
        const pack = {
          format: "yml-roster",
          version: 1,
          label: "テスト実在",
          leagues: [{ id: 0, name: "セ", short: "セ" }, { id: 1, name: "パ", short: "パ" }],
          teams: Array.from({ length: 12 }, (_, id) => ({ id, league: id < 6 ? 0 : 1, city: `市${id}`, nickname: `球団${id}`, letter: "T", color: "#112233", ink: "#ffffff" })),
          players: Array.from({ length: 120 }, (_, i) => {
            const isP = Math.floor(i / 12) === 0;
            return {
              teamId: i % 12,
              name: `選手${i}`,
              role: isP ? "p" : "f",
              age: 25,
              ab: isP ? { velocity: 60, control: 60, stamina: 60, breaking: 60, mental: 60 } : { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60 },
            };
          }),
          skillNames: { clutch: "チャンス" },
        };
        applyRosterPack(pack);
        const realBody = collectHtml(renderPlayerCardContent(G, npcFielder).body);
        ok(realBody.includes("チャンス A"), "実在データ適用中はskillNamesの名前で表示される");
      } finally {
        clearRosterPack();
      }
    });
  },

  "長押し委譲（0.45sで開く・10px移動/スクロールで取消・重ね表示・主人公遷移）が正しく動く": async () => {
    const G = newCareer(Rng.fromSeed("peek-evt"), { name: "宮本 陸", pos: "二塁手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 });
    const npc = Object.values(G.L.players).find((x) => !x.hero && x.teamId === 1);

    await withMockDom(async (doc) => {
      const app = makeApp(G, "stats");
      initPlayerPeek(app, doc);

      const target = h("span", { class: "peek-name", "data-pid": String(npc.id) }, npc.name);
      const tapItem = h("button", { type: "button", "data-pid": String(npc.id), "data-peek-tap": "1" }, npc.name);
      const heroEl = h("span", { class: "peek-name", "data-pid": String(G.heroId) }, "宮本 陸");
      doc.body.append(target, tapItem, heroEl);

      // 10px以上動かしたらキャンセルされる
      doc.dispatchEvent({ type: "pointerdown", button: 0, target, clientX: 10, clientY: 10 });
      ok(target.classList.contains("peek-pressing"), "押下中に peek-pressing が付く");
      doc.dispatchEvent({ type: "pointermove", target, clientX: 25, clientY: 10 });
      ok(!target.classList.contains("peek-pressing"), "10px超移動で取り消される");
      await new Promise((r) => setTimeout(r, PEEK_HOLD_MS + 30));
      ok(!doc.querySelector(".peek-sheet"), "移動キャンセル後は開かない");

      // スクロールでも取り消される
      doc.dispatchEvent({ type: "pointerdown", button: 0, target, clientX: 10, clientY: 10 });
      doc.dispatchEvent({ type: "scroll", target: doc.body });
      await new Promise((r) => setTimeout(r, PEEK_HOLD_MS + 30));
      ok(!doc.querySelector(".peek-sheet"), "スクロールキャンセル後は開かない");

      // contextmenu は抑止される（タッチ長押しは二重起動しない）
      let ctxPrevented = false;
      doc.dispatchEvent({ type: "contextmenu", target, pointerType: "touch", preventDefault() { ctxPrevented = true; } });
      equal(ctxPrevented, true);
      ok(!doc.querySelector(".peek-sheet"), "touch の contextmenu だけでは開かない");

      // 0.45秒長押しで開き、既存ボトムシートを閉じずに上に重なる
      const baseSheet = bottomSheet({ title: "練習の仕方", body: h("p", {}, "仲間を選ぶ") });
      doc.dispatchEvent({ type: "pointerdown", button: 0, target, clientX: 10, clientY: 10 });
      await new Promise((r) => setTimeout(r, PEEK_HOLD_MS + 40));
      const peekEl = doc.querySelector(".peek-sheet");
      ok(peekEl, "0.45秒ホールドで選手カードが開く");
      ok(doc.body.childNodes.includes(baseSheet.el), "背後のボトムシートを消さない");
      equal(app.S.settings.peekHintSeen, true, "初回閲覧で案内フラグが立つ");

      // 長押し直後の合成 click は抑止される
      let clickPrevented = false;
      doc.dispatchEvent({ type: "click", target, preventDefault() { clickPrevented = true; }, stopPropagation() {} });
      equal(clickPrevented, true, "長押し直後の合成クリックが抑止される");

      // Escape で選手カードだけが閉じる
      doc.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {}, stopImmediatePropagation() { this._stoppedImmediate = true; } });
      ok(!doc.querySelector(".peek-sheet"), "Escape で選手カードが閉じる");
      ok(doc.body.childNodes.includes(baseSheet.el), "背後のボトムシートは開いたまま");

      // data-peek-tap="1" の行はタップ（クリック）で開く
      doc.dispatchEvent({ type: "click", target: tapItem, preventDefault() {}, stopPropagation() {} });
      ok(doc.querySelector(".peek-sheet"), "data-peek-tap=1 でクリック開く");
      dismissPlayerPeek();

      // 主人公：タブ画面なら主人公画面へ遷移、非タブ画面（試合中など）ならシート表示
      openPlayerPeek(app, G.heroId);
      equal(app.S.screen, "home", "stats 画面から主人公を開くと home へ遷移");
      openPlayerPeek(app, G.heroId);
      equal(app.S.screen, "stats", "home 画面から主人公を開くと stats へ遷移");
      app.S.screen = "live";
      openPlayerPeek(app, G.heroId);
      ok(doc.querySelector(".peek-sheet"), "試合中はフローを壊さず選手カードシートで開く");
    });
  },

  "style.cssに長押しコールアウト抑止とz-index階層（sheet < overlay < peek）が定義されている": () => {
    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    ok(css.includes("-webkit-user-select: none"), "-webkit-user-select: none がある");
    ok(css.includes("-webkit-touch-callout: none"), "-webkit-touch-callout: none がある");
    const sheetMatch = /\.sheet-overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
    const overlayMatch = /\.overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
    const peekMatch = /\.sheet-overlay\.peek-sheet\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
    ok(sheetMatch && overlayMatch && peekMatch, "3階層の z-index が定義されている");
    ok(Number(sheetMatch[1]) < Number(overlayMatch[1]) && Number(overlayMatch[1]) < Number(peekMatch[1]), "z-index 階層が sheet < overlay < peek");
  },

  "球団画面：スタメン・投手タブでも一軍スタメンと控え野手に守備列が表示される": () => {
    withMockDom(() => {
      const G = newCareer("roster-def-1", { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" });
      const app = { S: { G, settings: { speed: "fast" } }, go() {} };
      const nodes = teamRosterView(app, G, { view: "team", sub: "lineup" });
      const findByTag = (list, tag, out = []) => {
        for (const n of list || []) {
          if (!n || typeof n !== "object") continue;
          if (n.tagName === tag) out.push(n);
          if (Array.isArray(n.childNodes)) findByTag(n.childNodes, tag, out);
        }
        return out;
      };
      const tables = findByTag(nodes, "TABLE");
      ok(tables.length >= 2, "スタメン・控え野手の表が見つからない");
      const lineupHeaders = findByTag(tables[0].childNodes, "TH").map((th) => th.textContent);
      deepEqual(lineupHeaders, ["打", "守", "選手", "歳", "ミ", "パ", "走", "守"], "一軍スタメンに守備列がない");
      const benchHeaders = findByTag(tables[1].childNodes, "TH").map((th) => th.textContent);
      deepEqual(benchHeaders, ["守", "選手", "歳", "ミ", "パ", "走", "守"], "控え野手に守備列がない");
    });
  },
};
