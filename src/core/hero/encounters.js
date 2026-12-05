// 出会いイベントの共通エンジン（T-039）：人物データ駆動・良い/悪い版のシード決定・進行管理（DOM 不使用）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";
import { randomName } from "../league/names.js";
import { abilityLabel, addAbility } from "./abilities.js";
import { ENCOUNTERS, getEncounterDef } from "../encounters/index.js";
import { maybeOfferMountainCamp, pendingMountainCamp } from "./mountainCamp.js";
import { giveKeyItem, keyItemDef } from "./items.js";

const DEFAULT_STATE = () => ({
  met: false,
  metYear: null,
  chats: 0,
  regard: 0,
  lastYear: null,
  lastChatYear: null,
  lastWeek: null,
  done: false,
});

function valOrCall(v, ...args) {
  return typeof v === "function" ? v(...args) : v;
}

function formatLineText(text, profile) {
  if (!text) return "";
  return String(text)
    .replaceAll("{name}", profile.name || "")
    .replaceAll("{meetName}", profile.meetName || profile.name || "")
    .replaceAll("{roleLabel}", profile.roleLabel || "");
}

function normalizeBubble(item, profile, defaultSide = "npc") {
  if (typeof item === "string") {
    return { side: defaultSide, text: formatLineText(item, profile) };
  }
  return {
    ...item,
    side: item.side || defaultSide,
    text: formatLineText(item.text, profile),
  };
}

function pickClueLine(stageData, good, rng, cfg) {
  if (!stageData) return null;
  const prob = good ? (cfg.encounters?.clueChanceGood ?? 0.2) : (cfg.encounters?.clueChanceBad ?? 0.55);
  const pool = good ? stageData.clueGood : stageData.clueBad;
  if (!pool || (Array.isArray(pool) && !pool.length)) return null;
  if (!rng.chance(prob)) return null;
  const raw = Array.isArray(pool) ? rng.pick(pool) : pool;
  if (!raw) return null;
  if (typeof raw === "string") return { side: "npc", expression: "normal", text: raw };
  return { side: raw.side || "npc", expression: raw.expression || "normal", text: raw.text };
}

/** プレイヤの life.encounters を補完して返す */
export function ensureEncounters(p) {
  if (!p?.life) return {};
  if (!p.life.encounters || typeof p.life.encounters !== "object") p.life.encounters = {};
  if (p.life.encounterPending === undefined) p.life.encounterPending = null;
  return p.life.encounters;
}

/** 指定人物の進み具合オブジェクトを取得（まだなければ初期値を返す。create=true なら保存もする） */
export function encounterState(p, id, create = false) {
  const map = ensureEncounters(p);
  if (!map[id]) {
    const st = DEFAULT_STATE();
    if (create && p?.life) map[id] = st;
    return st;
  }
  return map[id];
}

/** 返答待ちの出会いイベント（会話）を返す */
export function pendingEncounter(p) {
  const pend = p?.life?.encounterPending;
  return pend && pend.id && pend.stage ? pend : null;
}

/**
 * プレイのシードと人物定義から、そのプレイでの正体（良い/悪い・名前・顔）を決める。
 * G.rng は消費しない。
 */
export function resolveEncounterProfile(GOrSeed, def, cfg = CONFIG) {
  if (!def) return null;
  const seed = typeof GOrSeed === "string" ? GOrSeed : (GOrSeed?.seed || "enc");
  const rng = Rng.fromSeed(`${seed}-enc-profile-${def.id}`);
  if (def.fixedIdentity) {
    const badChance = def.goodOnly ? 0 : (def.badChance ?? 0);
    const good = badChance <= 0 ? true : !rng.chance(badChance);
    return {
      id: def.id,
      good,
      name: def.name || def.roleLabel || def.id,
      meetName: def.meetName || def.name || def.roleLabel || def.id,
      roleLabel: def.roleLabel || def.name || def.id,
      face: { ...(def.face || { kind: "reporter", seed: `enc-${def.id}` }) },
    };
  }
  const badChance = def.goodOnly ? 0 : (def.badChance ?? cfg.encounters?.defaultBadChance ?? 0.25);
  const good = badChance <= 0 ? true : !rng.chance(badChance);
  const gender = def.gender || (rng.chance(0.5) ? "female" : "male");
  const name = def.name || randomName(rng, gender);
  const faceBase = def.face || {};
  const face = {
    kind: faceBase.kind || "mob",
    ...faceBase,
    gender: faceBase.gender || gender,
    seed: `enc-${def.id}-${rng.int(100000, 999999)}`,
  };
  return {
    id: def.id,
    good,
    name,
    meetName: def.meetName || def.roleLabel || name,
    roleLabel: def.roleLabel || def.meetName || name,
    face,
  };
}

/** 同時に進んでいる物語の人数（出会い済み・未完了＋返答待ちの新規出会い） */
export function activeEncounterCount(p) {
  const map = p?.life?.encounters || {};
  let count = 0;
  for (const st of Object.values(map)) {
    if (st && st.met && !st.done) count++;
  }
  const pend = pendingEncounter(p);
  if (pend && pend.stage === "meet" && !map[pend.id]?.met) count++;
  return count;
}

/** その年に始まった新しい出会いの人数 */
export function newEncountersInYear(p, year) {
  const map = p?.life?.encounters || {};
  let count = 0;
  for (const st of Object.values(map)) {
    if (st && st.met && st.metYear === year) count++;
  }
  const pend = pendingEncounter(p);
  if (pend && pend.stage === "meet" && pend.year === year && !map[pend.id]?.met) count++;
  return count;
}

function getStageSpec(def, pending) {
  if (!def || !def.stages || !pending) return null;
  if (pending.stage === "meet") return def.stages.meet || null;
  if (pending.stage === "chat") {
    const list = def.stages.chats || [];
    return list[pending.chatIndex ?? 0] || null;
  }
  if (pending.stage === "main") return def.stages.main || null;
  return null;
}

/** 返答待ちイベントから、画面に出す会話データ（吹き出し・選択肢・顔・背景）を組み立てる */
export function buildEncounterConversation(G, pending, cfg = CONFIG, defs = ENCOUNTERS) {
  const p = G?.L?.players ? G.L.players[G.heroId] : G;
  const def = getEncounterDef(pending?.id, defs);
  if (!def || !pending) return null;
  const profile = resolveEncounterProfile(G, def, cfg);
  const stageSpec = getStageSpec(def, pending);
  if (!stageSpec) return null;

  const speakerName = pending.stage === "meet" ? profile.meetName : profile.name;
  const baseLines = (stageSpec.lines || []).map((l) => normalizeBubble(l, profile));
  const lines = [...baseLines];
  if (pending.clueLine) {
    const clue = normalizeBubble(pending.clueLine, profile);
    const insertAt = Math.max(0, lines.length - 1);
    lines.splice(insertAt, 0, clue);
  }
  if (pending.earlyGain && pending.earlyGain.text) {
    lines.push({ side: "note", text: formatLineText(pending.earlyGain.text, profile) });
  }
  const choices = (stageSpec.choices || []).map((c) => ({
    ...c,
    label: formatLineText(c.label, profile),
    sub: c.sub ? formatLineText(c.sub, profile) : undefined,
    right: c.right ? formatLineText(c.right, profile) : undefined,
  }));

  return {
    id: def.id,
    stage: pending.stage,
    speakerName,
    profile,
    face: profile.face,
    scene: stageSpec.scene || { sceneId: "farmField", time: "day" },
    lines,
    choices,
    player: p,
  };
}

function applyEncounterEffect(p, eff, cfg, ctx = {}) {
  if (!eff || !p?.life) return [];
  const notes = [];
  if (typeof eff.money === "number" && eff.money !== 0) {
    p.life.money = Math.max(0, (p.life.money || 0) + eff.money);
    notes.push(eff.money > 0 ? `貯金 +${eff.money}万円` : `貯金 −${Math.abs(eff.money)}万円`);
  }
  if (typeof eff.motivation === "number" && eff.motivation !== 0) {
    p.life.motivation = clamp((p.life.motivation ?? 50) + eff.motivation, cfg.motivation.min, cfg.motivation.max);
    notes.push(eff.motivation > 0 ? `やる気 +${eff.motivation}` : `やる気 −${Math.abs(eff.motivation)}`);
  }
  if (typeof eff.fatigue === "number" && eff.fatigue !== 0) {
    p.life.fatigue = clamp((p.life.fatigue ?? 0) + eff.fatigue, 0, cfg.fatigue.max);
    notes.push(eff.fatigue > 0 ? `疲労 +${eff.fatigue}` : `疲労 −${Math.abs(eff.fatigue)}`);
  }
  if (typeof eff.trust === "number" && eff.trust !== 0) {
    p.life.trust = clamp((p.life.trust ?? 50) + eff.trust, 0, 100);
    notes.push(eff.trust > 0 ? `信頼度 +${eff.trust}` : `信頼度 −${Math.abs(eff.trust)}`);
  }
  if (typeof eff.image === "number" && eff.image !== 0) {
    p.life.image = clamp((p.life.image ?? 50) + eff.image, cfg.life.image.min, cfg.life.image.max);
  }
  if (typeof eff.fans === "number" && eff.fans !== 0) {
    p.life.fans = Math.max(0, Math.round((p.life.fans || 0) + eff.fans));
  }
  if (eff.ability && eff.ability.key && typeof eff.ability.amount === "number") {
    const before = p.ab[eff.ability.key];
    addAbility(p, eff.ability.key, eff.ability.amount, cfg);
    const after = p.ab[eff.ability.key];
    const diff = Math.round((after - before) * 10) / 10;
    const label = abilityLabel(eff.ability.key, cfg);
    if (diff !== 0) notes.push(`${label} ${diff > 0 ? "+" : ""}${diff}`);
  }
  if (eff.injury && eff.injury.weeks > 0 && !p.life.injury) {
    p.life.injury = { id: eff.injury.id || "minor", name: eff.injury.name || "不調による離脱", weeksLeft: eff.injury.weeks, weeks: eff.injury.weeks };
    p.injured = true;
    p.life.injuries = (p.life.injuries || 0) + 1;
    notes.push(`離脱（${eff.injury.weeks}週）`);
  }
  if (eff.keyItem) {
    const kId = typeof eff.keyItem === "string" ? eff.keyItem : eff.keyItem.id;
    const itemNews = giveKeyItem(ctx.G || p, kId, { year: ctx.year ?? null, week: ctx.week ?? null, from: ctx.from || "" }, cfg);
    if (itemNews) {
      const name = keyItemDef(kId, cfg)?.name || kId;
      notes.push(`大切な持ち物「${name}」を獲得`);
      if (Array.isArray(ctx.news)) ctx.news.push(itemNews);
    }
  }
  return notes;
}

/**
 * 週の終わりに出会いイベント（出会い・仲良く・本番の誘い）の発生を判定する。
 * G.rng は一切消費しない。1週に発生するのは最大1件。
 */
export function weeklyEncounters(G, info, rng = null, cfg = CONFIG, opts = {}) {
  const p = G?.L?.players ? G.L.players[G.heroId] : G;
  if (!p?.life || !info?.phase) return { news: [], pending: null, mountainCampOffer: null };
  ensureEncounters(p);
  if (p.life.injury || (p.life.winter && p.life.winter.weeksLeft > 0)) {
    return { news: [], pending: null, mountainCampOffer: null };
  }

  const defs = opts.defs || ENCOUNTERS;
  const year = opts.year ?? G?.L?.year ?? 1;
  const week = opts.week ?? G?.week ?? info.week ?? 0;
  const phaseId = info.phase.id;
  const maxNew = cfg.encounters?.maxNewPerYear ?? 2;
  const maxActive = cfg.encounters?.maxActive ?? 2;

  // 1. 本番・誘いの時期
  for (const def of defs) {
    const offerPhases = valOrCall(def.offerPhases, cfg) || [];
    if (!offerPhases.includes(phaseId)) continue;
    if (def.offerHandler === "mountainCamp") {
      const mOffer = maybeOfferMountainCamp(G, info, rng, cfg, { year, week });
      if (mOffer) {
        return {
          mountainCampOffer: mOffer,
          pending: null,
          news: [{ type: "mountainCamp", action: "offer", text: "山奥のおっさんから、特訓の誘いが届いた（ホームから返事をする）" }],
        };
      }
      continue;
    }
    if (pendingEncounter(p) || pendingMountainCamp(p)) continue;
    const st = encounterState(p, def.id, false);
    const minChats = def.minChatsForMain ?? (def.stages?.chats?.length || 0);
    if (!st.met || st.done || st.lastWeek === week || st.lastYear === year && st.offeredYear === year) continue;
    if (st.chats < minChats) continue;
    const useRng = rng || Rng.fromSeed(`${G?.seed || "enc"}-enc-main-${def.id}-${year}-${week}`);
    const offerChance = valOrCall(def.offerChance, cfg, st) ?? 1;
    if (!useRng.chance(offerChance)) continue;

    const profile = resolveEncounterProfile(G, def, cfg);
    const clueLine = pickClueLine(def.stages?.main, profile.good, useRng, cfg);
    const pend = { id: def.id, stage: "main", year, week, clueLine };
    p.life.encounterPending = pend;
    st.offeredYear = year;
    const text = typeof def.bannerText === "function"
      ? def.bannerText("main", profile)
      : `${profile.name}から大事な話があるようだ`;
    return {
      mountainCampOffer: null,
      pending: pend,
      news: [{ type: "encounter", encounterId: def.id, stage: "main", text }],
    };
  }

  if (pendingEncounter(p) || pendingMountainCamp(p)) {
    return { news: [], pending: null, mountainCampOffer: null };
  }

  // 2. 出会い・仲良くなる時期
  for (const def of defs) {
    const meetPhases = valOrCall(def.meetPhases, cfg) || [];
    if (!meetPhases.includes(phaseId)) continue;
    const st = encounterState(p, def.id, false);
    const useRng = rng || Rng.fromSeed(`${G?.seed || "enc"}-enc-week-${def.id}-${year}-${week}`);
    const profile = resolveEncounterProfile(G, def, cfg);

    // まだ出会っていない場合：年上限・同時進行上限をチェック
    if (!st.met) {
      if (newEncountersInYear(p, year) >= maxNew) continue;
      if (activeEncounterCount(p) >= maxActive) continue;
      if (st.lastMeetCheckYear === year && def.meetOncePerYear) continue;
      const meetChance = valOrCall(def.meetChance, cfg, st) ?? 0;
      if (!useRng.chance(meetChance)) continue;

      const clueLine = pickClueLine(def.stages?.meet, profile.good, useRng, cfg);
      const pend = { id: def.id, stage: "meet", year, week, clueLine };
      p.life.encounterPending = pend;
      const text = typeof def.newsText === "function"
        ? def.newsText("meet", profile)
        : `${profile.meetName}と出会った`;
      return {
        mountainCampOffer: null,
        pending: pend,
        news: [{ type: "encounter", encounterId: def.id, stage: "meet", text }],
      };
    }

    // 出会い済み：仲良くなる会話（最大回数未満かつまだ完了していない、または反復キャラ）
    const chatList = def.stages?.chats || [];
    const maxChats = Math.min(chatList.length, valOrCall(def.maxChats, cfg, st) ?? chatList.length);
    if ((!st.done || def.repeatable) && st.chats < maxChats && !(st.lastYear === year && st.lastWeek === week)) {
      const chatChance = valOrCall(def.chatChance, cfg, st) ?? 0;
      if (!useRng.chance(chatChance)) continue;

      const chatIndex = st.chats;
      const stageData = chatList[chatIndex];
      const clueLine = pickClueLine(stageData, profile.good, useRng, cfg);
      let earlyGain = null;
      if (!profile.good && stageData?.earlyGain && useRng.chance(cfg.encounters?.earlyGainChanceBad ?? 0.4)) {
        earlyGain = stageData.earlyGain;
      }
      const pend = { id: def.id, stage: "chat", chatIndex, year, week, clueLine, earlyGain };
      p.life.encounterPending = pend;
      const text = typeof def.newsText === "function"
        ? def.newsText("chat", profile)
        : `${profile.name}と再び顔を合わせた`;
      return {
        mountainCampOffer: null,
        pending: pend,
        news: [{ type: "encounter", encounterId: def.id, stage: "chat", chatIndex, text }],
      };
    }
  }

  return { news: [], pending: null, mountainCampOffer: null };
}

/**
 * 返答待ちの出会いイベントに答える。
 */
export function answerEncounter(G, choiceId, rng = null, cfg = CONFIG, defs = ENCOUNTERS) {
  const p = G?.L?.players ? G.L.players[G.heroId] : G;
  const pending = pendingEncounter(p);
  if (!pending) throw new Error("返答待ちの出会いイベントがない");

  const def = getEncounterDef(pending.id, defs);
  if (!def) throw new Error(`不明な出会いイベント: ${pending.id}`);

  const stageSpec = getStageSpec(def, pending);
  const choices = stageSpec?.choices || [];
  const choice = choices.find((c) => c.id === choiceId) || (choices.length ? choices[0] : null);
  if (!choice || (choiceId && choice.id !== choiceId)) {
    throw new Error(`選べない返事：${choiceId}`);
  }

  const profile = resolveEncounterProfile(G, def, cfg);
  const st = encounterState(p, def.id, true);
  const year = pending.year ?? G?.L?.year ?? 1;
  const week = pending.week ?? G?.week ?? 0;
  const useRng = rng || Rng.fromSeed(`${G?.seed || "enc"}-enc-ans-${def.id}-${pending.stage}-${year}-${week}`);

  p.life.encounterPending = null;
  const reply = [];
  const news = [];
  let outcome = null;

  if (pending.stage === "meet") {
    if (choice.decline) {
      st.done = true;
      st.lastYear = year;
      st.lastWeek = week;
      outcome = { kind: "declined", good: profile.good };
    } else {
      st.met = true;
      if (st.metYear == null) st.metYear = year;
      st.done = false;
      st.regard = (st.regard || 0) + (choice.regardDelta || 0);
      st.lastYear = year;
      st.lastWeek = week;
      outcome = { kind: "met", regard: st.regard, regardDelta: choice.regardDelta || 0 };
    }
    for (const r of choice.reply || []) reply.push(normalizeBubble(r, profile));
    news.push({
      type: "encounter",
      encounterId: def.id,
      stage: "meet",
      text: formatLineText(choice.newsText || `${profile.meetName}と出会った`, profile),
    });
  } else if (pending.stage === "chat") {
    st.chats = (st.chats || 0) + 1;
    st.regard = (st.regard || 0) + (choice.regardDelta || 0);
    st.lastYear = year;
    st.lastChatYear = year;
    st.lastWeek = week;
    if (def.repeatable) st.done = false;
    const earlyNotes = pending.earlyGain ? applyEncounterEffect(p, pending.earlyGain.effect, cfg, { G, year, week, from: profile.name, news }) : [];
    for (const r of choice.reply || []) reply.push(normalizeBubble(r, profile));
    outcome = { kind: "chat", chats: st.chats, regard: st.regard, regardDelta: choice.regardDelta || 0, earlyNotes };
    news.push({
      type: "encounter",
      encounterId: def.id,
      stage: "chat",
      text: formatLineText(choice.newsText || `${profile.name}と話した`, profile),
    });
  } else if (pending.stage === "main") {
    st.lastYear = year;
    st.lastWeek = week;
    st.done = true;
    if (choice.decline) {
      const dec = stageSpec.declineResult || {};
      for (const r of (dec.reply || choice.reply || [])) reply.push(normalizeBubble(r, profile));
      outcome = { kind: "declined", avoidedLoss: !profile.good, effectNotes: [] };
      news.push({
        type: "encounter",
        encounterId: def.id,
        stage: "main",
        action: "declined",
        text: formatLineText(dec.newsText || choice.newsText || `${profile.name}の話を断った`, profile),
      });
    } else if (typeof def.resolveMain === "function") {
      const custom = def.resolveMain(G, { p, profile, state: st, pending, choice, rng: useRng, cfg }) || {};
      for (const r of (custom.reply || [])) reply.push(normalizeBubble(r, profile));
      for (const n of (custom.news || [])) news.push(n);
      outcome = custom.outcome || { kind: custom.success ? "goodSuccess" : "badResult" };
    } else {
      let spec;
      let kind;
      if (profile.good) {
        const missProb = def.goodMissChance ?? cfg.encounters?.goodMissChance ?? 0.15;
        if (stageSpec.goodMiss && useRng.chance(missProb)) {
          spec = stageSpec.goodMiss;
          kind = "goodMiss";
        } else {
          spec = stageSpec.goodSuccess;
          kind = "goodSuccess";
        }
      } else {
        spec = stageSpec.badResult;
        kind = "badResult";
      }
      const effectNotes = applyEncounterEffect(p, spec?.effect, cfg, { G, year, week, from: profile.name, news });
      const reward = spec?.reward || (kind === "goodSuccess" ? def.reward : null);
      let grantedKeyItem = null;
      if (reward?.keyItem) {
        const itemNews = giveKeyItem(G, reward.keyItem, { year, week, from: profile.name, ...(reward.name ? { name: reward.name } : {}) }, cfg);
        if (itemNews) {
          const itemName = keyItemDef(reward.keyItem, cfg)?.name || reward.name || reward.keyItem;
          effectNotes.push(`大切な持ち物「${itemName}」を獲得`);
          news.push(itemNews);
        }
        grantedKeyItem = reward.keyItem;
      }
      for (const r of (spec?.reply || choice.reply || [])) reply.push(normalizeBubble(r, profile));
      outcome = { kind, good: profile.good, effectNotes, ...(grantedKeyItem ? { keyItem: grantedKeyItem } : {}) };
      news.push({
        type: "encounter",
        encounterId: def.id,
        stage: "main",
        action: kind,
        text: formatLineText(spec?.newsText || `${profile.name}との一件が決着した`, profile),
      });
    }
  }

  return {
    id: def.id,
    stage: pending.stage,
    profile,
    speech: choice.speech ? formatLineText(choice.speech, profile) : choice.label,
    reply,
    outcome,
    state: { ...st },
    news,
  };
}

/** 週を越した／年を越したときに未回答の出会いイベントを整理する */
export function expireEncounterPending(p, cfg = CONFIG, defs = ENCOUNTERS) {
  const pend = pendingEncounter(p);
  if (!pend) return [];
  const def = getEncounterDef(pend.id, defs);
  p.life.encounterPending = null;
  if (!def) return [];

  const profile = resolveEncounterProfile(p, def, cfg);
  if (pend.stage === "meet" && def.onExpireMeet === "default") {
    const st = encounterState(p, def.id, true);
    st.met = true;
    if (st.metYear == null) st.metYear = pend.year ?? 1;
    st.done = false;
    st.lastYear = pend.year ?? st.lastYear;
    st.lastWeek = pend.week ?? st.lastWeek;
    return [];
  }
  if (pend.stage === "main") {
    const st = encounterState(p, def.id, true);
    if (!def.repeatable) st.done = true;
    return [{
      type: "encounter",
      encounterId: def.id,
      stage: "main",
      action: "expired",
      text: `${profile.name}の話は返事を見送った`,
    }];
  }
  return [];
}
