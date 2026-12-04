// 選手作成 → ドラフト区分を選ぶ → 指名の瞬間
import { h, button, card, sleep, setChildren } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { newCareer, heroOf } from "../../core/career.js";
import { classForAge } from "../../core/hero/create.js";
import { team, money } from "../format.js";

const TYPE_TEXT = {
  contact: "🎯 ミート +8",
  power: "💪 パワー +8",
  speed: "👟 走力 +8",
  fielding: "🧤 守備力 +8",
  fastball: "🔥 球速 +8",
  control: "🎯 コントロール +8",
  breaker: "🌀 変化球が1つ多い",
  stamina: "🫁 スタミナ +8",
};

/** 最初に選べる変化球の数（変化球派は1つ多い） */
const pitchCount = (type) => CONFIG.heroPitch.startPitches + ((CONFIG.pitcherTypes.find((t) => t.id === type) || {}).extraPitch || 0);

const CLASS_TEXT = {
  hs1: "期待の大型新人。伸びしろは最大級だが、最初は二軍で体づくりから",
  hsLow: "下位指名からの下克上。伸びしろは人それぞれ",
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

export function createScreen(app) {
  const d = app.S.newHero || (app.S.newHero = { role: "f", name: "", pos: "遊撃手", hand: "右投右打", type: "contact", pitches: [] });
  d.role = d.role || "f";
  const pit = d.role === "p";
  const name = h("input", { class: "input", type: "text", maxLength: 10, value: d.name, placeholder: "例：山田 太郎", autocomplete: "off", oninput: (e) => { d.name = e.target.value; } });
  const err = h("p", { class: "down small", hidden: true }, "名前を入れてください（10文字まで）");
  const types = pit ? CONFIG.pitcherTypes : CONFIG.heroTypes;
  if (!types.some((t) => t.id === d.type)) d.type = types[0].id;
  const picker = pit ? pitchPicker(d) : null;
  return {
    title: "選手を作る",
    body: [
      card(null,
        h("label", { class: "field" }, h("span", {}, "名前"), name),
        h("div", { class: "field" }, h("span", {}, "野手か投手か"),
          choiceGroup([{ value: "f", label: "🧤 野手" }, { value: "p", label: "⚾ 投手" }], d.role, (v) => { if (v !== d.role) { d.role = v; app.refresh(); } }, "choices two")),
        pit ? null : h("div", { class: "field" }, h("span", {}, "ポジション"),
          choiceGroup(CONFIG.positions.map((p) => ({ value: p, label: p.replace("手", "") })), d.pos, (v) => { d.pos = v; }, "choices four")),
        h("div", { class: "field" }, h("span", {}, "投打"),
          choiceGroup(CONFIG.handedness.map((x) => ({ value: x, label: x })), d.hand, (v) => { d.hand = v; }, "choices three")),
        h("div", { class: "field" }, h("span", {}, "タイプ"),
          choiceGroup(types.map((t) => ({ value: t.id, label: t.name, sub: TYPE_TEXT[t.id] })), d.type, (v) => { d.type = v; if (picker) picker.sync(); }, "choices two")),
        pit ? h("div", { class: "field" }, h("span", {}, "最初の変化球"), picker.box, picker.note) : null),
      err,
      h("div", { class: "btn-row wide-right" },
        button("もどる", () => app.go("slots", { mode: "new" }), "btn secondary"),
        button("ドラフト会議へ", () => {
          d.name = d.name.trim();
          if (!d.name || d.name.length > 10) { err.hidden = false; name.focus(); return; }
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
    } }, "🎲 おまかせ（12球団からランダム）");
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
    sub: "どの区分で入団する？（伸びしろと成長の型は入団後のお楽しみ）",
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
    const o = d.role === "p"
      ? { role: "p", name: d.name, hand: d.hand, type: d.type, pitches: d.pitches || [], draftClass: d.draftClass, age: d.age }
      : { name: d.name, pos: d.pos, hand: d.hand, type: d.type, draftClass: d.draftClass, age: d.age };
    if (d.teamId != null) o.teamId = d.teamId;
    d.pending = { G: newCareer(seed, o), round: pickRound(dc, Math.random) };
  }
  const { G, round } = d.pending;
  const p = heroOf(G);
  const lines = [
    h("div", { class: "line" }, "ドラフト会議 当日"),
    h("div", { class: "line" }, `「${dc.ikusei ? "育成選手" : "選択希望選手"}　${round}……」`),
    h("div", { class: "line team" }, team(p.teamId)),
    h("div", { class: "line" }, `${d.name}　${d.role === "p" ? "投手" : d.pos}`),
  ];
  if (p.gtype === "genius") lines.push(h("div", { class: "line", style: "color:#f2c94c" }, "スカウト「あいつは、何かを持っている」"));
  const go = button("入団する", async () => {
    go.disabled = true;
    app.S.G = G;
    app.S.flow = null;
    app.S.newHero = null;
    G.log.push({ year: 1, week: 0, type: "draft", text: `${team(p.teamId)}から${round}指名を受けて入団` });
    await app.save();
    app.go("home");
  }, "btn", { disabled: true });
  (async () => {
    const fast = app.S.settings.speed === "fast";
    for (const l of lines) {
      await sleep(fast ? 250 : 900);
      l.classList.add("show");
    }
    go.disabled = false;
  })();
  return {
    title: "ドラフト会議",
    body: [
      h("div", { class: "reveal" }, lines),
      card(null, h("dl", { class: "kv" },
        h("dt", {}, "年齢"), h("dd", {}, `${p.age}歳`),
        h("dt", {}, dc.ikusei ? "支度金" : "契約金"), h("dd", {}, money(dc.bonus)),
        h("dt", {}, "1年目の年俸"), h("dd", {}, money(dc.salary)))),
      go,
    ],
  };
}
