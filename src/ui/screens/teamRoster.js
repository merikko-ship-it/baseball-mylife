// 12球団の選手一覧（スタメン・先発ローテ・中継ぎ・抑え・一軍・二軍）
import { h, card } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { teamDepthChart, pitcherRoleOf } from "../../core/league/lineup.js";
import { managerOf, managerStyleName, managerTenure } from "../../core/league/managers.js";
import { team, teamShort, mascotIcon, rank } from "../format.js";
import { formatVelocity } from "../pitchView.js";
import { posShort } from "../peek.js";

function seg(options, current, onpick) {
  return h("div", { class: "seg", role: "group" }, options.map(([id, label]) =>
    h("button", { type: "button", "aria-pressed": String(id === current), onclick: () => onpick(id) }, label)));
}

function miniRank(v) {
  const r = rank(v);
  return h("span", { class: `rank rank-mini rank-${r}` }, r);
}

function playerRow(p, cols) {
  const trProps = {
    class: "roster-row" + (p.hero ? " me" : ""),
    "data-pid": String(p.id),
    "data-peek-tap": "1",
  };
  const nameCell = h("td", { class: "roster-name" },
    h("span", { class: "peek-name" }, p.name),
    p.injured || p.life?.injury ? h("span", { class: "roster-inj", title: "ケガ中" }, " 🩹") : null);
  return h("tr", trProps, cols(nameCell));
}

function fielderTable(rows, { showOrder = false, showDef = false } = {}) {
  if (!rows.length) return h("p", { class: "muted small", style: "margin:0" }, "なし");
  const head = [
    showOrder ? "打" : "守",
    ...(showOrder ? ["守"] : []),
    "選手",
    "歳",
    "ミ",
    "パ",
    "走",
    ...(showDef ? ["守"] : []),
  ];
  return h("div", { class: "table-scroll" }, h("table", { class: "table roster-table" },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map((item, idx) => {
      const p = item.p || item;
      const pos = item.pos || (p.role === "p" && p.twoWay ? (p.subPos || "外野手") : p.pos);
      return playerRow(p, (nameCell) => [
        showOrder ? h("td", { class: "roster-pos muted" }, `${idx + 1}`) : h("td", { class: "roster-pos muted" }, posShort(pos)),
        showOrder ? h("td", { class: "roster-pos muted" }, posShort(pos)) : null,
        nameCell,
        h("td", { class: "muted" }, p.age),
        h("td", {}, miniRank(p.ab.contact)),
        h("td", {}, miniRank(p.ab.power)),
        h("td", {}, miniRank(p.ab.speed)),
        showDef ? h("td", {}, miniRank(p.ab.fielding)) : null,
      ]);
    }))));
}

function pitcherTable(rows, { roleLabelOf, headLabel = "役" } = {}) {
  if (!rows.length) return h("p", { class: "muted small", style: "margin:0" }, "なし");
  const head = [headLabel, "選手", "歳", "球速", "制", "ス", "変"];
  return h("div", { class: "table-scroll" }, h("table", { class: "table roster-table" },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map((p, idx) => playerRow(p, (nameCell) => [
      h("td", { class: "roster-pos muted" }, roleLabelOf(p, idx)),
      nameCell,
      h("td", { class: "muted" }, p.age),
      h("td", { class: "roster-kmh" }, formatVelocity(p.ab.velocity, { compact: true })),
      h("td", {}, miniRank(p.ab.control)),
      h("td", {}, miniRank(p.ab.stamina)),
      h("td", {}, miniRank(p.ab.breaking)),
    ])))));
}

function recText(r) {
  return `${r.w}勝${r.l}敗${r.t ? `${r.t}分` : ""}`;
}

/** 成績 › 球団：12球団のスタメン・ローテ・一軍・二軍一覧 */
export function teamRosterView(app, G, params = {}) {
  const hero = heroOf(G);
  const rawId = params.teamId != null ? Number(params.teamId) : hero.teamId;
  const teamId = CONFIG.teams[rawId] ? rawId : hero.teamId;
  const lgId = CONFIG.teams[teamId].league;
  const sub = params.sub === "active" || params.sub === "farm" ? params.sub : "lineup";
  const go = (patch) => app.go("stats", { ...params, view: "team", teamId, sub, ...patch });

  const lgTeams = CONFIG.teams.filter((t) => t.league === lgId);
  const T = G.L.teams[teamId];
  const mgr = managerOf(G.L, teamId);
  const depth = teamDepthChart(G.L, teamId, { level: "active" });

  const out = [];

  out.push(seg(CONFIG.leagues.map((l) => [l.id, l.name]), lgId, (nextLg) => {
    if (nextLg === lgId) return;
    const defTeam = CONFIG.teams[hero.teamId].league === nextLg
      ? hero.teamId
      : CONFIG.teams.find((t) => t.league === nextLg)?.id ?? 0;
    go({ teamId: defTeam });
  }));

  out.push(h("div", { class: "team-grid" }, lgTeams.map((t) =>
    h("button", {
      type: "button",
      class: "team-btn" + (t.id === hero.teamId ? " mine" : ""),
      "aria-pressed": String(t.id === teamId),
      style: `--team-c:${t.color || "#1f4a72"}`,
      onclick: () => go({ teamId: t.id }),
    }, h("span", { class: "team-dot", "aria-hidden": "true" }), h("span", {}, teamShort(t.id))))));

  out.push(h("section", { class: "card team-banner" },
    h("div", { class: "team-cell" },
      mascotIcon(teamId, 26),
      h("strong", { style: "font-size:15px" }, team(teamId))),
    T ? h("div", { class: "muted small", style: "margin-top:4px" }, `一軍 ${recText(T.rec)} ／ 二軍 ${recText(T.farmRec)}`) : null,
    mgr ? h("div", { class: "muted small", style: "margin-top:2px" }, `監督：${mgr.name}（${managerStyleName(mgr.style)}${mgr.parentJunior ? "・親の後輩" : ""}・${managerTenure(mgr, G.L.year)}年目）`) : null));

  out.push(seg([["lineup", "スタメン・投手"], ["active", "一軍"], ["farm", "二軍"]], sub, (v) => go({ sub: v })));

  if (sub === "lineup") {
    out.push(card("⚾ 一軍スタメン", fielderTable(depth.lineup, { showOrder: true, showDef: true })));
    if (depth.bench.length) {
      out.push(card("🪑 控え野手", fielderTable(depth.bench, { showOrder: false, showDef: true })));
    }
    out.push(card("🌀 先発ローテーション", pitcherTable(depth.rotation, {
      headLabel: "順",
      roleLabelOf: (_p, idx) => `${idx + 1}`,
    })));
    const pen = [...(depth.closer ? [depth.closer] : []), ...depth.relievers];
    out.push(card("🔥 抑え・中継ぎ", pitcherTable(pen, {
      headLabel: "役",
      roleLabelOf: (p) => (depth.closer && p.id === depth.closer.id ? "抑" : "中"),
    })));
    if (depth.injured.length) {
      out.push(card("🩹 ケガ離脱中（一軍）",
        h("div", { class: "table-scroll" }, h("table", { class: "table roster-table" },
          h("tbody", {}, depth.injured.map((p) => playerRow(p, (nameCell) => [
            h("td", { class: "roster-pos muted" }, posShort(p.pos)),
            nameCell,
            h("td", { class: "muted" }, `${p.age}歳`),
            h("td", { class: "muted small" }, p.role === "p" ? formatVelocity(p.ab.velocity) : `ミ${rank(p.ab.contact)} パ${rank(p.ab.power)}`),
          ])))))));
    }
  } else {
    const group = sub === "farm" ? depth.farm : depth.active;
    const label = sub === "farm" ? "二軍" : "一軍";
    out.push(card(`${label} 野手（${group.fielders.length}人）`, fielderTable(group.fielders, { showDef: true })));
    out.push(card(`${label} 投手（${group.pitchers.length}人）`, pitcherTable(group.pitchers, {
      headLabel: "役",
      roleLabelOf: (p) => {
        const r = pitcherRoleOf(p, sub === "active" ? depth : null);
        return r === "抑え" ? "抑" : r === "先発" ? "先" : "中";
      },
    })));
  }

  out.push(h("p", { class: "muted small", style: "margin:0 4px 8px" }, "💡 選手をタップまたは長押しすると能力・成績が見られます"));
  return out;
}
