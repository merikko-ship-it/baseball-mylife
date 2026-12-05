// 交際・結婚・家族の小窓（第2弾 L3）：出会い・プロポーズ・結婚式。計算は core/hero/family.js
import { h, setChildren, button, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { acceptMeet, declineMeet, canPropose, propose, proposeChance, holdWedding, kindDef, traitDef, partnerOf, isMarried, stageName } from "../../core/hero/family.js";
import { money } from "../format.js";
import { personFace } from "../people.js";
import { lookOf } from "../../core/look.js";
import { answerScandal, hushCost } from "../../core/hero/scandal.js";
import { sceneView, talk, sceneTime, weddingChapelVariant } from "../scene.js";

const V = () => CONFIG.life.love;

/** 小窓を出す。options: [{ label, sub, disabled, onPick }] から1つ選んで「決める」 */
export function pickDialog(text, options, okLabel, onOk, cancelLabel = "あとで", onCancel = null, face = null, visual = null) {
  if (document.querySelector(".overlay")) return;
  let picked = null;
  const sceneHost = visual?.scene ? h("div", { class: "dialog-scene" }, visual.scene) : null;
  const go = button(okLabel, async () => { overlay.remove(); await onOk(picked); }, "btn", { disabled: options.length > 0 });
  const list = h("div", { class: "camp-list" });
  for (const o of options) {
    const b = h("button", { class: "camp-opt", type: "button", disabled: !!o.disabled, "aria-pressed": "false", onclick: () => {
      picked = o.value;
      for (const y of list.children) y.setAttribute("aria-pressed", String(y === b));
      go.disabled = false;
      if (sceneHost && typeof visual?.onPickScene === "function") {
        const nextScene = visual.onPickScene(o.value);
        if (nextScene) setChildren(sceneHost, nextScene);
      }
    } }, h("span", { class: "camp-head" }, h("b", {}, o.label), h("span", { class: "small" }, o.right || "")), o.sub ? h("span", { class: "muted small" }, o.sub) : null);
    list.append(b);
  }
  const header = visual?.talk
    ? visual.talk
    : face ? h("div", { class: "dialog-head" }, face, h("p", {}, text)) : h("p", {}, text);
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      sceneHost,
      header,
      options.length ? list : null,
      h("div", { class: "dialog-buttons", style: "margin-top:12px" },
        button(cancelLabel, async () => { overlay.remove(); if (onCancel) await onCancel(); }, "btn secondary"),
        go)));
  document.body.append(overlay);
}

function sceneAlertDialog(message, visual) {
  return new Promise((resolve) => {
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        visual.scene,
        visual.talk || h("p", {}, message),
        button("OK", () => { overlay.remove(); resolve(); })));
    document.body.append(overlay);
  });
}

export const finish = async (app, msg, visual = null) => {
  await app.save();
  if (msg) {
    if (visual?.scene) await sceneAlertDialog(msg, visual);
    else await alertDialog(msg);
  }
  app.refresh();
};

/** 出会い：会ってみるか */
export function meetDialog(app) {
  const G = app.S.G, p = heroOf(G), m = p.life.meetOffer;
  if (!m) return;
  const fast = app.S.settings.speed === "fast";
  const face = personFace("partner", { seed: m.name, variant: m.kind, teamId: p.teamId, expression: "smile", size: 52 });
  const scene = sceneView({
    sceneId: "proposal",
    time: "evening",
    teamId: p.teamId,
    people: [
      { pos: "left", kind: "partner", opts: { seed: m.name, variant: m.kind, teamId: p.teamId, expression: "smile" } },
      { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: 3 } },
    ],
    fast,
    compact: true,
  });
  const bubble = talk({
    face,
    name: `${m.name}（${kindDef(m.kind).name}）`,
    lines: [`${traitDef(m.trait).name}らしい。`, "また会ってみる？"],
    fast,
    compact: true,
  });
  pickDialog(`💐 ${kindDef(m.kind).name}の${m.name}さん。\n${traitDef(m.trait).name}らしい。\nまた会ってみる？`, [], "会ってみる",
    () => finish(app, acceptMeet(p)), "やめておく", () => { declineMeet(p); return finish(app, null); }, face, { scene, talk: bubble });
}

/** プロポーズ：指輪を選ぶ */
export function proposeDialog(app) {
  const G = app.S.G, p = heroOf(G), x = partnerOf(p);
  if (!canPropose(p)) return;
  const fast = app.S.settings.speed === "fast";
  const face = personFace("partner", { seed: x.name, variant: x.kind, teamId: p.teamId, expression: "blush", size: 52 });
  const scene = sceneView({
    sceneId: "proposal",
    time: "night",
    teamId: p.teamId,
    people: [{ pos: "right", kind: "partner", opts: { seed: x.name, variant: x.kind, teamId: p.teamId, expression: "blush" } }],
    pose: { poseId: "suit", hero: p, teamId: p.teamId, pos: "left" },
    fast,
    compact: true,
  });
  const bubble = talk({
    face,
    name: `${x.name}さん`,
    lines: [
      `${x.name}さんにプロポーズする？`,
      "指輪を選ぶ（指輪のお金は、うまくいかなくても戻らない）",
    ],
    fast,
    compact: true,
  });
  const opts = V().rings.map((r) => ({
    value: r.id, label: r.name, right: money(r.price), disabled: p.life.money < r.price,
    sub: p.life.money < r.price ? "お金が足りない" : `うまくいく見込み ${Math.round(proposeChance(p, r.id) * 100)}%`,
  }));
  pickDialog(`💍 ${x.name}さんにプロポーズする？\n指輪を選ぶ（指輪のお金は、うまくいかなくても戻らない）`, opts, "伝える", async (id) => {
    const r = propose(p, id, G.rng);
    await finish(app, r.text);
    if (r.ok) weddingDialog(app);
  }, "あとで", null, face, { scene, talk: bubble });
}

/** 結婚式：式の大きさを選ぶ */
export function weddingDialog(app) {
  const G = app.S.G, p = heroOf(G), x = partnerOf(p);
  if (!x || x.stage !== "engaged") return;
  const fast = app.S.settings.speed === "fast";
  const face = personFace("partner", { seed: x.name, variant: x.kind, teamId: p.teamId, expression: "smile", mark: "heart", size: 52 });
  const buildWeddingScene = (weddingId) => sceneView({
    sceneId: "chapel",
    variant: weddingChapelVariant(weddingId),
    time: "day",
    teamId: p.teamId,
    pose: [
      { poseId: "wedding", hero: p, teamId: p.teamId, expression: "smile", pos: "left" },
      { poseId: "wedding", partner: x, kind: "partner", teamId: p.teamId, expression: "smile", pos: "right" },
    ],
    fast,
    compact: true,
  });
  const bubble = talk({
    face,
    name: `${x.name}さん`,
    lines: [
      `${x.name}さんとの結婚式。どんな式にする？`,
      `結婚すると家族の生活費（月${CONFIG.life.family.livingPerMonth}万円〜）がかかる。休養がよく効き、やる気が下がりにくくなる`,
    ],
    fast,
    compact: true,
  });
  const opts = V().weddings.map((w) => ({
    value: w.id, label: w.name, right: money(w.price), disabled: p.life.money < w.price,
    sub: p.life.money < w.price ? "お金が足りない" : `ファン +${w.fans.toLocaleString("ja-JP")}人`,
  }));
  pickDialog(`💒 ${x.name}さんとの結婚式。どんな式にする？\n結婚すると、家族の生活費（月${CONFIG.life.family.livingPerMonth}万円〜）がかかる。休養がよく効き、やる気が下がりにくくなる`, opts, "この式にする",
    (id) => {
      const text = holdWedding(G, id);
      const doneScene = buildWeddingScene(id);
      return finish(app, text, { scene: doneScene, talk: h("p", {}, text) });
    }, "あとで", null, face, { scene: buildWeddingScene("normal"), onPickScene: buildWeddingScene, talk: bubble });
}

/** 週刊誌の記者の連絡：もみ消す・正直に謝る・知らんぷり（第2弾 L4） */
export function scandalDialog(app) {
  const G = app.S.G, p = heroOf(G), sc = p.life.scandal;
  if (!sc || !sc.pending) return;
  const fast = app.S.settings.speed === "fast";
  const S = CONFIG.life.scandal, k = S.kinds[sc.kind];
  const cost = hushCost(p);
  const face = personFace("tabloid", { seed: `scandal-${sc.year}-${sc.week}`, expression: "smile", size: 52 });
  const scene = sceneView({
    sceneId: "tabloidCover",
    time: "night",
    teamId: p.teamId,
    people: [{ kind: "tabloid", opts: { seed: `scandal-${sc.year}-${sc.week}`, expression: "smile" } }],
    fast,
    compact: true,
  });
  const bubble = talk({
    face,
    name: "週刊誌の記者",
    lines: [
      `「${k.title}」について記事にする予定なんですが、いかがでしょう？`,
      "（答えないまま週を越すと、知らんぷりになります）",
    ],
    fast,
    compact: true,
  });
  const opts = [
    { value: "hush", label: "もみ消す", right: money(cost), disabled: p.life.money < cost, sub: p.life.money < cost ? "お金が足りない" : "たいていは収まる。ときどき失敗して、払った上に大きく書かれる。もみ消すたびに高くなる" },
    { value: "apologize", label: "正直に謝る", right: "罰金あり", sub: "記事になり、イメージ・ファン・信頼度が下がる。そのかわり気持ちを切りかえられる" },
    { value: "ignore", label: "知らんぷり", right: "", sub: "半分くらいは記事にならない。出たときは、謝るより大きく下がる" },
  ];
  pickDialog(`📰 週刊誌の記者から連絡が来た。\n「${k.title}」について記事にするという。どうする？\n（答えないまま週を越すと、知らんぷり）`, opts, "決める", async (choice) => {
    let news;
    try { news = answerScandal(G, choice, G.rng); } catch (e) { await alertDialog(String(e.message)); return; }
    G.log = G.log || [];
    for (const n of news) G.log.push({ year: G.L.year, week: G.week, ...n });
    const paper = news.find((n) => n.type === "scandal" && n.text.startsWith("週刊誌に「"));
    if (paper) p.life.paperScandal = paper; // 今週のスポーツ新聞に載せる
    await finish(app, news.map((n) => n.text).join("\n"));
  }, "あとで", null, face, { scene, talk: bubble });
}

/** ホームの「やること」に出すボタン */
export function familyTodo(app, p, short) {
  const out = [];
  const x = partnerOf(p);
  if (p.life.meetOffer) out.push(button(short ? "💐 出会い" : "💐 出会いがあった", () => meetDialog(app), "btn small"));
  if (x && x.stage === "engaged") out.push(button(short ? "💒 結婚式" : "💒 結婚式を決める", () => weddingDialog(app), "btn small"));
  else if (canPropose(p)) out.push(button(short ? "💍 プロポーズ" : "💍 プロポーズする", () => proposeDialog(app), "btn small"));
  return out;
}

/** お金と暮らしの画面の「家族」の欄の中身 */
export function familyLines(p) {
  const life = p.life, x = partnerOf(p);
  const lines = [];
  if (isMarried(p)) {
    lines.push(`妻：${life.spouse.name}（${life.spouse.year}年目に結婚）`);
    const kids = life.children || [];
    lines.push(kids.length ? `子ども：${kids.map((k) => `${k.name}（${k.year}年目生まれ）`).join("・")}` : "子ども：まだいない");
  } else if (x) {
    lines.push(`${stageName(x)}：${x.name}さん（${traitDef(x.trait).name}）`);
    lines.push(x.stage === "engaged" ? "婚約中。結婚式を決めよう" : `親密度 ${Math.round(x.affinity)}/100${x.stage === "dating" ? `・付き合って${x.weeks || 0}週` : ""}`);
  } else lines.push("今はひとり。出会いは年に1〜2回ほど");
  return lines;
}

/** お金と暮らしの画面の「家族」の欄の中身（顔つき） */
export function familyView(p, year) {
  const life = p.life, x = partnerOf(p);
  if (isMarried(p)) {
    const rows = [
      h("div", { class: "family-row" },
        personFace("spouse", { seed: life.spouse.name, variant: life.spouse.kind, teamId: p.teamId, expression: "smile", size: 48 }),
        h("div", { class: "family-info" },
          h("div", { class: "small" }, `妻：${life.spouse.name}`),
          h("div", { class: "muted small" }, `${life.spouse.year}年目に結婚`))),
    ];
    const kids = life.children || [];
    if (kids.length) {
      const parentLook = lookOf(p);
      for (const k of kids) {
        const age = Math.max(0, (year ?? k.year) - k.year);
        rows.push(h("div", { class: "family-row" },
          personFace("child", { seed: k.name, age, skinTone: parentLook.skinTone, hairColor: parentLook.hairColor, expression: "smile", size: 44 }),
          h("div", { class: "family-info" },
            h("div", { class: "small" }, `子ども：${k.name}（${age}歳）`),
            h("div", { class: "muted small" }, `${k.year}年目生まれ`))));
      }
    } else {
      rows.push(h("p", { class: "muted small", style: "margin:0" }, "子ども：まだいない"));
    }
    return h("div", { class: "family-list" }, rows);
  }
  if (x) {
    return h("div", { class: "family-list" },
      h("div", { class: "family-row" },
        personFace("partner", { seed: x.name, variant: x.kind, teamId: p.teamId, expression: x.stage === "engaged" ? "blush" : "smile", size: 48 }),
        h("div", { class: "family-info" },
          h("div", { class: "small" }, `${stageName(x)}：${x.name}さん（${traitDef(x.trait).name}）`),
          h("div", { class: "muted small" }, x.stage === "engaged" ? "婚約中。結婚式を決めよう" : `親密度 ${Math.round(x.affinity)}/100${x.stage === "dating" ? `・付き合って${x.weeks || 0}週` : ""}`))));
  }
  return h("p", { class: "small", style: "margin:0" }, "今はひとり。出会いは年に1〜2回ほど");
}
