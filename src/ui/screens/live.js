// 試合（実況・指示）：1試合ずつ、主人公の打席ごとに進める
import { h, button, card } from "../dom.js";
import { playAtBatSfx } from "../sfx.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf, beginGame, stepGame, nextGame, pitchOnce } from "../../core/career.js";
import { pinchInput, ZONE_NAME } from "../../core/hero/pitchcall.js";
import { runnersText } from "../../core/league/atbat.js";
import { teamShort, gameLine, pitchLine } from "../format.js";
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
    info.pitching && info.opp
      ? h("div", { class: "board-pitcher" }, h("span", { class: "muted" }, `${info.order || ""}番`), h("div", {}, info.opp.name), h("div", { class: "small" }, info.opp.line))
      : h("div", { class: "board-pitcher" }, h("span", { class: "muted" }, "投手"), h("div", {}, info.pitcher.name), h("div", { class: "small" }, info.pitcher.type)));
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
  lv.note = null;
  advance(app, null);
}

/** 次の区切り（指示なら打席の前、実況なら打席の後、または試合の終わり）まで進める */
function advance(app, input) {
  const G = app.S.G;
  const lv = app.S.flow.live;
  const direct = app.S.settings.gameMode === "direct";
  const asked = !!(input && "stay" in input && input.stay);
  let e = stepGame(G, input);
  // 「もう1イニング」の答え（頼んだときだけ）
  if (asked) lv.note = e.type !== "end" && e.info && e.info.stay ? "監督「よし、任せた！」" : "監督「今日はここまでだ」…マウンドを降りた";
  // 実況では打席の前で止まらずに結果まで進める
  if (e.type === "pa" && !direct) e = stepGame(G, null);
  if (e.type === "pull") {
    lv.phase = "pull";
    lv.info = e.info;
  } else if (e.type === "pa" && e.info.pitching) {
    lv.info = e.info;
    if (e.info.pinch && app.S.settings.pinchAuto !== true) {
      lv.phase = "pinch";
      lv.count = null;
      lv.throw = { pitch: "fast", zone: "out" };
    } else {
      lv.phase = "plan";
      lv.plan = { mix: null, loc: null, approach: null };
    }
  } else if (e.type === "pa") {
    lv.phase = "pa";
    lv.info = e.info;
    lv.input = { pitch: null, loc: null, style: null, tactic: null };
  } else if (e.type === "paResult") {
    lv.phase = "result";
    lv.info = e.info;
    lv.lines = e.lines;
    lv.log.push(`${e.info.inning}回 ${EV_SHORT[e.info.after.ev] || e.info.after.ev}`);
    playAtBatSfx(e.info.after.ev);
  } else {
    app.S.flow.played.push(e.out);
    // 投手の主人公が投げなかった試合は、止まらずに次の試合へ
    if (heroOf(G).role === "p" && !(e.out.heroLine && e.out.heroLine.g) && G.ws.gamesLeft > 0) { startGame(app); return; }
    lv.phase = "end";
    lv.out = e.out;
  }
  app.refresh();
}

/** ピンチの1球 */
function throwOne(app) {
  const G = app.S.G;
  const lv = app.S.flow.live;
  const st = pitchOnce(G, lv.throw);
  lv.count = st;
  if (st.done) advance(app, pinchInput(st));
  else app.refresh();
}

/** この試合を最後まで（以降は打席で止めずに） */
function finishGame(app) {
  const G = app.S.G;
  const lv = app.S.flow.live;
  let e;
  while ((e = stepGame(G, null)).type !== "end");
  lv.note = null;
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
        h("p", { class: "small", style: "margin:6px 0 0" }, `⚾ ${p.name}：${p.role === "p" ? pitchLine(out.heroLine) : gameLine(out.heroLine)}`)));
    }
    const more = G.ws.gamesLeft > 0;
    body.push(h("div", { class: "sticky-cta" },
      more ? button("次の試合へ", () => startGame(app)) : button("週のまとめへ", () => finishFlow(app)),
      more ? button("今週の残りはおまかせ", () => autoRest(app), "btn secondary") : null));
    return { title, sub: weekLabel(G.L.year, G.week), body };
  }

  const info = lv.info;
  if (lv.note) body.push(h("div", { class: "banner small" }, lv.note));
  if (info.rival) body.push(h("div", { class: "banner rival-banner" }, info.pitching ? `⚔️ 宿命の対決！ 打席にはライバルの${info.rival}` : `⚔️ 宿命の対決！ マウンドにはライバルの${info.rival}`));
  body.push(scoreboard(info, lv.phase === "result" ? info.after : null));
  const subRow = () => h("div", { class: "btn-row" },
    button("試合を最後まで", () => finishGame(app), "btn small secondary"),
    button("残りはおまかせ", () => autoRest(app), "btn small secondary"));

  // 投手：監督がマウンドへ
  if (lv.phase === "pull") {
    const when = info.atStart ? `${info.inning}回の頭` : `${info.inning}回${info.outs}アウト${runnersText(info.bases.map((x) => !!x))}`;
    body.push(card(null,
      h("p", { style: "margin:0 0 6px;font-weight:700" }, `${when}、監督がマウンドへ来た。「ここまでだ」`),
      h("p", { class: "muted small", style: "margin:0" }, `頼めば、${info.atStart ? "もう1イニング" : "この回の最後まで"}投げさせてもらえるかもしれない（監督の信頼度しだい）`)));
    body.push(h("div", { class: "sticky-cta" },
      button(info.atStart ? "もう1イニング行かせてください" : "この回は最後まで投げさせてください", () => { lv.note = null; advance(app, { stay: true }); }),
      h("div", { class: "btn-row" },
        button("交代する", () => { lv.note = "マウンドを降りた。あとはベンチから見守る"; advance(app, { stay: false }); }, "btn small secondary"),
        button("残りはおまかせ", () => autoRest(app), "btn small secondary"))));
    return { title, sub: weekLabel(G.L.year, G.week), body };
  }

  // 投手：打者ごとの方針（指示）
  if (lv.phase === "plan") {
    const pl = lv.plan;
    body.push(h("section", { class: "card" },
      h("p", { class: "small", style: "margin:0 0 2px" }, h("strong", {}, `${info.order}番 ${info.opp.name}`), info.opp.line ? `（${info.opp.line}）` : ""),
      h("p", { class: "muted small", style: "margin:0 0 6px" }, info.opp.hint),
      pick("配球", [["fast", "力で押す"], ["break", "変化球中心"], [null, "おまかせ"]], pl.mix, (v) => { pl.mix = v; }),
      pick("コース", [["in", "内角を攻める"], ["out", "外角中心"], [null, "おまかせ"]], pl.loc, (v) => { pl.loc = v; }),
      pick("勝負", [[null, "勝負する"], ["careful", "歩かせてもいい"]], pl.approach, (v) => { pl.approach = v; })));
    body.push(h("div", { class: "sticky-cta" }, button("この方針で投げる", () => advance(app, { plan: { ...pl } })), subRow()));
    return { title, sub: weekLabel(G.L.year, G.week), body };
  }

  // 投手：ピンチは1球ごと
  if (lv.phase === "pinch") {
    const st = lv.count || { balls: 0, strikes: 0, log: [] };
    const th = lv.throw;
    const pitchBtns = h("div", { class: "chip-wrap" }, info.menu.map((m) => {
      const b = h("button", { type: "button", class: "chip-btn", "aria-pressed": String(th.pitch === m.id), onclick: () => {
        th.pitch = m.id;
        for (const x of pitchBtns.children) x.setAttribute("aria-pressed", String(x === b));
      } }, m.kind === "fast" ? m.name : `${m.name}${m.lv}`);
      return b;
    }));
    body.push(h("section", { class: "card pinch-card" },
      h("div", { class: "pinch-head" }, h("strong", {}, `⚠️ ピンチ　${info.order}番 ${info.opp.name}`), h("span", { class: "count" }, `B${st.balls} S${st.strikes}`)),
      h("p", { class: "muted small", style: "margin:2px 0 6px" }, info.opp.hint),
      st.log.length ? h("div", { class: "pitch-log" }, st.log.slice(-3).map((x) => h("p", {}, x.text))) : null,
      h("div", { class: "pick-row" }, h("span", { class: "pick-label" }, "球種"), pitchBtns),
      pick("コース", [["in", "内角"], ["out", "外角"], ["high", "高め"], ["low", "低め"], ["ball", "ボール"]], th.zone, (v) => { th.zone = v; })));
    body.push(h("div", { class: "sticky-cta" }, button(`${st.log.length + 1}球目を投げる`, () => throwOne(app)), subRow()));
    return { title, sub: weekLabel(G.L.year, G.week), body };
  }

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
      button(lv.info.pitching ? "次の打者へ" : "次の打席へ", nextPA),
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
