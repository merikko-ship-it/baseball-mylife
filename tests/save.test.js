import { newCareer, advanceWeek, heroOf, startWeek } from "../src/core/career.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { absWeekOf } from "../src/core/hero/items.js";
import { serialize, deserialize, exportString, importString, saveSummary, compress, decompress, remapWeek41 } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const play = (G, n) => {
  const p = heroOf(G);
  for (let i = 0; i < n; i++) advanceWeek(G, p.life.fatigue > 60 || p.life.injury ? { action: "rest" } : { action: "batting" });
};

export const tests = {
  "セーブして読み込むと、同じ続きになる": () => {
    const A = newCareer("save", HERO);
    play(A, 14);
    const B = deserialize(serialize(A));
    play(A, 6);
    play(B, 6);
    equal(serialize({ ...A }).replace(/"savedAt":\d+/, ""), serialize({ ...B }).replace(/"savedAt":\d+/, ""));
  },

  "週の途中はセーブできない": () => {
    const G = newCareer("mid", HERO);
    startWeek(G, { action: "rest" });
    let threw = false;
    try { serialize(G); } catch { threw = true; }
    ok(threw);
  },

  "書き出した文字列を読み込める（改行が混ざっても）": async () => {
    const G = newCareer("export", HERO);
    play(G, 12);
    const s = await exportString(G);
    ok(s.startsWith("YML1."), "目印がない");
    const withBreaks = s.slice(0, 50) + "\n  " + s.slice(50, 120) + "\r\n" + s.slice(120);
    const H = await importString(withBreaks);
    equal(heroOf(H).name, "山田 太郎");
    equal(H.week, G.week);
  },

  "壊れた文字列はわかりやすく失敗する": async () => {
    for (const bad of ["", "abc", "YML1.Zxxxx", "YML1.Q123"]) {
      let msg = null;
      try { await importString(bad); } catch (e) { msg = e.message; }
      ok(msg && /[ぁ-んァ-ン]/.test(msg), `「${bad}」で日本語のエラーが出ない: ${msg}`);
    }
  },

  "圧縮すると十分に小さくなる（1シーズン後で300KB未満）": async () => {
    const G = newCareer("size", HERO);
    play(G, weeksPerYear());
    const raw = serialize(G);
    const packed = await compress(raw);
    equal(await decompress(packed), raw);
    ok(packed.length < 300000, `圧縮後 ${Math.round(packed.length / 1024)}KB（元 ${Math.round(raw.length / 1024)}KB）`);
  },

  "概要に選手名・球団・年が入る": () => {
    const G = newCareer("sum", HERO);
    const s = saveSummary(G);
    equal(s.name, "山田 太郎");
    equal(s.year, 1);
    ok(s.team.length > 2);
  },

  "古いセーブの slotLog が読み込み時に practiceLog へ引き継がれ、欠損でも落ちない": () => {
    const G = newCareer("slotlog-migrate", HERO);
    const o = JSON.parse(serialize(G));
    const life = o.L.players[o.heroId].life;
    delete life.practiceLog;
    life.slotLog = { spins: 80, gold: 5, rainbow: 1, misses: 60 };
    const restored = deserialize(JSON.stringify(o));
    const p = heroOf(restored);
    equal(p.life.slotLog, undefined);
    equal(JSON.stringify(p.life.practiceLog), JSON.stringify({ count: 80, great: 6, insight: 0, teach: 0 }));

    // slotLog も practiceLog もない場合でも落ちず、そのまま練習できる
    const o2 = JSON.parse(serialize(G));
    delete o2.L.players[o2.heroId].life.practiceLog;
    delete o2.L.players[o2.heroId].life.slotLog;
    const r2 = deserialize(JSON.stringify(o2));
    equal(JSON.stringify(heroOf(r2).life.practiceLog), JSON.stringify({ count: 0, great: 0, insight: 0, teach: 0 }));
    advanceWeek(r2, { action: "batting" });
    equal(heroOf(r2).life.practiceLog.count, 1);
  },

  "古い41週セーブを読み込むと同じ時期・同じ位置へ読み替えられ、2回読み込んでも変わらない": () => {
    // 旧41週の主な週番号と、新しい暦での同じ時期・同じ位置
    equal(remapWeek41(0), phaseWeek("selfTraining", 0));
    equal(remapWeek41(1), phaseWeek("selfTraining", 1));
    equal(remapWeek41(2), phaseWeek("springCamp", 0));
    equal(remapWeek41(9), phaseWeek("seasonFirst", 0));
    equal(remapWeek41(20), phaseWeek("allStar", 0));
    equal(remapWeek41(33), phaseWeek("seasonSecond", 12));
    equal(remapWeek41(35), phaseWeek("postseason", 1));
    equal(remapWeek41(36), phaseWeek("fallCamp", 0));
    equal(remapWeek41(38), phaseWeek("offseason", 0));
    equal(remapWeek41(40), phaseWeek("offseason", 2));

    const G = newCareer("cal41-migrate", HERO);
    const o = JSON.parse(serialize(G));
    delete o.cal; // 旧41週時代のセーブを模擬
    o.L.year = 2;
    o.week = 38; // 旧 offseason 0週目
    o.log = [{ year: 2, week: 9, type: "status", text: "開幕" }, { year: 2, week: 40, type: "contract", text: "年末" }];
    o.paper = {
      seq: 2,
      issues: [{ id: 1, year: 2, week: 35, head: "日本一" }],
      archive: [{ id: 2, year: 1, week: 33, head: "アーカイブ" }],
    };
    const life = o.L.players[o.heroId].life;
    life.p3ActWeek = { year: 2, week: 38 };
    life.contract = { year: 2, score: 50, parts: [], before: 1500, offer: 1800, rate: 0.2, value: 2000, holds: 1, holdWeek: 38, asked: false, done: false };
    life.recent = [{ year: 2, week: 9, level: "active", pa: 10, ab: 10, h: 3, bb: 0, tb: 4 }];
    life.scandal = { pending: true, kind: "night", year: 2, week: 38 };
    life.dilemma = { kind: "cm", year: 2, week: 19, pending: true };
    life.dilemmaLog = [{ year: 2, week: 19, kind: "cm", choice: "decline" }];
    life.injury = { id: "major", name: "重傷", weeksLeft: 10, weeks: 10 };
    life.doctorOffer = { pending: true, year: 2, week: 20, cost: 100 };
    life.captainOffer = { pending: true, year: 2, week: 2 };
    life.mountainCampOffer = { pending: true, year: 2, week: 38 };
    life.encounterPending = { id: "oldMaster", stage: "main", year: 2, week: 38 };
    life.encounters = { oldMaster: { met: true, metYear: 2, chats: 1, regard: 2, lastYear: 2, lastChatYear: 2, lastWeek: 33, done: false } };
    life.items.key.rookieBall = { year: 1, week: 10, from: "初安打" };
    life.items.usedWeek = { abs: (2 - 1) * 41 + 38, ids: ["drink"] };
    life.items.effects = [{ id: "charm", left: 3, until: (2 - 1) * 41 + 38 + 2 }];
    life.lastBirthWeek = 2 * 100 + 35;

    const r1 = deserialize(JSON.stringify(o));
    const p1 = heroOf(r1);
    const off0 = phaseWeek("offseason", 0);
    equal(r1.week, off0);
    equal(weekInfo(r1.week).phase.id, "offseason");
    equal(weekInfo(r1.week).weekInPhase, 0);
    equal(r1.log[0].week, phaseWeek("seasonFirst", 0));
    equal(r1.log[1].week, phaseWeek("offseason", 2));
    equal(r1.paper.issues[0].week, phaseWeek("postseason", 1));
    equal(r1.paper.archive[0].week, phaseWeek("seasonSecond", 12));
    equal(p1.life.p3ActWeek.week, off0);
    equal(p1.life.contract.holdWeek, off0);
    equal(p1.life.recent[0].week, phaseWeek("seasonFirst", 0));
    equal(p1.life.scandal.week, off0);
    equal(p1.life.dilemma.week, phaseWeek("interleague", 2));
    equal(p1.life.dilemmaLog[0].week, phaseWeek("interleague", 2));
    equal(p1.life.doctorOffer.week, phaseWeek("allStar", 0));
    equal(p1.life.captainOffer.week, phaseWeek("springCamp", 0));
    equal(p1.life.mountainCampOffer.week, off0);
    equal(p1.life.encounterPending.week, off0);
    equal(p1.life.encounters.oldMaster.lastWeek, phaseWeek("seasonSecond", 12));
    equal(p1.life.items.key.rookieBall.week, phaseWeek("seasonFirst", 1));
    equal(p1.life.items.usedWeek.abs, absWeekOf(2, off0));
    equal(p1.life.items.effects[0].until, absWeekOf(2, off0) + 2);
    equal(p1.life.lastBirthWeek, 200 + phaseWeek("postseason", 1));

    // 2回読み込んでも変わらない（cal 印で再読み替えされない）
    const savedOnce = serialize(r1);
    const parsedOnce = JSON.parse(savedOnce);
    equal(parsedOnce.cal, weeksPerYear());
    const r2 = deserialize(savedOnce);
    equal(serialize(r2).replace(/"savedAt":\d+/, ""), savedOnce.replace(/"savedAt":\d+/, ""));
  },

  "古いセーブに life.mates がなくても補完され、なくても仲間と練習が動く": () => {
    const G = newCareer("mates-migrate", HERO);
    const o = JSON.parse(serialize(G));
    delete o.L.players[o.heroId].life.mates;
    const restored = deserialize(JSON.stringify(o));
    const p = heroOf(restored);
    equal(JSON.stringify(p.life.mates), "{}");

    // もし実行時に life.mates が欠損したままでも落ちずに「仲間と」練習できる
    delete p.life.mates;
    const mate = Object.values(restored.L.players).find((x) => !x.hero && x.teamId === p.teamId && x.role === "f" && x.id !== p.life.mentor?.id);
    const s = advanceWeek(restored, { action: "batting", mode: "mates", mateId: mate.id });
    equal(s.rep.mate.id, mate.id);
    equal(p.life.mates[mate.id], CONFIG.practice.mates.affinityGain);
  },
};
