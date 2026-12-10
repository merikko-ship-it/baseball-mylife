// まとめて進める（第2弾 2e E1）：同じ行動を何週か続けて自動で進める。DOM は使わない。
// スロットの演出はなし、試合はおまかせ。疲れが「無理をしますか？」の線を越えた週は休養にする。
// 大事なこと（ケガ・立場の変化・覚醒・「やること」が出た・年の終わり など）があれば、その週で止まる
import { CONFIG, weeksPerYear } from "./config.js";
import { weekInfo } from "./calendar.js";
import { heroOf, startWeek, finishWeek } from "./career.js";
import { availableActions, needsConfirm, isPractice, actionById } from "./hero/week.js";
import { contractPending } from "./hero/contract.js";
import { canPropose, partnerOf } from "./hero/family.js";
import { meetingPending } from "./hero/meeting.js";
import { pendingDoctor } from "./hero/doctor.js";
import { pendingCaptainOffer } from "./hero/captain.js";
import { pendingMountainCamp } from "./hero/mountainCamp.js";
import { pendingEncounter } from "./hero/encounters.js";
import { isIntlWeek } from "./hero/intl.js";
import { pendingPosBattle } from "./hero/posBattle.js";
import { pendingTreatment } from "./hero/injuryTreatment.js";
import { pendingManagerInterview } from "./league/managers.js";
import { pendingDiscipleOffer } from "./hero/disciple.js";

// これが出たら止まる（週のまとめの知らせの種類）
const STOP_NEWS = new Set(["awaken", "title", "lesson", "winter", "camp", "contract", "danger", "scandal", "love", "retire", "allStar", "intl", "goal", "goalMiss", "trade", "doctor", "captain", "mountainCamp", "encounter", "manager"]);

/** 「やること」（答えが要るもの）が出ているか。出ていればその名前 */
export function pendingTodo(G) {
  const p = heroOf(G), life = p.life;
  if (contractPending(G)) return "契約更改";
  if (life.scandal && life.scandal.pending) return "週刊誌の記者";
  if (life.winterOffer) return "ウインターリーグの誘い";
  if (life.dilemma && life.dilemma.pending) return "迷うできごと";
  if (life.campChoice) return "自主トレ先";
  if (life.meetOffer) return "出会い";
  const x = partnerOf(p);
  if (x && x.stage === "engaged") return "結婚式";
  if (canPropose(p)) return "プロポーズ";
  if (meetingPending(G)) return "監督との面談";
  if (pendingDoctor(p)) return "最先端クリニックの案内";
  if (pendingCaptainOffer(p)) return "キャプテンの打診";
  if (pendingMountainCamp(p)) return "秘境の特訓の誘い";
  if (pendingEncounter(p)) return "出会いのできごと";
  if (pendingPosBattle(p)) return "ポジション争い";
  if (pendingTreatment(p)) return "ケガの治し方";
  if (pendingManagerInterview(p)) return "新監督との面談";
  if (pendingDiscipleOffer(p)) return "弟子入りの申し出";
  return null;
}

/** 「時期の終わりまで」で何週進むか（今の週から、同じ時期の最後の週まで） */
export function weeksLeftInPhase(week, cfg = CONFIG) {
  const info = weekInfo(week, cfg);
  return Math.min(info.phase.weeks - info.weekInPhase, weeksPerYear(cfg) - week);
}

/**
 * 同じ行動で最大 n 週進める
 * @param choice 行動を選ぶ画面と同じ { action, mode, extra, target, place, bet, pitch }
 * @returns { weeks: [週のまとめ], stop: 止まった理由（最後まで行ったら null）, autoRest: 休養にした週の数 }
 */
export function runWeeks(G, choice, n, cfg = CONFIG) {
  const p = heroOf(G);
  const weeks = [];
  let stop = null, autoRest = 0;
  const already = pendingTodo(G); // 始める前から出ている「やること」では止めない（新しく出たときだけ）
  for (let i = 0; i < n; i++) {
    if (G.retired) { stop = "引退"; break; }
    // 始める前に止まるもの
    if (i > 0) {
      const todo = pendingTodo(G);
      if (todo && todo !== already) { stop = `「${todo}」が来た`; break; }
      if (p.life.injury) { stop = "ケガで休養中"; break; }
      if (isIntlWeek(G.L.year, G.week, cfg)) { stop = "国際大会の週になった"; break; }
    }
    let c = choice;
    const a = actionById(choice.action, cfg);
    if (!p.life.injury) {
      const av = availableActions(p, G.week, cfg).find((x) => x.action.id === a.id);
      if (!av || !av.ok) {
        if (i === 0) throw new Error(`${a.name}は選べない：${av ? av.reason : ""}`);
        stop = `${a.name}が選べなくなった（${av.reason}）`;
        break;
      }
      // 疲れていたら休む（練習のときだけ）
      if (isPractice(a) && needsConfirm(p, a.id, cfg)) { c = { action: "rest" }; autoRest++; }
    }
    startWeek(G, c, cfg);
    const s = finishWeek(G, cfg, { autoInterview: true, autoTreatment: true, autoTeamEvent: true, autoDisciple: true });
    weeks.push(s);
    // 終わったあとに止まるもの
    if (s.yearEnd) { stop = "シーズンが終わった"; break; }
    if (s.awakening) { stop = "覚醒"; break; }
    if (s.rep.injury) { stop = "ケガをした"; break; }
    if (s.status) { stop = "立場が変わった"; break; }
    const big = s.news.find((x) => STOP_NEWS.has(x.type));
    if (big && i < n - 1) { stop = "大事なできごとがあった"; break; }
  }
  return { weeks, stop, autoRest };
}

/** まとめの数字：伸びた能力と経験点の合計・信頼度とお金の変化・できごと */
export function batchTotals(G, res, before) {
  const p = heroOf(G);
  const gains = {};
  const exp = {};
  for (const s of res.weeks) {
    for (const [k, v] of Object.entries(s.rep.gains || {})) gains[k] = (gains[k] || 0) + v;
    for (const [k, v] of Object.entries(s.rep.exp || {})) if (v > 0) exp[k] = (exp[k] || 0) + v;
    for (const [k, v] of Object.entries(s.rep.gameExp || {})) if (v > 0) exp[k] = (exp[k] || 0) + v;
  }
  return {
    gains,
    exp,
    trust: p.life.trust - before.trust,
    money: p.life.money - before.money,
    news: res.weeks.flatMap((s) => s.news.filter((n) => n.type !== "status").map((n) => ({ ...n, week: s.week }))),
  };
}
