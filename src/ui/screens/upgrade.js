// src/ui/screens/upgrade.js
// 「能力強化＆かけら変換」画面（375px縦画面・純粋描画関数）

import {
  ensureExp,
  calcAbilityCost,
  canUpgradeAbility,
  calcSkillCost,
  canLearnSkill,
} from "../../core/hero/upgrade.js";

const AB_LABELS = {
  contact: "ミート", power: "パワー", speed: "走力", arm: "肩力", fielding: "守備", mental: "精神",
  velocity: "球速", control: "制球", stamina: "スタミナ", breaking: "変化球",
};

function rankOf(v) {
  if (v >= 90) return "S";
  if (v >= 80) return "A";
  if (v >= 70) return "B";
  if (v >= 60) return "C";
  if (v >= 50) return "D";
  if (v >= 40) return "E";
  if (v >= 30) return "F";
  return "G";
}

function fmtExpChips(costObj, labels) {
  return Object.entries(costObj || {})
    .map(([k, v]) => `<span class="up-chip up-exp-${k}">${labels[k] || k}${v}</span>`)
    .join("");
}

function fmtShardChips(shardsObj, kinds) {
  const map = Object.fromEntries(kinds.map((k) => [k.id, k]));
  const out = [];
  for (const [id, sz] of Object.entries(shardsObj || {})) {
    const info = map[id];
    const short = (info?.name || id).replace("のかけら", "");
    if (sz?.s) out.push(`<span class="up-chip up-sh-${id}">${short}小×${sz.s}</span>`);
    if (sz?.l) out.push(`<span class="up-chip up-sh-${id} is-large">${short}大×${sz.l}</span>`);
  }
  return out.join("");
}

/**
 * @param {object} state { hero, caps, cfg, tab: "ab"|"skill"|"exchange", skillFilter: "all"|"ready"|"super"|"minus", toast?: string }
 */
export function renderUpgradeScreen(state) {
  const { hero, caps = {}, cfg, tab = "ab", skillFilter = "ready", toast = "" } = state;
  const life = ensureExp(hero);
  const g = cfg.expGrowth;
  const roleKeys = hero.twoWay ? g.keys.twoWay : (g.keys[hero.role] || g.keys.f);
  const abKeys = hero.twoWay
    ? ["velocity", "control", "stamina", "breaking", "contact", "power", "speed", "arm", "fielding", "mental"]
    : hero.role === "p"
      ? ["velocity", "control", "stamina", "breaking", "mental"]
      : ["contact", "power", "speed", "arm", "fielding", "mental"];

  const expBar = roleKeys.map((k) => `
    <div class="up-exp-cell up-exp-${k}">
      <span class="up-exp-lbl">${g.labels[k]}</span>
      <strong class="up-exp-val">${life.exp[k] || 0}</strong>
    </div>
  `).join("");

  const shardBar = g.shards.kinds.map((sk) => {
    const own = life.shards[sk.id] || { s: 0, l: 0 };
    const short = sk.name.replace("のかけら", "");
    return `
      <div class="up-sh-cell" style="--sh-col:${sk.color}">
        <span class="up-sh-name">${short}</span>
        <span class="up-sh-num">小${own.s} 大${own.l}</span>
      </div>
    `;
  }).join("");

  let bodyHtml = "";

  // --- タブ1: 基礎能力 ---
  if (tab === "ab") {
    const kmhCfg = cfg.heroPitch?.kmh || { base: 120, per: 0.5 };
    bodyHtml = `
      <div class="up-list">
        ${abKeys.map((k) => {
          const val = Math.floor(hero.ab?.[k] ?? 1);
          const cap = Math.floor(caps[k] ?? 99);
          const check = canUpgradeAbility(hero, k, cap, cfg);
          const cost = calcAbilityCost(hero, k, cfg);
          const displayVal = k === "velocity"
            ? `${Math.round(kmhCfg.base + kmhCfg.per * val)}km/h <small>(${val})</small>`
            : `<span class="up-rank up-r-${rankOf(val)}">${rankOf(val)}</span> ${val}`;
          const forteTag = hero.forte?.strong?.includes(k)
            ? `<span class="up-tag is-strong">得意 -20%</span>`
            : hero.forte?.weak?.includes(k)
              ? `<span class="up-tag is-weak">苦手 +25%</span>` : "";

          return `
            <div class="up-row">
              <div class="up-row-main">
                <div class="up-row-head">
                  <strong>${AB_LABELS[k] || k}</strong> ${forteTag}
                  ${val >= cap ? `<span class="up-cap">最大です</span>` : ""}
                </div>
                <div class="up-row-val">${displayVal}</div>
                <div class="up-cost-line">${fmtExpChips(cost, g.labels)}</div>
              </div>
              <button class="up-btn ${check.ok ? "is-ready" : ""}" data-up-ab="${k}" ${check.ok ? "" : "disabled"}>
                ${val >= cap ? "最大" : "+1"}
              </button>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // --- タブ2: 特殊能力 ---
  if (tab === "skill") {
    const allDefs = cfg.skills.defs.filter((d) => {
      if (hero.twoWay) return true;
      return !d.role || d.role === "both" || d.role === hero.role;
    });

    const filtered = allDefs.filter((d) => {
      const st = canLearnSkill(hero, d, cfg);
      if (skillFilter === "ready") return st.ok;
      if (skillFilter === "super") return d.kind === "super";
      if (skillFilter === "minus") return d.kind === "minus" && !!hero.skills?.[d.id];
      return d.kind !== "minus" || !!hero.skills?.[d.id];
    });

    const filters = [
      { id: "ready", label: "習得可" },
      { id: "super", label: "極意" },
      { id: "all",   label: "すべて" },
      { id: "minus", label: "弱点消し" },
    ];

    bodyHtml = `
      <div class="up-subtabs">
        ${filters.map((f) => `
          <button class="up-subtab ${skillFilter === f.id ? "is-active" : ""}" data-up-filter="${f.id}">${f.label}</button>
        `).join("")}
      </div>
      <div class="up-list">
        ${filtered.length === 0 ? `<p class="up-empty">条件に合う特殊能力はありません</p>` : filtered.map((d) => {
          const check = canLearnSkill(hero, d, cfg);
          const cost = calcSkillCost(hero, d, cfg);
          const curGrade = d.kind === "grade" ? (hero.skills?.[d.id] || "D") : "";
          const badge = d.kind === "super" ? `<span class="up-badge is-super">極意</span>`
            : d.kind === "minus" ? `<span class="up-badge is-minus">弱点</span>`
            : d.kind === "grade" ? `<span class="up-badge is-grade">現在${curGrade}</span>` : "";
          const hintBadge = cost.hintLv > 0 ? `<span class="up-tag is-strong">閃きLv${cost.hintLv}</span>` : "";
          const btnLabel = d.kind === "minus" ? "消去" : d.kind === "grade" ? "強化" : check.reason === "習得済" ? "済" : "習得";

          return `
            <div class="up-row ${d.kind === "super" ? "is-super-row" : ""}">
              <div class="up-row-main">
                <div class="up-row-head">${badge} <strong>${d.name}</strong> ${hintBadge}</div>
                <div class="up-desc">${d.desc || ""}</div>
                <div class="up-cost-line">
                  ${fmtExpChips(cost.exp, g.labels)}
                  ${fmtShardChips(cost.shards, g.shards.kinds)}
                </div>
                ${!check.ok && check.reason !== "習得済" ? `<div class="up-reason">${check.reason}</div>` : ""}
              </div>
              <button class="up-btn ${check.ok ? "is-ready" : ""}" data-up-skill="${d.id}" ${check.ok ? "" : "disabled"}>
                ${btnLabel}
              </button>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // --- タブ3: かけら変換 ---
  if (tab === "exchange") {
    const ex = g.shards.exchange;
    const baseKinds = g.shards.kinds.filter((k) => !k.wild);
    bodyHtml = `
      <div class="up-ex-note">足りないかけらは習得時に「虹のかけら」が自動で肩代わりします。</div>
      <div class="up-list">
        ${baseKinds.map((sk) => {
          const own = life.shards[sk.id] || { s: 0, l: 0 };
          return `
            <div class="up-ex-card" style="--sh-col:${sk.color}">
              <div class="up-ex-head">
                <strong>${sk.name}</strong>
                <span>所持：小 <b>${own.s}</b> ／ 大 <b>${own.l}</b></span>
              </div>
              <div class="up-ex-btns">
                <button class="up-ex-btn" data-up-ex="s2l:${sk.id}" ${own.s >= ex.smallToLarge ? "" : "disabled"}>
                  小×${ex.smallToLarge} → 大×1
                </button>
                <button class="up-ex-btn" data-up-ex="l2rL:${sk.id}" ${own.l >= ex.largeToRainbow ? "" : "disabled"}>
                  大×${ex.largeToRainbow} → 虹大×1
                </button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  return `
    <section class="up-screen">
      <header class="up-header">
        <button class="up-back" data-up-close="1">← 戻る</button>
        <h2>能力強化</h2>
        <span class="up-buff">${life.childGiftBuffWeeks > 0 ? `経験点${g.childGiftMul ?? 3}倍 残${life.childGiftBuffWeeks}週` : ""}</span>
      </header>
      <div class="up-exp-bar">${expBar}</div>
      <div class="up-sh-bar">${shardBar}</div>
      <nav class="up-tabs">
        <button class="up-tab ${tab === "ab" ? "is-active" : ""}" data-up-tab="ab">基礎能力</button>
        <button class="up-tab ${tab === "skill" ? "is-active" : ""}" data-up-tab="skill">特殊能力</button>
        <button class="up-tab ${tab === "exchange" ? "is-active" : ""}" data-up-tab="exchange">かけら変換</button>
      </nav>
      ${toast ? `<div class="up-toast">${toast}</div>` : ""}
      <div class="up-body">${bodyHtml}</div>
    </section>
  `;
}