import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CONFIG } from "../src/core/config.js";
import { PAPER_NAME } from "../src/core/newspaper.js";
import { seasonDays } from "../src/core/league/schedule.js";
import { ACTION_ICON } from "../src/ui/format.js";
import { avatarSvg } from "../src/ui/avatar.js";
import {
  FX_TIMING,
  prefersReducedMotion,
  isWalkoffPa,
  isGameEndingWinPa,
  isClinchGame,
  detectBigMoment,
  isBigMatchup,
  shouldShowClash,
  hasHeroSummaryHr,
  planSummaryHrFlash,
  findOpponentPlayer,
  renderClashMarkup,
  collectPracticeCutins,
  shouldShowPracticeCutin,
  renderPracticeCutinMarkup,
} from "../src/ui/fx.js";
import { ok, equal } from "./assert.js";

function assertCleanSvg(svg) {
  const s = svg.trim();
  ok(s.startsWith("<svg"), "SVGが<svgで始まらない");
  ok(s.endsWith("</svg>"), "SVGが</svg>で終わらない");
  ok(!s.includes("NaN") && !s.includes("undefined") && !s.includes("null"), "不正値を含む");
  ok(s.includes(CONFIG.look.outline), "輪郭線#1e293bがない");
  for (const t of CONFIG.teams) {
    ok(!s.includes(t.city) && !s.includes(t.nickname), `SVGに球団名(${t.city}${t.nickname})が混入`);
  }
}

function makeLeagueForClinch(day, records) {
  return {
    phase: "regular",
    day,
    teams: records.map(([id, w, l, t = 0], idx) => ({
      id,
      league: idx < 6 ? 0 : 1,
      rec: { w, l, t },
    })),
  };
}

export const tests = {
  "avatarSvgのexpression seriousで真剣な目・吊り眉・真一文字の口を描画し既存出力を壊さない": () => {
    const hero = { id: 10, teamId: 0, number: 7, name: "主人公", age: 24 };
    const normal = avatarSvg(hero, { size: 56, condition: 4, blink: false });
    const serious = avatarSvg(hero, { size: 56, condition: 4, expression: "serious", mark: "sparkle", blink: false });
    const gloomSerious = avatarSvg(hero, { size: 56, condition: 0, expression: "serious", mark: "anger", blink: false });

    assertCleanSvg(normal);
    assertCleanSvg(serious);
    assertCleanSvg(gloomSerious);
    ok(normal !== serious, "seriousでも通常と同じ出力になっている");
    ok(serious.includes('stroke-width="3" stroke-linecap="round"/>'), "seriousの真一文字の口がない");
    ok(/M\d+,85 L\d+,90/.test(serious), "seriousの吊り眉がない");
    ok(!gloomSerious.includes('fill="url(#gloom-'), "serious時に青ざめグラデが残っている");
    ok(serious.includes("anim-manga-pulse"), "漫符が含まれていない");
  },

  "detectBigMomentが本塁打・サヨナラ・優勝決定と相手HR・fast・reducedMotionを正しく判定する": () => {
    const heroHr = detectBigMoment({ pitching: false, top: true, inning: 4, score: [1, 2], after: { ev: "HR", outs: 1, score: [2, 2] } });
    equal(heroHr.trigger, true);
    equal(heroHr.reason, "homerun");
    equal(heroHr.shake, true);
    equal(heroHr.flash, true);
    equal(heroHr.flashMs, FX_TIMING.flashNormalMs);

    const oppHr = detectBigMoment({ pitching: true, top: false, inning: 4, score: [2, 1], after: { ev: "HR", outs: 1, score: [2, 3] } });
    equal(oppHr.trigger, false);
    equal(oppHr.shake, false);
    equal(oppHr.flash, false);

    const walkoffSingle = { pitching: false, top: false, inning: 9, score: [3, 3], after: { ev: "1B", outs: 1, score: [3, 4] } };
    equal(isWalkoffPa(walkoffSingle), true);
    const walkoffMoment = detectBigMoment(walkoffSingle);
    equal(walkoffMoment.trigger, true);
    equal(walkoffMoment.reason, "walkoff");
    equal(walkoffMoment.shake, true);

    const oppWalkoff = { pitching: true, top: false, inning: 9, score: [4, 4], after: { ev: "1B", outs: 1, score: [4, 5] } };
    equal(isWalkoffPa(oppWalkoff), false);
    equal(detectBigMoment(oppWalkoff).trigger, false);

    const clinchBatter = detectBigMoment({ pitching: false, top: false, inning: 9, score: [2, 2], after: { ev: "1B", outs: 2, score: [2, 3] } }, { clinchGame: true });
    equal(clinchBatter.trigger, true);
    equal(clinchBatter.reason, "clinch");

    const clinchPitcher = detectBigMoment({ pitching: true, top: true, my: 1, inning: 9, score: [1, 3], after: { ev: "K", outs: 3, score: [1, 3] } }, { clinchGame: true });
    equal(isGameEndingWinPa({ pitching: true, top: true, my: 1, inning: 9, score: [1, 3], after: { ev: "K", outs: 3, score: [1, 3] } }), true);
    equal(clinchPitcher.trigger, true);
    equal(clinchPitcher.reason, "clinch");

    const fastHr = detectBigMoment({ pitching: false, top: true, inning: 3, score: [0, 0], after: { ev: "HR", outs: 0, score: [1, 0] } }, { fast: true });
    equal(fastHr.trigger, true);
    equal(fastHr.shake, false);
    equal(fastHr.flash, true);
    equal(fastHr.flashMs, FX_TIMING.flashFastMs);

    const reducedHr = detectBigMoment({ pitching: false, top: true, inning: 3, score: [0, 0], after: { ev: "HR", outs: 0, score: [1, 0] } }, { reducedMotion: true });
    equal(reducedHr.trigger, true);
    equal(reducedHr.shake, false);
    equal(reducedHr.flash, false);
  },

  "isClinchGameがマジック1・直接対決・確定済み・序盤・シーズン終了後を識別する": () => {
    const total = seasonDays(CONFIG);
    const L1 = makeLeagueForClinch(total - 2, [
      [0, 88, 53],
      [1, 86, 55],
      [2, 70, 71],
      [3, 68, 73],
      [4, 60, 81],
      [5, 55, 86],
    ]);
    equal(isClinchGame(L1, 0, 2), true, "マジック1で勝てば確定");

    const L2 = makeLeagueForClinch(total - 2, [
      [0, 87, 54],
      [1, 86, 55],
      [2, 70, 71],
      [3, 68, 73],
      [4, 60, 81],
      [5, 55, 86],
    ]);
    equal(isClinchGame(L2, 0, 1), true, "2位との直接対決で勝てば確定");
    equal(isClinchGame(L2, 0, 2), false, "2位以外が相手ならまだ確定しない");

    const LDone = makeLeagueForClinch(total - 1, [
      [0, 90, 52],
      [1, 86, 56],
      [2, 70, 72],
      [3, 68, 74],
      [4, 60, 82],
      [5, 55, 87],
    ]);
    equal(isClinchGame(LDone, 0, 2), false, "すでに優勝確定済みならfalse");

    const LEarly = makeLeagueForClinch(10, [
      [0, 8, 2],
      [1, 7, 3],
      [2, 5, 5],
      [3, 5, 5],
      [4, 3, 7],
      [5, 2, 8],
    ]);
    equal(isClinchGame(LEarly, 0, 1), false, "序盤はfalse");
    equal(isClinchGame(makeLeagueForClinch(total, [[0, 90, 53], [1, 85, 58]]), 0, 1), false, "終了後はfalse");
  },

  "isBigMatchupとshouldShowClashが勝負どころ条件とfast設定を判定する": () => {
    equal(isBigMatchup({ inning: 7, bases: [null, "二塁", null], rival: null }), true);
    equal(isBigMatchup({ inning: 9, bases: [null, null, "三塁"], rival: null }), true);
    equal(isBigMatchup({ inning: 6, bases: [null, "二塁", "三塁"], rival: null }), false);
    equal(isBigMatchup({ inning: 8, bases: ["一塁", null, null], rival: null }), false);
    equal(isBigMatchup({ inning: 1, bases: [null, null, null], rival: "ライバル 太郎" }), true);
    equal(isBigMatchup({ pitching: true, inning: 8, bases: [null, "二塁", null], rival: null }), true);

    equal(shouldShowClash({ inning: 7, bases: [null, "二塁", null], rival: null }, { fast: false }), true);
    equal(shouldShowClash({ inning: 7, bases: [null, "二塁", null], rival: null }, { fast: true }), false);
    equal(shouldShowClash({ inning: 1, bases: [null, null, null], rival: "ライバル 太郎" }, { fast: true }), false);
  },

  "おまかせ週まとめの控えめ白フラッシュが野手HRのみ反応し投手被弾や非おまかせを除外する": () => {
    const batter = { role: "f" };
    const pitcher = { role: "p" };
    const sumBatterHr = { perf: { active: { pa: 12, hr: 1 }, farm: { pa: 0, hr: 0 } } };
    const sumPitcherAllowedHr = { perf: { active: { out: 21, hr: 2 } } };

    equal(hasHeroSummaryHr(sumBatterHr, batter), true);
    equal(hasHeroSummaryHr(sumPitcherAllowedHr, pitcher), false);

    const autoPlan = planSummaryHrFlash(sumBatterHr, batter, { gameMode: "auto", fast: false, reducedMotion: false });
    equal(autoPlan.flash, true);
    equal(autoPlan.subtle, true);
    equal(autoPlan.flashMs, FX_TIMING.flashSubtleNormalMs);

    const autoFastPlan = planSummaryHrFlash(sumBatterHr, batter, { gameMode: "auto", fast: true, reducedMotion: false });
    equal(autoFastPlan.flash, true);
    equal(autoFastPlan.flashMs, FX_TIMING.flashSubtleFastMs);

    equal(planSummaryHrFlash(sumBatterHr, batter, { gameMode: "live" }).flash, false);
    equal(planSummaryHrFlash(sumBatterHr, batter, { gameMode: "direct" }).flash, false);
    equal(planSummaryHrFlash(sumBatterHr, batter, { gameMode: "auto", reducedMotion: true }).flash, false);
    equal(planSummaryHrFlash(sumPitcherAllowedHr, pitcher, { gameMode: "auto" }).flash, false);
  },

  "findOpponentPlayerとrenderClashMarkupが両者の顔SVG・球団色・エスケープを正しく出力する": () => {
    ok(FX_TIMING.clashNormalMs >= 1000 && FX_TIMING.clashNormalMs <= 1500, "カットイン表示時間が1〜1.5秒の範囲外");
    equal(prefersReducedMotion(null), false);

    const hero = { id: 1, teamId: 7, number: 51, name: "主人公 <テスト>", age: 25, role: "f" };
    const opp = { id: 2, teamId: 3, number: 18, name: "相手投手", age: 27, role: "p" };
    const G = {
      L: {
        teams: { 3: { players: [2] }, 7: { players: [1] } },
        players: { 1: hero, 2: opp },
      },
    };
    const info = {
      pitching: false,
      inning: 8,
      top: true,
      my: 0,
      teams: [7, 3],
      order: 4,
      batter: hero.name,
      rival: opp.name,
      pitcher: { name: opp.name, type: "本格派", pitches: ["ストレート"] },
    };

    equal(findOpponentPlayer(G, info), opp);
    const fallbackOpp = findOpponentPlayer({ L: { teams: {}, players: {} } }, info);
    equal(fallbackOpp.teamId, 3);
    equal(fallbackOpp.name, opp.name);

    const html = renderClashMarkup({ hero, opponent: opp, info });
    const svgs = html.match(/<svg[\s\S]*?<\/svg>/g) || [];
    equal(svgs.length, 2, "カットイン内のSVGが2つでない");
    for (const s of svgs) assertCleanSvg(s);

    ok(html.includes(`background:${CONFIG.teams[3].color};color:${CONFIG.teams[3].ink}`));
    ok(html.includes(`background:${CONFIG.teams[7].color};color:${CONFIG.teams[7].ink}`));
    ok(html.includes("主人公 &lt;テスト&gt;"), "HTMLエスケープが効いていない");
    ok(html.includes("タップで飛ばす"));
    for (const ng of ["山本", "花田", "柴田", "RIVAL ACE", "CHANCE!!"]) {
      ok(!html.includes(ng), `参考固有文字列(${ng})が含まれている`);
    }
  },

  "style.cssとindex.htmlに大一番演出の定義とfx.js preloadが含まれる": () => {
    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    for (const token of [
      ".anim-card-shake",
      "@keyframes cardShake",
      ".anim-white-flash",
      "@keyframes whiteFlash",
      ".fx-clash-overlay",
      ".anim-clash-left",
      ".anim-clash-right",
      "@keyframes slideFromLeft",
      "@keyframes slideFromRight",
      ".fx-flash-overlay { display: none; }",
    ]) {
      ok(css.includes(token), `css/style.css に ${token} がない`);
    }
    ok(html.includes('href="src/ui/fx.js"'), "index.html に src/ui/fx.js の modulepreload がない");
  },

  "練習カットインが大成功・ひらめき・伝授とfast設定を正しく判定・描画する": () => {
    const mate = { id: 42, teamId: 2, number: 5, name: "先輩 <指導>", age: 33, role: "f" };
    const G = { L: { players: { 42: mate } } };
    const rep = {
      great: true,
      skillEvents: [
        { type: "cue", text: "きっかけがたまった" },
        { type: "learn", text: "「チャンス」が B に上がった！" },
      ],
      taught: {
        fromId: 42,
        fromName: mate.name,
        text: "先輩 <指導>から特殊能力「初球」を伝授された！",
      },
    };
    const items = collectPracticeCutins(rep, G);
    equal(items.length, 3);
    equal(items[0].kind, "great");
    equal(items[1].kind, "insight");
    equal(items[2].kind, "teach");
    equal(items[2].player, mate);

    equal(shouldShowPracticeCutin(rep, { fast: false, G }), true);
    equal(shouldShowPracticeCutin(rep, { fast: true, G }), false);
    equal(shouldShowPracticeCutin({ great: false, skillEvents: [{ type: "cue", text: "のみ" }], taught: null }, { fast: false, G }), false);

    const goldHtml = renderPracticeCutinMarkup(items[0]);
    ok(goldHtml.includes("is-gold") && goldHtml.includes("大成功！"));
    const insightHtml = renderPracticeCutinMarkup(items[1]);
    ok(insightHtml.includes("is-insight") && insightHtml.includes("ひらめいた！"));
    const teachHtml = renderPracticeCutinMarkup(items[2]);
    ok(teachHtml.includes("is-teach") && teachHtml.includes("先輩 &lt;指導&gt;から伝授された！"));
    const svgs = teachHtml.match(/<svg[\s\S]*?<\/svg>/g) || [];
    equal(svgs.length, 1);
    assertCleanSvg(svgs[0]);

    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    for (const token of [".fx-practice-overlay", ".fx-practice-card", "@keyframes practicePop", ".mate-card", ".gain-bar", ".practice-log-grid"]) {
      ok(css.includes(token), `css/style.css に ${token} がない`);
    }
  },

  "新聞名コマイスポーツ・ACTION_ICON網羅・UIのスロット表記除去": () => {
    equal(PAPER_NAME, "コマイスポーツ");
    for (const a of CONFIG.actions) {
      ok(typeof ACTION_ICON[a.id] === "string" && ACTION_ICON[a.id].length > 0, `ACTION_ICON[${a.id}] がない`);
    }
    for (const mode of ["normal", "hard", "mates"]) {
      ok(typeof ACTION_ICON[mode] === "string" && ACTION_ICON[mode].length > 0, `ACTION_ICON[${mode}] がない`);
    }
    const uiDir = new URL("../src/ui/", import.meta.url).pathname;
    const walk = (dir) => {
      const out = [];
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, ent.name);
        if (ent.isDirectory()) {
          if (ent.name !== "svg") out.push(...walk(p));
        } else if (ent.name.endsWith(".js") && !p.endsWith("/screens/retire.js")) {
          out.push(p);
        }
      }
      return out;
    };
    for (const file of walk(uiDir)) {
      const text = readFileSync(file, "utf8");
      ok(!text.includes("スロット"), `${file} に「スロット」が残っている`);
      ok(!text.includes("虹"), `${file} に「虹」が残っている`);
    }
  },
};
