// 選手作成 → ドラフト区分を選ぶ → 指名の瞬間
import { h, button, card, sleep, setChildren } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { newCareer, heroOf } from "../../core/career.js";
import { classForAge } from "../../core/hero/create.js";
import { forteEligibleKeys, abilityLabel, formatForteSummary, normalizeForte } from "../../core/hero/abilities.js";
import { lookFromSeed, normalizeLook } from "../../core/look.js";
import { familyName, givenName, joinName } from "../../core/names.js";
import { team, teamShort, money, abilityName } from "../format.js";
import { fansText } from "../../core/hero/life.js";
import { avatar } from "../avatar.js";
import { sceneView } from "../scene.js";

const TYPE_TEXT = {
  contact: "🎯 ミート +8",
  power: "💪 パワー +8",
  speed: "👟 走力 +8",
  fielding: "🧤 守備力 +8",
  fastball: "🔥 球速 +3km/h",
  control: "🎯 コントロール +8",
  breaker: "🌀 変化球が1つ多い",
  stamina: "🫁 スタミナ +8",
};

/** 最初に選べる変化球の数（変化球派は1つ多い） */
const pitchCount = (type) => CONFIG.heroPitch.startPitches + ((CONFIG.pitcherTypes.find((t) => t.id === type) || {}).extraPitch || 0);

const CLASS_TEXT = {
  hs1: "期待の大型新人。若くして入団し、じっくり大成を狙える",
  hsLow: "下位指名からの下克上。選手生命が長く、粘り強く育てられる",
  col1: "即戦力の期待。1年目から一軍の控え争い",
  corpHigh: "完成度の高い社会人。1年目からレギュラーを狙える",
  colLow: "地道に力をつけて、はい上がる",
  ikusei: "背番号は3桁。まずは支配下登録を目指す。3年目のオフまでに登録されないと…",
};

// 年齢を選べる区分の、年齢ごとのひとこと
const AGE_TEXT = {
  ikusei: { 18: "いちばん遠回り。そのぶん選手生命が長い", 22: "体はできている。伸びる期間は短め", 24: "すぐ二軍の戦力。早く結果を出したい" },
};

function choiceGroup(options, current, onpick, cls = "choices") {
  const box = h("div", { class: cls });
  for (const o of options) {
    const b = h("button", { class: "choice", type: "button", "aria-pressed": String(o.value === current), onclick: () => {
      for (const x of box.children) x.setAttribute("aria-pressed", String(x === b));
      onpick(o.value);
    } }, o.label, o.sub ? h("span", { class: "sub" }, o.sub) : null);
    box.append(b);
  }
  return box;
}

/** 最初の変化球（いくつでも選べる上限まで。選ばなかった分はおまかせ） */
function pitchPicker(d) {
  const box = h("div", { class: "choices three pitch-pick" });
  const note = h("p", { class: "muted small", style: "margin-top:4px" });
  const sync = () => {
    const n = pitchCount(d.type);
    d.pitches = (d.pitches || []).slice(0, n);
    for (const b of box.children) b.setAttribute("aria-pressed", String(d.pitches.includes(b.dataset.v)));
    note.textContent = `${n}つまで選べます（${d.pitches.length}/${n}）。選ばなかった分はおまかせ`;
  };
  for (const name of Object.keys(CONFIG.league.pitches.kinds)) {
    box.append(h("button", { class: "choice", type: "button", "data-v": name, onclick: () => {
      const list = d.pitches || (d.pitches = []);
      const i = list.indexOf(name);
      if (i >= 0) list.splice(i, 1);
      else if (list.length < pitchCount(d.type)) list.push(name);
      else { list.shift(); list.push(name); }
      sync();
    } }, name));
  }
  sync();
  return { box, note, sync };
}

/** 得意（0〜2個）・苦手（0〜2個）を選ぶカード。同じ能力は両方に選べない */
function forteCard(d) {
  const F = CONFIG.hero.forte;
  const keys = forteEligibleKeys(d.role);
  d.forte = normalizeForte(d.forte, d.role);
  const gridCls = d.role === "p" ? "choices two" : "choices three";
  const strongBox = h("div", { class: gridCls });
  const weakBox = h("div", { class: gridCls });
  const summary = h("div", { class: "forte-summary" });

  const toggle = (side, k) => {
    const other = side === "strong" ? "weak" : "strong";
    if (d.forte[other].includes(k)) return;
    const list = d.forte[side];
    const limit = side === "strong" ? F.maxStrong : F.maxWeak;
    const idx = list.indexOf(k);
    if (idx >= 0) list.splice(idx, 1);
    else if (list.length < limit) list.push(k);
    else { list.shift(); list.push(k); }
    sync();
  };

  const buildButtons = (side, box) => {
    const cls = side === "weak" ? "choice weak-choice" : "choice";
    for (const k of keys) {
      box.append(h("button", {
        class: cls,
        type: "button",
        "data-k": k,
        onclick: () => toggle(side, k),
      }, abilityLabel(k)));
    }
  };

  const sync = () => {
    for (const b of strongBox.children) {
      const k = b.dataset.k;
      b.setAttribute("aria-pressed", String(d.forte.strong.includes(k)));
      b.disabled = d.forte.weak.includes(k);
    }
    for (const b of weakBox.children) {
      const k = b.dataset.k;
      b.setAttribute("aria-pressed", String(d.forte.weak.includes(k)));
      b.disabled = d.forte.strong.includes(k);
    }
    summary.textContent = formatForteSummary(d.forte, d.role);
  };

  buildButtons("strong", strongBox);
  buildButtons("weak", weakBox);
  sync();

  return card("得意・苦手（特化型・任意）",
    h("p", { class: "muted small", style: "margin:0 0 8px" }, "選ばなければ標準のまま。得意は初期値が高く強化費用が安く、苦手は低くて高くなります"),
    h("div", { class: "field" },
      h("span", {}, `得意（0〜${F.maxStrong}個・初期+${F.strongStart}／伸び×${F.strongGrowthMul}）`),
      strongBox),
    h("div", { class: "field" },
      h("span", {}, `苦手（0〜${F.maxWeak}個・初期${F.weakStart}／伸び×${F.weakGrowthMul}）`),
      weakBox),
    summary);
}

function lookCard(d, givenInput) {
  const L = CONFIG.look;
  const previewBox = h("div", { class: "look-preview" });
  const tabBar = h("div", { class: "seg", role: "group" });
  const tabBody = h("div", { class: "look-tab-body" });

  const renderPreview = () => {
    const p = {
      id: 0,
      name: d.name || "主人公",
      teamId: null,
      number: 1,
      age: 22,
      gender: d.gender,
      look: d.look,
    };
    setChildren(previewBox, avatar(p, { size: 112, condition: 3, wearCap: d.previewCap, look: d.look }));
  };

  const pickRow = (label, items, key, cls = "choices three look-choices", renderLabel = (x) => x.label) => {
    const box = h("div", { class: cls });
    for (const item of items) {
      const btn = h("button", {
        class: "choice",
        type: "button",
        "aria-pressed": String(d.look[key] === item.id),
        onclick: () => {
          d.look[key] = item.id;
          for (const x of box.children) x.setAttribute("aria-pressed", String(x === btn));
          renderPreview();
        },
      }, renderLabel(item));
      box.append(btn);
    }
    return h("div", { class: "field" }, h("span", {}, label), box);
  };

  const renderTabBar = () => {
    const tabs = [["body", "体・肌"], ["hair", "髪"], ["face", "顔"], ["gear", "小物"]];
    setChildren(tabBar, tabs.map(([id, label]) =>
      h("button", {
        type: "button",
        "aria-pressed": String(d.lookTab === id),
        onclick: () => {
          d.lookTab = id;
          renderTabBar();
          renderTabBody();
        },
      }, label)));
  };

  const renderTabBody = () => {
    const items = [];
    if (d.lookTab === "body") {
      items.push(pickRow("体型", L.bodyTypes, "bodyType", "choices four look-choices"));
      items.push(pickRow("肌色", L.skinTones, "skinTone", "choices three look-choices", (s) =>
        h("span", { class: "skin-choice" }, h("span", { class: "swatch-dot", style: `background:${s.base}` }), s.label)));
    } else if (d.lookTab === "hair") {
      items.push(pickRow("髪型", L.hairStyles[d.gender], "hairStyle", "choices three look-choices"));
      const curColor = L.hairColors.find((x) => x.id === d.look.hairColor) || L.hairColors[0];
      const colorLabel = h("span", {}, `髪色：${curColor.label}`);
      const grid = h("div", { class: "swatch-grid" });
      for (const c of L.hairColors) {
        const btn = h("button", {
          class: "swatch-btn",
          type: "button",
          title: c.label,
          "aria-label": c.label,
          "aria-pressed": String(d.look.hairColor === c.id),
          onclick: () => {
            d.look.hairColor = c.id;
            colorLabel.textContent = `髪色：${c.label}`;
            for (const x of grid.children) x.setAttribute("aria-pressed", String(x === btn));
            renderPreview();
          },
        }, h("span", { class: "swatch-dot", style: `background:${c.hex}` }));
        grid.append(btn);
      }
      items.push(h("div", { class: "field" }, colorLabel, grid));
    } else if (d.lookTab === "face") {
      items.push(pickRow("目", L.eyes, "eyes", "choices three look-choices"));
      items.push(pickRow("眉", L.brows, "brows", "choices four look-choices"));
      if (d.gender === "male") {
        items.push(pickRow("ヒゲ", L.beards, "beard", "choices three look-choices"));
      }
    } else {
      items.push(pickRow("メガネ", L.eyewears, "eyewear", "choices three look-choices"));
      const gearBox = h("div", { class: "choices three look-choices" });
      for (const g of L.gears) {
        const on = !!d.look.gear?.[g.id];
        const btn = h("button", {
          class: "choice",
          type: "button",
          "aria-pressed": String(on),
          onclick: () => {
            d.look.gear = d.look.gear || {};
            d.look.gear[g.id] = !d.look.gear[g.id];
            btn.setAttribute("aria-pressed", String(!!d.look.gear[g.id]));
            renderPreview();
          },
        }, g.label);
        gearBox.append(btn);
      }
      items.push(h("div", { class: "field" }, h("span", {}, "野球ギア（複数可）"), gearBox));
    }
    setChildren(tabBody, items);
  };

  const capBtn = h("button", {
    class: "choice",
    type: "button",
    "aria-pressed": String(d.previewCap),
    onclick: () => {
      d.previewCap = !d.previewCap;
      capBtn.textContent = d.previewCap ? "🧢 帽子：あり" : "🧢 帽子：なし";
      capBtn.setAttribute("aria-pressed", String(d.previewCap));
      renderPreview();
    },
  }, d.previewCap ? "🧢 帽子：あり" : "🧢 帽子：なし");

  const randBtn = h("button", {
    class: "choice",
    type: "button",
    onclick: () => {
      d.lookSeq = (d.lookSeq || 1) + 1;
      d.look = lookFromSeed(`create-${d.lookSeq}`, { gender: d.gender, role: d.role });
      renderPreview();
      renderTabBody();
    },
  }, "🎲 おまかせ");

  const genderPick = choiceGroup(
    L.genders.map((g) => ({ value: g.id, label: g.label })),
    d.gender,
    (v) => {
      if (v === d.gender) return;
      d.gender = v;
      const base = lookFromSeed(`create-${d.lookSeq || 1}`, { gender: v, role: d.role });
      d.look = normalizeLook({ ...d.look, gender: v, beard: v === "female" ? "none" : d.look.beard }, base);
      givenInput.placeholder = v === "female" ? "例：陽菜" : "例：太郎";
      renderPreview();
      renderTabBody();
    },
    "choices two"
  );

  renderPreview();
  renderTabBar();
  renderTabBody();

  return card("外見",
    h("div", { class: "look-top" },
      previewBox,
      h("div", { class: "look-controls" },
        genderPick,
        h("div", { class: "look-actions" }, randBtn, capBtn))),
    tabBar,
    tabBody);
}

export function createScreen(app) {
  const d = app.S.newHero || (app.S.newHero = { role: "f", name: "", familyName: "", givenName: "", pos: "遊撃手", hand: "右投右打", type: "contact", pitches: [], forte: { strong: [], weak: [] }, gender: "male", lookSeq: 1 });
  d.role = d.role || "f";
  if (d.familyName === undefined) d.familyName = familyName(d.name);
  if (d.givenName === undefined) d.givenName = givenName(d.name);
  d.name = joinName(d.familyName, d.givenName);
  d.forte = normalizeForte(d.forte, d.role);
  d.gender = d.gender === "female" ? "female" : "male";
  d.lookSeq = d.lookSeq || 1;
  d.lookTab = d.lookTab || "body";
  if (d.previewCap === undefined) d.previewCap = true;
  const baseLook = lookFromSeed(`create-${d.lookSeq}`, { gender: d.gender, role: d.role });
  d.look = d.look ? normalizeLook({ ...d.look, gender: d.gender }, baseLook) : baseLook;

  const pit = d.role === "p";
  const familyInput = h("input", { class: "input", type: "text", maxLength: 6, value: d.familyName, placeholder: "例：山田", autocomplete: "off", oninput: (e) => { d.familyName = e.target.value; d.name = joinName(d.familyName, d.givenName); } });
  const givenInput = h("input", { class: "input", type: "text", maxLength: 6, value: d.givenName, placeholder: d.gender === "female" ? "例：陽菜" : "例：太郎", autocomplete: "off", oninput: (e) => { d.givenName = e.target.value; d.name = joinName(d.familyName, d.givenName); } });
  const err = h("p", { class: "down small", hidden: true }, "苗字と名前をどちらも入れてください（各6文字まで）");
  const types = pit ? CONFIG.pitcherTypes : CONFIG.heroTypes;
  if (!types.some((t) => t.id === d.type)) d.type = types[0].id;
  const picker = pit ? pitchPicker(d) : null;
  const legacyBanner = d.legacy
    ? h("div", { class: "banner small legacy-banner" },
      h("strong", {}, `👶 ${d.legacy.generation}世選手としてプロを目指す`),
      h("div", { class: "small" }, `${d.legacy.parentName}さん（親・${teamShort(d.legacy.parentTeamId)}）の記録や道具の一部を引き継いでスタートします。同じ役割を選ぶと得意能力と特殊能力も引き継げます。`))
    : null;
  return {
    title: "選手を作る",
    body: [
      legacyBanner,
      lookCard(d, givenInput),
      card(null,
        h("div", { class: "name-fields" },
          h("label", { class: "field" }, h("span", {}, "苗字"), familyInput),
          h("label", { class: "field" }, h("span", {}, "名前"), givenInput)),
        h("div", { class: "field" }, h("span", {}, "野手か投手か"),
          choiceGroup([{ value: "f", label: "🧤 野手" }, { value: "p", label: "⚾ 投手" }], d.role, (v) => { if (v !== d.role) { d.role = v; d.forte = { strong: [], weak: [] }; app.refresh(); } }, "choices two")),
        pit ? null : h("div", { class: "field" }, h("span", {}, "ポジション"),
          choiceGroup(CONFIG.positions.map((p) => ({ value: p, label: p.replace("手", "") })), d.pos, (v) => { d.pos = v; }, "choices four")),
        h("div", { class: "field" }, h("span", {}, "投打"),
          choiceGroup(CONFIG.handedness.map((x) => ({ value: x, label: x })), d.hand, (v) => { d.hand = v; }, "choices three")),
        h("div", { class: "field" }, h("span", {}, "タイプ"),
          choiceGroup(types.map((t) => ({ value: t.id, label: t.name, sub: TYPE_TEXT[t.id] })), d.type, (v) => { d.type = v; if (picker) picker.sync(); }, "choices two")),
        pit ? h("div", { class: "field" }, h("span", {}, "最初の変化球"), picker.box, picker.note) : null),
      forteCard(d),
      err,
      h("div", { class: "btn-row wide-right" },
        button("もどる", () => (d.legacy && app.S.G?.retired ? app.go("retire") : app.go("slots", { mode: "new" })), "btn secondary"),
        button("ドラフト会議へ", () => {
          const fam = String(d.familyName || "").replace(/[\s\u3000]+/g, "");
          const giv = String(d.givenName || "").replace(/[\s\u3000]+/g, "");
          if (!fam || fam.length > 6) { err.hidden = false; familyInput.focus(); return; }
          if (!giv || giv.length > 6) { err.hidden = false; givenInput.focus(); return; }
          err.hidden = true;
          d.familyName = fam;
          d.givenName = giv;
          d.name = `${fam} ${giv}`;
          app.go("draft");
        })),
    ],
  };
}

export function draftScreen(app) {
  const d = app.S.newHero;
  if (!d.draftClass) d.draftClass = "col1";
  if (d.teamId === undefined) d.teamId = null;
  const info = h("div");
  const renderInfo = () => {
    const base = CONFIG.draftClasses.find((x) => x.id === d.draftClass);
    if (!base.ages.includes(d.age)) d.age = base.ages[0];
    const dc = classForAge(base, d.age);
    setChildren(info, card(null,
      h("p", { class: "small", style: "margin-bottom:6px" }, CLASS_TEXT[dc.id]),
      h("div", { class: "info-grid-plain" },
        h("div", {}, h("span", { class: "muted small" }, "能力の目安"), h("div", {}, dc.avg)),
        h("div", {}, h("span", { class: "muted small" }, "1年目の年俸"), h("div", {}, money(dc.salary))),
        h("div", {}, h("span", { class: "muted small" }, dc.ikusei ? "支度金" : "契約金"), h("div", {}, money(dc.bonus)))),
      dc.ages.length > 1
        ? h("div", { style: "margin-top:8px" },
          choiceGroup(dc.ages.map((a) => ({ value: a, label: `${a}歳で入団`, sub: (a === 18 ? "高卒" : a === 22 ? "大卒" : "社会人") + (base.byAge ? `・能力${classForAge(base, a).avg}` : "") })), d.age, (v) => { d.age = v; if (base.byAge) renderInfo(); }, dc.ages.length > 2 ? "choices three" : "choices two"),
          AGE_TEXT[dc.id] ? h("p", { class: "muted small", style: "margin-top:6px" }, AGE_TEXT[dc.id][d.age]) : null)
        : null));
  };
  renderInfo();
  const list = h("div", { class: "choices two" });
  for (const dc of CONFIG.draftClasses) {
    const b = h("button", { class: "choice", type: "button", "aria-pressed": String(dc.id === d.draftClass), onclick: () => {
      d.draftClass = dc.id;
      for (const x of list.children) x.setAttribute("aria-pressed", String(x === b));
      renderInfo();
    } }, dc.name.replace("（3〜5位）", "").replace("（1〜2位）", ""), h("span", { class: "sub" }, dc.byAge ? `${dc.ages.join("・")}歳` : `${dc.ages.join("か")}歳・能力${dc.avg}`));
    list.append(b);
  }
  const teamBox = h("div");
  const renderTeams = () => {
    const anyBtn = h("button", { class: "choice", type: "button", style: "width:100%", "aria-pressed": String(d.teamId === null), onclick: () => {
      d.teamId = null;
      renderTeams();
    } }, d.legacy && d.legacy.parentTeamId != null
      ? `🎲 おまかせ（親の古巣・${teamShort(d.legacy.parentTeamId)}がやや指名しやすい）`
      : "🎲 おまかせ（12球団からランダム）");
    const lgBlocks = CONFIG.leagues.map((lg) => h("div", {},
      h("p", { class: "muted small", style: "margin:8px 0 4px" }, lg.name),
      h("div", { class: "choices two team-pick" }, CONFIG.teams.filter((t) => t.league === lg.id).map((t) =>
        h("button", { class: "choice", type: "button", style: `--tc:${t.color}`, "aria-pressed": String(d.teamId === t.id), onclick: () => {
          d.teamId = t.id;
          renderTeams();
        } }, t.nickname)))));
    setChildren(teamBox, card("希望球団（ドラフト先）", anyBtn, ...lgBlocks));
  };
  renderTeams();
  return {
    title: "ドラフト会議",
    sub: "どの区分で入団する？（成長の型は入団後のお楽しみ）",
    body: [
      list,
      h("div", { class: "spacer" }),
      info,
      teamBox,
      h("div", { class: "btn-row wide-right" },
        button("もどる", () => app.go("create"), "btn secondary"),
        button("この区分で入団", () => { d.pending = null; app.go("reveal"); })),
    ],
  };
}

function pickRound(dc, rng) {
  switch (dc.id) {
    case "hs1": case "col1": return "1位";
    case "corpHigh": return rng() < 0.6 ? "1位" : "2位";
    case "hsLow": return `${3 + Math.floor(rng() * 3)}位`;
    case "colLow": return `${4 + Math.floor(rng() * 4)}位`;
    default: return `育成${1 + Math.floor(rng() * 3)}位`;
  }
}

export function revealScreen(app) {
  const d = app.S.newHero;
  const dc = CONFIG.draftClasses.find((x) => x.id === d.draftClass);
  // 乱数のシードは、遊ぶたびに変わるように時刻などから作る。描き直しても同じ指名になるよう、作った結果は残す
  if (!d.pending) {
    const seed = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const forte = d.forte ? { strong: [...d.forte.strong], weak: [...d.forte.weak] } : { strong: [], weak: [] };
    const o = d.role === "p"
      ? { role: "p", name: d.name, hand: d.hand, type: d.type, pitches: d.pitches || [], forte, draftClass: d.draftClass, age: d.age, gender: d.gender || "male", look: d.look ? structuredClone(d.look) : undefined }
      : { name: d.name, pos: d.pos, hand: d.hand, type: d.type, forte, draftClass: d.draftClass, age: d.age, gender: d.gender || "male", look: d.look ? structuredClone(d.look) : undefined };
    if (d.teamId != null) o.teamId = d.teamId;
    if (d.legacy) o.legacy = d.legacy;
    d.pending = { G: newCareer(seed, o), round: pickRound(dc, Math.random) };
  }
  const { G, round } = d.pending;
  const p = heroOf(G);
  const fast = app.S.settings.speed === "fast";
  const sceneEl = h("div", { class: "reveal-scene" },
    sceneView({
      sceneId: "draft",
      time: "day",
      teamId: p.teamId,
      pose: { poseId: "draftPress", hero: p, teamId: p.teamId },
      fast,
    }));
  const lines = [
    h("div", { class: "line" }, "ドラフト会議 当日"),
    h("div", { class: "line" }, `「${dc.ikusei ? "育成選手" : "選択希望選手"}　${round}……」`),
    h("div", { class: "line team" }, team(p.teamId)),
    h("div", { class: "line" }, `${d.name}　${d.role === "p" ? "投手" : d.pos}`),
  ];
  if (p.gtype === "genius") lines.push(h("div", { class: "line", style: "color:#f2c94c" }, "スカウト「あいつは、何かを持っている」"));
  const inh = G.legacy?.inherited;
  const inhItems = [];
  if (inh) {
    if (inh.abilities?.length) inhItems.push(`能力 +${CONFIG.legacy?.abilityBonus ?? 3}（${inh.abilities.map(abilityName).join("・")}）`);
    if (inh.skill) inhItems.push(`特殊能力「${inh.skill.name}${typeof inh.skill.value === "string" ? ` ${inh.skill.value}` : ""}」`);
    if (inh.gear) inhItems.push(`親からの道具「${inh.gear.label}」`);
    if (inh.fans > 0) inhItems.push(`注目ファン +${fansText(inh.fans)}`);
  }
  const go = button("入団する", async () => {
    go.disabled = true;
    app.S.G = G;
    app.S.flow = null;
    app.S.newHero = null;
    G.log.push({ year: 1, week: 0, type: "draft", text: `${team(p.teamId)}から${round}指名を受けて入団` });
    if (G.legacy) {
      G.log.push({
        year: 1,
        week: 0,
        type: "legacy",
        text: `${G.legacy.parentName}さん（親）のあとを継ぎ${G.legacy.generation}世選手として入団${inhItems.length ? `（引き継ぎ：${inhItems.join("／")}）` : ""}`,
      });
    }
    await app.save();
    app.go("home");
  }, "btn", { disabled: true });
  (async () => {
    for (let i = 0; i < lines.length; i++) {
      await sleep(fast ? 250 : 900);
      lines[i].classList.add("show");
      if (i === 2) sceneEl.classList.add("show");
    }
    go.disabled = false;
  })();
  return {
    title: "ドラフト会議",
    body: [
      sceneEl,
      h("div", { class: "reveal" }, lines),
      card(null, h("dl", { class: "kv" },
        h("dt", {}, "年齢"), h("dd", {}, `${p.age}歳`),
        h("dt", {}, dc.ikusei ? "支度金" : "契約金"), h("dd", {}, money(dc.bonus)),
        h("dt", {}, "1年目の年俸"), h("dd", {}, money(dc.salary)))),
      inhItems.length
        ? card(`👪 ${G.legacy.parentName}さん（親）からの引き継ぎ`,
          h("ul", { class: "small", style: "margin:0;padding-left:18px" }, inhItems.map((x) => h("li", {}, x))))
        : null,
      go,
    ],
  };
}
