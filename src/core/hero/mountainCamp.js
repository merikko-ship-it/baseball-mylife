// 秘境の特訓と「伝説の練習ノート」（T-031）：計算と判定のみ（DOM 不使用）。数値は CONFIG.mountainCamp、乱数は Rng
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";
import { forRole, grade, has, pickRivalTeam, skillDisplayName } from "../league/skills.js";
import { heroKeys, abilityLabel, addAbility, forteGrowthMul } from "./abilities.js";
import { breakWall } from "./slot.js";
import { mountainCampIssue } from "../newspaper.js";

/** 伝説の練習ノートを持っているか */
export function hasLegendNote(p) {
  return Boolean(p?.life?.legendNote);
}

/**
 * 伝説の練習ノートを授ける（持てるのは1冊まで）。
 * すでに持っていれば null、新しく手に入れたらお知らせ1件を返す。
 * @param {"lastLesson" | "winter"} source
 */
export function grantLegendNote(p, source, meta = {}) {
  if (!p?.life || hasLegendNote(p)) return null;
  p.life.legendNote = true;
  const text = source === "lastLesson"
    ? (meta.mentorName
      ? `先輩・${meta.mentorName}から「伝説の練習ノート」を託された！`
      : "先輩から「伝説の練習ノート」を託された！")
    : "ウインターリーグでの大活躍が認められ、「伝説の練習ノート」を手に入れた！";
  return { type: "mountainCamp", action: "note", source, text };
}

/** 返答待ちの秘境の特訓の誘い（あれば返す） */
export function pendingMountainCamp(p) {
  const offer = p?.life?.mountainCampOffer;
  return offer && offer.pending ? offer : null;
}

/** オフの1週あたりの発生確率（offerWeeks 週合計で annualChance になるように換算） */
export function mountainCampWeekChance(cfg = CONFIG) {
  const M = cfg.mountainCamp || {};
  const annual = M.annualChance ?? 0.25;
  const weeks = Math.max(1, M.offerWeeks ?? 2);
  if (annual <= 0) return 0;
  if (annual >= 1) return 1;
  return 1 - Math.pow(1 - annual, 1 / weeks);
}

/**
 * オフの週に、秘境の特訓の誘いを出すか判定する。
 * 年に1回まで・ケガ中／ウインターリーグ中／最終週は判定しない。G.rng は消費しない。
 */
export function maybeOfferMountainCamp(GOrP, info, rng = null, cfg = CONFIG, meta = {}) {
  const G = GOrP && GOrP.L && GOrP.L.players ? GOrP : null;
  const p = G ? G.L.players[G.heroId] : GOrP;
  if (!p?.life || !info?.phase || info.phase.id !== "offseason") return null;
  const offerWeeks = cfg.mountainCamp?.offerWeeks ?? Math.max(1, info.phase.weeks - 1);
  if (info.weekInPhase >= offerWeeks) return null;
  if (p.life.injury || (p.life.winter && p.life.winter.weeksLeft > 0)) return null;
  if (pendingMountainCamp(p)) return null;

  const year = meta.year ?? G?.L?.year ?? 1;
  const week = meta.week ?? G?.week ?? info.week ?? 0;
  if (p.life.mountainCampYear === year) return null;

  const useRng = rng || Rng.fromSeed(`${G?.seed || "mcamp"}-mcamp-offer-${year}-${week}`);
  if (!useRng.chance(mountainCampWeekChance(cfg))) return null;

  p.life.mountainCampYear = year;
  const offer = { pending: true, year, week };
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
  return [{ type: "mountainCamp", action: "expired", text: "謎の元名選手の地獄の特訓の誘いは期限を過ぎ、見送った" }];
}

function abilityCandidates(p, cfg) {
  const max = cfg.ability.max;
  return heroKeys(p, cfg).filter((k) => {
    if (p.ab[k] >= max - 1e-9) return false;
    if (k === "breaking" && p.role === "p" && p.hero && Array.isArray(p.pitches)) {
      return p.pitches.some((x) => x.lv < 7);
    }
    return true;
  });
}

function skillCandidates(p, cfg) {
  const supers = [];
  const normals = [];
  for (const d of cfg.skills.defs) {
    if (d.kind === "minus" || !forRole(d, p.role)) continue;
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
    if (k === "breaking" && p.role === "p" && p.hero && Array.isArray(p.pitches)) {
      return p.pitches.some((x) => x.lv > 1);
    }
    return true;
  });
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

  if (choice === "decline") {
    p.life.mountainCampOffer = null;
    return {
      choice: "decline",
      accepted: false,
      usedNote: false,
      success: false,
      news: [{ type: "mountainCamp", action: "declined", text: "山奥の謎の元名選手の地獄の特訓は辞退した" }],
    };
  }

  if (choice !== "accept") throw new Error(`選べない：${choice}`);
  if (useNote && !hasLegendNote(p)) throw new Error("伝説の練習ノートを持っていない");

  const M = cfg.mountainCamp;
  if (useNote) p.life.legendNote = false;
  p.life.mountainCampOffer = null;

  const useRng = rng || Rng.fromSeed(`${G?.seed || "mcamp"}-mcamp-ans-${offer.year ?? 0}-${offer.week ?? 0}-${useNote ? "n" : "b"}`);
  const rate = useNote ? M.noteSuccessChance : M.baseSuccessChance;
  const success = useRng.chance(rate);

  let result;
  if (success) {
    const abCand = abilityCandidates(p, cfg);
    const { supers, normals } = skillCandidates(p, cfg);
    const hasSkills = supers.length > 0 || normals.length > 0;
    const pickAbility = abCand.length > 0 && (!hasSkills || useRng.chance(M.abilityChance));

    if (pickAbility) {
      const withRoom = abCand.filter((k) => ((p.pot && p.pot[k]) ?? 0) - p.ab[k] > 1e-9);
      const key = useRng.pick(withRoom.length ? withRoom : abCand);
      const rawGain = useRng.int(M.abilityGain[0], M.abilityGain[1]) * forteGrowthMul(p, key, cfg);
      const before = p.ab[key];
      const gain = addAbility(p, key, rawGain, cfg);
      breakWall(p, key, gain);
      const after = p.ab[key];
      const name = abilityLabel(key, cfg);
      const gInt = Math.round(gain * 10) / 10;
      const noteTag = useNote ? "伝説の練習ノートを手に挑んだ" : "山奥での";
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: true,
        reward: "ability",
        key,
        name,
        before,
        after,
        gain,
        news: [{ type: "mountainCamp", action: "success", text: `${noteTag}秘境の特訓が実を結んだ！ ${name} +${gInt}（${Math.floor(before)}→${Math.floor(after)}）` }],
      };
    } else if (hasSkills) {
      const pickSuper = supers.length > 0 && (!normals.length || useRng.chance(M.superSkillChance));
      const d = useRng.pick(pickSuper ? supers : normals);
      const sk = applySkillReward(p, d, useRng, cfg);
      const noteTag = useNote ? "伝説の練習ノートを手に挑んだ" : "山奥での";
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: true,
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
        reward: "motivation",
        news: [{ type: "mountainCamp", action: "success", text: "秘境の特訓をやり抜き、士気が大きく高まった！" }],
      };
    }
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
        penalty: "injury",
        weeks,
        news: [{ type: "mountainCamp", action: "fail", text: `秘境の特訓は過酷すぎた…足腰を痛めて離脱（${weeks}週）` }],
      };
    } else {
      const key = useRng.pick(downCand);
      const rawLoss = useRng.int(M.failAbilityLoss[0], M.failAbilityLoss[1]);
      const before = p.ab[key];
      const delta = addAbility(p, key, -rawLoss, cfg);
      const after = p.ab[key];
      const loss = Math.max(0, Math.round((before - after) * 10) / 10);
      const name = abilityLabel(key, cfg);
      result = {
        choice: "accept",
        accepted: true,
        usedNote: useNote,
        success: false,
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

  if (G) mountainCampIssue(G, result);
  return result;
}
