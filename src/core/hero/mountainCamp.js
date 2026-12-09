// 秘境の特訓と「伝説の練習ノート」（T-031 / T-039）：計算と判定のみ（DOM 不使用）。数値は CONFIG.mountainCamp、乱数は Rng
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";
import { forRole, grade, has, pickRivalTeam, skillDisplayName } from "../league/skills.js";
import { heroKeys, abilityLabel, addAbility, forteGrowthMul } from "./abilities.js";
import { mountainCampIssue } from "../newspaper.js";
import { pickOldMasterResultLine } from "../encounters/oldMaster.js";
import { hasKeyItem, giveKeyItem, removeKeyItem } from "./items.js";
import { addAlbum } from "./album.js";
import { familyName } from "../names.js";

/** 伝説の練習ノートを持っているか */
export function hasLegendNote(p) {
  return hasKeyItem(p, "legendNote");
}

/**
 * 伝説の練習ノートを授ける（持てるのは1冊まで）。
 * すでに持っていれば null、新しく手に入れたらお知らせ1件を返す。
 * @param {"lastLesson" | "winter"} source
 */
export function grantLegendNote(p, source, meta = {}) {
  if (!p?.life || hasLegendNote(p)) return null;
  const text = source === "lastLesson"
    ? (meta.mentorName
      ? `先輩・${meta.mentorName}から「伝説の練習ノート」を託された！`
      : "先輩から「伝説の練習ノート」を託された！")
    : "ウインターリーグでの大活躍が認められ、「伝説の練習ノート」を手に入れた！";
  const from = source === "lastLesson" ? (meta.mentorName ? `先輩・${meta.mentorName}` : "先輩") : "ウインターリーグ";
  const given = giveKeyItem(p, "legendNote", { year: meta.year ?? null, week: meta.week ?? null, from, text });
  if (!given) return null;
  return { type: "mountainCamp", action: "note", source, text };
}

/** 返答待ちの秘境の特訓の誘い（あれば返す） */
export function pendingMountainCamp(p) {
  const offer = p?.life?.mountainCampOffer;
  return offer && offer.pending ? offer : null;
}

/**
 * 成功率を計算する。
 * ノート使用時は noteSuccessChance（95%）のまま。
 * 通常時は baseSuccessChance（45%）に、おっさんとの見込み1点につき +1%（最大 +6%）を加算する。
 */
export function mountainCampSuccessChance(p, useNote = false, cfg = CONFIG) {
  const M = cfg.mountainCamp || {};
  if (useNote) return M.noteSuccessChance ?? 0.95;
  const base = M.baseSuccessChance ?? 0.45;
  const regard = Math.max(0, p?.life?.encounters?.oldMaster?.regard || 0);
  const per = M.regardBonusPerPoint ?? 0.01;
  const maxBonus = M.regardMaxBonus ?? 0.06;
  const bonus = Math.min(maxBonus, regard * per);
  return Math.min(0.99, base + bonus);
}

/** オフの1週あたりの発生確率（annualProb を offerWeeks 週に換算） */
export function mountainCampWeekChance(cfg = CONFIG, annualProb = null) {
  const M = cfg.mountainCamp || {};
  const annual = annualProb != null ? annualProb : (M.annualChance ?? 0.25);
  const weeks = Math.max(1, M.offerWeeks ?? 2);
  if (annual <= 0) return 0;
  if (annual >= 1) return 1;
  return 1 - Math.pow(1 - annual, 1 / weeks);
}

function abilityCandidates(p, cfg) {
  const max = cfg.ability.max;
  return heroKeys(p, cfg).filter((k) => {
    if (p.ab[k] >= max - 1e-9) return false;
    if (k === "breaking" && (p.role === "p" || p.twoWay) && p.hero && Array.isArray(p.pitches)) {
      return p.pitches.some((x) => x.lv < 7);
    }
    return true;
  });
}

function skillCandidates(p, cfg) {
  const supers = [];
  const normals = [];
  for (const d of cfg.skills.defs) {
    if (d.kind === "minus" || d.heroOnly || !forRole(d, p.role)) continue;
    if (d.kind === "super") {
      if (!has(p, d.id)) supers.push(d);
    } else if (d.kind === "grade") {
      if (grade(p, d.id, cfg) < 3) normals.push(d);
    } else if (d.kind === "plus") {
      if (!has(p, d.id)) normals.push(d);
    }
  }
  return { supers, normals };
}

function lowerCandidates(p, cfg) {
  const min = cfg.ability.min;
  return heroKeys(p, cfg).filter((k) => {
    if (p.ab[k] <= min + 1e-9) return false;
    if (k === "breaking" && (p.role === "p" || p.twoWay) && p.hero && Array.isArray(p.pitches)) {
      return p.pitches.some((x) => x.lv > 1);
    }
    return true;
  });
}

function previewSkillLabel(p, d, cfg) {
  const disp = skillDisplayName(d.id, p, cfg);
  if (d.kind === "grade") {
    const v = grade(p, d.id, cfg) + 1;
    const letter = cfg.skills.grades[v + 3];
    return `${disp} ${letter}`;
  }
  return disp;
}

/**
 * 誘いの時点で、今回伸ばす能力／特殊能力の中身を決める。
 */
export function pickMountainCampPlan(p, rng, cfg = CONFIG) {
  const M = cfg.mountainCamp || {};
  const abCand = abilityCandidates(p, cfg);
  const { supers, normals } = skillCandidates(p, cfg);
  const hasSkills = supers.length > 0 || normals.length > 0;
  const pickAbility = abCand.length > 0 && (!hasSkills || rng.chance(M.abilityChance ?? 0.6));

  if (pickAbility) {
    const withRoom = abCand.filter((k) => cfg.ability.max - p.ab[k] > 1e-9);
    const key = rng.pick(withRoom.length ? withRoom : abCand);
    return { reward: "ability", key, name: abilityLabel(key, cfg) };
  }
  if (hasSkills) {
    const pickSuper = supers.length > 0 && (!normals.length || rng.chance(M.superSkillChance ?? 0.35));
    const d = rng.pick(pickSuper ? supers : normals);
    return {
      reward: "skill",
      skillId: d.id,
      skillLabel: previewSkillLabel(p, d, cfg),
      isSuper: d.kind === "super",
      kind: d.kind,
    };
  }
  return { reward: "motivation" };
}

function isPlanStillValid(p, plan, cfg) {
  if (!plan || !plan.reward) return false;
  if (plan.reward === "ability") {
    return abilityCandidates(p, cfg).includes(plan.key);
  }
  if (plan.reward === "skill") {
    const d = (cfg.skills?.defs || []).find((x) => x.id === plan.skillId);
    if (!d || d.kind === "minus" || !forRole(d, p.role)) return false;
    if (d.kind === "grade") return grade(p, d.id, cfg) < 3;
    return !has(p, d.id);
  }
  return plan.reward === "motivation";
}

/**
 * オフの週に、秘境の特訓の誘いを出すか判定する。
 * 年に1回まで・ケガ中／ウインターリーグ中／最終週は判定しない。G.rng は消費しない。
 * 山奥のおっさんと出会っていない人には誘いが来ない。
 * 出会った年・その年に仲良くなる会話があった年は必ず誘いが来る（最終判定週までに確定）。
 */
export function maybeOfferMountainCamp(GOrP, info, rng = null, cfg = CONFIG, meta = {}) {
  const G = GOrP && GOrP.L && GOrP.L.players ? GOrP : null;
  const p = G ? G.L.players[G.heroId] : GOrP;
  if (!p?.life || !info?.phase || info.phase.id !== "offseason") return null;
  const offerWeeks = cfg.mountainCamp?.offerWeeks ?? Math.max(1, info.phase.weeks - 1);
  if (info.weekInPhase >= offerWeeks) return null;
  if (p.life.injury || (p.life.winter && p.life.winter.weeksLeft > 0)) return null;
  if (pendingMountainCamp(p)) return null;

  const st = p.life.encounters?.oldMaster;
  if (!st || !st.met) return null;

  const year = meta.year ?? G?.L?.year ?? 1;
  const week = meta.week ?? G?.week ?? info.week ?? 0;
  if (p.life.mountainCampYear === year) return null;

  const useRng = rng || Rng.fromSeed(`${G?.seed || "mcamp"}-mcamp-offer-${year}-${week}`);
  const guaranteed = st.metYear === year || st.lastChatYear === year;
  let shouldOffer = false;
  if (guaranteed) {
    const remaining = Math.max(1, offerWeeks - info.weekInPhase);
    shouldOffer = remaining <= 1 || useRng.chance(1 / remaining);
  } else {
    const repChance = cfg.mountainCamp?.repeatChance ?? 0.35;
    shouldOffer = useRng.chance(mountainCampWeekChance(cfg, repChance));
  }
  if (!shouldOffer) return null;

  const planRng = rng || Rng.fromSeed(`${G?.seed || "mcamp"}-mcamp-plan-${year}-${week}`);
  const plan = pickMountainCampPlan(p, planRng, cfg);

  p.life.mountainCampYear = year;
  const offer = { pending: true, year, week, plan };
  p.life.mountainCampOffer = offer;
  return offer;
}

/** 週を越した／年を越したときに未回答の誘いを期限切れにする */
export function expireMountainCampOffer(p) {
  const offer = p?.life?.mountainCampOffer;
  if (!offer) return [];
  const wasPending = !!offer.pending;
  p.life.mountainCampOffer = null;
  if (!wasPending) return [];
  if (p.life?.encounters?.oldMaster) {
    p.life.encounters.oldMaster.done = true;
    p.life.encounters.oldMaster.lastYear = offer.year ?? p.life.encounters.oldMaster.lastYear ?? null;
  }
  return [{ type: "mountainCamp", action: "expired", text: "山奥のおっさんの地獄の特訓の誘いは期限を過ぎ、見送った" }];
}

function applySkillReward(p, d, rng, cfg) {
  p.skills = p.skills || {};
  if (d.kind === "grade") {
    const v = grade(p, d.id, cfg) + 1;
    const letter = cfg.skills.grades[v + 3];
    if (v === 0) delete p.skills[d.id];
    else p.skills[d.id] = letter;
    const disp = skillDisplayName(d.id, p, cfg);
    return { skillId: d.id, skillLabel: `${disp} ${letter}`, isSuper: false, grade: letter };
  }
  p.skills[d.id] = true;
  if (d.id === "rival" && p.rivalTeam == null) {
    p.rivalTeam = pickRivalTeam(rng, p, cfg);
  }
  const disp = skillDisplayName(d.id, p, cfg);
  const t = d.id === "rival" && p.rivalTeam != null && !cfg.skills?.rivalTeamNames?.[p.rivalTeam]
    ? (cfg.teams || []).find((x) => x.id === p.rivalTeam)
    : null;
  const label = t ? `${disp}（対${t.nickname}）` : disp;
  return { skillId: d.id, skillLabel: label, isSuper: d.kind === "super", grade: null };
}

/**
 * 秘境の特訓の誘いに答える
 * @param {object} GOrP G（リーグ付き）または主人公 p
 * @param {string|{choice:"accept"|"decline", useNote?:boolean}} choiceOrOpts
 */
export function answerMountainCamp(GOrP, choiceOrOpts, rng = null, cfg = CONFIG) {
  const G = GOrP && GOrP.L && GOrP.L.players ? GOrP : null;
  const p = G ? G.L.players[G.heroId] : GOrP;
  const offer = pendingMountainCamp(p);
  if (!offer) throw new Error("秘境の特訓の誘いは届いていない");

  let choice = choiceOrOpts;
  let useNote = false;
  if (choiceOrOpts && typeof choiceOrOpts === "object") {
    choice = choiceOrOpts.choice;
    useNote = Boolean(choiceOrOpts.useNote);
  } else if (choiceOrOpts === "accept-note") {
    choice = "accept";
    useNote = true;
  }

  const markEncounterDone = () => {
    if (p.life?.encounters?.oldMaster) {
      p.life.encounters.oldMaster.done = true;
      p.life.encounters.oldMaster.lastYear = offer.year ?? G?.L?.year ?? p.life.encounters.oldMaster.lastYear ?? null;
    }
  };

  const useRng = rng || Rng.fromSeed(`${G?.seed || "mcamp"}-mcamp-ans-${offer.year ?? 0}-${offer.week ?? 0}-${useNote ? "n" : "b"}`);

  if (choice === "decline") {
    p.life.mountainCampOffer = null;
    markEncounterDone();
    const out = {
      choice: "decline",
      accepted: false,
      usedNote: false,
      success: false,
      news: [{ type: "mountainCamp", action: "declined", text: "山奥のおっさんの地獄の特訓は辞退した" }],
    };
    out.resultLine = pickOldMasterResultLine(out, useRng);
    return out;
  }

  if (choice !== "accept") throw new Error(`選べない：${choice}`);
  if (useNote && !hasLegendNote(p)) throw new Error("伝説の練習ノートを持っていない");

  const M = cfg.mountainCamp;
  if (useNote) removeKeyItem(p, "legendNote");
  p.life.mountainCampOffer = null;
  markEncounterDone();

  const rate = mountainCampSuccessChance(p, useNote, cfg);
  const success = useRng.chance(rate);

  let result;
  if (success) {
    p.life.mountainCampWins = (p.life.mountainCampWins || 0) + 1;
    const plan = isPlanStillValid(p, offer.plan, cfg) ? offer.plan : pickMountainCampPlan(p, useRng, cfg);
    const campYear = G?.L?.year ?? offer.year ?? 1;
    const campWeek = G?.week ?? offer.week ?? 45;

    if (plan.reward === "ability") {
      const key = plan.key;
      const rawGain = useRng.int(M.abilityGain[0], M.abilityGain[1]) * forteGrowthMul(p, key, cfg);
      const before = p.ab[key];
      const gain = addAbility(p, key, rawGain, cfg);
      const after = p.ab[key];
      const name = abilityLabel(key, cfg);
      const gInt = Math.round(gain * 10) / 10;
      const noteTag = useNote ? "伝説の練習ノートを手に挑んだ" : "山奥での";
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: true,
        successChance: rate,
        reward: "ability",
        key,
        name,
        before,
        after,
        gain,
        news: [{ type: "mountainCamp", action: "success", text: `${noteTag}秘境の特訓が実を結んだ！ ${name} +${gInt}（${Math.floor(before)}→${Math.floor(after)}）` }],
      };
    } else if (plan.reward === "skill") {
      const d = (cfg.skills?.defs || []).find((x) => x.id === plan.skillId);
      const sk = applySkillReward(p, d, useRng, cfg);
      const noteTag = useNote ? "伝説の練習ノートを手に挑んだ" : "山奥での";
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: true,
        successChance: rate,
        reward: "skill",
        ...sk,
        news: [{ type: "mountainCamp", action: "success", text: `${noteTag}秘境の特訓で極意をつかんだ！ 特殊能力「${sk.skillLabel}」を習得` }],
      };
    } else {
      p.life.motivation = clamp((p.life.motivation ?? 50) + 15, cfg.motivation.min, cfg.motivation.max);
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: true,
        successChance: rate,
        reward: "motivation",
        news: [{ type: "mountainCamp", action: "success", text: "秘境の特訓をやり抜き、士気が大きく高まった！" }],
      };
    }
    addAlbum(p, {
      year: campYear,
      age: p.age,
      week: campWeek,
      kind: "mountainCamp",
      title: `${familyName(p.name)}、秘境の特訓を突破！`,
      text: result.news?.[0]?.text || "山奥の過酷な特訓をやり抜き、新たな境地にたどり着いた。",
      scene: "mountainCamp:success",
    }, cfg);
  } else {
    const downCand = lowerCandidates(p, cfg);
    const pickInjury = downCand.length === 0 || useRng.chance(M.failInjuryChance);
    if (pickInjury) {
      const weeks = useRng.int(M.failInjuryWeeks[0], M.failInjuryWeeks[1]);
      p.life.injury = { id: "moderate", name: "特訓での負傷", weeksLeft: weeks, weeks };
      p.injured = true;
      p.life.injuries = (p.life.injuries || 0) + 1;
      p.life.motivation = clamp((p.life.motivation ?? 50) + cfg.motivation.injury, cfg.motivation.min, cfg.motivation.max);
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: false,
        successChance: rate,
        penalty: "injury",
        weeks,
        news: [{ type: "mountainCamp", action: "fail", text: `秘境の特訓は過酷すぎた…足腰を痛めて離脱（${weeks}週）` }],
      };
    } else {
      const key = useRng.pick(downCand);
      const rawLoss = useRng.int(M.failAbilityLoss[0], M.failAbilityLoss[1]);
      const before = p.ab[key];
      addAbility(p, key, -rawLoss, cfg);
      const after = p.ab[key];
      const loss = Math.max(0, Math.round((before - after) * 10) / 10);
      const name = abilityLabel(key, cfg);
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: false,
        successChance: rate,
        penalty: "ability",
        key,
        name,
        before,
        after,
        loss,
        news: [{ type: "mountainCamp", action: "fail", text: `秘境の特訓でフォームを崩した… ${name} −${loss}（${Math.floor(before)}→${Math.floor(after)}）` }],
      };
    }
  }

  result.resultLine = pickOldMasterResultLine(result, useRng);
  if (G) mountainCampIssue(G, result);
  return result;
}
