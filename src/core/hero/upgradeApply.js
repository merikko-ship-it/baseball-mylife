// 能力強化を実際の主人公に当てはめる（今の上限 capOf・変化球は球種から・自動で使う）。フェーズ1（2026-12-07）
import { CONFIG } from "../config.js";
import { capOf } from "./slot.js";
import { heroKeys, addAbility, breakingRaw } from "./abilities.js";
import { upgradeAbility, canUpgradeAbility } from "./upgrade.js";

/** 能力ごとの強化上限（変化球は所持球種をすべて lv7 にしたときの値が上限） */
function abilityCap(p, k, cfg) {
  const cap = capOf(p, k, cfg);
  if (k === "breaking" && (p.role === "p" || p.twoWay) && p.hero && Array.isArray(p.pitches) && p.pitches.length) {
    return Math.min(cap, breakingRaw(p.pitches.map((x) => ({ ...x, lv: 7 })), cfg));
  }
  return cap;
}

/** 主人公の能力ごとの今の上限 { contact: 64.2, … } */
export function heroCaps(p, cfg = CONFIG) {
  const out = {};
  for (const k of heroKeys(p, cfg)) out[k] = abilityCap(p, k, cfg);
  return out;
}

/** 能力を1つ +1（経験点を払う）。投手の変化球は、練習で選んだ球種（life.pitchFocus）を磨く */
export function upgradeHeroAbility(p, k, cfg = CONFIG) {
  return upgradeAbility(p, k, abilityCap(p, k, cfg), cfg, (h, key, amount) => addAbility(h, key, amount, cfg, { pitch: h.life && h.life.pitchFocus }));
}

/**
 * たまった経験点を自動で使い切る（シミュレーション・テスト用。上限までの残りが大きい能力から順に +1）
 * @returns 上がった回数
 */
export function autoSpendExp(p, cfg = CONFIG) {
  let n = 0;
  for (let guard = 0; guard < 1000; guard++) {
    const caps = heroCaps(p, cfg);
    const ok = Object.keys(caps).filter((k) => canUpgradeAbility(p, k, caps[k], cfg).ok);
    if (!ok.length) break;
    ok.sort((a, b) => (caps[b] - p.ab[b]) - (caps[a] - p.ab[a]));
    const r = upgradeHeroAbility(p, ok[0], cfg);
    if (!r.ok) break;
    n++;
  }
  return n;
}
