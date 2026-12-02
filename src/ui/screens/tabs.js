// 下タブの画面：成績・できごと・設定
import { h, button, card, meter } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { standings, leaders, CATEGORIES } from "../../core/league/season.js";
import { addStats, blankBatting } from "../../core/league/stats.js";
import { team, teamShort, leagueName, avg, obp, ops, f3, statusName, abilityName, NEWS_ICON } from "../format.js";
import { showExport, importDialog } from "./title.js";
import { skillTable } from "../skillview.js";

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

/** 「首位打者2回・MVP1回」のようにまとめる */
function titleSummary(titles) {
  const n = {};
  for (const t of titles) n[t.name] = (n[t.name] || 0) + 1;
  return Object.entries(n).map(([k, v]) => (v > 1 ? `${k}${v}回` : k)).join("・");
}

function myStats(G) {
  const p = heroOf(G);
  const out = [];
  out.push(card("今季", batTable([["一軍", p.s], ["二軍", p.fs], ...(p.ps.pa ? [["ポストシーズン", p.ps]] : [])]),
    h("p", { class: "muted small", style: "margin-top:8px" }, `出塁率 ${f3(obp(p.s))}　四球 ${p.s.bb}　三振 ${p.s.so}　失策 ${p.s.e}`)));
  const hist = (p.history || []).slice(-5).map((x) => [`${x.year}年目`, x.s]);
  const career = (p.history || []).reduce((a, x) => addStats(a, x.s), blankBatting());
  out.push(card("年度別（一軍・直近5年）", hist.length ? batTable([...hist, ["通算", career, true]]) : h("p", { class: "muted" }, "まだありません")));
  if (p.titles.length) out.push(card("🏆 獲得タイトル", h("p", { class: "small" }, titleSummary(p.titles))));
  return out;
}

function standingsView(G, rec = "rec") {
  const p = heroOf(G);
  return h("section", { class: "card" }, CONFIG.leagues.map((lg) => {
    const st = standings(G.L, lg.id, rec);
    return h("table", { class: "table standings" },
      h("caption", {}, leagueName(lg.id)),
      h("thead", {}, h("tr", {}, ["球団", "勝", "負", "分", "勝率", "差"].map((x) => h("th", {}, x)))),
      h("tbody", {}, st.map((x, i) => h("tr", { class: x.teamId === p.teamId ? "me" : "" },
        h("td", {}, `${i + 1} ${teamShort(x.teamId)}`), h("td", {}, x.rec.w), h("td", {}, x.rec.l), h("td", {}, x.rec.t),
        h("td", {}, f3(x.pct)), h("td", {}, i ? x.gb.toFixed(1) : "-")))));
  }));
}

function leadersView(G, lgId, catId) {
  const p = heroOf(G);
  const c = CATEGORIES.find((x) => x.id === catId);
  const top = leaders(G.L, lgId, c.id, 10);
  const fmt = (v) => (["avg", "obp", "ops"].includes(c.id) ? f3(v) : v);
  return card(`${c.name}${c.qualify ? "（規定打席以上）" : ""}`, top.length
    ? h("table", { class: "table" }, h("tbody", {}, top.map((x, i) => h("tr", { class: x.p.id === p.id ? "me" : "" },
      h("td", {}, `${i + 1} ${x.p.name}`), h("td", { class: "muted" }, teamShort(x.p.teamId)), h("td", {}, fmt(x.value))))))
    : h("p", { class: "muted small" }, "まだありません"));
}

export function statsScreen(app, params) {
  const G = app.S.G;
  const view = params.view || "me";
  const lg = params.lg ?? CONFIG.teams[heroOf(G).teamId].league;
  const cat = params.cat || "avg";
  const go = (patch) => app.go("stats", { ...params, ...patch });
  const body = [seg([["me", "自分"], ["skills", "特殊能力"], ["standings", "順位"], ["leaders", "ランキング"]], view, (v) => go({ view: v }))];
  if (view === "me") body.push(...myStats(G));
  else if (view === "skills") {
    const p = heroOf(G);
    const m = p.life.mentor;
    body.push(card("✨ 特殊能力", skillTable(p)));
    body.push(card("🎓 先輩", m
      ? [h("p", { class: "small" }, `${m.name}（得意：${abilityName(m.bestKey)}）`), meter("親密度", m.affinity)]
      : h("p", { class: "muted small" }, "今は、指導してくれる先輩（32歳以上の野手）がいない")));
    body.push(h("p", { class: "muted small", style: "margin:0 4px" }, "練習のスロットで金・虹が出ると、関係する特殊能力のきっかけがたまります。先輩と食事・自主トレ・一緒にプレーすると親密度がたまり、満タンで指導を受けられます。"));
  }
  else if (view === "standings") {
    const level = params.level || "rec";
    body.push(seg([["rec", "一軍"], ["farmRec", "二軍"]], level, (v) => go({ level: v })));
    body.push(standingsView(G, level));
  } else {
    body.push(seg(CONFIG.leagues.map((l) => [l.id, l.name]), lg, (v) => go({ lg: v })));
    body.push(h("div", { class: "chips-scroll" }, CATEGORIES.filter((c) => c.role === "f").map((c) =>
      h("button", { type: "button", class: "chip-btn", "aria-pressed": String(c.id === cat), onclick: () => go({ cat: c.id }) }, c.name))));
    body.push(leadersView(G, lg, cat));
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
        ? log.slice(0, 100).map((n) => h("div", { class: "news-item" }, h("div", { class: "when" }, weekLabel(n.year, Math.min(n.week, 40))), `${NEWS_ICON[n.type] || ""} ${n.text}`))
        : h("p", { class: "muted" }, "まだ何もありません")),
    ],
  };
}

// ---------------------------------------------------------------- 設定

export function settingsScreen(app) {
  const G = app.S.G;
  const st = app.S.settings;
  const p = heroOf(G);
  return {
    title: "設定",
    body: [
      card(null,
        h("div", { class: "setting-row" }, h("span", {}, "⚾ 試合のモード"),
          seg([["auto", "おまかせ"], ["live", "実況"], ["direct", "指示"]], st.gameMode, (v) => {
            app.updateSettings({ gameMode: v }); app.refresh();
          })),
        h("p", { class: "muted small", style: "margin:2px 0 6px" }, {
          auto: "試合は結果だけ。1週間分をまとめて見ます",
          live: "主人公の打席ごとに、カウントの流れと結果を実況します",
          direct: "主人公の打席の前に、狙い球・コース・打ち方・作戦を指示します",
        }[st.gameMode]),
        h("div", { class: "setting-row" }, h("span", {}, "⏩ 演出の速さ"),
          seg([["normal", "ふつう"], ["fast", "速い"]], st.speed, (v) => { app.updateSettings({ speed: v }); app.refresh(); }))),
      card("💾 セーブ",
        h("p", { class: "small" }, `セーブ ${app.S.slot + 1}：${p.name}（${teamShort(p.teamId)}・${statusName(p.life.status)}）`),
        h("p", { class: "muted small" }, (st.lastExport ? `最後に書き出した日：${new Date(st.lastExport).toLocaleDateString("ja-JP")}` : "まだ書き出していません") + "。毎週の終わりに自動で保存されます"),
        h("div", { class: "btn-row" },
          button("書き出す", () => showExport(app, G).then(() => app.refresh()), "btn small secondary"),
          button("読み込む", async () => {
            const r = await importDialog(app, app.S.slot);
            if (r) { app.S.G = r.G; app.S.flow = null; app.go("home"); }
          }, "btn small secondary"))),
      button("タイトルにもどる", () => app.toTitle(), "btn secondary"),
    ],
  };
}
