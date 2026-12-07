// 主人公の能力の出し入れ（野手と投手の両方）。DOM は使わない。
// 投手の「変化球」は球種の変化量から計算するので、変化球を伸ばす・下げるときは球種の変化量を動かす。
//   野手：ミート・パワー・走力・肩力・守備力・精神
//   投手：球速・コントロール・スタミナ・変化球・精神
import { CONFIG } from "../config.js";
import { ensureTwoWayStats } from "../league/stats.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 主人公の能力の項目（役割で変わる。二刀流は両方） */
export function heroKeys(p, cfg = CONFIG) {
  if (p && p.hero && p.twoWay) {
    const primary = p.role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
    const secondary = p.role === "p" ? cfg.ability.keys : cfg.league.pitcherKeys;
    return [...new Set([...primary, ...secondary])];
  }
  return p.role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
}

/** 今の役割（野手 or 投手）の能力の平均 */
export function roleAbilityAvg(p, cfg = CONFIG) {
  const keys = p.role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
  if (!keys.length || !p.ab) return 0;
  return keys.reduce((s, k) => s + (p.ab[k] ?? 0), 0) / keys.length;
}

/** 能力の名前（野手・投手どちらも） */
export function abilityLabel(k, cfg = CONFIG) {
  return cfg.ability.names[k] || cfg.league.pitcherNames[k] || k;
}

/** 球速（能力）を km/h に */
export function velocityKmh(v, cfg = CONFIG) {
  const K = cfg.heroPitch.kmh;
  return Math.round(K.base + K.per * v);
}

/** 球種の変化量（小数のまま）から、変化球を小数のまま計算する。主人公の変化球はこれ */
export function breakingRaw(pitches, cfg = CONFIG) {
  const D = cfg.league.pitches.derive;
  const sum = (pitches || []).map((x) => x.lv).sort((a, b) => b - a).reduce((s, lv, i) => s + lv * (D.weights[i] || 0), 0);
  return clamp(D.base + D.per * sum, cfg.ability.min, cfg.ability.max);
}

/** その球種の、変化量1あたりの変化球の上がり幅（変化量の大きい順で重みが決まる） */
function perLv(p, pitch, cfg) {
  const D = cfg.league.pitches.derive;
  const rank = p.pitches.slice().sort((a, b) => b.lv - a.lv).indexOf(pitch);
  return D.per * (D.weights[rank] || D.weights[D.weights.length - 1]);
}

/**
 * 変化球を amount だけ伸ばす：選んだ球種の変化量を上げる。7で止まった分は、ほかの球種（変化量の大きい順）へ回す
 * @returns 実際に上がった変化球の量
 */
function growBreaking(p, amount, pitchName, cfg) {
  const before = p.ab.breaking;
  const order = p.pitches.slice().sort((a, b) => b.lv - a.lv);
  const first = p.pitches.find((x) => x.name === pitchName) || order[0];
  let left = amount;
  for (const x of [first, ...order.filter((y) => y !== first)]) {
    if (left <= 1e-9) break;
    const room = 7 - x.lv;
    if (room <= 0) continue;
    const per = perLv(p, x, cfg);
    const add = Math.min(room, left / per);
    x.lv += add;
    left -= add * per;
  }
  p.ab.breaking = breakingRaw(p.pitches, cfg);
  return p.ab.breaking - before;
}

/** 変化球を value まで下げる（衰え・ケガ）：全部の球種の変化量を同じ割合で下げる（1より下にはしない） */
function lowerBreaking(p, value, cfg) {
  const before = p.ab.breaking;
  const D = cfg.league.pitches.derive;
  for (let i = 0; i < 20 && p.ab.breaking > value + 1e-6; i++) {
    const ratio = Math.max(0, (value - D.base) / Math.max(1e-9, p.ab.breaking - D.base));
    for (const x of p.pitches) x.lv = Math.max(1, x.lv * ratio);
    const now = breakingRaw(p.pitches, cfg);
    if (Math.abs(now - p.ab.breaking) < 1e-9) { p.ab.breaking = now; break; }
    p.ab.breaking = now;
  }
  return p.ab.breaking - before;
}

/**
 * 能力を amount だけ動かす（マイナスもあり）。投手の変化球は球種を通して動かす
 * @param o { pitch: 伸ばす球種の名前（投手の変化球だけ） }
 * @returns 実際に動いた量
 */
export function addAbility(p, k, amount, cfg = CONFIG, o = {}) {
  if ((p.role === "p" || p.twoWay) && k === "breaking" && p.hero && Array.isArray(p.pitches) && p.pitches.length) {
    if (amount >= 0) return growBreaking(p, amount, o.pitch, cfg);
    return lowerBreaking(p, Math.max(cfg.ability.min, p.ab.breaking + amount), cfg);
  }
  const before = p.ab[k];
  p.ab[k] = clamp(p.ab[k] + amount, cfg.ability.min, cfg.ability.max);
  return p.ab[k] - before;
}

/** まだ覚えていない球種の一覧 */
export function learnablePitches(p, cfg = CONFIG) {
  const have = new Set((p.pitches || []).map((x) => x.name));
  return Object.keys(cfg.league.pitches.kinds).filter((n) => !have.has(n));
}

/** 新しい球種を覚える（変化量1から）。覚えた球種を返す */
export function learnPitch(p, name, rng, cfg = CONFIG) {
  const list = learnablePitches(p, cfg);
  if (!list.length || p.pitches.length >= cfg.heroPitch.learn.max) return null;
  const pick = list.includes(name) ? name : rng.pick(list);
  const x = { name: pick, lv: 1 };
  p.pitches.push(x);
  p.ab.breaking = breakingRaw(p.pitches, cfg);
  return x;
}

/** 二刀流になる（もう片方の役割の能力を初期化し、野手→投手なら球種も1つ覚える） */
export function becomeTwoWay(p, rng, cfg = CONFIG) {
  if (!p || !p.hero || p.twoWay) return { ok: false, pitch: null };
  const TW = cfg.hero?.twoWay || {};
  const initBase = TW.initBase ?? 40;
  const carryMul = TW.carryMul ?? 0.6;
  const carryMin = TW.carryMin ?? 30;
  const carryMax = TW.carryMax ?? 60;
  const maxCap = p.gtype === "genius" ? (cfg.genius?.potentialCap ?? 99) : 99;
  const initPot = (val) => Math.round(clamp(Math.max(p.talent || 80, val + (cfg.hero?.potentialMinRoom ?? 5)), cfg.ability.min, maxCap));

  p.twoWay = true;
  p.ab = p.ab || {};
  p.pot = p.pot || {};
  let learned = null;

  if (p.role === "p") {
    const arm = Math.round(clamp((p.ab.velocity ?? 50) * carryMul, carryMin, carryMax));
    const pairs = [["contact", initBase], ["power", initBase], ["speed", initBase], ["fielding", initBase], ["arm", arm]];
    for (const [k, v] of pairs) {
      p.ab[k] = v;
      p.pot[k] = initPot(v);
      if (p.potBase) p.potBase[k] = v;
    }
    p.subPos = TW.pitcherFieldPos || cfg.outfieldPos || "外野手";
  } else {
    const velocity = Math.round(clamp((p.ab.arm ?? 50) * carryMul, carryMin, carryMax));
    const pairs = [["velocity", velocity], ["control", initBase], ["stamina", initBase]];
    for (const [k, v] of pairs) {
      p.ab[k] = v;
      p.pot[k] = initPot(v);
      if (p.potBase) p.potBase[k] = v;
    }
    p.pitches = Array.isArray(p.pitches) ? p.pitches : [];
    if (!p.pitches.length) {
      learned = learnPitch(p, null, rng, cfg);
    }
    if (p.pitches.length) {
      const cur = p.ab.breaking ?? breakingRaw(p.pitches, cfg);
      p.ab.breaking = cur;
      addAbility(p, "breaking", initBase - cur, cfg);
    } else {
      p.ab.breaking = initBase;
    }
    p.pot.breaking = initPot(p.ab.breaking);
    if (p.potBase) p.potBase.breaking = p.ab.breaking;
  }

  ensureTwoWayStats(p);
  return { ok: true, pitch: learned };
}

/** 二刀流の投手側4能力（球速・制球・スタミナ・変化球）の平均 */
export function twoWayPitchAvg(p) {
  if (!p?.ab) return 0;
  const keys = ["velocity", "control", "stamina", "breaking"];
  return keys.reduce((s, k) => s + (p.ab[k] ?? 0), 0) / keys.length;
}

/** 二刀流の野手側5能力（ミート・パワー・走力・肩力・守備力）の平均 */
export function twoWayBatAvg(p) {
  if (!p?.ab) return 0;
  const keys = ["contact", "power", "speed", "arm", "fielding"];
  return keys.reduce((s, k) => s + (p.ab[k] ?? 0), 0) / keys.length;
}

/** 野手→二刀流が投手として起用される役割（"sp" | "rp" | null） */
export function twoWayPitchMode(p, cfg = CONFIG) {
  if (!p?.hero || !p.twoWay || p.role !== "f") return null;
  const TW = cfg.hero?.twoWay || {};
  const avg = twoWayPitchAvg(p);
  if (avg >= (TW.startAvg ?? 60)) return "sp";
  if (avg >= (TW.reliefAvg ?? 50)) return "rp";
  return null;
}

/** 投手→二刀流が先発しない試合で打順に入れるか */
export function canTwoWayBat(p, cfg = CONFIG) {
  if (!p?.hero || !p.twoWay || p.role !== "p") return false;
  const TW = cfg.hero?.twoWay || {};
  return twoWayBatAvg(p) >= (TW.batAvg ?? 60);
}

/**
 * 投手→二刀流の野手としての起用の段階（"bench" | "starter" | "core" | null）。
 * 野手5能力の平均で決め、投手としての信頼の段階（life.status）より上にはしない
 */
export function twoWayBatTier(p, cfg = CONFIG) {
  if (!canTwoWayBat(p, cfg)) return null;
  const TW = cfg.hero?.twoWay || {};
  const avg = twoWayBatAvg(p);
  const byAbility = avg >= (TW.batCoreAvg ?? 78) ? 2 : avg >= (TW.batStarterAvg ?? 70) ? 1 : 0;
  const st = p.life?.status;
  const byStatus = st === "core" ? 2 : st === "starter" ? 1 : 0;
  return ["bench", "starter", "core"][Math.min(byAbility, byStatus)];
}

/** 投手→二刀流が打順に入るときの守備位置（守備力が基準以上なら外野、未満なら指名打者） */
export function twoWayBatPos(p, cfg = CONFIG) {
  const TW = cfg.hero?.twoWay || {};
  const minDef = TW.batAvg ?? 60;
  if ((p?.ab?.fielding ?? 0) >= minDef) return p.subPos || TW.pitcherFieldPos || cfg.outfieldPos || "外野手";
  return "指名打者";
}

// ---------------------------------------------------------------- 得意・苦手（特化型）

/** 得意・苦手に選べる能力のキー（野手5種・投手4種、精神は対象外） */
export function forteEligibleKeys(role, cfg = CONFIG) {
  const keys = role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
  const excluded = new Set(cfg.hero?.forte?.excludeKeys || ["mental"]);
  return keys.filter((k) => !excluded.has(k));
}

/** 得意・苦手オブジェクトを正規化する。strict: true のときは不正入力で Error */
export function normalizeForte(raw, role, cfg = CONFIG, { strict = false } = {}) {
  const F = cfg.hero?.forte || {};
  const maxS = F.maxStrong ?? 2;
  const maxW = F.maxWeak ?? 2;
  const eligible = new Set(forteEligibleKeys(role, cfg));
  if (raw == null) return { strong: [], weak: [] };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    if (strict) throw new Error("得意・苦手の指定が正しくありません");
    return { strong: [], weak: [] };
  }
  const clean = (arr, limit, label) => {
    if (arr === undefined) return [];
    if (!Array.isArray(arr)) {
      if (strict) throw new Error(`${label}の指定が正しくありません`);
      return [];
    }
    const out = [];
    for (const k of arr) {
      if (!eligible.has(k)) {
        if (strict) throw new Error(`${label}に選べない能力が含まれています: ${k}`);
        continue;
      }
      if (out.includes(k)) {
        if (strict) throw new Error(`${label}に同じ能力が重複しています: ${k}`);
        continue;
      }
      out.push(k);
    }
    if (strict && out.length > limit) {
      throw new Error(`${label}は${limit}個までしか選べません`);
    }
    return out.slice(0, limit);
  };
  const strong = clean(raw.strong, maxS, "得意");
  let weak = clean(raw.weak, maxW, "苦手");
  const strongSet = new Set(strong);
  if (strict && weak.some((k) => strongSet.has(k))) {
    throw new Error("同じ能力を得意と苦手の両方には選べません");
  }
  weak = weak.filter((k) => !strongSet.has(k));
  return { strong, weak };
}

/** 選手の特定能力が得意・苦手・無印のいずれか（"strong" | "weak" | null） */
export function forteTag(p, key) {
  const f = p?.forte;
  if (!f) return null;
  if (Array.isArray(f.strong) && f.strong.includes(key)) return "strong";
  if (Array.isArray(f.weak) && f.weak.includes(key)) return "weak";
  return null;
}

/** 得意・苦手による練習・イベントの伸び倍率 */
export function forteGrowthMul(p, key, cfg = CONFIG) {
  const F = cfg.hero?.forte;
  if (!F) return 1;
  const tag = forteTag(p, key);
  if (tag === "strong") return F.strongGrowthMul ?? 1.3;
  if (tag === "weak") return F.weakGrowthMul ?? 0.6;
  return 1;
}

/** 得意・苦手による伸びしろへの加算・減算（苦手1つごとに得意がさらに+5） */
export function fortePotDelta(forte, key, cfg = CONFIG) {
  const F = cfg.hero?.forte;
  if (!F || !forte) return 0;
  const strong = Array.isArray(forte.strong) ? forte.strong : [];
  const weak = Array.isArray(forte.weak) ? forte.weak : [];
  if (strong.includes(key)) return (F.strongPot ?? 10) + weak.length * (F.weakBonusPerWeak ?? 5);
  if (weak.includes(key)) return F.weakPot ?? -15;
  return 0;
}

/** 得意・苦手による初期能力への加算・減算 */
export function forteStartDelta(forte, key, cfg = CONFIG) {
  const F = cfg.hero?.forte;
  if (!F || !forte) return 0;
  const strong = Array.isArray(forte.strong) ? forte.strong : [];
  const weak = Array.isArray(forte.weak) ? forte.weak : [];
  if (strong.includes(key)) return F.strongStart ?? 3;
  if (weak.includes(key)) return F.weakStart ?? -8;
  return 0;
}

/** 作成画面に表示する、得意・苦手の説明文（初期値・強化費用への効果） */
export function formatForteSummary(forte, role, cfg = CONFIG) {
  const FC = cfg.expGrowth?.forteCostMul || { strong: 0.8, weak: 1.25 };
  const norm = normalizeForte(forte, role, cfg);
  const { strong, weak } = norm;
  if (!strong.length && !weak.length) {
    return "得意・苦手なし（選んだ能力の初期値と強化費用が変わります）";
  }
  const strongPct = Math.round((1 - (FC.strong ?? 0.8)) * 100);
  const weakPct = Math.round(((FC.weak ?? 1.25) - 1) * 100);
  const parts = [];
  if (strong.length) {
    const names = strong.map((k) => abilityLabel(k, cfg)).join("・");
    parts.push(`得意：${names}（強化費用 -${strongPct}%）`);
  }
  if (weak.length) {
    const names = weak.map((k) => abilityLabel(k, cfg)).join("・");
    parts.push(`苦手：${names}（強化費用 +${weakPct}%）`);
  }
  return parts.join("／");
}
