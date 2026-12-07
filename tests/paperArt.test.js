import { readFileSync } from "node:fs";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { blankLine } from "../src/core/hero/trust.js";
import { serialize, deserialize } from "../src/core/save.js";
import {
  gameIssue,
  weeklyIssue,
  captainIssue,
  mountainCampIssue,
  archiveSeason,
  issueList,
} from "../src/core/newspaper.js";
import { paperArtSceneOpts, paperArtView } from "../src/ui/scene.js";
import { newsScreen } from "../src/ui/screens/tabs.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const PITCHER_HERO = { name: "佐藤 翔", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1" };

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
  }

  class MockClassList {
    constructor(el) {
      this.el = el;
      this.set = new Set();
    }
    _syncFrom(str) {
      this.set = new Set(String(str || "").split(/\s+/).filter(Boolean));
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
      return this._innerHTML || this.childNodes.map((c) => c.outerHTML || c.textContent || "").join("");
    }
    set innerHTML(v) {
      this._innerHTML = String(v || "");
    }
    get outerHTML() {
      const cls = this._className ? ` class="${this._className}"` : "";
      return `<${this.tagName.toLowerCase()}${cls}>${this.innerHTML}</${this.tagName.toLowerCase()}>`;
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = v;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
  }

  const findAll = (root, pred, out = []) => {
    for (const c of root.childNodes) {
      if (pred(c)) out.push(c);
      findAll(c, pred, out);
    }
    return out;
  };

  return {
    MockNode,
    doc: { createElement: (tag) => new MockElement(tag) },
    findAll,
  };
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

export const tests = {
  "gameIssueが大見出しに応じた軽量なartを決め、SVG文字列を含まない": () => {
    const G = newCareer("paper-art-game", HERO);
    const p = heroOf(G);
    const baseResult = (won = true) => ({
      home: p.teamId,
      away: (p.teamId + 1) % 12,
      homeScore: won ? 4 : 1,
      awayScore: won ? 2 : 5,
      innings: 9,
      tie: false,
      line: [[], []],
      hits: [0, 0],
      errors: [0, 0],
    });

    const walkoffHr = gameIssue(G, {
      result: { ...baseResult(true), walkoff: true },
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 1, hr: 1, rbi: 2 },
      facts: { walkoff: true, walkoffHr: true },
    });
    equal(walkoffHr.art.kind, "game");
    equal(walkoffHr.art.poseId, "homerun");
    equal(walkoffHr.art.teamId, p.teamId);

    const walkoffHit = gameIssue(G, {
      result: { ...baseResult(true), walkoff: true },
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 1, rbi: 1 },
      facts: { walkoff: true, walkoffHr: false },
    });
    equal(walkoffHit.art.poseId, "batting");

    const multiHr = gameIssue(G, {
      result: baseResult(true),
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 2, hr: 2, rbi: 3 },
      facts: {},
    });
    equal(multiHr.art.poseId, "homerun");

    const threeHits = gameIssue(G, {
      result: baseResult(true),
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 3, hr: 0, rbi: 1 },
      facts: {},
    });
    equal(threeHits.art.poseId, "batting");

    const msHr = gameIssue(G, {
      result: baseResult(true),
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 1, hr: 1 },
      facts: { milestones: ["通算100本塁打"] },
    });
    equal(msHr.art.poseId, "homerun");

    const msHit = gameIssue(G, {
      result: baseResult(true),
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 1, hr: 0 },
      facts: { milestones: ["通算1000安打"] },
    });
    equal(msHit.art.poseId, "batting");

    const noApp = gameIssue(G, {
      result: baseResult(true),
      heroLine: { ...blankLine(), pa: 0, ab: 0 },
      facts: {},
    });
    equal(noApp.art.kind, "mascot");
    equal(noApp.art.teamId, p.teamId);

    const GP = newCareer("paper-art-pitch", PITCHER_HERO);
    const pp = heroOf(GP);
    const pitchWin = gameIssue(GP, {
      result: { home: pp.teamId, away: (pp.teamId + 1) % 12, homeScore: 3, awayScore: 0, innings: 9, tie: false, line: [[], []], hits: [0, 0], errors: [0, 0] },
      heroLine: { g: 1, out: 27, h: 3, r: 0, so: 11, bb: 1, w: 1, l: 0, sv: 0 },
      facts: { pitched: true, shutout: true, k10: true },
    });
    equal(pitchWin.art.kind, "game");
    equal(pitchWin.art.poseId, "pitching");
    equal(pitchWin.art.expr, undefined);

    const pitchLoss = gameIssue(GP, {
      result: { home: pp.teamId, away: (pp.teamId + 1) % 12, homeScore: 1, awayScore: 6, innings: 9, tie: false, line: [[], []], hits: [0, 0], errors: [0, 0] },
      heroLine: { g: 1, out: 12, h: 8, r: 6, so: 2, bb: 2, w: 0, l: 1, sv: 0 },
      facts: { pitched: true },
    });
    equal(pitchLoss.art.kind, "game");
    equal(pitchLoss.art.poseId, "pitching");
    equal(pitchLoss.art.expr, "sad");

    for (const iss of [walkoffHr, walkoffHit, multiHr, threeHits, msHr, msHit, noApp, pitchWin, pitchLoss]) {
      const json = JSON.stringify(iss.art);
      ok(json.length <= 120, `art が大きすぎる: ${json}`);
      ok(!json.includes("<svg"), "art に SVG 文字列が含まれている");
    }
  },

  "weeklyIssue・captainIssue・mountainCampIssueが各種できごとのartを正しく決める": () => {
    const G = newCareer("paper-art-weekly", HERO);
    const p = heroOf(G);
    const otherTeam = (p.teamId + 1) % 12;

    // 1. 日本一（自球団 / 他球団）
    const postEnd = phaseWeek("postseason", -1);
    const fallStart = phaseWeek("fallCamp", 0);
    G.L.post = { done: true, champion: p.teamId };
    const myChamp = weeklyIssue(G, { week: postEnd, news: [] });
    equal(myChamp.art.kind, "champion");
    equal(myChamp.art.teamId, p.teamId);

    G.L.post = { done: true, champion: otherTeam };
    const otherChamp = weeklyIssue(G, { week: postEnd, news: [] });
    equal(otherChamp.art.kind, "mascot");
    equal(otherChamp.art.teamId, otherTeam);
    G.L.post = null;

    // 2. タイトル
    const titleIss = weeklyIssue(G, { week: fallStart, news: [{ type: "title", text: "首位打者を獲得！" }] });
    equal(titleIss.art.id, "allStar");
    equal(titleIss.art.poseId, "suit");

    // 3. 移籍
    const tradeIss = weeklyIssue(G, { week: phaseWeek("seasonFirst", 4), news: [], paperTrade: { from: p.teamId, to: otherTeam } });
    equal(tradeIss.art.id, "draft");
    equal(tradeIss.art.poseId, "suit");
    equal(tradeIss.art.teamId, otherTeam);

    // 4. 国際大会（代表選出・優勝 / 選出外）
    const intlW = phaseWeek(CONFIG.intl.phaseId, CONFIG.intl.weekInPhase);
    const intlSel = weeklyIssue(G, {
      week: intlW,
      news: [],
      intl: { heroSelected: true, placement: "champion", wins: 5, losses: 0, ties: 0 },
    });
    equal(intlSel.art.id, "intlStadium");
    equal(intlSel.art.variant, "final");
    equal(intlSel.art.poseId, "nationalTeam");

    const intlOut = weeklyIssue(G, {
      week: intlW,
      news: [],
      intl: { heroSelected: false, placement: "semi", wins: 3, losses: 1, ties: 0 },
    });
    equal(intlOut.art.id, "intlStadium");
    equal(intlOut.art.variant, "group");
    equal(intlOut.art.poseId, undefined);

    // 5. 覚醒
    const awakenIss = weeklyIssue(G, { week: phaseWeek("seasonFirst", 7), news: [{ type: "awaken", text: "覚醒！ 急に伸びた" }] });
    equal(awakenIss.art.id, "allStar");
    equal(awakenIss.art.poseId, "awaken");

    // 6. キャプテン（weeklyIssue & captainIssue）
    const capOn = weeklyIssue(G, { week: phaseWeek("springCamp", -1), news: [{ type: "captain", action: "appointed" }] });
    equal(capOn.art.id, "managerRoom");
    equal(capOn.art.poseId, "captain");

    const capOff = captainIssue(G, { action: "removed", nextName: "高橋" });
    equal(capOff.art.id, "managerRoom");
    equal(capOff.art.actor, "managerSad");

    // 7. スキャンダル
    const scandalIss = weeklyIssue(G, { week: phaseWeek("interleague", 0), news: [{ type: "scandal", text: "週刊誌に「深夜の密会」が載った" }] });
    equal(scandalIss.art.id, "tabloidCover");

    // 8. 昇格・ケガ・二軍降格
    const upIss = weeklyIssue(G, { week: phaseWeek("seasonFirst", 1), status: { from: "farm", to: "bench", reason: "一軍昇格！" }, news: [] });
    equal(upIss.art.kind, "game");
    equal(upIss.art.poseId, "batting");

    const injIss = weeklyIssue(G, { week: phaseWeek("seasonFirst", 2), news: [{ type: "injury", text: "右肩痛（3週）" }] });
    equal(injIss.art.id, "clinic");
    equal(injIss.art.poseId, "down");
    equal(injIss.art.expr, "injured");

    const downIss = weeklyIssue(G, { week: phaseWeek("seasonFirst", 3), status: { from: "bench", to: "farm", reason: "二軍へ" }, news: [] });
    equal(downIss.art.id, "farmField");
    equal(downIss.art.expr, "sad");

    // 9. ライバル対決
    const asW = phaseWeek("allStar", 0);
    const rivalHr = weeklyIssue(G, { week: asW, news: [{ type: "rival", big: "hr", text: "一発" }] });
    equal(rivalHr.art.kind, "game");
    equal(rivalHr.art.poseId, "homerun");

    // 10. オールスター / 契約更改 / 球団話題
    const asIss = weeklyIssue(G, { week: asW, news: [{ type: "allStar", text: "選ばれた" }] });
    equal(asIss.art.id, "allStar");
    equal(asIss.art.actor, "heroMascotWave");

    const conIss = weeklyIssue(G, { week: phaseWeek("fallCamp", -1), news: [{ type: "contract", text: "契約更改の時期" }] });
    equal(conIss.art.id, "officeRoom");
    equal(conIss.art.poseId, "suit");

    const normIss = weeklyIssue(G, { week: phaseWeek("seasonFirst", 0), news: [] });
    equal(normIss.art.kind, "mascot");
    equal(normIss.art.id, "allStar");

    // 11. 秘境の特訓
    const mcOk = mountainCampIssue(G, { accepted: true, success: true, reward: "skill", skillLabel: "神の選球眼" });
    equal(mcOk.art.id, "mountainCamp");
    equal(mcOk.art.variant, "success");

    const mcInj = mountainCampIssue(G, { accepted: true, success: false, penalty: "injury", weeks: 3 });
    equal(mcInj.art.id, "mountainCamp");
    equal(mcInj.art.variant, "fail");
    equal(mcInj.art.poseId, "down");
    equal(mcInj.art.expr, "injured");

    const mcFail = mountainCampIssue(G, { accepted: true, success: false, penalty: "ability", name: "ミート" });
    equal(mcFail.art.id, "mountainCamp");
    equal(mcFail.art.variant, "fail");
    equal(mcFail.art.expr, "sad");
  },

  "過去の号でartが保持され、移籍・ケガ後も当時の球団と表情で描画される": () => {
    const G = newCareer("paper-art-archive", HERO);
    const p = heroOf(G);
    const origTeam = p.teamId;
    const newTeam = (origTeam + 3) % 12;

    G.week = 10;
    const oldIss = gameIssue(G, {
      result: { home: origTeam, away: (origTeam + 1) % 12, homeScore: 5, awayScore: 3, innings: 9, tie: false, line: [[], []], hits: [0, 0], errors: [0, 0] },
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 3, hr: 2, rbi: 4 },
      facts: {},
    });
    const oldHtmlBefore = paperArtView(oldIss, p, { asString: true });

    // 季節をまたいでアーカイブ・セーブ復元
    archiveSeason(G);
    const H = deserialize(serialize(G));
    const list = issueList(H);
    equal(list.length, 1);
    equal(list[0].art.teamId, origTeam);
    equal(list[0].art.poseId, "homerun");

    // 主人公が別球団へ移籍しケガ中になっても、過去の号は同じ teamId・同じ挿絵で描かれる
    const hp = heroOf(H);
    hp.teamId = newTeam;
    hp.life.injury = { name: "肉離れ", weeks: 2 };
    const archivedOpts = paperArtSceneOpts(list[0], hp);
    equal(archivedOpts.teamId, origTeam);
    equal(archivedOpts.pose.teamId, origTeam);
    equal(archivedOpts.pose.injured, false);

    const oldHtmlAfter = paperArtView(list[0], hp, { asString: true });
    ok(oldHtmlAfter.includes('class="scene-stage paper-art"'));
    equal(oldHtmlBefore.length > 0 && oldHtmlAfter.length > 0, true);
  },

  "古い号でartがないときはnullを返し、新聞画面でも落ちずに挿絵なしで描く": () => {
    const G = newCareer("paper-art-legacy", HERO);
    const p = heroOf(G);
    const legacyIssue = {
      id: 1,
      kind: "weekly",
      year: 1,
      week: 10,
      pr: 9,
      head: "旧セーブ 見出し",
      sub: "artなし",
      body: ["本文1行目", "本文2行目"],
      box: { today: null, season: "10試合 打率.250 0本 2打点" },
    };

    equal(paperArtSceneOpts(legacyIssue, p), null);
    equal(paperArtView(legacyIssue, p), null);
    equal(paperArtView(null, p), null);
    equal(paperArtView({ ...legacyIssue, art: null }, p), null);

    G.paper = { seq: 1, issues: [legacyIssue], archive: [] };
    withMockDom(({ findAll }) => {
      const app = { S: { G, settings: { speed: "normal" } }, go: () => {} };
      const res = newsScreen(app, { view: "front" });
      const paperEl = res.body.find((n) => n?.classList?.contains("paper"));
      ok(paperEl, "古い号でも .paper が描画されるべき");
      const artEls = findAll(paperEl, (n) => n.classList?.contains("paper-art"));
      equal(artEls.length, 0, "art なしの号に .paper-art が出てはいけない");
      const mascotEls = findAll(paperEl, (n) => n.classList?.contains("paper-mascot"));
      equal(mascotEls.length, 1, "すみのマスコットは維持されるべき");

      // art ありの号では .paper-head の直後に .paper-art があり、.paper-mascot は .paper-box 内にある
      G.paper.issues = [];
      const newIss = weeklyIssue(G, { week: 10, news: [] });
      const resNew = newsScreen(app, { view: "front", issue: newIss.id });
      const paperNew = resNew.body.find((n) => n?.classList?.contains("paper"));
      const headIdx = paperNew.childNodes.findIndex((n) => n.classList?.contains("paper-head"));
      const artIdx = paperNew.childNodes.findIndex((n) => n.classList?.contains("paper-art"));
      const subIdx = paperNew.childNodes.findIndex((n) => n.classList?.contains("paper-sub"));
      const boxEl = paperNew.childNodes.find((n) => n.classList?.contains("paper-box"));
      ok(headIdx >= 0 && artIdx === headIdx + 1 && subIdx === artIdx + 1, "挿絵は .paper-head の直下・.paper-sub の前に置かれるべき");
      ok(findAll(boxEl, (n) => n.classList?.contains("paper-mascot")).length === 1, "すみのマスコットは .paper-box 内で衝突しないべき");
    });
  },

  "全art種別と実在データ等のmascot欠損時でも16:9 SVGが安全に生成され球団名が入らない": () => {
    const G = newCareer("paper-art-render", HERO);
    const p = heroOf(G);
    const lastW = weeksPerYear() - 1;
    const samples = [
      { id: 1, year: 1, week: phaseWeek("seasonFirst", 0), art: { kind: "game", id: "allStar", poseId: "homerun", teamId: 0 } },
      { id: 2, year: 1, week: phaseWeek("seasonFirst", 0), art: { kind: "game", id: "allStar", poseId: "batting", teamId: 1 } },
      { id: 3, year: 1, week: phaseWeek("seasonFirst", 0), art: { kind: "game", id: "allStar", poseId: "pitching", teamId: 2, expr: "sad" } },
      { id: 4, year: 1, week: phaseWeek("seasonFirst", 0), art: { kind: "mascot", id: "allStar", teamId: 3 } },
      { id: 5, year: 1, week: phaseWeek("postseason", -1), art: { kind: "champion", id: "allStar", teamId: 4 } },
      { id: 6, year: 1, week: phaseWeek("seasonFirst", 1), art: { kind: "scene", id: "clinic", poseId: "down", teamId: 5, expr: "injured" } },
      { id: 7, year: 1, week: phaseWeek("springCamp", 0), art: { kind: "scene", id: "managerRoom", poseId: "captain", teamId: 6 } },
      { id: 8, year: 1, week: lastW, art: { kind: "scene", id: "mountainCamp", variant: "success", teamId: 7 } },
      { id: 9, year: 2, week: phaseWeek(CONFIG.intl.phaseId, CONFIG.intl.weekInPhase), art: { kind: "scene", id: "intlStadium", variant: "final", poseId: "nationalTeam", teamId: 8 } },
      { id: 10, year: 1, week: phaseWeek("fallCamp", -1), art: { kind: "scene", id: "officeRoom", poseId: "suit", teamId: 9 } },
      { id: 11, year: 1, week: phaseWeek("interleague", 0), art: { kind: "scene", id: "tabloidCover", teamId: 10 } },
      { id: 12, year: 1, week: phaseWeek("allStar", 0), art: { kind: "scene", id: "allStar", teamId: 11, actor: "heroMascotWave" } },
      { id: 13, year: 1, week: phaseWeek("seasonSecond", 2), art: { kind: "scene", id: "chapel", teamId: 0 } },
      { id: 14, year: 5, week: lastW, art: { kind: "scene", id: "retireCeremony", variant: "batter", teamId: 0 } },
    ];
    for (const iss of samples) {
      const html = paperArtView(iss, p, { asString: true, fast: true });
      ok(html.includes('class="scene-stage fast paper-art"'), `号 ${iss.id} のクラスが不正`);
      ok(html.includes('viewBox="0 0 640 360"'), `号 ${iss.id} に 16:9 SVG がない`);
      for (const teamCfg of CONFIG.teams) {
        ok(!html.includes(teamCfg.city) && !html.includes(teamCfg.nickname), `SVG に球団名(${teamCfg.nickname})が含まれている`);
      }
    }

    // mascot 欠損時（実在データ等）でも落ちずに描ける
    const noMascotCfg = { teams: [{ id: 3, color: "#123456", ink: "#ffffff", letter: "X" }] };
    const noMascotHtml = paperArtView(samples[3], p, { asString: true, cfg: noMascotCfg });
    ok(noMascotHtml.includes('viewBox="0 0 640 360"'));
    ok(!noMascotHtml.includes("is-mascot"));
  },

  "style.cssに新聞1面挿絵用の.scene-stage.paper-artスタイルがある": () => {
    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    ok(css.includes(".scene-stage.paper-art"), "css/style.css に .scene-stage.paper-art がない");
  },

  "新聞1面のchapel挿絵で配偶者ありのとき主人公左・相手右の両方が花嫁/礼装ポーズになる": () => {
    const G = newCareer("paper-chapel-bride", HERO);
    const p = heroOf(G);
    p.life.spouse = { name: "佐藤 花", kind: "announcer", year: 2 };
    const iss = { id: 99, year: 2, week: 20, art: { kind: "scene", id: "chapel", variant: "normal", teamId: p.teamId } };
    const opts = paperArtSceneOpts(iss, p);
    ok(Array.isArray(opts.pose) && opts.pose.length === 2, "配偶者ありchapelのposeが2人配列でない");
    equal(opts.pose[0].pos, "left");
    equal(opts.pose[1].pos, "right");
    equal(opts.pose[1].poseId, "wedding");

    const html = paperArtView(iss, p, { asString: true, fast: true });
    ok(html.includes("pos-left is-pose") && html.includes("pos-right is-pose"), "新聞1面chapelで両者がポーズ表示になっていない");
    ok(!html.includes("is-face"), "新聞1面chapelに顔アイコンが残っている");
  },
};
