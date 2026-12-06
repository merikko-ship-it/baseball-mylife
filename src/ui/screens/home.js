// ホーム（週の画面）と、行動を選ぶ画面
import { h, setChildren, button, card, meter, miniMeter, confirmDialog, alertDialog, bottomSheet } from "../dom.js";
import { prefersReducedMotion } from "../fx.js";
import { CONFIG } from "../../core/config.js";
import { weekInfo, weekLabel } from "../../core/calendar.js";
import { heroOf, weekPlan, expectedGain, matesCandidates, mateMatchForAction } from "../../core/career.js";
import { availableActions, needsConfirm, isPractice } from "../../core/hero/week.js";
import { shouldRemindExport } from "../storage.js";
import { abilityName, abil, rank, statusName, conditionName, team, teamShort, mascotIcon, money, fatigueWord, batLine, shortLine, ACTION_ICON, ACTION_SHORT, CONDITION_ICON, STATUS_ICON, actionIcon, itemIcon, forteBadge } from "../format.js";
import { previewIntlSelection } from "../../core/hero/intl.js";
import { avatar, numberOf } from "../avatar.js";
import { personFace } from "../people.js";
import { sceneView, talk, campSceneId } from "../scene.js";
import { skillRow, tendencyRow } from "../skillview.js";
import { beginWeek } from "./week.js";
import { acceptWinter, declineWinter } from "../../core/hero/events.js";
import { contractPending } from "../../core/hero/contract.js";
import { meetingPending } from "../../core/hero/meeting.js";
import { capOf, potOpenRate, atCap } from "../../core/hero/slot.js";
import { showExport } from "./title.js";
import { campOptions, chooseCamp } from "../../core/hero/life.js";
import { heroKeys, velocityKmh } from "../../core/hero/abilities.js";
import { formatVelocity, velocityDeltaKmh, breakingLvGain, pitchChart } from "../pitchView.js";
import { statusLabel } from "../../core/hero/trust.js";
import { familyTodo, scandalDialog } from "./family.js";
import { runBatch } from "./batch.js";
import { goalProgress, goalWeeksLeft } from "../../core/hero/goals.js";
import { raceCell } from "./rivals.js";
import { dilemmaTodo } from "./dilemma.js";
import { doctorTodo } from "./doctor.js";
import { captainTodo } from "./captain.js";
import { mountainCampTodo } from "./mountainCamp.js";
import { encounterTodo } from "./encounter.js";
import { weeksLeftInPhase } from "../../core/batch.js";
import { partnerOf, traitDef, dateOptions } from "../../core/hero/family.js";
import {
  consumableDefs, consumableCount, canUseConsumable, hasUsableConsumable, useConsumable, activeEffects,
} from "../../core/hero/items.js";
import { peekName } from "../peek.js";
import { hasAnyUpgradeAvailable } from "../../core/hero/upgrade.js";
import { heroCaps } from "../../core/hero/upgradeApply.js";

const COND_CHIP = ["red", "red", "gray", "green", "gold"];

/** ウインターリーグに行くか決める小窓（伸ばす能力を2つ選ぶ） */
function winterDialog(app) {
  if (document.querySelector(".overlay")) return; // 続けて押しても1枚だけ
  const G = app.S.G;
  const p = heroOf(G);
  const fast = app.S.settings.speed === "fast";
  const W = CONFIG.events.winter;
  const picked = [];
  const go = button("参加する", () => {
    acceptWinter(G, picked);
    overlay.remove();
    app.save().then(() => app.refresh());
  }, "btn", { disabled: true });
  const box = h("div", { class: "choices three" });
  for (const k of heroKeys(p)) {
    const b = h("button", { class: "choice", type: "button", "aria-pressed": "false", onclick: () => {
      const i = picked.indexOf(k);
      if (i >= 0) picked.splice(i, 1);
      else { if (picked.length >= 2) picked.shift(); picked.push(k); }
      for (const x of box.children) x.setAttribute("aria-pressed", String(picked.includes(x.dataset.key)));
      go.disabled = picked.length !== 2;
    } }, abilityName(k));
    b.dataset.key = k;
    box.append(b);
  }
  const scene = sceneView({
    sceneId: "tropicalField",
    time: "day",
    teamId: p.teamId,
    people: [{ kind: "hero", player: p, opts: { condition: p.life.condition } }],
    fast,
    compact: true,
  });
  const bubble = talk({
    face: personFace("manager", { teamId: p.teamId, expression: "normal", size: 44 }),
    name: "監督",
    lines: [
      `🌏 海外のウインターリーグに行かないか？ 秋季キャンプとオフの${W.weeks}週は現地の試合だけ（休めない）。`,
      `手ごたえ次第で、選んだ2つの能力が +${W.gain.min}〜+${W.gain.max} 伸びる。翌年の春は疲れが残るが、挑戦してみるか？`,
    ],
    fast,
    compact: true,
  });
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      scene,
      bubble,
      h("p", { class: "small muted", style: "margin-bottom:6px" }, "伸ばしたい能力を2つ"),
      box,
      h("div", { class: "dialog-buttons", style: "margin-top:12px" },
        button("見送る", () => { declineWinter(G); overlay.remove(); app.save().then(() => app.refresh()); }, "btn secondary"),
        go)));
  document.body.append(overlay);
}

/** 1月の自主トレの行き先を決める小窓（海外の施設は伸ばしたい能力を1つ選ぶ） */
function campDialog(app) {
  if (document.querySelector(".overlay")) return;
  const G = app.S.G;
  const p = heroOf(G);
  const fast = app.S.settings.speed === "fast";
  const sel = { id: null, key: null };
  const opts = campOptions(p);
  const star = p.life.campChoice && p.life.campChoice.star;
  const starPlayer = star && G.L?.players ? G.L.players[star.id] : null;
  const desc = (x) => {
    if (x.star) return star ? [peekName(star.id, star.name), `（${team(star.teamId)}）と。伸び ×${x.growthMul}、${Math.round(x.lessonChance * 100)}%で技や特殊能力を教わる`] : "リーグの大物から誘われた年だけ";
    if (x.keyGain) return `伸び ×${x.growthMul}。選んだ能力が終わりに +${x.keyGain[0]}〜${x.keyGain[1]}`;
    if (x.injuryMul) return `伸び ×${x.growthMul}・ケガをしにくい`;
    return "いつもどおり";
  };
  const renderCampScene = (placeId) => {
    const id = placeId || "island";
    const people = id === "star" && starPlayer
      ? [
          { pos: "left", kind: "player", player: starPlayer, opts: { condition: 3 } },
          { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
        ]
      : [{ kind: "hero", player: p, opts: { condition: p.life.condition } }];
    return sceneView({
      sceneId: campSceneId(id),
      time: "day",
      teamId: p.teamId,
      people,
      fast,
      compact: true,
    });
  };
  const sceneHost = h("div", {}, renderCampScene("island"));
  const go = button("決める", async () => {
    let msg;
    try { msg = chooseCamp(p, sel.id, sel.key); } catch (e) { await alertDialog(String(e.message)); return; }
    overlay.remove();
    await app.save();
    await alertDialog(msg);
    app.refresh();
  }, "btn", { disabled: true });
  const keys = h("div", { class: "choices three", hidden: true });
  for (const k of heroKeys(p)) {
    const b = h("button", { class: "choice", type: "button", "aria-pressed": "false", onclick: () => {
      sel.key = k;
      for (const x of keys.children) x.setAttribute("aria-pressed", String(x === b));
      go.disabled = false;
    } }, abilityName(k));
    keys.append(b);
  }
  const list = h("div", { class: "camp-list" });
  for (const { place: x, ok, reason } of opts) {
    const b = h("button", { class: "camp-opt", type: "button", disabled: !ok, "aria-pressed": "false", onclick: () => {
      sel.id = x.id;
      sel.key = null;
      for (const y of list.children) y.setAttribute("aria-pressed", String(y === b));
      for (const y of keys.children) y.setAttribute("aria-pressed", "false");
      keys.hidden = !x.keyGain;
      go.disabled = !!x.keyGain;
      setChildren(sceneHost, renderCampScene(x.id));
    } },
    h("span", { class: "camp-head" }, h("b", {}, x.name), h("span", { class: "small" }, ok ? (x.price ? money(x.price) : "無料") : reason)),
    h("span", { class: "muted small" }, desc(x)));
    list.append(b);
  }
  const bubble = talk({
    face: starPlayer ? avatar(starPlayer, { size: 44, condition: 3 }) : personFace("manager", { teamId: p.teamId, expression: "normal", size: 44 }),
    name: star ? (starPlayer ? peekName(starPlayer.id, star.name) : star.name) : "監督",
    lines: [
      "🏝️ 1月の自主トレ（2週）は、どこでやる？",
      "お金は決めたときに払う。決めないまま年を越すと地元でやることになるぞ。",
    ],
    fast,
    compact: true,
  });
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      sceneHost,
      bubble,
      list,
      keys,
      h("div", { class: "dialog-buttons", style: "margin-top:12px" },
        button("あとで", () => overlay.remove(), "btn secondary"),
        go)));
  document.body.append(overlay);
}

/**
 * 伸びしろのゲージ（0〜100の尺度）：濃い色が今の能力、薄い色が今の上限まで伸ばせる残り。
 * まだ年齢で開いていない上限は見せない（お楽しみ）
 */
export function potGauge(p, k, cls = "pot-gauge") {
  const ab = Math.min(100, p.ab[k]);
  const cap = Math.max(ab, Math.min(100, capOf(p, k)));
  return h("span", { class: cls, "aria-hidden": "true" },
    h("span", { class: "pg-room", style: `width:${cap}%` }),
    h("span", { class: "pg-now", style: `width:${ab}%` }));
}

/** 成績 › 自分：能力ごとに、今の値・ゲージ・今の上限まであといくつ */
export function potentialCard(p) {
  const isPitcher = p.role === "p";
  const rows = heroKeys(p).map((k) => {
    const left = Math.floor(capOf(p, k) + 1e-9) - abil(p.ab[k]);
    const full = p.ab[k] >= p.pot[k] - 1e-9;
    const opening = p.potBase && potOpenRate(p) < 1;
    let nameEl = abilityName(k);
    let numEl = abil(p.ab[k]);
    let note = left > 0 ? `あと+${left}` : full ? "上限" : opening ? "今の上限" : "上限";
    let noteAccent = left > 0;

    if (isPitcher && k === "velocity") {
      const capKmh = velocityKmh(capOf(p, k));
      const curKmh = velocityKmh(p.ab[k]);
      const leftKmh = capKmh - curKmh;
      const rawLeft = capOf(p, k) - p.ab[k];
      numEl = formatVelocity(p.ab[k]);
      note = full ? "上限" : leftKmh > 0 ? `あと+${leftKmh}km/h` : rawLeft > 0.05 ? "あと少し" : opening ? "今の上限" : "上限";
      noteAccent = !full && (leftKmh > 0 || rawLeft > 0.05);
    } else if (isPitcher && k === "breaking") {
      const curR = rank(p.ab[k]);
      const capR = rank(capOf(p, k));
      numEl = h("span", { class: `rank rank-${curR}` }, curR);
      note = full ? "上限" : left > 0 ? (capR !== curR ? `→ ${capR}` : "余地あり") : opening ? "今の上限" : "上限";
    } else if (isPitcher && k === "control") {
      nameEl = "制球";
    }

    return h("div", { class: isPitcher ? "pot-row is-pitcher" : "pot-row" },
      h("span", { class: "pot-name" }, h("span", {}, nameEl), forteBadge(p, k)),
      h("span", { class: isPitcher && k === "velocity" ? "pot-num kmh" : "pot-num" }, numEl),
      potGauge(p, k, "pot-gauge big"),
      h("span", { class: "pot-left" + (noteAccent ? "" : " muted") }, note));
  });
  const opening = p.potBase && potOpenRate(p) < 1;
  return card("📈 能力と伸びしろ", rows,
    h("p", { class: "muted small", style: "margin:6px 0 0" },
      opening ? "薄い色が今の上限まで伸ばせる分。上限は年齢とともに広がり、先輩の指導などで越えることも"
        : "薄い色が伸びしろの上限まで伸ばせる分。上限に届いた能力の練習は、特殊能力に回る"));
}

// ホームの3列に収まらない長い名前だけ短く
const GRID_NAME = { control: "制球" };

export function abilityGrid(p) {
  if (p.role === "p") {
    const keys = ["velocity", "control", "stamina", "mental"];
    const grid = h("div", { class: "abilities abilities-pitcher" }, keys.map((k) => {
      const nameWrap = h("span", { class: "name-wrap" }, h("span", { class: "name" }, GRID_NAME[k] || abilityName(k)), forteBadge(p, k));
      if (k === "velocity") {
        return h("div", { class: "ability" },
          nameWrap,
          h("span", { class: "num kmh" }, formatVelocity(p.ab[k])),
          potGauge(p, k));
      }
      const r = rank(p.ab[k]);
      return h("div", { class: "ability" },
        nameWrap,
        h("span", { class: `rank rank-${r}` }, r),
        h("span", { class: "num" }, abil(p.ab[k])),
        potGauge(p, k));
    }));
    const brBadge = forteBadge(p, "breaking");
    return [grid, h("div", { class: "pitch-chart-section" },
      brBadge ? h("div", { class: "pitch-forte-head" }, h("span", {}, "変化球"), brBadge) : null,
      pitchChart(p))];
  }
  return h("div", { class: "abilities" }, heroKeys(p).map((k) => {
    const r = rank(p.ab[k]);
    return h("div", { class: "ability" },
      h("span", { class: "name-wrap" }, h("span", { class: "name" }, GRID_NAME[k] || abilityName(k)), forteBadge(p, k)),
      h("span", { class: `rank rank-${r}` }, r),
      h("span", { class: "num" }, abil(p.ab[k])),
      potGauge(p, k));
  }));
}

function showIntlRosterDialog(G, sel) {
  if (document.querySelector(".overlay")) return;
  const p = heroOf(G);
  const ov = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      h("h2", { style: "margin:0 0 8px" }, `🇯🇵 日本代表メンバー（${sel.players.length}人）`),
      h("div", { class: "small", style: "max-height:55vh;overflow-y:auto" },
        h("p", { class: "muted small", style: "margin:4px 0" }, `投手（${sel.pitchers.length}人）`),
        h("ul", { class: "reasons", style: "margin-bottom:8px" }, sel.pitchers.map((x) =>
          h("li", { class: x.id === p.id ? "up" : "" },
            h("span", {}, peekName(x.id, x.name), x.id === p.id ? "（あなた）" : ""),
            h("span", { class: "muted small" }, teamShort(x.teamId))))),
        h("p", { class: "muted small", style: "margin:4px 0" }, `野手（${sel.fielders.length}人）`),
        h("ul", { class: "reasons" }, sel.fielders.map((x) =>
          h("li", { class: x.id === p.id ? "up" : "" },
            h("span", {}, peekName(x.id, x.name), `（${x.pos}）${x.id === p.id ? "★" : ""}`),
            h("span", { class: "muted small" }, teamShort(x.teamId)))))),
      h("div", { class: "dialog-buttons", style: "margin-top:10px" },
        button("閉じる", () => ov.remove(), "btn small"))));
  document.body.append(ov);
}

function weekGamesText(G, plan, p) {
  if (plan.intl) return "国際大会（4年に1度）";
  const g = plan.info.games;
  if (!g) return "試合なし";
  if (g === "allStar") return "オールスター（選ばれたら出場）";
  if (g === "postseason") return "ポストシーズン";
  if (g === "exhibition") return plan.games ? `オープン戦 ${plan.games}試合` : "オープン戦（育成は出場なし）";
  const lv = p.level === "active" ? "一軍" : "二軍";
  return `${g === "interleague" ? "交流戦" : "公式戦"} ${plan.games}試合（${lv}）`;
}

export function homeScreen(app) {
  const G = app.S.G;
  if (G.retired) { queueMicrotask(() => app.go("retire")); return { title: "引退", body: [] }; }
  const p = heroOf(G);
  const life = p.life;
  const plan = weekPlan(G);
  const info = weekInfo(G.week);
  const fast = app.S.settings.speed === "fast";
  const body = [];

  if (G.L.year === 1 && G.week === 0 && app.S.welcomeDismissed !== G.seed) {
    body.push(h("section", { class: "card welcome-card" },
      sceneView({
        sceneId: "draft",
        time: "day",
        teamId: p.teamId,
        pose: { poseId: "draftPress", hero: p, teamId: p.teamId },
        fast,
        compact: true,
      }),
      talk({
        face: personFace("manager", { teamId: p.teamId, expression: "smile", size: 44 }),
        name: "監督",
        lines: [`「${p.name}、入団おめでとう。まずは体を動かしていこう」`],
        fast,
        compact: true,
      }),
      h("div", { class: "welcome-foot" },
        button("閉じる", () => { app.S.welcomeDismissed = G.seed; app.refresh(); }, "btn small secondary"))));
  }

  if (shouldRemindExport(app.S.settings)) {
    body.push(h("div", { class: "banner" },
      "しばらくセーブを書き出していません。Safari はしばらく開かなかったサイトのデータを消すことがあるので、書き出しておきましょう。",
      button("いま書き出す", () => showExport(app, G).then(() => app.refresh()), "btn small secondary")));
  }
  // やること（契約更改・ウインターリーグの誘い）と、ウインターリーグ参加中の表示は1行にまとめる
  const todo = [];
  if (contractPending(G)) todo.push(button(p.life.contract?.locked ? "📝 複数年契約" : "📝 契約更改", () => app.go("contract"), "btn small"));
  if (life.campChoice) todo.push(button(todo.length ? "🏝️ 自主トレ先" : "🏝️ 1月の自主トレ先を決める", () => campDialog(app), "btn small"));
  // 週刊誌の記者の連絡（いちばん先に）
  if (life.scandal && life.scandal.pending) todo.unshift(button(todo.length ? "📰 週刊誌" : "📰 週刊誌の記者に答える", () => scandalDialog(app), "btn small"));
  todo.push(...familyTodo(app, p, todo.length > 0)); // 出会い・プロポーズ・結婚式
  todo.push(...dilemmaTodo(app, p, todo.length > 0)); // 迷うできごと
  todo.push(...doctorTodo(app, p, todo.length > 0)); // 最先端クリニックの医師
  todo.push(...captainTodo(app, p, todo.length > 0)); // キャプテンの打診
  todo.push(...mountainCampTodo(app, p, todo.length > 0)); // 秘境の特訓
  todo.push(...encounterTodo(app, p, todo.length > 0)); // 出会いのできごと
  if (meetingPending(G)) todo.push(button(todo.length ? "🗣️ 面談" : "🗣️ 監督と面談", () => app.go("meeting", { back: "home" }), "btn small"));
  if (life.winterOffer) todo.push(button(todo.length ? "🌏 ウインター" : "🌏 ウインターリーグの誘い", () => winterDialog(app), "btn small"));
  // ケガは赤い帯で。やることの帯と重なるときは、1つの帯にまとめて1画面に収める
  if (life.injury && !todo.length && !life.winter) {
    body.push(h("div", { class: "banner red one-line" }, `🩹 ケガ（${life.injury.name}）で離脱中・あと${life.injury.weeksLeft}週は休養のみ`));
  }
  const left = life.injury && (todo.length || life.winter)
    ? (todo.length > 1 ? `🩹${life.injury.weeksLeft}週` : `🩹 ケガ あと${life.injury.weeksLeft}週`)
    : life.winter
      ? `🌏 ウインター中 あと${life.winter.weeksLeft}週・手ごたえ${life.winter.score}`
      : todo.length > 1 ? "" : "やること";
  if (todo.length || life.winter) body.push(h("div", { class: "banner banner-action" }, left ? h("span", {}, left) : null, todo.length ? h("div", { class: "todo" }, todo) : null));

  if (plan.intl) {
    const sel = previewIntlSelection(G.L, p);
    const jp = CONFIG.intl.japan;
    if (sel.heroSelected) {
      body.push(h("section", { class: "card intl-home-card" },
        sceneView({
          sceneId: "intlCeremony",
          time: "day",
          color: jp.color,
          ink: jp.ink,
          letter: jp.letter,
          pose: { poseId: "nationalTeam", hero: p, color: jp.color, ink: jp.ink, letter: jp.letter },
          fast,
          compact: true,
        }),
        h("div", { class: "icon-label", style: "margin-top:6px" },
          itemIcon("intl-frame", 24, { color: jp.color, ink: jp.ink }),
          h("strong", {}, "🇯🇵 日本代表に選出！")),
        h("p", { class: "muted small", style: "margin:4px 0 6px" }, "4年に1度の国際大会が開幕します。行動を選ぶと予選リーグから試合が始まります。"),
        button(`代表メンバー（${sel.players.length}人）を見る`, () => showIntlRosterDialog(G, sel), "btn small secondary")));
    } else {
      body.push(h("div", { class: "banner small" },
        h("div", { class: "doctor-banner-body" },
          h("div", { class: "small" }, "🌏 今週は4年に1度の国際大会（今回は代表選外）"),
          button(`代表メンバー（${sel.players.length}人）を見る`, () => showIntlRosterDialog(G, sel), "btn small secondary"))));
    }
  }

  // 選手カード：アイコン・名前・立場・体調
  const heroMark = life.injury ? "sweat" : life.condition === 0 ? "gloom" : life.condition === 4 ? "sparkle" : null;
  body.push(h("section", { class: "card hero-card" },
    avatar(p, { size: 64, condition: life.condition, mark: heroMark }),
    h("div", { class: "hero-main" },
      h("div", { class: "hero-name" },
        peekName(p.id, p.name),
        p.captain || life.captain ? itemIcon("captain", 20, { teamId: p.teamId, ariaLabel: "キャプテン", decorative: false }) : null,
        h("span", { class: "hero-num" }, `#${numberOf(p)}`)),
      h("div", { class: "muted small team-info-line" }, mascotIcon(p.teamId, 24), h("span", {}, `${team(p.teamId)}・${p.pos}・${p.age}歳`)),
      h("div", { class: "row", style: "margin-top:4px;gap:4px" },
        h("span", { class: "chip" }, `${STATUS_ICON[life.status]} ${statusLabel(p)}`),
        h("span", { class: `chip ${COND_CHIP[life.condition]}` }, `${CONDITION_ICON[life.condition]} ${conditionName(life.condition)}`),
        h("span", { class: "chip gray", title: weekGamesText(G, plan, p) }, info.phase.name)))));

  const fat = Math.round(life.fatigue);
  body.push(h("section", { class: "card minis" },
    miniMeter("😮‍💨 疲労", fat, 100, fat > 70 ? "bad" : fat > 50 ? "warn" : ""),
    miniMeter("🔥 やる気", life.motivation),
    miniMeter("🤝 信頼度", life.trust, 100, "trust")));

  // フェーズ1：経験点で能力を上げる・特能を覚える（使えるものがあれば印）
  const canUp = hasAnyUpgradeAvailable(p, heroCaps(p), CONFIG);
  const upBtn = button(canUp ? "💪 能力強化 ●" : "💪 能力強化", () => app.go("upgrade", { back: "home" }), "btn small" + (canUp ? "" : " secondary") + " upgrade-btn");
  body.push(h("section", { class: "card" }, abilityGrid(p), skillRow(p), tendencyRow(p), h("div", { class: "upgrade-row" }, upBtn)));

  // 監督からの課題（公式戦の前半・後半）
  const goal = life.goal;
  const pr = goal ? goalProgress(p, goal) : null;
  // 公式戦の間は、主人公がいない側（一軍か二軍）のマスを「タイトル争いの差」に替える（1画面に収めるため）
  const inSeason = ["league", "interleague", "allStar", "postseason"].includes(info.games);
  const race = inSeason ? raceCell(app, G) : null;
  body.push(h("section", { class: "card info-grid" },
    goal ? h("div", { class: "goal-line" + (pr.done ? " done" : "") },
      h("span", {}, `🎯 ${goal.half === "first" ? "前半" : "後半"}：${goal.text.replace(/（.+?）/, "").replace("以上", "").replace("以下", "")}`),
      h("span", { class: "small" }, `${pr.done ? "✅ " : "今 "}${pr.text.replace(/（.+?）/, "")}・あと${goalWeeksLeft(G)}週`)) : null,
    race && p.level !== "active" ? race : h("div", {}, h("span", { class: "muted small" }, "⚾ 一軍"), h("div", {}, shortLine(p.s))),
    race && p.level === "active" ? race : h("div", {}, h("span", { class: "muted small" }, "🏟️ 二軍"), h("div", {}, shortLine(p.fs))),
    h("div", {}, h("span", { class: "muted small" }, "💴 年俸"), h("div", {}, money(life.salary))),
    // 貯金のところを押すと「お金と暮らし」（住まい・スタッフ・道具・車）
    h("button", { class: "grid-link", type: "button", onclick: () => app.go("money") }, h("span", { class: "small link" }, "🏠 貯金・暮らし ›"), h("div", {}, money(life.money)))));

  body.push(h("div", { class: "sticky-cta" }, button("行動を選ぶ", () => app.go("actions"))));

  return { title: "ホーム", sub: weekLabel(G.L.year, G.week), body };
}

const SHORT_ABIL = {
  contact: "ミート", power: "パワー", speed: "走力", arm: "肩力", fielding: "守備", mental: "精神",
  velocity: "球速", control: "制球", stamina: "スタ", breaking: "変化",
};

const actionFullName = (a, p) => (p && p.role === "p" && a.nameP ? a.nameP : a.name);
const actionShortName = (a, p) => (p && p.role === "p" && a.id === "special" ? "ブルペン" : (ACTION_SHORT[a.id] || a.name));

/** 伸びが今の上限で止まっているか（上限までの残りを全部使い切る伸び） */
function cappedRoom(p, k, v) {
  if (!p || !p.ab || atCap(p, k)) return null;
  const room = capOf(p, k) - p.ab[k];
  return room > 1e-9 && v >= room - 1e-6 ? room : null;
}

/** 上限で止まっている能力の一覧 [{ k, room }] */
function cappedKeys(G, p, actionId, opts = {}) {
  return Object.entries(expectedGain(G, actionId, opts))
    .map(([k, v]) => ({ k, room: cappedRoom(p, k, v) }))
    .filter((x) => x.room != null);
}

/** 上限で止まっているときに、ほかに伸びる練習を1つ勧める（伸びの合計が一番大きく、上限に止まっていないもの） */
function betterPractice(G, p, actionId, opts = {}) {
  const sum = (g) => Object.values(g).reduce((a, b) => a + b, 0);
  const cur = sum(expectedGain(G, actionId, opts));
  let best = null;
  for (const { action: a, ok } of availableActions(p, G.week)) {
    if (!ok || a.id === actionId || !isPractice(a) || !a.grows || typeof a.grows !== "object") continue;
    const o = { mode: opts.mode, mate: opts.mate, mateId: opts.mateId };
    const g = expectedGain(G, a.id, o);
    if (Object.entries(g).some(([k, v]) => cappedRoom(p, k, v) != null || atCap(p, k))) continue;
    const v = sum(g);
    if (v > cur * 1.15 && (!best || v > best.v)) best = { a, v };
  }
  return best ? best.a : null;
}

function formatGainText(G, p, actionId, opts = {}, compact = false) {
  const g = expectedGain(G, actionId, opts);
  const entries = Object.entries(g);
  if (!entries.length) return "";
  return entries.map(([k, v]) => {
    const label = compact ? (SHORT_ABIL[k] || abilityName(k)) : abilityName(k);
    if (atCap(p, k) && v < 0.05) return compact ? `${label}上限` : `${label} 上限`;
    const capMark = cappedRoom(p, k, v) != null ? (compact ? "(上限)" : "（今の上限まで）") : "";
    return gainPart(p, k, v, label, compact) + capMark;
  }).join(compact ? " " : "・");
}

function gainPart(p, k, v, label, compact) {
  if (p && p.role === "p" && k === "velocity") {
    const kmh = velocityDeltaKmh(v);
    return compact ? `${label}+${kmh.toFixed(1)}km/h` : `${label} +${kmh.toFixed(1)}km/h`;
  }
  if (p && p.role === "p" && k === "breaking") {
    const lvG = breakingLvGain(p, v);
    const topPitch = Array.isArray(p.pitches) && p.pitches.length ? p.pitches.slice().sort((a, b) => b.lv - a.lv)[0].name : null;
    return compact ? `${label}+${lvG.toFixed(1)}` : `${topPitch || "変化量"} +${lvG.toFixed(1)}`;
  }
  const val = `+${v.toFixed(1)}`;
  return compact ? `${label}${val}` : `${label} ${val}`;
}

function actionEffect(a, p) {
  const m = p && p.life.mentor;
  const mentorText = m ? `先輩・${m.name}（親密度 ${Math.round(m.affinity)}/100）` : "";
  if (a.id === "mentorMeal") return `${mentorText}と食事。親密度が上がる。お金がかかる`;
  if (a.id === "mentorTraining") return `${mentorText}の得意な${abilityName(m.bestKey)}を一緒に鍛える。親密度も上がる`;
  if (a.id === "winter") return `現地の試合で手ごたえをためる（${(p.life.winter.keys || []).map(abilityName).join("・")}、あと${p.life.winter.weeksLeft}週）`;
  if (a.id === "care") return p.life.injury ? "ケガの治りが1週早まる。疲れもよく取れる" : "疲れが大きく取れて、体調が戻りやすい。ケガ中でも通える";
  if (a.id === "trainer") return "選んだ能力を、少し効率よく・疲れにくく鍛える";
  if (a.id === "date") { const x = partnerOf(p); return x ? `${x.name}さんと出かける（親密度 ${Math.round(x.affinity)}/100${x.stage === "dating" ? `・交際${x.weeks || 0}週` : ""}・${traitDef(x.trait).name}）。疲れが取れて、やる気も上がる` : ""; }
  if (a.id === "family") return "家族とゆっくり過ごす。疲れが取れて、やる気が上がる。お金が少しかかる";
  if (a.id === "gamble") return "競馬・競艇で一発勝負。やる気が上がる。払い戻しは平均すると賭けた額より少ない。通いつめると週刊誌に目をつけられる";
  if (a.id === "clinic") return "子どもたちに野球を教える。ファンとイメージが上がり、社会貢献賞に近づく（オフと二軍の週だけ）";
  if (!a.grows) return a.id === "rest" ? "疲れが取れて、体調が戻りやすい" : "やる気が上がる。お金がかかる";
  if (a.grows === "newPitch") return "新しい球種を覚える手ごたえをためる";
  if (a.grows === "choose") return "選んだ能力が大きく伸び、監督の信頼度も上がる";
  return Object.keys(a.grows).map((k) => abilityName(k)).join("・") + "が伸びる" + (a.injuryMul ? "。ケガをしやすい" : "");
}

function openItemUseSheet(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const owned = consumableDefs().filter((d) => consumableCount(p, d.id) > 0);
  if (!owned.length) return;

  let sheet;
  const rows = h("div", { class: "item-use-list" }, owned.map((d) => {
    const cnt = consumableCount(p, d.id);
    const check = canUseConsumable(G, d.id);
    const btn = button(check.ok ? "使う" : check.reason, async () => {
      let res;
      try { res = useConsumable(G, d.id); } catch (e) { await alertDialog(String(e.message)); return; }
      await app.save();
      sheet.close({ silent: true });
      await alertDialog(res.text);
      app.refresh();
    }, "btn small", { disabled: !check.ok });
    return h("div", { class: "shop-row" },
      h("span", { class: "item-emoji-badge", "aria-hidden": "true" }, d.emoji || "🎒"),
      h("div", { class: "shop-main" },
        h("div", { class: "shop-name" }, `${d.name}（残 ${cnt}個）`),
        h("div", { class: "muted small" }, d.desc)),
      h("div", { class: "shop-side" }, btn));
  }));

  sheet = bottomSheet({
    title: "🎒 持ち物を使う",
    body: [rows, h("p", { class: "muted small", style: "margin:8px 0 0" }, "1週につき1種類1個まで、使った週の行動に効きます")],
    actions: button("とじる", () => sheet.close(), "btn secondary"),
    ariaLabel: "持ち物を使う",
    noAnim: app.S.settings.speed === "fast" || prefersReducedMotion(),
  });
}

function formatActiveEffectChip(ef) {
  const d = ef.def || {};
  const emoji = d.emoji || "🎒";
  if (d.effect?.growthMul) return `${emoji} ${d.name}（伸び×${d.effect.growthMul}）`;
  if (d.effect?.injuryMul) return `${emoji} ${d.name}（あと${ef.left}週）`;
  return `${emoji} ${d.name}`;
}

export function actionsScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const life = p.life;
  const plan = weekPlan(G);
  const candidates = matesCandidates(G);
  const sel = { action: null, mode: "normal", mateId: null, target: null, place: null, bet: null, weeks: 1 };
  const tiles = h("div", { class: "tiles" });
  const selectedMate = () => candidates.find((c) => c.id === sel.mateId) || null;
  const practiceOptsFor = (actionId, target = null) => {
    const m = selectedMate();
    return {
      mode: sel.mode,
      target,
      mateId: sel.mode === "mates" ? sel.mateId : null,
      mate: sel.mode === "mates" && m ? m.player : null,
    };
  };

  const tileRefs = [];
  const refreshTilePreview = () => {
    const m = selectedMate();
    for (const r of tileRefs) {
      const { a, ok, reason, subEl, gainEl } = r;
      const isPract = isPractice(a);
      if (gainEl) {
        let gt = "";
        if (ok && isPract) {
          const t = a.id === sel.action ? sel.target : null;
          gt = formatGainText(G, p, a.id, practiceOptsFor(a.id, t), true);
          if (!gt && a.grows === "choose") gt = "能力を選択";
          else if (!gt && a.grows === "newPitch") gt = "手ごたえ";
        }
        gainEl.textContent = gt;
        gainEl.hidden = !gt;
      }
      if (!ok) {
        subEl.textContent = reason.replace("キャンプ中だけ", "キャンプのみ").replace("ケガで休養中", "ケガ中");
      } else if (a.cost) {
        subEl.textContent = `${a.cost[0]}〜${a.cost[1]}万円`;
      } else if (isPract) {
        let fatMul = CONFIG.practice.modes[sel.mode]?.fatigueMul ?? 1;
        if (sel.mode === "mates" && m) {
          fatMul = mateMatchForAction(G, a.id, m.player, { target: a.id === sel.action ? sel.target : null }).fatigueMul;
        }
        subEl.textContent = `疲労 +${Math.round(a.fatigue * fatMul)}`;
      } else {
        subEl.textContent = a.fatigue > 0 ? `疲労 +${a.fatigue}` : `疲労 ${a.fatigue}`;
      }
    }
  };

  // まとめて進める週数（1週は今まで通り。ケガ中・ウインターリーグ中は出さない）
  const phaseLeft = weeksLeftInPhase(G.week);
  // 同じ週数なら「時期の終わり」の方を残す
  const spans = [[1, "1週"], [4, "4週"], [8, "8週"], [phaseLeft, `時期の終わり（${phaseLeft}週）`]].filter(([n], i, arr) => i === 0 || (n > 1 && arr.findLastIndex((x) => x[0] === n) === i));
  const showSpans = !life.injury && !(life.winter && life.winter.weeksLeft > 0) && spans.length > 1;

  const openActionSheet = (a, tileBtn) => {
    sel.action = a.id;
    sel.target = null;
    sel.place = null;
    sel.bet = null;
    sel.mode = "normal";
    sel.mateId = null;
    sel.weeks = 1;
    for (const x of tiles.children) x.setAttribute("aria-pressed", String(x === tileBtn));
    refreshTilePreview();

    const detail = h("p", { class: "sheet-detail" });
    const extras = h("div", { class: "action-extras" });
    let sheet;

    const go = button("この1週間をすごす", async () => {
      if (!sel.action) return;
      const isPract = !!isPractice(a);
      const choice = {
        action: sel.action,
        mode: isPract ? sel.mode : null,
        mateId: isPract && sel.mode === "mates" ? sel.mateId : null,
        target: sel.target,
        place: sel.place,
        bet: sel.bet,
      };
      if (sel.weeks > 1) { // まとめて進める（疲れたら自動で休養）
        go.disabled = true;
        go.textContent = "進めています…";
        await new Promise((r) => setTimeout(r, 30));
        await runBatch(app, choice, sel.weeks);
        return;
      }
      if (needsConfirm(p, sel.action) && !(await confirmDialog(`疲れがたまっています（疲労 ${Math.round(life.fatigue)}）。\n無理をして練習しますか？ ケガをしやすくなります。`, "無理をする"))) return;
      go.disabled = true;
      sheet.close({ silent: true });
      beginWeek(app, choice);
    }, "btn", { disabled: true });

    let spanBox = null;
    if (showSpans) {
      spanBox = h("div", { class: "span-row" }, h("span", { class: "small muted" }, "⏩ 続ける"));
      for (const [n, label] of spans) {
        const sb = h("button", { class: "span-btn", type: "button", "aria-pressed": String(n === 1), onclick: () => {
          sel.weeks = n;
          for (const x of spanBox.querySelectorAll(".span-btn")) x.setAttribute("aria-pressed", String(x === sb));
          go.textContent = n === 1 ? "この1週間をすごす" : `${n}週まとめて進める`;
        } }, label);
        spanBox.append(sb);
      }
    }

    const renderDetail = () => {
      const gainTxt = isPractice(a) ? formatGainText(G, p, a.id, practiceOptsFor(a.id, sel.target), false) : "";
      const eff = actionEffect(a, p);
      const capNote = () => {
        const opts = practiceOptsFor(a.id, sel.target);
        const caps = cappedKeys(G, p, a.id, opts);
        if (!caps.length) return null;
        const rooms = caps.map(({ k, room }) => `${abilityName(k)}は今の上限まで あと${room.toFixed(1)}`).join("、");
        const alt = betterPractice(G, p, a.id, opts);
        const altTxt = alt ? `「${actionFullName(alt, p)}」のほうが伸びます。` : "";
        return h("div", { class: "small cap-note" }, `⚠️ ${rooms}。上限は年齢とともに開いていきます。${altTxt}`);
      };
      if (gainTxt) setChildren(detail, h("span", { class: "sheet-action-gain" }, gainTxt), `（${eff}）`, isPractice(a) ? capNote() : null);
      else setChildren(detail, eff);
    };

    const updateGo = () => {
      if (a.gamble) { go.disabled = !sel.bet; return; }
      if (a.id === "date") {
        const opt = dateOptions(p).find((o) => o.date.id === sel.place);
        go.disabled = !opt || !opt.ok;
        return;
      }
      if (a.grows === "choose" && !sel.target) { go.disabled = true; return; }
      if (isPractice(a) && sel.mode === "mates" && !selectedMate()) { go.disabled = true; return; }
      go.disabled = false;
    };

    const renderExtras = () => {
      extras.replaceChildren();
      if (a.gamble) {
        // 賭ける額
        const box = h("div", { class: "choices three" });
        for (const b of CONFIG.life.gamble.bets) {
          const btn = h("button", { class: "choice", type: "button", disabled: life.money < b.amount, "aria-pressed": String(sel.bet === b.amount), onclick: () => {
            sel.bet = b.amount;
            for (const x of box.children) x.setAttribute("aria-pressed", String(x === btn));
            updateGo();
          } }, `${b.amount}万円`);
          box.append(btn);
        }
        extras.append(h("div", { class: "cta-extra" }, h("div", { class: "small muted" }, "いくら賭ける？"), box));
        updateGo();
        return;
      }
      if (a.id === "date") {
        // デートの行き先（親しさで段階解放。行った場所には好き♥・苦手✕が付く）
        const box = h("div", { class: "choices two date-choices" });
        for (const o of dateOptions(p)) {
          const d = o.date;
          const markEl = o.mark === "like"
            ? h("span", { class: "date-mark like", "aria-label": "好き" }, "♥")
            : o.mark === "dislike"
              ? h("span", { class: "date-mark dislike", "aria-label": "苦手" }, "✕")
              : null;
          const subText = !o.unlocked
            ? o.lockReason
            : o.affordable
              ? `${d.cost[0]}〜${d.cost[1]}万`
              : `${d.cost[0]}〜${d.cost[1]}万（不足）`;
          const b = h("button", {
            class: "choice date-choice" + (!o.unlocked ? " is-locked" : ""),
            type: "button",
            disabled: !o.ok,
            "aria-pressed": String(sel.place === d.id),
            onclick: () => {
              sel.place = d.id;
              for (const x of box.children) x.setAttribute("aria-pressed", String(x === b));
              updateGo();
            },
          },
          h("span", { class: "date-choice-name" }, d.name, markEl),
          h("span", { class: "sub" }, subText));
          box.append(b);
        }
        extras.append(h("div", { class: "cta-extra" }, h("div", { class: "small muted" }, "どこに行く？"), box));
        updateGo();
        return;
      }
      if (a.grows === "choose") {
        const box = h("div", { class: "choices" });
        for (const k of heroKeys(p)) {
          const gainVal = expectedGain(G, a.id, practiceOptsFor(a.id, k))[k];
          const subGain = gainVal == null ? null
            : p.role === "p" && k === "velocity" ? `+${velocityDeltaKmh(gainVal).toFixed(1)}km/h`
            : p.role === "p" && k === "breaking" ? `+${breakingLvGain(p, gainVal).toFixed(1)}`
            : `+${gainVal.toFixed(1)}`;
          const subMark = gainVal != null && cappedRoom(p, k, gainVal) != null ? "(上限)" : "";
          const b = h("button", { class: "choice", type: "button", "aria-pressed": String(sel.target === k), onclick: () => {
            sel.target = k;
            renderDetail();
            renderExtras();
            refreshTilePreview();
          } }, abilityName(k), subGain != null ? h("span", { class: "sub" }, subGain + subMark) : null);
          box.append(b);
        }
        extras.append(h("div", { class: "cta-extra" }, h("div", { class: "small muted" }, "どの能力を鍛える？"), box));
      }
      if (isPractice(a)) {
        const M = CONFIG.practice.modes;
        const modes = [
          { id: "normal", label: "通常", sub: `伸び ×${M.normal.growthMul}` },
          { id: "hard", label: "ハード", sub: `伸び ×${M.hard.growthMul}`, warn: "疲れ・ケガ注意" },
          { id: "mates", label: "仲間と", sub: candidates.length ? "疲れ少・伝授あり" : "候補なし", disabled: !candidates.length },
        ];
        const modeBox = h("div", { class: "choices three mode-choices" });
        for (const m of modes) {
          const b = h("button", {
            class: "choice mode-btn",
            type: "button",
            disabled: !!m.disabled,
            "aria-pressed": String(sel.mode === m.id),
            onclick: () => {
              sel.mode = m.id;
              if (m.id === "mates") {
                if (candidates.length === 1) sel.mateId = candidates[0].id;
                else if (!candidates.some((c) => c.id === sel.mateId)) sel.mateId = null;
              } else {
                sel.mateId = null;
              }
              renderDetail();
              renderExtras();
              refreshTilePreview();
            },
          },
          h("span", { class: "mode-head" }, h("span", { class: "mode-icon", "aria-hidden": "true" }, ACTION_ICON[m.id] || ""), m.label),
          h("span", { class: "sub" }, m.sub),
          m.warn ? h("span", { class: "mode-warn" }, m.warn) : null);
          modeBox.append(b);
        }
        extras.append(h("div", { class: "cta-extra" }, h("div", { class: "small muted" }, "練習の仕方"), modeBox));

        if (sel.mode === "mates" && candidates.length) {
          const mateList = h("div", { class: "mate-list" });
          for (const c of candidates) {
            const match = mateMatchForAction(G, a.id, c.player, { target: sel.target });
            const b = h("button", {
              class: "mate-card",
              type: "button",
              "aria-pressed": String(sel.mateId === c.id),
              onclick: () => {
                sel.mateId = c.id;
                for (const x of mateList.children) x.setAttribute("aria-pressed", String(x === b));
                renderDetail();
                refreshTilePreview();
                updateGo();
              },
            },
            avatar(c.player, { size: 44, condition: 3 }),
            h("div", { class: "mate-info" },
              h("div", { class: "mate-top" },
                h("strong", {}, peekName(c.id, c.name)),
                c.player && (c.player.captain || c.player.life?.captain)
                  ? itemIcon("captain", 16, { teamId: c.player.teamId, ariaLabel: "キャプテン", decorative: false })
                  : null,
                h("span", { class: "chip gray mate-kind" }, c.label)),
              h("div", { class: "muted small mate-sub" }, `得意：${abilityName(c.bestKey)} ${c.player && c.player.role === "p" && c.bestKey === "velocity" ? formatVelocity(c.bestVal) : c.player && c.player.role === "p" && c.bestKey === "breaking" ? rank(c.bestVal) : Math.floor(c.bestVal)}・親密度 ${Math.round(c.affinity)}`)),
            h("div", { class: "mate-badge" },
              match.matched
                ? h("span", { class: "mate-match" }, `得意！×${match.mul.toFixed(1)}`)
                : h("span", { class: "muted small" }, `×${match.mul.toFixed(1)}`)));
            mateList.append(b);
          }
          extras.append(h("div", { class: "cta-extra" }, h("div", { class: "small muted" }, "だれと練習する？（1人選ぶ）"), mateList));
        }
      }
      updateGo();
    };

    renderDetail();
    renderExtras();

    const bodyItems = [extras.childElementCount ? extras : null, spanBox].filter(Boolean);
    const fullName = actionFullName(a, p);
    const headEl = h("div", { class: "sheet-action-head" },
      h("div", { class: "sheet-action-title" },
        h("span", { class: "sheet-action-icon", "aria-hidden": "true" }, actionIcon(a.id, 26)),
        h("span", { class: "sheet-action-name" }, fullName)),
      detail);

    sheet = bottomSheet({
      title: headEl,
      body: bodyItems.length ? bodyItems : null,
      actions: h("div", { class: "btn-row wide-right" },
        button("もどる", () => sheet.close(), "btn secondary"),
        go),
      ariaLabel: fullName,
      noAnim: app.S.settings.speed === "fast" || prefersReducedMotion(),
      onClose: () => {
        sel.action = null;
        sel.target = null;
        sel.place = null;
        sel.bet = null;
        sel.mode = "normal";
        sel.mateId = null;
        sel.weeks = 1;
        for (const x of tiles.children) x.setAttribute("aria-pressed", "false");
        refreshTilePreview();
      },
    });
  };

  const acts = availableActions(p, G.week).filter((x) => !x.hidden);
  if (acts.length > 9) tiles.classList.add("many");
  if (acts.length > 10) tiles.classList.add("crowded");
  for (const { action: a, ok, reason } of acts) {
    const gainEl = isPractice(a) ? h("span", { class: "tile-gain" }, "") : null;
    const subEl = h("span", { class: "tile-sub" }, "");
    const b = h("button", { class: "tile", type: "button", disabled: !ok, "aria-pressed": "false", onclick: () => openActionSheet(a, b) },
    h("span", { class: "tile-icon", "aria-hidden": "true" }, actionIcon(a.id, 26)),
    h("span", { class: "tile-name" }, actionShortName(a, p)),
    gainEl,
    subEl);
    tileRefs.push({ a, ok, reason, subEl, gainEl });
    tiles.append(b);
  }
  refreshTilePreview();
  // 選べる行動が1つだけ（ウインターリーグ中・ケガ中など）なら、画面を出したあとにシートを開く（2026-12-05 Claude）
  const onlyOk = [...tiles.children].filter((t) => !t.disabled);
  if (onlyOk.length === 1) setTimeout(() => { if (onlyOk[0].isConnected) onlyOk[0].click(); }, 0);

  const fat = Math.round(life.fatigue);
  const usable = hasUsableConsumable(G);
  const effects = activeEffects(G);
  const itemBar = usable || effects.length
    ? h("div", { class: "item-bar" },
      usable ? button("🎒 持ち物", () => openItemUseSheet(app), "btn small secondary item-bag-btn") : null,
      effects.length
        ? h("div", { class: "item-active-chips" }, effects.map((ef) => h("span", { class: "chip green" }, formatActiveEffectChip(ef))))
        : null)
    : null;
  return {
    title: "今週の行動",
    sub: weekLabel(G.L.year, G.week),
    body: [
      h("div", { class: "card status-strip" },
        avatar(p, { size: 44, condition: life.condition, mark: life.injury ? "sweat" : life.condition === 0 ? "gloom" : null }),
        h("div", { class: "strip-main" },
          h("div", { class: "strip-row" },
            h("span", {}, `${CONDITION_ICON[life.condition]} ${conditionName(life.condition)}`),
            h("span", { class: "muted small" }, weekGamesText(G, plan, p))),
          meter("疲労", fat, 100, { cls: fat > 70 ? "bad" : fat > 50 ? "warn" : "", text: `${fat}（${fatigueWord(fat)}）` }))),
      itemBar,
      tiles,
      h("div", { class: "actions-back" }, button("もどる", () => app.go("home"), "btn secondary")),
    ],
  };
}
