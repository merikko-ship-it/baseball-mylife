import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, finishWeek, advanceWeek } from "../src/core/career.js";
import { runWeeks } from "../src/core/batch.js";
import { availableActions } from "../src/core/hero/week.js";
import { checkAchievements } from "../src/core/hero/achievements.js";
import { serialize, deserialize } from "../src/core/save.js";
import { pickInterview, answerInterview } from "../src/core/hero/interview.js";
import { gameIssue } from "../src/core/newspaper.js";
import {
  ensureTeamEvents,
  pendingTeamEvent,
  isAnniversaryYear,
  teamAnniversaryYears,
  canInviteTeamEvent,
  rollTeamEvent,
  answerTeamEvent,
  checkTeamEventProspects,
} from "../src/core/hero/teamEvents.js";
import { teamEventBanner, teamEventTodo, teamEventDialog } from "../src/ui/screens/teamEvent.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 };
const PITCHER = { name: "佐藤 健", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 0 };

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
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
    get children() { return this.childNodes.filter((n) => n instanceof MockEl); }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
    set textContent(v) { this.childNodes = v ? [new MockText(String(v))] : []; }
  }
  class MockText extends MockNode {
    constructor(t) { super(); this._t = t; }
    get textContent() { return this._t; }
    set textContent(v) { this._t = String(v); }
  }
  class MockClassList {
    constructor(el) { this.el = el; }
    _set() { return new Set(String(this.el.className || "").split(/\s+/).filter(Boolean)); }
    add(...cls) { const s = this._set(); cls.forEach((c) => s.add(c)); this.el.className = [...s].join(" "); }
    remove(...cls) { const s = this._set(); cls.forEach((c) => s.delete(c)); this.el.className = [...s].join(" "); }
    contains(c) { return this._set().has(c); }
  }
  class MockEl extends MockNode {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase();
      this.attrs = {};
      this.listeners = {};
      this.className = "";
      this.classList = new MockClassList(this);
      this.dataset = {};
      this.disabled = false;
      this.hidden = false;
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); }
    click() {
      if (this.disabled) return;
      if (typeof this.onclick === "function") this.onclick({ target: this, currentTarget: this });
      for (const fn of this.listeners.click || []) fn({ target: this, currentTarget: this });
    }
    querySelectorAll(sel) {
      const cls = sel.startsWith(".") ? sel.slice(1) : null;
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (cls ? ch.classList.contains(cls) : ch.tagName.toLowerCase() === sel.toLowerCase()) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    set innerHTML(val) { this._html = String(val); }
    get innerHTML() { return this._html || ""; }
  }
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const body = new MockEl("body");
  globalThis.Node = MockNode;
  globalThis.document = {
    body,
    createElement: (tag) => new MockEl(tag),
    createTextNode: (t) => new MockText(t),
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
  };
  return {
    body,
    MockEl,
    restore: () => {
      globalThis.document = prevDoc;
      globalThis.Node = prevNode;
    },
  };
}

function setHeroStatus(G, status, level) {
  const p = heroOf(G);
  p.life.status = status;
  p.level = level;
  return p;
}

export const tests = {
  "呼ばれる条件：ファン感謝デー(一軍)・サイン会(主力)・周年記念(10年ごと)": () => {
    const G = newCareer("te-cond-1", HERO);
    const p = heroOf(G);
    const fanDef = CONFIG.teamEvents.list.find((x) => x.id === "fanDay");
    const autoDef = CONFIG.teamEvents.list.find((x) => x.id === "autograph");
    const annivDef = CONFIG.teamEvents.list.find((x) => x.id === "anniversary");

    // ファン感謝デー：オフ第2週・一軍のみ
    G.week = phaseWeek("offseason", 1, CONFIG);
    setHeroStatus(G, "farm", "farm");
    equal(canInviteTeamEvent(G, fanDef, weekInfo(G.week, CONFIG), CONFIG), false, "二軍はファン感謝デーに呼ばれない");
    setHeroStatus(G, "bench", "active");
    equal(canInviteTeamEvent(G, fanDef, weekInfo(G.week, CONFIG), CONFIG), true, "一軍はファン感謝デーに呼ばれる");
    G.week = phaseWeek("offseason", 0, CONFIG);
    equal(canInviteTeamEvent(G, fanDef, weekInfo(G.week, CONFIG), CONFIG), false, "オフ第1週はファン感謝デーではない");

    // サイン会：シーズン中・主力(core)以上のみ
    G.week = phaseWeek("seasonFirst", 2, CONFIG);
    setHeroStatus(G, "starter", "active");
    equal(canInviteTeamEvent(G, autoDef, weekInfo(G.week, CONFIG), CONFIG), false, "スタメンはサイン会に呼ばれない");
    setHeroStatus(G, "core", "active");
    equal(canInviteTeamEvent(G, autoDef, weekInfo(G.week, CONFIG), CONFIG), true, "主力はサイン会に呼ばれる");

    // 周年記念試合：teamId=0 は base=48 → 3年目が50周年
    equal(teamAnniversaryYears(0, 1, CONFIG), 48);
    equal(isAnniversaryYear(0, 1, CONFIG), false);
    equal(isAnniversaryYear(0, 3, CONFIG), true, "teamId=0 は3年目が50周年");
    G.L.year = 1;
    equal(canInviteTeamEvent(G, annivDef, weekInfo(G.week, CONFIG), CONFIG), false, "周年でない年は呼ばれない");
    G.L.year = 3;
    equal(canInviteTeamEvent(G, annivDef, weekInfo(G.week, CONFIG), CONFIG), true, "周年年は一軍シーズン中に呼ばれる");
    setHeroStatus(G, "farm", "farm");
    equal(canInviteTeamEvent(G, annivDef, weekInfo(G.week, CONFIG), CONFIG), false, "二軍は周年記念試合に呼ばれない");
    ok(p);
  },

  "年の回数の目安：主力選手で100年分回して平均6〜9回": () => {
    const G = newCareer("te-freq-100", HERO);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "core";
    const totalWeeks = weeksPerYear(CONFIG);
    let totalInvited = 0;

    for (let yr = 1; yr <= 100; yr++) {
      G.L.year = yr;
      for (let w = 0; w < totalWeeks; w++) {
        G.week = w;
        const info = weekInfo(w, CONFIG);
        const inv = rollTeamEvent(G, info, CONFIG);
        if (inv) {
          totalInvited++;
          answerTeamEvent(G, { attend: true, showId: "talk" }, CONFIG);
        }
      }
    }
    const avgPerYear = totalInvited / 100;
    ok(avgPerYear >= 6 && avgPerYear <= 9, `100年平均は ${avgPerYear.toFixed(2)} 回（目標 6〜9 回）`);
  },

  "ファン感謝デー：3出し物・親密度・大成功アルバム・性別不問の新聞": () => {
    for (const showId of ["talent", "match", "talk"]) {
      const G = newCareer(`te-fanday-${showId}`, HERO);
      const p = setHeroStatus(G, "starter", "active");
      G.week = phaseWeek("offseason", 1, CONFIG);
      const inv = rollTeamEvent(G, weekInfo(G.week, CONFIG), CONFIG);
      ok(inv && inv.id === "fanDay", `オフ第2週にファン感謝デーが来る (${showId})`);
      equal(inv.shows.length, 3, "出し物が3つある");
      const fansBefore = p.life.fans;
      const imgBefore = p.life.image;
      const res = answerTeamEvent(G, { attend: true, showId }, CONFIG);
      ok(res.attended && res.show.id === showId, "選んだ出し物で参加");
      ok(p.life.fans > fansBefore, "ファンが増える");
      ok(p.life.image > imgBefore, "イメージが上がる");
      ok(res.issue && res.issue.kind === "teamEvent", "ファン感謝デーの小さな新聞記事が作られる");
      for (const m of inv.mates) {
        ok((p.life.mates[m.id] || 0) > 0 || (p.life.mentor?.id === m.id && p.life.mentor.affinity > 0), "チームメイトの親密度が上がる");
      }
    }

    // 大成功を引くシードを探してアルバム記録を確認
    let foundGreat = false;
    for (let i = 0; i < 40; i++) {
      const G = newCareer(`te-fanday-great-${i}`, HERO);
      const p = setHeroStatus(G, "core", "active");
      G.week = phaseWeek("offseason", 1, CONFIG);
      rollTeamEvent(G, weekInfo(G.week, CONFIG), CONFIG);
      const res = answerTeamEvent(G, { attend: true, showId: "talent" }, CONFIG);
      if (res.great) {
        foundGreat = true;
        ok(p.life.album.some((e) => e.kind === "fanDayGreat"), "ファン感謝デー大成功でアルバムに残る");
        break;
      }
    }
    ok(foundGreat, "大成功が発生してアルバム記録を確認できた");
  },

  "サイン会・断る挙動：1回目は変化なし、連続断りで印象が少し下がる": () => {
    const G = newCareer("te-sign-1", HERO);
    const p = setHeroStatus(G, "core", "active");
    G.week = phaseWeek("seasonFirst", 2, CONFIG);
    const te = ensureTeamEvents(p);
    te.pending = { id: "autograph", title: "球団主催のサイン会", year: 1, week: G.week, month: 4, teamId: 0 };

    const f0 = p.life.fans, img0 = p.life.image, fat0 = p.life.fatigue, tr0 = p.life.trust;
    const dec1 = answerTeamEvent(G, { attend: false }, CONFIG);
    equal(dec1.penalized, false, "1回断るだけでは変化なし");
    equal(p.life.fans, f0);
    equal(p.life.image, img0);
    equal(p.life.trust, tr0);
    equal(p.life.fatigue, fat0);

    // 2回目連続で断る
    te.pending = { id: "autograph", title: "球団主催のサイン会", year: 1, week: G.week + 4, month: 5, teamId: 0 };
    const dec2 = answerTeamEvent(G, { attend: false }, CONFIG);
    equal(dec2.penalized, true, "連続で断ると印象が少し下がる");
    ok(p.life.fans < f0 && p.life.image < img0 && p.life.trust < tr0, "ファン・イメージ・信頼度が小さく下がる");

    // 出てリセット＋サイン会効果
    const f1 = p.life.fans, fat1 = p.life.fatigue;
    te.pending = { id: "autograph", title: "球団主催のサイン会", year: 1, week: G.week + 8, month: 6, teamId: 0 };
    const att = answerTeamEvent(G, { attend: true }, CONFIG);
    equal(att.attended, true);
    equal(te.declines, 0, "参加すると連続断り回数が戻る");
    ok(p.life.fans > f1 && p.life.fatigue > fat1, "サイン会に出るとファン＋・疲労＋");
  },

  "少年野球教室・ドラフト再会／病院訪問・寄付相乗り／商店街のお祭り／始球式": () => {
    // 1. 少年野球教室とドラフト再会
    let metSeed = null;
    for (let i = 0; i < 40; i++) {
      const G = newCareer(`te-clinic-${i}`, HERO);
      const p = setHeroStatus(G, "bench", "active");
      const te = ensureTeamEvents(p);
      G.week = phaseWeek("offseason", 4, CONFIG);
      te.pending = { id: "youthClinic", title: "地域の少年野球教室", year: 1, week: G.week, month: 12, teamId: 0 };
      const expBefore = p.life.exp.mnt;
      const imgBefore = p.life.image;
      const res = answerTeamEvent(G, { attend: true }, CONFIG);
      ok(p.life.image > imgBefore && p.life.exp.mnt > expBefore, "野球教室でイメージと心経験点が上がる");
      if (res.prospect) {
        metSeed = i;
        G.L.year = res.prospect.draftYear;
        G.week = phaseWeek("offseason", 0, CONFIG);
        const draftNews = checkTeamEventProspects(G, CONFIG);
        ok(draftNews.length === 1 && draftNews[0].text.includes(res.prospect.name), "数年後のオフにドラフト指名の知らせが出る");
        ok(G.paper.issues.some((iss) => iss.kind === "teamEvent" && iss.head.includes(res.prospect.name)), "ドラフト指名の新聞記事が発行される");
        break;
      }
    }
    ok(metSeed !== null, "将来プロに入る子との出会いが起きる");

    // 2. 病院訪問（寄付ありと相乗り）
    const G1 = newCareer("te-hosp-1", HERO);
    const p1 = setHeroStatus(G1, "bench", "active");
    const G2 = newCareer("te-hosp-1", HERO);
    const p2 = setHeroStatus(G2, "bench", "active");
    p2.life.giving = { donated: 500, clinics: 0, total: 500 };
    const wHosp = phaseWeek("offseason", 5, CONFIG);
    ensureTeamEvents(p1).pending = { id: "hospitalVisit", title: "病院・施設の訪問", year: 1, week: wHosp, month: 12, teamId: 0, hasDonation: false };
    ensureTeamEvents(p2).pending = { id: "hospitalVisit", title: "病院・施設の訪問", year: 1, week: wHosp, month: 12, teamId: 0, hasDonation: true };
    const img1Before = p1.life.image, img2Before = p2.life.image;
    const hRes1 = answerTeamEvent(G1, { attend: true }, CONFIG);
    const hRes2 = answerTeamEvent(G2, { attend: true }, CONFIG);
    ok((p2.life.image - img2Before) > (p1.life.image - img1Before), "寄付ありのほうがイメージの上乗せが大きい");
    ok(hRes2.hasDonation && hRes2.news[0].text.includes("寄付"), "寄付との相乗り文が出る");
    ok(hRes1.attended);

    // 3. 商店街のお祭り（ご当地メシ制覇＋街のかけら）
    const Gf = newCareer("te-fest-1", HERO);
    const pf = setHeroStatus(Gf, "bench", "active");
    Gf.week = phaseWeek("offseason", 6, CONFIG);
    const tef = ensureTeamEvents(pf);
    tef.pending = {
      id: "localFestival",
      title: "北海道の商店街のお祭り",
      year: 1,
      week: Gf.week,
      month: 12,
      teamId: 0,
      prefId: "hokkaido",
      prefName: "北海道",
      gourmet: { id: "hokkaido_g1", name: "札幌みそラーメン" },
      alreadyCleared: false,
    };
    const townBefore = pf.life.shards.town.s;
    const festRes = answerTeamEvent(Gf, { attend: true }, CONFIG);
    ok(pf.life.gourmetCleared.includes("hokkaido_g1"), "本拠地のご当地メシが制覇済みになる");
    ok(pf.life.shards.town.s > townBefore && festRes.gourmetCleared, "街のかけらが増える");

    // 4. 始球式（野手は打席役、投手は捕手役＋会話）
    const Gp = newCareer("te-fp-p", PITCHER);
    setHeroStatus(Gp, "bench", "active");
    Gp.week = phaseWeek("seasonFirst", 3, CONFIG);
    const invP = {
      id: "firstPitch",
      title: "始球式のゲスト",
      year: 1,
      week: Gp.week,
      month: 4,
      teamId: 0,
      guest: CONFIG.teamEvents.guests[0],
      heroRole: "catcher",
    };
    ensureTeamEvents(heroOf(Gp)).pending = invP;
    const fpRes = answerTeamEvent(Gp, { attend: true }, CONFIG);
    ok(Array.isArray(fpRes.dialogue) && fpRes.dialogue.length >= 2, "始球式ゲストとの会話がある");
    ok(fpRes.news[0].text.includes("捕手役"), "投手は捕手役になる");
  },

  "周年記念試合：注目度アップ・ヒーローインタビュー発生・新聞・アルバム": () => {
    const G = newCareer("te-anniv-1", HERO);
    const p = setHeroStatus(G, "starter", "active");
    G.L.year = 3; // teamId=0 は 50周年
    G.week = phaseWeek("seasonFirst", 4, CONFIG);
    const te = ensureTeamEvents(p);
    te.pending = { id: "anniversary", title: "球団創設50周年記念試合", year: 3, week: G.week, month: 5, teamId: 0, annivYears: 50 };
    answerTeamEvent(G, { attend: true }, CONFIG);
    ok(te.anniversaryActive && te.anniversaryActive.years === 50, "周年記念試合フラグがセットされる");

    // 通常の1安打のみの勝ち試合でもインタビュー対象＆大記事になる
    const game = {
      kind: "league",
      level: "active",
      day: 30,
      result: { home: 0, away: 1, homeScore: 3, awayScore: 1, tie: false },
      heroLine: { pa: 4, ab: 4, h: 1, hr: 0, rbi: 0, games: 1 },
      facts: { walkoff: false, goAhead: false, firstHit: false, firstHr: false, milestones: [] },
      anniversary: { years: 50, teamId: 0 },
    };
    const gIss = gameIssue(G, game);
    ok(gIss && gIss.pr <= 3 && gIss.head.includes("50周年"), `周年記念試合の新聞が大きい (pr=${gIss?.pr})`);
    game.issueId = gIss.id;

    const iv = pickInterview(G, [game], CONFIG);
    ok(iv && iv.sceneId === "anniversary" && iv.anniversary?.years === 50, "周年記念試合でヒーローインタビューが発生");
    answerInterview(p, { interview: iv, q1: "hot", q2: "hot", year: 3, week: G.week }, CONFIG);
    ok(p.life.album.some((e) => e.kind === "anniversaryHero"), "周年記念試合のヒーローでアルバムに1枚残る");
  },

  "行動が消えない・おまかせ(batch)・実績2つ": () => {
    // 行動が消えない
    const G = newCareer("te-action-keep", HERO);
    const p = setHeroStatus(G, "core", "active");
    G.week = phaseWeek("offseason", 1, CONFIG);
    const wkBefore = G.week;
    rollTeamEvent(G, weekInfo(G.week, CONFIG), CONFIG);
    answerTeamEvent(G, { attend: true, showId: "match" }, CONFIG);
    equal(G.week, wkBefore, "返事をしても週が進まない");
    equal(G.ws, null, "ws も消費されない");
    const acts = availableActions(p, G.week, CONFIG);
    ok(acts.some((x) => x.ok), "その週の行動をそのまま選べる");
    const sum = advanceWeek(G, { action: "rest" }, CONFIG);
    ok(sum && G.week === wkBefore + 1, "行動を選んで週を進められる");

    // おまかせ（batch.js）：疲労低い→出る、疲労高い→断る
    const Gb1 = newCareer("te-batch-low", HERO);
    setHeroStatus(Gb1, "starter", "active");
    Gb1.week = phaseWeek("offseason", 1, CONFIG);
    heroOf(Gb1).life.fatigue = 10;
    const b1 = runWeeks(Gb1, { action: "rest" }, 1, CONFIG);
    equal(heroOf(Gb1).life.teamEvents.counts.fanDay, 1, "疲労が低ければおまかせでファン感謝デーに出る");
    ok(b1.weeks[0].news.some((n) => n.type === "teamEvent" && n.attended), "ニュースに参加記録");

    const Gb2 = newCareer("te-batch-high", HERO);
    setHeroStatus(Gb2, "starter", "active");
    Gb2.week = phaseWeek("offseason", 1, CONFIG);
    heroOf(Gb2).life.fatigue = 95;
    const b2 = runWeeks(Gb2, { action: "play" }, 1, CONFIG);
    equal(heroOf(Gb2).life.teamEvents.counts.fanDay, 0, "疲労が高ければおまかせで断る");
    ok(b2.weeks[0].news.some((n) => n.type === "teamEvent" && n.attended === false), "ニュースに辞退記録");

    // 実績2つ
    const te = ensureTeamEvents(p);
    te.counts.fanDay = 5;
    te.counts.youthClinic = 6;
    te.counts.hospitalVisit = 4;
    const ach = checkAchievements(G, CONFIG, { year: 2, week: 10 });
    const ids = ach.unlocked.map((u) => u.def.id);
    ok(ids.includes("team_event_fanday_5"), "実績「ファンに愛されて」が解除される");
    ok(ids.includes("team_event_community_10"), "実績「地域の顔」が解除される");
  },

  "古いセーブ互換・禁止語なし・架空選手の数字が変わらない・UIスモーク": () => {
    // 1. 古いセーブ互換
    const G = newCareer("te-save-1", HERO);
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].life.teamEvents;
    const loaded = deserialize(JSON.stringify(raw));
    const lp = heroOf(loaded);
    ok(lp.life.teamEvents && lp.life.teamEvents.counts.fanDay === 0, "teamEvents が欠けた古いセーブを読み込むと補完される");

    // 2. 架空選手の数字が変わらない（イベント抽選と回答前後で G.rng の状態が全く同じ）
    const G1 = newCareer("te-rng-iso", HERO);
    const G2 = newCareer("te-rng-iso", HERO);
    setHeroStatus(G1, "core", "active");
    setHeroStatus(G2, "core", "active");
    G1.week = phaseWeek("offseason", 1, CONFIG);
    G2.week = phaseWeek("offseason", 1, CONFIG);
    const rngStateBefore = JSON.stringify(G1.rng.getState());
    const inv = rollTeamEvent(G1, weekInfo(G1.week, CONFIG), CONFIG);
    ok(inv, "お誘い発生");
    answerTeamEvent(G1, { attend: true, showId: "talk" }, CONFIG);
    equal(JSON.stringify(G1.rng.getState()), rngStateBefore, "球団イベントは G.rng を消費しない");

    // 両方同じ行動で週を進めても架空選手の成績が一致
    startWeek(G1, { action: "rest" }, CONFIG);
    finishWeek(G1, CONFIG);
    startWeek(G2, { action: "rest" }, CONFIG);
    finishWeek(G2, CONFIG, { autoTeamEvent: false });
    const npc1 = Object.values(G1.L.players).find((x) => !x.hero);
    const npc2 = Object.values(G2.L.players).find((x) => !x.hero);
    equal(JSON.stringify(npc1.s), JSON.stringify(npc2.s), "架空選手の成績が変わらない");

    // 3. 禁止語・性別不問チェック
    const allTexts = [
      ...CONFIG.teamEvents.list.map((d) => d.name),
      ...CONFIG.teamEvents.fanDayShows.map((s) => s.name + s.desc),
      ...CONFIG.teamEvents.guests.map((g) => `${g.title} ${g.name} ${g.lines.catcher.join(" ")} ${g.lines.batter.join(" ")}`),
      ...inv.desc,
    ].join(" ");
    ok(!/スロット|パワプロ|NPB|巨人|阪神|大谷/.test(allTexts), "禁止語や実在固有名詞が含まれない");
    const issue = G1.paper?.issues?.find((x) => x.kind === "teamEvent");
    ok(issue, "新聞記事が作成されている");
    const issueTxt = `${issue.head} ${issue.sub} ${issue.body.join(" ")}`;
    ok(!/彼|彼女|俺|僕|男気|ヒロイン/.test(issueTxt), `新聞記事は性別不問: ${issueTxt}`);

    // 4. UI スモークテスト
    const dom = makeDomMocks();
    try {
      const Gu = newCareer("te-ui-1", HERO);
      const pu = setHeroStatus(Gu, "core", "active");
      Gu.week = phaseWeek("offseason", 1, CONFIG);
      rollTeamEvent(Gu, weekInfo(Gu.week, CONFIG), CONFIG);
      const app = {
        S: { G: Gu, settings: { speed: "fast" }, flow: { summary: { year: 1, week: Gu.week, news: [] } } },
        save: async () => {},
        refresh: () => {},
      };
      const todo = teamEventTodo(app, pu, false);
      equal(todo.length, 1, "ホームのやることボタンが出る");
      const banner = teamEventBanner(app, { summary: app.S.flow.summary });
      ok(banner && banner.textContent.includes("ファン感謝デー"), "週のまとめの案内帯が出る");

      // 球団色カードを使うイベント（サイン会）でもダイアログが描画できる
      teamEventDialog(app, { summary: app.S.flow.summary });
      const overlay = dom.body.querySelector(".overlay");
      ok(overlay, "小窓が開く");
      const opts = overlay.querySelectorAll(".camp-opt");
      equal(opts.length, 4, "ファン感謝デーは出し物3つ＋断るの4択");
      opts[0].click();
      const decideBtn = overlay.querySelectorAll("button").find((b) => b.textContent === "決める");
      ok(decideBtn && !decideBtn.disabled, "選択すると決めるボタンが押せる");
    } finally {
      dom.restore();
    }
  },
};
