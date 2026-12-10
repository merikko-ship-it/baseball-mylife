// 選手カード（ボトムシート）と選手名の長押し（PCクリック・右クリック）委譲
import { h, button } from "./dom.js";
import { prefersReducedMotion } from "./fx.js";
import { CONFIG } from "../core/config.js";
import { abil, abilityName, rank, team, mascotIcon, avg, ops, f3, eraText, forteBadge } from "./format.js";
import { avatar } from "./avatar.js";
import { pitchChart, formatVelocity } from "./pitchView.js";
import { skillList, tendencyList } from "../core/league/skills.js";
import { skillChip, tendencyChip } from "./skillview.js";
import { addStats, blankBatting, blankPitching, batStatsOf, pitStatsOf } from "../core/league/stats.js";
import { fitPitches } from "../core/league/pitches.js";
import { teamDepthChart, pitcherRoleOf } from "../core/league/lineup.js";
import { statusLabel } from "../core/hero/trust.js";
import { interviewCharacter } from "../core/hero/interview.js";
import { familyName } from "../core/names.js";

export const PEEK_HOLD_MS = 450;
export const PEEK_MOVE_PX = 10;
export const CLICK_SUPPRESS_MS = 450;

const POS_SHORT = {
  "捕手": "捕",
  "一塁手": "一",
  "二塁手": "二",
  "三塁手": "三",
  "遊撃手": "遊",
  "左翼手": "左",
  "中堅手": "中",
  "右翼手": "右",
  "外野手": "外",
  "指名打者": "指",
  "投手": "投",
};

const TAB_SCREENS = ["home", "stats", "news", "settings"];
const GRID_NAME = { control: "制球" };
const INTERACTIVE_TAGS = new Set(["BUTTON", "A", "SUMMARY", "INPUT", "SELECT", "TEXTAREA", "LABEL"]);

let activePeekClose = null;
let suppressClickUntil = 0;
const boundDocs = new WeakSet();

/** 守備位置の1文字略称 */
export function posShort(pos) {
  return POS_SHORT[pos] || String(pos || "").slice(0, 1);
}

/** 投打の表記（例：右投右打・左投両打） */
export function handLabel(p) {
  const t = p?.throws === "L" ? "左投" : "右投";
  const b = p?.bats === "L" ? "左打" : p?.bats === "S" ? "両打" : "右打";
  return `${t}${b}`;
}

/** ID から選手を探す（国際大会の対戦国選手も含む） */
export function findPlayerById(G, pid) {
  if (pid == null || pid === "") return null;
  const key = String(pid);
  const players = G?.L?.players;
  if (players) {
    if (players[pid]) return players[pid];
    if (players[key]) return players[key];
  }
  const intlOpp = G?.ws?.intl?.currentOppPlayers;
  if (Array.isArray(intlOpp)) {
    const found = intlOpp.find((x) => x && String(x.id) === key);
    if (found) return found;
  }
  return null;
}

/** 名前（フルネームまたは苗字）と球団IDから選手IDを逆引きする（新聞の中面など） */
export function findPlayerIdByName(L, name, teamId = null) {
  if (!L?.players || !name) return null;
  const raw = String(name).trim();
  if (!raw) return null;
  const list = Object.values(L.players);
  if (teamId != null) {
    const exactTeam = list.find((p) => p && p.teamId === teamId && p.name === raw);
    if (exactTeam) return exactTeam.id;
    const famTeam = list.find((p) => p && p.teamId === teamId && familyName(p) === raw);
    if (famTeam) return famTeam.id;
  }
  const exact = list.find((p) => p && p.name === raw);
  if (exact) return exact.id;
  const fam = list.find((p) => p && familyName(p) === raw);
  return fam ? fam.id : null;
}

/** 一軍通算成績（シーズン中は今季分を足し、オフの加算済みフェーズでは二重に足さない） */
export function careerStatsOf(L, p, roleOverride = null) {
  const pit = roleOverride ? roleOverride === "p" : p?.role === "p";
  const blank = pit ? blankPitching : blankBatting;
  const getter = pit ? pitStatsOf : batStatsOf;
  const c = roleOverride ? getter(p, "c") : p?.c;
  const s = roleOverride ? getter(p, "s") : p?.s;
  const base = c ? structuredClone(c) : blank();
  if (!s) return base;
  if (L?.phase === "regular") return addStats(base, s);
  return base;
}

/** 長押しで選手カードが開く span を作る（id がなければ文字列のまま返す） */
export function peekName(id, text, extraProps = {}) {
  if (id == null || id === "") return text;
  const cls = ["peek-name", extraProps.class].filter(Boolean).join(" ");
  return h("span", { ...extraProps, class: cls, "data-pid": String(id) }, text);
}

const regexEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let fullRegexCache = { league: null, count: -1, map: null, regex: null };

function fullNameMatcher(L) {
  if (!L?.players) return null;
  const players = Object.values(L.players);
  if (fullRegexCache.league === L && fullRegexCache.count === players.length) {
    return fullRegexCache;
  }
  const map = new Map();
  for (const p of players) {
    if (!p || !p.name || p.name.length < 2) continue;
    if (!map.has(p.name)) map.set(p.name, p.id);
  }
  const names = [...map.keys()].sort((a, b) => b.length - a.length);
  const regex = names.length ? new RegExp(names.map(regexEsc).join("|"), "g") : null;
  fullRegexCache = { league: L, count: players.length, map, regex };
  return fullRegexCache;
}

/**
 * 文章の中の選手名（フルネーム、および contextPlayers の苗字）を peekName へ変換する
 * @param {string} text
 * @param {object} G
 * @param {object} opts { contextPlayers?: object[] }
 */
export function linkPlayerNames(text, G, opts = {}) {
  if (typeof text !== "string" || !text || !G?.L?.players) return text;
  const matcher = fullNameMatcher(G.L);
  const nameToId = new Map(matcher ? matcher.map : []);
  const ctx = Array.isArray(opts.contextPlayers) ? opts.contextPlayers : [];
  for (const p of ctx) {
    if (!p || p.id == null || !p.name) continue;
    if (p.name.length >= 2) nameToId.set(p.name, p.id);
    const fam = familyName(p);
    if (fam && fam.length >= 2 && !nameToId.has(fam)) {
      nameToId.set(fam, p.id);
    }
  }
  if (!nameToId.size) return text;
  let regex = matcher?.regex;
  if (ctx.length) {
    const keys = [...nameToId.keys()].sort((a, b) => b.length - a.length);
    regex = new RegExp(keys.map(regexEsc).join("|"), "g");
  }
  if (!regex) return text;
  regex.lastIndex = 0;

  const out = [];
  let last = 0;
  let matched = false;
  let m;
  while ((m = regex.exec(text)) !== null) {
    matched = true;
    if (m.index > last) out.push(text.slice(last, m.index));
    const hit = m[0];
    out.push(peekName(nameToId.get(hit), hit));
    last = m.index + hit.length;
  }
  if (!matched) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function peekAbilityGrid(p) {
  if (p.twoWay) {
    const fGrid = h("div", { class: "abilities" }, CONFIG.ability.keys.map((k) => {
      const r = rank(p.ab[k]);
      return h("div", { class: "ability" },
        h("span", { class: "name-wrap" }, h("span", { class: "name" }, abilityName(k)), forteBadge(p, k)),
        h("span", { class: `rank rank-${r}` }, r),
        h("span", { class: "num" }, abil(p.ab[k])));
    }));
    const pKeys = ["velocity", "control", "stamina"];
    const pGrid = h("div", { class: "abilities abilities-pitcher" }, pKeys.map((k) => {
      const nameWrap = h("span", { class: "name-wrap" }, h("span", { class: "name" }, GRID_NAME[k] || abilityName(k)), forteBadge(p, k));
      if (k === "velocity") {
        return h("div", { class: "ability" },
          nameWrap,
          h("span", { class: "num kmh" }, formatVelocity(p.ab[k])));
      }
      const r = rank(p.ab[k]);
      return h("div", { class: "ability" },
        nameWrap,
        h("span", { class: `rank rank-${r}` }, r),
        h("span", { class: "num" }, abil(p.ab[k])));
    }));
    const pForChart = Array.isArray(p.pitches) ? p : fitPitches({ ...p, pitches: undefined });
    const brRank = rank(p.ab.breaking);
    return [
      fGrid,
      h("div", { class: "pitch-chart-section" }, pGrid),
      h("div", { class: "pitch-chart-section" },
        h("div", { class: "peek-sec-title", style: "margin-bottom:4px" },
          h("span", {}, "変化球"),
          h("span", { class: `rank rank-mini rank-${brRank}` }, brRank),
          forteBadge(p, "breaking")),
        pitchChart(pForChart)),
    ];
  }
  if (p.role === "p") {
    const keys = ["velocity", "control", "stamina", "mental"];
    const grid = h("div", { class: "abilities abilities-pitcher" }, keys.map((k) => {
      const nameWrap = h("span", { class: "name-wrap" }, h("span", { class: "name" }, GRID_NAME[k] || abilityName(k)), forteBadge(p, k));
      if (k === "velocity") {
        return h("div", { class: "ability" },
          nameWrap,
          h("span", { class: "num kmh" }, formatVelocity(p.ab[k])));
      }
      const r = rank(p.ab[k]);
      return h("div", { class: "ability" },
        nameWrap,
        h("span", { class: `rank rank-${r}` }, r),
        h("span", { class: "num" }, abil(p.ab[k])));
    }));
    const pForChart = Array.isArray(p.pitches) ? p : fitPitches({ ...p, pitches: undefined });
    const brRank = rank(p.ab.breaking);
    return [
      grid,
      h("div", { class: "pitch-chart-section" },
        h("div", { class: "peek-sec-title", style: "margin-bottom:4px" },
          h("span", {}, "変化球"),
          h("span", { class: `rank rank-mini rank-${brRank}` }, brRank),
          forteBadge(p, "breaking")),
        pitchChart(pForChart)),
    ];
  }
  return h("div", { class: "abilities" }, CONFIG.ability.keys.map((k) => {
    const r = rank(p.ab[k]);
    return h("div", { class: "ability" },
      h("span", { class: "name-wrap" }, h("span", { class: "name" }, abilityName(k)), forteBadge(p, k)),
      h("span", { class: `rank rank-${r}` }, r),
      h("span", { class: "num" }, abil(p.ab[k])));
  }));
}

function peekSingleStatsTable(p, L, pit) {
  const blank = pit ? blankPitching : blankBatting;
  const getter = pit ? pitStatsOf : batStatsOf;
  const s = (p.twoWay ? getter(p, "s") : p.s) || blank();
  const fs = (p.twoWay ? getter(p, "fs") : p.fs) || blank();
  const ps = (p.twoWay ? getter(p, "ps") : p.ps) || blank();
  const total = careerStatsOf(L, p, p.twoWay ? (pit ? "p" : "f") : null);
  const rows = [
    ["一軍", s],
    ["二軍", fs],
    ...(pit ? (ps.g ? [["PS", ps]] : []) : (ps.pa ? [["PS", ps]] : [])),
    ["通算", total, true],
  ];
  if (pit) {
    const head = ["", "登", "勝", "敗", "S", "H", "回", "防御", "三振"];
    return h("div", { class: "table-scroll" }, h("table", { class: "table peek-stats-table" },
      h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
      h("tbody", {}, rows.map(([label, r, me]) => h("tr", { class: me ? "me" : "" },
        h("td", {}, label),
        h("td", {}, r.g || 0),
        h("td", {}, r.w || 0),
        h("td", {}, r.l || 0),
        h("td", {}, r.sv || 0),
        h("td", {}, r.hld || 0),
        h("td", {}, Math.floor((r.out || 0) / 3)),
        h("td", {}, eraText(r)),
        h("td", {}, r.so || 0))))));
  }
  const head = ["", "試", "打率", "本", "点", "安", "盗", "OPS"];
  return h("div", { class: "table-scroll" }, h("table", { class: "table peek-stats-table" },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map(([label, r, me]) => h("tr", { class: me ? "me" : "" },
      h("td", {}, label),
      h("td", {}, r.g || 0),
      h("td", {}, r.pa ? f3(avg(r)) : "—"),
      h("td", {}, r.hr || 0),
      h("td", {}, r.rbi || 0),
      h("td", {}, r.h || 0),
      h("td", {}, r.sb || 0),
      h("td", {}, r.pa ? f3(ops(r)) : "—"))))));
}

function peekStatsTable(p, L) {
  if (p.twoWay) {
    return [
      h("div", { class: "muted small", style: "margin:4px 0 2px" }, "打撃"),
      peekSingleStatsTable(p, L, false),
      h("div", { class: "muted small", style: "margin:8px 0 2px" }, "投手"),
      peekSingleStatsTable(p, L, true),
    ];
  }
  return peekSingleStatsTable(p, L, p.role === "p");
}

function summarizeTitles(titles) {
  if (!Array.isArray(titles) || !titles.length) return "";
  const m = {};
  for (const t of titles) {
    const k = t.name;
    m[k] = (m[k] || 0) + 1;
  }
  return Object.entries(m).map(([k, n]) => (n > 1 ? `${k}×${n}` : k)).join("・");
}

/** 選手カードの中身（{ title, body }）を組み立てる */
export function renderPlayerCardContent(G, p) {
  const L = G?.L;
  const isInjured = !!(p.injured || p.life?.injury);
  let posText = p.pos || (p.role === "p" ? "投手" : "");
  if (p.twoWay) {
    posText = `${p.pos}／${p.role === "p" ? (p.subPos || CONFIG.outfieldPos || "外野手") : "投手"}`;
  } else if (p.role === "p") {
    const depth = L?.teams?.[p.teamId] && p.level === "active" ? teamDepthChart(L, p.teamId, { level: "active" }) : null;
    posText = `投手（${pitcherRoleOf(p, depth)}）`;
  }
  const levelText = p.hero
    ? `${statusLabel(p)}・${p.level === "active" ? "一軍" : "二軍"}`
    : p.level === "active" ? "一軍" : "二軍";
  const injName = p.life?.injury?.name ? `（${p.life.injury.name}）` : "";
  const ivChar = p.hero ? interviewCharacter(p, CONFIG) : null;
  const hero = G?.L?.players?.[G?.heroId];
  const isDisciple = !!(hero && !p.hero && hero.life?.disciple && hero.life.disciple.id === p.id);

  const title = h("div", { class: "peek-head" },
    avatar(p, {
      size: 56,
      condition: p.hero ? p.life?.condition : undefined,
      injured: isInjured,
      mark: isInjured ? "sweat" : null,
    }),
    h("div", { class: "peek-head-main" },
      h("div", { class: "peek-title-row" },
        h("span", { class: "peek-player-name" }, p.name),
        p.captain || p.life?.captain ? h("span", { class: "chip gold" }, "C") : null,
        p.number != null ? h("span", { class: "peek-num" }, `#${p.number}`) : null),
      h("div", { class: "peek-sub muted small" },
        mascotIcon(p.teamId, 18),
        h("span", {}, `${team(p.teamId)}・${posText}・${p.age}歳・${handLabel(p)}`)),
      h("div", { class: "peek-chips" },
        h("span", { class: p.level === "active" ? "chip" : "chip gray" }, levelText),
        isDisciple ? h("span", { class: "chip gold" }, `🎓 弟子（指導${hero.life.disciple.lessons || 0}回）`) : null,
        ivChar ? h("span", { class: "chip gold" }, `🎤 ${ivChar.name}`) : null,
        isInjured ? h("span", { class: "chip red" }, `🩹 ケガ中${injName}`) : null)));

  const skills = skillList(p);
  const tendencies = tendencyList(p);
  const titleStr = summarizeTitles(p.titles);

  const body = [
    h("div", { class: "peek-section" }, peekAbilityGrid(p)),
    h("div", { class: "peek-section" },
      h("div", { class: "peek-sec-title" }, "特殊能力"),
      skills.length
        ? h("div", { class: "sk-row peek-skills" }, skills.map(skillChip))
        : h("p", { class: "muted small", style: "margin:0" }, "なし"),
      tendencies.length
        ? h("div", { class: "sk-row td-row", style: "margin-top:6px" }, h("span", { class: "muted small" }, "傾向"), tendencies.map(tendencyChip))
        : null),
    h("div", { class: "peek-section" },
      h("div", { class: "peek-sec-title" }, "成績"),
      peekStatsTable(p, L),
      titleStr ? h("p", { class: "muted small", style: "margin:6px 0 0" }, `🏆 ${titleStr}`) : null),
  ];

  return { title, body };
}

/** 開いている選手カードを静かに閉じる */
export function dismissPlayerPeek() {
  if (typeof activePeekClose === "function") {
    const fn = activePeekClose;
    activePeekClose = null;
    fn();
  }
}

/**
 * 選手カードを開く（主人公かつタブ画面なら主人公画面へ遷移）
 * 既存のボトムシート・確認ダイアログの上にも重ねて開ける
 */
export function openPlayerPeek(app, pid) {
  const G = app?.S?.G;
  if (!G) return false;
  const p = findPlayerById(G, pid);
  if (!p) return false;

  if (String(p.id) === String(G.heroId) && TAB_SCREENS.includes(app.S.screen)) {
    dismissPlayerPeek();
    if (app.S.screen === "home") app.go("stats", { view: "skills" });
    else app.go("home");
    return true;
  }

  if (app.S.settings && !app.S.settings.peekHintSeen) {
    app.updateSettings({ peekHintSeen: true });
    if (typeof document !== "undefined") {
      const hint = document.querySelector?.(".peek-hint");
      if (hint && typeof hint.remove === "function") hint.remove();
    }
  }

  dismissPlayerPeek();
  const { title, body } = renderPlayerCardContent(G, p);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    if (activePeekClose === close) activePeekClose = null;
    if (!document.querySelector?.(".sheet-overlay")) {
      document.documentElement.classList.remove("sheet-open");
      document.body.classList.remove("sheet-open");
    }
  };

  const onKey = (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
    else if (typeof e.stopPropagation === "function") e.stopPropagation();
    close();
  };

  const noAnim = app.S.settings?.speed === "fast" || prefersReducedMotion();
  const panel = h("div", { class: "sheet-panel" },
    h("div", { class: "sheet-handle", "aria-hidden": "true" }, h("span", {})),
    h("div", { class: "sheet-head" }, title),
    h("div", { class: "sheet-body" }, body),
    h("div", { class: "sheet-actions" }, button("閉じる", () => close(), "btn secondary")));

  const overlay = h("div", {
    class: "sheet-overlay peek-sheet" + (noAnim ? " no-anim" : ""),
    role: "dialog",
    "aria-modal": "true",
    "aria-label": p.name,
    onclick: (e) => {
      if (e.target === overlay) close();
    },
  }, panel);

  activePeekClose = close;
  document.documentElement.classList.add("sheet-open");
  document.body.classList.add("sheet-open");
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
  return true;
}

function closestWithAttr(node, attr) {
  if (!node) return null;
  if (typeof node.closest === "function") return node.closest(`[${attr}]`);
  let cur = node;
  while (cur) {
    if (cur.getAttribute && cur.getAttribute(attr) != null) return cur;
    cur = cur.parentNode;
  }
  return null;
}

function hasInteractiveAncestor(node, stopAt) {
  let cur = node;
  while (cur && cur !== stopAt) {
    if (INTERACTIVE_TAGS.has(cur.tagName)) return true;
    cur = cur.parentNode;
  }
  return false;
}

/**
 * document に1回だけ委譲リスナーを付けて [data-pid] の長押し・クリックを有効にする
 */
export function initPlayerPeek(app, doc = typeof document !== "undefined" ? document : null) {
  if (!doc || boundDocs.has(doc)) return;
  boundDocs.add(doc);

  let hold = null;
  const clearHold = () => {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold.el.classList?.remove("peek-pressing");
    hold = null;
  };

  doc.addEventListener("pointerdown", (e) => {
    if (e.button && e.button !== 0) return;
    const el = closestWithAttr(e.target, "data-pid");
    if (!el) return;
    const pid = el.getAttribute("data-pid");
    if (!pid) return;
    clearHold();
    el.classList?.add("peek-pressing");
    const startX = e.clientX ?? 0;
    const startY = e.clientY ?? 0;
    const timer = setTimeout(() => {
      const targetEl = hold?.el;
      clearHold();
      if (targetEl && openPlayerPeek(app, pid)) {
        suppressClickUntil = Date.now() + CLICK_SUPPRESS_MS;
      }
    }, PEEK_HOLD_MS);
    hold = { el, pid, startX, startY, timer };
  });

  doc.addEventListener("pointermove", (e) => {
    if (!hold) return;
    const dx = (e.clientX ?? 0) - hold.startX;
    const dy = (e.clientY ?? 0) - hold.startY;
    if (Math.hypot(dx, dy) > PEEK_MOVE_PX) clearHold();
  });

  doc.addEventListener("pointerup", clearHold);
  doc.addEventListener("pointercancel", clearHold);
  doc.addEventListener("scroll", clearHold, true);

  doc.addEventListener("contextmenu", (e) => {
    const el = closestWithAttr(e.target, "data-pid");
    if (!el) return;
    e.preventDefault();
    const pid = el.getAttribute("data-pid");
    // タッチ長押し由来（pointerType が touch）はタイマー側で開くので二重に開かない
    if (pid && e.pointerType !== "touch") {
      clearHold();
      openPlayerPeek(app, pid);
    }
  });

  doc.addEventListener("click", (e) => {
    if (Date.now() < suppressClickUntil) {
      suppressClickUntil = 0;
      e.preventDefault();
      if (typeof e.stopPropagation === "function") e.stopPropagation();
      return;
    }
    const el = closestWithAttr(e.target, "data-pid");
    if (!el) return;
    const pid = el.getAttribute("data-pid");
    if (!pid) return;
    if (el.getAttribute("data-peek-tap") === "1") {
      openPlayerPeek(app, pid);
      return;
    }
    // テキスト上のクリック（PC向け）：ボタンや summary の中の文字なら元の押下を邪魔しない
    if (!hasInteractiveAncestor(el, doc.body)) {
      openPlayerPeek(app, pid);
    }
  }, true);
}
