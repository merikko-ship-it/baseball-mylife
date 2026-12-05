import { CONFIG } from "../src/core/config.js";
import { childStageOf, generatePersonFromSeed } from "../src/core/look.js";
import { avatarSvg } from "../src/ui/avatar.js";
import { personSvg } from "../src/ui/people.js";
import { ok, equal, deepEqual } from "./assert.js";

function assertValidPersonSvg(svg, opts = {}) {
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
  for (const ng of ["花田", "柴田", "美咲"]) {
    ok(!s.includes(ng), `参考プリセット名(${ng})がSVGに含まれている`);
  }
  if (opts.size) {
    ok(s.includes(`width="${opts.size}" height="${opts.size}"`), `サイズ(${opts.size})が反映されていない`);
  }
}

const stripUid = (svg) => svg.replace(/pf_\d+/g, "pf_X");

export const tests = {
  "全11種・全6表情・サイズ違いで有効なSVGを返し禁則文字列を含まない": () => {
    const P = CONFIG.look.people;
    for (const kind of P.kinds) {
      for (const expr of P.expressions) {
        const svg = personSvg(kind, { seed: `test-${kind}`, teamId: 3, expression: expr, size: 56 });
        assertValidPersonSvg(svg, { size: 56 });
      }
      for (const size of [40, 64]) {
        const svg = personSvg(kind, { seed: `size-${kind}`, teamId: 0, size });
        assertValidPersonSvg(svg, { size });
      }
    }
  },

  "同じシードで同じ顔になり、監督と球団社長は球団ごとに別人の顔になる": () => {
    const P = CONFIG.look.people;
    for (const kind of P.kinds) {
      const p1 = generatePersonFromSeed(kind, { seed: "same-seed", teamId: 2, variant: "announcer", age: 8 });
      const p2 = generatePersonFromSeed(kind, { seed: "same-seed", teamId: 2, variant: "announcer", age: 8 });
      deepEqual(p1, p2);
      const s1 = stripUid(personSvg(kind, { seed: "same-seed", teamId: 2, variant: "announcer", age: 8 }));
      const s2 = stripUid(personSvg(kind, { seed: "same-seed", teamId: 2, variant: "announcer", age: 8 }));
      equal(s1, s2);
    }

    const mgrSigs = new Set();
    const presSigs = new Set();
    for (let teamId = 0; teamId < 12; teamId++) {
      const mgr = generatePersonFromSeed("manager", { teamId });
      const pres = generatePersonFromSeed("president", { teamId });
      mgrSigs.add(JSON.stringify(mgr));
      presSigs.add(JSON.stringify(pres));

      const t = CONFIG.teams[teamId];
      ok(personSvg("manager", { teamId }).includes(t.color), `監督SVGに球団色(${t.color})が使われていない`);
      ok(personSvg("president", { teamId }).includes(t.color), `社長SVGのネクタイに球団色(${t.color})が使われていない`);
    }
    ok(mgrSigs.size >= 8, `監督が12球団で別人になっていない(${mgrSigs.size})`);
    ok(presSigs.size >= 8, `球団社長が12球団で別人になっていない(${presSigs.size})`);
  },

  "personSvg連続呼び出しおよびavatarSvgとの間でSVGのidが重複しない": () => {
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const kind = CONFIG.look.people.kinds[i % CONFIG.look.people.kinds.length];
      const svg = personSvg(kind, { seed: i, teamId: i % 12, expression: "sad" });
      const matches = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      ok(matches.length >= 2, "clipPath/gradientのidがない");
      for (const id of matches) {
        ok(!ids.includes(id), `SVGのidが重複している: ${id}`);
        ids.push(id);
      }
      const av = avatarSvg({ id: i, teamId: i % 12, name: "選手" }, { condition: 0 });
      for (const m of av.matchAll(/\bid="([^"]+)"/g)) {
        ok(!ids.includes(m[1]), `avatarSvgとidが衝突している: ${m[1]}`);
        ids.push(m[1]);
      }
    }
    equal(new Set(ids).size, ids.length);
  },

  "交際相手は常に女性・出会い方5種で服が変わり、配偶者は同じ見た目を引き継ぐ": () => {
    const meetKinds = Object.keys(CONFIG.look.people.partnerOutfits);
    equal(meetKinds.length, 5);
    const svgs = new Set();
    for (const mk of meetKinds) {
      const partner = generatePersonFromSeed("partner", { seed: "高橋 陽菜", variant: mk, teamId: 1 });
      const spouse = generatePersonFromSeed("spouse", { seed: "高橋 陽菜", variant: mk, teamId: 1 });
      equal(partner.gender, "female");
      equal(spouse.gender, "female");
      equal(partner.beard, "none");
      equal(spouse.beard, "none");
      equal(spouse.skinTone, partner.skinTone);
      equal(spouse.hairColor, partner.hairColor);
      equal(spouse.hairStyle, partner.hairStyle);
      equal(spouse.eyes, partner.eyes);
      equal(spouse.brows, partner.brows);
      equal(spouse.bodyType, partner.bodyType);
      equal(spouse.eyewear, partner.eyewear);
      equal(spouse.outfitStyle, partner.outfitStyle);
      equal(spouse.variant, partner.variant);
      equal(spouse.extras.necklace, true);

      const pSvg = stripUid(personSvg("partner", { seed: "高橋 陽菜", variant: mk, teamId: 1 }));
      const sSvg = stripUid(personSvg("spouse", { seed: "高橋 陽菜", variant: mk, teamId: 1 }));
      assertValidPersonSvg(pSvg);
      assertValidPersonSvg(sSvg);
      svgs.add(pSvg);
    }
    equal(svgs.size, 5, "出会い方5種で見た目が分かれていない");
  },

  "子どもは年齢で4段階に変わり、スタッフ3種・清潔な医師・記者2種が描き分けられる": () => {
    equal(childStageOf(1), "baby");
    equal(childStageOf(4), "toddler");
    equal(childStageOf(9), "elementary");
    equal(childStageOf(15), "teen");

    const childSvgs = new Set();
    for (const age of [1, 4, 9, 15]) {
      const ch = generatePersonFromSeed("child", { seed: "健太", age, gender: "male" });
      equal(ch.beard, "none");
      const svg = stripUid(personSvg("child", { seed: "健太", age, gender: "male" }));
      assertValidPersonSvg(svg);
      childSvgs.add(svg);
    }
    equal(childSvgs.size, 4, "子どもの4段階で見た目が変わっていない");

    const staffSvgs = new Set();
    for (const st of CONFIG.look.people.staffKinds) {
      const svg = stripUid(personSvg("staff", { seed: `staff-${st.id}`, variant: st.id }));
      assertValidPersonSvg(svg);
      staffSvgs.add(svg);
    }
    equal(staffSvgs.size, 3, "スタッフ3種で服が分かれていない");

    const doc = generatePersonFromSeed("doctor", { seed: "clinic-1" });
    const docSvg = personSvg("doctor", { seed: "clinic-1" });
    assertValidPersonSvg(docSvg);
    equal(doc.outfitStyle, "doctor-coat");
    ok(!docSvg.includes("#bef264"), "医師にマッドサイエンティスト風の黄緑背景が使われている");
    ok(!docSvg.includes("a2,2 0 1,0 4,0"), "医師にぐるぐる目が使われている");

    const repSvg = stripUid(personSvg("reporter", { seed: "rep-1" }));
    const tabSvg = stripUid(personSvg("tabloid", { seed: "rep-1" }));
    assertValidPersonSvg(repSvg);
    assertValidPersonSvg(tabSvg);
    ok(repSvg !== tabSvg, "スポーツ紙記者と週刊誌記者が同じ見た目になっている");
    ok(repSvg.includes(">PRESS</text>"), "スポーツ紙記者にPRESSバッジがない");
    ok(!tabSvg.includes(">PRESS</text>"), "週刊誌記者にPRESSバッジが付いている");
  },
};
