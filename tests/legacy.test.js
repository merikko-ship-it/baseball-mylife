import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek, chooseRetire } from "../src/core/career.js";
import { createLeague, playDay } from "../src/core/league/season.js";
import { blankBatting, blankPitching } from "../src/core/league/stats.js";
import { checkAchievements } from "../src/core/hero/achievements.js";
import { addAlbum } from "../src/core/hero/album.js";
import { weeklyHeroRecords, ensureRecords } from "../src/core/league/records.js";
import { judgeManagerChanges, applyHeroManagerChange, managerOf } from "../src/core/league/managers.js";
import { weeklyIssue, managerChangeIssue } from "../src/core/newspaper.js";
import { serialize, deserialize, fromSaveObject } from "../src/core/save.js";
import {
  legacyChildren,
  canStartSecondGen,
  inheritLookFromParent,
  buildLegacyFromRetired,
  sanitizeLegacyForSave,
  pickLegacyDraftTeam,
  compareWithParentAtAge,
  checkLegacyNewsEvents,
  weeklyParentComment,
  buildSecondGenDraftState,
} from "../src/core/hero/legacy.js";
import { retireScreen } from "../src/ui/screens/retire.js";
import { createScreen, draftScreen, revealScreen } from "../src/ui/screens/create.js";
import { statsScreen } from "../src/ui/screens/tabs.js";
import { teamRosterView } from "../src/ui/screens/teamRoster.js";
import { ok, equal } from "./assert.js";

const HERO_BAT = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1", teamId: 2 };
const HERO_PIT = { name: "佐藤 健", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 4 };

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
      this.style = {};
      this.value = "";
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "class") this.className = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); }
    focus() {}
    click() { for (const fn of this.listeners.click || []) fn({ target: this, currentTarget: this }); }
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
  }
  const docEl = new MockEl("html");
  const body = new MockEl("body");
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.Node = MockNode;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.document = {
    documentElement: docEl,
    body,
    createElement: (tag) => new MockEl(tag),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return {
    body,
    MockEl,
    restore() {
      globalThis.document = prevDoc;
      globalThis.Node = prevNode;
      globalThis.requestAnimationFrame = prevRaf;
    },
  };
}

function makeRetiredParent(seed = "legacy-parent-1", opts = {}) {
  const G = newCareer(seed, opts.pitcher ? HERO_PIT : HERO_BAT);
  const p = heroOf(G);
  p.gender = opts.gender || "male";
  p.look.gender = p.gender;
  p.look.skinTone = "warm";
  p.look.hairColor = "darkBrown";
  if (opts.pitcher) {
    p.ab.velocity = 92;
    p.ab.control = 88;
    p.ab.stamina = 70;
    p.ab.breaking = 65;
    p.ab.mental = 60;
    p.skills = { rise: "A", punchout: true, wild: true, monsterK: true, ironBody: true };
    p.history = [
      { year: 1, age: 22, teamId: p.teamId, s: { ...blankPitching(), g: 24, gs: 24, w: 12, l: 5, sv: 0, out: 480, er: 45, so: 150 }, fs: blankPitching() },
      { year: 2, age: 23, teamId: p.teamId, s: { ...blankPitching(), g: 26, gs: 26, w: 16, l: 4, sv: 0, out: 540, er: 42, so: 185 }, fs: blankPitching() },
    ];
    p.c = { ...blankPitching(), g: 50, gs: 50, w: 28, l: 9, sv: 0, out: 1020, er: 87, so: 335 };
    p.titles = [{ year: 2, name: "最多勝" }];
  } else {
    p.ab.power = 93;
    p.ab.contact = 86;
    p.ab.speed = 65;
    p.ab.arm = 62;
    p.ab.fielding = 60;
    p.ab.mental = 64;
    p.skills = { clutch: "A", slugger: true, whiffs: true, cannon: true, hitArtist: true };
    p.history = [
      { year: 1, age: 22, teamId: p.teamId, s: { ...blankBatting(), g: 130, pa: 520, ab: 460, h: 138, hr: 28, rbi: 85, sb: 6 }, fs: blankBatting() },
      { year: 2, age: 23, teamId: p.teamId, s: { ...blankBatting(), g: 140, pa: 560, ab: 495, h: 165, hr: 42, rbi: 112, sb: 8 }, fs: blankBatting() },
    ];
    p.c = { ...blankBatting(), g: 270, pa: 1080, ab: 955, h: 303, hr: 70, rbi: 197, sb: 14 };
    p.titles = [{ year: 2, name: "本塁打王" }, { year: 2, name: "MVP" }];
  }
  p.age = 36;
  p.life.money = 85000;
  p.life.fans = 120000;
  p.life.spouse = { name: "佐藤 美咲", kind: "friend", year: 2 };
  p.life.children = opts.children ?? [{ name: "翔太", year: 3 }];
  for (let i = 1; i <= 30; i++) {
    addAlbum(p, { year: (i % 15) + 1, age: 22 + (i % 15), week: i % 40, kind: "milestone", title: `節目記録${i}`, text: "活躍した" }, CONFIG);
  }
  G.L.year = 15;
  if (opts.holdRecord) {
    ensureRecords(G.L, CONFIG);
    G.L.records.seasonHr = { value: 65, holder: p.name, teamId: p.teamId, year: 2, heroId: p.id };
  }
  chooseRetire(G, "満ち足りて引退", 36);
  return G;
}

export const tests = {
  "子どもがいないと引退画面に二世ボタンが出ず、いると表示され複数子どもも選べる"() {
    const dom = makeDomMocks();
    try {
      const noKidG = makeRetiredParent("leg-nokid", { children: [] });
      equal(canStartSecondGen(noKidG), false, "子どもがいないと二世不可");
      const app1 = { S: { G: noKidG, settings: { speed: "fast" }, params: {} }, go: () => {}, toTitle: () => {} };
      const out1 = retireScreen(app1, { view: "career" });
      const wrap1 = new dom.MockEl("div");
      wrap1.append(...out1.body);
      equal(wrap1.querySelector(".second-gen-btn"), null, "子どもがいないとボタンが出ない");

      const twoKidsG = makeRetiredParent("leg-twokids", { children: [{ name: "陽太", year: 3 }, { name: "結衣", year: 6 }] });
      equal(canStartSecondGen(twoKidsG), true, "子どもがいれば二世可能");
      equal(legacyChildren(twoKidsG).length, 2);
      const calls = [];
      const app2 = {
        S: { G: twoKidsG, settings: { speed: "fast" }, params: {} },
        go: (sc, pr) => calls.push([sc, pr]),
        toTitle: () => {},
      };
      const out2 = retireScreen(app2, { view: "career" });
      const wrap2 = new dom.MockEl("div");
      wrap2.append(...out2.body);
      const btn = wrap2.querySelector(".second-gen-btn");
      ok(btn, "子どもがいれば二世ボタンが出る");
      btn.click();
      const childBtns = dom.body.querySelectorAll(".retire-child-btn");
      equal(childBtns.length, 2, "複数の子どもを選ぶ小窓が出る");
      childBtns[1].click();
      equal(calls[0][0], "create", "子どもを選ぶと選手作成へ進む");
      equal(app2.S.newHero.givenName, "結衣", "選んだ子どもの名前が入る");
      equal(app2.S.newHero.familyName, "山田", "親の苗字が入る");
      ok(app2.S.newHero.legacy, "legacy データが渡される");
    } finally {
      dom.restore();
    }
  },

  "legacyの中身と大きさ：必要項目が揃い数KB以内、アルバム見出し最大24件"() {
    const G = makeRetiredParent("leg-size-1", { holdRecord: true });
    const legacy = buildLegacyFromRetired(G, { child: { name: "翔太", year: 3 } }, CONFIG);
    equal(legacy.generation, 2);
    equal(legacy.parentName, "山田 太郎");
    equal(legacy.parentRole, "f");
    equal(legacy.parentTeamId, 2);
    equal(legacy.parentTitles["本塁打王"], 1);
    equal(legacy.parentCareer.hr, 70);
    equal(legacy.parentByAge[23].hr, 42);
    equal(legacy.parentByAge[23].cumHr, 70);
    equal(legacy.parentByAge[23].avg, Math.round((165 / 495) * 1000) / 1000);
    ok(legacy.parentAlbumTitles.length <= 24 && legacy.parentAlbumTitles.length > 0, `アルバム件数=${legacy.parentAlbumTitles.length}`);
    ok(legacy.inheritedRecords.seasonHr.parentHolder, "親が保持していた記録に parentHolder が付く");

    const savedLegacy = sanitizeLegacyForSave(legacy, CONFIG);
    const byteLen = Buffer.byteLength(JSON.stringify(savedLegacy), "utf8");
    ok(byteLen < 6000, `G.legacy のサイズが数KB以内 (${byteLen} bytes)`);
  },

  "リーグ記録が新しい時代へ引き継がれ、親の記録として表示・更新時にも親の名が出る"() {
    const dom = makeDomMocks();
    try {
      const parentG = makeRetiredParent("leg-rec-parent", { holdRecord: true });
      const draft = buildSecondGenDraftState(parentG, { name: "翔太", year: 3 }, CONFIG);
      const childG = newCareer("leg-rec-child", { ...draft, draftClass: "col1", teamId: 0 }, CONFIG);

      const hrRec = childG.L.records.seasonHr;
      equal(hrRec.value, 65, "親の時代のシーズン本塁打記録が引き継がれる");
      equal(hrRec.holder, "山田 太郎");
      equal(hrRec.parentHolder, true, "親の記録印がある");
      equal(hrRec.year, null);

      const app = { S: { G: childG, settings: { peekHintSeen: true }, params: {} }, go: () => {}, updateSettings: () => {} };
      const st = statsScreen(app, { view: "records" });
      const view = new dom.MockEl("div");
      view.append(...st.body);
      const text = view.textContent;
      ok(text.includes("山田 太郎（親）"), "記録表に親の記録として表示される");
      ok(text.includes("親の時代"), "年の欄に親の時代が出る");

      // 子が親の記録を更新すると「旧記録：山田 太郎（親）」になる
      const cp = heroOf(childG);
      childG.L.phase = "regular";
      childG.L.day = 100;
      cp.s.hr = 66;
      const recRes = weeklyHeroRecords(childG, CONFIG, { seasonClosed: false });
      ok(recRes.news.some((n) => n.text.includes("山田 太郎（親）")), "新記録ニュースに旧記録の親名が出る");
      equal(childG.L.records.seasonHr.heroId, cp.id, "子の記録に塗り替わる");
      equal(childG.L.records.seasonHr.parentHolder, undefined, "子自身の記録では parentHolder が消える");
    } finally {
      dom.restore();
    }
  },

  "能力・特殊能力（同じ役割だけ）・道具・ファン・お金・見た目・ドラフト重み"() {
    const parentG = makeRetiredParent("leg-inh-parent");
    const draft = buildSecondGenDraftState(parentG, { name: "翔太", year: 3 }, CONFIG);
    const parentLook = draft.legacy.parentLook;
    ok(
      draft.look.skinTone === parentLook.skinTone && draft.look.hairColor === parentLook.hairColor,
      "外見の肌色・髪色が親から引き継がれる"
    );

    // 1. 同じ役割（野手 → 野手）：上位能力2つ(power, contact)+3、特殊能力1つ(clutch B か slugger)、minus/super/heroOnly除外
    const baseSame = newCareer("leg-inh-same", { name: "山田 翔太", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 0 }, CONFIG);
    const genSame = newCareer("leg-inh-same", { ...draft, draftClass: "col1", teamId: 0 }, CONFIG);
    const bp = heroOf(baseSame);
    const gp = heroOf(genSame);
    equal(gp.ab.power, bp.ab.power + 3, "上位能力1(power)に +3");
    equal(gp.ab.contact, bp.ab.contact + 3, "上位能力2(contact)に +3");
    equal(gp.ab.speed, bp.ab.speed, "上位2つ以外は変わらない");
    ok(!gp.skills.cannon && !gp.skills.hitArtist && !gp.skills.whiffs, "super・heroOnly・minus は引き継がない");
    ok(genSame.legacy.inherited.skill, "同じ役割なら特殊能力を1つ引き継ぐ");
    if (genSame.legacy.inherited.skill.id === "clutch") {
      equal(gp.skills.clutch, "B", "段階型 A は1段下の B で引き継ぐ");
    } else {
      equal(gp.skills.slugger, true, "plus型はそのまま引き継ぐ");
    }
    equal(gp.life.money, CONFIG.draftClasses.find((d) => d.id === "col1").bonus, "お金は引き継がない");
    equal(gp.life.fans, bp.life.fans + Math.round(120000 * 0.05), "ファンは親の5%を上乗せ");
    ok(Object.values(gp.life.craft.gear).some((g) => g.tier === 1 && g.isGenuine && g.fromParent), "親からの工房道具1段目が1つ付く");

    // 2. 違う役割（野手 → 投手）：能力・特殊能力は引き継がない、道具とファンは引き継ぐ
    const baseDiff = newCareer("leg-inh-diff", { name: "山田 翔太", role: "p", pos: "投手", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 0 }, CONFIG);
    const genDiff = newCareer("leg-inh-diff", { ...draft, role: "p", pos: "投手", type: "fastball", draftClass: "col1", teamId: 0 }, CONFIG);
    const bd = heroOf(baseDiff);
    const gd = heroOf(genDiff);
    for (const k of CONFIG.league.pitcherKeys) {
      equal(gd.ab[k], bd.ab[k], `役割違いでは能力 ${k} を引き継がない`);
    }
    equal(genDiff.legacy.inherited.abilities.length, 0);
    equal(genDiff.legacy.inherited.skill, null, "役割違いでは特殊能力を引き継がない");
    equal(gd.life.fans, bd.life.fans + Math.round(120000 * 0.05), "役割違いでもファン5%は引き継ぐ");
    ok(Object.values(gd.life.craft.gear).some((g) => g.tier === 1 && g.fromParent), "役割違いでも親からの道具はもらえる");

    // 3. ドラフト重み：親の古巣（teamId=2）が他球団より選ばれやすい
    let parentCount = 0;
    const N = 240;
    for (let i = 0; i < N; i++) {
      const tid = pickLegacyDraftTeam(Rng.fromSeed(`leg-draft-trial-${i}`), 2, CONFIG);
      if (tid === 2) parentCount++;
    }
    ok(parentCount > N / 12, `親球団の指名回数(${parentCount}/${N})が均等期待値(${N / 12})より多い`);
  },

  "親の解説コメント・親の後輩監督・親との比較UI・新聞見出し・禁止語チェック"() {
    const dom = makeDomMocks();
    try {
      const parentG = makeRetiredParent("leg-story-parent");
      const draft = buildSecondGenDraftState(parentG, { name: "翔太", year: 3 }, CONFIG);
      const childG = newCareer("leg-story-child", { ...draft, draftClass: "col1", teamId: 2 }, CONFIG);
      const cp = heroOf(childG);
      cp.age = 23;
      childG.L.year = 2;
      childG.L.phase = "regular";
      cp.s.g = 80;
      cp.s.pa = 320;
      cp.s.ab = 280;
      cp.s.h = 110;
      cp.s.hr = 45; // 親の23歳(42本)を超え、親子通算 70 + 45 = 115 (100本塁打達成)

      const evRes = checkLegacyNewsEvents(childG, CONFIG);
      ok(evRes.events.some((e) => e.kind === "combined" && e.milestone === 100), "親子通算100本塁打を検出");
      ok(evRes.events.some((e) => e.kind === "ageSurpass" && e.age === 23 && e.stat === "hr"), "同年齢超えを検出");

      const iss = weeklyIssue(childG, { year: 2, week: phaseWeek("seasonFirst", 0, CONFIG), news: evRes.news, legacyEvents: evRes.events });
      ok(iss.head.includes("親子で通算100本塁打") || iss.head.includes("親の23歳を超えた"), `新聞見出し: ${iss.head}`);
      ok(!/パパ|ママ|父|母|スロット|虹/.test(iss.head + iss.sub + iss.body.join("")), "新聞文面に性別決めつけ・禁止語なし");

      // 解説コメント（1年間に最大4回までで、性別決めつけなし）
      const comments = [];
      for (let w = phaseWeek("seasonFirst", 0, CONFIG); w < phaseWeek("seasonSecond", 10, CONFIG); w++) {
        childG.week = w;
        const c = weeklyParentComment(childG, { active: { pa: 16, ab: 14, h: 6, hr: 2 } }, null, { games: "league" }, CONFIG);
        if (c) comments.push(c);
      }
      ok(comments.length >= 1 && comments.length <= CONFIG.legacy.commentMaxPerYear, `年間コメント数=${comments.length}`);
      for (const c of comments) {
        ok(c.text.includes("山田 太郎さん（親）"), "親表現が性別中立");
        ok(!/パパ|ママ|父|母/.test(c.text), "コメントに性別決めつけなし");
      }

      // 親の後輩監督
      const mgrs = Array.from({ length: 12 }, (_, i) => managerOf(childG.L, i));
      ok(mgrs.every((m) => m && m.name), "全球団に監督がいる");
      const changeRes = applyHeroManagerChange(childG, {
        teamId: cp.teamId,
        fromFormerPlayer: false,
        next: { name: "後輩 太郎", style: "offense", since: 3, age: 48, parentJunior: true },
      }, CONFIG);
      ok(changeRes[0].text.includes("親の後輩"), "親の後輩監督の信頼度ボーナス文が出る");
      childG.L.managers[cp.teamId] = { name: "後輩 太郎", style: "offense", since: 3, age: 48, parentJunior: true };
      const rosterOut = teamRosterView({ S: { G: childG, params: {} }, go: () => {} }, childG, { teamId: cp.teamId });
      const rosterWrap = new dom.MockEl("div");
      rosterWrap.append(...rosterOut);
      ok(rosterWrap.textContent.includes("親の後輩"), "球団画面に「親の後輩」と表示される");

      const mgrIss = managerChangeIssue(childG, [{ teamId: cp.teamId, prev: null, next: childG.L.managers[cp.teamId], fromFormerPlayer: false }], CONFIG);
      ok(mgrIss.sub.includes("山田 太郎さん（親）の後輩"), "監督交代新聞に親の後輩が出る");

      // 親との比較UI
      const cmp = compareWithParentAtAge(childG, CONFIG);
      equal(cmp.season.parent.hr, 42);
      equal(cmp.season.hero.hr, 45);
      const app = { S: { G: childG, settings: { peekHintSeen: true }, params: {} }, go: () => {}, updateSettings: () => {} };
      const stOut = statsScreen(app, { view: "me", sub: "parent" });
      const view = new dom.MockEl("div");
      view.append(...stOut.body);
      const txt = view.textContent;
      ok(txt.includes("👪 親との比較"), "自分タブに「👪 親との比較」が出る");
      ok(txt.includes("23歳シーズンの比較"), "同年齢比較カードが出る");
      ok(txt.includes("山田 太郎さん（親・2世代）"), "親プロフィールが出る");
      ok(txt.includes("アルバム"), "親のアルバム見出しが出る");
      ok(!/パパ|ママ|父|母|スロット|虹/.test(txt), "比較UIに性別決めつけ・禁止語なし");

      // 作成画面の二世バナーと入団画面の引き継ぎ表示
      app.S.newHero = draft;
      const crOut = createScreen(app);
      const crWrap = new dom.MockEl("div");
      crWrap.append(...crOut.body);
      ok(crWrap.textContent.includes("2世選手としてプロを目指す"), "選手作成画面に二世バナーが出る");
      const drOut = draftScreen(app);
      const drWrap = new dom.MockEl("div");
      drWrap.append(...drOut.body);
      ok(drWrap.textContent.includes("親の古巣"), "ドラフト画面に親の古巣の補足が出る");
      const rvOut = revealScreen(app);
      const rvWrap = new dom.MockEl("div");
      rvWrap.append(...rvOut.body);
      ok(rvWrap.textContent.includes("からの引き継ぎ"), "入団発表画面に引き継ぎ一覧が出る");
    } finally {
      dom.restore();
    }
  },

  "三世代目・実績3つ・セーブ往復・legacyなし互換・架空選手の数値不変"() {
    // 1世代目 → 2世代目
    const gen1 = makeRetiredParent("leg-g1", { holdRecord: true });
    const d2 = buildSecondGenDraftState(gen1, { name: "二世", year: 3 }, CONFIG);
    const gen2 = newCareer("leg-g2", { ...d2, draftClass: "col1", teamId: 1 }, CONFIG);
    const p2 = heroOf(gen2);
    p2.age = 35;
    p2.c = { ...blankBatting(), g: 1200, pa: 4800, ab: 4300, h: 1350, hr: 180, rbi: 620, sb: 30 };
    p2.history = [{ year: 1, age: 22, teamId: 1, s: { ...blankBatting(), g: 130, pa: 500, ab: 450, h: 140, hr: 22, rbi: 75, sb: 5 }, fs: blankBatting() }];
    p2.titles = [{ year: 1, name: "打点王" }];
    p2.life.children = [{ name: "三世", year: 4 }];
    // 2世代目は seasonH だけ新記録を更新（1世代目の seasonHr=65 は更新しない）
    gen2.L.records.seasonH = { value: 230, holder: p2.name, teamId: 1, year: 5, heroId: p2.id };
    checkAchievements(gen2, CONFIG, { year: 5, week: 40 });
    ok(p2.life.achievements.legacy_duo_titles, "実績：親子二代のタイトル達成");
    ok(p2.life.achievements.legacy_surpass_parent, "実績：親を超えた達成");
    ok(!p2.life.achievements.legacy_third_gen, "二世代目では「三代目」は未達成");

    chooseRetire(gen2, "世代をつないだ", 35);

    // 2世代目 → 3世代目
    const d3 = buildSecondGenDraftState(gen2, { name: "三世", year: 4 }, CONFIG);
    const gen3 = newCareer("leg-g3", { ...d3, draftClass: "col1", teamId: 3 }, CONFIG);
    const p3 = heroOf(gen3);
    equal(gen3.legacy.generation, 3, "三世代目は generation=3");
    equal(gen3.legacy.parentName, p2.name, "親の比較対象は直前の2世代目だけ");
    equal(gen3.L.records.seasonH.parentHolder, true, "2世代目の記録は親の記録");
    equal(gen3.L.records.seasonHr.value, 65, "1世代目の記録も歴代記録として残る");
    equal(gen3.L.records.seasonHr.parentHolder, undefined, "1世代目の記録は3世代目では親記録ではなく歴代記録");

    checkAchievements(gen3, CONFIG, { year: 1, week: 1 });
    ok(p3.life.achievements.legacy_third_gen, "実績：三代目を達成");

    // セーブ往復で G.legacy が保持される
    const rt = deserialize(serialize(gen3));
    equal(rt.legacy.generation, 3);
    equal(rt.legacy.parentName, p2.name);

    // legacy なしの通常選手・旧セーブは今のまま
    const normalG = newCareer("leg-normal", HERO_BAT, CONFIG);
    equal(normalG.legacy, undefined, "通常選手には G.legacy が付かない");
    const rawNormal = JSON.parse(serialize(normalG));
    const loadedNormal = fromSaveObject(rawNormal);
    equal(loadedNormal.legacy, undefined, "旧セーブ読込でも legacy は付かない");

    const dom = makeDomMocks();
    try {
      const stNormal = statsScreen({ S: { G: normalG, settings: { peekHintSeen: true }, params: {} }, go: () => {}, updateSettings: () => {} }, { view: "me", sub: "season" });
      const w = new dom.MockEl("div");
      w.append(...stNormal.body);
      ok(!w.textContent.includes("親との比較"), "legacy なしでは親との比較タブが出ない");
    } finally {
      dom.restore();
    }

    // 架空選手の数字が legacy 実装後も決定的に変わらない
    const simLeague = () => {
      const rng = Rng.fromSeed("leg-league-invariance");
      const L = createLeague(rng, CONFIG);
      for (let i = 0; i < 10; i++) playDay(L, rng, {}, CONFIG);
      return L.teams.map((t) => `${t.rec.w}-${t.rec.l}-${t.rec.rs}-${t.rec.ra}`).join("|");
    };
    equal(simLeague(), simLeague());
  },
};
