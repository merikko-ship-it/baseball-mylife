// まとめて進めた週のまとめ（第2弾 2e E1）。計算は core/batch.js
import { h, button, card, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel, weekInfo } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { runWeeks, batchTotals } from "../../core/batch.js";
import { duelCard } from "./rivals.js";
import { doctorBanner } from "./doctor.js";
import { captainBanner } from "./captain.js";
import { mountainCampBanner } from "./mountainCamp.js";
import { encounterBanner } from "./encounter.js";
import { abilityName, formatExpText, rank, gameLine, money, appeared, isPitchStats, eraText, actionIcon, ACTION_SHORT, NEWS_ICON } from "../format.js";
import { velocityKmh } from "../../core/hero/abilities.js";
import { peekName, linkPlayerNames } from "../peek.js";
import { enterAwaken } from "./week.js";
import { createInjuryFxOverlay, prefersReducedMotion } from "../fx.js";
import { playSfx } from "../sfx.js";

/** 行動を選ぶ画面から：まとめて進めて、まとめの画面へ */
export async function runBatch(app, choice, n) {
  const G = app.S.G, p = heroOf(G);
  const before = {
    trust: p.life.trust, money: p.life.money, ab: { ...p.ab }, year: G.L.year, week: G.week,
    pitches: (p.role === "p" || p.twoWay) && Array.isArray(p.pitches) ? p.pitches.map((x) => ({ name: x.name, lv: x.lv })) : null,
  };
  let res;
  try { res = runWeeks(G, choice, n); } catch (e) { await alertDialog(String(e.message)); app.refresh(); return; }
  const totals = batchTotals(G, res, before);
  const last = res.weeks[res.weeks.length - 1];
  app.S.flow = { batch: { res, totals, before, n }, summary: last };
  try { await app.save(); } catch (e) { app.S.flow.saveError = e.message; }
  app.go("batch");
}

function practiceTags(rep) {
  const tags = [];
  if (rep.great) tags.push(h("span", { class: "practice-tag great" }, "大成功！"));
  if ((rep.skillEvents || []).some((e) => e.type !== "cue")) tags.push(h("span", { class: "practice-tag insight" }, "ひらめき"));
  if (rep.taught) tags.push(h("span", { class: "practice-tag teach" }, "伝授！"));
  return tags;
}

function perfText(s) {
  const P = s.perf;
  const P2 = s.perf2;
  const parts = [];
  for (const [k, label] of [["active", "一軍"], ["farm", "二軍"], ["ex", "OP戦"], ["post", "PS"]]) {
    const a1 = appeared(P[k]), a2 = P2 && appeared(P2[k]);
    if (a1 || a2) {
      const txt = a1 && a2 ? `${gameLine(P[k])} ／ ${gameLine(P2[k])}` : a2 ? gameLine(P2[k]) : gameLine(P[k]);
      parts.push(`${label} ${txt}`);
      break;
    }
  }
  return parts.join("");
}

function sumOneRole(weeks, key, isPit) {
  if (isPit) {
    for (const [lv, label] of [["active", "一軍"], ["farm", "二軍"]]) {
      const t = { g: 0, gs: 0, w: 0, l: 0, sv: 0, hld: 0, out: 0, er: 0, r: 0, h: 0, bb: 0, so: 0, hr: 0 };
      for (const s of weeks) { const l = s[key]?.[lv]; if (l) for (const k in t) t[k] += l[k] || 0; }
      if (t.g) return h("p", { class: "small", style: "margin:6px 0 0" }, `⚾ ${label}：${t.g}登板 ${t.w}勝${t.l}敗${t.sv ? ` ${t.sv}S` : ""}${t.hld ? ` ${t.hld}H` : ""} ${Math.floor(t.out / 3)}${t.out % 3 ? ` ${t.out % 3}/3` : ""}回 ${t.so}奪三振（防御率 ${eraText(t)}）`);
    }
    return null;
  }
  for (const [lv, label] of [["active", "一軍"], ["farm", "二軍"]]) {
    const t = { pa: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, so: 0 };
    for (const s of weeks) { const l = s[key]?.[lv]; if (l) for (const k in t) t[k] += l[k] || 0; }
    if (t.pa) return h("p", { class: "small", style: "margin:6px 0 0" }, `⚾ ${label}：${gameLine(t)}（打率 ${t.ab ? (t.h / t.ab).toFixed(3).replace(/^0/, "") : "—"}）`);
  }
  return null;
}

/** この間の一軍（なければ二軍）の成績の合計 */
function sumLine(weeks) {
  if (!weeks.length) return null;
  const pIsPit = weeks.some((s) => isPitchStats(s.perf?.active));
  const main = sumOneRole(weeks, "perf", pIsPit);
  const hasSub = weeks.some((s) => s.perf2);
  if (!hasSub) return main;
  const sub = sumOneRole(weeks, "perf2", !pIsPit);
  if (main && sub) return [main, sub];
  return main || sub;
}

export function batchScreen(app) {
  const G = app.S.G, p = heroOf(G);
  const { res, totals, before } = app.S.flow.batch;
  const weeks = res.weeks;
  const body = [];
  if (app.S.flow.saveError) body.push(h("div", { class: "banner red" }, app.S.flow.saveError));
  if (res.stop) body.push(h("div", { class: "banner small" }, `⏸ ${weeks.length}週目で止まった：${res.stop}`));
  if (res.autoRest) body.push(h("p", { class: "muted small", style: "margin:0 4px 6px" }, `疲れがたまった${res.autoRest}週は、休養にした`));

  // できごと（3つまで、残りは開く）
  const banner = (n) => h("div", { class: n.type === "injury" || n.type === "danger" ? "banner red small" : "banner small" }, `${NEWS_ICON[n.type] || "📣"} `, linkPlayerNames(n.text, G, { contextPlayers: [p] }));
  const status = weeks.map((s) => s.status).filter(Boolean);
  for (const st of status) body.push(h("div", { class: "banner small" }, `📋 ${st.reason}`));
  const news = totals.news;
  for (const n of news.slice(0, 3)) body.push(banner(n));
  if (news.length > 3) body.push(h("details", { class: "more-news" }, h("summary", {}, `ほか${news.length - 3}件のできごと`), ...news.slice(3).map(banner)));
  const docPrompt = doctorBanner(app, { batchTotals: totals });
  if (docPrompt) body.push(docPrompt);
  const capPrompt = captainBanner(app, { batchTotals: totals });
  if (capPrompt) body.push(capPrompt);
  const mcampPrompt = mountainCampBanner(app, { batchTotals: totals });
  if (mcampPrompt) body.push(mcampPrompt);
  const encPrompt = encounterBanner(app, { batchTotals: totals });
  if (encPrompt) body.push(encPrompt);

  // 伸びた能力・経験点
  const expText = formatExpText(totals.exp, CONFIG);
  const gains = Object.keys(totals.gains).filter((k) => {
    if ((p.role === "p" || p.twoWay) && k === "velocity") return velocityKmh(p.ab.velocity) > velocityKmh(before.ab.velocity) || totals.gains.velocity > 0.05;
    return Math.floor(p.ab[k] + 1e-9) > Math.floor(before.ab[k] + 1e-9) || totals.gains[k] > 0.05;
  });
  body.push(card(`📈 ${weeks.length}週の成果`,
    expText ? h("p", { class: "small exp-gain-line" }, `経験点 ${expText}`) : null,
    gains.length
      ? h("div", { class: "abilities-gain" }, gains.flatMap((k) => {
        if ((p.role === "p" || p.twoWay) && k === "velocity") {
          const b = velocityKmh(before.ab.velocity), a = velocityKmh(p.ab.velocity);
          return [h("div", { class: "gain" }, `${abilityName(k)} ${a > b ? `+${a - b}km/h` : ""}`, h("span", { class: "muted small", style: "font-weight:400;margin-left:6px" }, a > b ? `（${b} → ${a}km/h）` : "（次の+1km/hに近づいた）"))];
        }
        if ((p.role === "p" || p.twoWay) && k === "breaking") {
          const bMap = new Map((before.pitches || []).map((x) => [x.name, x.lv]));
          const moved = (p.pitches || []).filter((x) => bMap.has(x.name) && x.lv > bMap.get(x.name) + 1e-4);
          if (moved.length) {
            return moved.map((x) => {
              const bInt = Math.floor(bMap.get(x.name) + 1e-9), aInt = Math.floor(x.lv + 1e-9);
              return h("div", { class: "gain" }, `${x.name} ${aInt > bInt ? `+${aInt - bInt}` : ""}`, h("span", { class: "muted small", style: "font-weight:400;margin-left:6px" }, aInt > bInt ? `（${bInt} → ${aInt}）` : "（次の+1に近づいた）"));
            });
          }
          const rB = rank(before.ab.breaking), rA = rank(p.ab.breaking);
          return [h("div", { class: "gain" }, `${abilityName(k)}`, h("span", { class: "muted small", style: "font-weight:400;margin-left:6px" }, rA !== rB ? `（${rB} → ${rA}）` : `（${rA}・向上）`))];
        }
        const b = Math.floor(before.ab[k] + 1e-9), a = Math.floor(p.ab[k] + 1e-9);
        return [h("div", { class: "gain" }, `${abilityName(k)} ${a > b ? `+${a - b}` : ""}`, h("span", { class: "muted small", style: "font-weight:400;margin-left:6px" }, a > b ? `（${b} → ${a}）` : "（次の+1に近づいた）"))];
      }))
      : (!expText ? h("p", { class: "muted small" }, "能力は伸びなかった") : null),
    sumLine(weeks),
    h("dl", { class: "kv small", style: "margin-top:6px" },
      h("dt", {}, "🤝 信頼度"), h("dd", { class: totals.trust >= 0 ? "up" : "down" }, `${Math.round(p.life.trust)}（${totals.trust >= 0 ? "+" : ""}${Math.round(totals.trust * 10) / 10}）`),
      h("dt", {}, "🏦 貯金"), h("dd", {}, `${money(p.life.money)}（${totals.money >= 0 ? "+" : "−"}${money(Math.abs(Math.round(totals.money)))}）`))));

  // ライバルとの対決（この間の全部）
  if (app.S.settings.showDuels !== false) body.push(duelCard(G, weeks.flatMap((s) => s.duels || [])));

  // 週ごとの1行
  const rows = weeks.map((s) => {
    const info = weekInfo(s.week);
    const shortName = p.role === "p" && s.rep.action === "special" ? "ブルペン" : (ACTION_SHORT[s.rep.action] || s.rep.action);
    const modeNodes = s.rep.mode === "hard" || (!s.rep.mode && s.rep.extra) ? ["（ハード）"]
      : s.rep.mode === "mates" ? (s.rep.mate ? ["（", peekName(s.rep.mate.id, s.rep.mate.name), "と）"] : ["（仲間と）"]) : [];
    const actNode = s.rep.forcedRest
      ? h("span", { class: "icon-label" }, "🩹 休養")
      : h("span", { class: "icon-label" }, actionIcon(s.rep.action, 20), h("span", {}, shortName, ...modeNodes));
    return h("tr", {},
      h("td", {}, weekLabel(s.year, s.week).replace(/^\d+年目 /, "")),
      h("td", {}, h("div", { class: "batch-act-row" }, actNode, ...practiceTags(s.rep)), h("div", { class: "muted" }, perfText(s) || info.phase.name)));
  });
  body.push(card("🗓️ 週ごと", h("table", { class: "batch-weeks" }, h("tbody", {}, rows))));

  const last = weeks[weeks.length - 1];
  if (last && last.rep?.injury && app.S.flow && !app.S.flow.injuryFxShown && typeof document !== "undefined" && document.body) {
    app.S.flow.injuryFxShown = true;
    const ov = createInjuryFxOverlay(last.rep.injury, {
      fast: app.S.settings.speed === "fast",
      reducedMotion: prefersReducedMotion(),
      onShow: () => playSfx("strikeout"),
    });
    if (ov) document.body.append(ov);
  }
  const cta = last && last.awakening ? button("覚醒を見る", () => enterAwaken(app))
    : last && last.yearEnd ? button("シーズンのまとめへ", () => app.go("yearEnd"))
    : button("ホームへ", () => { app.S.flow = null; app.go("home"); });
  body.push(h("div", { class: "sticky-cta" }, cta));
  return { title: `${weeks.length}週のまとめ`, sub: `${weekLabel(before.year, before.week)} から`, body };
}
