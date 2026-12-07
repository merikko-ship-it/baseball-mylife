// src/core/hero/upgrade.js
// 経験点・極意のかけら・能力強化の純粋ロジック（DOM不使用）
import { CONFIG } from "../config.js";

const GRADES = ["G", "F", "E", "D", "C", "B", "A"];
const SHARD_KINDS = ["hobby", "bond", "town", "glory", "rainbow"];
const EXP_KEYS = ["str", "agi", "brk", "tec", "mnt"];

function labAnalysisMul(hero, expKey, cfg) {
  const lab = hero.life?.lab;
  if (!lab || lab.analysisWeeks <= 0 || lab.analysisKey !== expKey) return 1;
  return 1 + (cfg?.lifeSystems?.lab?.analysisMul ?? 0.35);
}

function craftExpMul(hero, cfg) {
  const workshops = cfg?.lifeSystems?.craft?.workshops;
  const gearMap = hero.life?.craft?.gear;
  if (!workshops || !gearMap) return 0;
  let expMul = 0;
  for (const ws of workshops) {
    const g = gearMap[ws.id];
    if (!g || g.tier <= 0) continue;
    const raw = ws.bonuses?.[g.tier];
    if (raw?.expMul) expMul += raw.expMul * (g.isGenuine ? 1 : 0.5);
  }
  return expMul;
}

/** 既存セーブ互換：足りないフィールドを冪等に補完 */
export function ensureExp(hero) {
  if (!hero.life) hero.life = {};
  const life = hero.life;
  if (!life.exp) life.exp = {};
  for (const k of EXP_KEYS) {
    if (typeof life.exp[k] !== "number") life.exp[k] = 0;
  }
  if (!life.shards) life.shards = {};
  for (const k of SHARD_KINDS) {
    if (!life.shards[k] || typeof life.shards[k] !== "object") {
      life.shards[k] = { s: 0, l: 0 };
    } else {
      if (typeof life.shards[k].s !== "number") life.shards[k].s = 0;
      if (typeof life.shards[k].l !== "number") life.shards[k].l = 0;
    }
  }
  if (!life.skillHints || typeof life.skillHints !== "object") {
    life.skillHints = {};
  }
  if (typeof life.expBoostPermanent !== "number") life.expBoostPermanent = 0;
  if (typeof life.childGiftBuffWeeks !== "number") life.childGiftBuffWeeks = 0;
  return life;
}

/** 経験点・かけら付与ヘルパー */
export function addExp(hero, delta = {}, mul = 1, cfg = CONFIG) {
  const life = ensureExp(hero);
  const perm = 1 + (life.expBoostPermanent || 0);
  const gift = life.childGiftBuffWeeks > 0 ? (cfg.expGrowth?.childGiftMul ?? 3) : 1;
  const craftMul = 1 + craftExpMul(hero, cfg);
  const baseMul = mul * perm * gift * craftMul;
  const gained = {};
  for (const k of EXP_KEYS) {
    const v = Math.round((delta[k] || 0) * baseMul * labAnalysisMul(hero, k, cfg));
    if (v > 0) {
      life.exp[k] += v;
      gained[k] = v;
    }
  }
  return gained;
}

export function addShard(hero, kind, size = "s", count = 1) {
  const life = ensureExp(hero);
  if (!life.shards[kind] || (size !== "s" && size !== "l") || count <= 0) return;
  life.shards[kind][size] += count;
}

export function addSkillHint(hero, skillId, lv = 1) {
  const life = ensureExp(hero);
  const cur = life.skillHints[skillId] || 0;
  life.skillHints[skillId] = Math.min(3, Math.max(cur, lv));
}

/** 基礎能力 +1 に必要な経験点オブジェクトを計算 */
export function calcAbilityCost(hero, abKey, cfg) {
  const val = Math.floor(hero.ab?.[abKey] ?? 1);
  const g = cfg.expGrowth;
  const tier = g.baseCostByVal.find((t) => val <= t.max) || g.baseCostByVal[g.baseCostByVal.length - 1];
  let mul = 1;
  if (hero.forte?.strong?.includes(abKey)) mul *= g.forteCostMul.strong;
  if (hero.forte?.weak?.includes(abKey)) mul *= g.forteCostMul.weak;
  const labCfg = cfg.lifeSystems?.lab;
  if (hero.life?.lab?.potUnlocked && val >= (labCfg?.potLimitBreakFrom ?? 80)) {
    mul *= labCfg?.potLimitBreakCostMul ?? 0.35;
  }

  const mix = g.abCostMix[abKey] || { mnt: 1 };
  const total = Math.max(1, Math.round(tier.cost * mul));
  const cost = {};
  let assigned = 0;
  const entries = Object.entries(mix);
  entries.forEach(([k, ratio], idx) => {
    const pts = idx === entries.length - 1 ? Math.max(1, total - assigned) : Math.max(1, Math.round(total * ratio));
    cost[k] = pts;
    assigned += pts;
  });
  return cost;
}

export function hasEnoughExp(hero, cost) {
  const exp = ensureExp(hero).exp;
  return Object.entries(cost).every(([k, v]) => (exp[k] || 0) >= v);
}

/** 基礎能力 +1 実行（cap は既存の capOf(hero, abKey) の値を渡す） */
export function canUpgradeAbility(hero, abKey, cap, cfg) {
  const cur = Math.floor(hero.ab?.[abKey] ?? 0);
  const maxVal = Math.min(cap, cfg.ability?.max ?? 100);
  if (cur >= maxVal) return { ok: false, reason: "最大です" };
  const cost = calcAbilityCost(hero, abKey, cfg);
  if (!hasEnoughExp(hero, cost)) return { ok: false, reason: "経験点不足", cost };
  return { ok: true, cost };
}

/** apply(hero, abKey, amount) を渡すと、その関数で能力を上げる（投手の変化球は球種から計算するため addAbility を渡す） */
export function upgradeAbility(hero, abKey, cap, cfg, apply = null) {
  const check = canUpgradeAbility(hero, abKey, cap, cfg);
  if (!check.ok) return check;
  const life = ensureExp(hero);
  for (const [k, v] of Object.entries(check.cost)) life.exp[k] -= v;
  const amount = Math.max(0, Math.min(cap, hero.ab[abKey] + 1) - hero.ab[abKey]); // 端数（イベントの伸び）は消さない
  if (apply) apply(hero, abKey, amount);
  else hero.ab[abKey] += amount;
  return { ok: true, newVal: hero.ab[abKey], cost: check.cost };
}

/** 特殊能力の前提・コスト計算（ひらめき割引＆虹のかけら自動補填対応） */
export function calcSkillCost(hero, def, cfg) {
  const life = ensureExp(hero);
  const g = cfg.expGrowth;
  const hintLv = life.skillHints[def.id] || 0;
  const disc = 1 - (g.hintDiscount[hintLv] || 0);

  let rawExp = {};
  let reqShards = {};

  if (def.cost?.exp) {
    rawExp = def.cost.exp;
    reqShards = def.cost.shards || {};
  } else {
    // 個別 cost がない既存特能の標準コストを practice から自動生成
    const d = g.shards.defaultSkillCost;
    const base = def.kind === "grade" ? d.gradeUp
      : def.kind === "minus" ? d.minusDel
      : def.kind === "super" ? d.super
      : d.plus;
    const pKeys = def.practice?.length ? def.practice : ["mental"];
    const expKeyMap = {
      contact: "tec", power: "str", speed: "agi", arm: "str", fielding: "agi",
      mental: "mnt", velocity: "str", control: "tec", stamina: "str", breaking: "brk",
    };
    const eKeys = [...new Set(pKeys.map((p) => expKeyMap[p] || "mnt"))];
    const per = Math.max(10, Math.round(base.exp / eKeys.length));
    for (const ek of eKeys) rawExp[ek] = per;
    const defaultShardKind = def.kind === "minus" ? "town" : def.kind === "super" ? "glory" : "glory";
    reqShards = { [defaultShardKind]: { [base.shardSize]: base.shardCount } };
  }

  const exp = {};
  for (const [k, v] of Object.entries(rawExp)) {
    exp[k] = Math.max(5, Math.round(v * disc));
  }
  return { exp, shards: reqShards, hintLv };
}

/** かけらが足りるか判定（不足分は虹のかけらで自動補填） */
export function checkShardsWithRainbow(hero, reqShards = {}) {
  const shards = ensureExp(hero).shards;
  const use = {};
  let needRainS = 0;
  let needRainL = 0;

  for (const [kind, sizes] of Object.entries(reqShards)) {
    for (const sz of ["s", "l"]) {
      const need = sizes?.[sz] || 0;
      if (need <= 0) continue;
      if (kind === "rainbow") {
        if (sz === "s") needRainS += need;
        else needRainL += need;
      } else {
        const own = shards[kind]?.[sz] || 0;
        const direct = Math.min(own, need);
        const shortage = need - direct;
        if (direct > 0) {
          use[kind] = use[kind] || { s: 0, l: 0 };
          use[kind][sz] += direct;
        }
        if (shortage > 0) {
          if (sz === "s") needRainS += shortage;
          else needRainL += shortage;
        }
      }
    }
  }
  if (needRainS > (shards.rainbow?.s || 0) || needRainL > (shards.rainbow?.l || 0)) {
    return { ok: false, use: null, rainbowUsed: { s: needRainS, l: needRainL } };
  }
  if (needRainS > 0 || needRainL > 0) {
    use.rainbow = { s: needRainS, l: needRainL };
  }
  return { ok: true, use, rainbowUsed: { s: needRainS, l: needRainL } };
}

/** 特能の習得可否判定 */
export function canLearnSkill(hero, def, cfg) {
  const skills = hero.skills || {};
  if (def.kind === "grade") {
    const cur = skills[def.id] || "D";
    if (cur === "A") return { ok: false, reason: "最大ランク" };
  } else if (def.kind === "minus") {
    if (!skills[def.id]) return { ok: false, reason: "未所持" };
  } else {
    if (skills[def.id]) return { ok: false, reason: "習得済" };
    if (def.kind === "super" && def.base) {
      const baseDef = cfg.skills.defs.find((d) => d.id === def.base);
      const baseVal = skills[def.base];
      const baseReady = baseDef?.kind === "grade" ? baseVal === "A" : !!baseVal;
      if (!baseReady) return { ok: false, reason: `前提「${baseDef?.name || def.base}」未達成` };
    }
  }

  const cost = calcSkillCost(hero, def, cfg);
  if (!hasEnoughExp(hero, cost.exp)) return { ok: false, reason: "経験点不足", cost };
  const sh = checkShardsWithRainbow(hero, cost.shards);
  if (!sh.ok) return { ok: false, reason: "かけら不足", cost };
  return { ok: true, cost, shardUse: sh.use, rainbowUsed: sh.rainbowUsed };
}

/** 特能の習得（または段階+1／マイナス削除）実行 */
export function learnSkill(hero, def, cfg) {
  const check = canLearnSkill(hero, def, cfg);
  if (!check.ok) return check;
  const life = ensureExp(hero);
  if (!hero.skills) hero.skills = {};

  for (const [k, v] of Object.entries(check.cost.exp)) life.exp[k] -= v;
  for (const [kind, sizes] of Object.entries(check.shardUse || {})) {
    life.shards[kind].s -= sizes.s || 0;
    life.shards[kind].l -= sizes.l || 0;
  }

  if (def.kind === "grade") {
    const cur = hero.skills[def.id] || "D";
    const next = GRADES[Math.min(GRADES.length - 1, GRADES.indexOf(cur) + 1)];
    if (next === "D") delete hero.skills[def.id];
    else hero.skills[def.id] = next;
  } else if (def.kind === "minus") {
    delete hero.skills[def.id];
  } else {
    hero.skills[def.id] = true;
  }
  return { ok: true, cost: check.cost };
}

/** かけら変換: mode = "s2l" | "l2rL" | "s2rS" */
export function exchangeShards(hero, mode, kindId, cfg) {
  const life = ensureExp(hero);
  const ex = cfg.expGrowth.shards.exchange;
  const src = life.shards[kindId];
  if (!src || kindId === "rainbow") return { ok: false, reason: "対象外" };

  if (mode === "s2l") {
    if (src.s < ex.smallToLarge) return { ok: false, reason: "小が不足" };
    src.s -= ex.smallToLarge;
    src.l += 1;
    return { ok: true };
  }
  if (mode === "l2rL") {
    if (src.l < ex.largeToRainbow) return { ok: false, reason: "大が不足" };
    src.l -= ex.largeToRainbow;
    life.shards.rainbow.l += 1;
    return { ok: true };
  }
  if (mode === "s2rS") {
    if (src.s < ex.smallToRainbowS) return { ok: false, reason: "小が不足" };
    src.s -= ex.smallToRainbowS;
    life.shards.rainbow.s += 1;
    return { ok: true };
  }
  return { ok: false, reason: "不明な変換" };
}

/** メイン画面の「能力強化」バッジ点灯チェック */
export function hasAnyUpgradeAvailable(hero, caps, cfg) {
  for (const [k, cap] of Object.entries(caps || {})) {
    if (canUpgradeAbility(hero, k, cap, cfg).ok) return true;
  }
  const role = hero.role;
  for (const def of cfg.skills.defs) {
    if (!hero.twoWay && def.role && def.role !== "both" && def.role !== role) continue;
    if (canLearnSkill(hero, def, cfg).ok) return true;
  }
  return false;
}