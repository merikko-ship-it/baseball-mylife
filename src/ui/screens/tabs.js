// 下タブの画面：成績・できごと・設定
import { h, button, card, confirmDialog, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { standings, leaders, CATEGORIES } from "../../core/league/season.js";
import { addStats, blankBatting } from "../../core/league/stats.js";
import { team, teamShort, leagueName, avg, obp, ops, f3, statusName } from "../format.js";
import { showExport, doImport } from "./title.js";

// ---------------------------------------------------------------- 成績

function seg(options, current, onpick) {
  return h("div", { class: "seg", role: "group" }, options.map(([id, label]) =>
    h("button", { type: "button", "aria-pressed": String(id === current), onclick: () => onpick(id) }, label)));
}

function batTable(rows) {
  const head = ["", "試合", "打率", "本", "点", "安", "盗", "OPS"];
  return h("div", { class: "table-scroll" }, h("table", { class: "table" },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map(([label, s, me]) => h("tr", { class: me ? "me" : "" },
      h("td", {}, label), h("td", {}, s.g || 0), h("td", {}, f3(avg(s))), h("td", {}, s.hr || 0),
      h("td", {}, s.rbi || 0), h("td", {}, s.h || 0), h("td", {}, s.sb || 0), h("td", {}, f3(ops(s))))))));
}

function myStats(G) {
  const p = heroOf(G);
  const out = [];
  out.push(card("今季", batTable([["一軍", p.s], ["二軍", p.fs], ...(p.ps.pa ? [["ポストシーズン", p.ps]] : [])]),
    h("p", { class: "muted small", style: "margin-top:8px" }, `出塁率 ${f3(obp(p.s))}　四球 ${p.s.bb}　三振 ${p.s.so}　失策 ${p.s.e}`)));
  const hist = (p.history || []).map((x) => [`${x.year}年目`, x.s]);
  const career = (p.history || []).reduce((a, x) => addStats(a, x.s), blankBatting());
  out.push(card("年度別（一軍）", hist.length ? batTable([...hist, ["通算", career, true]]) : h("p", { class: "muted" }, "まだありません")));
  if (p.titles.length) out.push(card("獲得タイトル", h("ul", { class: "reasons" }, p.titles.map((t) => h("li", {}, h("span", {}, t.name), h("span", { class: "muted" }, `${t.year}年目`))))));
  return out;
}

function standingsView(G, rec = "rec") {
  const p = heroOf(G);
  return CONFIG.leagues.map((lg) => {
    const st = standings(G.L, lg.id, rec);
    return card(leagueName(lg.id) + (rec === "farmRec" ? "（二軍）" : ""),
      h("table", { class: "table" },
        h("thead", {}, h("tr", {}, ["球団", "勝", "負", "分", "勝率", "差"].map((x) => h("th", {}, x)))),
        h("tbody", {}, st.map((x, i) => h("tr", { class: x.teamId === p.teamId ? "me" : "" },
          h("td", {}, `${i + 1} ${teamShort(x.teamId)}`), h("td", {}, x.rec.w), h("td", {}, x.rec.l), h("td", {}, x.rec.t),
          h("td", {}, f3(x.pct)), h("td", {}, i ? x.gb.toFixed(1) : "-"))))));
  });
}

function leadersView(G, lgId) {
  const p = heroOf(G);
  return CATEGORIES.filter((c) => c.role === "f").map((c) => {
    const top = leaders(G.L, lgId, c.id, 5);
    const fmt = (v) => (["avg", "obp", "ops"].includes(c.id) ? f3(v) : v);
    return card(c.name, top.length
      ? h("table", { class: "table" }, h("tbody", {}, top.map((x, i) => h("tr", { class: x.p.id === p.id ? "me" : "" },
        h("td", {}, `${i + 1} ${x.p.name}`), h("td", { class: "muted small" }, teamShort(x.p.teamId)), h("td", {}, fmt(x.value))))))
      : h("p", { class: "muted small" }, "まだありません"));
  });
}

export function statsScreen(app, params) {
  const G = app.S.G;
  const view = params.view || "me";
  const lg = params.lg ?? CONFIG.teams[heroOf(G).teamId].league;
  const body = [seg([["me", "自分"], ["standings", "順位"], ["leaders", "ランキング"]], view, (v) => app.go("stats", { ...params, view: v }))];
  if (view === "me") body.push(...myStats(G));
  else if (view === "standings") body.push(...standingsView(G), ...standingsView(G, "farmRec"));
  else {
    body.push(seg(CONFIG.leagues.map((l) => [l.id, l.name]), lg, (v) => app.go("stats", { ...params, lg: v })));
    body.push(h("p", { class: "muted small" }, "打率・出塁率・OPS は規定打席以上の選手"));
    body.push(...leadersView(G, lg));
  }
  return { title: "成績", sub: weekLabel(G.L.year, G.week), body };
}

// ---------------------------------------------------------------- できごと（新聞は M8）

export function newsScreen(app) {
  const G = app.S.G;
  const log = (G.log || []).slice().reverse();
  return {
    title: "できごと",
    sub: weekLabel(G.L.year, G.week),
    body: [
      h("div", { class: "banner" }, "スポーツ新聞は準備中です。今はできごとの記録だけを見られます。"),
      card(null, log.length
        ? log.slice(0, 100).map((n) => h("div", { class: "news-item" }, h("div", { class: "when" }, weekLabel(n.year, Math.min(n.week, 40))), n.text))
        : h("p", { class: "muted" }, "まだ何もありません")),
    ],
  };
}

// ---------------------------------------------------------------- 設定

export function settingsScreen(app) {
  const G = app.S.G;
  const st = app.S.settings;
  const p = heroOf(G);
  const area = h("textarea", { class: "input", placeholder: "YML1. で始まる文字列を貼り付け" });
  return {
    title: "設定",
    body: [
      card("試合のモード",
        seg([["auto", "おまかせ"], ["live", "実況"], ["direct", "指示"]], st.gameMode, (v) => {
          if (v !== "auto") { alertDialog("実況・指示は準備中です。"); return; }
          app.updateSettings({ gameMode: v }); app.refresh();
        }),
        h("p", { class: "muted small" }, "実況・指示は次の段階で作ります。")),
      card("演出の速さ", seg([["normal", "ふつう"], ["fast", "速い"]], st.speed, (v) => { app.updateSettings({ speed: v }); app.refresh(); })),
      card("セーブ",
        h("p", { class: "small" }, `セーブ ${app.S.slot + 1}：${p.name}（${team(p.teamId)}・${statusName(p.life.status)}）`),
        h("p", { class: "muted small" }, st.lastExport ? `最後に書き出した日：${new Date(st.lastExport).toLocaleDateString("ja-JP")}` : "まだ書き出していません"),
        button("書き出す（コピー）", () => showExport(app, G).then(() => app.refresh()), "btn secondary"),
        h("h3", {}, "読み込み"),
        h("p", { class: "muted small" }, "書き出した文字列を貼り付けると、このセーブ枠に上書きして、その時点から再開します。"),
        area,
        h("div", { class: "spacer" }),
        button("読み込む", async () => {
          if (!(await confirmDialog("今のセーブを上書きします。", "上書きする"))) return;
          const NG = await doImport(app, area.value, app.S.slot);
          if (NG) { app.S.G = NG; app.S.flow = null; app.go("home"); }
        }, "btn secondary")),
      button("タイトルにもどる", () => app.toTitle(), "btn secondary"),
      h("p", { class: "muted small center", style: "margin-top:12px" }, "セーブは毎週の終わりに自動で保存されます"),
    ],
  };
}

