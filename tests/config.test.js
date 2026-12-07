import { CONFIG, weeksPerYear, teamName } from "../src/core/config.js";
import { weekInfo, weekLabel } from "../src/core/calendar.js";
import { ok, equal } from "./assert.js";

export const tests = {
  "1年は51週で、1〜12月が各1回ずつ連続で出現する": () => {
    equal(weeksPerYear(), 51);
    const seen = [];
    for (let w = 0; w < weeksPerYear(); w++) {
      const m = weekInfo(w).month;
      if (seen[seen.length - 1] !== m) seen.push(m);
    }
    equal(seen.join(","), "1,2,3,4,5,6,7,8,9,10,11,12");
    equal(weekLabel(1, weeksPerYear() - 1), "1年目 12月 第5週");
  },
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
