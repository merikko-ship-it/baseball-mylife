import { CONFIG, weeksPerYear, teamName } from "../src/core/config.js";
import { ok, equal } from "./assert.js";

export const tests = {
  "1年は41週": () => equal(weeksPerYear(), 41),
  "試合のある週は24週（143試合を週6前後で）": () => {
    const w = CONFIG.calendar.filter((p) => p.games === "league" || p.games === "interleague").reduce((s, p) => s + p.weeks, 0);
    equal(w, 24);
  },
  "ドラフト区分の型の割合は合計100": () => {
    for (const d of CONFIG.draftClasses) equal(d.typeWeights.reduce((a, b) => a + b, 0), 100, d.name);
  },
  "スロットの結果は小さい順": () => {
    const v = CONFIG.slot.results.map((r) => r.value);
    ok(v.every((x, i) => i === 0 || x > v[i - 1]));
  },
  "12球団が各リーグ6つずつ、名前の重なりなし": () => {
    equal(CONFIG.teams.length, 12);
    for (const lg of CONFIG.leagues) equal(CONFIG.teams.filter((t) => t.league === lg.id).length, 6, lg.name);
    const names = CONFIG.teams.map((_, i) => teamName(i));
    equal(new Set(names).size, 12);
    CONFIG.teams.forEach((t, i) => equal(t.id, i, "id と並び順がずれている"));
  },
  "球団の正式名": () => equal(teamName(6), "名古屋オルカズ"),
};
