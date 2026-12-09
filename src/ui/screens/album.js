// 思い出のアルバム画面（T-056・375px 縦画面対応・めくる／スワイプ／最終まとめ／殿堂閲覧）
import { h, button, card } from "../dom.js";
import { CONFIG, weeksPerYear } from "../../core/config.js";
import { weekInfo } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { avg, ops, era, f3, innings } from "../../core/league/stats.js";
import {
  pickAlbumPages,
  sceneForAlbumEntry,
  retireAlbumMessages,
} from "../../core/hero/album.js";
import { team, teamShort } from "../format.js";
import { teamArt } from "../svgBridge.js";
import { sceneView } from "../scene.js";
import { loadHall } from "../storage.js";

const eraOf = (c) => (c.out ? era(c).toFixed(2) : "—");

function formatAlbumWhen(entry, cfg = CONFIG) {
  const yr = entry.year ?? 1;
  const age = entry.age != null ? `${entry.age}歳` : "";
  let monthPart = "";
  if (Number.isFinite(entry.week)) {
    const maxW = Math.max(0, weeksPerYear(cfg) - 1);
    const w = Math.max(0, Math.min(entry.week, maxW));
    try {
      const info = weekInfo(w, cfg);
      if (info?.month) monthPart = `${info.month}月`;
    } catch {
      monthPart = "";
    }
  }
  const dateStr = monthPart ? `${yr}年目 ${monthPart}` : `${yr}年目`;
  return age ? `${dateStr}（${age}）` : dateStr;
}

function teamColorCard(teamId, entry, cfg = CONFIG) {
  const art = teamArt(teamId, cfg);
  const tName = teamShort(teamId);
  return h("div", {
    class: "album-team-card",
    style: `background:linear-gradient(135deg, ${art.color}, #1e293b); color:${art.ink};`,
  },
  h("div", { class: "album-team-emblem", style: `border-color:${art.ink}` }, art.letter || "★"),
  h("div", { class: "album-team-meta" },
    h("div", { class: "album-team-name" }, tName),
    h("div", { class: "album-team-year" }, formatAlbumWhen(entry, cfg))));
}

function renderFinalPage(G, p, cfg = CONFIG) {
  const r = G.retirement;
  const c = r.career;
  const msgs = retireAlbumMessages(G, cfg);
  const titleCount = Object.values(r.titles || {}).reduce((a, b) => a + b, 0);
  const cell = (label, v) => h("div", {}, h("span", { class: "muted small" }, label), h("div", {}, v));
  const statsGrid = r.role === "p"
    ? h("div", { class: "info-grid four album-final-grid" },
      cell("登板", c.g), cell("勝利", c.w), cell("敗戦", c.l), cell("防御率", eraOf(c)),
      cell("セーブ", c.sv), cell("ホールド", c.hld || 0), cell("奪三振", c.so), cell("投球回", innings(c.out).replace(/ .*/, "")))
    : h("div", { class: "info-grid four album-final-grid" },
      cell("試合", c.g), cell("安打", c.h), cell("本塁打", c.hr), cell("打点", c.rbi),
      cell("打率", f3(avg(c))), cell("OPS", f3(ops(c))), cell("盗塁", c.sb), cell("タイトル", titleCount));

  let subGrid = null;
  if (r.twoWay && r.career2 && r.career2.g > 0) {
    const c2 = r.career2;
    subGrid = r.role === "p"
      ? h("div", { class: "info-grid four album-final-grid", style: "margin-top:8px" },
        cell("試合", c2.g), cell("安打", c2.h), cell("本塁打", c2.hr), cell("打点", c2.rbi),
        cell("打率", f3(avg(c2))), cell("OPS", f3(ops(c2))), cell("盗塁", c2.sb), cell("二刀流", "打撃"))
      : h("div", { class: "info-grid four album-final-grid", style: "margin-top:8px" },
        cell("登板", c2.g), cell("勝利", c2.w), cell("敗戦", c2.l), cell("防御率", eraOf(c2)),
        cell("セーブ", c2.sv), cell("ホールド", c2.hld || 0), cell("奪三振", c2.so), cell("投球回", innings(c2.out).replace(/ .*/, "")));
  }

  return h("section", { class: "card album-card album-final-card" },
    h("div", { class: "album-when" }, "これまでの数字"),
    h("h2", { class: "album-headline" }, `${r.name}　プロ${r.years}年間の足跡`),
    h("p", { class: "muted small", style: "margin:0 0 8px" }, `${team(r.teamId)}・${r.pos}・${r.age}歳で引退「${r.honor}」`),
    statsGrid,
    subGrid,
    h("div", { class: "album-final-msgs" },
      h("div", { class: "album-msg-item" }, h("span", { class: "album-msg-who" }, "💐 家族から"), h("p", {}, msgs.family)),
      h("div", { class: "album-msg-item" }, h("span", { class: "album-msg-who" }, "🧢 監督から"), h("p", {}, msgs.manager)),
      h("div", { class: "album-msg-item" }, h("span", { class: "album-msg-who" }, "📣 ファンから"), h("p", {}, msgs.fans))));
}

function renderHallAlbum(app, params) {
  const list = loadHall();
  const entry = list.find((x) => x.key === params.hallKey) || null;
  const backPage = params.backPage || 0;
  const items = Array.isArray(entry?.album) ? entry.album : [];
  const body = [
    h("div", { class: "album-top" },
      button("← 殿堂へもどる", () => app.go("hall", { page: backPage }), "btn small secondary album-top-btn"),
      h("span", { class: "album-count" }, `📷 ${items.length}件`)),
  ];
  if (!entry) {
    body.push(card(null, h("p", { class: "muted" }, "選手の記録が見つかりませんでした。")));
  } else {
    body.push(card(
      `${entry.name}（${entry.team}・${entry.years}年）`,
      items.length
        ? h("ul", { class: "album-hall-list" }, items.map((x) =>
          h("li", { class: "album-hall-row" },
            h("span", { class: "album-hall-when" }, `${x.year}年目${x.age != null ? `(${x.age}歳)` : ""}`),
            h("span", { class: "album-hall-title" }, x.title))))
        : h("p", { class: "muted small" }, "アルバムの見出しは残っていません。")));
  }
  return {
    title: "思い出のアルバム",
    sub: entry ? `${entry.name}の記録` : "殿堂",
    body,
  };
}

function attachSwipe(el, onLeft, onRight) {
  if (!el || typeof el.addEventListener !== "function") return;
  let sx = null;
  let sy = null;
  el.addEventListener("touchstart", (e) => {
    const t = e.touches && e.touches[0];
    if (!t) return;
    sx = t.clientX;
    sy = t.clientY;
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (sx == null || sy == null) return;
    const t = e.changedTouches && e.changedTouches[0];
    const endX = t ? t.clientX : null;
    const endY = t ? t.clientY : null;
    const dx = endX != null ? endX - sx : 0;
    const dy = endY != null ? endY - sy : 0;
    sx = null;
    sy = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) onLeft();
      else onRight();
    }
  }, { passive: true });
}

export function albumScreen(app, params = {}) {
  const mode = params.mode || "browse";
  if (mode === "hall") return renderHallAlbum(app, params);

  const G = app.S.G;
  const p = G ? heroOf(G) : null;
  if (!G || !p) {
    return {
      title: "思い出のアルバム",
      body: [card(null, h("p", { class: "muted" }, "選手データがありません。")), button("もどる", () => app.go("title"), "btn secondary")],
    };
  }

  const isRetire = mode === "retire";
  const fast = !!app.S?.settings && app.S.settings.speed === "fast";
  const pages = pickAlbumPages(p, CONFIG.album?.maxPages ?? 24, CONFIG);
  const hasFinal = isRetire && !!G.retirement;
  const totalPages = hasFinal ? pages.length + 1 : pages.length;
  const backScreen = params.back || "stats";
  const backParams = params.backParams || { view: "me" };

  if (totalPages === 0) {
    return {
      title: "思い出のアルバム",
      sub: `${G.L.year}年目`,
      body: [
        card(null, h("p", { class: "muted" }, "まだアルバムに残った場面はありません。これからの活躍が自動で書き留められます。")),
        button("もどる", () => app.go(backScreen, backParams), "btn secondary"),
      ],
    };
  }

  const page = Math.max(0, Math.min(Number(params.page) || 0, totalPages - 1));
  const goPage = (next) => {
    if (next < 0 || next >= totalPages) return;
    app.go("album", { ...params, page: next });
  };

  const topBar = isRetire
    ? h("div", { class: "album-top" },
      h("span", { class: "album-count" }, `📷 ${page + 1} / ${totalPages}`),
      button("スキップ →", () => app.go("retire"), "btn small secondary album-top-btn"))
    : h("div", { class: "album-top" },
      button("← もどる", () => app.go(backScreen, backParams), "btn small secondary album-top-btn"),
      h("span", { class: "album-count" }, `📷 ${page + 1} / ${totalPages}`));

  let mainCard;
  if (hasFinal && page === pages.length) {
    mainCard = renderFinalPage(G, p, CONFIG);
  } else {
    const entry = pages[page];
    const sc = sceneForAlbumEntry(entry, CONFIG);
    const artEl = sc
      ? sceneView({
        sceneId: sc.id,
        ...(sc.variant ? { variant: sc.variant } : {}),
        time: sc.time || "day",
        teamId: p.teamId,
        fast,
        compact: true,
      })
      : teamColorCard(p.teamId, entry, CONFIG);

    mainCard = h("section", { class: "card album-card" },
      h("div", { class: "album-when" }, formatAlbumWhen(entry, CONFIG)),
      h("h2", { class: "album-headline" }, entry.title),
      h("div", { class: "album-art" }, artEl),
      h("p", { class: "album-text" }, entry.text));
  }

  attachSwipe(
    mainCard,
    () => { if (page < totalPages - 1) goPage(page + 1); },
    () => { if (page > 0) goPage(page - 1); }
  );

  const isLast = page >= totalPages - 1;
  const nextBtn = isLast
    ? (isRetire
      ? button("引退画面へ →", () => app.go("retire"), "btn album-nav-btn")
      : button("もどる", () => app.go(backScreen, backParams), "btn secondary album-nav-btn"))
    : button("次の1枚 →", () => goPage(page + 1), "btn album-nav-btn");

  const nav = h("div", { class: "album-nav" },
    button("← 前の1枚", () => goPage(page - 1), "btn secondary album-nav-btn", { disabled: page === 0 }),
    nextBtn);

  return {
    title: "思い出のアルバム",
    sub: isRetire ? `${G.retirement?.year ?? G.L.year}年目のオフ` : `${p.name}`,
    body: [
      topBar,
      mainCard,
      nav,
      !isLast ? h("p", { class: "muted small center album-hint" }, "左右のスワイプでもめくれます") : null,
    ],
  };
}
