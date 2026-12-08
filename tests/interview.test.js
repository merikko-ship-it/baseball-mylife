import { CONFIG } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, nextGame, finishWeek } from "../src/core/career.js";
import { runWeeks } from "../src/core/batch.js";
import { serialize, deserialize, fromSaveObject, toSaveObject } from "../src/core/save.js";
import { gameIssue, weeklyIssue, attachInterviewQuote } from "../src/core/newspaper.js";
import {
  TONE_IDS,
  SCENE_TEXTS,
  Q2_PROMPTS,
  Q2_ANSWERS,
  SIGNATURE_ANSWERS,
  ensureInterview,
  interviewCharacter,
  detectHeroScene,
  pickInterview,
  answerInterview,
  autoAnswerInterview,
} from "../src/core/hero/interview.js";
import { interviewScreen } from "../src/ui/screens/interview.js";
import { homeScreen } from "../src/ui/screens/home.js";
import { statsScreen } from "../src/ui/screens/tabs.js";
import { renderPlayerCardContent } from "../src/ui/peek.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1", teamId: 0 };
const SEASON_WEEK = phaseWeek("seasonFirst", 1);

function makeWinGame(p, overrides = {}) {
  const opp = (p.teamId + 1) % CONFIG.teams.length;
  return {
    kind: "league",
    level: "active",
    result: {
      home: p.teamId,
      away: opp,
      homeScore: 5,
      awayScore: 2,
      tie: false,
      innings: 9,
      walkoff: false,
    },
    heroLine: { pa: 4, ab: 4, h: 1, d: 0, t: 0, hr: 0, rbi: 1, bb: 0, so: 0 },
    facts: { goAhead: true },
    ...overrides,
  };
}

export const tests = {
  "文章：場面6種以上・2問目は各調子5つ以上・決めぜりふ各3つで禁止語がない": () => {
    const sceneKeys = Object.keys(SCENE_TEXTS);
    ok(sceneKeys.length >= 6, `場面が足りない: ${sceneKeys.length}`);
    for (const k of sceneKeys) {
      ok(SCENE_TEXTS[k].prompts.length >= 1, `${k} の質問がない`);
      for (const t of TONE_IDS) {
        ok(SCENE_TEXTS[k].answers[t].length >= 1, `${k}.${t} の答えがない`);
      }
    }
    ok(Q2_PROMPTS.length >= 3, "2問目の質問が少ない");
    for (const t of TONE_IDS) {
      ok(Q2_ANSWERS[t].length >= 5, `2問目 ${t} が5つ未満: ${Q2_ANSWERS[t].length}`);
      equal(SIGNATURE_ANSWERS[t].length, 3, `決めぜりふ ${t} が3つでない`);
    }
    const allText = JSON.stringify({ SCENE_TEXTS, Q2_PROMPTS, Q2_ANSWERS, SIGNATURE_ANSWERS, chars: CONFIG.interview.characters });
    ok(!allText.includes("スロット") && !allText.includes("虹"), "禁止語が含まれている");
  },

  "発生条件：一軍で勝ってヒーローのときだけ起きる。負け・引き分け・平凡試合では起きず乱数を消費しない": () => {
    const G = newCareer("iv-cond", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "starter";
    const beforeRng = JSON.stringify(G.rng.getState());

    // 負け試合
    const lose = makeWinGame(p, {
      result: { home: p.teamId, away: 1, homeScore: 1, awayScore: 4, tie: false, innings: 9, walkoff: false },
      facts: { walkoff: false, goAhead: false },
      heroLine: { pa: 4, ab: 4, h: 3, hr: 1, rbi: 1 },
    });
    equal(pickInterview(G, [lose]), null);
    equal(JSON.stringify(G.rng.getState()), beforeRng, "対象外で rng を消費した");

    // 引き分け
    const tie = makeWinGame(p, {
      result: { home: p.teamId, away: 1, homeScore: 3, awayScore: 3, tie: true, innings: 12, walkoff: false },
      heroLine: { pa: 4, ab: 4, h: 3, hr: 1, rbi: 2 },
      facts: {},
    });
    equal(pickInterview(G, [tie]), null);

    // 勝ち試合でもヒーロー活躍なし（1安打のみ）
    const quiet = makeWinGame(p, {
      heroLine: { pa: 4, ab: 4, h: 1, hr: 0, rbi: 0 },
      facts: { walkoff: false, goAhead: false, firstHit: false, firstHr: false, milestones: [] },
    });
    equal(pickInterview(G, [quiet]), null);
    equal(JSON.stringify(G.rng.getState()), beforeRng, "平凡試合で rng を消費した");

    // 勝ち試合＆本塁打なら起きる
    const hrWin = makeWinGame(p, {
      heroLine: { pa: 4, ab: 4, h: 1, hr: 1, rbi: 2 },
      facts: {},
    });
    const iv = pickInterview(G, [hrWin]);
    ok(iv && iv.sceneId === "homerun", "本塁打勝利で起きない");
    equal(iv.questions.length, 2);
    equal(iv.questions[0].choices.length, 3);
    equal(iv.questions[1].choices.length, 3);
  },

  "発生条件：1週1回、いちばん大きい試合が選ばれる。二軍・オープン戦・PS・ASでは起きない": () => {
    const G = newCareer("iv-week", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "starter";

    // 二軍・オープン戦・PS・AS は起きない
    equal(pickInterview(G, [makeWinGame(p, { level: "farm" })]), null);
    equal(pickInterview(G, [makeWinGame(p, { kind: "exhibition", level: "ex" })]), null);
    equal(pickInterview(G, [makeWinGame(p, { kind: "postseason", level: "post" })]), null);
    equal(pickInterview(G, [makeWinGame(p, { kind: "allStar", level: "allStar" })]), null);

    // 同じ週に本塁打とサヨナラがあればサヨナラ1回だけ選ばれる
    const hrGame = makeWinGame(p, { heroLine: { pa: 4, ab: 4, h: 1, hr: 1, rbi: 1 }, facts: {} });
    const walkoffGame = makeWinGame(p, {
      result: { home: p.teamId, away: 2, homeScore: 4, awayScore: 3, tie: false, innings: 9, walkoff: true },
      heroLine: { pa: 4, ab: 4, h: 2, hr: 0, rbi: 2 },
      facts: { walkoff: true, walkoffHr: false },
    });
    const iv = pickInterview(G, [hrGame, walkoffGame]);
    ok(iv && iv.sceneId === "walkoff", `最大試合が選ばれていない: ${iv && iv.sceneId}`);

    // 投手の完封と野手の決勝打の優先度確認
    const detWalkoff = detectHeroScene(p, walkoffGame);
    const detHr = detectHeroScene(p, hrGame);
    ok(detWalkoff.priority > detHr.priority);
  },

  "効果：謙虚・熱血・お調子者でファン・やる気・信頼・イメージが変わる": () => {
    const G1 = newCareer("iv-eff1", HERO);
    const p1 = heroOf(G1);
    p1.life.fans = 1000;
    p1.life.image = 60; // ファン倍率 = 0.5 + 60/120 = 1.0
    p1.life.motivation = 50;
    p1.life.trust = 50;
    const rHumble = answerInterview(p1, { tone: "humble", baseFans: 1000 });
    equal(rHumble.fansDelta, 1000);
    equal(rHumble.motivationDelta, 5);
    equal(rHumble.trustDelta, 1);
    equal(rHumble.imageDelta, 1);
    equal(p1.life.trust, 51);
    equal(p1.life.image, 61);

    const G2 = newCareer("iv-eff2", HERO);
    const p2 = heroOf(G2);
    p2.life.fans = 1000;
    p2.life.image = 60;
    p2.life.motivation = 50;
    p2.life.trust = 50;
    const rHot = answerInterview(p2, { tone: "hot", baseFans: 1000 });
    equal(rHot.fansDelta, 1200);
    equal(rHot.motivationDelta, 10);
    equal(rHot.trustDelta, 0);
    equal(rHot.imageDelta, 0);

    const G3 = newCareer("iv-eff3", HERO);
    const p3 = heroOf(G3);
    p3.life.fans = 1000;
    p3.life.image = 60;
    p3.life.motivation = 50;
    p3.life.trust = 50;
    const rFunny = answerInterview(p3, { tone: "funny", baseFans: 1000 });
    equal(rFunny.fansDelta, 1500);
    equal(rFunny.motivationDelta, 5);
    equal(rFunny.trustDelta, 0);
    equal(rFunny.imageDelta, -1);
    equal(p3.life.image, 59);
  },

  "キャラ化：5回でキャラになり、2問目に決めぜりふ(ファン×2)が出る。お調子者キャラ時はイメージが下がらない": () => {
    const G = newCareer("iv-char", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "starter";
    p.life.image = 60;

    for (let i = 0; i < 4; i++) {
      answerInterview(p, { tone: "funny", baseFans: 500 });
      equal(interviewCharacter(p), null, `${i + 1}回目でまだキャラにならない`);
    }
    const fifth = answerInterview(p, { tone: "funny", baseFans: 500 });
    ok(fifth.charUnlocked && fifth.charUnlocked.id === "funny", "5回目でキャラにならない");
    const ch = interviewCharacter(p);
    equal(ch.id, "funny");
    equal(ch.name, CONFIG.interview.characters.funny.name);

    // キャラ成立後は「お調子者」を選んでもイメージが下がらない
    const imgBefore = p.life.image;
    const afterCharFunny = answerInterview(p, { tone: "funny", baseFans: 500 });
    equal(afterCharFunny.imageDelta, 0, "お調子者キャラ成立後にイメージが下がった");
    equal(p.life.image, imgBefore);

    // 2問目に4つ目の選択肢（決めぜりふ）が出る
    const iv = pickInterview(G, [makeWinGame(p)]);
    equal(iv.questions[1].choices.length, 4, "決めぜりふの4択目が出ない");
    const sigChoice = iv.questions[1].choices[3];
    ok(sigChoice.isSignature && sigChoice.tone === "signature");

    p.life.image = 60;
    const fansBefore = p.life.fans;
    const sigRes = answerInterview(p, {
      interview: iv,
      q1: iv.questions[0].choices[0],
      q2: sigChoice,
    });
    ok(sigRes.isSignature);
    equal(p.life.fans - fansBefore, Math.round(iv.baseFans * CONFIG.interview.signatureFansMul));
  },

  "新聞：試合の号と週末号にインタビューの一言が載る": () => {
    const G = newCareer("iv-news", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "starter";
    G.week = SEASON_WEEK;

    const g = makeWinGame(p, {
      heroLine: { pa: 4, ab: 4, h: 2, hr: 1, rbi: 2 },
      facts: { goAhead: true },
    });
    const gIss = gameIssue(G, g);
    g.issueId = gIss.id;
    const iv = pickInterview(G, [g]);
    const wIss = weeklyIssue(G, { week: G.week, news: [] });
    iv.weeklyIssueId = wIss.id;

    const quote = "応援のおかげで最高の結果が出ました！";
    attachInterviewQuote(G, iv, quote);

    ok(gIss.body.some((t) => t.includes(`「${quote}」`)), "gameIssue 本文に一言が入っていない");
    ok(wIss.sub.includes(`「${quote}」`) || wIss.body.some((t) => t.includes(`「${quote}」`)), "weeklyIssue に一言が入っていない");
  },

  "おまかせ・一括：runWeeks で自動回答され止まらず、キャラがあればキャラ調子・なければ謙虚を選ぶ": () => {
    // 1) キャラなし → 謙虚を自動選択
    const G = newCareer("iv-batch", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "core";
    p.ab.contact = 95;
    p.ab.power = 95;
    G.week = SEASON_WEEK;

    const res = runWeeks(G, { action: "rest" }, 6);
    ok(res.weeks.length >= 1);
    const ivWeek = res.weeks.find((s) => s.rep?.interview);
    if (ivWeek) {
      ok(ivWeek.rep.interview.answered && ivWeek.rep.interview.auto, "一括で自動回答されていない");
      equal(ivWeek.rep.interview.result.tone1, "humble");
      ok(p.life.interview.count >= 1);
      ok(ivWeek.news.some((n) => n.type === "interview"), "新聞・お知らせにインタビュー記録がない");
    }

    // 2) 熱血キャラあり + ヒーロー試合を直接確認
    const G2 = newCareer("iv-batch-hot", HERO);
    const p2 = heroOf(G2);
    p2.level = "active";
    p2.life.status = "core";
    p2.life.interview = { humble: 0, hot: 5, funny: 0, count: 5, lastTone: "hot" };
    G2.week = SEASON_WEEK;
    startWeek(G2, { action: "rest" });
    while (nextGame(G2));
    // テスト用に1試合だけ確実な勝ちヒーロー試合を差し込んで finishWeek の autoInterview を検証
    G2.ws.games = [makeWinGame(p2)];
    const gIss = gameIssue(G2, G2.ws.games[0]);
    G2.ws.games[0].issueId = gIss.id;
    const sum = finishWeek(G2, CONFIG, { autoInterview: true });
    ok(sum.rep.interview && sum.rep.interview.answered && sum.rep.interview.auto);
    equal(sum.rep.interview.result.tone1, "hot");
    equal(sum.rep.interview.result.tone2, "hot");
    ok(gIss.body.some((t) => t.includes("「")), "自動回答の一言が新聞に載っていない");
  },

  "古いセーブ互換：life.interview がないセーブを読んでも rng を消費せず補完される": () => {
    const G = newCareer("iv-save", HERO);
    const p = heroOf(G);
    const raw = toSaveObject(G);
    delete raw.L.players[raw.heroId].life.interview;
    const rngBefore = JSON.stringify(raw.rng);

    const restored = fromSaveObject(raw);
    equal(JSON.stringify(restored.rng.getState()), rngBefore, "migrate で rng を消費した");
    const rp = heroOf(restored);
    ok(rp.life.interview && rp.life.interview.count === 0, "life.interview が補完されていない");
    equal(interviewCharacter(rp), null);

    // 補完後にそのまま回答・往復セーブできる
    answerInterview(rp, { tone: "humble", baseFans: 800 });
    const round = deserialize(serialize(restored));
    equal(heroOf(round).life.interview.count, 1);
    equal(heroOf(round).life.interview.humble, 1);
  },

  "UI：インタビュー画面の2問選択〜結果表示〜週のまとめ遷移、およびホーム・選手カード・能力画面にキャラ名が出る": async () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;

    class MockNode {
      constructor() { this.childNodes = []; this.parentNode = null; }
      append(...nodes) {
        for (const n of nodes) {
          if (n == null || n === false) continue;
          const node = n instanceof MockNode ? n : new MockText(String(n));
          node.parentNode = this;
          this.childNodes.push(node);
        }
      }
      replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
      get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
    }
    class MockText extends MockNode {
      constructor(t) { super(); this._t = t; }
      get textContent() { return this._t; }
    }
    class MockEl extends MockNode {
      constructor(tag) {
        super();
        this.tagName = String(tag).toUpperCase();
        this.attrs = {};
        this.className = "";
        this.innerHTML = "";
        this.listeners = new Map();
      }
      setAttribute(k, v) { this.attrs[k] = String(v); if (k === "class") this.className = String(v); }
      getAttribute(k) { return this.attrs[k] ?? null; }
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(fn);
      }
      click() {
        const s = this.listeners.get("click");
        if (s) for (const fn of [...s]) return fn({ target: this });
      }
      findAll(pred, out = []) {
        if (pred(this)) out.push(this);
        for (const c of this.childNodes) if (c instanceof MockEl) c.findAll(pred, out);
        return out;
      }
    }

    globalThis.Node = MockNode;
    globalThis.document = {
      body: new MockEl("body"),
      createElement: (tag) => new MockEl(tag),
      createTextNode: (t) => new MockText(t),
      querySelector: () => null,
      querySelectorAll: () => [],
    };

    try {
      const G = newCareer("iv-ui", HERO);
      const p = heroOf(G);
      p.level = "active";
      p.life.status = "starter";
      G.week = SEASON_WEEK;
      const g = makeWinGame(p);
      const gIss = gameIssue(G, g);
      g.issueId = gIss.id;
      const iv = pickInterview(G, [g]);
      const wIss = weeklyIssue(G, { week: G.week, news: [] });
      iv.weeklyIssueId = wIss.id;

      const nav = [];
      let refreshed = 0;
      const app = {
        S: {
          G,
          settings: { speed: "fast", gameMode: "auto", sound: false },
          flow: {
            summary: { year: G.L.year, week: G.week, rep: { interview: iv }, trust: { delta: 0, reasons: [] }, news: [] },
            interviewState: { step: 0, q1: null, q2: null, res: null },
          },
        },
        go(screen, params) { nav.push({ screen, params }); },
        refresh() { refreshed++; },
        save: async () => {},
      };

      // 1問目
      let view = interviewScreen(app);
      let root = new MockEl("div");
      root.append(...view.body);
      ok(root.textContent.includes("1 / 2"), "1問目表示がない");
      const q1Btns = root.findAll((el) => el.tagName === "BUTTON" && el.className.split(" ").includes("interview-choice"));
      equal(q1Btns.length, 3);
      await q1Btns[0].click(); // 謙虚
      equal(app.S.flow.interviewState.step, 1);

      // 2問目
      view = interviewScreen(app);
      root = new MockEl("div");
      root.append(...view.body);
      ok(root.textContent.includes("2 / 2"), "2問目表示がない");
      const q2Btns = root.findAll((el) => el.tagName === "BUTTON" && el.className.split(" ").includes("interview-choice"));
      equal(q2Btns.length, 3);
      await q2Btns[0].click(); // 謙虚
      equal(app.S.flow.interviewState.step, 2);
      ok(iv.answered);

      // 結果画面（一行効果・週のまとめへボタン）
      view = interviewScreen(app);
      root = new MockEl("div");
      root.append(...view.body);
      ok(root.textContent.includes("ファン +"), `効果の一行がない: ${root.textContent}`);
      const nextBtn = root.findAll((el) => el.tagName === "BUTTON").find((b) => b.textContent.includes("週のまとめへ"));
      ok(nextBtn, "週のまとめへボタンがない");
      nextBtn.click();
      ok(nav.some((x) => x.screen === "summary"), "週のまとめへ遷移しない");
      ok(refreshed >= 2);

      // キャラ成立後のホーム・選手カード・能力画面表示
      p.life.interview = { humble: 5, hot: 0, funny: 0, count: 5, lastTone: "humble" };
      const charName = CONFIG.interview.characters.humble.name;

      const homeView = homeScreen(app);
      const homeRoot = new MockEl("div");
      homeRoot.append(...homeView.body);
      ok(homeRoot.textContent.includes(charName), "ホーム画面にキャラ名が出ていない");

      const peekCard = renderPlayerCardContent(G, p);
      const peekRoot = new MockEl("div");
      peekRoot.append(peekCard.title, ...peekCard.body);
      ok(peekRoot.textContent.includes(charName), "選手カードにキャラ名が出ていない");

      const statsView = statsScreen(app, { view: "skills", sub: "pot" });
      const statsRoot = new MockEl("div");
      statsRoot.append(...statsView.body);
      ok(statsRoot.textContent.includes(charName), "能力画面にキャラ名が出ていない");
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },
};
