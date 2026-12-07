import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { weeksPerYear } from "../src/core/config.js";
import {
  sceneTime,
  heroPoseSvg,
  partnerPoseSvg,
  heroPose,
  sceneView,
  sceneViewHtml,
  talk,
  talkHtml,
  weddingChapelVariant,
  campSceneId,
  dateSceneId,
  houseSceneVariant,
  homeSceneSpec,
  pickWeekScene,
} from "../src/ui/scene.js";
import { personSvg, partnerSvgLook } from "../src/ui/people.js";
import { SKIN_TONES, HAIR_COLORS } from "../src/ui/svg/index.js";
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
    replaceChildren(...items) {
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      this.append(...items);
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
      this._text = String(v);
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
      this.el._className = [...this.set].join(" ");
    }
    remove(...names) {
      for (const n of names) this.set.delete(n);
      this.el._className = [...this.set].join(" ");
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
      this.hidden = false;
      this.style = {
        props: {},
        setProperty(k, v) { this.props[k] = String(v); },
      };
    }
    get className() {
      return this._className;
    }
    set className(v) {
      this._className = String(v || "");
      this.classList._syncFrom(this._className);
    }
    get innerHTML() {
      return this._innerHTML || this.childNodes.map((c) => c.outerHTML || c.textContent || "").join("");
    }
    set innerHTML(v) {
      this._innerHTML = String(v || "");
    }
    get outerHTML() {
      const cls = this._className ? ` class="${this._className}"` : "";
      const hid = this.hidden ? " hidden" : "";
      return `<${this.tagName.toLowerCase()}${cls}${hid}>${this.innerHTML}</${this.tagName.toLowerCase()}>`;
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
    click() {
      const set = this.listeners.get("click");
      if (!set) return;
      for (const fn of [...set]) fn({ target: this });
    }
  }

  const findAll = (root, pred, out = []) => {
    for (const c of root.childNodes) {
      if (pred(c)) out.push(c);
      findAll(c, pred, out);
    }
    return out;
  };

  const doc = {
    createElement(tag) {
      return new MockElement(tag);
    },
  };

  return { MockNode, MockElement, doc, findAll };
}

function withMockDom(fn) {
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const mock = createMockDom();
  globalThis.document = mock.doc;
  globalThis.Node = mock.MockNode;
  try {
    return fn(mock);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevNode === undefined) delete globalThis.Node;
    else globalThis.Node = prevNode;
  }
}

const SAMPLE_HERO = {
  id: 1,
  name: "架空 翔",
  teamId: 3,
  number: 7,
  age: 24,
  role: "f",
  look: { gender: "male", bodyType: "normal", skinTone: "light", hairColor: "black", hairStyle: "spiky", eyes: "determined" },
  life: { condition: 3, home: "dorm" },
};

const TARGET_SCENES = [
  ["draft", null],
  ["managerRoom", null],
  ["officeRoom", null],
  ["dorm", null],
  ["house", null],
  ["clinic", null],
  ["farmField", null],
  ["tropicalField", null],
  ["modernGym", null],
  ["themePark", null],
  ["onsen", null],
  ["raceTrack", "horse"],
  ["raceTrack", "boat"],
  ["baseballClinic", null],
  ["cmStudio", null],
  ["tabloidCover", null],
  ["proposal", null],
  ["chapel", "plain"],
  ["chapel", "normal"],
  ["chapel", "gorgeous"],
  ["nursery", null],
  ["fanDay", null],
  ["allStar", null],
  ["retireCeremony", "batter"],
  ["retireCeremony", "pitcher"],
];

const TARGET_POSES = ["draftPress", "retire", "awaken", "wedding", "down", "suit", "standing"];

export const tests = {
  "sceneTimeが暦と明示オプションから時間帯を正しく決める": () => {
    const total = weeksPerYear();
    for (let w = 0; w < total; w++) {
      const info = weekInfo(w);
      const t = sceneTime(w);
      if (["league", "interleague", "allStar", "postseason"].includes(info.games)) {
        equal(t, "night", `week ${w} (${info.phase.id}) は night のはず`);
      } else if (info.phase.id === "fallCamp") {
        equal(t, "evening", `week ${w} (fallCamp) は evening のはず`);
      } else {
        equal(t, "day", `week ${w} (${info.phase.id}) は day のはず`);
      }
    }
    equal(sceneTime(10, { time: "day" }), "day");
    equal(sceneTime(0, { night: true }), "night");
    equal(sceneTime(0, { evening: true }), "evening");
    equal(sceneTime(10, { holiday: true }), "day");
    equal(sceneTime(undefined), "day");
  },

  "sceneViewHtmlが全シーン・全variant・7種のポーズと3枠配置を描画できる": () => {
    for (const [sceneId, variant] of TARGET_SCENES) {
      const html = sceneViewHtml({
        sceneId,
        variant,
        time: "day",
        teamId: 3,
        people: [
          { pos: "left", kind: "manager", opts: { teamId: 3 } },
          { pos: "center", kind: "hero", player: SAMPLE_HERO },
          { pos: "right", kind: "partner", opts: { seed: "テスト相手", variant: "announcer" } },
        ],
      });
      ok(html.includes('class="scene-stage"'), `${sceneId} に .scene-stage がない`);
      ok(html.includes('viewBox="0 0 640 360"'), `${sceneId} に 16:9 SVG がない`);
      ok(html.includes("pos-left") && html.includes("pos-center") && html.includes("pos-right"), `${sceneId} の3枠配置が揃っていない`);
    }

    for (const poseId of TARGET_POSES) {
      const pSvg = heroPoseSvg(SAMPLE_HERO, poseId);
      ok(pSvg.startsWith("<svg") && pSvg.includes('viewBox="0 0 240 240"') && pSvg.endsWith("</svg>"), `pose ${poseId} の SVG が不正`);
      const html = sceneViewHtml({ sceneId: "draft", time: "day", teamId: 3, pose: { poseId, hero: SAMPLE_HERO } });
      ok(html.includes("is-pose") && html.includes("pos-center"), `pose ${poseId} を載せた sceneViewHtml が不正`);
    }

    equal(weddingChapelVariant("small"), "plain");
    equal(weddingChapelVariant("normal"), "normal");
    equal(weddingChapelVariant("grand"), "gorgeous");
    equal(campSceneId("abroad"), "modernGym");
    equal(campSceneId("home"), "farmField");
    equal(campSceneId("island"), "tropicalField");
  },

  "連続生成・複数人物重ね合わせでSVGのidが重複せず、全12球団で球団名が入らない": () => {
    const ids = new Set();
    for (const t of CONFIG.teams) {
      const hero = { ...SAMPLE_HERO, id: t.id + 10, teamId: t.id };
      const html = sceneViewHtml({
        sceneId: "draft",
        time: "night",
        teamId: t.id,
        people: [
          { pos: "left", kind: "manager", opts: { teamId: t.id } },
          { pos: "center", kind: "president", opts: { teamId: t.id } },
        ],
        pose: { poseId: "draftPress", hero, pos: "right" },
      });
      for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
        ok(!ids.has(m[1]), `SVG の id が重複: ${m[1]}`);
        ids.add(m[1]);
      }
      for (const teamCfg of CONFIG.teams) {
        ok(!html.includes(teamCfg.city) && !html.includes(teamCfg.nickname), `SVG に球団名(${teamCfg.city}${teamCfg.nickname})が含まれている`);
      }
    }
    ok(ids.size > 0, "SVG の id が1つも検出されなかった");
  },

  "sceneViewとtalkがDOM環境で要素を作り、talkの次へ送りとfast一括表示が動く": () => {
    withMockDom(({ findAll }) => {
      const stage = sceneView({
        sceneId: "managerRoom",
        time: "evening",
        teamId: 5,
        people: [{ kind: "manager", opts: { teamId: 5 } }],
        pose: heroPose(SAMPLE_HERO, "suit", { size: 120 }),
        fast: true,
      });
      ok(stage.classList.contains("scene-stage") && stage.classList.contains("fast"), "sceneView のクラスが不正");

      // fast: false で複数行を「次へ」送り
      let doneCount = 0;
      const tSlow = talk({
        face: personSvg("manager", { teamId: 5, size: 48 }),
        name: "監督",
        lines: ["1行目のせりふ", "2行目のせりふ", "3行目のせりふ"],
        fast: false,
        onDone: () => { doneCount++; },
      });
      const getText = (root) => findAll(root, (n) => n.classList?.contains("talk-line")).map((n) => n.textContent);
      const getNext = (root) => findAll(root, (n) => n.classList?.contains("talk-next"))[0] || null;
      const getPage = (root) => findAll(root, (n) => n.classList?.contains("talk-page"))[0] || null;

      equal(getText(tSlow).join("|"), "1行目のせりふ");
      equal(getPage(tSlow).textContent, "1/3");
      equal(doneCount, 0);

      getNext(tSlow).click();
      equal(getText(tSlow).join("|"), "2行目のせりふ");
      equal(getPage(tSlow).textContent, "2/3");
      equal(doneCount, 0);

      getNext(tSlow).click();
      equal(getText(tSlow).join("|"), "3行目のせりふ");
      equal(getNext(tSlow), null);
      equal(doneCount, 1);

      // fast: true で全行いっぺん
      let fastDone = 0;
      const tFast = talk({
        face: personSvg("manager", { teamId: 5, size: 48 }),
        name: "監督",
        lines: ["1行目", "2行目"],
        fast: true,
        onDone: () => { fastDone++; },
      });
      equal(getText(tFast).join("|"), "1行目|2行目");
      equal(getNext(tFast), null);
      equal(fastDone, 1);

      const html = talkHtml({ name: "監督", lines: ["あいう", "えお"], fast: false });
      ok(html.includes("talk-next") && html.includes("1/2"), "talkHtml に次へボタンがない");
    });
  },

  "pickWeekSceneが週でいちばん大きいできごと1枚だけを選び、ふだんの練習週ではnullを返す": () => {
    const G = { seed: "test-seed", L: { players: {} } };
    const p = { ...SAMPLE_HERO, life: { ...SAMPLE_HERO.life, children: [{ name: "翔太", year: 2 }], spouse: { name: "花", kind: "announcer" } } };

    // ふだんの練習週は null
    equal(pickWeekScene(G, { year: 1, week: 10, rep: { action: "batting" }, news: [], perf: {} }, p), null);

    // ケガとオールスターが重なっても優先1位（clinic + down）の1枚だけ
    const inj = pickWeekScene(G, {
      year: 1, week: 10,
      rep: { action: "batting", injury: { name: "ねんざ", weeks: 2 } },
      news: [{ type: "allStar", text: "選ばれた" }, { type: "injury", text: "ケガ" }],
      perf: {},
    }, p);
    equal(inj.sceneOpts.sceneId, "clinic");
    equal(inj.sceneOpts.pose.poseId, "down");

    // 二軍落ち
    const demote = pickWeekScene(G, {
      year: 1, week: 12,
      status: { from: "active", to: "farm", reason: "二軍へ" },
      rep: { action: "batting" },
      news: [],
      perf: {},
    }, p);
    equal(demote.target, "status");
    equal(demote.sceneOpts.sceneId, "farmField");

    // 行動系（遊び・ギャンブル・野球教室・治療院）
    const off0 = phaseWeek("offseason", 0);
    const off1 = phaseWeek("offseason", 1);
    const play = pickWeekScene(G, { year: 1, week: phaseWeek("springCamp", 0), rep: { action: "play" }, news: [], perf: {} }, p);
    ok(play.sceneOpts.sceneId === "themePark" || play.sceneOpts.sceneId === "onsen");
    const gamble = pickWeekScene(G, { year: 1, week: phaseWeek("springCamp", 0), rep: { action: "gamble" }, news: [], perf: {} }, p);
    equal(gamble.sceneOpts.sceneId, "raceTrack");
    ok(gamble.sceneOpts.variant === "horse" || gamble.sceneOpts.variant === "boat");
    const clinic = pickWeekScene(G, { year: 1, week: off1, rep: { action: "clinic" }, news: [], perf: {} }, p);
    equal(clinic.sceneOpts.sceneId, "baseballClinic");
    const care = pickWeekScene(G, { year: 1, week: off1, rep: { action: "care" }, news: [], perf: {} }, p);
    equal(care.sceneOpts.sceneId, "clinic");
  },

  "style.cssに挿絵と吹き出しのスタイル・16:9・reduced-motion対応がある": () => {
    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    for (const token of [".scene-stage", ".talk-box", ".talk-next", "aspect-ratio: 16 / 9", "prefers-reduced-motion", ".pos-corner-br", ".paper-mascot", ".team-cell"]) {
      ok(css.includes(token), `css/style.css に ${token} がない`);
    }
  },

  "球団マスコットがfanDay・allStar・優勝挿絵に描かれ、mascot欠損時は省かれる": () => {
    const fanHtml = sceneViewHtml({
      sceneId: "fanDay",
      time: "day",
      teamId: 0,
      people: [
        { kind: "hero", player: SAMPLE_HERO, opts: { condition: 3 } },
        { kind: "mascot", opts: { teamId: 0, pose: "cheer" } },
      ],
    });
    ok(fanHtml.includes("pos-left") && fanHtml.includes("pos-right is-mascot"), "fanDay のマスコット配置が不正");

    const asHtml = sceneViewHtml({
      sceneId: "allStar",
      time: "night",
      teamId: 2,
      people: [
        { kind: "hero", player: SAMPLE_HERO, opts: { condition: 4 } },
        { kind: "mascot", opts: { teamId: 2, pose: "wave" } },
      ],
    });
    ok(asHtml.includes("pos-left") && asHtml.includes("pos-right is-mascot"), "allStar のマスコット配置が不正");

    const champHtml = sceneViewHtml({
      sceneId: "allStar",
      time: "night",
      teamId: 5,
      people: [{ pos: "center", kind: "hero", player: SAMPLE_HERO, opts: { condition: 4 } }],
      mascot: { teamId: 5, pose: "cheer", pos: "corner-br" },
    });
    ok(champHtml.includes("pos-center is-face") && champHtml.includes("pos-corner-br is-mascot"), "優勝挿絵の右下マスコット配置が不正");

    // 実在データ等で mascot がないときはマスコット枠を出さず、残った人物を中央に寄せる
    const noMascotCfg = { teams: [{ id: 3, color: "#123456", ink: "#ffffff", letter: "X" }] };
    const noMascotHtml = sceneViewHtml({
      sceneId: "fanDay",
      time: "day",
      teamId: 3,
      cfg: noMascotCfg,
      people: [
        { kind: "hero", player: SAMPLE_HERO },
        { kind: "mascot", opts: { teamId: 3, pose: "cheer", cfg: noMascotCfg } },
      ],
      mascot: { teamId: 3, pose: "cheer", cfg: noMascotCfg },
    });
    ok(!noMascotHtml.includes("is-mascot") && !noMascotHtml.includes("pos-corner-br"), "mascot なしなのにマスコット枠が出た");
    ok(noMascotHtml.includes("pos-center is-face"), "mascot なしのとき主人公が中央にならない");
  },

  "pickWeekSceneがオフのファン感謝デー・オールスター・リーグ優勝・日本一のマスコット挿絵を選ぶ": () => {
    const G = {
      seed: "mascot-scene-seed",
      L: {
        players: {},
        awards: { champions: [SAMPLE_HERO.teamId] },
        post: { done: true, champion: SAMPLE_HERO.teamId },
      },
    };
    const p = { ...SAMPLE_HERO };

    // オールスターにマスコット wave が入る
    const as = pickWeekScene(G, { year: 1, week: phaseWeek("allStar", 0), rep: { action: "batting" }, news: [{ type: "allStar", text: "選ばれた" }], perf: {} }, p);
    equal(as.sceneOpts.sceneId, "allStar");
    equal(as.sceneOpts.people[1].kind, "mascot");
    equal(as.sceneOpts.people[1].opts.pose, "wave");

    // リーグ優勝（postseason 1週目）と日本一（2週目）
    const lgChamp = pickWeekScene(G, { year: 1, week: phaseWeek("postseason", 0), rep: { action: "batting" }, news: [], perf: {} }, p);
    equal(lgChamp.sceneOpts.sceneId, "allStar");
    equal(lgChamp.sceneOpts.mascot.pose, "cheer");
    equal(lgChamp.sceneOpts.mascot.pos, "corner-br");

    const jpChamp = pickWeekScene(G, { year: 1, week: phaseWeek("postseason", 1), rep: { action: "batting" }, news: [], perf: {} }, p);
    equal(jpChamp.sceneOpts.sceneId, "allStar");
    equal(jpChamp.sceneOpts.mascot.pose, "cheer");
    equal(jpChamp.sceneOpts.mascot.pos, "corner-br");

    // オフのファン関わりできごと
    const off0 = phaseWeek("offseason", 0);
    const off1 = phaseWeek("offseason", 1);
    const offNews = pickWeekScene(G, { year: 1, week: off1, rep: { action: "rest" }, news: [{ type: "fans", text: "ファンが増えた" }], perf: {} }, p);
    equal(offNews.target, "news");
    equal(offNews.sceneOpts.sceneId, "fanDay");
    equal(offNews.sceneOpts.people[1].kind, "mascot");
    equal(offNews.sceneOpts.people[1].opts.pose, "cheer");

    // オフ最初の週で他のできごとがなければファン感謝デー
    const offFirst = pickWeekScene(G, { year: 1, week: off0, rep: { action: "rest" }, news: [], perf: {} }, p);
    equal(offFirst.target, "fanDay");
    equal(offFirst.sceneOpts.sceneId, "fanDay");
    equal(offFirst.sceneOpts.people[1].kind, "mascot");
    equal(offFirst.sceneOpts.people[1].opts.pose, "cheer");

    // オフ2週目で何もなければ null
    equal(pickWeekScene(G, { year: 1, week: off1, rep: { action: "rest" }, news: [], perf: {} }, p), null);
  },

  "デートの場面背景：テーマパークと温泉・小旅行で専用シーン、他はproposal": () => {
    equal(dateSceneId("park"), "themePark");
    equal(dateSceneId("onsen"), "onsen");
    equal(dateSceneId("trip"), "onsen");
    equal(dateSceneId("cafe"), "proposal");
    equal(dateSceneId("meal"), "proposal");
    equal(dateSceneId("walk"), "proposal");
    equal(dateSceneId("movie"), "proposal");
    equal(dateSceneId("aquarium"), "proposal");

    const G = { seed: "date-scene", L: { players: {} } };
    const p = { ...SAMPLE_HERO, life: { ...SAMPLE_HERO.life, partner: { name: "花", kind: "shop" } } };
    const sPark = pickWeekScene(G, { year: 1, week: 10, rep: { action: "date", place: "park", date: { reaction: "like" } }, news: [], perf: {} }, p);
    equal(sPark.sceneOpts.sceneId, "themePark");
    equal(sPark.sceneOpts.people[0].opts.mark, "heart");
    const sOnsen = pickWeekScene(G, { year: 1, week: 10, rep: { action: "date", place: "onsen", date: { reaction: "dislike" } }, news: [], perf: {} }, p);
    equal(sOnsen.sceneOpts.sceneId, "onsen");
    equal(sOnsen.sceneOpts.people[0].opts.expression, "sad");
    equal(sOnsen.sceneOpts.people[0].opts.mark, "sweat");
  },

  "結婚式で相手も花嫁姿になり、同じseedの顔アイコンと肌色・髪色が一致し2人ポーズで並ぶ": () => {
    const partner = { name: "佐藤 花", kind: "announcer" };
    const pl = partnerSvgLook({ kind: "partner", seed: partner.name, variant: partner.kind, teamId: 2 });
    const faceSvg = personSvg("partner", { seed: partner.name, variant: partner.kind, teamId: 2, expression: "smile", bg: false });
    const brideSvg = partnerPoseSvg(partner, "wedding", { teamId: 2, expression: "smile" });

    ok(brideSvg.startsWith("<svg") && brideSvg.includes('viewBox="0 0 240 240"') && brideSvg.endsWith("</svg>"));
    ok(!brideSvg.includes("NaN") && !brideSvg.includes("undefined") && !brideSvg.includes("null"));
    ok(brideSvg.includes("#ffffff") && brideSvg.includes("#f9a8d4"), "花嫁の白いドレス・ブーケ色が描かれていない");

    const skinHex = SKIN_TONES[pl.skinTone]?.base || SKIN_TONES[pl.skinTone];
    if (skinHex) {
      ok(faceSvg.includes(skinHex) && brideSvg.includes(skinHex), `顔アイコンと花嫁ポーズで肌色(${skinHex})が一致しない`);
    }
    const hairDef = HAIR_COLORS[pl.hairColor];
    const hairHex = hairDef?.hex || hairDef?.base || hairDef;
    if (hairHex) {
      ok(faceSvg.includes(hairHex) && brideSvg.includes(hairHex), `顔アイコンと花嫁ポーズで髪色(${hairHex})が一致しない`);
    }

    const chapelHtml = sceneViewHtml({
      sceneId: "chapel",
      variant: "gorgeous",
      time: "day",
      teamId: 2,
      pose: [
        { poseId: "wedding", hero: SAMPLE_HERO, teamId: 2, expression: "smile", pos: "left" },
        { poseId: "wedding", partner, kind: "partner", teamId: 2, expression: "smile", pos: "right" },
      ],
    });
    ok(chapelHtml.includes("pos-left is-pose"), "主人公の花嫁/タキシードが左に配置されていない");
    ok(chapelHtml.includes("pos-right is-pose"), "相手の花嫁ポーズが右に配置されていない");
    ok(!chapelHtml.includes("is-face"), "結婚式に相手が顔アイコンのまま残っている");

    const ids = [...chapelHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    equal(new Set(ids).size, ids.length, "2人ポーズのchapelでSVGのidが重複している");
    for (const t of CONFIG.teams) {
      ok(!chapelHtml.includes(t.city) && !chapelHtml.includes(t.nickname), `chapel SVGに球団名(${t.nickname})が混入`);
    }
  },

  "住まいの背景：住まいごとにhouseのvariantを出し分け、5種の背景がすべて描き分けられる": () => {
    equal(homeSceneSpec("dorm").sceneId, "dorm");
    equal(homeSceneSpec("dorm").variant, undefined);
    const expected = [
      ["mansion", "apartment"],
      ["luxury", "luxury"],
      ["house1", "house"],
      ["house2", "mansion"],
      ["house3", "estate"],
    ];
    const svgs = new Set();
    for (const [homeId, variant] of expected) {
      equal(houseSceneVariant(homeId), variant, `${homeId} の variant`);
      const spec = homeSceneSpec(homeId);
      equal(spec.sceneId, "house");
      equal(spec.variant, variant);
      const html = sceneViewHtml({ sceneId: spec.sceneId, variant: spec.variant, time: "day", teamId: 0, seed: "same-seed" });
      ok(html.includes("<svg") && html.includes("</svg>"), `${homeId} の SVG が描画されない`);
      ok(!html.includes("NaN") && !html.includes("undefined") && !html.includes("null"), `${homeId} に不正値`);
      // ユニークidの揺らぎを除いて絵柄が違うことを確かめる
      svgs.add(html.replace(/id="[^"]+"|url\(#[^)]+\)/g, "X"));

      const G = { seed: "home-scene", L: { players: {} } };
      const p = { ...SAMPLE_HERO, life: { ...SAMPLE_HERO.life, home: homeId, spouse: { name: "花", kind: "shop" }, children: [] } };
      const sAct = pickWeekScene(G, { year: 1, week: 10, rep: { action: "family" }, news: [], perf: {} }, p);
      equal(sAct.sceneOpts.sceneId, "house");
      equal(sAct.sceneOpts.variant, variant, `family行動の${homeId}のvariant`);
      const sNews = pickWeekScene(G, { year: 1, week: 10, rep: { action: "rest" }, news: [{ type: "family", text: "家族と夕食を囲んだ" }], perf: {} }, p);
      equal(sNews.sceneOpts.sceneId, "house");
      equal(sNews.sceneOpts.variant, variant, `familyニュースの${homeId}のvariant`);
    }
    equal(svgs.size, expected.length, "houseの5種variantがすべて別のSVGになっていない");
  },
};
