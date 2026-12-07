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
import { weeklyMarkersFor } from "../src/ui/screens/outingHost.js";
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
};

function deepEqualPrefs(actual, expected) {
  equal(actual.homePref, expected.homePref);
  equal(actual.farmPref, expected.farmPref);
}
