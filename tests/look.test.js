import { CONFIG } from "../src/core/config.js";
import { ageStageOf, lookFromSeed, lookOf, normalizeLook } from "../src/core/look.js";
import { avatarSvg, numberOf } from "../src/ui/avatar.js";
import { ok, equal, deepEqual } from "./assert.js";

function assertValidSvg(svg, p, opts = {}) {
  const s = svg.trim();
  ok(s.startsWith("<svg"), "SVGが<svgで始まらない");
  ok(s.endsWith("</svg>"), "SVGが</svg>で終わらない");
  ok(s.includes('viewBox="0 0 200 200"'), "viewBoxが200x200でない");
  ok(!s.includes("NaN"), "SVGにNaNが含まれる");
  ok(!s.includes("undefined"), "SVGにundefinedが含まれる");
  ok(!s.includes("null"), "SVGにnullが含まれる");
  ok(s.includes(CONFIG.look.outline), "輪郭線#1e293bが含まれない");
  for (const t of CONFIG.teams) {
    ok(!s.includes(t.city), `球団都市名(${t.city})がSVGに含まれている`);
    ok(!s.includes(t.nickname), `球団名(${t.nickname})がSVGに含まれている`);
  }
  const num = String(numberOf(p));
  ok(s.includes(`>${num}</text>`), `背番号(${num})がSVGに含まれない`);
  if (opts.size) {
    ok(s.includes(`width="${opts.size}" height="${opts.size}"`), `サイズ(${opts.size})が反映されていない`);
  }
}

function makeGear(activeId = null) {
  const g = {};
  for (const x of CONFIG.look.gears) g[x.id] = x.id === activeId;
  return g;
}

export const tests = {
  "同じid・シードで同じ外見になり、id違いで多様になる": () => {
    const a1 = lookFromSeed(42, { age: 25, role: "f" });
    const a2 = lookFromSeed(42, { age: 25, role: "f" });
    deepEqual(a1, a2);

    const p0a = lookOf({ id: 0, age: 20, role: "f" });
    const p0b = lookOf({ id: 0, age: 20, role: "f" });
    const p1 = lookOf({ id: 1, age: 20, role: "f" });
    deepEqual(p0a, p0b);
    ok(JSON.stringify(p0a) !== JSON.stringify(p1), "id 0 と id 1 が同じ外見になっている");

    const signatures = new Set();
    for (let id = 1; id <= 30; id++) {
      signatures.add(JSON.stringify(lookOf({ id, age: 26, role: id % 2 ? "f" : "p" })));
    }
    ok(signatures.size >= 20, `30人でバリエーションが少ない(${signatures.size})`);
  },

  "p.lookの優先と女性のヒゲ・髪型の正規化": () => {
    const customLook = {
      gender: "female",
      bodyType: "slim",
      skinTone: "pale",
      hairColor: "wineRed",
      hairStyle: "short", // 男性髪型を渡しても女性髪型に補正される
      eyes: "bright",
      brows: "soft",
      beard: "full-beard", // 女性は none に補正される
      eyewear: "round-glasses",
      gear: { necklace: true },
    };
    const resolved = lookOf({ id: 7, age: 22, look: customLook });
    equal(resolved.gender, "female");
    equal(resolved.bodyType, "slim");
    equal(resolved.hairColor, "wineRed");
    equal(resolved.beard, "none");
    ok(CONFIG.look.hairStyles.female.some((x) => x.id === resolved.hairStyle), "女性の髪型に補正されていない");
    equal(resolved.gear.necklace, true);
    equal(resolved.gear.eyeblack, false);

    const normalized = normalizeLook({ hairStyle: "invalid", bodyType: "invalid" }, lookFromSeed(10));
    ok(CONFIG.look.bodyTypes.some((x) => x.id === normalized.bodyType));
    ok(CONFIG.look.hairStyles.male.some((x) => x.id === normalized.hairStyle));
  },

  "年齢段階と32歳以上のベテラン加齢パーツ": () => {
    equal(ageStageOf(18), "rookie");
    equal(ageStageOf(21), "rookie");
    equal(ageStageOf(22), "prime");
    equal(ageStageOf(31), "prime");
    equal(ageStageOf(32), "veteran");
    equal(ageStageOf(undefined), "prime");

    const base = { id: 12, teamId: 0, number: 12, name: "山田 太郎", look: { gender: "male", hairStyle: "short", hairColor: "black" } };
    const primeSvg = avatarSvg({ ...base, age: 27 }, { size: 64, condition: 2 });
    const vetSvg = avatarSvg({ ...base, age: 35 }, { size: 64, condition: 2 });
    ok(vetSvg.includes('stroke="#cbd5e1"'), "32歳以上でこめかみ白髪が描かれていない");
    ok(!primeSvg.includes('stroke="#cbd5e1"'), "31歳以下にこめかみ白髪が出ている");
  },

  "avatarSvg連続呼び出しでSVG内のidが重複しない": () => {
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const svg = avatarSvg({ id: i, teamId: i % 12, age: 25, name: `選手${i}` }, { condition: 0 });
      const matches = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      ok(matches.length >= 2, "clipPath/gradientのidがない");
      for (const id of matches) {
        ok(!ids.includes(id), `SVGのidが重複している: ${id}`);
        ids.push(id);
      }
    }
    equal(new Set(ids).size, ids.length);
  },

  "全外見パターン・全12球団・全表情・全漫符で破綻しない": () => {
    const L = CONFIG.look;
    const base = { id: 100, name: "テスト 選手", number: 51, teamId: 0, age: 26 };

    for (const gender of ["male", "female"]) {
      for (const bodyType of L.bodyTypes) {
        for (const skinTone of L.skinTones) {
          const svg = avatarSvg({ ...base, age: 33, look: { gender, bodyType: bodyType.id, skinTone: skinTone.id } }, { size: 64, condition: 2 });
          assertValidSvg(svg, base, { size: 64 });
        }
      }
      for (const hairStyle of L.hairStyles[gender]) {
        const svg = avatarSvg({ ...base, look: { gender, hairStyle: hairStyle.id } }, { wearCap: false });
        assertValidSvg(svg, base);
        const capSvg = avatarSvg({ ...base, look: { gender, hairStyle: hairStyle.id } }, { wearCap: true });
        assertValidSvg(capSvg, base);
      }
    }

    for (const hairColor of L.hairColors) {
      for (const eyes of L.eyes) {
        for (const brows of L.brows) {
          const svg = avatarSvg({ ...base, look: { hairColor: hairColor.id, eyes: eyes.id, brows: brows.id } });
          assertValidSvg(svg, base);
        }
      }
    }

    for (const beard of L.beards) {
      const svg = avatarSvg({ ...base, look: { gender: "male", beard: beard.id } });
      assertValidSvg(svg, base);
    }

    for (const eyewear of L.eyewears) {
      const svg = avatarSvg({ ...base, look: { eyewear: eyewear.id } });
      assertValidSvg(svg, base);
    }

    for (const gear of L.gears) {
      const svg = avatarSvg({ ...base, look: { gear: makeGear(gear.id) } });
      assertValidSvg(svg, base);
    }

    for (const team of CONFIG.teams) {
      for (let cond = 0; cond <= 4; cond++) {
        const p = { ...base, teamId: team.id };
        const svg = avatarSvg(p, { condition: cond, size: 56 });
        assertValidSvg(svg, p, { size: 56 });
        ok(svg.includes(team.color), `球団色(${team.color})が使われていない`);
      }
    }

    for (const age of [18, 25, 35]) {
      for (const injured of [false, true]) {
        for (const captain of [false, true]) {
          for (const mark of [...L.marks, null]) {
            for (const size of [40, 56, 96]) {
              const p = { ...base, age, injured };
              const svg = avatarSvg(p, { size, condition: injured ? 1 : 3, mark, captain });
              assertValidSvg(svg, p, { size });
            }
          }
        }
      }
    }
  },

  "まばたき(56px以上)・漫符6種・キャプテンCバッジの出し分け": () => {
    const p = { id: 3, teamId: 2, number: 18, age: 28, name: "佐藤 健", look: { eyes: "normal" } };
    ok(avatarSvg(p, { size: 56, condition: 2 }).includes("svg-eyes-blink"), "56pxでまばたきクラスが付かない");
    ok(!avatarSvg(p, { size: 48, condition: 2 }).includes("svg-eyes-blink"), "56px未満でまばたきクラスが付いている");
    ok(!avatarSvg(p, { size: 96, condition: 4 }).includes("svg-eyes-blink"), "絶好調(閉じ笑い目)にまばたきクラスが付いている");

    const capSvg = avatarSvg(p, { size: 64, captain: true });
    ok(capSvg.includes(">C</text>"), "キャプテンCバッジが描かれていない");

    const markClasses = {
      anger: "anim-manga-pulse",
      sweat: "anim-manga-drip",
      heart: "anim-manga-float",
      idea: "anim-manga-pulse",
      gloom: "anim-manga-tremble",
      sparkle: "anim-manga-pulse",
    };
    for (const [m, cls] of Object.entries(markClasses)) {
      ok(avatarSvg(p, { size: 64, mark: m }).includes(cls), `漫符(${m})のアニメーションクラス(${cls})がない`);
    }
  },

  "古いセーブの最小選手データや不正値でも安全に描画できる": () => {
    const oldSavePlayer = { id: 5, name: "昔 選手", teamId: 1 };
    assertValidSvg(avatarSvg(oldSavePlayer, { size: 64 }), oldSavePlayer, { size: 64 });

    const minimal = {};
    assertValidSvg(avatarSvg(minimal), minimal);

    const weird = { id: 0, teamId: 999, name: '<テスト & "選手">' };
    const weirdSvg = avatarSvg(weird, { size: 44 });
    assertValidSvg(weirdSvg, weird, { size: 44 });
    ok(weirdSvg.includes("&lt;テスト &amp; &quot;選手&quot;&gt;のアイコン"), "SVG属性のエスケープが不十分");
  },
};
