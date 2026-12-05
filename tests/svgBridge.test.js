import { readFileSync } from "node:fs";
import { CONFIG } from "../src/core/config.js";
import { avatarSvg } from "../src/ui/avatar.js";
import { personSvg } from "../src/ui/people.js";
import {
  DEFAULT_TEAM_ART,
  teamArt,
  toSvgLook,
  expressionOf,
  toStaffVariant,
  toPartnerVariant,
} from "../src/ui/svgBridge.js";
import { ok, equal, deepEqual } from "./assert.js";

const stripIds = (svg) => svg.replace(/id="[^"]+"|url\(#[^)]+\)/g, "X");

export const tests = {
  "toSvgLookが目の名前・ヒゲ・小物5種・眉除外を正しく変換する": () => {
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
    equal(male.look.eyes, "bright");
    equal(male.look.beard, "goatee");
    equal(male.look.eyewear, "cap-goggles");
    equal("brows" in male.look, false);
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
        equal(res.look.beard, gender === "female" ? "none" : "goatee");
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
};
