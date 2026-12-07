// src/ui/screens/hobbyCraftLabHost.js
// フェーズ3（趣味・職人の工房・科学ラボ）画面をアプリにつなぐ
import { h } from "../dom.js";
import { CONFIG, weeksPerYear } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { weekLabel } from "../../core/calendar.js";
import { formatExpText } from "../format.js";
import { cityPrefId } from "../../core/hero/outing.js";
import { weekTown } from "../../core/hero/teamPrefs.js";
import {
  playHobby,
  buyHobbyTool,
  enterHobbyTournament,
  gatherCraftMaterial,
  craftOrUpgradeGear,
  rescueFakeWorkshop,
  investLab,
  startLabAnalysis,
  startLabMission,
  execLabSpecial,
} from "../../core/hero/hobbyCraftLab.js";
import { renderPhase3Screen } from "./hobbyCraftLab.js";

/** 1年の最後の5週が 40〜44 になるよう全国大会用の週番号へ換算 */
export function phase3TourneyWeek(week, cfg = CONFIG) {
  return 44 - (weeksPerYear(cfg) - 1 - week);
}

/** 今週すでに「1週消費」のフェーズ3行動を使ったか */
export function hasActedPhase3ThisWeek(hero, year, week) {
  const act = hero?.life?.p3ActWeek;
  return !!act && act.year === year && act.week === week;
}

function markActedPhase3ThisWeek(hero, year, week) {
  if (!hero.life) hero.life = {};
  hero.life.p3ActWeek = { year, week };
}

function formatActionResult(r, fallback) {
  if (!r || !r.ok) return r?.reason || "実行できませんでした";
  if (r.msg) return r.msg;
  if (Array.isArray(r.notes) && r.notes.length) return r.notes.join(" ");
  return fallback;
}

export function phase3Screen(app, params = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const back = params.back || "home";
  const ui = app.S.p3Ui || (app.S.p3Ui = { tab: "hobby", toast: "" });
  if (params.tab && ui._tabParam !== params) {
    ui.tab = params.tab;
    ui._tabParam = params;
  }
  const homePrefId = cityPrefId(p.teamId, CONFIG);
  const prefId = params.prefId || weekTown(G, CONFIG).prefId;
  const p3Week = phase3TourneyWeek(G.week, CONFIG);
  const actedThisWeek = hasActedPhase3ThisWeek(p, G.L.year, G.week);

  const wrap = h("div", { class: "p3-host" });
  wrap.innerHTML = renderPhase3Screen({
    hero: p,
    prefId,
    homePrefId,
    week: p3Week,
    year: G.L.year,
    cfg: CONFIG,
    tab: ui.tab,
    toast: ui.toast,
  });
  ui.toast = "";

  if (actedThisWeek && typeof wrap.querySelectorAll === "function") {
    for (const sel of ["[data-p3-hobby-play]", "[data-p3-hobby-tourney]", '[data-p3-mat-act$=":act"]']) {
      for (const btn of wrap.querySelectorAll(sel)) btn.disabled = true;
    }
    const bodyEl = typeof wrap.querySelector === "function" ? wrap.querySelector(".p3-body") : null;
    if (bodyEl) {
      const note = h("div", { class: "p3-note p3-acted" }, "今週はもう出かけた（趣味・素材活動・大会は1週に1回まで）");
      if (typeof bodyEl.prepend === "function") bodyEl.prepend(note);
      else bodyEl.append(note);
    }
  }

  const finish = async (res, fallbackMsg, isWeeklyAct = false) => {
    if (res?.ok && isWeeklyAct) markActedPhase3ThisWeek(p, G.L.year, G.week);
    ui.toast = formatActionResult(res, fallbackMsg);
    if (res?.ok) await app.save();
    app.refresh();
  };

  wrap.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset || {};

    if (d.p3Close) { app.go(back); return; }
    if (d.p3Tab) { ui.tab = d.p3Tab; app.refresh(); return; }

    if (d.p3HobbyPlay) {
      if (hasActedPhase3ThisWeek(p, G.L.year, G.week)) {
        await finish({ ok: false, reason: "今週はもう出かけた" }, "");
        return;
      }
      const r = playHobby(p, d.p3HobbyPlay, CONFIG);
      const expText = r.ok ? formatExpText(r.gainedExp, CONFIG) : "";
      const baseMsg = `${r.def?.name || "趣味"}を楽しんだ！${expText ? `（${expText}）` : ""}`;
      const resForMsg = r.ok && expText && Array.isArray(r.notes) && r.notes.length
        ? { ...r, notes: [...r.notes, expText] }
        : r;
      await finish(resForMsg, baseMsg, true);
      return;
    }

    if (d.p3HobbyBuy) {
      const [id, tierStr] = d.p3HobbyBuy.split(":");
      const r = buyHobbyTool(p, id, Number(tierStr), CONFIG);
      await finish(r, `${r.tool?.name || "道具"}を購入した！`);
      return;
    }

    if (d.p3HobbyTourney) {
      if (hasActedPhase3ThisWeek(p, G.L.year, G.week)) {
        await finish({ ok: false, reason: "今週はもう出かけた" }, "");
        return;
      }
      const [id, tactic] = d.p3HobbyTourney.split(":");
      const r = enterHobbyTournament(p, id, tactic, G.L.year, CONFIG, () => G.rng.next());
      await finish(r, "全国大会に出場した！", true);
      return;
    }

    if (d.p3MatAct) {
      const [matId, mode] = d.p3MatAct.split(":");
      const isAct = mode === "act";
      if (isAct && hasActedPhase3ThisWeek(p, G.L.year, G.week)) {
        await finish({ ok: false, reason: "今週はもう出かけた" }, "");
        return;
      }
      const r = gatherCraftMaterial(p, matId, mode, CONFIG);
      await finish(r, "素材活動を行った！", isAct);
      return;
    }

    if (d.p3CraftMake) {
      const r = craftOrUpgradeGear(p, d.p3CraftMake, CONFIG, () => G.rng.next());
      await finish(r, "工房で製作を進めた！");
      return;
    }

    if (d.p3CraftRescue) {
      const r = rescueFakeWorkshop(p, d.p3CraftRescue, CONFIG);
      await finish(r, "本物の師匠に作り直してもらった！");
      return;
    }

    if (d.p3LabInvest) {
      const [targetPref, amountStr] = d.p3LabInvest.split(":");
      const r = investLab(p, targetPref, Number(amountStr), CONFIG);
      await finish(r, `ラボへ投資した（累計 ${r.total || 0}万円）`);
      return;
    }

    if (d.p3LabAnalysis) {
      const labels = CONFIG.expGrowth?.labels || {};
      const r = startLabAnalysis(p, d.p3LabAnalysis, G.L.year, CONFIG);
      await finish(r, `${labels[d.p3LabAnalysis] || d.p3LabAnalysis}の動作解析を開始！（${r.weeks || 10}週間+35%）`);
      return;
    }

    if (d.p3LabMission) {
      const r = startLabMission(p, prefId, d.p3LabMission, CONFIG);
      await finish(r, `ミッション「${r.mission?.skillName || ""}」を受注した！`);
      return;
    }

    if (d.p3LabUnlock) {
      const r = execLabSpecial(p, homePrefId, d.p3LabUnlock, G.L.year, CONFIG, () => G.rng.next());
      await finish(r, "ラボメニューを実行した！");
      return;
    }

    if (d.p3LabBreak) {
      const r = execLabSpecial(p, homePrefId, "breakResearch", G.L.year, CONFIG, () => G.rng.next());
      await finish(r, "変化球研究を実行した！");
    }
  });

  return { title: "趣味・工房・ラボ", sub: weekLabel(G.L.year, G.week), body: [wrap] };
}
