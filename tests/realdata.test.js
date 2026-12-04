import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { createLeague, offseason, teamPlayers } from "../src/core/league/season.js";
import { buildLineup } from "../src/core/league/lineup.js";
import { skillList, applyBatterSkills, applyPitcherSkills } from "../src/core/league/skills.js";
import { breakingFromPitches } from "../src/core/league/pitches.js";
import {
  validateRosterPack, applyRosterPack, clearRosterPack, getActiveRoster, rosterSummary,
} from "../src/core/roster.js";
import {
  kmhToVelocity, gradeToMental, ageOnAprilFirst, parseHand, parseTeamHtml, convertRoster,
} from "../scripts/convert-lib.js";
import { ok, equal, deepEqual } from "./assert.js";

function pitcherCard({ name, num, hand = "右投右打", kmh = 149, con = 70, sta = 65, q = "q010 q100 q200 q340 q420 q530", p1 = "ストレート", p2 = "", p3 = "フォーク", p4 = "カーブ", p5 = "カットボール", s0 = "", role = "先<i>中</i>", grit = "Ｂ", normal = "<b>架空奪三振</b><b>未知投能</b>", tend = "<b>架空傾向</b>" }) {
  const s0Tag = s0 ? `<u class="s0">${s0}</u>` : "";
  return `<b class="p npr ${q}">
    <b><b><b>${name}</b></b><b>${num}</b><b><b>${hand}</b><b>F1</b><b>F2</b></b><b><b>2.00</b><b>5</b><b>1</b><b>0</b><b>0</b><b>.000</b><b>0</b><b>0</b><b>0</b></b></b>
    <b><b>${kmh}</b><b>${con}</b><b>${sta}</b><b><b></b><b></b><b></b><b></b><b></b><b></b><i>${p1}</i><i></i><i>${p2}</i><i>${p3}</i><i>${p4}</i><i>${p5}</i>${s0Tag}</b><b>${role}</b></b>
    <b><b>1</b><b>15</b><b>20</b><b>40</b><b>60</b><b>50</b><b><b>50</b><b></b><b></b><b></b><b></b><b></b><b></b></b><b>50</b><b>投</b></b>
    <b><b><b>架空精神P</b><b>${grit}</b></b><i><b>未知ランク</b><b>Ｃ</b></i></b>
    <b>${normal}</b>
    <b>${tend}</b>
    <b></b><b></b><b></b>
  </b>`;
}

function fielderCard({ name, num, hand = "右投左打", traj = 3, con = 70, pw = 75, spd = 65, arm = 60, fld = 68, pos = "捕", clutch = "Ａ", normal = "<b>架空アーチ</b><b>未知打能</b>", tend = "<b>架空選球</b>" }) {
  return `<b class="b nc" data-view="bat">
    <b><b>${name}</b><b>${num}</b><b><b>${hand}</b><b>F1</b></b><b><b>.280</b><b>10</b><b>40</b><b>5</b></b></b>
    <b><b>${traj}</b><b>${con}</b><b>${pw}</b><b>${spd}</b><b>${arm}</b><b>${fld}</b><b><b></b><b>${fld}</b><b></b><b></b><b></b><b></b><b></b></b><b>${fld}</b><b>${pos}</b></b>
    <b><b><b>架空精神F</b><b>${clutch}</b></b><i><b>未知野手ランク</b><b>Ｂ</b></i></b>
    <b>${normal}</b>
    <b>${tend}</b>
  </b>`;
}

function sampleMeta() {
  const teams = [];
  for (let i = 0; i < 12; i++) {
    teams.push({
      code: `T${i}`,
      id: i,
      league: i < 6 ? 0 : 1,
      city: `架空都市${i + 1}`,
      nickname: `サンプルズ${i + 1}`,
      color: "#112233",
      ink: "#ffffff",
    });
  }
  return {
    label: "サンプル2026",
    baseYear: 2026,
    leagues: [
      { id: 0, name: "星雲リーグ", reading: "せいうん", short: "星" },
      { id: 1, name: "月光リーグ", reading: "げっこう", short: "月" },
    ],
    teams,
    overrides: [
      { team: "T0", number: "99", matchName: "誤記名", name: "補正名", birth: "1996-04-02" },
    ],
    pitchMap: {
      フォーク: "フォーク",
      カーブ: "カーブ",
      カットボール: "カットボール",
      架空落ち球: "フォーク",
      架空曲球: "カーブ",
    },
    skillMap: {
      f: {
        grade: { 架空精神F: "clutch" },
        normal: { 架空アーチ: "slugger" },
        tendency: { 架空選球: "eye" },
      },
      p: {
        grade: { 架空精神P: "grit" },
        normal: { 架空奪三振: "punchout" },
        tendency: {},
      },
    },
  };
}

function buildSampleInput() {
  const meta = sampleMeta();
  const teamHtmls = {};
  const birthdates = [];
  for (let i = 0; i < 12; i++) {
    const code = `T${i}`;
    const cards = [];
    // 投手: 先発7, 中継ぎ5, 抑え1 (計13)
    for (let j = 0; j < 13; j++) {
      const num = j === 12 && i === 0 ? "99" : String(10 + j);
      const name = j === 12 && i === 0 ? "誤記名" : `投手${i}_${j}`;
      const role = j < 7 ? "先<i>中</i>" : j === 7 ? "抑" : "中";
      const s0 = j === 0 ? "シンカー" : j === 1 ? "架空速球" : "";
      const q = j === 2 ? "q010 q100 q200 q350 q430 q520" : "q010 q100 q200 q340 q420 q530";
      const p3 = j === 2 ? "架空落ち球" : "フォーク";
      const p4 = j === 2 ? "カーブ" : "カーブ";
      const p5 = j === 2 ? "フォーク" : "カットボール";
      cards.push(pitcherCard({
        name, num, kmh: 145 + (j % 5) * 3, con: 65 - j, sta: 75 - j * 2,
        role, s0, q, p3, p4, p5, grit: j === 0 ? "Ａ" : "Ｄ",
      }));
      if (!(i === 0 && j === 12) && !(i === 1 && j === 12)) {
        birthdates.push({ team: code, number: num, name, birth: "2000-04-01" });
      }
    }
    // 野手: 14人 (捕2, 一2, 二2, 三2, 遊2, 外4)
    const poses = ["捕", "捕", "一", "一", "二", "二", "三", "三", "遊", "遊", "外", "外", "外", "外"];
    for (let j = 0; j < poses.length; j++) {
      const num = String(30 + j);
      const name = `野手${i}_${j}`;
      cards.push(fielderCard({
        name, num, pos: poses[j], con: 75 - j * 2, pw: 72 - j, spd: 68 - j,
        clutch: j === 0 ? "Ｂ" : "Ｄ",
      }));
      birthdates.push({ team: code, number: num, name, birth: j === 0 ? "1999-04-01" : "1999-04-02" });
    }
    teamHtmls[code] = cards.join("\n<hr>\n");
  }
  return { teamHtmls, birthdates, meta };
}

export const tests = {
  "球速km/h・ランク精神・年齢4月1日・投打の変換": () => {
    equal(kmhToVelocity(125), 1);
    equal(kmhToVelocity(165), 100);
    equal(kmhToVelocity(145), 50);
    equal(gradeToMental("Ａ"), 85);
    equal(gradeToMental("G"), 25);
    equal(gradeToMental(null), 55);
    equal(ageOnAprilFirst("2000-04-01", 2026), 26);
    equal(ageOnAprilFirst("2000-04-02", 2026), 25);
    deepEqual(parseHand("右投左打"), { throws: "R", bats: "L" });
    deepEqual(parseHand("左投両打"), { throws: "L", bats: "S" });
  },

  "サンプルHTMLからロスター変換（補正・欠損・第2ストレート・球種衝突・特能）": () => {
    const { teamHtmls, birthdates, meta } = buildSampleInput();
    const { pack, report } = convertRoster({ teamHtmls, birthdates, meta });

    equal(pack.players.length, 12 * 27);
    equal(report.appliedOverrides.length, 1);
    equal(report.missingBirthdates.length, 1); // T1 の #22 だけ生年月日欠損

    const t0p0 = pack.players.find((p) => p.teamId === 0 && p.name === "投手0_0");
    equal(t0p0.ab.velocity, kmhToVelocity(145));
    equal(t0p0.ab.mental, 85); // 打たれ強さ A -> 85
    equal(t0p0.pitchRole, "sp");
    // 第2ストレート「シンカー」は本作球種にあるので lv:1 で追加
    ok(t0p0.pitches.some((x) => x.name === "シンカー" && x.lv === 1));
    equal(t0p0.ab.breaking, breakingFromPitches(t0p0.pitches));

    const t0p1 = pack.players.find((p) => p.teamId === 0 && p.name === "投手0_1");
    // 「架空速球」は本作にないので入らない
    ok(!t0p1.pitches.some((x) => x.name === "架空速球"));

    const t0p2 = pack.players.find((p) => p.teamId === 0 && p.name === "投手0_2");
    equal(t0p2.pitches.filter((x) => x.name === "フォーク").length, 1);
    equal(t0p2.pitches.find((x) => x.name === "フォーク").lv, 5);
    ok(report.pitchSubstitutions["架空落ち球 → フォーク"] >= 1);
    ok(report.pitchCollisions.some((c) => c.team === "T0" && c.name === "投手0_2" && c.pitch === "フォーク" && c.chosen === 5));

    const fixedP = pack.players.find((p) => p.teamId === 0 && p.number === "99");
    equal(fixedP.name, "補正名");
    equal(fixedP.age, 29); // 1996-04-02 on 2026-04-01

    const t0f0 = pack.players.find((p) => p.teamId === 0 && p.name === "野手0_0");
    equal(t0f0.pos, "捕手");
    equal(t0f0.age, 27); // 1999-04-01
    equal(t0f0.ab.mental, 75); // チャンス B -> 75
    equal(t0f0.trajectory, 3);
    equal(t0f0.skills.clutch, "B");
    equal(t0f0.skills.slugger, true);
    equal(t0f0.skills.eye, true);
    ok(t0f0.extraSkills.some((x) => x.name === "未知打能"));

    const outF = pack.players.find((p) => p.teamId === 0 && p.name === "野手0_10");
    equal(outF.pos, CONFIG.outfieldPos);

    // extraSkills は表示一覧に出るが試合補正には効かない
    const list = skillList(t0f0);
    const extra = list.find((x) => x.name === "未知打能");
    ok(extra && extra.displayOnly);
    const mod = { contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, pitcher: 0 };
    const clean = { ...t0f0, skills: {} };
    applyBatterSkills(mod, clean, { risp: true, leadoff: true, lefty: true });
    equal(mod.contact, 0);
    equal(mod.hitMul, 1);

    const pMod = { contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, pitcher: 0 };
    applyPitcherSkills(pMod, { ...t0p0, skills: {} }, { risp: true, runners: true, lefty: true, inning: 1, firstOfStart: true, bf: 1, pitchKind: "fast" });
    equal(pMod.pitcher, 0);
  },

  "球団データの適用・リーグ入れ替え・ドラフト先選択・架空戻し": () => {
    const { teamHtmls, birthdates, meta } = buildSampleInput();
    const { pack } = convertRoster({ teamHtmls, birthdates, meta });
    const origLeagueName = CONFIG.leagues[0].name;
    const origTeamNick = CONFIG.teams[0].nickname;

    try {
      applyRosterPack(pack);
      equal(CONFIG.leagues[0].name, "星雲リーグ");
      equal(CONFIG.teams[0].nickname, "サンプルズ1");
      equal(rosterSummary(getActiveRoster()).players, 12 * 27);

      const rng = Rng.fromSeed("real-test");
      const L = createLeague(rng);
      equal(L.teams[0].players.length, 27);
      const actF = teamPlayers(L, 0, "active").filter((p) => p.role === "f");
      const actP = teamPlayers(L, 0, "active").filter((p) => p.role === "p");
      equal(actF.length, CONFIG.league.roster.activeFielders);
      equal(actP.length, CONFIG.league.roster.activePitchers);
      ok(actF.filter((p) => p.pos === "捕手").length >= CONFIG.league.roster.minActiveCatchers);

      // 1年目の投手起用では pitchRole === "cl" が抑えに選ばれる
      const lu = buildLineup(teamPlayers(L, 0, "active"), 0);
      equal(lu.closer.pitchRole, "cl");
      ok(lu.rotation.every((p) => p.pitchRole === "sp"));

      // オフを超えると pitchRole は消える
      offseason(L, rng);
      ok(teamPlayers(L, 0).filter((p) => p.role === "p").every((p) => !p.pitchRole));

      // 主人公作成で希望球団が選ばれる
      const G = newCareer("pick-team", { name: "新人", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 8 });
      equal(heroOf(G).teamId, 8);
    } finally {
      clearRosterPack();
    }

    equal(getActiveRoster(), null);
    equal(CONFIG.leagues[0].name, origLeagueName);
    equal(CONFIG.teams[0].nickname, origTeamNick);
  },

  "不正なロスターパックはエラーになる": () => {
    let threw = false;
    try { validateRosterPack({ format: "wrong" }); } catch { threw = true; }
    ok(threw);
  },
};
