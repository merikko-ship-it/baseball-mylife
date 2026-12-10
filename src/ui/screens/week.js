// 週の流れ：練習（確定） → 試合（おまかせ／実況／指示） → 週のまとめ → （年の終わりなら）シーズンのまとめ
import { h, button, card, alertDialog } from "../dom.js";
import { playPracticeSfx, playSfx } from "../sfx.js";
import {
  prefersReducedMotion,
  planSummaryHrFlash,
  whiteFlash,
  collectPracticeCutins,
  shouldShowPracticeCutin,
  createPracticeCutinOverlay,
  planAwakenStatRoll,
  createAwakenIntroOverlay,
  createInjuryFxOverlay,
} from "../fx.js";
import { CONFIG, weeksPerYear } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf, startWeek, nextGame, finishWeek, weekIsWatchable, chooseRetire } from "../../core/career.js";
import { abilityName, formatExpText, rank, statusName, conditionName, team, teamShort, mascotName, mascotIcon, gameLine, dualGameLine, batLine, shortLine, leagueName, f3, money, appeared, isPitchStats, actionIcon, titleIcon, itemIcon, CONDITION_ICON, STATUS_ICON, NEWS_ICON } from "../format.js";
import { intlPlacementLabel, isHeroIntlActive } from "../../core/hero/intl.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { duelCard } from "./rivals.js";
import { doctorBanner } from "./doctor.js";
import { injuryTreatmentBanner, injuryTreatmentDialog } from "./injuryTreatment.js";
import { pendingTreatment } from "../../core/hero/injuryTreatment.js";
import { captainBanner } from "./captain.js";
import { mountainCampBanner } from "./mountainCamp.js";
import { encounterBanner } from "./encounter.js";
import { getEncounterDef } from "../../core/encounters/index.js";
import { resolveEncounterProfile } from "../../core/hero/encounters.js";
import { presidentOf } from "../../core/hero/president.js";
import { lineOps, statusLabel } from "../../core/hero/trust.js";
import { atCap as isAtCap } from "../../core/hero/slot.js";
import { velocityKmh } from "../../core/hero/abilities.js";
import { velocityDeltaKmh, velocityNextKmhProgress, pitchMeter } from "../pitchView.js";
import { sceneView, talk, heroPose, pickWeekScene } from "../scene.js";
import { peekName, linkPlayerNames } from "../peek.js";
import { familyName } from "../../core/names.js";
import { dateDef } from "../../core/hero/family.js";
import { hasAnyUpgradeAvailable } from "../../core/hero/upgrade.js";
import { heroCaps } from "../../core/hero/upgradeApply.js";
import { showAchievementToasts } from "./achievements.js";
import { teamEventBanner } from "./teamEvent.js";

// ---------------------------------------------------------------- 週の流れ

/** 行動を決めて週を始める */
export function beginWeek(app, choice) {
  const G = app.S.G;
  const p = heroOf(G);
  const pitchesBefore = (p.role === "p" || p.twoWay) && Array.isArray(p.pitches) ? p.pitches.map((x) => ({ name: x.name, lv: x.lv })) : null;
  const rep = startWeek(G, choice);
  app.S.flow = { choice, rep, pitchesBefore, played: null, summary: null };
  afterPractice(app);
}

/** 行動確定後（お出かけ結果確認後など）に試合〜週のまとめへ進める */
export function proceedAfterPractice(app) {
  afterPractice(app);
}

function afterPractice(app) {
  const G = app.S.G;
  if (G.ws.gamesLeft > 0) {
    // 実況・指示で見られる週は1試合ずつ。それ以外（二軍など）はまとめて
    if (app.S.settings.gameMode !== "auto" && weekIsWatchable(G)) {
      app.S.flow.played = [];
      app.S.flow.live = { phase: "init", gameNo: 0, total: G.ws.gamesLeft, log: [] };
      app.go("live");
    } else app.go("games");
  } else finishFlow(app);
}

/** 覚醒前の溜め演出を挟んで覚醒画面へ遷移する */
export function enterAwaken(app) {
  const flow = app.S.flow;
  if (!flow || flow.awakenIntroDone || typeof document === "undefined" || !document.body) {
    app.go("awaken");
    return;
  }
  if (flow.awakenIntroPending) return;
  const fast = app.S.settings.speed === "fast";
  const reduced = prefersReducedMotion();
  flow.awakenIntroPending = true;
  const ov = createAwakenIntroOverlay({
    fast,
    reducedMotion: reduced,
    onPhase: (phase) => {
      if (phase === "burst") playSfx("clash");
      else if (phase === "title") playSfx(reduced ? "coin" : "homerun");
    },
    onDone: () => {
      flow.awakenIntroPending = false;
      flow.awakenIntroDone = true;
      app.go("awaken");
    },
    onCancel: () => {
      flow.awakenIntroPending = false;
    },
  });
  if (ov) document.body.append(ov);
  else {
    flow.awakenIntroPending = false;
    flow.awakenIntroDone = true;
    app.go("awaken");
  }
}

export async function finishFlow(app) {
  const G = app.S.G;
  app.S.flow.summary = finishWeek(G);
  try {
    await app.save();
  } catch (e) {
    app.S.flow.saveError = e.message;
  }
  if (app.S.flow.summary.rep?.interview && !app.S.flow.summary.rep.interview.answered) {
    app.S.flow.interviewState = { step: 0, q1: null, q2: null, res: null };
    app.go("interview");
    return;
  }
  if (app.S.flow.summary.awakening) enterAwaken(app);
  else app.go("summary");
}

// ---------------------------------------------------------------- 練習結果の見せ方

/** 伸びなかったときのひとこと */
function noGainText(rep) {
  if (rep.winterValue) return "現地の試合で手ごたえをつかんだ。成果はオフの最後にまとめて出る";
  if (rep.newPitch) return `新しい球種「${rep.newPitch}」を覚えた！`;
  if (rep.action === "newPitch") {
    const cur = Math.min(CONFIG.heroPitch.learn.need, Math.floor((rep.pitchCue || 0) * 10) / 10);
    return `新しい球種の手ごたえをつかんだ（${cur}/${CONFIG.heroPitch.learn.need}）`;
  }
  const a = CONFIG.actions.find((x) => x.id === rep.action);
  const keys = a && a.grows && typeof a.grows === "object" ? Object.keys(a.grows) : rep.target ? [rep.target] : [];
  const names = keys.map(abilityName).join("・");
  if (rep.atCap) return `${names || "この能力"}は最大（100）に届いている。練習の成果は特殊能力のきっかけに回る`;
  return names ? `${names}は、これ以上は伸びにくいようだ…` : "今週は伸びなかった";
}

/**
 * 伸びの1行。「ミート 62 → 63」のように結果を出し、その下に「次の+1まで」の進み具合のバーを出す
 * 投手の球速は km/h、変化球は球種名と変化量＋単一メーターを出す
 */
function gainLine(k, v, p, rep = null, pitchesBefore = null) {
  const now = p.ab[k];
  const maxReached = now >= CONFIG.ability.max - 1e-9;
  const atCap = maxReached || isAtCap(p, k);
  const capText = "最大です";

  if ((p.role === "p" || p.twoWay) && k === "velocity") {
    const beforeKmh = velocityKmh(now - v), afterKmh = velocityKmh(now);
    const head = afterKmh > beforeKmh
      ? h("div", { class: "gain-head" },
        h("span", { class: "gain" }, `${abilityName(k)} ${beforeKmh} → ${afterKmh}km/h`),
        h("span", { class: "gain-delta" }, `+${afterKmh - beforeKmh}km/h`))
      : h("div", { class: "gain-head" },
        h("span", { class: "gain-stay" }, `${abilityName(k)} ${afterKmh}km/h`));
    const { pct } = velocityNextKmhProgress(now);
    const bar = maxReached
      ? h("div", { class: "gain-bar-row muted small" }, capText)
      : h("div", { class: "gain-bar-row" },
        h("span", { class: "gain-bar", "aria-label": `次の+1km/h まで ${pct}%` }, h("span", { style: `width:${pct}%` })),
        h("span", { class: "muted small" }, atCap ? `${capText}（${pct}%）` : `次の+1km/h まで ${pct}%`));
    return h("div", { class: "gain-item" }, head, bar);
  }

  if ((p.role === "p" || p.twoWay) && k === "breaking") {
    const pitches = Array.isArray(p.pitches) ? p.pitches : [];
    if (!pitches.length) {
      return h("div", { class: "gain-item" },
        h("div", { class: "gain-head" }, h("span", { class: "gain-stay" }, `${abilityName(k)} ${rank(now)}`)),
        maxReached ? h("div", { class: "gain-bar-row muted small" }, capText) : null);
    }
    const beforeMap = new Map((pitchesBefore || []).map((x) => [x.name, x.lv]));
    let target = (rep && rep.pitch && pitches.find((x) => x.name === rep.pitch)) || pitches.slice().sort((a, b) => b.lv - a.lv)[0];
    if (pitchesBefore && target && (beforeMap.get(target.name) ?? target.lv) >= target.lv - 1e-9) {
      const moved = pitches.find((x) => (beforeMap.get(x.name) ?? x.lv) < x.lv - 1e-9);
      if (moved) target = moved;
    }
    const afterLv = target.lv;
    const beforeLv = beforeMap.has(target.name) ? beforeMap.get(target.name) : afterLv;
    const beforeInt = Math.floor(beforeLv + 1e-9);
    const afterInt = Math.floor(afterLv + 1e-9);
    const head = afterInt > beforeInt
      ? h("div", { class: "gain-head" },
        h("span", { class: "gain" }, `${target.name} ${beforeInt} → ${afterInt}`),
        h("span", { class: "gain-delta" }, `+${afterInt - beforeInt}`))
      : h("div", { class: "gain-head" },
        h("span", { class: "gain-stay" }, `${target.name} ${afterInt}`));
    const lvFrac = Math.min(0.99, Math.max(0, afterLv - afterInt));
    const lvPct = Math.round(lvFrac * 100);
    const lvMax = afterLv >= 7 - 1e-9;
    const bar = lvMax
      ? h("div", { class: "gain-bar-row muted small" }, "最大（7）")
      : maxReached
        ? h("div", { class: "gain-bar-row muted small" }, capText)
        : h("div", { class: "gain-bar-row" },
          h("span", { class: "gain-bar", "aria-label": `次の+1まで ${lvPct}%` }, h("span", { style: `width:${lvPct}%` })),
          h("span", { class: "muted small" }, atCap ? `${capText}（${lvPct}%）` : `次の+1まで ${lvPct}%`));
    return h("div", { class: "gain-item" }, head, pitchMeter(target, { teamId: p.teamId, hand: p.hand || p.throws }), bar);
  }

  const before = Math.floor(now - v + 1e-9), after = Math.floor(now + 1e-9);
  const head = after > before
    ? h("div", { class: "gain-head" },
      h("span", { class: "gain" }, `${abilityName(k)} ${before} → ${after}`),
      h("span", { class: "gain-delta" }, `+${after - before}`))
    : h("div", { class: "gain-head" },
      h("span", { class: "gain-stay" }, `${abilityName(k)} ${after}`));
  const rawFrac = rep && rep.gainFrac && rep.gainFrac[k] != null ? rep.gainFrac[k] : Math.max(0, now - after);
  const frac = Math.min(0.99, Math.max(0, rawFrac));
  const pct = Math.round(frac * 100);
  const bar = maxReached
    ? h("div", { class: "gain-bar-row muted small" }, capText)
    : h("div", { class: "gain-bar-row" },
      h("span", { class: "gain-bar", "aria-label": `次の+1まで ${pct}%` }, h("span", { style: `width:${pct}%` })),
      h("span", { class: "muted small" }, atCap ? `${capText}（${pct}%）` : `次の+1まで ${pct}%`));
  return h("div", { class: "gain-item" }, head, bar);
}

/** 先輩との親密度が変わった週だけ、変化を1行で（指導を受けて0に戻った週は、お知らせの方に出る） */
function mentorRow(p, rep) {
  const m = p.life.mentor, b = rep.mentorBefore;
  if (!m || !b || b.id !== m.id || Math.round(b.affinity) === Math.round(m.affinity) || m.affinity < b.affinity) return null;
  return [h("dt", {}, "🍜 先輩・", peekName(m.id, familyName(m))), h("dd", {}, `親密度 ${Math.round(b.affinity)} → ${Math.round(m.affinity)}`)];
}

const actionName = (id, p = null) => {
  const a = CONFIG.actions.find((x) => x.id === id);
  if (!a) return id;
  return p && p.role === "p" && a.nameP ? a.nameP : a.name;
};

function actionHeading(p, rep) {
  if (rep.forcedRest) return rep.action === "care" ? "ケガの治療（治療院）" : "ケガで休養";
  const base = actionName(rep.action, p);
  if (rep.action === "date" && rep.place) {
    const d = dateDef(rep.place);
    if (d) return `${base}（${d.name}）`;
  }
  if (rep.mode === "hard" || (!rep.mode && rep.extra)) return `${base}（ハード）`;
  if (rep.mode === "mates") return rep.mate ? [base, "（", peekName(rep.mate.id, rep.mate.name), "と）"] : `${base}（仲間と）`;
  return base;
}

// ---------------------------------------------------------------- 試合

export function linescore(r) {
  const n = Math.max(9, r.line[0].length, r.line[1].length);
  const row = (side, name) => {
    const cells = [];
    for (let i = 0; i < n; i++) {
      const v = r.line[side][i];
      cells.push(h("td", {}, v === undefined ? (side === 1 && i === r.line[1].length && r.homeScore > r.awayScore ? "x" : "") : v));
    }
    return h("tr", {}, h("td", {}, name), cells,
      h("td", { class: "total" }, side ? r.homeScore : r.awayScore),
      h("td", {}, r.hits[side]), h("td", {}, r.errors[side]));
  };
  const head = [];
  for (let i = 0; i < n; i++) head.push(h("th", {}, i + 1));
  return h("div", { class: "table-scroll" }, h("table", { class: "linescore" },
    h("thead", {}, h("tr", {}, h("th", {}, ""), head, h("th", {}, "計"), h("th", {}, "安"), h("th", {}, "失"))),
    h("tbody", {}, row(0, teamShort(r.away)), row(1, teamShort(r.home)))));
}

function resultMark(r, myTeam) {
  if (r.tie) return h("span", { class: "wl tie" }, "分");
  const homeWin = r.homeScore > r.awayScore;
  const win = (r.home === myTeam) === homeWin;
  return h("span", { class: `wl ${win ? "win" : "lose"}` }, win ? "勝" : "負");
}

/** 1試合を1行で。押すとスコアの表と勝ち負けの投手が開く */
function gameRow(G, r, heroLine, title, compact = false, myTeam = heroOf(G).teamId, heroSubLine = null) {
  const L = G.L;
  const pname = (id) => (id && L.players[id] ? L.players[id].name : null);
  const mine = r.home === myTeam ? r.homeScore : r.awayScore;
  const theirs = r.home === myTeam ? r.awayScore : r.homeScore;
  const opp = r.home === myTeam ? r.away : r.home;
  const winNm = r.winName || pname(r.win);
  const loseNm = r.loseName || pname(r.lose);
  const saveNm = r.saveName || pname(r.save);
  const pItem = (label, id, nm) => (nm ? [label, " ", id && L.players[id] ? peekName(id, nm) : nm] : null);
  const parts = [pItem("勝", r.win, winNm), pItem("負", r.lose, loseNm), pItem("S", r.save, saveNm)].filter(Boolean);
  const pitcherNodes = [];
  parts.forEach((pt, idx) => {
    if (idx > 0) pitcherNodes.push("　");
    pitcherNodes.push(...pt);
  });
  const showLine = appeared(heroLine) || appeared(heroSubLine);
  return h("details", { class: "game-row" },
    h("summary", {},
      resultMark(r, myTeam),
      h("span", { class: "opp" }, `${title ? title + " " : ""}vs ${teamShort(opp)}${r.walkoff ? "（サヨナラ）" : r.tiebreak ? "（延長）" : ""}`),
      h("span", { class: "score" }, `${mine}-${theirs}`),
      showLine || !compact ? h("span", { class: "line" }, `⚾ ${heroLine ? dualGameLine(heroLine, heroSubLine) : "出番なし"}`) : null),
    h("div", { class: "detail" }, linescore(r), pitcherNodes.length ? h("p", { class: "muted small" }, pitcherNodes) : null));
}

/** 何試合かの一覧カード */
function gameList(G, rows, heading) {
  const wins = rows.filter((x) => !x.r.tie && (x.r.home === heroOf(G).teamId) === (x.r.homeScore > x.r.awayScore)).length;
  const ties = rows.filter((x) => x.r.tie).length;
  const compact = rows.length > 6; // ポストシーズンなど試合が多いときは詰めて、出番のない試合の行を省く
  return h("section", { class: "card games" + (compact ? " compact" : "") },
    h("h2", { style: "margin-top:8px" }, `${heading}　${wins}勝${rows.length - wins - ties}敗${ties ? ties + "分" : ""}`),
    rows.map((x) => gameRow(G, x.r, x.heroLine, x.title, compact, heroOf(G).teamId, x.heroSubLine)));
}

const STAGE = { first: "第1ステージ", final: "ファイナル", series: "日本シリーズ" };

/** ポストシーズンは試合が多い（最大16試合ほど）ので、ステージごとに1行にまとめ、押すと各試合が開く */
function postList(G, games) {
  const me = heroOf(G).teamId;
  const won = (r) => !r.tie && (r.home === me) === (r.homeScore > r.awayScore);
  const KEYS = ["pa", "ab", "h", "d", "t", "hr", "rbi", "bb", "so", "sb", "r"];
  const sumLines = (list) => {
    if (!list.length) return null;
    const keys = isPitchStats(list[0]) ? Object.keys(list[0]) : KEYS;
    return Object.fromEntries(keys.map((k) => [k, list.reduce((a, x) => a + (x[k] || 0), 0)]));
  };
  const rows = Object.keys(STAGE).map((st) => {
    const gs = games.filter((x) => x.stage === st);
    if (!gs.length) return null;
    const w = gs.filter(won).length, ties = gs.filter((x) => x.tie).length, l = gs.length - w - ties;
    const opp = gs[0].home === me ? gs[0].away : gs[0].home;
    const sum = sumLines(gs.map((x) => x.heroLine).filter(Boolean));
    const sum2 = sumLines(gs.map((x) => x.heroSubLine).filter(Boolean));
    return h("details", { class: "game-row" },
      h("summary", {},
        h("span", { class: `wl ${w > l ? "win" : "lose"}` }, w > l ? "勝" : "負"),
        h("span", { class: "opp" }, `${STAGE[st]} vs ${teamShort(opp)}`),
        h("span", { class: "score" }, `${w}勝${l}敗${ties ? ties + "分" : ""}`),
        h("span", { class: "line" }, `⚾ ${sum ? dualGameLine(sum, sum2) : "出番なし"}`)),
      h("div", { class: "detail games compact" }, gs.map((x) => gameRow(G, x, x.heroLine, null, true, me, x.heroSubLine))));
  });
  return h("section", { class: "card games" }, h("h2", { style: "margin-top:8px" }, "🏆 ポストシーズン"), rows);
}

export function gamesScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const p = heroOf(G);
  if (!flow.played) {
    flow.played = [];
    let g;
    while ((g = nextGame(G))) flow.played.push(g);
  }
  const body = [];
  const played = flow.played;
  const kind = played[0] && played[0].kind;

  if (kind === "allStar") {
    const g = played[0];
    const fast = app.S.settings.speed === "fast";
    const mName = mascotName(p.teamId);
    body.push(card("オールスター",
      g.picked ? sceneView({
        sceneId: "allStar",
        time: "night",
        teamId: p.teamId,
        people: [
          { kind: "hero", player: p, opts: { condition: 4 } },
          { kind: "mascot", opts: { teamId: p.teamId, pose: "wave" } },
        ],
        fast,
        compact: true,
      }) : null,
      h("p", {}, g.picked
        ? `オールスターに選ばれた！${mName ? `（${mName}も応援に駆けつけた）` : ""} ${gameLine(g.heroLine)}`
        : "今年は選ばれなかった。")));
  } else if (kind === "postseason") {
    const g = played[0];
    const fast = app.S.settings.speed === "fast";
    if (!g.games.length) body.push(card("ポストシーズン", h("p", {}, `${team(p.teamId)}は出場していない。`)));
    else body.push(postList(G, g.games));
    const post = G.L.post;
    if (post && post.done) {
      const champId = post.champion;
      const mName = mascotName(champId);
      body.push(card("日本一",
        sceneView({
          sceneId: "allStar",
          time: "night",
          teamId: champId,
          people: champId === p.teamId ? [{ pos: "center", kind: "hero", player: p, opts: { condition: 4 } }] : [],
          mascot: { teamId: champId, pose: "cheer", pos: "corner-br" },
          fast,
          compact: true,
        }),
        h("p", {}, `${team(champId)}が日本一！${mName ? `（マスコット：${mName}）` : ""}`)));
    } else if (Array.isArray(G.L.awards?.champions) && G.L.awards.champions.includes(p.teamId)) {
      const mName = mascotName(p.teamId);
      body.push(card("リーグ優勝",
        sceneView({
          sceneId: "allStar",
          time: "night",
          teamId: p.teamId,
          people: [{ pos: "center", kind: "hero", player: p, opts: { condition: 4 } }],
          mascot: { teamId: p.teamId, pose: "cheer", pos: "corner-br" },
          fast,
          compact: true,
        }),
        h("p", {}, `${team(p.teamId)}がリーグ優勝！${mName ? `（マスコット：${mName}）` : ""}`)));
    }
    const line = G.ws.perf.post;
    const line2 = G.ws.perf2?.post;
    if (appeared(line) || appeared(line2)) body.push(card("ポストシーズンの成績", h("p", {}, dualGameLine(line, line2))));
  } else if (kind === "intl") {
    const intl = G.ws.intl;
    const jp = CONFIG.intl.japan;
    const fast = app.S.settings.speed === "fast";
    const pl = intl?.placement || "group";
    const isFinal = pl === "champion" || pl === "runnerUp";
    const recStr = intl ? `${intl.wins}勝${intl.losses}敗${intl.ties ? `${intl.ties}分` : ""}` : "";
    const active = intl && intl.heroSelected && isHeroIntlActive(p, intl.heroLine);
    const badgeRow = [];
    if (intl && intl.heroSelected) {
      badgeRow.push(h("span", { class: "title-badge" }, itemIcon("intl-frame", 24, { color: jp.color, ink: jp.ink }), h("span", {}, "日本代表選出")));
    }
    if (pl === "champion") {
      badgeRow.push(h("span", { class: "title-badge" }, itemIcon("intl-goldMedal", 26, { color: jp.color, ink: jp.ink }), h("span", {}, "国際大会 優勝！")));
    }
    body.push(card("🌏 国際大会",
      sceneView({
        sceneId: "intlStadium",
        variant: isFinal ? "final" : "group",
        time: isFinal ? "night" : "day",
        color: jp.color,
        ink: jp.ink,
        letter: jp.letter,
        pose: intl && intl.heroSelected ? { poseId: "nationalTeam", hero: p, color: jp.color, ink: jp.ink, letter: jp.letter } : null,
        fast,
        compact: true,
      }),
      badgeRow.length ? h("div", { class: "title-badges", style: "margin-top:6px" }, badgeRow) : null,
      h("p", { style: "margin:6px 0 4px;font-weight:700" }, `日本代表：${intlPlacementLabel(pl)}${recStr ? `（${recStr}）` : ""}`),
      intl && intl.heroSelected
        ? h("p", { class: "small", style: "margin:0" }, "⚾ ", peekName(p.id, p.name), `：${appeared(intl.heroLine) ? gameLine(intl.heroLine) : "出場なし"}${active ? "（大会で活躍！）" : ""}`)
        : h("p", { class: "muted small", style: "margin:0" }, "今回は代表メンバー外として大会を見守った。")));
    if (intl && intl.games.length) {
      body.push(h("section", { class: "card games" },
        h("h2", { style: "margin-top:4px" }, `試合結果（${recStr}）`),
        intl.games.map((gm) => gameRow(G, gm, gm.heroLine, gm.stageLabel, false, jp.id))));
    }
  } else {
    const farmGames = played.filter((g) => g.level === "farm");
    const shown = played.filter((g) => g.level !== "farm" && g.result);
    if (shown.length) body.push(gameList(G, shown.map((g) => ({ r: g.result, heroLine: g.heroLine, heroSubLine: g.heroSubLine })), shown[0].kind === "exhibition" ? "🌸 オープン戦" : "⚾ 今週の試合"));
    const lvKey = shown.length && shown[0].kind === "exhibition" ? "ex" : "active";
    const tot = G.ws.perf[lvKey];
    const tot2 = G.ws.perf2?.[lvKey];
    if (shown.length && (appeared(tot) || appeared(tot2))) {
      const batTot = isPitchStats(tot) ? tot2 : tot;
      body.push(h("p", { class: "small", style: "margin:0 4px 8px" }, peekName(p.id, p.name), `：${dualGameLine(tot, tot2)}${appeared(batTot) ? opsNote(batTot) : ""}`));
    }
    if (farmGames.length) {
      const l = G.ws.perf.farm;
      const l2 = G.ws.perf2?.farm;
      const batF = isPitchStats(l) ? l2 : l;
      body.push(card(`二軍の試合（${farmGames.length}試合）`,
        h("p", {}, appeared(l) || appeared(l2) ? dualGameLine(l, l2) : p.injured ? "ケガで出場していない" : p.role === "p" ? "登板なし" : "出番なし"),
        appeared(batF) ? h("p", { class: "muted small" }, `今週のOPS ${f3(lineOps(batF))}`) : null));
    }
  }
  body.push(h("div", { class: "sticky-cta" }, button("週のまとめへ", () => finishFlow(app))));
  return { title: "今週の試合", sub: weekLabel(G.L.year, G.week), body };
}

// ---------------------------------------------------------------- 週のまとめ

function newsFace(G, p, n, year, week, rep = null) {
  const txt = n.text || "";
  if (n.type === "skill" && rep && rep.taught && txt === rep.taught.text) {
    const tp = rep.taught.fromId != null ? G.L.players[rep.taught.fromId] : null;
    return tp ? avatar(tp, { size: 40, condition: 3 }) : null;
  }
  if (n.type === "coach") return personFace("coach", { teamId: p.teamId, expression: "normal", size: 40 });
  if (n.type === "captain") return personFace("manager", { teamId: p.teamId, expression: n.action === "appointed" ? "smile" : "serious", size: 40 });
  if (n.type === "contract") {
    const pres = presidentOf(p.teamId);
    return personFace("president", { seed: pres.seed, teamId: p.teamId, expression: "normal", size: 40 });
  }
  if (n.type === "doctor") return personFace("doctor", { seed: "clinic-doctor", expression: "normal", size: 40 });
  if (n.mentor && (n.type === "lesson" || n.type === "mountainCamp")) return avatar(n.mentor, { size: 40, condition: 3 }); // 引退した先輩（最後の教え・ノート）
  if (n.type === "mountainCamp") {
    const exp = n.action === "success" || n.action === "note" ? "smile" : n.action === "fail" ? "serious" : "normal";
    return personFace("oldMaster", { seed: "mountain-master", variant: "hanten", expression: exp, size: 40 });
  }
  if (n.type === "encounter") {
    const def = getEncounterDef(n.encounterId);
    const prof = def ? resolveEncounterProfile(G, def) : null;
    const face = prof?.face || { kind: "oldMaster", seed: "mountain-master", variant: "hanten" };
    return personFace(face.kind, { ...face, teamId: p.teamId, expression: "normal", size: 40 });
  }
  if (n.type === "scandal") return personFace("tabloid", { seed: `scandal-${year}-${week}`, expression: "smile", size: 40 });
  if (n.type === "posBattle") {
    const r = n.rivalId != null ? G.L?.players?.[n.rivalId] : null;
    if (r) return avatar(r, { size: 40, condition: 3 });
    return personFace("manager", { teamId: p.teamId, expression: n.showdown === "lose" || n.outcome === "lost" ? "serious" : "normal", size: 40 });
  }
  if (n.type === "interview") return personFace("reporter", { seed: `interview-${year}-${week}`, expression: "smile", size: 40 });
  if (n.type === "goal" || n.type === "goalMiss") {
    return personFace("manager", { teamId: p.teamId, expression: n.type === "goalMiss" ? "serious" : "smile", size: 40 });
  }
  if (n.type === "lesson") {
    const mp = p.life.mentor && G.L.players[p.life.mentor.id];
    return mp ? avatar(mp, { size: 40, condition: 3 }) : null;
  }
  if (n.type === "disciple") {
    const dp = n.discipleId != null ? G.L?.players?.[n.discipleId] : (p.life?.disciple ? G.L?.players?.[p.life.disciple.id] : null);
    return dp ? avatar(dp, { size: 40, condition: 3 }) : personFace("manager", { teamId: p.teamId, expression: "smile", size: 40 });
  }
  if (n.type === "love") {
    const target = p.life.meetOffer || p.life.partner;
    const expression = n.reaction === "dislike" ? "sad" : "smile";
    const mark = n.reaction === "like" ? "heart" : n.reaction === "dislike" ? "sweat" : null;
    return target ? personFace("partner", { seed: target.name, variant: target.kind, teamId: p.teamId, expression, mark, size: 40 }) : null;
  }
  if (n.type === "family") {
    return p.life.spouse ? personFace("spouse", { seed: p.life.spouse.name, variant: p.life.spouse.kind, teamId: p.teamId, expression: "smile", size: 40 }) : null;
  }
  if (n.type === "legacy" && G.legacy) {
    return avatar({
      id: "legacy-parent",
      name: G.legacy.parentName,
      teamId: G.legacy.parentTeamId,
      age: 48,
      look: G.legacy.parentLook,
    }, { size: 40, wearCap: false, condition: n.tone === "advice" ? 1 : 4 });
  }
  if (n.type === "teamEvent") {
    if (n.eventId === "prospectDraft") return personFace("child", { seed: `prospect-${year}-${week}`, stage: "teen", expression: "smile", size: 40 });
    if (n.eventId === "fanDay") return personFace("staff", { seed: `te-fanday-${p.teamId}`, variant: "trainer", expression: "smile", size: 40 });
    return personFace("reporter", { seed: `te-news-${year}-${week}`, expression: "smile", size: 40 });
  }
  if (n.type === "dilemma") {
    if (txt.includes("密着") || txt.includes("取材")) return personFace("reporter", { seed: `rep-${year}-${week}`, expression: "smile", size: 40 });
    if (txt.includes("監督")) return personFace("manager", { teamId: p.teamId, expression: "normal", size: 40 });
    if (txt.includes("トレーナー")) return personFace("staff", { seed: `team-trainer-${p.teamId}`, variant: "trainer", expression: "normal", size: 40 });
  }
  if (txt.includes("記者") || txt.includes("取材")) {
    return personFace("reporter", { seed: `rep-${year}-${week}`, expression: "smile", size: 40 });
  }
  return null;
}

export function summaryScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const s = flow.summary;
  const p = heroOf(G);
  const rep = s.rep;
  const fast = app.S.settings.speed === "fast";
  const weekScene = pickWeekScene(G, s, p);
  const body = [];

  if (flow.saveError) body.push(h("div", { class: "banner red" }, flow.saveError));
  if (s.status) {
    const up = CONFIG.statuses.findIndex((x) => x.id === s.status.to) > CONFIG.statuses.findIndex((x) => x.id === s.status.from);
    const statusScene = weekScene && weekScene.target === "status"
      ? sceneView({ ...weekScene.sceneOpts, fast, compact: true })
      : null;
    const row = h("div", { class: "banner-avatar" },
      avatar(p, { size: 48, condition: p.life.condition, mark: up ? "sparkle" : "gloom" }),
      h("div", {}, h("strong", {}, `${up ? "🎉 " : ""}${s.status.reason}`), h("br"), `${STATUS_ICON[s.status.from]} ${statusLabel(p, CONFIG, s.status.from)} → ${STATUS_ICON[s.status.to]} ${statusLabel(p, CONFIG, s.status.to)}`));
    body.push(statusScene
      ? h("div", { class: (up ? "banner" : "banner red") + " banner-scene" }, statusScene, row)
      : h("div", { class: (up ? "banner" : "banner red") + " banner-avatar" }, avatar(p, { size: 48, condition: p.life.condition, mark: up ? "sparkle" : "gloom" }),
        h("div", {}, h("strong", {}, `${up ? "🎉 " : ""}${s.status.reason}`), h("br"), `${STATUS_ICON[s.status.from]} ${statusLabel(p, CONFIG, s.status.from)} → ${STATUS_ICON[s.status.to]} ${statusLabel(p, CONFIG, s.status.to)}`)));
  }
  // お知らせは大事な順に3つまで。残りは「ほか○件」を押すとその場で開く（新聞 › できごと にも残る）
  const ORDER = { awaken: 0, injury: 1, record: 2, intl: 2, doctor: 2, mountainCamp: 2, encounter: 2, captain: 3, title: 4, posBattle: 4, teamEvent: 4, disciple: 4, achievement: 5, lesson: 5, legacy: 5, skill: 6, winter: 7, allStar: 8, coach: 9 };
  const news = s.news.filter((n) => n.type !== "status").sort((a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9));
  const room = s.status ? 2 : 3;
  if (weekScene && weekScene.target === "news" && weekScene.newsItem) {
    const idx = news.indexOf(weekScene.newsItem);
    if (idx >= room) {
      news.splice(idx, 1);
      news.unshift(weekScene.newsItem);
    }
  }
  const matePlayer = rep.mate && rep.mate.id != null ? G.L.players[rep.mate.id] : null;
  const taughtPlayer = rep.taught && rep.taught.fromId != null ? G.L.players[rep.taught.fromId] : null;
  const mentorPlayer = p.life?.mentor && G.L?.players?.[p.life.mentor.id];
  const disciplePlayer = p.life?.disciple && G.L?.players?.[p.life.disciple.id];
  const pbRival = p.life?.posBattle?.rivalId != null ? G.L?.players?.[p.life.posBattle.rivalId] : null;
  const summaryContext = [p, matePlayer, taughtPlayer, mentorPlayer, disciplePlayer, pbRival].filter(Boolean);
  const banner = (n) => {
    const face = newsFace(G, p, n, s.year, s.week, rep);
    const hasScene = !!(weekScene && weekScene.target === "news" && weekScene.newsItem === n);
    const sceneEl = hasScene ? sceneView({ ...weekScene.sceneOpts, fast, compact: true }) : null;
    const baseCls = (n.type === "injury" ? "banner red" : "banner") + " small";
    const msg = [`${NEWS_ICON[n.type] || "📣"} `, linkPlayerNames(n.text, G, { contextPlayers: summaryContext })];
    if (sceneEl) {
      const content = face
        ? h("div", { class: "banner-avatar" }, face, h("div", {}, msg))
        : h("div", {}, msg);
      return h("div", { class: `${baseCls} banner-scene` }, sceneEl, content);
    }
    const cls = baseCls + (face ? " banner-avatar" : "");
    return face
      ? h("div", { class: cls }, face, h("div", {}, msg))
      : h("div", { class: cls }, msg);
  };
  for (const n of news.slice(0, room)) body.push(banner(n));
  if (news.length > room) body.push(h("details", { class: "more-news" }, h("summary", {}, `ほか${news.length - room}件のできごと`), ...news.slice(room).map(banner)));
  const treatPrompt = injuryTreatmentBanner(app, { summary: s });
  if (treatPrompt) body.push(treatPrompt);
  const docPrompt = doctorBanner(app, { summary: s });
  if (docPrompt) body.push(docPrompt);
  const capPrompt = captainBanner(app, { summary: s });
  if (capPrompt) body.push(capPrompt);
  const mcampPrompt = mountainCampBanner(app, { summary: s });
  if (mcampPrompt) body.push(mcampPrompt);
  const encPrompt = encounterBanner(app, { summary: s });
  if (encPrompt) body.push(encPrompt);
  const tePrompt = teamEventBanner(app, { summary: s });
  if (tePrompt) body.push(tePrompt);

  // ライバルとの対決（おまかせでも実況を見せる。設定で消せる）
  if (app.S.settings.showDuels !== false) body.push(duelCard(G, s.duels));

  // 練習と今週の成績（1枚）
  const gains = Object.entries(rep.gains);
  const expText = formatExpText(rep.exp, CONFIG);
  const gameExpTotal = Object.values(rep.gameExp || {}).reduce((a, b) => a + (b > 0 ? Math.round(b) : 0), 0);
  const shardLines = (rep.shards || []).map((sz) =>
    h("p", { class: "small exp-extra-line" }, `🔷 栄光のかけら（${sz === "l" ? "大" : "小"}）を手に入れた`));
  const hintLine = rep.hint
    ? h("p", { class: "small sk-cue exp-extra-line" }, `💡 「${rep.hint.name}」のひらめき（Lv${rep.hint.lv}）`)
    : null;
  const canUpgrade = hasAnyUpgradeAvailable(p, heroCaps(p, CONFIG), CONFIG);
  const perfRows = [];
  const labels = { active: "一軍", farm: "二軍", ex: "オープン戦", post: "ポストシーズン", allStar: "オールスター", intl: "国際大会" };
  for (const k of Object.keys(labels)) {
    const l = s.perf[k];
    const l2 = s.perf2?.[k];
    if (appeared(l)) perfRows.push(h("dt", {}, `⚾ ${labels[k]}`), h("dd", { class: "small" }, `${gameLine(l)}${opsNote(l)}`));
    if (appeared(l2)) perfRows.push(h("dt", {}, appeared(l) ? "" : `⚾ ${labels[k]}`), h("dd", { class: "small" }, `${gameLine(l2)}${opsNote(l2)}`));
  }
  const skillLines = (rep.skillEvents || []).map((e) =>
    h("p", { class: e.type === "cue" ? "small sk-cue" : "sk-learn" },
      e.type === "cue" ? `💡 ${e.text}` : `✨ ひらめいた！ ${e.text}`));
  const actionScene = weekScene && weekScene.target === "action"
    ? sceneView({ ...weekScene.sceneOpts, fast, compact: true })
    : null;
  const dateBadge = rep.date?.reaction === "like"
    ? h("div", { class: "practice-badge great" }, `♥ 大成功！ すごく喜んでくれた！（親密度 +${rep.date.gain}）`)
    : rep.date?.reaction === "dislike"
      ? h("div", { class: "practice-badge date-dislike" }, `✕ あまり楽しそうではなかった…（親密度 ${rep.date.gain}）`)
      : rep.date?.reaction === "normal"
        ? h("p", { class: "small muted" }, `親密度 ${Math.round(rep.date.affinityBefore)} → ${Math.round(rep.date.affinityAfter)}（+${rep.date.gain}）`)
        : null;
  const perfCard = card(
    h("span", { class: "icon-label" }, rep.forcedRest ? "🩹" : actionIcon(rep.action, 22), h("span", {}, actionHeading(p, rep))),
    actionScene,
    dateBadge,
    rep.great ? h("div", { class: "practice-badge great" }, "✨ 大成功！ 練習の伸びが3倍") : null,
    rep.mate ? h("div", { class: "practice-mate-row" },
      matePlayer ? avatar(matePlayer, { size: 32, condition: 3 }) : null,
      h("span", { class: "small" }, peekName(rep.mate.id, rep.mate.name), `と練習${rep.mate.matched ? `（得意！×${rep.mate.mul.toFixed(1)}）` : ""}`)) : null,
    rep.outing ? h("p", { class: "small", style: "margin:4px 0" }, `📍 ${rep.outing.prefName}・${rep.outing.spotName}`) : null,
    expText ? h("p", { class: "small exp-gain-line" }, `経験点 ${expText}`) : null,
    gameExpTotal > 0 ? h("p", { class: "small muted exp-game-line" }, `試合 +${gameExpTotal}`) : null,
    shardLines,
    hintLine,
    gains.length
      ? h("div", { class: "gain-list" }, gains.map(([k, v]) => gainLine(k, v, p, rep, flow.pitchesBefore)))
      : (!expText && rep.practiced ? h("p", { class: "muted small" }, noGainText(rep)) : null),
    skillLines,
    rep.taught ? h("div", { class: "practice-teach-row" },
      taughtPlayer ? avatar(taughtPlayer, { size: 36, condition: 3 }) : null,
      h("div", { class: "sk-learn", style: "margin:0" }, "🤝 ", peekName(rep.taught.fromId, rep.taught.fromName), "から伝授された！", h("div", { class: "small" }, rep.taught.text))) : null,
    rep.disciple ? h("p", { class: "small", style: "margin:4px 0" },
      "🎓 弟子・", peekName(rep.disciple.discipleId, rep.disciple.discipleName),
      rep.disciple.gain > 0 ? `：${abilityName(rep.disciple.key)} +${rep.disciple.gain}` : "：能力は上限に届いている",
      `（親密度 ${Math.round(rep.disciple.affinityBefore)} → ${Math.round(rep.disciple.affinityAfter)}）`) : null,
    rep.discipleMeal ? h("p", { class: "small", style: "margin:4px 0" },
      "🍜 弟子・", peekName(rep.discipleMeal.discipleId, rep.discipleMeal.discipleName),
      `と食事（親密度 ${Math.round(rep.discipleMeal.affinityBefore)} → ${Math.round(rep.discipleMeal.affinityAfter)}）`) : null,
    rep.disciplePracticeGain ? h("p", { class: "small", style: "margin:4px 0" },
      "🎓 弟子・", peekName(rep.disciplePracticeGain.id, rep.disciplePracticeGain.name),
      `も一緒に成長（${Object.entries(rep.disciplePracticeGain.gains || {}).map(([k, v]) => `${abilityName(k)}+${Math.round(v * 10) / 10}`).join("・")}）`) : null,
    rep.discipleTaught ? h("p", { class: "sk-learn small", style: "margin:4px 0" }, "🎓 ", rep.discipleTaught.text) : null,
    canUpgrade ? h("div", { class: "upgrade-row" }, button("💪 能力強化へ", () => app.go("upgrade", { back: "home" }), "btn small upgrade-btn")) : null,
    rep.gamble ? h("p", { class: "muted small" }, `${rep.gamble.bet}万円 賭けて、払い戻し ${rep.gamble.payout}万円（${rep.gamble.payout >= rep.gamble.bet ? "+" : "−"}${Math.abs(rep.gamble.payout - rep.gamble.bet)}万円）`)
      : rep.cost ? h("p", { class: "muted small" }, `${rep.cost}万円 使った`) : null,
    perfRows.length ? h("dl", { class: "kv", style: "margin-top:4px" }, perfRows) : null);
  body.push(perfCard);
  if (weekScene && weekScene.target === "fanDay") {
    const mName = mascotName(p.teamId);
    body.push(card("🎉 ファン感謝デー",
      sceneView({ ...weekScene.sceneOpts, fast, compact: true }),
      h("p", { class: "small", style: "margin:0" }, mName
        ? `${teamShort(p.teamId)}のファン感謝デー！マスコットの${mName}と一緒にファンとふれあった。`
        : `${teamShort(p.teamId)}のファン感謝デー！ファンとふれあった。`)));
  }
  const runPracticeCutin = () => {
    if (flow.practiceCutinShown) return;
    const cutins = collectPracticeCutins(rep, G);
    if (!cutins.length) return;
    flow.practiceCutinShown = true;
    if (shouldShowPracticeCutin(rep, { fast: app.S.settings.speed === "fast", G })) {
      const ov = createPracticeCutinOverlay(cutins, {
        reducedMotion: prefersReducedMotion(),
        onItem: (item) => playPracticeSfx(item.kind),
      });
      if (ov && typeof document !== "undefined" && document.body) document.body.append(ov);
    } else {
      playPracticeSfx(cutins[0].kind);
    }
  };
  const openTreatment = () => {
    if (flow.injuryTreatmentShown || !rep.injury || !pendingTreatment(p)) return;
    flow.injuryTreatmentShown = true;
    injuryTreatmentDialog(app, { summary: s });
  };
  const injuryEv = rep.injury || s.news.find((n) => n.type === "injury") || null;
  if (!flow.injuryFxShown && injuryEv) {
    flow.injuryFxShown = true;
    const injOv = createInjuryFxOverlay(injuryEv, {
      fast,
      reducedMotion: prefersReducedMotion(),
      onShow: () => playSfx("strikeout"),
      onDone: () => {
        runPracticeCutin();
        openTreatment();
      },
    });
    if (injOv && typeof document !== "undefined" && document.body) {
      document.body.append(injOv);
    } else {
      runPracticeCutin();
      openTreatment();
    }
  } else {
    runPracticeCutin();
    openTreatment();
  }
  if (!flow.summaryHrFlashed) {
    const plan = planSummaryHrFlash(s, p, {
      gameMode: app.S.settings.gameMode,
      fast: app.S.settings.speed === "fast",
      reducedMotion: prefersReducedMotion(),
    });
    if (plan.flash) {
      flow.summaryHrFlashed = true;
      whiteFlash(perfCard, {
        subtle: plan.subtle,
        fast: app.S.settings.speed === "fast",
        durationMs: plan.flashMs,
      });
    }
  }

  const t = s.trust;
  body.push(card(`🤝 監督の信頼度 ${Math.round(p.life.trust)}（${t.delta >= 0 ? "+" : ""}${Math.round(t.delta * 10) / 10}）`,
    t.reasons.length
      ? h("ul", { class: "reasons" }, t.reasons.map((r) => h("li", {}, h("span", {}, r.text), h("span", { class: r.value >= 0 ? "up" : "down" }, `${r.value >= 0 ? "+" : ""}${Math.round(r.value * 10) / 10}`))))
      : h("p", { class: "muted small" }, "今週は変化なし")));

  // 体調・疲労・やる気と、お金の動き（1枚）
  body.push(h("section", { class: "card compact" }, h("dl", { class: "kv small" },
    h("dt", {}, "🩺 体調"), h("dd", {}, `${CONDITION_ICON[p.life.condition]} ${conditionName(p.life.condition)}`),
    h("dt", {}, "😮‍💨 疲労"), h("dd", {}, `${Math.round(rep.fatigueBefore)} → ${Math.round(p.life.fatigue)}`),
    h("dt", {}, "🔥 やる気"), h("dd", {}, rep.motivationBefore !== undefined && Math.round(rep.motivationBefore) !== Math.round(p.life.motivation) ? `${Math.round(rep.motivationBefore)} → ${Math.round(p.life.motivation)}` : Math.round(p.life.motivation)),
    mentorRow(p, rep),
    (s.money || []).map((m) => [h("dt", {}, `💴 ${m.text}`), h("dd", { class: m.amount >= 0 ? "up" : "" }, `${m.amount >= 0 ? "+" : ""}${money(m.amount)}`)]),
    s.money && s.money.length ? [h("dt", {}, "🏦 貯金"), h("dd", {}, money(p.life.money))] : null)));

  body.push(h("div", { class: "sticky-cta" }, button(s.yearEnd ? "シーズンのまとめへ" : "次の週へ", () => {
    if (s.yearEnd) app.go("yearEnd");
    else { app.S.flow = null; app.go("home"); }
  })));
  if (s.achievements?.length && !flow.achToastShown) {
    flow.achToastShown = true;
    showAchievementToasts(s.achievements, { fast });
  }
  return { title: "週のまとめ", sub: weekLabel(s.year, s.week), body };
}

// ---------------------------------------------------------------- シーズンのまとめ

export function yearEndScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const flow = app.S.flow;
  const y = flow.summary.yearEnd;
  const body = [];
  const season = y.season;
  if (y.achievements?.length && !flow.yearEndAchToastShown) {
    flow.yearEndAchToastShown = true;
    showAchievementToasts(y.achievements, { fast: app.S.settings.speed === "fast" });
  }

  if (y.heroTitles.length) {
    body.push(h("div", { class: "banner title-banner" },
      h("strong", {}, "表彰"),
      h("div", { class: "title-badges" }, y.heroTitles.map((name) =>
        h("span", { class: "title-badge" }, titleIcon(name, 20, { teamId: p.teamId }), h("span", {}, name))))));
  }
  for (const n of y.news) {
    const face = newsFace(G, p, n, y.year, weeksPerYear(CONFIG) - 1);
    const cls = (n.type === "danger" ? "banner red" : "banner") + " small" + (face ? " banner-avatar" : "");
    const msg = [`${NEWS_ICON[n.type] || "📣"} `, linkPlayerNames(n.text, G, { contextPlayers: [p] })];
    body.push(face
      ? h("div", { class: cls }, face, h("div", {}, msg))
      : h("div", { class: cls }, msg));
  }

  // 自分の成績と、年齢による衰え
  const loss = Object.entries(y.decline || {});
  body.push(h("section", { class: "card info-grid" },
    h("div", {}, h("span", { class: "muted small" }, `⚾ ${y.year}年目 一軍`), h("div", {}, season ? shortLine(season.s) : "—"),
      p.twoWay && season?.s2 && season.s2.g > 0 ? h("div", { class: "muted small" }, shortLine(season.s2)) : null),
    h("div", {}, h("span", { class: "muted small" }, "🏟️ 二軍"), h("div", {}, season ? shortLine(season.fs) : "—"),
      p.twoWay && season?.fs2 && season.fs2.g > 0 ? h("div", { class: "muted small" }, shortLine(season.fs2)) : null),
    loss.length ? h("div", { class: "small", style: "grid-column:1/-1" }, "📉 衰え：", loss.map(([k, v]) => {
      const txt = (p.role === "p" || p.twoWay) && k === "velocity"
        ? `${abilityName(k)} ${Math.round(velocityDeltaKmh(v) * 10) / 10}km/h`
        : (p.role === "p" || p.twoWay) && k === "breaking"
          ? `${abilityName(k)} 低下`
          : `${abilityName(k)} ${Math.round(v * 10) / 10}`;
      return h("span", { class: "down", style: "margin-right:8px" }, txt);
    })) : null));

  // 引退・ポスティングの決断
  const decision = !!(y.retire || y.posting);
  if (G.retired) {
    body.unshift(h("div", { class: "banner red" }, h("strong", {}, `${G.retirement.age}歳のシーズンが終わった。`), h("br"), G.retirement.reason));
  } else if (y.retire && y.retire.type === "offer") {
    body.push(h("section", { class: "card" },
      h("h2", {}, "🧢 引退を勧められた"),
      h("p", { class: "small" }, `${y.seasonAge}歳。${y.retire.reason}。現役を続けるか、ここでユニフォームを脱ぐか。`),
      h("div", { class: "btn-row" },
        button("引退する", () => { chooseRetire(G, "自ら引退を決めた", y.seasonAge); app.save().then(() => app.go("album", { mode: "retire", page: 0 })); }, "btn small secondary"),
        button("現役を続ける", () => { y.retire = null; app.refresh(); }, "btn small"))));
  } else if (y.posting && !heroOf(G).life.postingAsked) {
    const pres = presidentOf(p.teamId);
    const fast = app.S.settings.speed === "fast";
    body.push(h("section", { class: "card" },
      h("h2", {}, "✈️ メジャー挑戦"),
      sceneView({
        sceneId: "officeRoom",
        time: "day",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: "normal" } },
          { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
        ],
        fast,
        compact: true,
      }),
      talk({
        face: personFace("president", { seed: pres.seed, teamId: p.teamId, expression: "normal", size: 48 }),
        name: pres.label,
        lines: ["「海の向こうで勝負したいという話を聞いた。本気でポスティングを申し出るかね？」"],
        fast,
        compact: true,
      }),
      h("div", { class: "btn-row", style: "margin-top:8px" },
        button("今はやめておく", () => { y.posting = false; app.refresh(); }, "btn small secondary"),
        button("申し出る", async () => {
          heroOf(G).life.postingAsked = true;
          y.posting = false;
          await app.save();
          await new Promise((resolve) => {
            const ov = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
              h("div", { class: "dialog" },
                sceneView({
                  sceneId: "officeRoom",
                  time: "day",
                  teamId: p.teamId,
                  people: [
                    { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: "smile" } },
                    { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
                  ],
                  fast,
                  compact: true,
                }),
                talk({
                  face: personFace("president", { seed: pres.seed, teamId: p.teamId, expression: "smile", size: 48 }),
                  name: pres.label,
                  lines: [
                    "「気持ちはよくわかった。これまでの功績もある、球団としても前向きに考えよう」",
                    "……メジャー挑戦のつづきは、第3弾をお楽しみに！",
                  ],
                  fast: true,
                  compact: true,
                }),
                button("OK", () => { ov.remove(); resolve(); })));
            document.body.append(ov);
          });
          app.refresh();
        }, "btn small"))));
  }

  // 最終順位・日本一・MVP・新人王
  const lg = CONFIG.teams[p.teamId].league;
  const awardNodes = [];
  if (y.awards) {
    const awName = (m) => (m.id != null && G.L?.players?.[m.id] ? peekName(m.id, m.name) : m.name);
    for (const m of y.awards.mvp) {
      awardNodes.push(h("span", { class: "title-badge" }, titleIcon("MVP", 18, { teamId: m.teamId }), h("span", {}, `MVP（${CONFIG.leagues[m.league].short}）`, awName(m))));
    }
    for (const m of y.awards.rookie) {
      awardNodes.push(h("span", { class: "title-badge" }, titleIcon("新人王", 18, { teamId: m.teamId }), h("span", {}, `新人王（${CONFIG.leagues[m.league].short}）`, awName(m))));
    }
    for (const m of y.awards.bestPitcher || []) {
      awardNodes.push(h("span", { class: "title-badge" }, titleIcon("最優秀投手賞", 18, { teamId: m.teamId }), h("span", {}, `最優秀投手賞（${CONFIG.leagues[m.league].short}）`, awName(m))));
    }
  }
  if (!decision && !G.retired) body.push(card(`🏁 ${leagueName(lg)} 最終順位`,
    y.standings && !decision && !G.retired ? h("table", { class: "table" },
      h("thead", {}, h("tr", {}, h("th", {}, "球団"), h("th", {}, "勝"), h("th", {}, "負"), h("th", {}, "分"))),
      h("tbody", {}, y.standings[lg].map((x, i) => h("tr", { class: x.teamId === p.teamId ? "me" : "" },
        h("td", {}, h("span", { class: "team-cell" }, h("span", { class: "rank-no" }, `${i + 1}`), mascotIcon(x.teamId, 24), h("span", {}, teamShort(x.teamId)))),
        h("td", {}, x.w), h("td", {}, x.l), h("td", {}, x.t))))) : null,
    y.seriesWinner !== null ? (() => {
      const mName = mascotName(y.seriesWinner);
      return h("p", { class: "small team-cell", style: "margin:6px 0 0" },
        mascotIcon(y.seriesWinner, 24, { pose: "cheer" }),
        h("span", {}, `👑 日本一：${team(y.seriesWinner)}${mName ? `（${mName}）` : ""}`));
    })() : null,
    awardNodes.length ? h("div", { class: "title-badges compact", style: "margin-top:6px" }, awardNodes) : null));

  const offerOpen = y.retire && y.retire.type === "offer" && !G.retired;
  body.push(h("div", { class: "sticky-cta" }, G.retired
    ? button("📷 アルバムをめくる", () => { app.S.flow = null; app.go("album", { mode: "retire", page: 0 }); })
    : button(`${G.L.year}年目へ（${p.age}歳）`, () => { app.S.flow = null; app.go("home"); }, "btn", { disabled: !!offerOpen })));
  return { title: "シーズン終了", sub: `${y.year}年目`, body };
}

/** 週の成績のうしろに添える一言（野手は OPS、投手はなし） */
function opsNote(l) {
  return isPitchStats(l) ? "" : `（OPS ${f3(lineOps(l))}）`;
}

// ---------------------------------------------------------------- 覚醒（暗転して数字が跳ね上がる）

export function awakenScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const flow = app.S.flow || {};
  const a = flow.summary?.awakening || [];
  const fast = app.S.settings.speed === "fast";
  const reduced = prefersReducedMotion();
  const timings = planAwakenStatRoll(a, { fast, reducedMotion: reduced });

  const timers = [];
  const intervals = [];
  let skipped = reduced;
  let sectionEl = null;

  const stopAllTimers = () => {
    while (timers.length) clearTimeout(timers.pop());
    while (intervals.length) clearInterval(intervals.pop());
  };

  const finalizers = [];
  const rows = a.map((c, i) => {
    const t = timings[i] || { startMs: 0, rollMs: 0, endMs: 0 };
    if (c.pitch) {
      const valEl = h("span", { class: "aw-num" + (reduced ? " done" : "") }, `${c.pitch} ${Math.round(c.lv)}`);
      const row = h("div", { class: "aw-row" + (reduced ? " is-shown" : " is-hidden") }, h("span", {}, "新球種"), valEl);
      const finalize = (playSound = false) => {
        row.classList.remove("is-hidden");
        row.classList.add("is-shown");
        valEl.classList.add("done");
        if (playSound) playSfx("coin");
      };
      finalizers.push(finalize);
      if (!reduced) {
        timers.push(setTimeout(() => {
          if (skipped || (sectionEl && !sectionEl.isConnected)) return;
          row.classList.remove("is-hidden");
          row.classList.add("is-shown");
          timers.push(setTimeout(() => {
            if (!skipped && (!sectionEl || sectionEl.isConnected)) finalize(true);
          }, t.rollMs));
        }, t.startMs));
      }
      return row;
    }

    if ((p.role === "p" || p.twoWay) && c.key === "breaking") {
      const rB = rank(c.before), rA = rank(c.after);
      const valEl = h("span", { class: "aw-num" + (reduced ? " done" : "") }, rA !== rB ? rA : `${rA} ↑`);
      const row = h("div", { class: "aw-row" + (reduced ? " is-shown" : " is-hidden") },
        h("span", {}, c.name),
        h("span", {}, rA !== rB ? [h("span", { class: "aw-before" }, `${rB} →`), valEl] : valEl));
      const finalize = (playSound = false) => {
        row.classList.remove("is-hidden");
        row.classList.add("is-shown");
        valEl.classList.add("done");
        if (playSound) playSfx("coin");
      };
      finalizers.push(finalize);
      if (!reduced) {
        timers.push(setTimeout(() => {
          if (skipped || (sectionEl && !sectionEl.isConnected)) return;
          row.classList.remove("is-hidden");
          row.classList.add("is-shown");
          timers.push(setTimeout(() => {
            if (!skipped && (!sectionEl || sectionEl.isConnected)) finalize(true);
          }, t.rollMs));
        }, t.startMs));
      }
      return row;
    }

    const isVel = (p.role === "p" || p.twoWay) && c.key === "velocity";
    const from = isVel ? velocityKmh(c.before) : Math.floor(c.before);
    const to = isVel ? velocityKmh(c.after) : Math.floor(c.after);
    const fmt = (v) => (isVel ? `${v}km/h` : String(v));
    const num = h("span", { class: "aw-num" + (reduced ? " done" : "") }, fmt(reduced ? to : from));
    const row = h("div", { class: "aw-row" + (reduced ? " is-shown" : " is-hidden") },
      h("span", {}, c.name),
      h("span", {}, h("span", { class: "aw-before" }, `${fmt(from)} →`), num));

    const finalize = (playSound = false) => {
      row.classList.remove("is-hidden");
      row.classList.add("is-shown");
      num.textContent = fmt(to);
      num.classList.add("done");
      if (playSound) playSfx("coin");
    };
    finalizers.push(finalize);

    if (!reduced) {
      timers.push(setTimeout(() => {
        if (skipped || (sectionEl && !sectionEl.isConnected)) return;
        row.classList.remove("is-hidden");
        row.classList.add("is-shown");
        if (from >= to) {
          finalize(true);
          return;
        }
        const totalDiff = to - from;
        const stepCount = Math.max(1, Math.min(totalDiff, Math.floor(t.rollMs / 40)));
        const stepMs = Math.max(20, Math.floor(t.rollMs / stepCount));
        let step = 0;
        const iv = setInterval(() => {
          if (skipped || (sectionEl && !sectionEl.isConnected)) {
            clearInterval(iv);
            return;
          }
          step++;
          const cur = step >= stepCount ? to : from + Math.round((totalDiff * step) / stepCount);
          num.textContent = fmt(cur);
          if (step >= stepCount) {
            clearInterval(iv);
            finalize(true);
          }
        }, stepMs);
        intervals.push(iv);
      }, t.startMs));
    }
    return row;
  });

  const finishRollNow = () => {
    if (skipped) return;
    skipped = true;
    stopAllTimers();
    for (const fn of finalizers) fn(false);
  };

  // enterAwaken を経ずに直接 app.go("awaken") された場合のフォールバック
  if (!flow.awakenIntroDone && !flow.awakenIntroPending && typeof document !== "undefined" && document.body) {
    flow.awakenIntroPending = true;
    const ov = createAwakenIntroOverlay({
      fast,
      reducedMotion: reduced,
      onPhase: (phase) => {
        if (phase === "burst") playSfx("clash");
        else if (phase === "title") playSfx(reduced ? "coin" : "homerun");
      },
      onDone: () => {
        flow.awakenIntroPending = false;
        flow.awakenIntroDone = true;
      },
      onCancel: () => {
        flow.awakenIntroPending = false;
      },
    });
    if (ov) document.body.append(ov);
    else {
      flow.awakenIntroPending = false;
      flow.awakenIntroDone = true;
    }
  }

  sectionEl = h("section", { class: "awaken", onclick: finishRollNow },
    heroPose(p, "awaken", { expression: "smile", size: 168 }),
    h("p", { class: "aw-line", style: reduced ? "" : "animation-delay:0.1s" }, "……"),
    h("p", { class: "aw-line big", style: reduced ? "" : `animation-delay:${fast ? 0.1 : 0.25}s` }, "何かが、目覚めた。"),
    rows);

  const next = button("週のまとめへ", () => {
    stopAllTimers();
    app.go("summary");
  });
  return {
    title: "覚醒",
    sub: weekLabel(G.L.year, G.week - 1 < 0 ? 0 : G.week - 1),
    body: [
      sectionEl,
      h("div", { class: "sticky-cta" }, next),
    ],
  };
}
