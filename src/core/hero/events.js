// 一気に伸びるイベント：コーチの一言、先輩（ベテラン）の指導、覚醒、ウインターリーグ
// どれも能力の最大値（100）まで。能力が高いほど伸びは鈍る
import { CONFIG } from "../config.js";
import { phaseWeek } from "../calendar.js";
import { overall, clamp } from "../league/player.js";
import { teamPlayers } from "../league/season.js";
import { skillDef, grade, has, forRole, pickRivalTeam } from "../league/skills.js";
import { lineOps, ra9 } from "./trust.js";
import { breakWall, highValueMul } from "./slot.js";
import { heroKeys, abilityLabel, addAbility, learnPitch, learnablePitches, forteGrowthMul } from "./abilities.js";
import { grantLegendNote } from "./mountainCamp.js";
import { addShard } from "./upgrade.js";
import { addAlbum } from "./album.js";
import { familyName } from "../names.js";

const abilityName = (k, cfg) => abilityLabel(k, cfg);
const room = (p, k, cfg = CONFIG) => Math.max(0, cfg.ability.max - p.ab[k]); // 最大値（100）までの残り

/**
 * イベントで能力を伸ばす（最大値 100 まで。能力が高いほど伸びが落ちる）。実際に伸びた量を返す
 */
function raise(p, k, amount, cfg) {
  const cap = cfg.ability.max;
  const before = p.ab[k];
  amount *= forteGrowthMul(p, k, cfg) * highValueMul(before, cfg);
  addAbility(p, k, Math.min(amount, Math.max(0, cap - before)), cfg);
  return p.ab[k] - before;
}

const bestKey = (x) => Object.keys(x.ab).reduce((a, b) => (x.ab[b] > x.ab[a] ? b : a));

// ---------------------------------------------------------------- 先輩

/** 先輩（同じ球団の minAge 歳以上の野手で、いちばん力のある選手）を決める。変わったら親密度は 0 から */
export function ensureMentor(G, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId];
  const M = cfg.events.mentor;
  const cur = p.life.mentor;
  const curP = cur && L.players[cur.id];
  if (curP && curP.teamId === p.teamId) {
    cur.bestKey = bestKey(curP, cfg);
    cur.name = curP.name;
    return cur;
  }
  const cand = teamPlayers(L, p.teamId).filter((x) => x.role === (p.role || "f") && !x.hero && x.age >= M.minAge); // 投手の先輩は投手
  if (!cand.length) { p.life.mentor = null; return null; }
  const m = cand.reduce((a, b) => (overall(b) > overall(a) ? b : a));
  p.life.mentor = { id: m.id, name: m.name, affinity: 0, bestKey: bestKey(m, cfg) };
  return p.life.mentor;
}

/**
 * 先輩の指導
 * @param m 先輩（選手。引退した先輩のときは控えておいた { name, ab, skills }）
 * @param kind "ability" | "skill" | "both"
 * @returns できごとの文の一覧
 */
function lesson(p, m, kind, rng, cfg, last = false, headText = null) {
  const out = [];
  const head = headText || (last ? `先輩・${m.name}の最後の教え` : `先輩・${m.name}の指導`);
  const doAbility = () => {
    const k = bestKey(m, cfg);
    const E = cfg.events.mentor.lesson;
    const g = raise(p, k, rng.int(E.gain[0], E.gain[1]), cfg);
    if (g > 0) { out.push(`${head}：${abilityName(k, cfg)} +${Math.round(g * 10) / 10}`); return true; }
    return false;
  };
  const doSkill = () => {
    // 先輩の持っている特殊能力のうち、主人公が持っていない（段階型なら主人公のほうが低い）もの
    const cand = cfg.skills.defs.filter((d) => {
      const v = m.skills && m.skills[d.id];
      if (!v || d.kind === "minus" || !forRole(d, p.role)) return false;
      if (d.kind === "grade") return grade(m, d.id, cfg) > 0 && grade(p, d.id, cfg) < grade(m, d.id, cfg);
      return !has(p, d.id);
    });
    if (!cand.length) return false;
    const d = rng.pick(cand);
    p.skills = p.skills || {};
    p.skills[d.id] = m.skills[d.id];
    if (d.id === "rival" && p.rivalTeam == null) {
      p.rivalTeam = m.rivalTeam != null && m.rivalTeam !== p.teamId ? m.rivalTeam : pickRivalTeam(rng, p, cfg);
    }
    const rn = d.id === "rival" && p.rivalTeam != null && cfg.skills.rivalTeamNames ? cfg.skills.rivalTeamNames[p.rivalTeam] : null;
    const opp = !rn && d.id === "rival" && p.rivalTeam != null ? (cfg.teams || []).find((x) => x.id === p.rivalTeam) : null;
    const disp = rn || skillDef(d.id, cfg).name;
    out.push(`${head}：特殊能力「${disp}${typeof m.skills[d.id] === "string" ? " " + m.skills[d.id] : ""}${opp ? `（対${opp.nickname}）` : ""}」を教わった！`);
    return true;
  };
  if (kind === "ability") { if (!doAbility()) doSkill(); }
  else if (kind === "skill") { if (!doSkill()) doAbility(); }
  else { doAbility(); doSkill(); }
  if (!out.length) out.push(`${head}：教わることは、もう残っていないようだ`);
  return out;
}

/** 先輩以外から教わる（合同自主トレの大物）。教わった文の一覧 */
export function teachFrom(p, m, rng, head, cfg = CONFIG) {
  const W = cfg.events.mentor.lesson;
  const kind = ["ability", "skill", "both"][rng.weighted([W.ability, W.skill, W.both])];
  return lesson(p, m, kind, rng, cfg, false, head);
}

/** イベントで能力を伸ばす（外から使う。上限の扱いは先輩の指導と同じ） */
export function eventRaise(p, k, amount, cfg = CONFIG) {
  return raise(p, k, amount, cfg);
}

// ---------------------------------------------------------------- 覚醒

function awaken(p, rng, cfg) {
  const A = cfg.events.awaken;
  const keys = heroKeys(p, cfg).slice().sort((a, b) => room(p, b, cfg) - room(p, a, cfg)).slice(0, rng.int(A.abilities[0], A.abilities[1]));
  const changes = [];
  for (const k of keys) {
    const before = p.ab[k];
    addAbility(p, k, rng.int(A.gain[0], A.gain[1]) * forteGrowthMul(p, k, cfg), cfg);
    const exp = breakWall(p, k, A.potBonus, cfg); // 伸びしろ上乗せの代わりに、その能力の経験点をまとめて獲得
    changes.push({ key: k, name: abilityName(k, cfg), before, after: p.ab[k], exp });
  }
  // 投手・二刀流は新しい球種に目覚めることもある（持てる数に空きがあるとき）
  if ((p.role === "p" || p.twoWay) && Array.isArray(p.pitches) && p.pitches.length < cfg.heroPitch.learn.max && learnablePitches(p, cfg).length && rng.chance(A.newPitchChance)) {
    const before = p.ab.breaking;
    const x = learnPitch(p, null, rng, cfg);
    if (x) {
      x.lv = Math.min(7, A.newPitchLv);
      addAbility(p, "breaking", 0, cfg); // 変化球を球種から計算しなおす
      changes.push({ key: "pitch", name: "新球種", pitch: x.name, lv: x.lv, before, after: p.ab.breaking });
    }
  }
  p.life.awake.count++;
  p.life.awake.gauge = 0;
  return changes;
}

// ---------------------------------------------------------------- 毎週

/**
 * 週の終わりのイベント（信頼度・起用の見直しのあとで呼ぶ）
 * @returns { news: [{ type, text }], awakening: [{ key, name, before, after }] | null }
 */
export function weeklyEvents(G, rep, perf, info, rng, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId], life = p.life;
  const E = cfg.events;
  const news = [];
  life.awake = life.awake || { gauge: 0, count: 0 };

  // ---- コーチの一言 ----
  if ((rep.practiced ?? Boolean(rep.spin)) && !rep.winterValue && rng.chance(E.coach.chance)) {
    const a = cfg.actions.find((x) => x.id === rep.action);
    const k = a && a.grows && typeof a.grows === "object" ? Object.keys(a.grows)[0] : rep.target || null;
    if (k) {
      const r = room(p, k, cfg);
      const t = r >= 15 ? "は、まだまだ伸びるぞ" : r >= 6 ? "は、もうひと伸びできそうだ" : "は、そろそろ極限に近いかもしれんな";
      news.push({ type: "coach", text: `コーチ「${abilityName(k, cfg)}${t}」` });
    }
  }
  const revealWeek = E.coach.revealPhase ? phaseWeek(E.coach.revealPhase, E.coach.revealWeekInPhase ?? 0, cfg) : E.coach.revealWeek;
  if (!life.typeRevealed && L.year >= E.coach.revealYear && G.week >= revealWeek) {
    life.typeRevealed = true;
    const T = {
      early: "君は若いうちにぐんと伸びるタイプだ。今のうちに鍛えておけ",
      normal: "焦るな。君は20代の後半に花開くタイプだ",
      late: "君は遅咲きだ。25を過ぎてから化けるぞ",
      genius: "…正直に言う。君は本物の天才だ",
    };
    news.push({ type: "coach", text: `コーチ「${T[p.gtype]}」（成長の型：${cfg.growthTypeNames[p.gtype]}）` });
  }

  // ---- 先輩 ----
  let lessonThisWeek = false;
  const m = ensureMentor(G, cfg);
  if (m) {
    const a = cfg.actions.find((x) => x.id === rep.action);
    let add = a && a.mentor && !rep.forcedRest ? a.mentor : 0;
    const mp = L.players[m.id];
    if (perf.active && perf.active.games > 0 && mp && mp.level === "active") add += E.mentor.playTogether;
    m.affinity = clamp(m.affinity + add, 0, E.mentor.full);
    if (m.affinity >= E.mentor.full && mp) {
      const W = E.mentor.lesson;
      const kind = ["ability", "skill", "both"][rng.weighted([W.ability, W.skill, W.both])];
      for (const t of lesson(p, mp, kind, rng, cfg)) news.push({ type: "lesson", text: t });
      m.affinity = E.mentor.keepAfterLesson;
      lessonThisWeek = true;
    }
  }

  // ---- 覚醒ゲージ ----
  const A = E.awaken;
  let g = 0;
  // 大成功・ひらめきなしの練習が続く（または旧スロットの外れ +1 が続く）
  if (rep.practiced) life.missStreak = !rep.great && !rep.insight ? (life.missStreak || 0) + 1 : 0;
  else if (rep.spin) life.missStreak = rep.spin.value <= 1 ? (life.missStreak || 0) + 1 : 0;
  if ((rep.practiced || rep.spin) && life.missStreak >= A.missStreak) g += A.miss;
  const f = perf.farm;
  const pit = p.role === "p";
  const farmGood = pit
    ? f && f.out >= A.farmMinOuts && ra9(f) <= cfg.trust.pitch.leagueRA9 - A.farmGoodRuns
    : f && f.pa >= 10 && lineOps(f) >= cfg.trust.leagueOps + cfg.trust.farmGoodOps;
  if (life.status === "farm" && farmGood) g += A.farmStuck;
  const played = (l) => !!l && (pit ? l.g > 0 : l.pa > 0);
  if (played(perf.post) || played(perf.allStar)) g += A.bigStage;
  if (rep.healed) g += A.comeback;
  // 2回目は半分の速さでしかたまらない
  life.awake.gauge = Math.min(100, life.awake.gauge + g * (A.typeMul[p.gtype] || 1) * (life.awake.count >= 1 ? A.secondMul : 1));
  let awakening = null;
  if (life.awake.gauge >= 100 && life.awake.count < A.max) {
    // きっかけ：野手はチャンスでの一打、投手は勝ち・セーブ・ホールド
    const big = (l) => (!l ? 0 : pit ? (l.w || 0) + (l.sv || 0) + (l.hld || 0) : l.clutch || 0);
    const clutch = big(perf.active) + big(perf.post);
    if (clutch > 0 || lessonThisWeek || rng.chance(A.fallbackChance)) {
      awakening = awaken(p, rng, cfg);
      const hasExp = awakening.some((c) => c.exp && Object.keys(c.exp).length > 0);
      const awText = awakening.map((c) => (c.pitch ? `新球種「${c.pitch}」` : `${c.name} ${Math.floor(c.before)}→${Math.floor(c.after)}`)).join("、");
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week,
        kind: "awaken",
        title: `${familyName(p.name)}、秘めた力が覚醒！`,
        text: `${awText}と、一気に壁を突き破る手ごたえをつかんだ。`,
      }, cfg);
      news.push({ type: "awaken", text: `覚醒！ ${awText}${hasExp ? "（経験点も獲得）" : ""}` });
    }
  }

  // ---- ウインターリーグの声がかかる ----
  const W = E.winter;
  const offerWeek = W.offerPhase ? phaseWeek(W.offerPhase, W.offerWeekInPhase ?? -1, cfg) : W.offerWeek;
  if (G.week === offerWeek && p.age <= W.maxAge && life.status !== "core" && life.status !== "ikusei" && rng.chance(W.offerChance)) {
    life.winterOffer = true;
    news.push({ type: "winter", text: "球団から、海外のウインターリーグに行かないかと声がかかった" });
  }
  return { news, awakening };
}

// ---------------------------------------------------------------- ウインターリーグ

/** ウインターリーグに行く（伸ばしたい能力を2つ選ぶ） */
export function acceptWinter(G, keys, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  if (!p.life.winterOffer) throw new Error("ウインターリーグの話は来ていない");
  if (!Array.isArray(keys) || keys.length !== 2 || keys[0] === keys[1] || !keys.every((k) => heroKeys(p, cfg).includes(k))) throw new Error("伸ばす能力を2つ選んでください");
  p.life.winterOffer = false;
  p.life.winter = { weeksLeft: cfg.events.winter.weeks, keys, score: 0 };
}

export function declineWinter(G) {
  const p = G.L.players[G.heroId];
  p.life.winterOffer = false;
}

/** 年の終わり：ウインターリーグの成果をまとめて効かせる。翌春の疲れも残す */
export function finishWinter(p, cfg = CONFIG) {
  const w = p.life.winter;
  if (!w) return [];
  const W = cfg.events.winter, Gn = W.gain;
  const per = Math.round(clamp(Gn.base + (w.score - Gn.center) * Gn.perPoint, Gn.min, Gn.max));
  const news = [];
  const parts = w.keys.map((k) => `${abilityName(k, cfg)} +${Math.round(raise(p, k, per, cfg) * 10) / 10}`);
  news.push({ type: "winter", text: `ウインターリーグを終えて帰国。手ごたえ ${w.score}、${parts.join("・")}` });
  if (w.score < W.poorScore) {
    p.life.trust = clamp(p.life.trust + W.poorTrust, cfg.trust.min, cfg.trust.max);
    news.push({ type: "winter", text: `ウインターリーグでは結果を残せず、監督の評価が少し下がった（${W.poorTrust}）` });
  }
  if (w.score >= (cfg.mountainCamp?.winterGreatScore ?? 11)) {
    const noteNews = grantLegendNote(p, "winter");
    if (noteNews) news.push(noteNews);
  }
  p.life.winter = null;
  p.life.winterTired = true; // 翌春に疲れが残る
  return news;
}

/** 先輩が引退していたら「最後の教え」（引退前に控えておいた先輩で） */
export function lastLesson(G, saved, rng, cfg = CONFIG) {
  if (!saved) return [];
  const L = G.L, p = L.players[G.heroId];
  if (L.players[saved.id]) return []; // まだ現役
  if (saved.affinity < cfg.events.mentor.lastLessonAffinity) return [];
  const face = saved.face || null; // 引退してリーグにいない先輩の顔を描くための小さな情報
  const out = lesson(p, saved, "both", rng, cfg, true).map((t) => ({ type: "lesson", text: t, ...(face ? { mentor: face } : {}) }));
  addShard(p, "bond", "l"); // フェーズ1：先輩の最後の教えで絆のかけら（大）
  const noteNews = grantLegendNote(p, "lastLesson", { mentorName: saved.name });
  if (noteNews) out.push(face ? { ...noteNews, mentor: face } : noteNews);
  return out;
}
