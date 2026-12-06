import { CONFIG } from "../src/core/config.js";
import {
  formatVelocity,
  velocityDeltaKmh,
  velocityNextKmhProgress,
  breakingLvGain,
  formatPitchSummary,
  pitchDirection,
  layoutPitchChart,
  renderPitchChartSvg,
  renderPitchMeterSvg,
} from "../src/ui/pitchView.js";
import { ok, equal } from "./assert.js";

function assertValidSvg(svg, expectedColors = []) {
  const s = svg.trim();
  ok(s.startsWith("<svg"), "SVGが<svgで始まらない");
  ok(s.endsWith("</svg>"), "SVGが</svg>で終わらない");
  ok(!s.includes("NaN"), "SVGにNaNが含まれる");
  ok(!s.includes("undefined"), "SVGにundefinedが含まれる");
  ok(!s.includes("null"), "SVGにnullが含まれる");
  ok(s.includes(CONFIG.look.outline), "輪郭線#1e293bが含まれない");
  for (const c of expectedColors) {
    ok(s.includes(c), `期待する色(${c})がSVGに含まれない`);
  }
}

export const tests = {
  "球速km/h表示・伸び差分・次の+1km/h進捗が正しく計算される": () => {
    // 2026-12-07：120＋0.5×能力（50＝145km/h、100＝170km/h）
    equal(formatVelocity(1), "121km/h");
    equal(formatVelocity(100), "170km/h");
    equal(formatVelocity(56), "148km/h");
    equal(formatVelocity(56, { compact: true }), "148");
    ok(Math.abs(velocityDeltaKmh(1.5) - 0.75) < 1e-9);

    // 147.5 で 148km/h に切り上がった直後は 0%
    const justUp = velocityNextKmhProgress(55);
    equal(justUp.kmh, 148);
    equal(justUp.pct, 0);

    // 148.49 で 149km/h 直前は 99%
    const almostNext = velocityNextKmhProgress(56.98);
    equal(almostNext.kmh, 148);
    equal(almostNext.pct, 99);
  },

  "全7球種の向きと左投げでの左右反転・対称性が正しい": () => {
    const rightExpected = {
      シュート: ["L", "←"],
      シンカー: ["DL", "↙"],
      フォーク: ["D", "↓"],
      チェンジアップ: ["D", "↓"],
      カーブ: ["DR", "↘"],
      スライダー: ["R", "→"],
      カットボール: ["UR", "↗"],
    };
    const leftExpected = {
      シュート: ["R", "→"],
      シンカー: ["DR", "↘"],
      フォーク: ["D", "↓"],
      チェンジアップ: ["D", "↓"],
      カーブ: ["DL", "↙"],
      スライダー: ["L", "←"],
      カットボール: ["UL", "↖"],
    };

    for (const [name, [k, arrow]] of Object.entries(rightExpected)) {
      const d = pitchDirection(name, "右投右打");
      equal(d.key, k, `右投げ ${name}`);
      equal(d.arrow, arrow, `右投げ矢印 ${name}`);
    }
    for (const [name, [k, arrow]] of Object.entries(leftExpected)) {
      const d = pitchDirection(name, "左投左打");
      equal(d.key, k, `左投げ ${name}`);
      equal(d.arrow, arrow, `左投げ矢印 ${name}`);
    }

    // 実際のチャート座標で左右対称を確認
    const base = { role: "p", teamId: 3, ab: { velocity: 60 }, pitches: [{ name: "スライダー", lv: 4 }, { name: "カットボール", lv: 3 }, { name: "カーブ", lv: 2 }] };
    const rLayout = layoutPitchChart({ ...base, hand: "右投右打" });
    const lLayout = layoutPitchChart({ ...base, hand: "左投左打" });
    equal(rLayout.tracks.length, 3);
    equal(lLayout.tracks.length, 3);
    for (let i = 0; i < 3; i++) {
      const rTip = rLayout.tracks[i].tip;
      const lTip = lLayout.tracks[i].tip;
      ok(Math.abs(rTip.x + lTip.x - rLayout.width) < 1e-9, `${rLayout.tracks[i].name} の左右対称 x`);
      ok(Math.abs(rTip.y - lTip.y) < 1e-9, `${rLayout.tracks[i].name} の左右対称 y`);
    }
  },

  "同じ向きに2球種あるとき少しずらして2本並べ、重ならない": () => {
    const p = {
      role: "p",
      teamId: 0,
      hand: "右投右打",
      ab: { velocity: 58 },
      pitches: [{ name: "フォーク", lv: 5 }, { name: "チェンジアップ", lv: 3 }],
    };
    const L = layoutPitchChart(p);
    equal(L.tracks.length, 2);
    equal(L.tracks[0].dirKey, "D");
    equal(L.tracks[1].dirKey, "D");
    ok(Math.abs(L.tracks[0].origin.x - L.tracks[1].origin.x) >= 15, "2本の基準xがずれていない");
    ok(L.tracks[0].label.anchor !== L.tracks[1].label.anchor, "ラベルの左右寄せが分かれていない");

    const svg = renderPitchChartSvg(p);
    assertValidSvg(svg);
    ok(svg.includes("フォーク 5"));
    ok(svg.includes("チェンジアップ 3"));
  },

  "変化量の端数は最後のマスを薄く塗り、持っていない向きは描画しない": () => {
    const p = {
      role: "p",
      teamId: 5,
      hand: "右投右打",
      ab: { velocity: 65 },
      pitches: [{ name: "スライダー", lv: 3.6 }],
    };
    const L = layoutPitchChart(p);
    equal(L.tracks.length, 1);
    const tr = L.tracks[0];
    equal(tr.dots.length, 4);
    equal(tr.dots[0].partial, false);
    equal(tr.dots[1].partial, false);
    equal(tr.dots[2].partial, false);
    equal(tr.dots[3].partial, true);
    ok(tr.dots[3].opacity < 0.9 && tr.dots[3].opacity > 0.2);

    const pInt = { ...p, pitches: [{ name: "スライダー", lv: 4 }] };
    const LInt = layoutPitchChart(pInt);
    equal(LInt.tracks[0].dots.length, 4);
    ok(LInt.tracks[0].dots.every((d) => !d.partial));

    const svg = renderPitchChartSvg(p);
    assertValidSvg(svg);
    ok(svg.includes("153km/h")); // 120＋0.5×65
    ok(svg.includes("ストレート"));
    ok(svg.includes("スライダー 3"));
    ok(!svg.includes("カーブ"));
    ok(!svg.includes("フォーク"));
  },

  "球種のない投手や欠損データでも落ちず、狭い表記や換算も安全に動く": () => {
    for (const pitches of [[], null, undefined]) {
      const p = { role: "p", teamId: 2, hand: "右投右打", ab: { velocity: 45 }, pitches };
      const L = layoutPitchChart(p);
      equal(L.tracks.length, 0);
      const svg = renderPitchChartSvg(p);
      assertValidSvg(svg);
      ok(svg.includes("ストレート"));
      ok(svg.includes("143km/h"));
      ok(svg.includes("変化球なし"));
      equal(formatPitchSummary(p), "なし");
      ok(breakingLvGain(p, 5) > 0);
    }

    const p2 = { role: "p", pitches: [{ name: "カーブ", lv: 2.8 }, { name: "スライダー", lv: 5.2 }] };
    equal(formatPitchSummary(p2), "スラ5・カー2");
    ok(breakingLvGain(p2, 5, "スライダー") > 0);
  },

  "連続描画でSVGのidが重複せず、単一球種メーターも左右・端数対応で有効": () => {
    const p = { role: "p", teamId: 4, hand: "右投右打", ab: { velocity: 70 }, pitches: [{ name: "スライダー", lv: 4.5 }] };
    const svg1 = renderPitchChartSvg(p);
    const svg2 = renderPitchChartSvg(p);
    const ids1 = [...svg1.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const ids2 = [...svg2.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    ok(ids1.length >= 2 && ids2.length >= 2);
    for (const id of ids1) ok(!ids2.includes(id), `ID重複: ${id}`);

    const mRight = renderPitchMeterSvg({ name: "スライダー", lv: 3.5 }, { teamId: 4, hand: "右投右打" });
    const mLeft = renderPitchMeterSvg({ name: "スライダー", lv: 3.5 }, { teamId: 4, hand: "左投左打" });
    const mEmpty = renderPitchMeterSvg(null);
    assertValidSvg(mRight);
    assertValidSvg(mLeft);
    assertValidSvg(mEmpty);
    ok(mRight.includes("→") && mRight.includes("3/7"));
    ok(mLeft.includes("←") && mLeft.includes("3/7"));
  },
};
