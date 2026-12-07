// src/ui/screens/hobbyCraftLab.js
// フェーズ3画面（趣味・職人の工房・地域別科学ラボ／375px縦画面・純粋描画関数）

import {
  ensurePhase3,
  getHobbyState,
  getArtisanHint,
  isLabBranchUnlocked,
} from "../../core/hero/hobbyCraftLab.js";
import { getPrefConfig, getTownState } from "../../core/hero/outing.js";

const TIER_ROMAN = ["未作成", "モデルⅠ", "モデルⅡ", "モデルⅢ", "モデルⅣ"];

/** 都道府県名を取得（駿河スパイク工房の shizuoka などにも安全に対応） */
function getPrefDisplayName(prefId, cfg) {
  const found = cfg.outing?.prefectures?.find((p) => p.id === prefId);
  if (found) return found.name;
  if (prefId === "shizuoka") return "静岡";
  return getPrefConfig(prefId, cfg).name;
}

/**
 * @param {object} state { hero, prefId, homePrefId, week, year, cfg, tab: "hobby"|"craft"|"lab", toast?: string }
 */
export function renderPhase3Screen(state) {
  const { hero, prefId, homePrefId, week = 1, year = 1, cfg, tab = "hobby", toast = "" } = state;
  const life = ensurePhase3(hero, cfg);
  const ls = cfg.lifeSystems;
  const pref = getPrefConfig(prefId, cfg);
  let body = "";

  // --- タブ1: 趣味7種＆全国大会 ---
  if (tab === "hobby") {
    const hCfg = ls.hobbies;
    const isTourneySeason = hCfg.tournamentWeeks.includes(((week - 1) % 52) + 1);
    const canTourney = isTourneySeason && life.lastTourneyYear !== year;

    body = `
      <div class="p3-note">趣味を伸ばすと「趣味のかけら」や極意特能の閃きが手に入ります。${canTourney ? "<b>★秋の全国大会開催中！</b>" : ""}</div>
      <div class="p3-list">
        ${hCfg.defs.map((d) => {
          const st = getHobbyState(hero, d.id);
          const lbl = hCfg.rankLabels[st.rank];
          const need = hCfg.rankNeed[st.rank] || 1;
          const pct = st.rank >= 5 ? 100 : Math.min(100, Math.round((st.gauge / need) * 100));
          const tier = hCfg.toolTiers[st.toolTier];
          const nextTool = d.tools[st.toolTier + 1];

          return `
            <div class="p3-card">
              <div class="p3-card-head">
                <strong>${d.name}</strong>
                <span class="p3-rank">ランク ${lbl}</span>
                <span class="p3-sub">${tier.label}</span>
              </div>
              <div class="p3-gauge"><div style="width:${pct}%"></div></div>
              <p class="p3-desc">${d.desc}（費用${d.cost}万 / 回復+${d.rec}）</p>
              <div class="p3-btn-row">
                <button class="p3-btn is-pri" data-p3-hobby-play="${d.id}">遊ぶ(1週)</button>
                ${nextTool ? `<button class="p3-btn" data-p3-hobby-buy="${d.id}:${st.toolTier + 1}">道具買(${nextTool.price}万)</button>` : `<span class="p3-done">逸品所持</span>`}
              </div>
              ${canTourney && st.rank >= 3 ? `
                <div class="p3-tourney-row">
                  <button class="p3-btn is-gold" data-p3-hobby-tourney="${d.id}:steady">大会:堅実(1週)</button>
                  <button class="p3-btn is-gold" data-p3-hobby-tourney="${d.id}:gamble">大会:大勝負(1週)</button>
                </div>
              ` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // --- タブ2: 職人の工房＆素材 ---
  if (tab === "craft") {
    const cCfg = ls.craft;
    body = `
      <div class="p3-sec-title">専用素材（特定都市の活動・寄付で獲得）</div>
      <div class="p3-list">
        ${cCfg.materials.map((m) => {
          const own = life.craft.materials[m.id] || 0;
          const prog = life.craft.matProg[m.id] || 0;
          const here = m.spotPref === prefId;
          const spotPrefName = getPrefDisplayName(m.spotPref, cfg);
          return `
            <div class="p3-card">
              <div class="p3-card-head">
                <strong>${m.name}</strong>
                <span>所持 ${own}個（進捗 ${prog}/${m.needProg}）</span>
              </div>
              <p class="p3-desc">場所：${m.spotName}（${spotPrefName}）</p>
              <div class="p3-btn-row">
                <button class="p3-btn is-pri" data-p3-mat-act="${m.id}:act" ${here ? "" : "disabled"}>${here ? `活動(${m.actCost}万/1週)` : "現地で活動"}</button>
                <button class="p3-btn" data-p3-mat-act="${m.id}:donate">寄付で即入手(${m.donateCost}万)</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="p3-sec-title">職人の工房（本物75% / 偽物25%・救済あり）</div>
      <div class="p3-list">
        ${cCfg.workshops.map((ws) => {
          const art = life.craft.workshops[ws.id] || { name: "職人", revealed: false, rescueUnlocked: false };
          const gear = life.craft.gear[ws.id] || { tier: 0 };
          const here = ws.prefId === prefId;
          const wsPrefName = getPrefDisplayName(ws.prefId, cfg);
          const hint = getArtisanHint(hero, ws.id);
          const nextCost = gear.tier === 0 ? ws.makeCost : (ws.upCosts[gear.tier] || 0);

          return `
            <div class="p3-card ${art.revealed ? "is-alert" : ""}">
              <div class="p3-card-head">
                <strong>${ws.name}</strong>
                <span class="p3-rank">${TIER_ROMAN[gear.tier]}</span>
              </div>
              <p class="p3-desc">担当：<b>${art.name}</b>（${wsPrefName}）</p>
              ${hint ? `<div class="p3-hint">${hint}</div>` : ""}
              <div class="p3-btn-row">
                ${art.rescueUnlocked && !art.rescued
                  ? `<button class="p3-btn is-gold" data-p3-craft-rescue="${ws.id}">本物の師匠に無料で作り直してもらう</button>`
                  : gear.tier >= 4
                    ? `<span class="p3-done">最終モデルⅣ完成！</span>`
                    : `<button class="p3-btn is-pri" data-p3-craft-make="${ws.id}" ${here ? "" : "disabled"}>
                        ${here ? (gear.tier === 0 ? `制作(${nextCost}万+素材)` : `修理進化(${nextCost}万)`) : `${wsPrefName}で依頼`}
                      </button>`
                }
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // --- タブ3: 地域別・科学ラボ ---
  if (tab === "lab") {
    const lCfg = ls.lab;
    const lab = life.lab;
    const branchOpen = isLabBranchUnlocked(hero, prefId, cfg);
    const branchInv = lab.invest[prefId] || 0;
    const homeInv = lab.invest[homePrefId] || 0;
    const town = getTownState(hero, prefId);
    const expLabels = cfg.expGrowth?.labels || { str: "力", agi: "速", brk: "変", tec: "技", mnt: "心" };

    body = `
      ${lab.activeMission ? `
        <div class="p3-mission-banner">
          <strong>進行中：${lab.activeMission.skillName}</strong>
          <span>${lab.activeMission.goalLabel}（現在 ${lab.activeMission.progress}/${lab.activeMission.goal}・残${lab.activeMission.weeksLeft}週）</span>
        </div>
      ` : ""}

      <div class="p3-sec-title">${pref.name}支部：動作解析（10週間+35% / ${lCfg.analysisCost}万）</div>
      <div class="p3-card">
        <p class="p3-desc">${lab.analysisWeeks > 0 ? `解析中：<b>${expLabels[lab.analysisKey]}</b> +35%（残${lab.analysisWeeks}週）` : "伸ばしたい経験点カテゴリを選んで解析（年2回まで）"}</p>
        <div class="p3-exp-btns">
          ${["str", "agi", "brk", "tec", "mnt"].map((k) => `
            <button class="p3-mini-btn" data-p3-lab-analysis="${k}">${expLabels[k]}</button>
          `).join("")}
        </div>
      </div>

      <div class="p3-sec-title">${pref.name}限定・極意特能ミッション（受注${lCfg.missionCost}万）</div>
      ${!branchOpen ? `
        <div class="p3-card">
          <p class="p3-desc">解放条件：${pref.name}なじみ度Lv.4（現在Lv.${town.lv}）または支部投資2,000万（現在${branchInv}万）</p>
          <button class="p3-btn is-pri" data-p3-lab-invest="${prefId}:2000">2,000万円を投資して即解放</button>
        </div>
      ` : `
        <div class="p3-list">
          ${(pref.labSkills || []).map((sid) => {
            const def = cfg.skills.defs.find((d) => d.id === sid);
            if (!def) return "";
            const owned = !!hero.skills?.[sid];
            const baseDef = cfg.skills.defs.find((d) => d.id === def.base);
            return `
              <div class="p3-card">
                <div class="p3-card-head"><strong>${def.name}</strong><span class="p3-sub">前提：${baseDef?.name || "-"}</span></div>
                <p class="p3-desc">${def.desc}</p>
                <button class="p3-btn ${owned ? "" : "is-pri"}" data-p3-lab-mission="${sid}" ${owned || lab.activeMission ? "disabled" : ""}>
                  ${owned ? "習得済み" : lab.activeMission ? "他ミッション進行中" : `ミッション受注(${lCfg.missionCost}万)`}
                </button>
              </div>
            `;
          }).join("")}
        </div>
      `}

      <div class="p3-sec-title">本拠地ラボ・限界突破（累計投資 ${homeInv}/10,000万）</div>
      <div class="p3-card">
        ${homeInv < lCfg.homeBreakthroughInvest ? `
          <button class="p3-btn is-pri" data-p3-lab-invest="${homePrefId}:2000">本拠地ラボへ2,000万円投資</button>
        ` : `
          <div class="p3-list">
            <button class="p3-btn is-gold" data-p3-lab-unlock="pot" ${lab.potUnlocked ? "disabled" : ""}>
              ${lab.potUnlocked ? `済：限界突破（${lCfg.potLimitBreakFrom ?? 80}以上の強化費用×${lCfg.potLimitBreakCostMul ?? 0.35}）` : `限界突破：高い能力ほど伸ばしやすくなる（${lCfg.potLimitBreakFrom ?? 80}以上の強化費用×${lCfg.potLimitBreakCostMul ?? 0.35}・2億円）`}
            </button>
            <button class="p3-btn is-gold" data-p3-lab-unlock="extreme" ${lab.extremeUnlocked ? "disabled" : ""}>
              ${lab.extremeUnlocked ? `済：極限理論（永続経験点+${Math.round((lCfg.extremeTheoryExpBoost ?? 0.90) * 100)}%）` : "極限トレーニング理論（3億円）"}
            </button>
            <button class="p3-btn" data-p3-lab-unlock="antiAging" ${lab.antiAgingYear === year ? "disabled" : ""}>
              アンチエイジング解析（30歳〜 / 200万）
            </button>
            <button class="p3-btn" data-p3-lab-break="1">
              変化球研究（150万 / 1週・天井あり）
            </button>
          </div>
        `}
      </div>
    `;
  }

  return `
    <section class="p3-screen">
      <header class="p3-header">
        <button class="p3-back" data-p3-close="1">← 戻る</button>
        <h2>趣味・工房・ラボ</h2>
        <span class="p3-money">${life.money || 0}万</span>
      </header>
      <nav class="p3-tabs">
        <button class="p3-tab ${tab === "hobby" ? "is-active" : ""}" data-p3-tab="hobby">趣味(7種)</button>
        <button class="p3-tab ${tab === "craft" ? "is-active" : ""}" data-p3-tab="craft">職人の工房</button>
        <button class="p3-tab ${tab === "lab" ? "is-active" : ""}" data-p3-tab="lab">科学ラボ</button>
      </nav>
      ${toast ? `<div class="p3-toast">${toast}</div>` : ""}
      <div class="p3-body">${body}</div>
    </section>
  `;
}
