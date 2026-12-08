import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, nextGame, finishWeek } from "../src/core/career.js";
import { createLeague, playDay, closeRegularSeason, teamPlayers } from "../src/core/league/season.js";
import { applyRosterPack, clearRosterPack } from "../src/core/roster.js";
import { serialize, deserialize, fromSaveObject } from "../src/core/save.js";
import { hasKeyItem, buildTrophyShelf } from "../src/core/hero/items.js";
import { pickInterview, SCENE_TEXTS } from "../src/core/hero/interview.js";
import { weeklyIssue } from "../src/core/newspaper.js";
import {
  RECORD_DEFS,
  initRecords,
  ensureRecords,
  checkStreakRecord,
  checkSeasonRecords,
  heroChallenges,
  weeklyHeroRecords,
  formatRecordValue,
} from "../src/core/league/records.js";
import { homeScreen } from "../src/ui/screens/home.js";
import { statsScreen } from "../src/ui/screens/tabs.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1", teamId: 0 };
const PITCHER = { name: "佐藤 花", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 0, gender: "female" };

function makeDummyRosterPack() {
  const leagues = [
    { id: 0, name: "特別東リーグ", short: "特別東" },
    { id: 1, name: "特別西リーグ", short: "特別西" },
  ];
  const teams = Array.from({ length: 12 }, (_, id) => ({
    id,
    league: id < 6 ? 0 : 1,
    city: `架空都市${id}`,
    nickname: `テスト団${id}`,
    color: "#1f4a72",
    ink: "#ffffff",
  }));
  const players = [];
  const positions = CONFIG.positions;
  for (let t = 0; t < 12; t++) {
    for (let i = 0; i < 13; i++) {
      players.push({
        teamId: t,
        name: `ロスター野手${t}-${i}`,
        role: "f",
        pos: positions[i % positions.length],
        age: 25,
        throws: "R",
        bats: "R",
        ab: { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60 },
      });
    }
    for (let i = 0; i < 12; i++) {
      players.push({
        teamId: t,
        name: `ロスター投手${t}-${i}`,
        role: "p",
        pos: "投手",
        age: 26,
        throws: "R",
        bats: "R",
        ab: { velocity: 60, control: 60, stamina: 65, breaking: 60, mental: 60 },
      });
    }
  }
  return { format: "yml-roster", version: 1, label: "テスト用ロスター", leagues, teams, players };
}

function makeDomMocks() {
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
  return { MockNode, MockText, MockEl };
}

export const tests = {
  "はじめの記録：15項目すべてに架空の初期記録が入り、実在データ読込時も架空のまま": () => {
    const L = createLeague(Rng.fromSeed("rec-init-1"));
    ok(L.records && typeof L.records === "object", "L.records が作られていない");
    for (const def of RECORD_DEFS) {
      const r = L.records[def.id];
      ok(r, `${def.id} が欠けている`);
      equal(r.value, CONFIG.records.initial[def.id], `${def.id} の初期値が config と一致しない`);
      ok(typeof r.holder === "string" && r.holder.includes(" "), `${def.id} の持ち主名が不正: ${r.holder}`);
      ok(r.teamId >= 0 && r.teamId < 12, `${def.id} の球団IDが範囲外`);
      equal(r.year, null, `${def.id} の初期年が null でない`);
      equal(r.heroId, undefined, "初期記録に heroId がついている");
    }

    // 実在データ（ロスターパック）読込時もはじめの記録は架空のまま
    const pack = makeDummyRosterPack();
    try {
      applyRosterPack(pack);
      const L2 = createLeague(Rng.fromSeed("rec-init-roster"));
      for (const def of RECORD_DEFS) {
        const r = L2.records[def.id];
        ok(!String(r.holder).startsWith("ロスター"), `ロスターの選手名が初期記録に混ざった: ${r.holder}`);
        equal(r.year, null);
        equal(r.value, CONFIG.records.initial[def.id]);
      }
    } finally {
      clearRosterPack();
    }
  },

  "架空の選手が破ると書きかわる（シーズン打撃・投手・規定・連続・通算）": () => {
    const L = createLeague(Rng.fromSeed("rec-npc-break"));
    L.year = 3;
    L.day = 143;

    const npcF = Object.values(L.players).find((x) => x.role === "f" && !x.hero);
    const npcLowPa = Object.values(L.players).find((x) => x.role === "f" && x !== npcF && !x.hero);
    const npcP = Object.values(L.players).find((x) => x.role === "p" && !x.hero);

    // 規定打席未満の超打率は記録更新にならない
    npcLowPa.s.pa = 100;
    npcLowPa.s.ab = 100;
    npcLowPa.s.h = 90;

    // 規定打席到達の高打率と本塁打
    npcF.s.pa = 500;
    npcF.s.ab = 450;
    npcF.s.h = Math.max(L.records.seasonH.value + 5, 220);
    npcF.s.hr = L.records.seasonHr.value + 3;
    npcF.s.rbi = L.records.seasonRbi.value + 10;
    npcF.c.hr = L.records.careerHr.value + 5;

    // 投手の規定投球回＆防御率・勝利・セーブ
    npcP.s.out = 500;
    npcP.s.er = 10; // ERA 0.54
    npcP.s.w = L.records.seasonW.value + 2;
    npcP.s.sv = L.records.seasonSv.value + 2;

    // 連続記録
    const streakRes = checkStreakRecord(L, "hitStreak", npcF, L.records.hitStreak.value + 4);
    ok(streakRes && L.records.hitStreak.holder === npcF.name);

    const broken = checkSeasonRecords(L);
    ok(broken.some((b) => b.id === "seasonHr"), "シーズン本塁打が書きかわっていない");
    ok(broken.some((b) => b.id === "seasonAvg"), "規定打席以上の打率が書きかわっていない");
    equal(L.records.seasonAvg.holder, npcF.name, "規定未満の選手が打率記録を取ってしまった");
    equal(L.records.seasonHr.holder, npcF.name);
    equal(L.records.seasonHr.year, 3);
    equal(L.records.seasonEra.holder, npcP.name);
    equal(L.records.seasonW.holder, npcP.name);
    equal(L.records.careerHr.holder, npcF.name);
  },

  "主人公の挑戦中判定（半分以降ペース95%以上・連続60%以上）とホーム／記録タブ描画": () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const { MockNode, MockText, MockEl } = makeDomMocks();
    globalThis.Node = MockNode;
    globalThis.document = {
      body: new MockEl("body"),
      createElement: (tag) => new MockEl(tag),
      createTextNode: (t) => new MockText(t),
      querySelector: () => null,
      querySelectorAll: () => [],
    };

    try {
      const G = newCareer("rec-chal-ui", HERO);
      const p = heroOf(G);
      p.level = "active";
      p.life.status = "core";
      G.week = phaseWeek("seasonSecond", 8);

      // 半分未満はシーズン記録挑戦に出ない
      G.L.day = 60;
      p.s.hr = 35;
      equal(heroChallenges(G.L, p).filter((c) => c.group === "seasonBat").length, 0);

      // 残り12試合（131日目）で本塁打ペース95%以上
      G.L.day = 131;
      const targetHr = G.L.records.seasonHr.value;
      p.s.hr = targetHr - 5;
      // 連続安打も60%以上にする
      const targetHitStreak = G.L.records.hitStreak.value;
      G.L.streaks.hit[p.id] = Math.ceil(targetHitStreak * 0.65);

      const chals = heroChallenges(G.L, p);
      const hrCh = chals.find((c) => c.id === "seasonHr");
      const hsCh = chals.find((c) => c.id === "hitStreak");
      ok(hrCh, "シーズン後半ペース95%以上でシーズン本塁打が挑戦中にならない");
      ok(hrCh.homeLine.includes("🏆 記録に挑戦中：シーズン本塁打 あと5本"), `文言が違う: ${hrCh.homeLine}`);
      ok(hrCh.homeLine.includes(`残り12試合`), `残り試合がない: ${hrCh.homeLine}`);
      ok(hsCh, "連続記録60%以上で挑戦中にならない");

      // ホーム画面に1行バナーが出て、タップすると成績 › 記録タブへ飛ぶ
      const nav = [];
      const app = {
        S: { G, settings: { speed: "fast", gameMode: "auto", sound: false }, welcomeDismissed: G.seed },
        go(screen, params) { nav.push({ screen, params }); },
        refresh() {},
        save: async () => {},
      };
      const hv = homeScreen(app);
      const hRoot = new MockEl("div");
      hRoot.append(...hv.body);
      const banner = hRoot.findAll((el) => el.tagName === "BUTTON" && el.className.includes("record-challenge-banner"))[0];
      ok(banner, "ホーム画面に記録挑戦バナーがない");
      ok(banner.textContent.includes("🏆 記録に挑戦中："));
      banner.click();
      ok(nav.some((n) => n.screen === "stats" && n.params?.view === "records"), "バナーから記録タブへ遷移しない");

      // 主人公が1つ記録を持っている状態で成績 › 記録タブを描画
      G.L.records.seasonSb = { value: 99, holder: p.name, teamId: p.teamId, year: 1, heroId: p.id };
      const sv = statsScreen(app, { view: "records" });
      const sRoot = new MockEl("div");
      sRoot.append(...sv.body);
      ok(sRoot.textContent.includes("📖 記録"), "記録タブがない");
      ok(sRoot.textContent.includes("シーズン記録（打者）"), "打者グループがない");
      ok(sRoot.textContent.includes("シーズン記録（投手）"), "投手グループがない");
      ok(sRoot.textContent.includes("連続記録"), "連続記録グループがない");
      ok(sRoot.textContent.includes("通算記録"), "通算記録グループがない");
      ok(sRoot.textContent.includes("歴代"), "初期記録の「歴代」表示がない");
      ok(sRoot.textContent.includes("🔥 挑戦中"), "挑戦中マークがない");
      const heroRow = sRoot.findAll((el) => el.tagName === "TR" && el.className.includes("record-hero"))[0];
      ok(heroRow, "主人公の記録行に record-hero クラスがない");
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },

  "記録を破った週：記録の本更新・ファン/やる気増加・記念品・新聞1面・ヒーローインタビュー記録達成場面": () => {
    const G = newCareer("rec-break-week", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "core";
    p.life.motivation = 50;
    const fansBefore = p.life.fans;

    G.week = phaseWeek("seasonSecond", 10);
    G.L.day = 135;
    const oldTarget = G.L.records.seasonHr.value;
    p.s.hr = oldTarget + 1;

    // 同じ週にヒーロー勝利試合を模擬し、finishWeek相当の流れを通す
    startWeek(G, { action: "rest" });
    G.ws.gamesLeft = 0;
    const opp = (p.teamId + 1) % CONFIG.teams.length;
    G.ws.games = [{
      kind: "league",
      level: "active",
      day: 134,
      result: { home: p.teamId, away: opp, homeScore: 4, awayScore: 1, tie: false, innings: 9, walkoff: false },
      heroLine: { pa: 4, ab: 4, h: 2, hr: 1, rbi: 2 },
      facts: { goAhead: true },
    }];

    const sum = finishWeek(G);
    equal(G.L.records.seasonHr.value, oldTarget + 1, "記録の本の値が更新されていない");
    equal(G.L.records.seasonHr.heroId, p.id, "heroId が入っていない");
    ok(p.life.fans > fansBefore, "ファンが増えていない");
    ok(p.life.motivation > 50, "やる気が上がっていない");
    ok(hasKeyItem(p, "recordBall"), "大切な持ち物「記録のボール」が渡されていない");

    const shelf = buildTrophyShelf(p);
    ok(shelf.items.some((x) => x.kind === "record" && x.label.includes("シーズン本塁打")), "記念品の棚に記録のボールが並ばない");

    const iss = [...(G.paper?.issues || []), ...(G.paper?.archive || [])].find((x) => x.id === sum.issue);
    ok(iss && iss.pr === 1 && iss.head.includes("新記録"), `破った週の新聞が1面になっていない: ${iss?.head} (pr=${iss?.pr})`);

    ok(sum.rep.interview && sum.rep.interview.sceneId === "recordBreak" && sum.rep.interview.sceneLabel === "記録達成",
      `インタビューが記録達成になっていない: ${sum.rep.interview?.sceneId} / ${sum.rep.interview?.sceneLabel}`);

    // その週にヒーローインタビュー対象がない（負け試合のみ）場合は記録達成インタビューを捏造しない
    const G2 = newCareer("rec-break-no-iv", PITCHER);
    const p2 = heroOf(G2);
    p2.level = "active";
    p2.life.status = "core";
    G2.week = phaseWeek("seasonSecond", 10);
    G2.L.day = 135;
    p2.s.so = G2.L.records.seasonSo.value + 1;
    const noIv = pickInterview(G2, [{
      kind: "league", level: "active",
      result: { home: p2.teamId, away: 1, homeScore: 1, awayScore: 5, tie: false, innings: 9, walkoff: false },
      heroLine: { g: 1, w: 0, l: 1, sv: 0, r: 5, out: 18, so: 10 },
      facts: { pitched: true, k10: true },
    }], CONFIG, { recordBreaks: [{ id: "seasonSo" }] });
    equal(noIv, null, "ヒーロー試合がない週にインタビューが出てしまった");
  },

  "新聞：挑戦開始・あと少し・並んだ・惜しくも届かず（連続途切れ＆シーズン終了）と禁止語チェック": () => {
    const G = newCareer("rec-paper-stages", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "core";
    G.week = phaseWeek("seasonSecond", 8);
    G.L.day = 120;

    // 1. 挑戦開始
    const hrTarget = G.L.records.seasonHr.value;
    p.s.hr = Math.ceil((hrTarget * 0.95 * 120) / 143) + 1;
    if (hrTarget - p.s.hr <= CONFIG.records.challenge.near.seasonHr) p.s.hr = hrTarget - 5;
    const rStart = weeklyHeroRecords(G);
    ok(rStart.events.some((e) => e.kind === "start"), "start イベントが出ない");
    const issStart = weeklyIssue(G, { week: G.week, news: rStart.news, recordEvents: rStart.events });
    ok(issStart.head.includes("挑戦"), `開始見出しが不正: ${issStart.head}`);

    // 2. あと少し
    p.s.hr = hrTarget - 2;
    const rNear = weeklyHeroRecords(G);
    ok(rNear.events.some((e) => e.kind === "near"), "near イベントが出ない");
    const issNear = weeklyIssue(G, { week: G.week, news: rNear.news, recordEvents: rNear.events });
    ok(issNear.head.includes("秒読み"), `あと少し見出しが不正: ${issNear.head}`);

    // 3. 並んだ
    p.s.hr = hrTarget;
    const rTied = weeklyHeroRecords(G);
    ok(rTied.events.some((e) => e.kind === "tied"), "tied イベントが出ない");
    const issTied = weeklyIssue(G, { week: G.week, news: rTied.news, recordEvents: rTied.events });
    ok(issTied.head.includes("並ぶ") && issTied.pr === 2, `並んだ見出しが不正: ${issTied.head}`);

    // 4. 届かず終了（シーズン終了）
    const rMiss = weeklyHeroRecords(G, CONFIG, { seasonClosed: true });
    ok(rMiss.events.some((e) => e.kind === "missed"), "シーズン終了時の missed が出ない");
    const issMiss = weeklyIssue(G, { week: G.week, news: rMiss.news, recordEvents: rMiss.events });
    ok(issMiss.head.includes("惜しくも届かず"), `未達見出しが不正: ${issMiss.head}`);

    // 禁止語と性別限定語のチェック
    const allTxt = JSON.stringify({
      recordBreak: SCENE_TEXTS.recordBreak,
      issues: [issStart, issNear, issTied, issMiss],
    });
    ok(!allTxt.includes("スロット") && !allTxt.includes("虹"), "禁止語が含まれている");
    ok(!allTxt.includes("男") && !allTxt.includes("僕") && !allTxt.includes("ぼく") && !allTxt.includes("俺"), "性別限定の表現がある");
  },

  "古いセーブ互換：L.records が欠けたセーブを読んでも rng を消費せず補完される": () => {
    const G = newCareer("rec-migrate", HERO);
    const raw = JSON.parse(serialize(G));
    delete raw.L.records;
    delete raw.L.streaks;
    delete raw.L.players[raw.heroId].life.records;
    const rngBefore = JSON.stringify(raw.rng);

    const restored = fromSaveObject(raw);
    equal(JSON.stringify(restored.rng.getState()), rngBefore, "migrate で rng を消費した");
    ok(restored.L.records && restored.L.records.seasonHr.value === CONFIG.records.initial.seasonHr, "L.records が補完されていない");
    ok(restored.L.streaks && typeof restored.L.streaks.hit === "object", "L.streaks が補完されていない");
    ok(heroOf(restored).life.records, "hero.life.records が補完されていない");

    // 往復セーブしても壊れない
    const round = deserialize(serialize(restored));
    equal(round.L.records.seasonHr.value, CONFIG.records.initial.seasonHr);
  },

  "試合の計算と乱数の進行が変わらない": () => {
    const rng = Rng.fromSeed("rec-match-invariant");
    const L = createLeague(rng);
    const beforeDay1 = JSON.stringify(rng.getState());
    for (let d = 0; d < 5; d++) playDay(L, rng, { farm: false });
    const after5 = JSON.stringify(rng.getState());
    ok(beforeDay1 !== after5);
    // 同じ日に ensureRecords / heroChallenges / weeklyHeroRecords 相当を呼んでも rng は変わらない
    ensureRecords(L);
    const p = Object.values(L.players)[0];
    heroChallenges(L, p);
    equal(JSON.stringify(rng.getState()), after5, "記録関数がリーグの rng を消費した");
  },
};
