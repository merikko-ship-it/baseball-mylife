// 表示用の言い回しと数字の形
import { CONFIG, teamName } from "../core/config.js";
import { forteTag } from "../core/hero/abilities.js";
import { h } from "./dom.js";
import { intlTeamById } from "../core/hero/intl.js";
import { avg, obp, ops, f3, era } from "../core/league/stats.js";
import {
  ACTION_SVG_MAP,
  ACTION_EMOJI_FALLBACK,
  actionIconSvg,
  isActionSvg,
  titleItemId,
  renderItemSvg,
  teamMascot,
  renderMascotSvg,
} from "./svgBridge.js";

export const abilityName = (k) => CONFIG.ability.names[k] || CONFIG.league.pitcherNames[k] || k;

/** 経験点オブジェクト { tec: 5, mnt: 2 } を「技+5 心+2」に整形（0以下は省く） */
export function formatExpText(exp, cfg = CONFIG) {
  if (!exp || typeof exp !== "object") return "";
  const labels = (cfg.expGrowth && cfg.expGrowth.labels) || {};
  const order = Object.keys(labels);
  const keys = [...order, ...Object.keys(exp).filter((k) => !order.includes(k))];
  const parts = [];
  for (const k of keys) {
    const v = Math.round(exp[k] || 0);
    if (v > 0) parts.push(`${labels[k] || k}+${v}`);
  }
  return parts.join(" ");
}

/** 得意・苦手の小さな印（なければ null） */
export function forteBadge(p, key) {
  const tag = forteTag(p, key);
  if (!tag) return null;
  return h("span", { class: `forte-badge ${tag}` }, tag === "strong" ? "得意" : "苦手");
}
export const statusName = (id) => (CONFIG.statuses.find((s) => s.id === id) || {}).name || id;
export const conditionName = (i) => CONFIG.condition.levels[i];
export const team = (id) => (CONFIG.teams[id] ? teamName(id) : intlTeamById(id)?.name || String(id));
export const teamShort = (id) => CONFIG.teams[id]?.nickname || intlTeamById(id)?.short || String(id);
export const leagueName = (id) => CONFIG.leagues[id].name;
export const mascotName = (teamId, cfg = CONFIG) => teamMascot(teamId, cfg)?.name || "";

/** 能力の数字（内部は小数なので切り捨て） */
export const abil = (v) => Math.floor(v);

/** 能力のランク（S〜G） */
export function rank(v) {
  v = Math.floor(v);
  return v >= 90 ? "S" : v >= 80 ? "A" : v >= 70 ? "B" : v >= 60 ? "C" : v >= 50 ? "D" : v >= 40 ? "E" : v >= 20 ? "F" : "G";
}

/** 投手の成績か（投手の成績の入れ物には out がある） */
export const isPitchStats = (s) => !!s && "out" in s;

/** 出番があったか（野手は打席、投手は登板） */
export const appeared = (l) => !!l && (isPitchStats(l) ? !!l.g : !!l.pa);

/** 防御率の表示（投球回がなければ —） */
export const eraText = (s) => (s && s.out ? era(s).toFixed(2) : "—");

/** 投手の成績の1行：20登板(18先発) 9勝5敗 防御率2.85 140回 奪三振120 */
export function pitchSeasonLine(s) {
  if (!s || !s.g) return "登板なし";
  const ex = [s.sv ? `${s.sv}S` : "", s.hld ? `${s.hld}H` : ""].filter(Boolean).join(" ");
  return `${s.g}登板${s.gs ? `(${s.gs}先発)` : ""} ${s.w}勝${s.l}敗${ex ? " " + ex : ""} 防御率${eraText(s)} ${Math.floor(s.out / 3)}回 奪三振${s.so}`;
}

/** 打撃成績の1行：打率 .285 12本 45打点 */
export function batLine(s) {
  if (isPitchStats(s)) return pitchSeasonLine(s);
  if (!s || !s.pa) return "出場なし";
  return `${s.g}試合 打率${f3(avg(s))} ${s.hr}本 ${s.rbi}打点 ${s.sb}盗塁 OPS${f3(ops(s))}`;
}

/** 短い成績：24試合 .309 3本 */
export function shortLine(s) {
  if (isPitchStats(s)) return s.g ? `${s.g}登板 ${s.w}勝${s.l}敗${s.sv ? ` ${s.sv}S` : s.hld ? ` ${s.hld}H` : ""} 防${eraText(s)}` : "登板なし";
  if (!s || !s.pa) return "出場なし";
  return `${s.g}試合 ${f3(avg(s))} ${s.hr}本 ${s.rbi}点`;
}

/** 1試合の主人公の成績：4打数2安打1本塁打 */
export function gameLine(l) {
  if (isPitchStats(l)) return pitchLine(l);
  if (!l || !l.pa) return "出番なし";
  const parts = [`${l.ab}打数${l.h}安打`];
  if (l.hr) parts.push(`${l.hr}本塁打`);
  if (l.rbi) parts.push(`${l.rbi}打点`);
  if (l.bb) parts.push(`${l.bb}四球`);
  if (l.so) parts.push(`${l.so}三振`);
  return parts.join(" ");
}

/** 1試合の投手の成績：6回 5安打 2失点 7奪三振（勝） */
export function pitchLine(l) {
  if (!l || !l.g) return "登板なし";
  const ip = `${Math.floor(l.out / 3)}${l.out % 3 ? ` ${l.out % 3}/3` : ""}回`;
  const dec = l.w ? "（勝）" : l.l ? "（負）" : l.sv ? "（S）" : l.hld ? "（H）" : "";
  return `${ip} ${l.h}安打 ${l.r}失点 ${l.so}奪三振${l.bb ? ` ${l.bb}四球` : ""}${dec}`;
}

/** 二刀流の1試合の成績：打撃と投球の出た方をまとめる */
export function dualGameLine(primary, sub = null) {
  const a1 = appeared(primary), a2 = appeared(sub);
  if (a1 && a2) return `${gameLine(primary)} ／ ${gameLine(sub)}`;
  if (a2) return gameLine(sub);
  return gameLine(primary);
}

export const pct3 = (x) => f3(x);
export { avg, obp, ops, f3 };

/** 万円の表示（1億以上は「億」） */
export function money(man) {
  const neg = man < 0;
  const a = Math.abs(man);
  const m = a >= 10 ? Math.round(a) : Math.round(a * 10) / 10; // 10万円以上は小数を出さない（貯金が「4,961.2万円」にならないように）
  if (neg) return "−" + money(m);
  if (Math.abs(m) >= 10000) {
    const oku = Math.floor(m / 10000), rest = Math.round(m % 10000);
    return `${oku}億${rest ? rest.toLocaleString("ja-JP") + "万" : ""}円`;
  }
  return `${m.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万円`;
}

/** 疲労の言い方 */
export function fatigueWord(f) {
  return f >= 85 ? "限界" : f >= 70 ? "かなり疲れている" : f >= 50 ? "疲れ気味" : f >= 25 ? "ふつう" : "元気";
}

// ---- アイコン（行動・小物・絵文字） ----
export const ACTION_ICON = {};
for (const id of Object.keys(ACTION_SVG_MAP)) {
  Object.defineProperty(ACTION_ICON, id, {
    enumerable: true,
    get: () => actionIconSvg(id),
  });
}
for (const [id, emoji] of Object.entries(ACTION_EMOJI_FALLBACK)) {
  ACTION_ICON[id] = emoji;
}

/** 行動アイコンを DOM 要素（SVG または絵文字）として返す */
export function actionIcon(id, size = 24, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "item-icon action-icon";
  if (!opts.ariaLabel) wrap.setAttribute("aria-hidden", "true");
  if (isActionSvg(id)) {
    wrap.innerHTML = actionIconSvg(id, { ...opts, size }).trim();
  } else {
    wrap.classList.add("is-emoji");
    wrap.textContent = ACTION_ICON[id] || "";
  }
  return wrap;
}

/** 小物・盾・メダル SVG を DOM 要素として返す */
export function itemIcon(itemId, size = 24, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "item-icon";
  if (!opts.ariaLabel) wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = renderItemSvg(itemId, { ...opts, size }).trim();
  return wrap;
}

/** タイトル・表彰名に対応する盾・メダル要素を返す（未対応なら null） */
export function titleIcon(name, size = 20, opts = {}) {
  const itemId = titleItemId(name);
  if (!itemId) return null;
  const el = itemIcon(itemId, size, opts);
  el.classList.add("title-icon");
  return el;
}

/** 球団マスコット SVG を DOM 要素として返す（mascot がなければ null） */
export function mascotIcon(teamId, size = 24, opts = {}) {
  const svg = renderMascotSvg(teamId, { ...opts, size });
  if (!svg) return null;
  const wrap = document.createElement("span");
  wrap.className = "item-icon mascot-icon";
  if (!opts.ariaLabel) wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = svg.trim();
  return wrap;
}
export const ACTION_SHORT = {
  batting: "打撃", slugging: "長打", baserunning: "走塁", defense: "守備", weights: "筋トレ",
  pitching: "投げ込み", longToss: "遠投・体幹", roadwork: "走り込み", breakingBall: "変化球", newPitch: "新球種", pWeights: "筋トレ",
  mental: "メンタル", special: "特打・特守", rest: "休養", play: "遊ぶ", outing: "お出かけ",
  mentorMeal: "先輩と食事", mentorTraining: "先輩と自主練", teachDisciple: "後輩に教える", discipleMeal: "後輩と食事", winter: "現地で試合", trainer: "トレーナー", care: "治療院", clinic: "野球教室", date: "デート", family: "家族と", gamble: "競馬・競艇",
};
export const NEWS_ICON = { injury: "🩹", doctor: "🩺", captain: "🎖️", mountainCamp: "🏔️", encounter: "🗣️", interview: "🎤", item: "🎒", title: "🏆", allStar: "🌟", intl: "🌏", skill: "✨", coach: "🗣️", lesson: "🎓", disciple: "🎓", winter: "🌏", awaken: "⚡", danger: "⚠️", draft: "📝", contract: "📝", retire: "🧢", fans: "📣", money: "💴", camp: "🏝️", love: "💐", family: "👪", gamble: "🏇", scandal: "📰", goal: "🎯", goalMiss: "🎯", rival: "⚔️", posBattle: "⚔️", dilemma: "🤔", trade: "🔁", meeting: "🗣️", record: "📖", achievement: "🏅", manager: "🧢", legacy: "🎙️", teamEvent: "📣" };
export const CONDITION_ICON = ["😫", "😣", "😐", "🙂", "😆"];
export const STATUS_ICON = { ikusei: "🌱", farm: "🏟️", bench: "🪑", starter: "🧢", core: "⭐" };
