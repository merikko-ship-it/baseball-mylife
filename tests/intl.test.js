import { CONFIG } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { Rng } from "../src/core/rng.js";
import {
  newCareer, heroOf, startWeek, nextGame, finishWeek, advanceWeek, weekPlan,
  weekIsWatchable, beginGame, stepGame,
} from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { evaluate } from "../src/core/hero/contract.js";
import { retireNow } from "../src/core/hero/retire.js";
import { weeklyIssue } from "../src/core/newspaper.js";
import { applyBatterSkills, applyPitcherSkills } from "../src/core/league/skills.js";
import { runWeeks } from "../src/core/batch.js";
import {
  isIntlYear, isIntlWeek, isForeignPlayer, intlSelectionScore,
  selectJapanRoster, previewIntlSelection, createIntlTournament,
  playIntlSingleGameIter, finalizeIntlTournament, isHeroIntlActive,
  intlTeamById,
} from "../src/core/hero/intl.js";
import { sceneViewHtml, pickWeekScene } from "../src/ui/scene.js";
import { renderItemSvg, teamArt } from "../src/ui/svgBridge.js";
import { teamShort } from "../src/ui/format.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const PITCHER_HERO = { name: "佐藤 翔", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1" };

function setHeroSuper(p) {
  for (const k of Object.keys(p.ab)) p.ab[k] = 98;
  p.level = "active";
  p.life.status = "core";
}

function advanceToIntlWeek(G) {
  G.L.year = 2;
  G.week = phaseWeek(CONFIG.intl.phaseId, CONFIG.intl.weekInPhase);
}

export const tests = {
  "国際大会の開催年と週：2年目から4年ごと、3月のオープン戦第2週": () => {
    const intlW = phaseWeek(CONFIG.intl.phaseId, CONFIG.intl.weekInPhase);
    equal(isIntlYear(1), false);
    equal(isIntlYear(2), true);
    equal(isIntlYear(3), false);
    equal(isIntlYear(5), false);
    equal(isIntlYear(6), true);
    equal(isIntlYear(10), true);

    equal(isIntlWeek(1, intlW), false);
    equal(isIntlWeek(2, intlW - 1), false);
    equal(isIntlWeek(2, intlW), true);
    equal(isIntlWeek(2, intlW + 1), false);
    equal(isIntlWeek(6, intlW), true);

    const G = newCareer("intl-cal", HERO);
    G.L.year = 2;
    G.week = intlW;
    const plan = weekPlan(G);
    equal(plan.intl, true);
    G.L.year = 3;
    equal(Boolean(weekPlan(G).intl), false);
  },

  "代表選出：28人（投手13・野手15・捕手3以上・重複なし・ケガ人除外）": () => {
    const G = newCareer("intl-roster", HERO);
    G.L.year = 2;
    const roster = selectJapanRoster(G.L);
    equal(roster.players.length, 28);
    equal(roster.pitchers.length, 13);
    equal(roster.fielders.length, 15);
    equal(new Set(roster.ids).size, 28);
    ok(roster.fielders.filter((x) => x.pos === "捕手").length >= 3, "捕手が3人未満");
    for (const pos of CONFIG.positions) {
      ok(roster.fielders.some((x) => x.pos === pos), `${pos} が選ばれていない`);
    }
    // ケガ人は選ばれない
    const injuredId = roster.pitchers[0].id;
    G.L.players[injuredId].injured = true;
    const roster2 = selectJapanRoster(G.L);
    ok(!roster2.ids.includes(injuredId), "ケガ人が選ばれた");
    equal(roster2.players.length, 28);
  },

  "代表選出：外国人選手（フラグ・国籍・カタカナ名）を選ばず、主人公は除外しない": () => {
    const G = newCareer("intl-foreign", HERO);
    G.L.year = 2;
    const p = heroOf(G);
    const list = Object.values(G.L.players).filter((x) => !x.hero);
    const f1 = list.find((x) => x.role === "f");
    const f2 = list.find((x) => x.role === "p");
    const f3 = list.find((x) => x.role === "f" && x !== f1);
    for (const f of [f1, f2, f3]) {
      for (const k of Object.keys(f.ab)) f.ab[k] = 99;
      f.level = "active";
    }
    f1.foreign = true;
    f2.nationality = "US";
    f3.name = "レオ・ヴァルデ";

    ok(isForeignPlayer(f1), "foreign フラグが判定されない");
    ok(isForeignPlayer(f2), "nationality が判定されない");
    ok(isForeignPlayer(f3), "カタカナ名が判定されない");
    ok(!isForeignPlayer(p), "日本人主人公が外国人扱いされた");

    // カタカナ名の主人公でも明示フラグがなければ選ばれる
    p.name = "タロウ・ヤマダ";
    ok(!isForeignPlayer(p), "主人公が名前だけで除外された");

    const roster = selectJapanRoster(G.L);
    ok(!roster.ids.includes(f1.id), "foreign: true が選ばれた");
    ok(!roster.ids.includes(f2.id), "nationality !== JP が選ばれた");
    ok(!roster.ids.includes(f3.id), "カタカナ外国人名が選ばれた");
  },

  "代表選出：前年の成績・タイトル・MVPが選出スコアに効く": () => {
    const G = newCareer("intl-score", HERO);
    G.L.year = 2;
    const [a, b] = Object.values(G.L.players).filter((x) => !x.hero && x.role === "f");
    for (const k of Object.keys(a.ab)) { a.ab[k] = 70; b.ab[k] = 70; }
    a.level = "active"; b.level = "active";
    a.prevYear = 1; a.prevScore = 0; a.titles = [];
    b.prevYear = 1; b.prevScore = 200; b.titles = [{ year: 1, name: "MVP" }, { year: 1, name: "本塁打王" }];
    ok(intlSelectionScore(G.L, b) > intlSelectionScore(G.L, a) + 50, "タイトル・MVP・前年成績が効いていない");
  },

  "大会の流れ：予選3試合→準決勝→決勝、ノックアウトは引き分けにならず、対戦国がL.playersを汚さない": () => {
    const G = newCareer("intl-flow", HERO);
    const beforeCount = Object.keys(G.L.players).length;
    const beforeNextId = G.L.nextId;
    advanceToIntlWeek(G);
    const p = heroOf(G);
    setHeroSuper(p);

    const intl = createIntlTournament(G);
    equal(intl.heroSelected, true);
    equal(intl.japanPlayers.length, 28);
    equal(intl.groupOpps.length, 3);
    equal(intl.semiOpp.players.length, 28);
    equal(intl.finalOpp.players.length, 28);
    // 実在の国名を使わず架空国のみ
    ok(intl.groupOpps.every((o) => CONFIG.intl.nations.some((n) => n.id === o.nation.id)));

    const it = (function* () {
      while (!intl.done) {
        yield* playIntlSingleGameIter(G, intl, { month: 3 });
      }
    })();
    let step = it.next();
    while (!step.done) step = it.next();

    ok(intl.done, "大会が完了していない");
    ok(intl.games.length >= 3 && intl.games.length <= 5, `試合数が範囲外: ${intl.games.length}`);
    for (const gm of intl.games) {
      if (gm.stage !== "group") equal(gm.tie, false, "ノックアウトで引き分けになった");
    }
    ok(["group", "semi", "runnerUp", "champion"].includes(intl.placement));
    // L.players と L.nextId が汚れていない
    equal(Object.keys(G.L.players).length, beforeCount);
    equal(G.L.nextId, beforeNextId);
  },

  "リーグ成績隔離＆行動自由：大会の試合はs/fs/ps/c/recentに入らず、その週の練習も選べる": () => {
    const G = newCareer("intl-isolate", HERO);
    advanceToIntlWeek(G);
    const p = heroOf(G);
    setHeroSuper(p);

    const s0 = structuredClone(p.s);
    const fs0 = structuredClone(p.fs);
    const ps0 = structuredClone(p.ps);
    const c0 = structuredClone(p.c);
    const recent0 = p.life.recent.length;
    const con0 = p.ab.contact;

    const rep = startWeek(G, { action: "batting" });
    ok(rep.practiced, "大会の週に練習が選べていない");
    ok(p.ab.contact > con0 || rep.gainFrac.contact >= 0, "練習の伸びが入っていない");

    let g;
    const played = [];
    while ((g = nextGame(G))) played.push(g);
    ok(played.length >= 3 && played.length <= 5, `試合数 ${played.length}`);
    const sum = finishWeek(G);

    equal(JSON.stringify(p.s), JSON.stringify(s0), "一軍成績に混入した");
    equal(JSON.stringify(p.fs), JSON.stringify(fs0), "二軍成績に混入した");
    equal(JSON.stringify(p.ps), JSON.stringify(ps0), "PS成績に混入した");
    equal(JSON.stringify(p.c), JSON.stringify(c0), "通算成績に混入した");
    equal(p.life.recent.length, recent0, "直近履歴(recent)に混入した");
    ok(sum.intl && sum.intl.heroSelected, "週のまとめに国際大会情報がない");
    ok(sum.perf.intl && sum.perf.intl.pa > 0, "週の成績 perf.intl に記録がない");
    ok(p.life.intl.count === 1, "代表選出回数が加算されていない");
  },

  "効果（ファン・やる気・年俸査定）と特殊能力「大舞台の強さ」": () => {
    const G = newCareer("intl-effects", HERO);
    advanceToIntlWeek(G);
    const p = heroOf(G);
    setHeroSuper(p);
    p.life.fans = 5000;
    p.life.image = 60;
    p.life.motivation = 40;

    const intl = createIntlTournament(G);
    intl.placement = "champion";
    intl.wins = 5;
    intl.done = true;
    intl.heroLine = { pa: 20, ab: 18, h: 9, d: 2, t: 0, hr: 2, bb: 2, so: 2, rbi: 6, e: 0, clutch: 2, games: 5 };
    ok(isHeroIntlActive(p, intl.heroLine), "活躍判定が true にならない");

    const fin = finalizeIntlTournament(G, intl);
    ok(p.life.fans > 5000, "ファンが増えていない");
    ok(p.life.motivation > 40, "やる気が上がっていない");
    ok(fin.rewards.contractScore === CONFIG.intl.rewards.selected.contractScore + CONFIG.intl.rewards.active.contractScore + CONFIG.intl.rewards.champion.contractScore);

    // 契約更改の評価点に国際大会の査定が足される
    const evWithIntl = evaluate(p, G.L, null);
    ok(evWithIntl.parts.some((x) => x.text.includes("日本代表") && x.value === fin.rewards.contractScore), "年俸査定に日本代表が含まれていない");

    // 特殊能力「大舞台の強さ」が intl: true で効く
    const batter = { role: "f", skills: { bigStage: true }, tendencies: {} };
    const modB = { contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, doubleMul: 1, pitcher: 0 };
    applyBatterSkills(modB, batter, { intl: true });
    equal(modB.contact, 3);
    equal(modB.power, 2);

    const pitcher = { role: "p", skills: { bigStage: true }, tendencies: {} };
    const modP = { contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, doubleMul: 1, pitcher: 0 };
    applyPitcherSkills(modP, pitcher, { intl: true });
    equal(modP.pitcher, 4);
  },

  "実況モード：選出時は打席・登板を実況で見られ、選外時は結果のみ": () => {
    // 選出時（野手）
    const G1 = newCareer("intl-live-f", HERO);
    advanceToIntlWeek(G1);
    setHeroSuper(heroOf(G1));
    startWeek(G1, { action: "rest" });
    equal(weekIsWatchable(G1), true);
    ok(beginGame(G1, { interactive: true }));
    let sawPA = false;
    let e;
    while ((e = stepGame(G1, null)).type !== "end") {
      if (e.type === "pa") {
        sawPA = true;
        equal(e.info.intl, true);
        ok(e.info.stageLabel.includes("予選"));
      }
    }
    ok(sawPA, "実況で打席が止まらなかった");
    const sum1 = finishWeek(G1);
    ok(sum1.intl.heroSelected);

    // 選外時（育成のまま）
    const G2 = newCareer("intl-unpicked", { ...HERO, draftClass: "ikusei" });
    advanceToIntlWeek(G2);
    startWeek(G2, { action: "rest" });
    equal(weekIsWatchable(G2), false);
    const out = nextGame(G2);
    equal(out.kind, "intl");
    equal(out.picked, false);
    equal(G2.ws.gamesLeft, 0);
    const sum2 = finishWeek(G2);
    equal(sum2.intl.heroSelected, false);
    equal(heroOf(G2).life.intl.count, 0);
    ok(G2.L.intlHistory.length === 1);

    // 投手主人公の選出
    const G3 = newCareer("intl-live-p", PITCHER_HERO);
    advanceToIntlWeek(G3);
    const pp = heroOf(G3);
    setHeroSuper(pp);
    pp.life.pitchRole = "sp";
    startWeek(G3, { action: "rest" });
    equal(weekIsWatchable(G3), true);
    ok(beginGame(G3, { interactive: true }));
    let sawPitchPA = false;
    while ((e = stepGame(G3, null)).type !== "end") {
      if (e.type === "pa") sawPitchPA = true;
    }
    ok(sawPitchPA, "投手主人公の登板が実況で止まらなかった");
    finishWeek(G3);
  },

  "記録・新聞・引退・まとめて進める": () => {
    const G = newCareer("intl-record", HERO);
    advanceToIntlWeek(G);
    setHeroSuper(heroOf(G));
    startWeek(G, { action: "rest" });
    const sum = finishWeek(G);
    const issue = weeklyIssue(G, sum);
    ok(issue.head.includes("日本") || issue.head.includes("侍") || issue.head.includes("世界一"), `新聞見出しが国際大会でない: ${issue.head}`);

    const ret = retireNow(G, "テスト引退", 35);
    equal(ret.intl.count, 1);
    equal(ret.intl.records.length, 1);

    // まとめて進めるは国際大会週の手前で止まる
    const intlW = phaseWeek(CONFIG.intl.phaseId, CONFIG.intl.weekInPhase);
    const G2 = newCareer("intl-batch", HERO);
    G2.L.year = 2;
    G2.week = intlW - 2;
    const b = runWeeks(G2, { action: "rest" }, 5);
    equal(G2.week, intlW);
    ok(b.stop && b.stop.includes("国際大会"), `停止理由が違う: ${b.stop}`);
  },

  "古いセーブ互換：intl/intlHistory欠損セーブの読み込みと大会進行": () => {
    const G = newCareer("intl-oldsave", HERO);
    const raw = JSON.parse(serialize(G));
    delete raw.L.intlHistory;
    delete raw.L.players[raw.heroId].life.intl;
    for (const pl of Object.values(raw.L.players)) {
      delete pl.prevYear;
      delete pl.prevScore;
    }
    const restored = deserialize(JSON.stringify(raw));
    ok(Array.isArray(restored.L.intlHistory), "intlHistory が補完されていない");
    ok(restored.L.players[restored.heroId].life.intl, "hero.life.intl が補完されていない");

    restored.L.year = 2;
    restored.week = phaseWeek(CONFIG.intl.phaseId, CONFIG.intl.weekInPhase);
    const sum = advanceWeek(restored, { action: "rest" });
    ok(sum.intl, "復元セーブで国際大会が進まない");
  },

  "見た目・SVG・チーム表記：Node環境で全国際大会挿絵・小物・チーム情報が破綻しない": () => {
    const G = newCareer("intl-ui", HERO);
    const p = heroOf(G);
    const jp = CONFIG.intl.japan;

    const sCeremony = sceneViewHtml({
      sceneId: "intlCeremony",
      time: "day",
      color: jp.color,
      ink: jp.ink,
      letter: jp.letter,
      pose: { poseId: "nationalTeam", hero: p, color: jp.color, ink: jp.ink, letter: jp.letter },
    });
    ok(sCeremony.includes("<svg"), "intlCeremony + nationalTeam の SVG が返らない");

    const sGroup = sceneViewHtml({ sceneId: "intlStadium", variant: "group", time: "day", color: jp.color, ink: jp.ink, letter: jp.letter });
    const sFinal = sceneViewHtml({ sceneId: "intlStadium", variant: "final", time: "night", color: jp.color, ink: jp.ink, letter: jp.letter });
    ok(sGroup.includes("<svg") && sFinal.includes("<svg"), "intlStadium の SVG が返らない");

    const frame = renderItemSvg("intl-frame", { size: 24, color: jp.color, ink: jp.ink });
    const medal = renderItemSvg("intl-goldMedal", { size: 24, color: jp.color, ink: jp.ink });
    ok(frame.includes("<svg") && medal.includes("<svg"), "intl-frame / intl-goldMedal の SVG が返らない");

    equal(teamShort("jp"), "日本");
    ok(intlTeamById("astria"), "架空国が引けない");
    equal(teamArt("jp").letter, "J");
    equal(teamArt("astria").letter, "A");

    const fakeSum = {
      year: 2,
      week: 7,
      rep: { action: "rest" },
      intl: { heroSelected: true, placement: "champion" },
      news: [{ type: "intl", main: true, selected: true, placement: "champion", text: "優勝" }],
    };
    const picked = pickWeekScene(G, fakeSum, p);
    ok(picked && picked.sceneOpts.sceneId === "intlStadium" && picked.sceneOpts.variant === "final");
    ok(sceneViewHtml(picked.sceneOpts).includes("<svg"));
  },
};
