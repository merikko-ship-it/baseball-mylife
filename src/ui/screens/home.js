// ホーム（週の画面）と、行動を選ぶ画面
import { h, setChildren, button, card, meter, miniMeter, confirmDialog, alertDialog, bottomSheet } from "../dom.js";
import { prefersReducedMotion } from "../fx.js";
import { CONFIG } from "../../core/config.js";
import { weekInfo, weekLabel } from "../../core/calendar.js";
import { heroOf, weekPlan, expectedExp, matesCandidates, mateMatchForAction } from "../../core/career.js";
import { availableActions, needsConfirm, isPractice } from "../../core/hero/week.js";
import { shouldRemindExport } from "../storage.js";
import { abilityName, formatExpText, abil, rank, statusName, conditionName, team, teamShort, mascotIcon, money, fatigueWord, batLine, shortLine, ACTION_ICON, ACTION_SHORT, CONDITION_ICON, STATUS_ICON, actionIcon, itemIcon, forteBadge } from "../format.js";
import { batStatsOf, pitStatsOf } from "../../core/league/stats.js";
import { previewIntlSelection } from "../../core/hero/intl.js";
import { avatar, numberOf } from "../avatar.js";
import { personFace } from "../people.js";
import { sceneView, talk, campSceneId } from "../scene.js";
import { skillRow, tendencyRow } from "../skillview.js";
import { beginWeek } from "./week.js";
import { acceptWinter, declineWinter } from "../../core/hero/events.js";
import { contractPending } from "../../core/hero/contract.js";
import { meetingPending } from "../../core/hero/meeting.js";
import { capOf, atCap } from "../../core/hero/slot.js";
import { showExport } from "./title.js";
import { campOptions, chooseCamp } from "../../core/hero/life.js";
import { heroKeys, velocityKmh } from "../../core/hero/abilities.js";
import { formatVelocity, pitchChart } from "../pitchView.js";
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
import { weekTown } from "../../core/hero/teamPrefs.js";
import { getPrefConfig } from "../../core/hero/outing.js";
import { interviewCharacter } from "../../core/hero/interview.js";
import { heroChallenges } from "../../core/league/records.js";
import { posBattleTodo, posBattleBanner } from "./posBattle.js";
import { injuryTreatmentTodo } from "./injuryTreatment.js";
import { injuryPlanStatusText } from "../../core/hero/injuryTreatment.js";
import { managerInterviewTodo } from "./manager.js";
import { teamEventTodo } from "./teamEvent.js";
import { discipleTodo, discipleBanner } from "./disciple.js";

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
 * 能力ゲージ（0〜100の尺度）：今の能力を表示する
 */
export function potGauge(p, k, cls = "pot-gauge") {
  const ab = Math.min(100, p.ab[k]);
  return h("span", { class: cls, "aria-hidden": "true" },
    h("span", { class: "pg-now", style: `width:${ab}%` }));
}

/** 成績 › 能力：能力ごとに、今の値・ゲージ・入団時からの推移 */
export function potentialCard(p) {
  const hasPitch = p.role === "p" || !!p.twoWay;
  const rows = heroKeys(p).map((k) => {
    const cap = capOf(p, k);
    const full = p.ab[k] >= cap - 1e-9;
    const base = p.potBase && typeof p.potBase[k] === "number" ? p.potBase[k] : null;
    let nameEl = abilityName(k);
    let numEl = abil(p.ab[k]);
    let note = "";
    let noteAccent = false;

    if (hasPitch && k === "velocity") {
      numEl = formatVelocity(p.ab[k]);
      if (full) {
        note = "最大です";
        noteAccent = true;
      } else if (base !== null) {
        const diffKmh = velocityKmh(p.ab[k]) - velocityKmh(base);
        note = diffKmh > 0 ? `+${diffKmh}km/h` : diffKmh < 0 ? `${diffKmh}km/h` : "±0";
        noteAccent = diffKmh > 0;
      }
    } else {
      if (hasPitch && k === "breaking") {
        const curR = rank(p.ab[k]);
        numEl = h("span", { class: `rank rank-${curR}` }, curR);
      } else if (hasPitch && k === "control") {
        nameEl = "制球";
      }
      if (full) {
        note = "最大です";
        noteAccent = true;
      } else if (base !== null) {
        const diff = abil(p.ab[k]) - Math.floor(base + 1e-9);
        note = diff > 0 ? `入団+${diff}` : diff < 0 ? `入団${diff}` : "入団±0";
        noteAccent = diff > 0;
      }
    }

    return h("div", { class: hasPitch ? "pot-row is-pitcher" : "pot-row" },
      h("span", { class: "pot-name" }, h("span", {}, nameEl), forteBadge(p, k)),
      h("span", { class: hasPitch && k === "velocity" ? "pot-num kmh" : "pot-num" }, numEl),
      potGauge(p, k, "pot-gauge big"),
      h("span", { class: "pot-left" + (noteAccent ? "" : " muted") }, note));
  });
  return card("📈 能力の推移", rows,
    h("p", { class: "muted small", style: "margin:6px 0 0" },
      "全能力 100 まで伸ばせる（能力が高いほど伸びはゆるやかになる）。最大（100）に届いた能力の練習は、特殊能力のきっかけに回る"));
}

// ホームの3列に収まらない長い名前だけ短く
const GRID_NAME = { control: "制球" };

export function abilityGrid(p) {
  if (p.twoWay) {
    const fGrid = h("div", { class: "abilities" }, CONFIG.ability.keys.map((k) => {
      const r = rank(p.ab[k]);
      return h("div", { class: "ability" },
        h("span", { class: "name-wrap" }, h("span", { class: "name" }, GRID_NAME[k] || abilityName(k)), forteBadge(p, k)),
        h("span", { class: `rank rank-${r}` }, r),
        h("span", { class: "num" }, abil(p.ab[k])),
        potGauge(p, k));
    }));
    const pKeys = ["velocity", "control", "stamina", "breaking"];
    const pGrid = h("div", { class: "abilities abilities-pitcher" }, pKeys.map((k) => {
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
    const sections = [fGrid, h("div", { class: "pitch-chart-section" }, pGrid)];
    if (Array.isArray(p.pitches) && p.pitches.length) {
      const brBadge = forteBadge(p, "breaking");
      sections.push(h("div", { class: "pitch-chart-section" },
        brBadge ? h("div", { class: "pitch-forte-head" }, h("span", {}, "変化球"), brBadge) : null,
        pitchChart(p)));
    }
    return sections;
  }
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
  todo.push(...managerInterviewTodo(app, p, todo.length > 0)); // 新監督との面談
  todo.push(...posBattleTodo(app, p, todo.length > 0)); // ポジション争いのできごと
  todo.push(...injuryTreatmentTodo(app, p, todo.length > 0)); // ケガの治し方を選ぶ
  todo.push(...doctorTodo(app, p, todo.length > 0)); // 最先端クリニックの医師
  todo.push(...captainTodo(app, p, todo.length > 0)); // キャプテンの打診
  todo.push(...mountainCampTodo(app, p, todo.length > 0)); // 秘境の特訓
  todo.push(...encounterTodo(app, p, todo.length > 0)); // 出会いのできごと
  todo.push(...teamEventTodo(app, p, todo.length > 0)); // 球団からのお誘い
  todo.push(...discipleTodo(app, p, todo.length > 0)); // 弟子入りの申し出
  if (meetingPending(G)) todo.push(button(todo.length ? "🗣️ 面談" : "🗣️ 監督と面談", () => app.go("meeting", { back: "home" }), "btn small"));
  if (life.winterOffer) todo.push(button(todo.length ? "🌏 ウインター" : "🌏 ウインターリーグの誘い", () => winterDialog(app), "btn small"));
  // ケガは赤い帯で。やることの帯と重なるときは、1つの帯にまとめて1画面に収める
  if (life.injury && !todo.length && !life.winter) {
    body.push(h("div", { class: "banner red one-line" }, injuryPlanStatusText(life.injury, false)));
  }
  const left = life.injury && (todo.length || life.winter)
    ? (todo.length > 1 ? `🩹${life.injury.weeksLeft}週` : injuryPlanStatusText(life.injury, true))
    : life.winter
      ? `🌏 ウインター中 あと${life.winter.weeksLeft}週・手ごたえ${life.winter.score}`
      : todo.length > 1 ? "" : "やること";
  if (todo.length || life.winter) body.push(h("div", { class: "banner banner-action" }, left ? h("span", {}, left) : null, todo.length ? h("div", { class: "todo" }, todo) : null));
  if ((life.childGiftBuffWeeks || 0) > 0) {
    body.push(h("div", { class: "banner one-line child-gift-banner" },
      `🧧 お守り（あと${life.childGiftBuffWeeks}週・経験点×${CONFIG.expGrowth?.childGiftMul ?? 3}）`));
  }
  const recChallenges = heroChallenges(G.L, p, CONFIG);
  if (recChallenges.length) {
    const topCh = recChallenges[0];
    const extraTxt = recChallenges.length > 1 ? ` ほか${recChallenges.length - 1}件` : "";
    body.push(h("button", {
      type: "button",
      class: "banner small record-challenge-banner",
      onclick: () => app.go("stats", { view: "records" }),
    }, `${topCh.homeLine}${extraTxt}`));
  }
  const pbBanner = posBattleBanner(app);
  if (pbBanner) body.push(pbBanner);
  const discBanner = discipleBanner(app);
  if (discBanner) body.push(discBanner);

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
  const ivChar = interviewCharacter(p, CONFIG);
  body.push(h("section", { class: "card hero-card" },
    avatar(p, { size: 64, condition: life.condition, mark: heroMark }),
    h("div", { class: "hero-main" },
      h("div", { class: "hero-name" },
        peekName(p.id, p.name),
        p.captain || life.captain ? itemIcon("captain", 20, { teamId: p.teamId, ariaLabel: "キャプテン", decorative: false }) : null,
        h("span", { class: "hero-num" }, `#${numberOf(p)}`)),
      h("div", { class: "muted small team-info-line" }, mascotIcon(p.teamId, 24), h("span", {}, `${team(p.teamId)}・${p.twoWay ? `${p.pos}／${p.role === "p" ? (p.subPos || CONFIG.outfieldPos || "外野手") : "投手"}` : p.pos}・${p.age}歳`)),
      h("div", { class: "row", style: "margin-top:4px;gap:4px" },
        h("span", { class: "chip" }, `${STATUS_ICON[life.status]} ${statusLabel(p)}`),
        h("span", { class: `chip ${COND_CHIP[life.condition]}` }, `${CONDITION_ICON[life.condition]} ${conditionName(life.condition)}`),
        h("span", { class: "chip gray", title: weekGamesText(G, plan, p) }, info.phase.name),
        ivChar ? h("span", { class: "chip gold" }, `🎤 ${ivChar.name}`) : null))));

  const fat = Math.round(life.fatigue);
  body.push(h("section", { class: "card minis" },
    miniMeter("😮‍💨 疲労", fat, 100, fat > 70 ? "bad" : fat > 50 ? "warn" : ""),
    miniMeter("🔥 やる気", life.motivation),
    miniMeter("🤝 信頼度", life.trust, 100, "trust")));

  // フェーズ1：経験点で能力を上げる・特能を覚える（使えるものがあれば印）
  const canUp = hasAnyUpgradeAvailable(p, heroCaps(p), CONFIG);
  const upBtn = button(canUp ? "💪 能力強化 ●" : "💪 能力強化", () => app.go("upgrade", { back: "home" }), "btn small" + (canUp ? "" : " secondary") + " upgrade-btn");
  const bagTotal = totalConsumables(p);
  const itemBtn = bagTotal > 0
    ? button(`🎒 持ち物を使う（${bagTotal}）`, () => openItemUseSheet(app), "btn small secondary item-bag-btn")
    : null;
  const p3Btn = button("🎣 趣味・工房・研究所", () => app.go("phase3", { back: "home" }), "btn small secondary p3-entry-btn");
  body.push(h("section", { class: "card" }, abilityGrid(p), skillRow(p), tendencyRow(p), h("div", { class: "upgrade-row" }, itemBtn, upBtn), h("div", { class: "upgrade-row p3-entry-row" }, p3Btn)));

  // 監督からの課題（公式戦の前半・後半）
  const goal = life.goal;
  const pr = goal ? goalProgress(p, goal) : null;
  // 公式戦の間は、主人公がいない側（一軍か二軍）のマスを「タイトル争いの差」に替える（1画面に収めるため）
  const inSeason = ["league", "interleague", "allStar", "postseason"].includes(info.games);
  const race = inSeason ? raceCell(app, G) : null;
  const subS = p.twoWay ? (p.role === "p" ? batStatsOf(p, "s") : pitStatsOf(p, "s")) : null;
  const subFs = p.twoWay ? (p.role === "p" ? batStatsOf(p, "fs") : pitStatsOf(p, "fs")) : null;
  const statCell = (label, primary, sub) => h("div", {},
    h("span", { class: "muted small" }, label),
    h("div", {}, shortLine(primary)),
    sub && sub.g > 0 ? h("div", { class: "muted small" }, shortLine(sub)) : null);
  body.push(h("section", { class: "card info-grid" },
    goal ? h("div", { class: "goal-line" + (pr.done ? " done" : "") },
      h("span", {}, `🎯 ${goal.half === "first" ? "前半" : "後半"}：${goal.text.replace(/（.+?）/, "").replace("以上", "").replace("以下", "")}`),
      h("span", { class: "small" }, `${pr.done ? "✅ " : "今 "}${pr.text.replace(/（.+?）/, "")}・あと${goalWeeksLeft(G)}週`)) : null,
    race && p.level !== "active" ? race : statCell("⚾ 一軍", p.s, subS),
    race && p.level === "active" ? race : statCell("🏟️ 二軍", p.fs, subFs),
    h("div", {}, h("span", { class: "muted small" }, "💴 年俸"), h("div", {}, money(life.salary))),
    // 貯金のところを押すと「お金と暮らし」（住まい・スタッフ・道具・車）
    h("button", { class: "grid-link", type: "button", onclick: () => app.go("money") }, h("span", { class: "small link" }, "🏠 貯金・暮らし ›"), h("div", {}, money(life.money)))));

  body.push(h("div", { class: "sticky-cta" }, button("行動を選ぶ", () => app.go("actions"))));

  return { title: "ホーム", sub: weekLabel(G.L.year, G.week), body };
}

const actionFullName = (a, p) => {
  if (p && p.twoWay) {
    if (a.id === "weights") return "筋トレ（打撃）";
    if (a.id === "pWeights") return "筋トレ（投手）";
  }
  return p && p.role === "p" && a.nameP ? a.nameP : a.name;
};
const actionShortName = (a, p) => {
  if (p && p.twoWay) {
    if (a.id === "weights") return "筋トレ(野)";
    if (a.id === "pWeights") return "筋トレ(投)";
  }
  return p && p.role === "p" && a.id === "special" ? "ブルペン" : (ACTION_SHORT[a.id] || a.name);
};

/** 練習で鍛える能力のキー一覧（上限到達の注意表示用） */
function practiceAbilityKeys(a, p, target = null) {
  if (!a || !a.grows) return [];
  if (a.grows === "choose") return target ? [target] : [];
  if (a.grows === "mentor") {
    const k = p && p.life && p.life.mentor && p.life.mentor.bestKey;
    return k ? [k] : [];
  }
  if (a.grows === "winter") return (p && p.life && p.life.winter && p.life.winter.keys) || [];
  if (typeof a.grows === "object") return Object.keys(a.grows);
  return [];
}

export function formatGainText(G, p, actionId, opts = {}, compact = false) {
  return formatExpText(expectedExp(G, actionId, opts), CONFIG);
}

function actionEffect(a, p) {
  const m = p && p.life.mentor;
  const mentorText = m ? `先輩・${m.name}（親密度 ${Math.round(m.affinity)}/100）` : "";
  if (a.id === "mentorMeal") return `${mentorText}と食事。親密度が上がる。お金がかかる`;
  if (a.id === "mentorTraining") return `${mentorText}の得意な${abilityName(m.bestKey)}を一緒に鍛える。親密度も上がる`;
  if (a.id === "teachDisciple") {
    const d = p && p.life.disciple;
    const dAff = d ? Math.round((p.life.mates && p.life.mates[d.id]) || 0) : 0;
    return d ? `弟子・${d.name}（親密度 ${dAff}/100）に教える。心・技の経験点が入り、弟子の得意な能力が伸びる` : "弟子に教える";
  }
  if (a.id === "discipleMeal") {
    const d = p && p.life.disciple;
    const dAff = d ? Math.round((p.life.mates && p.life.mates[d.id]) || 0) : 0;
    return d ? `弟子・${d.name}（親密度 ${dAff}/100）と食事。やる気と親密度が上がる。お金がかかる` : "弟子と食事";
  }
  if (a.id === "winter") return `現地の試合で手ごたえをためる（${(p.life.winter.keys || []).map(abilityName).join("・")}、あと${p.life.winter.weeksLeft}週）`;
  if (a.id === "care") return p.life.injury ? "ケガの治りが1週早まる。疲れもよく取れる" : "疲れが大きく取れて、体調が戻りやすい。ケガ中でも通える";
  if (a.id === "trainer") return "選んだ能力を、少し効率よく・疲れにくく鍛える";
  if (a.id === "date") { const x = partnerOf(p); return x ? `${x.name}さんと出かける（親密度 ${Math.round(x.affinity)}/100${x.stage === "dating" ? `・交際${x.weeks || 0}週` : ""}・${traitDef(x.trait).name}）。疲れが取れて、やる気も上がる` : ""; }
  if (a.id === "family") return "家族とゆっくり過ごす。疲れが取れて、やる気が上がる。お金が少しかかる";
  if (a.id === "gamble") return "競馬・競艇で一発勝負。やる気が上がる。払い戻しは平均すると賭けた額より少ない。通いつめると週刊誌に目をつけられる";
  if (a.id === "clinic") return "子どもたちに野球を教える。ファンとイメージが上がり、社会貢献賞に近づく（オフと二軍の週だけ）";
  if (a.id === "outing") return "街へ出かけてグルメや買い物、人との交流を楽しむ";
  if (!a.grows) return a.id === "rest" ? "疲れが取れて、体調が戻りやすい" : "やる気が上がる。お金がかかる";
  if (a.grows === "newPitch") return "新しい球種を覚える手ごたえをためる";
  if (a.grows === "choose") return "選んだ能力が大きく伸び、監督の信頼度も上がる";
  return Object.keys(a.grows).map((k) => abilityName(k)).join("・") + "が伸びる" + (a.injuryMul ? "。ケガをしやすい" : "");
}

function totalConsumables(p) {
  return consumableDefs().reduce((sum, d) => sum + consumableCount(p, d.id), 0);
}

export function openItemUseSheet(app) {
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
      } else if (a.id === "outing") {
        subEl.textContent = getPrefConfig(weekTown(G, CONFIG).prefId, CONFIG).name;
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
      const capKeys = isPractice(a) ? practiceAbilityKeys(a, p, sel.target) : [];
      const capReached = capKeys.some((k) => atCap(p, k));
      const capLine = capReached
        ? h("div", { class: "small muted", style: "margin-top:4px" }, "最大です")
        : null;
      if (gainTxt) setChildren(detail, h("span", { class: "sheet-action-gain" }, gainTxt), `（${eff}）`, capLine);
      else setChildren(detail, eff, capLine);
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
          const subGain = formatExpText(expectedExp(G, a.id, practiceOptsFor(a.id, k)), CONFIG) || null;
          const b = h("button", { class: "choice", type: "button", "aria-pressed": String(sel.target === k), onclick: () => {
            sel.target = k;
            renderDetail();
            renderExtras();
            refreshTilePreview();
          } }, abilityName(k), subGain != null ? h("span", { class: "sub" }, subGain) : null);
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
                : h("span", { class: "muted small" }, `×${match.mul.toFixed(1)}`),
              c.isDisciple ? h("span", { class: "mate-match" }, "弟子×1.5") : null));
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

  const acts = availableActions(p, G.week).filter((x) => !x.hidden && x.action.id !== "play");
  if (acts.length > 9) tiles.classList.add("many");
  if (acts.length > 10) tiles.classList.add("crowded");
  for (const { action: a, ok, reason } of acts) {
    const gainEl = isPractice(a) ? h("span", { class: "tile-gain" }, "") : null;
    const subEl = h("span", { class: "tile-sub" }, "");
    const b = h("button", { class: "tile", type: "button", disabled: !ok, "aria-pressed": "false", onclick: () => (a.id === "outing" ? app.go("outing", { back: "actions" }) : openActionSheet(a, b)) },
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
  const bagTotal = totalConsumables(p);
  const usable = hasUsableConsumable(G);
  const effects = activeEffects(G);
  const itemBar = bagTotal > 0 || effects.length
    ? h("div", { class: "item-bar" },
      bagTotal > 0 ? button(`🎒 持ち物を使う（${bagTotal}）`, () => openItemUseSheet(app), "btn small" + (usable ? "" : " secondary") + " item-bag-btn") : null,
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
