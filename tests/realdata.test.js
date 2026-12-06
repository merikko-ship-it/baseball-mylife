import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { createLeague, offseason, teamPlayers } from "../src/core/league/season.js";
import { buildLineup } from "../src/core/league/lineup.js";
import { availableTendencies } from "../src/core/hero/meeting.js";
import {
  skillList, skillDef, skillDisplayName, tendencyList, tendencyDef,
  applyBatterSkills, applyPitcherSkills,
} from "../src/core/league/skills.js";
import { breakingFromPitches } from "../src/core/league/pitches.js";
import {
  validateRosterPack, applyRosterPack, clearRosterPack, getActiveRoster, rosterSummary,
} from "../src/core/roster.js";
import {
  kmhToVelocity, applyAbilityShift, gradeToMental, ageOnAprilFirst, parseHand, parseTeamHtml, convertRoster,
} from "../scripts/convert-lib.js";
import { ok, equal, deepEqual } from "./assert.js";

function pitcherCard({ name, num, hand = "右投右打", kmh = 149, con = 70, sta = 65, q = "q010 q100 q200 q340 q420 q530", p1 = "ストレート", p2 = "", p3 = "フォーク", p4 = "カーブ", p5 = "カットボール", s0 = "", role = "先<i>中</i>", grit = "Ｂ", normal = "<b>架空奪三振</b><b>架空キレ級</b>", tend = "<b>架空速球中心</b>" }) {
  const s0Tag = s0 ? `<u class="s0">${s0}</u>` : "";
  return `<b class="p npr ${q}">
    <b><b><b>${name}</b></b><b>${num}</b><b><b>${hand}</b><b>F1</b><b>F2</b></b><b><b>2.00</b><b>5</b><b>1</b><b>0</b><b>0</b><b>.000</b><b>0</b><b>0</b><b>0</b></b></b>
    <b><b>${kmh}</b><b>${con}</b><b>${sta}</b><b><b></b><b></b><b></b><b></b><b></b><b></b><i>${p1}</i><i></i><i>${p2}</i><i>${p3}</i><i>${p4}</i><i>${p5}</i>${s0Tag}</b><b>${role}</b></b>
    <b><b>1</b><b>15</b><b>20</b><b>40</b><b>60</b><b>50</b><b><b>50</b><b></b><b></b><b></b><b></b><b></b><b></b></b><b>50</b><b>投</b></b>
    <b><b><b>架空精神P</b><b>${grit}</b></b><i><b>架空回復</b><b>Ｃ</b></i></b>
    <b>${normal}</b>
    <b>${tend}</b>
    <b></b><b></b><b></b>
  </b>`;
}

function fielderCard({ name, num, hand = "右投左打", traj = 3, con = 70, pw = 75, spd = 65, arm = 60, fld = 68, pos = "捕", clutch = "Ａ", normal = "<b>架空アーチ</b><b>架空球団1対策</b>", tend = "<b>架空選球</b><b>架空早打</b>" }) {
  return `<b class="b nc" data-view="bat">
    <b><b>${name}</b><b>${num}</b><b><b>${hand}</b><b>F1</b></b><b><b>.280</b><b>10</b><b>40</b><b>5</b></b></b>
    <b><b>${traj}</b><b>${con}</b><b>${pw}</b><b>${spd}</b><b>${arm}</b><b>${fld}</b><b><b></b><b>${fld}</b><b></b><b></b><b></b><b></b><b></b></b><b>${fld}</b><b>${pos}</b></b>
    <b><b><b>架空精神F</b><b>${clutch}</b></b><i><b>架空配球</b><b>Ｂ</b></i></b>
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
    skillNames: {
      bite: "架空キレ",
      rival: "架空球団対策",
    },
    skillMap: {
      f: {
        grade: { 架空精神F: "clutch", 架空配球: "catcherLead" },
        normal: { 架空アーチ: "slugger", 架空球団1対策: { id: "rival", rivalTeam: 1 } },
        tendency: { 架空選球: "eye", 架空早打: "tFreeSwing" },
      },
      p: {
        grade: { 架空精神P: "grit", 架空回復: "recovery" },
        normal: { 架空奪三振: "punchout", 架空キレ級: { id: "bite", value: "C" } },
        tendency: { 架空速球中心: "tPower" },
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
    // 2026-12-07：120＋0.5×能力（50＝145km/h、100＝170km/h）
    equal(kmhToVelocity(120), 1);
    equal(kmhToVelocity(170), 100);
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
    equal(t0p0.ab.mental, 85); // 精神対応 A -> 85
    equal(t0p0.pitchRole, "sp");
    equal(t0p0.skills.bite, "C");
    equal(t0p0.skills.recovery, "C");
    equal(t0p0.tendencies.tPower, true);
    ok(!("tPower" in t0p0.skills));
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
    equal(t0f0.ab.mental, 75); // 精神対応 B -> 75
    equal(t0f0.trajectory, 3);
    equal(t0f0.skills.clutch, "B");
    equal(t0f0.skills.catcherLead, "B");
    equal(t0f0.skills.slugger, true);
    equal(t0f0.skills.rival, true);
    equal(t0f0.rivalTeam, 1);
    equal(t0f0.skills.eye, true);
    equal(t0f0.tendencies.tFreeSwing, true);
    ok(!("tFreeSwing" in t0f0.skills));
    ok(pack.players.every((p) => p.extraSkills === undefined), "extraSkills は生成されない");

    equal(pack.skillNames.clutch, "架空精神F");
    equal(pack.skillNames.slugger, "架空アーチ");
    equal(pack.skillNames.bite, "架空キレ");
    equal(pack.skillNames.rival, "架空球団対策");
    equal(pack.tendencyNames.tFreeSwing, "架空早打");
    equal(pack.tendencyNames.tPower, "架空速球中心");
    equal(pack.rivalTeamNames["1"], "架空球団1対策");

    const outF = pack.players.find((p) => p.teamId === 0 && p.name === "野手0_10");
    equal(outF.pos, CONFIG.outfieldPos);

    const mod = { contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, pitcher: 0 };
    const clean = { ...t0f0, skills: {} };
    applyBatterSkills(mod, clean, { risp: true, leadoff: true, lefty: true });
    equal(mod.contact, 0);
    equal(mod.hitMul, 1);

    const pMod = { contact: 0, power: 0, speed: 0, mental: 0, bbMul: 1, kMul: 1, hitMul: 1, hrMul: 1, pitcher: 0 };
    applyPitcherSkills(pMod, { ...t0p0, skills: {} }, { risp: true, runners: true, lefty: true, inning: 1, firstOfStart: true, bf: 1, pitchKind: "fast" });
    equal(pMod.pitcher, 0);
  },

  "球団データの適用・リーグ入れ替え・ドラフト先選択・読み込み中の名前切替・架空戻し": () => {
    const { teamHtmls, birthdates, meta } = buildSampleInput();
    const { pack } = convertRoster({ teamHtmls, birthdates, meta });
    const origLeagueName = CONFIG.leagues[0].name;
    const origTeamNick = CONFIG.teams[0].nickname;
    const origSluggerName = skillDef("slugger").name;
    const origBiteName = skillDef("bite").name;
    const origRivalName = skillDef("rival").name;
    const origFreeSwingName = tendencyDef("tFreeSwing").name;
    const origPowerName = tendencyDef("tPower").name;

    try {
      applyRosterPack(pack);
      equal(CONFIG.leagues[0].name, "星雲リーグ");
      equal(CONFIG.teams[0].nickname, "サンプルズ1");
      equal(rosterSummary(getActiveRoster()).players, 12 * 27);

      // 適用中だけパック側の表示名になる
      equal(skillDef("slugger").name, "架空アーチ");
      equal(skillDef("bite").name, "架空キレ");
      equal(skillDef("rival").name, "架空球団対策");
      equal(tendencyDef("tFreeSwing").name, "架空早打");
      equal(tendencyDef("tPower").name, "架空速球中心");
      equal(availableTendencies({ role: "f" }).find((d) => d.id === "tFreeSwing").name, "架空早打");

      const rng = Rng.fromSeed("real-test");
      const L = createLeague(rng);
      equal(L.teams[0].players.length, 27);
      const actF = teamPlayers(L, 0, "active").filter((p) => p.role === "f");
      const actP = teamPlayers(L, 0, "active").filter((p) => p.role === "p");
      equal(actF.length, CONFIG.league.roster.activeFielders);
      equal(actP.length, CONFIG.league.roster.activePitchers);
      ok(actF.filter((p) => p.pos === "捕手").length >= CONFIG.league.roster.minActiveCatchers);

      // リーグ選手に tendencies・rivalTeam が引き継がれ、表示名が切り替わる
      const lf = teamPlayers(L, 0).find((p) => p.name === "野手0_0");
      equal(lf.rivalTeam, 1);
      equal(lf.extraSkills, undefined);
      const sk = skillList(lf);
      equal(sk.find((x) => x.id === "slugger").name, "架空アーチ");
      equal(sk.find((x) => x.id === "rival").name, "架空球団1対策");
      equal(skillDisplayName("rival", lf), "架空球団1対策");
      equal(tendencyList(lf).find((x) => x.id === "tFreeSwing").name, "架空早打");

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
    equal(skillDef("slugger").name, origSluggerName);
    equal(skillDef("bite").name, origBiteName);
    equal(skillDef("rival").name, origRivalName);
    equal(tendencyDef("tFreeSwing").name, origFreeSwingName);
    equal(tendencyDef("tPower").name, origPowerName);
    equal(CONFIG.skills.rivalTeamNames, undefined);
    const sampleP = { skills: { slugger: true, rival: true }, rivalTeam: 1, tendencies: { tFreeSwing: true } };
    equal(skillList(sampleP).find((x) => x.id === "slugger").name, origSluggerName);
    equal(skillList(sampleP).find((x) => x.id === "rival").name, origRivalName);
    equal(tendencyList(sampleP).find((x) => x.id === "tFreeSwing").name, origFreeSwingName);
  },

  "表示名マップがない旧形式ロスターパックでも読み込め、オリジナル名のまま動く": () => {
    const { teamHtmls, birthdates, meta } = buildSampleInput();
    const { pack } = convertRoster({ teamHtmls, birthdates, meta });
    delete pack.skillNames;
    delete pack.tendencyNames;
    delete pack.rivalTeamNames;
    const origSluggerName = skillDef("slugger").name;
    const origFreeSwingName = tendencyDef("tFreeSwing").name;

    try {
      applyRosterPack(pack);
      equal(skillDef("slugger").name, origSluggerName);
      equal(tendencyDef("tFreeSwing").name, origFreeSwingName);
      equal(CONFIG.skills.rivalTeamNames, undefined);
    } finally {
      clearRosterPack();
    }
  },

  "未対応の特殊能力・作戦の傾向は変換時にエラーになり、不正なロスターパックは検証で弾かれる": () => {
    const { teamHtmls, birthdates, meta } = buildSampleInput();
    teamHtmls.T0 = teamHtmls.T0.replace("架空アーチ", "未登録の特殊能力X");
    let convThrew = false;
    try { convertRoster({ teamHtmls, birthdates, meta }); } catch { convThrew = true; }
    ok(convThrew, "未対応の特殊能力でエラーにならない");

    const badTend = buildSampleInput();
    badTend.teamHtmls.T0 = badTend.teamHtmls.T0.replace("架空早打", "未登録の傾向X");
    let tendThrew = false;
    try { convertRoster(badTend); } catch { tendThrew = true; }
    ok(tendThrew, "未対応の作戦の傾向でエラーにならない");

    let threw = false;
    try { validateRosterPack({ format: "wrong" }); } catch { threw = true; }
    ok(threw);

    const { pack } = convertRoster(buildSampleInput());
    pack.skillNames = ["invalid"];
    let mapThrew = false;
    try { validateRosterPack(pack); } catch { mapThrew = true; }
    ok(mapThrew, "配列の skillNames を弾けていない");
  },

  "abilityShift による能力補正（加算・1〜100クランプ・未指定キー維持・順位保持）": () => {
    const base = { contact: 50, power: 40, speed: 5, arm: 95, fielding: 60, mental: 55 };
    deepEqual(applyAbilityShift(base, null), base);
    deepEqual(applyAbilityShift(base, { contact: 10, power: -4, speed: -9, arm: 10 }), {
      contact: 60, power: 36, speed: 1, arm: 100, fielding: 60, mental: 55,
    });

    const plainInput = buildSampleInput();
    const { pack: plainPack } = convertRoster(plainInput);

    const shiftedInput = buildSampleInput();
    shiftedInput.meta.abilityShift = { contact: 10, power: -4, velocity: -5, speed: -9 };
    // T0 に極端な値（ミート95・走力5、球速120km/h）を足してクランプも確かめる
    shiftedInput.teamHtmls.T0 += "\n<hr>\n" + fielderCard({
      name: "極端野手", num: "77", con: 95, pw: 3, spd: 5, arm: 60, fld: 60,
    }) + "\n<hr>\n" + pitcherCard({
      name: "極端投手", num: "78", kmh: 120, con: 50, sta: 50,
    });
    const { pack: shiftedPack, report } = convertRoster(shiftedInput);
    deepEqual(report.abilityShift, { contact: 10, power: -4, velocity: -5, speed: -9 });

    // 通常範囲の選手：指定キーのみ同じ幅で動き、選手間の差と未指定キーが保たれる
    const f0Plain = plainPack.players.find((p) => p.teamId === 0 && p.name === "野手0_0");
    const f0Shift = shiftedPack.players.find((p) => p.teamId === 0 && p.name === "野手0_0");
    const f1Plain = plainPack.players.find((p) => p.teamId === 0 && p.name === "野手0_1");
    const f1Shift = shiftedPack.players.find((p) => p.teamId === 0 && p.name === "野手0_1");
    equal(f0Shift.ab.contact, f0Plain.ab.contact + 10);
    equal(f0Shift.ab.power, f0Plain.ab.power - 4);
    equal(f0Shift.ab.speed, f0Plain.ab.speed - 9);
    equal(f0Shift.ab.arm, f0Plain.ab.arm);
    equal(f0Shift.ab.fielding, f0Plain.ab.fielding);
    equal(f0Shift.ab.mental, f0Plain.ab.mental);
    equal(f0Shift.ab.contact - f1Shift.ab.contact, f0Plain.ab.contact - f1Plain.ab.contact);

    const p0Plain = plainPack.players.find((p) => p.teamId === 0 && p.name === "投手0_0");
    const p0Shift = shiftedPack.players.find((p) => p.teamId === 0 && p.name === "投手0_0");
    const p1Plain = plainPack.players.find((p) => p.teamId === 0 && p.name === "投手0_1");
    const p1Shift = shiftedPack.players.find((p) => p.teamId === 0 && p.name === "投手0_1");
    equal(p0Shift.ab.velocity, p0Plain.ab.velocity - 5);
    equal(p0Shift.ab.control, p0Plain.ab.control);
    equal(p0Shift.ab.stamina, p0Plain.ab.stamina);
    equal(p0Shift.ab.breaking, p0Plain.ab.breaking);
    equal(p0Shift.ab.mental, p0Plain.ab.mental);
    equal(p0Shift.ab.velocity - p1Shift.ab.velocity, p0Plain.ab.velocity - p1Plain.ab.velocity);

    // 極端な値は 1〜100 に収まる
    const extF = shiftedPack.players.find((p) => p.teamId === 0 && p.name === "極端野手");
    equal(extF.ab.contact, 100);
    equal(extF.ab.power, 1);
    equal(extF.ab.speed, 1);
    const extP = shiftedPack.players.find((p) => p.teamId === 0 && p.name === "極端投手");
    equal(extP.ab.velocity, 1);
  },
};
