import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { ageStageOf, lookFromSeed, lookOf, normalizeLook } from "../src/core/look.js";
import { createLeague } from "../src/core/league/season.js";
import { FEMALE_GIVEN_NAMES, PARTNER_NAMES, randomName } from "../src/core/league/names.js";
import { createHero } from "../src/core/hero/create.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { familyFarewell } from "../src/core/hero/family.js";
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
  ok(Number(num) >= 1 && Number(num) <= 99, `背番号(${num})が不正`);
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
    const strip = (s) => s.replace(/id="[^"]+"|url\(#[^)]+\)/g, "X");
    const primeSvg = strip(avatarSvg({ ...base, age: 27 }, { size: 64, condition: 2 }));
    const vetSvg = strip(avatarSvg({ ...base, age: 35 }, { size: 64, condition: 2 }));
    ok(primeSvg !== vetSvg, "32歳以上でベテラン表現に変わっていない");
  },

  "avatarSvg連続呼び出しでSVG内のidが重複しない": () => {
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const svg = avatarSvg({ id: i, teamId: i % 12, age: 25, name: `選手${i}` }, { condition: 0 });
      const matches = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      ok(matches.length >= 1, "clipPath/gradientのidがない");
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

  "まばたき(56px以上)・漫符6種の出し分け": () => {
    const p = { id: 3, teamId: 2, number: 18, age: 28, name: "佐藤 健", look: { eyes: "normal" } };
    ok(avatarSvg(p, { size: 56, condition: 2 }).includes('class="blink"'), "56pxでまばたきクラスが付かない");
    ok(!avatarSvg(p, { size: 48, condition: 2 }).includes("blink"), "56px未満でまばたきクラスが付いている");
    ok(!avatarSvg(p, { size: 96, condition: 2, blink: false }).includes("blink"), "blink:falseでまばたきクラスが付いている");
    const narrowPlayer = { id: 3, teamId: 2, number: 18, age: 28, name: "佐藤 健", look: { eyes: "narrow" } };
    ok(!avatarSvg(narrowPlayer, { size: 96, condition: 2 }).includes("blink"), "糸目(closed)にまばたきクラスが付いている");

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

  "主人公の性別・外見が保存され、男女で能力・成長計算が同じ": () => {
    const customLook = {
      gender: "female",
      bodyType: "slim",
      skinTone: "pale",
      hairColor: "pink",
      hairStyle: "short", // 男性髪型を渡しても女性髪型に正規化
      eyes: "bright",
      brows: "soft",
      beard: "full-beard", // 女性は none に正規化
      eyewear: "round-glasses",
      gear: { eyeblack: true, necklace: true },
    };

    const r1 = Rng.fromSeed("hero-gender-eq");
    const L1 = createLeague(r1);
    const male = createHero(L1, r1, { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", gender: "male" });

    const r2 = Rng.fromSeed("hero-gender-eq");
    const L2 = createLeague(r2);
    const female = createHero(L2, r2, { name: "山田 陽菜", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", gender: "female", look: customLook });

    equal(male.gender, "male");
    equal(female.gender, "female");
    equal(female.look.gender, "female");
    equal(female.look.beard, "none");
    equal(female.look.hairColor, "pink");
    equal(female.look.gear.eyeblack, true);
    equal(female.look.gear.necklace, true);
    ok(CONFIG.look.hairStyles.female.some((x) => x.id === female.look.hairStyle));

    deepEqual(female.ab, male.ab);
    deepEqual(female.pot, male.pot);
    equal(female.gtype, male.gtype);
    equal(female.talent, male.talent);
  },

  "古いセーブのmigrateで主人公の性別・外見が補われ、新しい外見は保存往復できる": () => {
    const G = newCareer("save-look-custom", {
      name: "佐藤 葵",
      pos: "中堅手",
      hand: "左投左打",
      type: "speed",
      draftClass: "hs1",
      gender: "female",
      look: { gender: "female", hairStyle: "ponytail", hairColor: "ashGray", eyes: "cool", eyewear: "sunglasses", gear: { bandana: true } },
    });
    const saved = deserialize(serialize(G));
    const h = heroOf(saved);
    equal(h.gender, "female");
    equal(h.look.hairStyle, "ponytail");
    equal(h.look.hairColor, "ashGray");
    equal(h.look.gear.bandana, true);

    // 古いセーブを模擬：主人公の gender と look を削除して読み込む
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].gender;
    delete raw.L.players[raw.heroId].look;
    const migrated = deserialize(JSON.stringify(raw));
    const mh = heroOf(migrated);
    equal(mh.gender, "male");
    deepEqual(mh.look, lookFromSeed(mh.id, { gender: "male", age: mh.age, role: mh.role }));
  },

  "架空の女子プロ選手と女性名候補が生成される": () => {
    ok(FEMALE_GIVEN_NAMES.length >= 30, "女性名候補が少ない");
    const nameRng = Rng.fromSeed("female-names");
    for (let i = 0; i < 20; i++) {
      const full = randomName(nameRng, "female");
      const given = full.split(" ")[1];
      ok(FEMALE_GIVEN_NAMES.includes(given), `女性名候補以外が選ばれた: ${full}`);
    }

    let total = 0, females = 0;
    for (let s = 0; s < 5; s++) {
      const L = createLeague(Rng.fromSeed(`lg-female-${s}`));
      for (const p of Object.values(L.players)) {
        total++;
        if (p.gender === "female") {
          females++;
          const given = p.name.split(" ")[1];
          ok(FEMALE_GIVEN_NAMES.includes(given), `女子プロ選手の名前が女性名でない: ${p.name}`);
          const lk = lookOf(p);
          equal(lk.gender, "female");
          equal(lk.beard, "none");
          ok(CONFIG.look.hairStyles.female.some((x) => x.id === lk.hairStyle));
        } else {
          equal(p.gender, "male");
        }
      }
    }
    const rate = females / total;
    ok(rate > 0.01 && rate < 0.06, `女性選手の割合が想定外: ${females}/${total} (${(rate * 100).toFixed(2)}%)`);
  },

  "性別に関わる家族・引退メッセージと交際相手（女性のときも女性）": () => {
    const G = newCareer("female-family", { name: "高橋 凛", pos: "二塁手", hand: "右投右打", type: "contact", draftClass: "col1", gender: "female" });
    const p = heroOf(G);
    p.life.spouse = { name: "鈴木 陽菜", kind: "fan", trait: "gourmet", year: 1 };
    p.life.children = [];

    const saveChance = CONFIG.life.family.childChance;
    const saveGap = CONFIG.life.family.childGapWeeks;
    CONFIG.life.family.childChance = 1;
    CONFIG.life.family.childGapWeeks = 0;
    let birthNews = null;
    try {
      const res = advanceWeek(G, { action: "rest" });
      birthNews = res.news.find((n) => n.type === "family" && n.text.includes("生まれた"));
    } finally {
      CONFIG.life.family.childChance = saveChance;
      CONFIG.life.family.childGapWeeks = saveGap;
    }
    ok(birthNews && birthNews.text.includes("母親") && !birthNews.text.includes("父親"), `誕生文が女性向けでない: ${birthNews?.text}`);
    ok(familyFarewell(p).includes("ママ") && !familyFarewell(p).includes("パパ"), `引退の言葉が女性向けでない: ${familyFarewell(p)}`);

    // 女性主人公でも交際相手は女性候補から選ばれる
    const G2 = newCareer("female-meet", { name: "田中 葵", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", gender: "female" });
    const p2 = heroOf(G2);
    p2.age = 22;
    const saveMeet = CONFIG.life.love.meetChance;
    CONFIG.life.love.meetChance = 1;
    try {
      advanceWeek(G2, { action: "rest" });
    } finally {
      CONFIG.life.love.meetChance = saveMeet;
    }
    ok(p2.life.meetOffer, "出会いが発生しない");
    const partnerGiven = p2.life.meetOffer.name.split(" ")[1];
    ok(PARTNER_NAMES.includes(partnerGiven), `交際相手が女性候補でない: ${p2.life.meetOffer.name}`);
  },
};
