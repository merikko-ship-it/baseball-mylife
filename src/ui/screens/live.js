// 試合（実況・指示）：1試合ずつ、主人公の打席ごとに進める
import { h, button, card } from "../dom.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf, beginGame, stepGame, nextGame } from "../../core/career.js";
import { teamShort, gameLine } from "../format.js";
import { linescore, finishFlow } from "./week.js";

const EV_SHORT = {
  HR: "ホームラン", "3B": "スリーベース", "2B": "ツーベース", "1B": "ヒット", BB: "四球", K: "三振",
  OUT: "凡退", ROE: "エラー出塁", SAC: "送りバント", BUNT_HIT: "バントヒット", BUNT_FAIL: "バント失敗", INNING_OVER: "（攻撃終了）",
};

/** 走者のひし形（一・二・三塁） */
function diamond(bases) {
  const on = (i) => (bases[i] ? "#f2c94c" : "rgba(255,255,255,0.18)");
  const wrap = document.createElement("span");
  wrap.className = "diamond";
  wrap.innerHTML = `<svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true">
    <rect x="15" y="1" width="10" height="10" transform="rotate(45 20 6)" fill="${on(1)}"/>
    <rect x="27" y="11" width="10" height="10" transform="rotate(45 32 16)" fill="${on(0)}"/>
    <rect x="3" y="11" width="10" height="10" transform="rotate(45 8 16)" fill="${on(2)}"/></svg>`;
  return wrap;
}

function outsDots(n) {
  return h("span", { class: "outs" }, [0, 1, 2].map((i) => h("span", { class: i < n ? "dot on" : "dot" })));
}

/** スコアボード（打席の前か後の状況） */
function scoreboard(info, after) {
  const sc = after ? after.score : info.score;
  const outs = after ? after.outs : info.outs;
  const bases = after ? (after.outs >= 3 ? [null, null, null] : after.bases) : info.bases; // 攻撃が終われば走者は消す
  const name = (i) => teamShort(info.teams[i]);
  return h("section", { class: "board" },
    h("div", { class: "board-teams" },
      [0, 1].map((i) => h("div", { class: "board-row" + (i === info.my ? " mine" : "") }, h("span", {}, name(i)), h("strong", {}, sc[i])))),
    h("div", { class: "board-state" },
      h("div", { class: "board-inning" }, `${info.inning}回${info.top ? "表" : "裏"}`),
      outsDots(Math.min(outs, 3)),
      diamond(bases)),
    h("div", { class: "board-pitcher" }, h("span", { class: "muted" }, "投手"), h("div", {}, info.pitcher.name), h("div", { class: "small" }, info.pitcher.type)));
}

/** 選択肢の小さな切り替え */
function pick(label, options, value, onpick) {
  const box = h("div", { class: "seg small-seg" });
  for (const [v, text] of options) {
    const b = h("button", { type: "button", "aria-pressed": String(v === value), onclick: () => {
      for (const x of box.children) x.setAttribute("aria-pressed", String(x === b));
      onpick(v);
    } }, text);
    box.append(b);
  }
  return h("div", { class: "pick-row" }, h("span", { class: "pick-label" }, label), box);
}

// ---------------------------------------------------------------- 進め方

/** 次の試合を始めて、最初の区切りまで進める */
function startGame(app) {
  const G = app.S.G;
  const lv = app.S.flow.live;
  if (!beginGame(G, { interactive: true })) return;
  lv.gameNo++;
  lv.log = [];
  advance(app, null);
}

/** 次の区切り（指示なら打席の前、実況なら打席の後、または試合の終わり）まで進める */
function advance(app, input) {
  const G = app.S.G;
  const lv = app.S.flow.live;
  const direct = app.S.settings.gameMode === "direct";
  let e = stepGame(G, input);
  // 実況では打席の前で止まらずに結果まで進める
  if (e.type === "pa" && !direct) e = stepGame(G, null);
  if (e.type === "pa") {
    lv.phase = "pa";
    lv.info = e.info;
    lv.input = { pitch: null, loc: null, style: null, tactic: null };
  } else if (e.type === "paResult") {
    lv.phase = "result";
    lv.info = e.info;
    lv.lines = e.lines;
    lv.log.push(`${e.info.inning}回 ${EV_SHORT[e.info.after.ev] || e.info.after.ev}`);
  } else {
    lv.phase = "end";
    lv.out = e.out;
    app.S.flow.played.push(e.out);
  }
  app.refresh();
}

/** この試合を最後まで（以降は打席で止めずに） */
function finishGame(app) {
  const G = app.S.G;
  const lv = app.S.flow.live;
  let e;
  while ((e = stepGame(G, null)).type !== "end");
  lv.phase = "end";
  lv.out = e.out;
  app.S.flow.played.push(e.out);
  app.refresh();
}

/** 今週の残りはおまかせ */
function autoRest(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  if (G.ws.session) {
    let e;
    while ((e = stepGame(G, null)).type !== "end");
    flow.played.push(e.out);
  }
  let g;
  while ((g = nextGame(G))) flow.played.push(g);
  flow.live = null;
  app.go("games");
}

// ---------------------------------------------------------------- 画面

export function liveScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const p = heroOf(G);
  const lv = flow.live;
  if (lv.phase === "init") { lv.phase = "starting"; queueMicrotask(() => startGame(app)); }
  const body = [];
  const fast = app.S.settings.speed === "fast";
  const title = `試合 ${Math.max(1, lv.gameNo)} / ${lv.total}`;

  if (lv.phase === "starting" || (!lv.info && lv.phase !== "end")) {
    body.push(card(null, h("p", { class: "muted" }, "試合開始…")));
    return { title, sub: weekLabel(G.L.year, G.week), body };
  }

  if (lv.phase === "end") {
    const out = lv.out;
    const r = out.result;
    if (r) {
      const mine = r.home === p.teamId ? r.homeScore : r.awayScore;
      const theirs = r.home === p.teamId ? r.awayScore : r.homeScore;
      const res = r.tie ? "引き分け" : mine > theirs ? "勝利！" : "敗戦";
      body.push(h("section", { class: "card" },
        h("h2", {}, `試合終了　${res}　${mine}-${theirs}　vs ${teamShort(r.home === p.teamId ? r.away : r.home)}`),
        linescore(r),
        h("p", { class: "small", style: "margin:6px 0 0" }, `⚾ ${p.name}：${gameLine(out.heroLine)}`)));
    }
    const more = G.ws.gamesLeft > 0;
    body.push(h("div", { class: "sticky-cta" },
      more ? button("次の試合へ", () => startGame(app)) : button("週のまとめへ", () => finishFlow(app)),
      more ? button("今週の残りはおまかせ", () => autoRest(app), "btn secondary") : null));
    return { title, sub: weekLabel(G.L.year, G.week), body };
  }

  const info = lv.info;
  if (info.rival) body.push(h("div", { class: "banner rival-banner" }, `⚔️ 宿命の対決！ マウンドにはライバルの${info.rival}`));
  body.push(scoreboard(info, lv.phase === "result" ? info.after : null));

  if (lv.phase === "result") {
    const step = fast ? 0.12 : 0.55;
    const feed = h("section", { class: "card feed" }, lv.lines.map((t, i) =>
      h("p", { class: "feed-line", style: `animation-delay:${step * i}s` }, t)));
    body.push(feed);
    // 実況が流れている途中で押したら、まず全文を出す（結果を見逃さないように）
    const shownAt = Date.now() + (step * (lv.lines.length - 1) + 0.35) * 1000;
    const nextPA = () => {
      if (Date.now() < shownAt && !feed.classList.contains("all")) { feed.classList.add("all"); return; }
      advance(app, null);
    };
    if (lv.log.length > 1) body.push(h("p", { class: "muted small", style: "margin:0 4px 8px" }, `この試合：${lv.log.join(" / ")}`));
    body.push(h("div", { class: "sticky-cta" },
      button("次の打席へ", nextPA),
      h("div", { class: "btn-row" },
        button("試合を最後まで", () => finishGame(app), "btn small secondary"),
        button("残りはおまかせ", () => autoRest(app), "btn small secondary"))));
  } else {
    // 指示：打席の前
    const inp = lv.input;
    body.push(h("section", { class: "card" },
      h("p", { class: "small", style: "margin:0 0 6px" }, `${info.order}番 ${info.batter}。持ち球：${info.pitcher.pitches.join("・")}`),
      pick("狙い球", [["fast", "直球"], ["break", "変化球"], [null, "おまかせ"]], inp.pitch, (v) => { inp.pitch = v; }),
      pick("コース", [["in", "内角"], ["out", "外角"], [null, "おまかせ"]], inp.loc, (v) => { inp.loc = v; }),
      pick("打ち方", [["aggressive", "積極的"], [null, "ふつう"], ["patient", "じっくり"]], inp.style, (v) => { inp.style = v; }),
      (info.tactics.bunt || info.tactics.hitAndRun || info.tactics.steal)
        ? pick("作戦", [[null, "なし"], ...(info.tactics.bunt ? [["bunt", "バント"]] : []), ...(info.tactics.hitAndRun ? [["hitAndRun", "エンドラン"]] : []), ...(info.tactics.steal ? [["steal", "盗塁"]] : [])], inp.tactic, (v) => { inp.tactic = v; })
        : null));
    body.push(h("div", { class: "sticky-cta" },
      button("この指示で打つ", () => advance(app, { ...inp })),
      h("div", { class: "btn-row" },
        button("試合を最後まで", () => finishGame(app), "btn small secondary"),
        button("残りはおまかせ", () => autoRest(app), "btn small secondary"))));
  }
  return { title, sub: weekLabel(G.L.year, G.week), body };
}
