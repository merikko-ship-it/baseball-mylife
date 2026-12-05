import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import { CATEGORIES } from "../src/core/league/season.js";
import { avatarSvg } from "../src/ui/avatar.js";
import { personSvg } from "../src/ui/people.js";
import { ACTION_ICON, NEWS_ICON, mascotName, mascotIcon } from "../src/ui/format.js";
import {
  DEFAULT_TEAM_ART,
  ACTION_SVG_MAP,
  TITLE_ITEM_MAP,
  teamArt,
  teamMascot,
  renderMascotSvg,
  toSvgLook,
  expressionOf,
  toStaffVariant,
  toPartnerVariant,
  titleItemId,
  carItemId,
  gearItemId,
  renderItemSvg,
  actionIconSvg,
  careerMilestones,
} from "../src/ui/svgBridge.js";
import { ok, equal, deepEqual } from "./assert.js";

const stripIds = (svg) => svg.replace(/id="[^"]+"|url\(#[^)]+\)/g, "X");

export const tests = {
  "toSvgLookが目の名前・眉・ヒゲ・小物5種を正しく変換する": () => {
    const male = toSvgLook({
      gender: "male",
      bodyType: "muscular",
      skinTone: "tanned",
      hairColor: "brown",
      hairStyle: "spiky",
      eyes: "determined",
      brows: "fierce",
      beard: "mustache-goatee",
      eyewear: "cap-goggles",
      gear: { eyeblack: true, necklace: true, bandage: false, bandana: true, bubblegum: true },
    });
    equal(male.gender, "male");
    equal(male.skinTone, "tanned");
    equal(male.hairColor, "brown");
    equal(male.look.bodyType, "muscular");
    equal(male.look.hairStyle, "spiky");
    equal(male.look.eyes, "determined");
    equal(male.look.beard, "mustache-goatee");
    equal(male.look.eyewear, "cap-goggles");
    equal(male.look.brows, "fierce");
    equal(toSvgLook({}).look.brows, "normal");
    deepEqual(male.look.extras, {
      eyeBlack: true,
      necklace: true,
      bandage: false,
      headband: true,
      bubblegum: true,
    });

    const narrow = toSvgLook({ eyes: "narrow", beard: "full-beard", gear: { bandage: true } });
    equal(narrow.look.eyes, "closed");
    equal(narrow.look.beard, "full-beard");
    equal(narrow.look.extras.bandage, true);

    for (const id of ["normal", "cool", "gentle", "bright"]) {
      equal(toSvgLook({ eyes: id }).look.eyes, id);
    }

    for (const gender of ["male", "female"]) {
      for (const hs of CONFIG.look.hairStyles[gender]) {
        const res = toSvgLook({ gender, hairStyle: hs.id, beard: "mustache-goatee" });
        equal(res.look.hairStyle, hs.id);
        equal(res.look.beard, gender === "female" ? "none" : "mustache-goatee");
      }
    }
  },

  "expressionOfが明示指定・ケガ・体調0〜4を正しく変換する": () => {
    equal(expressionOf({ expression: "serious", injured: true, condition: 0 }), "serious");
    equal(expressionOf({ injured: true, condition: 4 }), "injured");
    equal(expressionOf({ condition: 0 }), "sad");
    equal(expressionOf({ condition: 1 }), "sad");
    equal(expressionOf({ condition: 2 }), "normal");
    equal(expressionOf({ condition: 3 }), "smile");
    equal(expressionOf({ condition: 4 }), "smile");
    equal(expressionOf({}), "normal");
  },

  "teamArtが12球団の色・頭文字・範囲外既定値・実在データletter欠損を扱う": () => {
    for (const t of CONFIG.teams) {
      const art = teamArt(t.id);
      equal(art.color, t.color);
      equal(art.ink, t.ink);
      ok(typeof art.letter === "string" && art.letter.length === 1, `team ${t.id} letter が1文字でない`);
      ok(/^[A-Z]$/.test(art.letter), `team ${t.id} letter が英大文字でない: ${art.letter}`);
    }
    deepEqual(teamArt(null), DEFAULT_TEAM_ART);
    deepEqual(teamArt(999), DEFAULT_TEAM_ART);

    const customCfg = {
      teams: [
        { id: 0, color: "#112233", ink: "#ffffff", letter: "X" },
        { id: 1, color: "#445566", ink: "#eeeeee" },
      ],
    };
    deepEqual(teamArt(0, customCfg), { color: "#112233", ink: "#ffffff", letter: "X" });
    deepEqual(teamArt(1, customCfg), { color: "#445566", ink: "#eeeeee", letter: "" });
  },

  "スタッフと交際相手のvariant対応表が揃っている": () => {
    equal(toStaffVariant("nutrition"), "nutritionist");
    equal(toStaffVariant("nutritionist"), "nutritionist");
    equal(toStaffVariant("trainer"), "trainer");
    equal(toStaffVariant("therapist"), "therapist");
    for (const k of CONFIG.life.love.kinds) {
      equal(toPartnerVariant(k.id), k.id);
    }
  },

  "同じ選手で同じSVG・ID重複なし・日本語の球団名なし・帽子の有無と子ども継承": () => {
    const hero = { id: 77, teamId: 3, age: 24, name: "架空 太郎", look: { gender: "male", hairStyle: "spiky", eyes: "determined" } };
    const s1 = stripIds(avatarSvg(hero, { size: 64, condition: 3 }));
    const s2 = stripIds(avatarSvg(hero, { size: 64, condition: 3 }));
    equal(s1, s2);

    const capOn = stripIds(avatarSvg(hero, { size: 64, wearCap: true }));
    const capOff = stripIds(avatarSvg(hero, { size: 64, wearCap: false }));
    ok(capOn !== capOff, "wearCap true/false で見た目が変わっていない");

    const childA = stripIds(personSvg("child", { seed: "子A", age: 6, skinTone: "pale", hairColor: "black" }));
    const childB = stripIds(personSvg("child", { seed: "子A", age: 6, skinTone: "deep", hairColor: "blonde" }));
    ok(childA !== childB, "child の skinTone/hairColor 継承が反映されていない");

    const ids = new Set();
    for (let i = 0; i < 20; i++) {
      const av = avatarSvg({ id: i, teamId: i % 12, name: `P${i}` }, { condition: 0 });
      for (const m of av.matchAll(/\bid="([^"]+)"/g)) {
        ok(!ids.has(m[1]), `ID重複: ${m[1]}`);
        ids.add(m[1]);
      }
      for (const t of CONFIG.teams) {
        ok(!av.includes(t.city) && !av.includes(t.nickname), `SVGに球団名(${t.city}${t.nickname})が入った`);
      }
    }
  },

  "style.cssに.blinkアニメーションとprefers-reduced-motion無効化がある": () => {
    const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
    ok(css.includes(".blink,"), "style.css に .blink のアニメーション定義がない");
    ok(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.blink,/.test(css), "reduced-motion に .blink が含まれていない");
  },

  "全行動idでACTION_ICONがSVGまたは絵文字を返し、SVGのidが重複しない": () => {
    const ids = new Set();
    for (const a of CONFIG.actions) {
      ok(ACTION_SVG_MAP[a.id], `${a.id} が ACTION_SVG_MAP にない`);
      const s = ACTION_ICON[a.id];
      ok(typeof s === "string" && s.startsWith("<svg") && s.includes('viewBox="0 0 64 64"') && s.endsWith("</svg>"), `${a.id} の SVG が不正`);
      for (const m of s.matchAll(/\bid="([^"]+)"/g)) {
        ok(!ids.has(m[1]), `行動SVGでID重複: ${m[1]}`);
        ids.add(m[1]);
      }
    }
    const a1 = ACTION_ICON.batting;
    const a2 = ACTION_ICON.batting;
    ok(stripIds(a1) === stripIds(a2), "同じ行動アイコンで構造が一致しない");
    for (const mode of ["normal", "hard", "mates"]) {
      const m = ACTION_ICON[mode];
      ok(typeof m === "string" && m.length > 0 && !m.startsWith("<svg"), `${mode} は絵文字のままのはず`);
    }
    equal(actionIconSvg("unknown"), "");
  },

  "タイトル名の対応表に漏れがなく、盾・メダルSVGを返す": () => {
    for (const cat of CATEGORIES) {
      if (!cat.title) continue;
      const itemId = titleItemId(cat.title);
      ok(itemId, `CATEGORIES のタイトル ${cat.title} が未対応`);
      const svg = renderItemSvg(itemId, { size: 20, teamId: 2 });
      ok(svg.startsWith("<svg") && svg.includes('width="20"') && svg.includes('height="20"'), `${cat.title} の SVG が不正`);
    }
    const extraTitles = [
      ["MVP", "award-mvp"],
      ["新人王", "award-rookie"],
      ["ベストナイン（遊）", "award-bestNine"],
      ["ベストナイン（投手）", "award-bestNine"],
      ["守備の名手賞（外）", "award-goldenGlove"],
      ["最優秀投手賞", "award-bestPitcher"],
      ["社会貢献賞", "charityMedal"],
      ["最優秀中継ぎ", "title-holds"],
      ["首位打者2回", "title-battingAvg"],
      ["ベストナイン（遊） 3回", "award-bestNine"],
    ];
    for (const [name, expected] of extraTitles) {
      equal(titleItemId(name), expected);
      const svg = renderItemSvg(expected, { size: 20, teamId: 0 });
      ok(svg.startsWith("<svg") && svg.endsWith("</svg>"), `${name} の SVG が不正`);
    }
    equal(titleItemId("存在しないタイトル"), null);
    equal(titleItemId(""), null);
    ok(Object.keys(TITLE_ITEM_MAP).length >= 16);
  },

  "車・道具・節目の記録・寄付・キャプテンの小物SVGが球団色つきで返る": () => {
    const carIds = CONFIG.life.cars.map((c) => carItemId(c));
    deepEqual(carIds, ["car-domestic", "car-luxury", "car-supercar"]);
    for (const id of carIds) {
      const s = renderItemSvg(id, { size: 40, teamId: 1 });
      ok(s.startsWith("<svg") && s.endsWith("</svg>"), `car ${id} の SVG が不正`);
    }

    for (const [id] of CONFIG.life.gear.items.f) {
      const gId = gearItemId(id, "f");
      ok(gId && gId.startsWith("gear-"), `野手道具 ${id} が変換できない`);
      ok(renderItemSvg(gId, { size: 40, teamId: 0 }).startsWith("<svg"));
    }
    for (const [id] of CONFIG.life.gear.items.p) {
      const gId = gearItemId(id, "p");
      ok(gId && gId.startsWith("gear-"), `投手道具 ${id} が変換できない`);
      ok(renderItemSvg(gId, { size: 40, teamId: 5 }).startsWith("<svg"));
    }
    equal(gearItemId("unknown", "f"), null);

    const batMs = careerMilestones({ h: 2150, hr: 320 }, false);
    deepEqual(batMs.map((m) => [m.number, m.label]), [[2000, "通算2000安打"], [300, "通算300本塁打"]]);
    const pitMs = careerMilestones({ w: 155, so: 1800, sv: 40 }, true);
    deepEqual(pitMs.map((m) => [m.number, m.label]), [[150, "通算150勝"], [1500, "通算1500奪三振"]]);

    const ball = renderItemSvg("milestoneBall", { size: 24, number: 2000, teamId: 0 });
    ok(ball.startsWith("<svg") && ball.includes("2000"), "milestoneBall に本数が含まれていない");

    const charity = renderItemSvg("charityMedal", { size: 24, teamId: 4 });
    ok(charity.startsWith("<svg") && charity.endsWith("</svg>"), "charityMedal の SVG が不正");

    const undershirt = renderItemSvg("gear-undershirt", { size: 40, teamId: 4 });
    ok(undershirt.startsWith("<svg") && undershirt.includes(teamArt(4).color), "gear-undershirt に球団色が反映されていない");

    const cap = renderItemSvg("captain", { size: 20, teamId: 6, ariaLabel: "キャプテン", decorative: false });
    ok(cap.startsWith("<svg") && cap.includes(teamArt(6).color) && cap.includes('aria-label="キャプテン"'), "captain が不正");
  },

  "NEWS_ICONは絵文字のままでSVGに変わっていない": () => {
    for (const [k, v] of Object.entries(NEWS_ICON)) {
      ok(typeof v === "string" && v.length > 0 && !v.includes("<svg"), `NEWS_ICON[${k}] が変わっている`);
    }
  },

  "12球団すべてにmascot・mascotNameがあり、SVG生成とmascot欠損時の非表示が正しい": () => {
    const names = new Set();
    const ids = new Set();
    for (const t of CONFIG.teams) {
      const m = teamMascot(t.id);
      ok(m && typeof m.motif === "string" && m.motif.length > 0, `team ${t.id} に mascot がない`);
      ok(m && typeof m.name === "string" && m.name.length > 0, `team ${t.id} に mascotName がない`);
      ok(!names.has(m.name), `mascotName が重複: ${m.name}`);
      names.add(m.name);
      equal(mascotName(t.id), m.name);

      for (const pose of ["normal", "cheer", "wave"]) {
        const svg = renderMascotSvg(t.id, { pose, size: 36 });
        ok(svg.startsWith("<svg") && svg.includes('viewBox="0 0 200 200"') && svg.endsWith("</svg>"), `team ${t.id} (${pose}) のマスコットSVGが不正`);
        for (const match of svg.matchAll(/\bid="([^"]+)"/g)) {
          ok(!ids.has(match[1]), `マスコットSVGでID重複: ${match[1]}`);
          ids.add(match[1]);
        }
        for (const teamCfg of CONFIG.teams) {
          ok(!svg.includes(teamCfg.city) && !svg.includes(teamCfg.nickname), `マスコットSVGに球団名(${teamCfg.city}${teamCfg.nickname})が入った`);
          ok(!svg.includes(teamCfg.mascotName), `マスコットSVGにマスコット名(${teamCfg.mascotName})が入った`);
        }
      }
    }

    // 実在データ等で mascot がないとき・範囲外チームIDのときは出さない
    const realCfg = {
      teams: [
        { id: 0, color: "#112233", ink: "#ffffff", letter: "A" },
        { id: 1, color: "#445566", ink: "#ffffff", letter: "B", mascot: "" },
      ],
    };
    equal(teamMascot(0, realCfg), null);
    equal(teamMascot(1, realCfg), null);
    equal(teamMascot(999), null);
    equal(renderMascotSvg(0, { cfg: realCfg }), "");
    equal(renderMascotSvg(1, { cfg: realCfg }), "");
    equal(renderMascotSvg(999), "");
    equal(mascotName(0, realCfg), "");

    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        className: "",
        attrs: {},
        innerHTML: "",
        setAttribute(k, v) { this.attrs[k] = String(v); },
      }),
    };
    try {
      const iconOk = mascotIcon(0, 24);
      ok(iconOk && iconOk.innerHTML.includes("<svg"), "mascotIcon(0) が SVG 要素を返さない");
      equal(mascotIcon(0, 24, { cfg: realCfg }), null);
      equal(mascotIcon(999, 24), null);
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  },
};
