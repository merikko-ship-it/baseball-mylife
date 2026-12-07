import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, finishWeek } from "../src/core/career.js";
import { deserialize, serialize } from "../src/core/save.js";
import { getTeamPrefs, resolveCurrentPref, weekTown } from "../src/core/hero/teamPrefs.js";
import {
  ensureOuting,
  getPrefConfig,
  cityPrefId,
  getPrefSpots,
  outingAbsWeek,
  buySouvenir,
  giveSouvenir,
  buyLifeGood,
} from "../src/core/hero/outing.js";
import { renderTownMapSvg } from "../src/ui/outingMap.js";
import { renderOutingScreen } from "../src/ui/screens/outing.js";
import { outingScreen, weeklyMarkersFor } from "../src/ui/screens/outingHost.js";
import { summaryScreen } from "../src/ui/screens/week.js";
import { pickWeekScene } from "../src/ui/scene.js";
import { ok, equal } from "./assert.js";

const HERO_F = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 3 };

export const tests = {
  "prefecturesが16件でidが重複せず、12球団cityとlabSkillsがすべて正しい": () => {
    const prefs = CONFIG.outing.prefectures;
    equal(prefs.length, 16);
    const ids = new Set(prefs.map((p) => p.id));
    equal(ids.size, 16, "prefectures の id が重複している");

    for (const p of prefs) {
      equal(p.labSkills.length, 3, `${p.id} の labSkills が3件でない`);
      for (const sid of p.labSkills) {
        const def = CONFIG.skills.defs.find((d) => d.id === sid);
        ok(def && def.kind === "super", `${p.id} の極意特能が不正: ${sid}`);
      }
    }

    const teamPrefIds = new Set();
    for (const t of CONFIG.teams) {
      const pid = cityPrefId(t.id, CONFIG);
      ok(ids.has(pid), `team ${t.id} (${t.city}) の県ID ${pid} が16県にない`);
      teamPrefIds.add(pid);
    }
    equal(teamPrefIds.size, 12, "架空12球団の本拠地県IDが12通りでない");
  },

  "getTeamPrefsがhomePref・farmPrefを持つ球団ではそれを優先使用する": () => {
    deepEqualPrefs(getTeamPrefs({ city: "東京", homePref: "osaka", farmPref: "hyogo" }), { homePref: "osaka", farmPref: "hyogo" });
    deepEqualPrefs(getTeamPrefs({ city: "静岡" }), { homePref: "shizuoka", farmPref: "shizuoka" });
    deepEqualPrefs(getTeamPrefs({ city: "東京", homePref: "fukuoka" }), { homePref: "fukuoka", farmPref: "fukuoka" });
  },

  "weekTownが遠征週・二軍週・オフ週で適切な都道府県を返す": () => {
    const G = newCareer("out-town", HERO_F);
    const p = heroOf(G);

    // オフ週（試合なし）は本拠地
    G.week = phaseWeek("offseason", 0);
    p.level = "active";
    p.life.status = "starter";
    const offTown = weekTown(G, CONFIG);
    equal(offTown.prefId, "tokyo");
    equal(offTown.isHome, true);
    equal(offTown.isFarm, false);

    // 遠征の多い公式戦週を探す（一軍）
    let awayWeek = null;
    const seasonStart = phaseWeek("seasonFirst", 0);
    const seasonEnd = phaseWeek("seasonFirst", -1);
    for (let w = seasonStart; w <= seasonEnd; w++) {
      G.week = w;
      const t = weekTown(G, CONFIG);
      if (!t.isHome) {
        awayWeek = { w, t };
        break;
      }
    }
    ok(awayWeek && awayWeek.t.prefId !== "tokyo", "一軍の遠征週が見つからない");

    // 二軍の週：homePref と farmPref が異なる架空チームで、オープン戦／試合なし時は二軍本拠地
    const customCfg = {
      ...CONFIG,
      teams: CONFIG.teams.map((t, idx) => (idx === 3 ? { ...t, homePref: "tokyo", farmPref: "niigata" } : idx === 0 ? { ...t, homePref: "hokkaido", farmPref: "yamaguchi" } : t)),
    };
    const resFarmHome = resolveCurrentPref({
      teams: customCfg.teams,
      hero: { teamId: 3, level: "farm" },
      weekGames: [],
    });
    equal(resFarmHome.prefId, "niigata");
    equal(resFarmHome.isFarm, true);
    equal(resFarmHome.isHome, true);

    // weekTown でも二軍扱いなら farmPref を使う
    G.week = phaseWeek("exhibition", 0);
    p.level = "farm";
    p.life.status = "farm";
    const wtFarmEx = weekTown(G, customCfg);
    equal(wtFarmEx.prefId, "niigata");
    equal(wtFarmEx.isFarm, true);
    equal(wtFarmEx.isHome, true);

    G.week = seasonStart;
    G.L.sched = [];
    const wtFarm = weekTown(G, customCfg);
    equal(wtFarm.prefId, "niigata");
    equal(wtFarm.isFarm, true);
    equal(wtFarm.isHome, true);
  },

  "お出かけで週が進みrep.outingとp3ActWeekが入り、weeklyMarkersForが週内で変わらない": () => {
    const G = newCareer("out-week", HERO_F);
    const p = heroOf(G);
    G.week = phaseWeek("offseason", 0);
    p.life.money = 500;
    const pref = getPrefConfig("tokyo", CONFIG);
    const spots = getPrefSpots(pref, CONFIG);
    const gourmet1 = spots.find((s) => s.spotKey === "g1");

    const appState = {};
    const rngBefore = JSON.stringify(G.rng.getState());
    const m1 = weeklyMarkersFor(appState, G, pref, true, CONFIG);
    const m2 = weeklyMarkersFor(appState, G, pref, true, CONFIG);
    equal(JSON.stringify(m1), JSON.stringify(m2), "週の中でマーカーが変わった");
    equal(JSON.stringify(G.rng.getState()), rngBefore, "weeklyMarkersForがG.rngを消費した");

    const rep = startWeek(G, {
      action: "outing",
      outing: { prefId: "tokyo", spot: gourmet1, opts: { isHome: true, mode: "solo" } },
    }, CONFIG);
    ok(rep.outing && rep.outing.prefName === "東京" && rep.outing.spotName === gourmet1.name);
    equal(p.life.p3ActWeek.year, G.L.year);
    equal(p.life.p3ActWeek.week, G.week);

    const summary = finishWeek(G, CONFIG);
    ok(summary.rep.outing && summary.rep.outing.famGain > 0);
    ok(p.life.towns.tokyo && p.life.towns.tokyo.visits === 1);
    ok(p.life.gourmetCleared.includes(gourmet1.id));
  },

  "ensureOutingを2回呼んでも同じで、migrateがG.rngを消費せず補完する": () => {
    const hero = { id: 9, life: {} };
    ensureOuting(hero);
    const s1 = JSON.stringify(hero.life);
    ensureOuting(hero);
    const s2 = JSON.stringify(hero.life);
    equal(s1, s2);

    const G = newCareer("out-mig", HERO_F);
    const raw = JSON.parse(serialize(G));
    const h = raw.L.players[raw.heroId];
    delete h.life.towns;
    delete h.life.souvenirs;
    delete h.life.gourmetCleared;
    delete h.life.giftLastWeek;
    delete h.life.hasPillow;
    delete h.life.hasHinoki;
    delete h.life.hasPrivateJet;
    delete h.life.gourmetAllAwarded;

    const rngBefore = JSON.stringify(raw.rng);
    const restored = deserialize(JSON.stringify(raw));
    equal(JSON.stringify(restored.rng.getState()), rngBefore);
    const rp = heroOf(restored);
    ok(rp.life.towns && rp.life.souvenirs && Array.isArray(rp.life.gourmetCleared));
  },

  "buyLifeGoodのminHomeとgiveSouvenirの3相手・年またぎ4週おき判定が動く": () => {
    const G = newCareer("out-goods", HERO_F);
    const p = heroOf(G);
    p.life.money = 1000;
    const hinoki = CONFIG.outing.lifeGoods.find((g) => g.id === "hinoki");
    p.life.home = "luxury";
    equal(buyLifeGood(p, hinoki, CONFIG).ok, false);
    p.life.home = "house1";
    equal(buyLifeGood(p, hinoki, CONFIG).ok, true);
    equal(p.life.hasHinoki, true);

    const sv = getPrefConfig("hokkaido", CONFIG).souvenirs[1];
    buySouvenir(p, sv);
    buySouvenir(p, sv);
    buySouvenir(p, sv);

    p.life.partner = { name: "テスト相手", affinity: 20 };
    const trustBefore = p.life.trust;
    const mentorBefore = p.life.mentor.affinity;
    const wYear1End = outingAbsWeek(1, weeksPerYear(CONFIG) - 1, CONFIG);
    const wYear2Start = outingAbsWeek(2, 0, CONFIG);

    equal(giveSouvenir(p, sv, "partner", wYear1End, CONFIG).ok, true);
    equal(p.life.partner.affinity, 20 + sv.power);
    equal(giveSouvenir(p, sv, "partner", wYear2Start, CONFIG).ok, false, "年またぎ4週未満で贈れてしまった");

    equal(giveSouvenir(p, sv, "manager", wYear1End, CONFIG).ok, true);
    equal(p.life.trust, Math.min(100, trustBefore + sv.power));

    equal(giveSouvenir(p, sv, "senior", wYear1End, CONFIG).ok, true);
    equal(p.life.mentor.affinity, Math.min(CONFIG.events.mentor.full, mentorBefore + sv.power));
  },

  "お出かけ画面・地図・場面描画が動き、禁止語句を含まない": () => {
    const G = newCareer("out-ui", HERO_F);
    const p = heroOf(G);
    const pref = getPrefConfig("tokyo", CONFIG);
    const spots = getPrefSpots(pref, CONFIG);
    const svg = renderTownMapSvg({ pref, season: "spring", spots, townLv: 2, selectedSpotId: spots[0].id, markers: {} });
    ok(svg.includes("<svg") && svg.includes("data-map-spot="));

    for (const subModal of [null, "invite", "mall", "book", "bag"]) {
      const html = renderOutingScreen({
        hero: p,
        prefId: "tokyo",
        isHome: true,
        season: "spring",
        weatherLabel: "晴",
        cfg: CONFIG,
        selectedSpotId: spots[0].id,
        markers: {},
        subModal,
      });
      ok(html.includes("out-screen"));
      ok(!html.includes("スロット") && !html.includes("虹"), `禁止語句が含まれた (modal=${subModal})`);
    }

    const resHtml = renderOutingScreen({
      hero: p,
      prefId: "tokyo",
      cfg: CONFIG,
      result: { cost: 2, rec: 22, gainedExp: { tec: 12 }, famGain: 2, newLv: 1, unlockedNames: [], chat: [], notes: [] },
    });
    ok(resHtml.includes("data-out-done=\"1\"") && !resHtml.includes("スロット") && !resHtml.includes("虹"));

    const sc = pickWeekScene(G, { year: 1, week: 0, rep: { action: "outing", outing: { spotType: "onsen" } }, news: [], perf: {} }, p);
    equal(sc.sceneOpts.sceneId, "onsen");
  },

  "outingHostで行き先決定（1人／誘う）→結果画面→週が進み週のまとめに1行出る": async () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    class MockNode {
      constructor() { this.parentNode = null; this.childNodes = []; }
      append(...items) {
        for (const item of items) {
          if (item == null || item === false) continue;
          const node = item instanceof MockNode ? item : new MockText(String(item));
          node.parentNode = this;
          this.childNodes.push(node);
        }
      }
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
        this.dataset = {};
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
      async dispatchClick(target) {
        const s = this.listeners.get("click");
        if (!s) return;
        for (const fn of [...s]) await fn({ target });
      }
    }
    const mkTarget = (dataset, matchSel) => ({
      disabled: false,
      dataset,
      closest(sel) {
        return sel === matchSel ? this : null;
      },
    });

    globalThis.Node = MockNode;
    globalThis.document = {
      body: new MockEl("body"),
      createElement: (tag) => new MockEl(tag),
      createTextNode: (t) => new MockText(t),
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    try {
      // 1) 試合のない週：ピン選択 → 1人で行く → 結果画面 → 次の週へ進む（G.week +1・週のまとめに1行）
      const G = newCareer("out-host-flow-1", HERO_F);
      const p = heroOf(G);
      const w0 = phaseWeek("offseason", 0);
      G.week = w0;
      p.life.money = 500;
      const pref = getPrefConfig("tokyo", CONFIG);
      const spots = getPrefSpots(pref, CONFIG);
      const gourmet1 = spots.find((s) => s.spotKey === "g1");

      const nav = [];
      let refreshes = 0;
      const app = {
        S: { G, settings: { speed: "fast", gameMode: "auto", showDuels: false }, flow: null },
        go(screen, params) { nav.push({ screen, params }); },
        refresh() { refreshes++; },
        save: async () => {},
      };

      let view = outingScreen(app);
      let wrap = view.body[0];
      await wrap.dispatchClick(mkTarget({ mapSpot: gourmet1.id }, "[data-map-spot]"));
      equal(app.S.outingUi.selectedSpotId, gourmet1.id, "ピン選択が反映されていない");

      view = outingScreen(app);
      wrap = view.body[0];
      await wrap.dispatchClick(mkTarget({ outGo: "solo" }, "button"));
      ok(app.S.flow && app.S.flow.rep && app.S.flow.rep.outing, "startWeekでrep.outingが入っていない");
      ok(app.S.outingUi.result, "結果画面のresultが入っていない");

      // 結果画面が描画され、data-out-done を押すと週が進む
      view = outingScreen(app);
      wrap = view.body[0];
      ok(wrap.innerHTML.includes('data-out-done="1"'), "結果画面に次の週へ進むボタンがない");
      await wrap.dispatchClick(mkTarget({ outDone: "1" }, "button"));
      // finishFlow は async なのでマイクロタスクを1回待つ
      await Promise.resolve();
      equal(G.week, w0 + 1, "お出かけ結果確認後に週が進んでいない");
      ok(nav.some((n) => n.screen === "summary" || n.screen === "awaken"), `週のまとめへ遷移していない: ${JSON.stringify(nav)}`);
      ok(app.S.flow.summary && app.S.flow.summary.rep.outing, "summaryにrep.outingがない");

      // 週のまとめ画面に「📍 東京・…」の1行が出る
      app.S.flow.practiceCutinShown = true;
      app.S.flow.injuryFxShown = true;
      app.S.flow.summaryHrFlashed = true;
      const sumView = summaryScreen(app);
      const sumText = sumView.body.filter(Boolean).map((n) => n.textContent || "").join("\n");
      ok(sumText.includes(`📍 東京・${gourmet1.name}`), `週のまとめにお出かけ行が出ていない:\n${sumText}`);

      // 2) 試合のある週：誰かを誘う（data-out-pick-who）→ 結果確認 → games 画面へ進む
      const G2 = newCareer("out-host-flow-2", HERO_F);
      const p2 = heroOf(G2);
      G2.week = phaseWeek("seasonFirst", 0);
      p2.life.money = 500;
      const nav2 = [];
      const app2 = {
        S: { G: G2, settings: { speed: "fast", gameMode: "auto", showDuels: false }, flow: null },
        go(screen, params) { nav2.push({ screen, params }); },
        refresh() {},
        save: async () => {},
      };
      const spot2 = getPrefSpots(getPrefConfig(weekTown(G2, CONFIG).prefId, CONFIG), CONFIG).find((s) => s.spotKey === "g1");
      let v2 = outingScreen(app2);
      await v2.body[0].dispatchClick(mkTarget({ mapSpot: spot2.id }, "[data-map-spot]"));
      v2 = outingScreen(app2);
      await v2.body[0].dispatchClick(mkTarget({ outPickWho: "teammate" }, "button"));
      ok(app2.S.outingUi.result && app2.S.flow.rep.outing, "誘うでお出かけが実行されていない");
      v2 = outingScreen(app2);
      await v2.body[0].dispatchClick(mkTarget({ outDone: "1" }, "button"));
      await Promise.resolve();
      ok(nav2.some((n) => n.screen === "games" || n.screen === "live"), `試合あり週で試合画面へ進んでいない: ${JSON.stringify(nav2)}`);
      ok(refreshes >= 2, "refreshが呼ばれていない");
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },
};

function deepEqualPrefs(actual, expected) {
  equal(actual.homePref, expected.homePref);
  equal(actual.farmPref, expected.farmPref);
}
