// 選手作成 → ドラフト区分を選ぶ → 指名の瞬間
import { h, button, card, sleep, setChildren } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { newCareer, heroOf } from "../../core/career.js";
import { team, money } from "../format.js";

const TYPE_TEXT = {
  contact: "ミート +8。ヒットを量産する",
  power: "パワー +8。一発で試合を決める",
  speed: "走力 +8。足でかき回す",
  fielding: "守備力 +8。堅い守りで信頼を得る",
};

const CLASS_TEXT = {
  hs1: "期待の大型新人。伸びしろは最大級だが、最初は二軍で体づくりから",
  hsLow: "下位指名からの下克上。伸びしろは人それぞれ",
  col1: "即戦力の期待。1年目から一軍の控え争い",
  corpHigh: "完成度の高い社会人。1年目からレギュラーを狙える",
  colLow: "地道に力をつけて、はい上がる",
  ikusei: "背番号は3桁。まずは支配下登録を目指す。3年目のオフまでに登録されないと…",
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

export function createScreen(app) {
  const d = app.S.newHero || (app.S.newHero = { name: "", pos: "遊撃手", hand: "右投右打", type: "contact" });
  const name = h("input", { class: "input", type: "text", maxLength: 10, value: d.name, placeholder: "例：山田 太郎", autocomplete: "off", oninput: (e) => { d.name = e.target.value; } });
  const err = h("p", { class: "down small", hidden: true }, "名前を入れてください（10文字まで）");
  return {
    title: "選手を作る",
    body: [
      card(null,
        h("label", { class: "field" }, h("span", {}, "名前"), name),
        h("div", { class: "field" }, h("span", {}, "ポジション"),
          choiceGroup(CONFIG.positions.map((p) => ({ value: p, label: p })), d.pos, (v) => { d.pos = v; }, "choices")),
        h("div", { class: "field" }, h("span", {}, "投打"),
          choiceGroup(CONFIG.handedness.map((x) => ({ value: x, label: x })), d.hand, (v) => { d.hand = v; }, "choices")),
        h("div", { class: "field" }, h("span", {}, "タイプ"),
          choiceGroup(CONFIG.heroTypes.map((t) => ({ value: t.id, label: t.name, sub: TYPE_TEXT[t.id] })), d.type, (v) => { d.type = v; }, "choices two"))),
      err,
      button("次へ（ドラフト会議）", () => {
        d.name = d.name.trim();
        if (!d.name || d.name.length > 10) { err.hidden = false; name.focus(); return; }
        app.go("draft");
      }),
      button("もどる", () => app.go("slots", { mode: "new" }), "btn secondary"),
    ],
  };
}

export function draftScreen(app) {
  const d = app.S.newHero;
  if (!d.draftClass) d.draftClass = "col1";
  const ageBox = h("div");
  const renderAge = () => {
    const dc = CONFIG.draftClasses.find((x) => x.id === d.draftClass);
    if (!dc.ages.includes(d.age)) d.age = dc.ages[0];
    setChildren(ageBox, dc.ages.length > 1
      ? h("div", { class: "field" }, h("span", {}, "入団するときの年齢"),
        choiceGroup(dc.ages.map((a) => ({ value: a, label: `${a}歳`, sub: a === 18 ? "高卒" : a === 22 ? "大卒" : "社会人" })), d.age, (v) => { d.age = v; }, "choices two"))
      : null);
  };
  renderAge();
  const list = h("div", { class: "action-list" });
  for (const dc of CONFIG.draftClasses) {
    const b = h("button", { class: "action", type: "button", "aria-pressed": String(dc.id === d.draftClass), onclick: () => {
      d.draftClass = dc.id;
      for (const x of list.children) x.setAttribute("aria-pressed", String(x === b));
      renderAge();
    } },
    h("span", { class: "a-name" }, dc.name,
      h("small", {}, `${dc.ages.join("か")}歳・能力の目安 ${dc.avg}・年俸 ${money(dc.salary)}・${dc.ikusei ? "支度金" : "契約金"} ${money(dc.bonus)}`),
      h("small", {}, CLASS_TEXT[dc.id])));
    list.append(b);
  }
  return {
    title: "ドラフト会議",
    body: [
      h("p", { class: "muted small" }, "どの区分で入団するかを選んでください。区分で、入団時の年齢・能力・伸びしろ・年俸が決まります。伸びしろと成長の型は、入団してからのお楽しみ。"),
      list,
      ageBox,
      h("div", { class: "spacer" }),
      button("この区分で入団", () => { d.pending = null; app.go("reveal"); }),
      button("もどる", () => app.go("create"), "btn secondary"),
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
    d.pending = { G: newCareer(seed, { name: d.name, pos: d.pos, hand: d.hand, type: d.type, draftClass: d.draftClass, age: d.age }), round: pickRound(dc, Math.random) };
  }
  const { G, round } = d.pending;
  const p = heroOf(G);
  const lines = [
    h("div", { class: "line" }, "ドラフト会議 当日"),
    h("div", { class: "line" }, `「${dc.ikusei ? "育成選手" : "選択希望選手"}　${round}……」`),
    h("div", { class: "line team" }, team(p.teamId)),
    h("div", { class: "line" }, `${d.name}　${d.pos}`),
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
