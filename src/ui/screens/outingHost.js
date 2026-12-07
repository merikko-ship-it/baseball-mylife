// src/ui/screens/outingHost.js
// お出かけ画面（箱庭マップ・なじみ度・ご当地メシ・おみやげ・誘う）をアプリにつなぐ
import { h } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { Rng } from "../../core/rng.js";
import { weekInfo, weekLabel } from "../../core/calendar.js";
import { heroOf, startWeek } from "../../core/career.js";
import { weekTown, isOutingNoGameWeek } from "../../core/hero/teamPrefs.js";
import {
  getPrefConfig,
  getPrefSpots,
  rollWeeklyMarkers,
  getInvitablePeople,
  buySouvenir,
  giveSouvenir,
  buyBook,
  buyLifeGood,
  outingAbsWeek,
} from "../../core/hero/outing.js";
import { hasActedPhase3ThisWeek } from "./hobbyCraftLabHost.js";
import { proceedAfterPractice } from "./week.js";
import { renderOutingScreen } from "./outing.js";

/** 週に1回だけマーカーを決め、同じ週のあいだは固定して返す（G.rng を消費しない） */
export function weeklyMarkersFor(appState, G, pref, isHome, cfg = CONFIG) {
  const cache = appState.outingMarkers || (appState.outingMarkers = {});
  const key = `${G.seed}:${G.L.year}:${G.week}:${pref.id}:${isHome ? 1 : 0}`;
  if (!cache[key]) {
    const r = Rng.fromSeed(`outing-markers-${key}`);
    cache[key] = rollWeeklyMarkers(heroOf(G), pref, isHome, cfg, () => r.next());
  }
  return cache[key];
}

function seasonFromMonth(month) {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

function formatOutingToast(res, fallback) {
  if (!res || !res.ok) return res?.reason || "実行できませんでした";
  return res.msg || fallback;
}

export function outingScreen(app, params = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const back = params.back || "actions";
  const townInfo = weekTown(G, CONFIG);
  const canSwitchPref = !!(p.life?.hasPrivateJet && isOutingNoGameWeek(G, CONFIG));

  const weekKey = `${G.L.year}-${G.week}`;
  const ui = app.S.outingUi || (app.S.outingUi = {
    weekKey,
    prefId: null,
    selectedSpotId: "",
    subModal: null,
    result: null,
    toast: "",
  });
  if (ui.weekKey !== weekKey) {
    ui.weekKey = weekKey;
    ui.prefId = null;
    ui.selectedSpotId = "";
    ui.subModal = null;
    ui.result = null;
    ui.toast = "";
  }

  const activePrefId = canSwitchPref && ui.prefId ? ui.prefId : townInfo.prefId;
  const activeIsHome = activePrefId === townInfo.prefId ? townInfo.isHome : false;
  const pref = getPrefConfig(activePrefId, CONFIG);
  const month = weekInfo(G.week, CONFIG).month;
  const season = seasonFromMonth(month);
  const wRng = Rng.fromSeed(`outing-weather-${G.seed}-${G.L.year}-${G.week}-${pref.id}`);
  const weatherLabel = ["晴", "晴", "曇", "小雨"][Math.floor(wRng.next() * 4)];
  const markers = weeklyMarkersFor(app.S, G, pref, activeIsHome, CONFIG);

  const wrap = h("div", { class: "out-host" });
  wrap.innerHTML = renderOutingScreen({
    hero: p,
    prefId: activePrefId,
    isHome: activeIsHome,
    season,
    weatherLabel,
    cfg: CONFIG,
    selectedSpotId: ui.selectedSpotId,
    markers,
    subModal: ui.subModal,
    result: ui.result,
    toast: ui.toast,
    canSwitchPref,
  });
  ui.toast = "";

  wrap.addEventListener("change", (ev) => {
    const selEl = ev.target.closest("[data-out-pref]");
    if (!selEl) return;
    ui.prefId = selEl.value;
    ui.selectedSpotId = "";
    ui.subModal = null;
    app.refresh();
  });

  wrap.addEventListener("click", async (ev) => {
    const pin = ev.target.closest("[data-map-spot]");
    if (pin) {
      ui.selectedSpotId = pin.dataset.mapSpot || "";
      ui.subModal = null;
      app.refresh();
      return;
    }

    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset || {};

    if (d.outClose) { app.go(back); return; }
    if ("outModal" in d) { ui.subModal = d.outModal || null; app.refresh(); return; }
    if (d.outOpenP3) {
      app.go("phase3", { tab: d.outOpenP3, back: "outing", prefId: activePrefId });
      return;
    }

    if (d.outBuySv) {
      const sv = (pref.souvenirs || []).find((x) => x.id === d.outBuySv);
      if (!sv) return;
      const r = buySouvenir(p, sv);
      ui.toast = formatOutingToast(r, `${sv.name}を購入した！（所持 ${r.count || 1}個）`);
      if (r.ok) await app.save();
      app.refresh();
      return;
    }

    if (d.outBuyGood) {
      const gd = (CONFIG.outing.lifeGoods || []).find((x) => x.id === d.outBuyGood);
      if (!gd) return;
      const r = buyLifeGood(p, gd, CONFIG);
      ui.toast = formatOutingToast(r, `${gd.name}を購入した！`);
      if (r.ok) await app.save();
      app.refresh();
      return;
    }

    if (d.outBuyBook) {
      const bk = (CONFIG.outing.books || []).find((x) => x.id === d.outBuyBook);
      if (!bk) return;
      const r = buyBook(p, bk);
      ui.toast = formatOutingToast(r, `『${bk.name}』を購入した！`);
      if (r.ok) await app.save();
      app.refresh();
      return;
    }

    if (d.outGive) {
      const [svId, targetId] = d.outGive.split(":");
      const allSv = (CONFIG.outing.prefectures || []).flatMap((x) => x.souvenirs || []);
      const sv = allSv.find((x) => x.id === svId);
      if (!sv) return;
      const r = giveSouvenir(p, sv, targetId, outingAbsWeek(G.L.year, G.week, CONFIG), CONFIG);
      ui.toast = formatOutingToast(r, `${sv.name}を贈った！`);
      if (r.ok) await app.save();
      app.refresh();
      return;
    }

    if (d.outGo || d.outPickWho) {
      const spots = getPrefSpots(pref, CONFIG);
      const sel = spots.find((s) => s.id === ui.selectedSpotId);
      if (!sel) return;
      if (hasActedPhase3ThisWeek(p, G.L.year, G.week)) {
        ui.toast = "今週はすでに趣味・素材活動を行ったため、お出かけできません";
        ui.subModal = null;
        app.refresh();
        return;
      }

      let opts;
      if (d.outGo === "join") {
        opts = { isHome: activeIsHome, mode: "join", marker: markers[sel.id] || null };
      } else if (d.outGo === "solo") {
        opts = { isHome: activeIsHome, mode: "solo" };
      } else {
        const companion = getInvitablePeople(p, activeIsHome).find((x) => x.id === d.outPickWho) || null;
        opts = { isHome: activeIsHome, mode: "invite", companion };
      }

      const pitchesBefore = p.role === "p" && Array.isArray(p.pitches)
        ? p.pitches.map((x) => ({ name: x.name, lv: x.lv }))
        : null;
      const choice = { action: "outing", outing: { prefId: activePrefId, spot: sel, opts } };
      try {
        const rep = startWeek(G, choice, CONFIG);
        app.S.flow = { choice, rep, pitchesBefore, played: null, summary: null };
        ui.result = rep.outing;
        ui.subModal = null;
        ui.toast = "";
        app.refresh();
      } catch (e) {
        ui.toast = e?.message || "お出かけできませんでした";
        ui.subModal = null;
        app.refresh();
      }
      return;
    }

    if (d.outDone) {
      ui.result = null;
      ui.selectedSpotId = "";
      ui.subModal = null;
      ui.prefId = null;
      proceedAfterPractice(app);
    }
  });

  return { title: "お出かけ", sub: weekLabel(G.L.year, G.week), body: [wrap] };
}
