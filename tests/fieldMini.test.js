import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import {
  PLAY_TYPES,
  DEFENDER_POSITIONS,
  BASE_POSITIONS,
  darkenHex,
  classifyPlay,
  pickTrajectory,
  renderMiniFieldSvg,
} from "../src/ui/fieldMini.js";
import { ok, equal, deepEqual } from "./assert.js";

function assertValidFieldSvg(svg) {
  const s = svg.trim();
  ok(s.startsWith("<svg"), "SVGが<svgで始まらない");
  ok(s.endsWith("</svg>"), "SVGが</svg>で終わらない");
  ok(s.includes('viewBox="0 0 360 225"'), "viewBoxが360x225でない");
  ok(!s.includes("NaN"), "SVGにNaNが含まれる");
  ok(!s.includes("undefined"), "SVGにundefinedが含まれる");
  ok(!s.includes("null"), "SVGにnullが含まれる");
  ok(s.includes(CONFIG.look.outline), "輪郭線#1e293bが含まれない");
  for (const t of CONFIG.teams) {
    ok(!s.includes(t.city), `球団都市名(${t.city})がSVGに含まれている`);
    ok(!s.includes(t.nickname), `球団名(${t.nickname})がSVGに含まれている`);
  }
  for (const ng of ["STG", "STADIUM", "花田", "柴田", "美咲"]) {
    ok(!s.includes(ng), `参考固有文字列(${ng})がSVGに含まれている`);
  }
}

export const tests = {
  "全12球団・ナイター/デーゲームで有効なSVGを返し球団名を含まない": () => {
    equal(DEFENDER_POSITIONS.length, 9);
    equal(BASE_POSITIONS.length, 3);
    ok(darkenHex("#1e88e5", 0.5).startsWith("#"));
    equal(darkenHex("invalid"), CONFIG.look.outline);

    for (let homeId = 0; homeId < CONFIG.teams.length; homeId++) {
      const awayId = (homeId + 5) % CONFIG.teams.length;
      const svgNight = renderMiniFieldSvg({
        homeTeamId: homeId,
        fieldingTeamId: homeId,
        battingTeamId: awayId,
        score: [2, 3],
        runners: [true, false, false],
      });
      assertValidFieldSvg(svgNight);
      ok(svgNight.includes(CONFIG.teams[homeId].color), "本拠地/守備球団色がSVGに含まれない");
      ok(svgNight.includes(CONFIG.teams[awayId].color), "攻撃球団色がSVGに含まれない");
      ok(svgNight.includes("2 - 3"), "スコア数字がビジョンに表示されていない");
      ok(svgNight.includes('data-time="night"'));
      ok(svgNight.includes("#0f172a"), "ナイター空色が含まれない");
    }

    const svgDay = renderMiniFieldSvg({ homeTeamId: 0, timeOfDay: "day" });
    assertValidFieldSvg(svgDay);
    ok(svgDay.includes('data-time="day"'));
    ok(svgDay.includes("#38bdf8"), "デーゲーム昼空色が含まれない");
  },

  "守備9人と塁上走者の表示が正しく切り替わる": () => {
    const fieldingTeam = CONFIG.teams[3];
    const battingTeam = CONFIG.teams[7];
    const patterns = [
      { runners: [false, false, false], expected: 0 },
      { runners: ["太郎", null, null], expected: 1 },
      { runners: [null, "二郎", null], expected: 1 },
      { runners: [null, null, "三郎"], expected: 1 },
      { runners: ["太郎", null, "三郎"], expected: 2 },
      { runners: ["太郎", "二郎", "三郎"], expected: 3 },
    ];
    for (const pat of patterns) {
      const svg = renderMiniFieldSvg({
        homeTeamId: 3,
        fieldingTeamId: 3,
        battingTeamId: 7,
        runners: pat.runners,
      });
      assertValidFieldSvg(svg);
      const defs = svg.match(/data-defender="/g) || [];
      const runs = svg.match(/data-runner="/g) || [];
      equal(defs.length, 9, "守備9人が描かれていない");
      equal(runs.length, pat.expected, "走者の数が一致しない");
      ok(svg.includes(`fill="${fieldingTeam.color}"`), "守備側球団色が使われていない");
      if (pat.expected > 0) {
        ok(svg.includes(`fill="${battingTeam.color}"`), "走者に攻撃側球団色が使われていない");
      }
    }
  },

  "8種の打席結果分類・軌道アニメーション・シード決定性が機能する": () => {
    equal(PLAY_TYPES.length, 8);
    equal(classifyPlay("1B"), "single");
    equal(classifyPlay("BUNT_HIT"), "single");
    equal(classifyPlay("ROE"), "single");
    equal(classifyPlay("2B"), "double");
    equal(classifyPlay("3B"), "triple");
    equal(classifyPlay("HR"), "homerun");
    equal(classifyPlay("K"), "strikeout");
    equal(classifyPlay("BB"), "walk");
    equal(classifyPlay("SAC"), "groundout");
    equal(classifyPlay("BUNT_FAIL"), "groundout");
    equal(classifyPlay("OUT", { lines: ["センターフライ。"] }), "flyout");
    equal(classifyPlay("OUT", { lines: ["ショートライナー、好捕される。"] }), "flyout");
    equal(classifyPlay("OUT", { lines: ["セカンドゴロ、ダブルプレー…。"] }), "groundout");
    ok(["groundout", "flyout"].includes(classifyPlay("OUT", { seed: "out-seed", paNo: 2 })));
    equal(classifyPlay("INNING_OVER"), null);
    equal(classifyPlay(null), null);

    for (const pt of PLAY_TYPES) {
      const svg = renderMiniFieldSvg({ playType: pt, seed: "test-seed", paNo: 3 });
      assertValidFieldSvg(svg);
      ok(svg.includes(`data-play="${pt}"`));
      ok(svg.includes("anim-draw-arc"), `${pt} に軌道アニメーションクラスがない`);
      ok(svg.includes("anim-burst") || svg.includes("anim-badge-pop"), `${pt} に着弾/結果演出クラスがない`);

      const t1 = pickTrajectory(pt, "same-seed", 5);
      const t2 = pickTrajectory(pt, "same-seed", 5);
      deepEqual(t1, t2, "同じシード・打席番号で軌道が一致しない");
    }

    const dirs = new Set();
    for (let pa = 0; pa < 20; pa++) {
      dirs.add(pickTrajectory("single", "spread-seed", pa).dirIndex);
    }
    ok(dirs.size >= 3, `打席番号を変えても方向が散らばらない(${dirs.size})`);

    const fastSvg = renderMiniFieldSvg({ playType: "homerun", fast: true, seed: "s", paNo: 1 });
    assertValidFieldSvg(fastSvg);
    ok(fastSvg.includes("field-mini-fast"), "fast指定時にfield-mini-fastが付かない");
  },

  "SVGのidが連続呼び出しで重複せずMath.randomを使っていない": () => {
    const ids = [];
    for (let i = 0; i < 20; i++) {
      const svg = renderMiniFieldSvg({ homeTeamId: i % 12, playType: PLAY_TYPES[i % PLAY_TYPES.length], paNo: i });
      const matches = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      ok(matches.length >= 2, "gradient/clipPathのidがない");
      for (const id of matches) {
        ok(!ids.includes(id), `SVGのidが重複している: ${id}`);
        ids.push(id);
      }
    }

    const src = readFileSync(new URL("../src/ui/fieldMini.js", import.meta.url), "utf8");
    ok(!src.includes("Math.random"), "fieldMini.jsにMath.randomが含まれている");
  },
};
