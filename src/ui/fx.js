// 試合の大一番・決定的瞬間の演出（揺れ・白フラッシュ・にらみ合いカットイン）
// 計算ロジック（src/core/）には触れず、画面情報から演出の有無と DOM 表示だけを担当する
import { CONFIG } from "../core/config.js";
import { seasonDays } from "../core/league/schedule.js";
import { intlTeamById } from "../core/hero/intl.js";
import { avatarSvg } from "./avatar.js";

export const FX_TIMING = {
  shakeMs: 450,
  flashNormalMs: 450,
  flashFastMs: 200,
  flashSubtleNormalMs: 320,
  flashSubtleFastMs: 160,
  clashNormalMs: 1350,
  practiceCutinMs: 1150,
};

const shakeTimers = new WeakMap();
let activeClashCleanup = null;

function escHtml(x) {
  return String(x ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);
}

function stableHashId(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100000;
}

/** OS/端末の「視差効果を減らす」設定が有効か（Node 等では false） */
export function prefersReducedMotion(win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.matchMedia !== "function") return false;
  try {
    return !!win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** 主人公が打席でサヨナラを決めたか（相手サヨナラ打は対象外） */
export function isWalkoffPa(info) {
  if (!info || info.pitching || info.top) return false;
  const after = info.after;
  if (!after || !Array.isArray(after.score)) return false;
  if (Number(info.inning) < 9) return false;
  const afterHomeWin = after.score[1] > after.score[0];
  const beforeNotAhead = !Array.isArray(info.score) || info.score[1] <= info.score[0];
  return afterHomeWin && beforeNotAhead;
}

/** 勝利が決まった最後の打席か（野手はサヨナラ、投手は9回以降リードで3アウト目） */
export function isGameEndingWinPa(info) {
  if (!info || !info.after || !Array.isArray(info.after.score)) return false;
  if (!info.pitching) return isWalkoffPa(info);
  const my = info.my;
  if (my !== 0 && my !== 1) return false;
  const closingHalf = (my === 1 && info.top) || (my === 0 && !info.top);
  if (!closingHalf || Number(info.inning) < 9) return false;
  if ((info.after.outs || 0) < 3) return false;
  return info.after.score[my] > info.after.score[1 - my];
}

/**
 * 今日の試合に勝てばリーグ優勝が決まる状態（マジック1）か判定する
 * 試合前すでに確定済み、または勝っても確定しない場合は false
 */
export function isClinchGame(L, myTeamId, oppTeamId = null, cfg = CONFIG) {
  if (!L || L.phase !== "regular" || !Array.isArray(L.teams)) return false;
  const totalDays = seasonDays(cfg);
  const rem = totalDays - (Number(L.day) || 0);
  if (rem <= 0) return false;

  const me = L.teams.find((t) => t.id === myTeamId);
  if (!me || !me.rec) return false;
  const rivals = L.teams.filter((t) => t.league === me.league && t.id !== myTeamId);
  if (!rivals.length) return false;

  const myPlayed = (me.rec.w || 0) + (me.rec.l || 0);
  const myDenomBefore = myPlayed + rem;
  const myMinBefore = myDenomBefore > 0 ? (me.rec.w || 0) / myDenomBefore : 0;

  let alreadyClinched = true;
  for (const r of rivals) {
    const played = (r.rec.w || 0) + (r.rec.l || 0);
    const denom = played + rem;
    const maxBefore = denom > 0 ? ((r.rec.w || 0) + rem) / denom : 1;
    if (myMinBefore <= maxBefore) {
      alreadyClinched = false;
      break;
    }
  }
  if (alreadyClinched) return false;

  const remAfter = rem - 1;
  const myDenomAfter = myPlayed + 1 + remAfter;
  const myMinAfter = myDenomAfter > 0 ? ((me.rec.w || 0) + 1) / myDenomAfter : 0;

  for (const r of rivals) {
    const played = (r.rec.w || 0) + (r.rec.l || 0);
    const maxWins = r.id === oppTeamId ? (r.rec.w || 0) + remAfter : (r.rec.w || 0) + rem;
    const denom = r.id === oppTeamId ? played + 1 + remAfter : played + rem;
    const otherMaxAfter = denom > 0 ? maxWins / denom : 1;
    if (myMinAfter <= otherMaxAfter) return false;
  }
  return true;
}

/**
 * 画面揺れ・白フラッシュを出す大一番か判定する
 * 対象：主人公の本塁打、サヨナラ、優勝が決まる打席（相手の本塁打は対象外）
 */
export function detectBigMoment(info, opts = {}) {
  const none = { trigger: false, reason: null, shake: false, flash: false, flashMs: 0, shakeMs: 0 };
  if (!info || !info.after) return none;

  let reason = null;
  if ((opts.clinchGame || opts.isPostseasonClinch) && isGameEndingWinPa(info)) {
    reason = "clinch";
  } else if (isWalkoffPa(info)) {
    reason = "walkoff";
  } else if (!info.pitching && info.after.ev === "HR") {
    reason = "homerun";
  }
  if (!reason) return none;

  if (opts.reducedMotion) {
    return { trigger: true, reason, shake: false, flash: false, flashMs: 0, shakeMs: 0 };
  }
  if (opts.fast) {
    return { trigger: true, reason, shake: false, flash: true, flashMs: FX_TIMING.flashFastMs, shakeMs: 0 };
  }
  return {
    trigger: true,
    reason,
    shake: true,
    flash: true,
    flashMs: FX_TIMING.flashNormalMs,
    shakeMs: FX_TIMING.shakeMs,
  };
}

/** 勝負どころ（得点圏に走者がいる7回以降、またはライバル対決）か判定する */
export function isBigMatchup(info) {
  if (!info) return false;
  if (info.rival) return true;
  const bases = info.bases;
  const scoringPos = Array.isArray(bases) && Boolean(bases[1] || bases[2]);
  return Number(info.inning) >= 7 && scoringPos;
}

/** 設定（fast ならカットインなし）を含めてカットインを出すか判定する */
export function shouldShowClash(info, opts = {}) {
  if (opts.fast) return false;
  return isBigMatchup(info);
}

/** おまかせ等の週のまとめで主人公（野手）が本塁打を打ったか（投手の被本塁打は除外） */
export function hasHeroSummaryHr(summary, hero) {
  if (!summary || !summary.perf || !hero || hero.role === "p") return false;
  for (const k of ["active", "farm", "ex", "post", "allStar"]) {
    const l = summary.perf[k];
    if (l && !("out" in l) && (l.hr || 0) > 0) return true;
  }
  return false;
}

/** 週のまとめ（おまかせモード）での控えめ白フラッシュ計画を返す（揺れは出さない） */
export function planSummaryHrFlash(summary, hero, opts = {}) {
  if (opts.gameMode !== "auto" || opts.reducedMotion || !hasHeroSummaryHr(summary, hero)) {
    return { flash: false, subtle: true, flashMs: 0 };
  }
  return {
    flash: true,
    subtle: true,
    flashMs: opts.fast ? FX_TIMING.flashSubtleFastMs : FX_TIMING.flashSubtleNormalMs,
  };
}

/** 対戦相手（投手または打者）の選手オブジェクトを探索する */
export function findOpponentPlayer(G, info) {
  const ctx = G?.ws?.session?.ctx;
  if (ctx) {
    const directOpp = info?.pitching ? ctx.batter : ctx.pitcher;
    if (directOpp) return directOpp;
  }

  const oppName = info?.pitching ? info?.opp?.name : info?.pitcher?.name;
  const oppTeamId = Array.isArray(info?.teams) && (info.my === 0 || info.my === 1)
    ? info.teams[1 - info.my]
    : 0;
  const wantRole = info?.pitching ? "f" : "p";

  const players = G?.L?.players;
  const team = G?.L?.teams?.[oppTeamId];
  if (players && team && Array.isArray(team.players) && oppName) {
    for (const id of team.players) {
      const cand = players[id];
      if (cand && cand.name === oppName && cand.role === wantRole) return cand;
    }
    for (const id of team.players) {
      const cand = players[id];
      if (cand && cand.name === oppName) return cand;
    }
  }
  if (players && oppName) {
    for (const cand of Object.values(players)) {
      if (cand && cand.name === oppName && cand.role === wantRole) return cand;
    }
  }
  const intlOpp = G?.ws?.intl?.currentOppPlayers;
  if (Array.isArray(intlOpp) && oppName) {
    const found = intlOpp.find((cand) => cand && cand.name === oppName && cand.role === wantRole)
      || intlOpp.find((cand) => cand && cand.name === oppName);
    if (found) return found;
  }
  return {
    id: stableHashId(`${oppTeamId}:${wantRole}:${oppName || "opp"}`),
    teamId: oppTeamId,
    name: oppName || (info?.pitching ? "相手打者" : "相手投手"),
    role: wantRole,
  };
}

/** にらみ合いカットインの HTML マークアップを返す（SVG に球団名を含めない） */
export function renderClashMarkup({ hero, opponent, info }) {
  const oppTeamId = Array.isArray(info?.teams) && (info.my === 0 || info.my === 1)
    ? info.teams[1 - info.my]
    : (opponent?.teamId ?? 1);
  const myTeamId = Array.isArray(info?.teams) && (info.my === 0 || info.my === 1)
    ? info.teams[info.my]
    : (hero?.teamId ?? 0);
  const oppTeam = CONFIG.teams[oppTeamId] || intlTeamById(oppTeamId) || { color: "#991b1b", ink: "#ffffff" };
  const myTeam = CONFIG.teams[myTeamId] || intlTeamById(myTeamId) || { color: "#14324f", ink: "#ffffff" };

  const oppSvg = avatarSvg(opponent, { size: 52, expression: "serious", mark: "anger", blink: false });
  const heroSvg = avatarSvg(hero, { size: 52, expression: "serious", mark: "sparkle", blink: false });

  const oppTag = info?.rival ? "宿命のライバル" : (info?.pitching ? "勝負の打者" : "対決投手");
  const oppName = escHtml(opponent?.name || (info?.pitching ? info?.opp?.name : info?.pitcher?.name) || "相手選手");
  const oppSub = escHtml(info?.pitching ? (info?.opp?.line || (info?.order ? `${info.order}番` : "")) : (info?.pitcher?.type || ""));

  const heroTag = info?.rival ? "宿命の対決" : (info?.pitching ? "ピンチを断つ" : "勝負の打席");
  const heroName = escHtml(hero?.name || info?.batter || "主人公");
  const inningText = info?.inning ? `${info.inning}回${info.top ? "表" : "裏"}` : "";
  const heroSub = escHtml(inningText || (info?.pitching ? "マウンド" : `${info?.order || ""}番`));

  const topBanner = escHtml(info?.rival ? "⚔️ 宿命の対決" : `🔥 勝負どころ${inningText ? `・${inningText}` : ""}`);

  return `<div class="fx-clash-banner">${topBanner}</div>
<div class="fx-clash-stage">
  <div class="fx-clash-panel fx-clash-left anim-clash-left" style="background:${oppTeam.color};color:${oppTeam.ink}">
    <div class="fx-clash-avatar">${oppSvg}</div>
    <div class="fx-clash-meta">
      <div class="fx-clash-tag">${oppTag}</div>
      <div class="fx-clash-name">${oppName}</div>
      ${oppSub ? `<div class="fx-clash-sub">${oppSub}</div>` : ""}
    </div>
  </div>
  <div class="fx-clash-vs" aria-hidden="true">⚡VS</div>
  <div class="fx-clash-panel fx-clash-right anim-clash-right" style="background:${myTeam.color};color:${myTeam.ink}">
    <div class="fx-clash-avatar">${heroSvg}</div>
    <div class="fx-clash-meta">
      <div class="fx-clash-tag">${heroTag}</div>
      <div class="fx-clash-name">${heroName}</div>
      ${heroSub ? `<div class="fx-clash-sub">${heroSub}</div>` : ""}
    </div>
  </div>
</div>
<div class="fx-clash-hint">タップで飛ばす</div>`;
}

/** 週の練習で発生したカットイン一覧（大成功・ひらめき・伝授）を集める */
export function collectPracticeCutins(rep, G = null) {
  if (!rep) return [];
  const items = [];
  if (rep.great) {
    items.push({
      kind: "great",
      title: "大成功！",
      sub: "練習の伸びが3倍！",
      tone: "gold",
      player: null,
    });
  }
  const learned = (rep.skillEvents || []).filter((e) => e.type !== "cue");
  if (learned.length) {
    items.push({
      kind: "insight",
      title: "ひらめいた！",
      sub: learned.map((e) => e.text).join(" / "),
      tone: "insight",
      player: null,
    });
  }
  if (rep.taught) {
    const player = (rep.taught.fromId != null && G?.L?.players?.[rep.taught.fromId]) || null;
    items.push({
      kind: "teach",
      title: `${rep.taught.fromName}から伝授された！`,
      sub: rep.taught.text,
      tone: "teach",
      player,
    });
  }
  return items;
}

/** 設定（fast ならカットインなし）を含めて練習カットインを出すか判定する */
export function shouldShowPracticeCutin(rep, opts = {}) {
  if (opts.fast) return false;
  return collectPracticeCutins(rep, opts.G).length > 0;
}

/** 練習カットイン1枚分の HTML マークアップを返す（SVG に球団名を含めない） */
export function renderPracticeCutinMarkup(item) {
  const tone = item?.tone === "gold" || item?.tone === "insight" || item?.tone === "teach" ? item.tone : "gold";
  const faceHtml = item?.player
    ? `<div class="fx-practice-avatar">${avatarSvg(item.player, { size: 60, expression: "smile", mark: "sparkle", blink: false })}</div>`
    : "";
  const titleHtml = `<div class="fx-practice-title">${escHtml(item?.title || "")}</div>`;
  const subHtml = item?.sub ? `<div class="fx-practice-sub">${escHtml(item.sub)}</div>` : "";
  return `<div class="fx-practice-card is-${tone}">
  ${faceHtml}
  ${titleHtml}
  ${subHtml}
</div>
<div class="fx-clash-hint">タップで飛ばす</div>`;
}

// ---------------------------------------------------------------- DOM 演出

/** 対象要素を揺らす（reducedMotion 時は何もしない） */
export function cardShake(target, opts = {}) {
  if (!target || opts.reducedMotion || prefersReducedMotion()) return false;
  const durationMs = opts.durationMs ?? FX_TIMING.shakeMs;
  const prev = shakeTimers.get(target);
  if (prev) clearTimeout(prev);

  target.classList.remove("anim-card-shake");
  void target.offsetWidth;
  target.classList.add("anim-card-shake");

  const clear = () => {
    target.classList.remove("anim-card-shake");
    const t = shakeTimers.get(target);
    if (t) {
      clearTimeout(t);
      shakeTimers.delete(target);
    }
  };
  target.addEventListener("animationend", clear, { once: true });
  shakeTimers.set(target, setTimeout(clear, durationMs + 80));
  return true;
}

/** 対象要素に白フラッシュを重ねる（reducedMotion 時は何もしない） */
export function whiteFlash(target, opts = {}) {
  if (!target || opts.reducedMotion || prefersReducedMotion()) return false;
  const doc = target.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return false;

  const subtle = !!opts.subtle;
  const fast = !!opts.fast;
  const durationMs = opts.durationMs ?? (subtle
    ? (fast ? FX_TIMING.flashSubtleFastMs : FX_TIMING.flashSubtleNormalMs)
    : (fast ? FX_TIMING.flashFastMs : FX_TIMING.flashNormalMs));

  target.classList.add("fx-flash-host");
  for (const old of target.querySelectorAll(":scope > .fx-flash-overlay")) old.remove();

  const overlay = doc.createElement("div");
  overlay.className = "fx-flash-overlay anim-white-flash" + (subtle ? " is-subtle" : "");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.setProperty("--fx-flash-ms", `${durationMs}ms`);
  target.append(overlay);

  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    clearTimeout(timer);
    overlay.remove();
  };
  overlay.addEventListener("animationend", cleanup, { once: true });
  const timer = setTimeout(cleanup, durationMs + 80);
  return true;
}

/** アクティブなカットインを即座に片付ける（onDone は呼ばない） */
export function dismissActiveClash() {
  if (typeof activeClashCleanup === "function") {
    const fn = activeClashCleanup;
    activeClashCleanup = null;
    fn();
  }
}

/** にらみ合いカットイン要素を作って返す（自動消滅・タップで飛ばせる） */
export function createClashOverlay({ hero, opponent, info, durationMs, reducedMotion = false, onDone }) {
  dismissActiveClash();
  const doc = typeof document !== "undefined" ? document : null;
  if (!doc) return null;

  const ms = durationMs ?? (reducedMotion ? 1000 : FX_TIMING.clashNormalMs);
  const ov = doc.createElement("div");
  ov.className = "fx-clash-overlay";
  ov.setAttribute("role", "button");
  ov.setAttribute("tabindex", "0");
  ov.setAttribute("aria-label", "勝負どころの演出。タップで飛ばす");
  ov.style.setProperty("--fx-clash-ms", `${ms}ms`);
  ov.innerHTML = renderClashMarkup({ hero, opponent, info });

  let finished = false;
  const cleanupOnly = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    doc.removeEventListener("keydown", onKey);
    ov.remove();
    if (activeClashCleanup === cleanupOnly) activeClashCleanup = null;
  };
  const finish = () => {
    if (finished) return;
    cleanupOnly();
    if (typeof onDone === "function") onDone();
  };
  const onKey = (e) => {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      finish();
    }
  };

  activeClashCleanup = cleanupOnly;
  ov.addEventListener("click", finish);
  doc.addEventListener("keydown", onKey);
  const timer = setTimeout(finish, ms + 50);
  return ov;
}

/** 練習の短いカットインオーバーレイを作って返す（複数あるときは順に再生・タップで飛ばせる） */
export function createPracticeCutinOverlay(items, opts = {}) {
  dismissActiveClash();
  if (!Array.isArray(items) || !items.length) return null;
  const doc = typeof document !== "undefined" ? document : null;
  if (!doc) return null;

  const ms = opts.durationMs ?? (opts.reducedMotion ? 900 : FX_TIMING.practiceCutinMs);
  const ov = doc.createElement("div");
  ov.className = "fx-practice-overlay";
  ov.setAttribute("role", "button");
  ov.setAttribute("tabindex", "0");
  ov.setAttribute("aria-label", "練習の演出。タップで飛ばす");
  ov.style.setProperty("--fx-practice-ms", `${ms}ms`);

  let index = 0;
  let timer = null;
  let finished = false;

  const cleanupOnly = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    doc.removeEventListener("keydown", onKey);
    ov.remove();
    if (activeClashCleanup === cleanupOnly) activeClashCleanup = null;
  };
  const finishAll = () => {
    if (finished) return;
    cleanupOnly();
    if (typeof opts.onDone === "function") opts.onDone();
  };
  const show = (i) => {
    if (finished) return;
    if (i >= items.length) {
      finishAll();
      return;
    }
    index = i;
    clearTimeout(timer);
    ov.innerHTML = renderPracticeCutinMarkup(items[i]);
    if (typeof opts.onItem === "function") opts.onItem(items[i]);
    timer = setTimeout(() => show(index + 1), ms + 50);
  };
  const advance = () => {
    if (finished) return;
    show(index + 1);
  };
  const onKey = (e) => {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.key === "Escape") finishAll();
      else advance();
    }
  };

  activeClashCleanup = cleanupOnly;
  ov.addEventListener("click", advance);
  doc.addEventListener("keydown", onKey);
  show(0);
  return ov;
}
