// 能力強化の画面をアプリにつなぐ（描画は upgrade.js の renderUpgradeScreen。ここはクリックと保存だけ）。フェーズ1（2026-12-07）
import { h } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { weekLabel } from "../../core/calendar.js";
import { learnSkill, exchangeShards } from "../../core/hero/upgrade.js";
import { heroCaps, upgradeHeroAbility } from "../../core/hero/upgradeApply.js";
import { abilityName } from "../format.js";
import { renderUpgradeScreen } from "./upgrade.js";

export function upgradeScreen(app, params = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const ui = app.S.upgradeUi || (app.S.upgradeUi = { tab: "ab", skillFilter: "ready", toast: "" });
  const back = params.back || "home";
  const wrap = h("div", { class: "up-host" });
  wrap.innerHTML = renderUpgradeScreen({ hero: p, caps: heroCaps(p, CONFIG), cfg: CONFIG, ...ui });
  ui.toast = ""; // 知らせは1回だけ

  const done = async (msg) => {
    ui.toast = msg;
    await app.save();
    app.refresh();
  };
  wrap.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.upClose) { app.go(back); return; }
    if (d.upTab) { ui.tab = d.upTab; app.refresh(); return; }
    if (d.upFilter) { ui.skillFilter = d.upFilter; app.refresh(); return; }
    if (d.upAb) {
      const r = upgradeHeroAbility(p, d.upAb, CONFIG);
      if (r.ok) await done(`${abilityName(d.upAb)}が上がった！`);
      return;
    }
    if (d.upSkill) {
      const def = CONFIG.skills.defs.find((x) => x.id === d.upSkill);
      const r = def ? learnSkill(p, def, CONFIG) : { ok: false };
      if (r.ok) await done(def.kind === "minus" ? `「${def.name}」を克服した！` : def.kind === "grade" ? `「${def.name}」が ${p.skills[def.id] || "D"} になった！` : `「${def.name}」を覚えた！`);
      return;
    }
    if (d.upEx) {
      const [mode, kind] = d.upEx.split(":");
      const r = exchangeShards(p, mode, kind, CONFIG);
      if (r.ok) await done("かけらを交換した");
    }
  });
  return { title: "能力強化", sub: weekLabel(G.L.year, G.week), body: [wrap] };
}
