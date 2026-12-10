// 後輩に教える（弟子をとる：T-059）。DOM 不使用・G.rng 非消費（派生乱数を使う）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { abilityKeys, clamp, overall } from "../league/player.js";
import { teamPlayers } from "../league/season.js";
import { seasonDays } from "../league/schedule.js";
import { fitPitches } from "../league/pitches.js";
import { forRole, grade, has, pickRivalTeam, skillDisplayName } from "../league/skills.js";
import { familyName } from "../names.js";
import { addAbility, abilityLabel } from "./abilities.js";
import { addExp, addShard } from "./upgrade.js";
import { addAlbum } from "./album.js";
import { discipleMilestoneIssue } from "../newspaper.js";
import { mateBestKey, mateAffinity } from "./mates.js";

/** life.disciple 関連の項目を補完する（古いセーブ互換・乱数非消費） */
export function ensureDisciple(p) {
  if (!p || !p.life) return null;
  if (p.life.disciple === undefined) p.life.disciple = null;
  if (!Array.isArray(p.life.disciplesPast)) p.life.disciplesPast = [];
  if (p.life.discipleOffer === undefined) p.life.discipleOffer = null;
  return p.life.disciple;
}

/** いま現役の弟子がいるか */
export function hasActiveDisciple(p) {
  return !!(p?.life?.disciple && p.life.disciple.id != null);
}

/** 主人公の一軍出場年数（p.years と history の一軍出場年の大きい方） */
export function heroActiveYears(p) {
  const fromYears = Number.isFinite(p?.years) ? p.years : 0;
  const fromHist = Array.isArray(p?.history)
    ? p.history.filter((h) => (h?.s?.g || 0) > 0 || (h?.s2?.g || 0) > 0).length
    : 0;
  return Math.max(fromYears, fromHist);
}

/** 弟子をとれる条件を満たしているか */
export function canTakeDisciple(G, cfg = CONFIG) {
  if (!G || G.retired || !G.L?.players) return false;
  const p = G.L.players[G.heroId];
  if (!p || !p.hero || !p.life) return false;
  if (hasActiveDisciple(p)) return false;
  const D = cfg.disciple || {};
  const minAge = D.heroMinAge ?? 28;
  const minYears = D.heroMinActiveYears ?? 5;
  return p.age >= minAge && heroActiveYears(p) >= minYears;
}

/**
 * 弟子入りの候補（最大2人）を選ぶ。
 * T-052 の世代交代で教えた相手がいれば1人目に優先、残りは同じ球団の23歳以下から同じ役割を優先。
 */
export function discipleCandidates(G, cfg = CONFIG, rng = null) {
  if (!G || !G.L?.players) return [];
  const L = G.L;
  const p = L.players[G.heroId];
  if (!p || !p.life) return [];
  const D = cfg.disciple || {};
  const maxCount = D.candidateCount ?? 2;
  const maxJuniorAge = D.juniorMaxAge ?? 23;
  const mentMaxAge = Math.max(maxJuniorAge, cfg.posBattle?.generationYoungAge ?? 25);
  const pastIds = new Set((p.life.disciplesPast || []).map((x) => x && x.id).filter((id) => id != null));
  const pool = teamPlayers(L, p.teamId).filter((x) => x && !x.hero && !pastIds.has(x.id));
  if (!pool.length) return [];

  const useRng = rng || Rng.fromSeed(`${G.seed || "disc"}-disciple-cand-${L.year || 1}-${G.week || 0}`);
  const mentId = p.life.mentored?.id;
  const mentP = mentId != null ? pool.find((x) => x.id === mentId && x.age <= mentMaxAge) : null;

  const young = pool.filter((x) => x.age <= maxJuniorAge && (!mentP || x.id !== mentP.id));
  const role = p.role || "f";
  const sameRole = useRng.shuffle(young.filter((x) => (x.role || "f") === role));
  const otherRole = useRng.shuffle(young.filter((x) => (x.role || "f") !== role));

  const picked = [];
  if (mentP) picked.push({ player: mentP, mentored: true });
  for (const x of [...sameRole, ...otherRole]) {
    if (picked.length >= maxCount) break;
    picked.push({ player: x, mentored: false });
  }

  return picked.map(({ player: x, mentored }) => ({
    id: x.id,
    name: x.name,
    age: x.age,
    pos: x.pos,
    role: x.role || "f",
    level: x.level || "farm",
    overall: Math.round(overall(x)),
    bestKey: mateBestKey(x, cfg),
    mentored,
  }));
}

/** 返答待ちの「弟子入りの申し出」（なければ null） */
export function pendingDiscipleOffer(p) {
  const d = p?.life?.discipleOffer;
  return d && d.pending ? d : null;
}

/**
 * 春季キャンプ第1週に、条件を満たしていれば「弟子入りの申し出」を出す（G.rng 非消費）
 */
export function maybeOfferDisciple(G, info, cfg = CONFIG, rng = null) {
  const D = cfg.disciple || {};
  const offerPhase = D.offerPhase || "springCamp";
  const offerWeekInPhase = D.offerWeekInPhase ?? 0;
  if (!info?.phase || info.phase.id !== offerPhase || info.weekInPhase !== offerWeekInPhase) return null;
  if (!canTakeDisciple(G, cfg)) return null;
  const p = G.L.players[G.heroId];
  if (pendingDiscipleOffer(p)) return null;
  if (p.life.discipleOfferYear === G.L.year) return null;

  const useRng = rng || Rng.fromSeed(`${G.seed || "disc"}-disciple-offer-${G.L.year}-${G.week || 0}`);
  const cands = discipleCandidates(G, cfg, useRng);
  if (!cands.length) return null;

  const choices = cands.map((c) => ({
    id: `pick:${c.id}`,
    candidateId: c.id,
    label: `${c.name}（${c.age}歳・${c.pos}）に教える`,
    sub: `${c.mentored ? "以前に教えを請うてきた若手・" : ""}${c.level === "active" ? "一軍" : "二軍"}・得意:${abilityLabel(c.bestKey, cfg)}`,
  }));
  choices.push({
    id: "decline",
    label: "今回は断る",
    sub: "今年は弟子をとらず自分の野球に集中する",
  });

  const c0 = cands[0];
  const text = c0.mentored
    ? `以前に教えを請うてきた若手の${c0.name}（${c0.age}歳）が、改めて弟子入りを申し出てきた。「ぜひ間近で学ばせてください！」`
    : `球団の若手から弟子入りの申し出が届いた。「ぜひ間近で学ばせてください！」（候補${cands.length}人）`;

  p.life.discipleOffer = {
    kind: "discipleOffer",
    year: G.L.year,
    week: G.week || 0,
    pending: true,
    candidates: cands,
    text,
    choices,
    safe: "decline",
  };
  p.life.discipleOfferYear = G.L.year;
  return {
    offer: p.life.discipleOffer,
    news: [{ type: "disciple", text: "若手選手から弟子入りの申し出があった（ホームから選ぶ）" }],
  };
}

/** 指定した選手を弟子にとる */
export function acceptDisciple(G, targetId, cfg = CONFIG) {
  const L = G?.L;
  const p = L?.players?.[G.heroId];
  if (!p || !p.life) throw new Error("主人公が見つからない");
  ensureDisciple(p);
  if (hasActiveDisciple(p)) throw new Error("すでに弟子がいる");
  const dp = L.players?.[targetId];
  if (!dp || dp.hero || dp.teamId !== p.teamId) throw new Error("同じ球団の若手が見つからない");

  const preMilestones = [];
  if (dp.level === "active" || (dp.s?.g || 0) > 0) preMilestones.push("active");
  if ((dp.role || "f") !== "p" && ((dp.c?.hr || 0) + (dp.s?.hr || 0)) >= 1) preMilestones.push("firstHr");
  if ((dp.role || "f") === "p" && ((dp.c?.w || 0) + (dp.s?.w || 0)) >= 1) preMilestones.push("firstWin");

  p.life.disciple = {
    id: dp.id,
    name: dp.name,
    since: L.year || 1,
    pos: dp.pos,
    role: dp.role || "f",
    lessons: 0,
    milestones: [],
    preMilestones,
  };
  return p.life.disciple;
}

/** 「弟子入りの申し出」に答える */
export function answerDiscipleOffer(G, choice, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  const d = pendingDiscipleOffer(p);
  if (!d) throw new Error("弟子入りの申し出はありません");
  const matched = d.choices.find((c) => c.id === choice);
  if (!matched) throw new Error(`選べない：${choice}`);
  d.pending = false;
  p.life.discipleOffer = null;

  if (choice === "decline") {
    return [{ type: "disciple", text: "弟子入りの申し出は今回見送ることにした" }];
  }
  const targetId = matched.candidateId != null ? matched.candidateId : Number(String(choice).replace(/^pick:/, ""));
  acceptDisciple(G, targetId, cfg);
  const dp = G.L.players[targetId];
  return [{ type: "disciple", discipleId: targetId, text: `${dp.name}（${dp.age}歳・${dp.pos}）を弟子にとった！` }];
}

/** おまかせ用：申し出があれば候補の1人目を受ける */
export function autoAnswerDiscipleOffer(G, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  const d = pendingDiscipleOffer(p);
  if (!d) return [];
  const firstPick = d.choices.find((c) => c.id.startsWith("pick:"));
  return answerDiscipleOffer(G, firstPick ? firstPick.id : (d.safe || "decline"), cfg);
}

/** 週・年の終わりに未回答なら見送りで解決する */
export function expireDiscipleOffer(G, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  const d = pendingDiscipleOffer(p);
  if (!d) return [];
  return answerDiscipleOffer(G, d.safe || "decline", cfg);
}

/** 主人公から弟子へ伝授しうる通常特殊能力の一覧（minus・極意特能・heroOnly は対象外） */
export function teachableToDisciple(hero, disciple, cfg = CONFIG) {
  if (!hero || !hero.skills || !disciple) return [];
  const role = disciple.role || "f";
  return cfg.skills.defs.filter((d) => {
    const v = hero.skills[d.id];
    if (!v || d.kind === "minus" || d.kind === "super" || d.heroOnly || !forRole(d, role)) return false;
    if (d.kind === "grade") return grade(hero, d.id, cfg) > 0 && grade(disciple, d.id, cfg) < grade(hero, d.id, cfg);
    return !has(disciple, d.id);
  });
}

/** 親密度に応じた、主人公から弟子への特殊能力伝授確率 */
export function discipleTeachChance(affinity, cfg = CONFIG) {
  const D = cfg.disciple || {};
  const M = cfg.practice?.mates || {};
  const minAff = D.teachSkillMinAffinity ?? 50;
  const maxAff = M.affinityMax ?? 100;
  if ((affinity || 0) < minAff) return 0;
  const ratio = clamp((affinity - minAff) / Math.max(1, maxAff - minAff), 0, 1);
  const base = D.teachSkillBaseChance ?? 0.08;
  const max = D.teachSkillMaxChance ?? 0.25;
  return base + (max - base) * ratio;
}

/** 主人公の特殊能力を弟子に伝授する判定（逆向き tryTeachSkill） */
export function tryTeachDiscipleSkill(hero, disciple, rng, cfg = CONFIG) {
  const cand = teachableToDisciple(hero, disciple, cfg);
  if (!cand.length) return null;
  const chance = discipleTeachChance(mateAffinity(hero, disciple), cfg);
  if (!(chance > 0) || !rng.chance(chance)) return null;
  const d = rng.pick(cand);
  disciple.skills = disciple.skills || {};
  disciple.skills[d.id] = hero.skills[d.id];
  if (d.id === "rival" && disciple.rivalTeam == null) {
    disciple.rivalTeam = hero.rivalTeam != null && hero.rivalTeam !== disciple.teamId
      ? hero.rivalTeam
      : pickRivalTeam(rng, disciple, cfg);
  }
  const rn = d.id === "rival" && disciple.rivalTeam != null && cfg.skills.rivalTeamNames
    ? cfg.skills.rivalTeamNames[disciple.rivalTeam]
    : null;
  const opp = !rn && d.id === "rival" && disciple.rivalTeam != null
    ? (cfg.teams || []).find((x) => x.id === disciple.rivalTeam)
    : null;
  const disp = skillDisplayName(d.id, disciple, cfg);
  const gradeStr = typeof hero.skills[d.id] === "string" ? hero.skills[d.id] : null;
  const gradeText = gradeStr ? ` ${gradeStr}` : "";
  const oppText = opp ? `（対${opp.nickname}）` : "";
  return {
    skillId: d.id,
    toId: disciple.id,
    toName: disciple.name,
    fromId: hero.id,
    fromName: hero.name,
    skillName: disp,
    grade: gradeStr,
    text: `弟子・${disciple.name}が特殊能力「${disp}${gradeText}${oppText}」を受け継いだ！`,
  };
}

function npcAbilityCap(player, key, cfg = CONFIG) {
  const pot = player.pot && player.pot[key] != null ? player.pot[key] : cfg.ability.max;
  return Math.min(cfg.ability.max, Math.max(player.ab[key] ?? 0, pot));
}

/** 行動「後輩に教える」の実行：主人公に経験点、弟子に得意能力+1〜2（potまで）、親密度+・逆伝授判定 */
export function performTeachDisciple(p, dp, rng, cfg = CONFIG) {
  if (!p?.life || !dp?.ab) return null;
  ensureDisciple(p);
  const D = cfg.disciple || {};
  const maxAff = cfg.practice?.mates?.affinityMax ?? 100;
  const exp = addExp(p, D.teachExp || { mnt: 12, tec: 12 }, 1, cfg);

  const keys = abilityKeys(dp.role === "p" ? "p" : "f", cfg);
  let targetKey = mateBestKey(dp, cfg);
  if (npcAbilityCap(dp, targetKey, cfg) - (dp.ab[targetKey] ?? 0) <= 1e-9) {
    const withRoom = keys
      .filter((k) => npcAbilityCap(dp, k, cfg) - (dp.ab[k] ?? 0) > 1e-9)
      .sort((a, b) => (dp.ab[b] ?? 0) - (dp.ab[a] ?? 0));
    if (withRoom.length) targetKey = withRoom[0];
  }

  const [gMin, gMax] = D.teachGain || [1, 2];
  const rawGain = rng ? rng.int(gMin, gMax) : gMin;
  const room = Math.max(0, npcAbilityCap(dp, targetKey, cfg) - (dp.ab[targetKey] ?? 0));
  const add = Math.min(rawGain, room);
  const actualGain = add > 0 ? addAbility(dp, targetKey, add, cfg) : 0;
  if (actualGain > 0 && dp.role === "p" && targetKey === "breaking") {
    fitPitches(dp, cfg);
  }

  const affBefore = mateAffinity(p, dp);
  const taught = rng ? tryTeachDiscipleSkill(p, dp, rng, cfg) : null;
  if (!p.life.mates || typeof p.life.mates !== "object") p.life.mates = {};
  p.life.mates[dp.id] = clamp((p.life.mates[dp.id] || 0) + (D.teachAffinity ?? 6), 0, maxAff);
  const affAfter = p.life.mates[dp.id];
  if (p.life.disciple && p.life.disciple.id === dp.id) {
    p.life.disciple.lessons = (p.life.disciple.lessons || 0) + 1;
  }

  return {
    discipleId: dp.id,
    discipleName: dp.name,
    key: targetKey,
    gain: Math.round(actualGain * 10) / 10,
    exp,
    affinityBefore: affBefore,
    affinityAfter: affAfter,
    taught,
  };
}

/** 行動「後輩と食事」の実行：親密度を大きく上げる */
export function performDiscipleMeal(p, dp, cfg = CONFIG) {
  if (!p?.life || !dp) return null;
  ensureDisciple(p);
  const D = cfg.disciple || {};
  const maxAff = cfg.practice?.mates?.affinityMax ?? 100;
  const affBefore = mateAffinity(p, dp);
  if (!p.life.mates || typeof p.life.mates !== "object") p.life.mates = {};
  p.life.mates[dp.id] = clamp((p.life.mates[dp.id] || 0) + (D.mealAffinity ?? 12), 0, maxAff);
  return {
    discipleId: dp.id,
    discipleName: dp.name,
    affinityBefore: affBefore,
    affinityAfter: p.life.mates[dp.id],
  };
}

/** 弟子の卒業判定（引退・移籍／退団・30歳到達） */
export function checkDiscipleGraduation(G, cfg = CONFIG, opts = {}) {
  const L = G?.L;
  const p = L?.players?.[G.heroId];
  if (!p?.life) return [];
  ensureDisciple(p);
  const d = p.life.disciple;
  if (!d) return [];

  const dp = L.players?.[d.id];
  const gradAge = cfg.disciple?.graduateAge ?? 30;
  let reason = null;
  if (!dp) reason = "retired";
  else if (dp.teamId !== p.teamId) reason = "leftTeam";
  else if (dp.age >= gradAge) reason = "age";
  if (!reason) return [];

  p.life.disciplesPast.push({
    id: d.id,
    name: d.name,
    since: d.since,
    graduatedYear: opts.year ?? L.year ?? 1,
    reason,
    pos: dp?.pos || d.pos,
    role: dp?.role || d.role || "f",
    lessons: d.lessons || 0,
    milestones: Array.isArray(d.milestones) ? [...d.milestones] : [],
    hadTitle: Array.isArray(d.milestones) && d.milestones.some((m) => String(m).startsWith("title:")),
  });
  p.life.disciple = null;

  const text = reason === "retired"
    ? `弟子・${d.name}が現役を引退し、弟子を卒業した`
    : reason === "leftTeam"
      ? `チームが変わったため、弟子・${d.name}が弟子を卒業した`
      : `弟子・${d.name}が${dp.age}歳を迎え、一人前として卒業した`;
  return [{ type: "disciple", discipleId: d.id, graduated: true, reason, text }];
}

/** 弟子の節目を判定し、ごほうび・新聞・アルバムを記録する */
export function checkDiscipleMilestones(G, cfg = CONFIG, opts = {}) {
  const L = G?.L;
  const p = L?.players?.[G.heroId];
  if (!p?.life) return [];
  ensureDisciple(p);
  const d = p.life.disciple;
  if (!d) return [];
  const dp = L.players?.[d.id];
  if (!dp || dp.teamId !== p.teamId) return [];

  d.milestones = Array.isArray(d.milestones) ? d.milestones : [];
  d.preMilestones = Array.isArray(d.preMilestones) ? d.preMilestones : [];
  const seen = new Set([...d.milestones, ...d.preMilestones]);
  const events = [];
  const year = L.year || 1;
  const week = opts.week ?? G.week ?? 0;

  if (!seen.has("active") && (dp.level === "active" || (dp.s?.g || 0) > 0)) {
    events.push({ key: "active", kind: "active", label: "一軍昇格" });
  }
  if ((dp.role || "f") !== "p" && !seen.has("firstHr") && ((dp.c?.hr || 0) + (dp.s?.hr || 0)) >= 1) {
    events.push({ key: "firstHr", kind: "firstHr", label: "プロ初本塁打" });
  }
  if ((dp.role || "f") === "p" && !seen.has("firstWin") && ((dp.c?.w || 0) + (dp.s?.w || 0)) >= 1) {
    events.push({ key: "firstWin", kind: "firstWin", label: "プロ初勝利" });
  }
  if (!seen.has("qualify")) {
    const days = seasonDays(cfg);
    const qPa = Math.round((cfg.league?.qualify?.paPerGame ?? 3.1) * days);
    const qOut = Math.round((cfg.league?.qualify?.outsPerGame ?? 3) * days);
    const hit = (dp.role || "f") === "p" ? (dp.s?.out || 0) >= qOut : (dp.s?.pa || 0) >= qPa;
    if (hit) events.push({ key: "qualify", kind: "qualify", label: (dp.role || "f") === "p" ? "規定投球回到達" : "規定打席到達" });
  }
  const asKey = `allStar:${year}`;
  if (!seen.has(asKey) && L.allStar?.year === year && (L.allStar.rosters || []).some((r) => Array.isArray(r) && r.includes(dp.id))) {
    events.push({ key: asKey, kind: "allStar", label: "オールスター選出" });
  }
  const titleKey = `title:${year}`;
  const yearTitles = (dp.titles || []).filter((t) => t && t.year === year);
  if (!seen.has(titleKey) && yearTitles.length > 0) {
    events.push({ key: titleKey, kind: "title", label: yearTitles.map((t) => t.name).join("・") });
  }

  if (!events.length) return [];

  const D = cfg.disciple || {};
  const rew = D.milestoneReward || { trust: 2, image: 2 };
  const T = cfg.trust || { min: 0, max: 100 };
  const I = cfg.life?.image || { min: 0, max: 100 };
  const nm = familyName(p.name);
  const dFam = familyName(dp.name);
  const news = [];

  for (const ev of events) {
    d.milestones.push(ev.key);
    const beforeT = p.life.trust ?? 50;
    p.life.trust = clamp(beforeT + (rew.trust ?? 2), T.min ?? 0, T.max ?? 100);
    const actualT = Math.round((p.life.trust - beforeT) * 10) / 10;
    if (opts.trust && actualT > 0) {
      opts.trust.delta = Math.round((opts.trust.delta + actualT) * 10) / 10;
      opts.trust.reasons.push({ text: `弟子の活躍（${ev.label}）`, value: actualT });
    }
    p.life.image = clamp((p.life.image ?? 50) + (rew.image ?? 2), I.min ?? 0, I.max ?? 100);

    const isTitle = ev.kind === "title";
    let shardNote = "";
    if (isTitle) {
      const sh = D.titleBondShard || { kind: "bond", size: "l", count: 1 };
      addShard(p, sh.kind, sh.size, sh.count);
      shardNote = "・絆のかけら（大）";
    }

    addAlbum(p, {
      year,
      age: p.age,
      week,
      kind: isTitle ? "discipleTitle" : "discipleMilestone",
      title: `弟子・${dFam}、${ev.label}！`,
      text: `${dp.name}が${ev.label}を達成。師匠の${nm}も目を細め、ともに積み重ねた日々が実を結んだ。`,
    }, cfg);

    discipleMilestoneIssue(G, {
      kind: ev.kind,
      discipleId: dp.id,
      discipleName: dp.name,
      discipleRole: dp.role || "f",
      label: ev.label,
      week,
    }, cfg);

    news.push({
      type: "disciple",
      discipleId: dp.id,
      milestone: ev.kind,
      text: `弟子・${dp.name}が${ev.label}を達成！ 師匠の${nm}も目を細める（信頼度 +${rew.trust ?? 2}・イメージ +${rew.image ?? 2}${shardNote}）`,
    });
  }
  return news;
}
