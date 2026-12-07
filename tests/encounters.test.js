import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf } from "../src/core/career.js";
import {
  resolveEncounterProfile,
  activeEncounterCount,
  newEncountersInYear,
  pendingEncounter,
  buildEncounterConversation,
  weeklyEncounters,
  answerEncounter,
  expireEncounterPending,
} from "../src/core/hero/encounters.js";
import { personSvg } from "../src/ui/people.js";
import { createChatDialog } from "../src/ui/screens/encounter.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "架空 健太", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const FORBIDDEN_WORDS = ["医者", "手術", "薬", "クリニック", "博士"];

function assertNoForbiddenWords(text) {
  for (const w of FORBIDDEN_WORDS) {
    ok(!String(text).includes(w), `禁則語「${w}」が含まれている: ${text}`);
  }
}

/** テスト用の人物データ（良い版・悪い版の両方を持つ役どころ） */
function makeBrokerDef(id = "testBroker", opts = {}) {
  return {
    id,
    roleLabel: "投資の相談役",
    meetName: "知人の紹介人",
    face: { kind: "mob", variant: "suit" },
    badChance: opts.badChance ?? 0.25,
    meetPhases: ["seasonFirst", "interleague", "seasonSecond"],
    meetChance: opts.meetChance ?? 1,
    chatChance: opts.chatChance ?? 1,
    maxChats: 1,
    offerPhases: ["offseason"],
    offerChance: 1,
    minChatsForMain: 1,
    goodMissChance: opts.goodMissChance ?? 0,
    stages: {
      meet: {
        scene: { sceneId: "farmField", time: "evening" },
        lines: [
          { side: "npc", expression: "normal", text: "「はじめまして、{meetName}です。」" },
          { side: "npc", expression: "smile", text: "「お金の相談にも乗れますよ。」" },
        ],
        clueBad: { side: "npc", expression: "normal", text: "「書類はあとでまとめてで構いません。」" },
        clueGood: { side: "npc", expression: "normal", text: "「必ず契約書をお渡ししますので。」" },
        choices: [
          { id: "polite", label: "名刺を受け取る", regardDelta: 2, speech: "「よろしくお願いします。」", reply: [{ side: "npc", text: "「ではまた連絡します。」" }] },
          { id: "blunt", label: "軽く会釈だけする", regardDelta: 0, speech: "「どうも。」", reply: [{ side: "npc", text: "「お忙しいようですね。」" }] },
        ],
      },
      chats: [
        {
          scene: { sceneId: "officeRoom", time: "day" },
          lines: [
            { side: "npc", expression: "smile", text: "「{name}と申します。調子はいかがですか。」" },
          ],
          earlyGain: { text: "小さな手土産をもらった（やる気 +2）", effect: { motivation: 2 } },
          choices: [
            { id: "talk", label: "近況を話す", regardDelta: 1, speech: "「順調です。」", reply: [{ side: "npc", text: "「それは何よりです。」" }] },
            { id: "short", label: "手短に済ませる", regardDelta: 0, speech: "「まあまあです。」", reply: [{ side: "npc", text: "「無理なさらず。」" }] },
          ],
        },
      ],
      main: {
        scene: { sceneId: "officeRoom", time: "day" },
        lines: [
          { side: "npc", expression: "smile", text: "「いい話があります。100万円預けてみませんか？」" },
        ],
        clueBad: { side: "npc", expression: "serious", text: "「今日中に決めていただければ特例にします。」" },
        clueGood: { side: "npc", expression: "normal", text: "「じっくり考えてからで大丈夫ですよ。」" },
        choices: [
          { id: "accept", label: "預けてみる", speech: "「お任せします。」" },
          { id: "decline", label: "きっぱり断る", decline: true, speech: "「今回は遠慮します。」" },
        ],
        goodSuccess: {
          effect: { money: 200 },
          reply: [{ side: "npc", expression: "smile", text: "「順調に利益が出ましたよ。」" }],
          newsText: "{name}の助言で貯金が増えた",
        },
        goodMiss: {
          effect: { money: -20 },
          reply: [{ side: "npc", expression: "sad", text: "「すみません、今回は少し目減りしました…」" }],
          newsText: "{name}の話はうまくいかなかった",
        },
        badResult: {
          effect: { money: -150 },
          reply: [{ side: "npc", expression: "angry", text: "「契約条項どおり、手数料をいただきますよ。」" }],
          newsText: "{name}のうまい話に乗って損をした",
        },
        declineResult: {
          reply: [{ side: "npc", expression: "normal", text: "「そうですか。残念ですが引き下がります。」" }],
          newsText: "{name}の話を断り、被害を防いだ",
        },
      },
    },
  };
}

function createChatMockDom() {
  class MockNode {}
  class El extends MockNode {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase();
      this.className = "";
      this.hidden = false;
      this.disabled = false;
      this.children = [];
      this.listeners = new Map();
      this.attrs = {};
      this.scrollTop = 0;
      this.scrollHeight = 100;
      this._text = "";
    }
    set textContent(v) {
      this._text = String(v ?? "");
      this.children = [];
    }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent ?? "").join("");
    }
    set innerHTML(v) { this._html = String(v ?? ""); }
    get innerHTML() { return this._html || ""; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    remove() { this.removed = true; }
    replaceChildren(...items) {
      this.children = [];
      this.append(...items);
    }
    append(...items) {
      for (const it of items) {
        if (it == null) continue;
        this.children.push(typeof it === "string" ? { textContent: it } : it);
      }
    }
    click() {
      if (this.onclick) this.onclick();
      for (const fn of this.listeners.get("click") || []) fn();
    }
  }
  const body = new El("body");
  return {
    MockNode,
    doc: {
      body,
      createElement: (tag) => new El(tag),
      createTextNode: (t) => ({ textContent: String(t) }),
      querySelector: () => null,
    },
  };
}

function withDom(fn) {
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const mock = createChatMockDom();
  globalThis.document = mock.doc;
  globalThis.Node = mock.MockNode;
  const restore = () => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevNode === undefined) delete globalThis.Node;
    else globalThis.Node = prevNode;
  };
  try {
    const out = fn();
    if (out && typeof out.finally === "function") return out.finally(restore);
    restore();
    return out;
  } catch (e) {
    restore();
    throw e;
  }
}

export const tests = {
  "テスト用人物データで 出会い→仲良く→本番→結果 が進み、悪い版を見抜いて断れば損ゼロ": () => {
    const broker = makeBrokerDef("testBroker", { badChance: 0.25 });
    const defs = [broker];

    // 良い版になるシードと悪い版になるシードを1つずつ探す
    let goodSeed = null;
    let badSeed = null;
    for (let i = 0; i < 60; i++) {
      const s = `broker-seed-${i}`;
      const prof = resolveEncounterProfile(s, broker, CONFIG);
      if (prof.good && !goodSeed) goodSeed = s;
      if (!prof.good && !badSeed) badSeed = s;
      if (goodSeed && badSeed) break;
    }
    ok(goodSeed && badSeed, "良い版と悪い版のシードが見つからない");

    // 1. 良い版：出会い → 仲良く → 本番(受ける) → 利益(+200万)
    const Gg = newCareer(goodSeed, HERO);
    const pg = heroOf(Gg);
    pg.life.money = 300;
    const s0 = phaseWeek("seasonFirst", 0);
    const s2 = phaseWeek("seasonFirst", 2);
    const off0 = phaseWeek("offseason", 0);
    const wMeet = weeklyEncounters(Gg, weekInfo(s0), Rng.fromSeed("m1"), CONFIG, { defs, year: 1, week: s0 });
    equal(wMeet.pending.stage, "meet");
    answerEncounter(Gg, "polite", Rng.fromSeed("a1"), CONFIG, defs);
    equal(pg.life.encounters.testBroker.met, true);
    equal(pg.life.encounters.testBroker.regard, 2);

    const wChat = weeklyEncounters(Gg, weekInfo(s2), Rng.fromSeed("c1"), CONFIG, { defs, year: 1, week: s2 });
    equal(wChat.pending.stage, "chat");
    answerEncounter(Gg, "talk", Rng.fromSeed("a2"), CONFIG, defs);
    equal(pg.life.encounters.testBroker.chats, 1);

    const wMain = weeklyEncounters(Gg, weekInfo(off0), Rng.fromSeed("o1"), CONFIG, { defs, year: 1, week: off0 });
    equal(wMain.pending.stage, "main");
    const rGood = answerEncounter(Gg, "accept", Rng.fromSeed("a3"), CONFIG, defs);
    equal(rGood.outcome.kind, "goodSuccess");
    equal(pg.life.money, 500);
    equal(pg.life.encounters.testBroker.done, true);

    // 2. 悪い版で受けると損(-150万)
    const Gb1 = newCareer(badSeed, HERO);
    const pb1 = heroOf(Gb1);
    pb1.life.money = 300;
    weeklyEncounters(Gb1, weekInfo(s0), Rng.fromSeed("bm1"), CONFIG, { defs, year: 1, week: s0 });
    answerEncounter(Gb1, "polite", Rng.fromSeed("ba1"), CONFIG, defs);
    weeklyEncounters(Gb1, weekInfo(s2), Rng.fromSeed("bc1"), CONFIG, { defs, year: 1, week: s2 });
    answerEncounter(Gb1, "talk", Rng.fromSeed("ba2"), CONFIG, defs);
    const mBefore = pb1.life.money;
    weeklyEncounters(Gb1, weekInfo(off0), Rng.fromSeed("bo1"), CONFIG, { defs, year: 1, week: off0 });
    const rBad = answerEncounter(Gb1, "accept", Rng.fromSeed("ba3"), CONFIG, defs);
    equal(rBad.outcome.kind, "badResult");
    equal(pb1.life.money, mBefore - 150);

    // 3. 悪い版を見抜いて断れば損ゼロ
    const Gb2 = newCareer(badSeed, HERO);
    const pb2 = heroOf(Gb2);
    pb2.life.money = 300;
    weeklyEncounters(Gb2, weekInfo(s0), Rng.fromSeed("bm2"), CONFIG, { defs, year: 1, week: s0 });
    answerEncounter(Gb2, "blunt", Rng.fromSeed("ba4"), CONFIG, defs);
    weeklyEncounters(Gb2, weekInfo(s2), Rng.fromSeed("bc2"), CONFIG, { defs, year: 1, week: s2 });
    answerEncounter(Gb2, "short", Rng.fromSeed("ba5"), CONFIG, defs);
    const mSafe = pb2.life.money;
    weeklyEncounters(Gb2, weekInfo(off0), Rng.fromSeed("bo2"), CONFIG, { defs, year: 1, week: off0 });
    const rDec = answerEncounter(Gb2, "decline", Rng.fromSeed("ba6"), CONFIG, defs);
    equal(rDec.outcome.kind, "declined");
    equal(rDec.outcome.avoidedLoss, true);
    equal(pb2.life.money, mSafe);
    equal(pb2.life.encounters.testBroker.done, true);
  },

  "良い版・悪い版がプレイのseedで決まり（約75%・25%）、seedが違えば名前と顔も変わる": () => {
    const broker = makeBrokerDef("roleA", { badChance: 0.25 });
    let goodCount = 0;
    const names = new Set();
    const faceSeeds = new Set();
    const svgs = new Set();

    const N = 200;
    for (let i = 0; i < N; i++) {
      const seed = `play-seed-${i}`;
      const p1 = resolveEncounterProfile(seed, broker, CONFIG);
      const p2 = resolveEncounterProfile(seed, broker, CONFIG);
      equal(p1.good, p2.good, "同じseedで良い/悪いがぶれた");
      equal(p1.name, p2.name, "同じseedで名前がぶれた");
      equal(p1.face.seed, p2.face.seed, "同じseedで顔シードがぶれた");

      if (p1.good) goodCount++;
      names.add(p1.name);
      faceSeeds.add(p1.face.seed);
      if (i < 20) {
        const svg = personSvg(p1.face.kind, { ...p1.face, size: 48 }).replace(/id="[^"]+"|url\(#[^)]+\)/g, "id_X");
        svgs.add(svg);
      }
    }
    ok(goodCount >= 125 && goodCount <= 175, `良い/悪いの割合が75%/25%から外れた: ${goodCount}/${N}`);
    ok(names.size >= 40, `seedを変えても名前が変わらない: ${names.size}`);
    equal(faceSeeds.size, N, "seedを変えても顔シードが一意でない");
    ok(svgs.size >= 15, `seedを変えても顔SVGが変わらない: ${svgs.size}`);
  },

  "同時に進む物語は2人まで・1年の新規出会いも最大2人までで、1人完了すれば次が始まる": () => {
    const d1 = makeBrokerDef("char1");
    const d2 = makeBrokerDef("char2");
    const d3 = makeBrokerDef("char3");
    const defs = [d1, d2, d3];

    const G = newCareer("enc-limit", HERO);
    const p = heroOf(G);

    const w0 = phaseWeek("seasonFirst", 0);
    const w1 = phaseWeek("seasonFirst", 1);
    const w2 = phaseWeek("seasonFirst", 2);
    const w3 = phaseWeek("seasonFirst", 3);
    const w4 = phaseWeek("seasonFirst", 4);

    // 1人目と出会う
    const r1 = weeklyEncounters(G, weekInfo(w0), Rng.fromSeed("l1"), CONFIG, { defs, year: 1, week: w0 });
    equal(r1.pending.id, "char1");
    answerEncounter(G, "polite", Rng.fromSeed("la1"), CONFIG, defs);
    equal(activeEncounterCount(p), 1);
    equal(newEncountersInYear(p, 1), 1);

    // 2人目と出会う（char1 は chats:0 なので同じ週番号でなければ meet チェックに進み、char2 と出会う）
    // char1 の chat を先に済ませてから char2 と出会う
    weeklyEncounters(G, weekInfo(w1), Rng.fromSeed("l1c"), CONFIG, { defs, year: 1, week: w1 });
    answerEncounter(G, "talk", Rng.fromSeed("la1c"), CONFIG, defs);

    const r2 = weeklyEncounters(G, weekInfo(w2), Rng.fromSeed("l2"), CONFIG, { defs, year: 1, week: w2 });
    equal(r2.pending.id, "char2");
    answerEncounter(G, "polite", Rng.fromSeed("la2"), CONFIG, defs);
    equal(activeEncounterCount(p), 2);
    equal(newEncountersInYear(p, 1), 2);

    // char2 の chat を済ませる
    weeklyEncounters(G, weekInfo(w3), Rng.fromSeed("l2c"), CONFIG, { defs, year: 1, week: w3 });
    answerEncounter(G, "talk", Rng.fromSeed("la2c"), CONFIG, defs);

    // 3人目は同時進行2人上限＆年2人上限のため始まらない
    const r3 = weeklyEncounters(G, weekInfo(w4), Rng.fromSeed("l3"), CONFIG, { defs, year: 1, week: w4 });
    equal(r3.pending, null);
    equal(activeEncounterCount(p), 2);

    // オフで1人目を完了（done: true）にする
    const off0d = phaseWeek("offseason", 0);
    weeklyEncounters(G, weekInfo(off0d), Rng.fromSeed("l1m"), CONFIG, { defs, year: 1, week: off0d });
    answerEncounter(G, "decline", Rng.fromSeed("la1m"), CONFIG, defs);
    equal(activeEncounterCount(p), 1);

    // 翌年（year: 2）なら年上限もリセットされ、同時進行1人なので3人目と出会える
    const rNext = weeklyEncounters(G, weekInfo(w0), Rng.fromSeed("l3-y2"), CONFIG, { defs, year: 2, week: w0 });
    equal(rNext.pending.id, "char3");

    // 期限切れ処理で encounterPending が安全に消える
    const expNews = expireEncounterPending(p, CONFIG, defs);
    equal(pendingEncounter(p), null);
    equal(expNews.length, 0);
  },

  "LINE風共通会話部品(createChatDialog)が1つずつ表示・タップ送り・まとめて表示・選択返答まで動く": () => {
    return withDom(async () => {
      const G = newCareer("chat-ui", HERO);
      const p = heroOf(G);
      let chose = null;
      let doneCount = 0;

      const dlg = createChatDialog({
        title: "テスト会話",
        speakerName: "相談役",
        face: { kind: "mob", seed: "chat-seed", variant: "suit" },
        scene: { sceneId: "farmField", time: "evening" },
        player: p,
        lines: [
          { side: "note", text: "練習場の外れで声をかけられた。" },
          { side: "npc", expression: "normal", text: "「少し話があるんじゃ。」" },
          { side: "npc", expression: "smile", scene: { sceneId: "mountainCamp", variant: "success", time: "day" }, text: "「山へ行くぞ。」" },
        ],
        choices: [
          { id: "yes", label: "はい", speech: "「行きます！」" },
          { id: "no", label: "いいえ", speech: "「遠慮します。」" },
        ],
        fast: false,
        onChoose: async (c) => {
          chose = c.id;
          return {
            speech: c.speech,
            reply: [{ side: "npc", expression: "smile", text: "「よし、決まりじゃ。」" }],
          };
        },
        onDone: () => { doneCount++; },
      });

      // 最初は1吹き出しだけ表示
      equal(dlg.getShownCount(), 1);
      equal(dlg.choicesEl.hidden, true);
      equal(dlg.getPhase(), "intro");

      // チャット領域のクリックで次の吹き出しへ
      dlg.chatEl.click();
      equal(dlg.getShownCount(), 2);
      equal(dlg.choicesEl.hidden, true);

      // まとめて表示で最後まで出し、選択肢が出る（シーンも切り替わる）
      dlg.skipAll();
      equal(dlg.getShownCount(), 3);
      equal(dlg.getPhase(), "choose");
      equal(dlg.choicesEl.hidden, false);

      // 選択肢をクリックすると自分の吹き出し＋返答が出て OK が押せるようになる
      await dlg.pickChoice({ id: "yes", label: "はい", speech: "「行きます！」" });
      equal(chose, "yes");
      equal(dlg.getPhase(), "done");
      equal(dlg.okBtn.hidden, false);

      dlg.okBtn.click();
      equal(doneCount, 1);
    });
  },

  "新規ファイルに禁則語（医者・手術・薬・クリニック・博士）が入っていない": () => {
    const files = [
      "../src/core/encounters/oldMaster.js",
      "../src/core/encounters/index.js",
      "../src/core/hero/encounters.js",
      "../src/ui/screens/encounter.js",
    ];
    for (const f of files) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      assertNoForbiddenWords(src);
    }
  },
};
