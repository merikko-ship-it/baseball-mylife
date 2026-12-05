// 週の流れ：練習スロット → 試合（おまかせ） → 週のまとめ → （年の終わりなら）シーズンのまとめ
import { h, button, card, setChildren, alertDialog } from "../dom.js";
import { playSlotSfx } from "../sfx.js";
import { prefersReducedMotion, planSummaryHrFlash, whiteFlash } from "../fx.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf, startWeek, nextGame, finishWeek, weekIsWatchable, chooseRetire } from "../../core/career.js";
import { abilityName, statusName, conditionName, team, teamShort, gameLine, batLine, shortLine, leagueName, f3, money, appeared, isPitchStats, ACTION_ICON, CONDITION_ICON, STATUS_ICON, NEWS_ICON } from "../format.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { duelCard } from "./rivals.js";
import { lineOps, statusLabel } from "../../core/hero/trust.js";
import { atCap as isAtCap } from "../../core/hero/slot.js";

// ---------------------------------------------------------------- 週の流れ

/** 行動を決めて週を始める */
export function beginWeek(app, choice) {
  const G = app.S.G;
  const rep = startWeek(G, choice);
  app.S.flow = { choice, rep, played: null, summary: null };
  if (rep.spin) app.go("slot");
  else afterPractice(app);
}

function afterPractice(app) {
  const G = app.S.G;
  if (G.ws.gamesLeft > 0) {
    // 実況・指示で見られる週は1試合ずつ。それ以外（二軍など）はまとめて
    if (app.S.settings.gameMode !== "auto" && weekIsWatchable(G)) {
      app.S.flow.played = [];
      app.S.flow.live = { phase: "init", gameNo: 0, total: G.ws.gamesLeft, log: [] };
      app.go("live");
    } else app.go("games");
  } else finishFlow(app);
}

export async function finishFlow(app) {
  const G = app.S.G;
  app.S.flow.summary = finishWeek(G);
  try {
    await app.save();
  } catch (e) {
    app.S.flow.saveError = e.message;
  }
  app.go(app.S.flow.summary.awakening ? "awaken" : "summary");
}

// ---------------------------------------------------------------- スロット

/** 伸びなかったときのひとこと。スロットが当たったのに伸びないのは、伸びしろの上限に届いているとき */
function noGainText(rep) {
  if (rep.winterValue) return "現地の試合で手ごたえをつかんだ。成果はオフの最後にまとめて出る";
  if (!rep.spin || rep.spin.value === 0) return "今週は伸びなかった";
  const a = CONFIG.actions.find((x) => x.id === rep.action);
  const keys = a && a.grows && a.grows !== "choose" ? Object.keys(a.grows) : rep.target ? [rep.target] : [];
  const names = keys.map(abilityName).join("・");
  if (rep.atCap) return `${names || "この能力"}は今の上限に届いている。練習の成果は特殊能力のきっかけに回る${rep.capOpening ? "（上限は年齢とともに広がる）" : ""}`;
  return names ? `${names}は、これ以上は伸びにくいようだ…` : "今週は伸びなかった";
}

/** 「ミート +2.3（75 → 77）」 */
/**
 * 伸びの1行。能力は整数で見せるので、整数が上がったときは「+2（70 → 72）」、
 * まだ上がらないときは「次の1まで」のゲージで見せる（「+0.1」のような細かい数字は出さない）
 */
function gainLine(k, v, p) {
  const now = p.ab[k];
  const before = Math.floor(now - v + 1e-9), after = Math.floor(now + 1e-9);
  const full = now >= p.pot[k] - 1e-9; // 本当の伸びしろの上限
  const atCap = full || isAtCap(p, k); // 今の上限（年齢とともに広がる）
  const capText = full ? "伸びしろの上限" : "今の上限（年齢とともに広がる）";
  const note = (t) => h("span", { class: "muted small", style: "font-weight:400;margin-left:6px" }, t);
  if (after > before) return h("div", { class: "gain" }, `${abilityName(k)} +${after - before}`, note(`（${before} → ${after}${atCap ? `・${capText}` : ""}）`));
  const frac = Math.min(0.99, now - after);
  return h("div", { class: "gain" }, `${abilityName(k)} ${after}`,
    h("span", { class: "gauge", "aria-label": `次の1まで ${Math.round(frac * 100)}%` }, h("span", { style: `width:${Math.round(frac * 100)}%` })),
    note(atCap ? capText : "次の+1まで"));
}

/** 先輩との親密度が変わった週だけ、変化を1行で（指導を受けて0に戻った週は、お知らせの方に出る） */
function mentorRow(p, rep) {
  const m = p.life.mentor, b = rep.mentorBefore;
  if (!m || !b || b.id !== m.id || Math.round(b.affinity) === Math.round(m.affinity) || m.affinity < b.affinity) return null;
  return [h("dt", {}, `🍜 先輩・${m.name.split(" ")[0]}`), h("dd", {}, `親密度 ${Math.round(b.affinity)} → ${Math.round(m.affinity)}`)];
}

const actionName = (id) => (CONFIG.actions.find((a) => a.id === id) || {}).name || id;

export function slotScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const rep = flow.rep;
  const results = CONFIG.slot.results;
  const label = (i) => `+${results[i].value}`;
  const fast = app.S.settings.speed === "fast";

  // 見た目用のリール：ランダムな並びの最後に結果を置く
  const n = 26;
  const cells = [];
  for (let i = 0; i < n - 1; i++) cells.push(Math.floor(Math.random() * results.length));
  cells.push(rep.spin.index);
  const strip = h("div", { class: "slot-strip" }, cells.map((i) => h("div", { class: `slot-cell ${results[i].tier}` }, label(i))));
  const win = h("div", { class: "slot-window", role: "img", "aria-label": `結果 ${label(rep.spin.index)}` }, strip);
  const result = h("div", { class: "slot-result" });
  const next = button("次へ", () => afterPractice(app), "btn", { disabled: true });

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    strip.style.transition = "none";
    strip.style.transform = `translateY(-${(n - 1) * 96}px)`;
    const tier = rep.spin.tier;
    if (tier === "gold") win.classList.add("flash-gold");
    if (tier === "rainbow") win.classList.add("flash-rainbow");
    playSlotSfx(tier);
    const gains = Object.entries(rep.gains);
    const p = heroOf(G);
    setChildren(result,
      h("div", { class: `tier ${tier}` }, tier === "rainbow" ? "虹！" : tier === "gold" ? "金！" : rep.spin.value <= 1 ? "いまひとつ…" : "まずまず"),
      gains.length
        ? h("div", {}, gains.map(([k, v]) => gainLine(k, v, p)))
        : h("p", { class: "muted" }, noGainText(rep)),
      rep.extra ? h("p", { class: "muted small" }, "居残り練習もした") : null,
      (rep.skillEvents || []).map((e) => h("p", { class: e.type === "cue" ? "small sk-cue" : "sk-learn" }, `✨ ${e.text}`)));
    next.disabled = false;
  };
  win.addEventListener("click", finish);

  requestAnimationFrame(() => requestAnimationFrame(() => {
    strip.style.transition = `transform ${fast ? 0.5 : 1.7}s cubic-bezier(0.15, 0.6, 0.2, 1)`;
    strip.style.transform = `translateY(-${(n - 1) * 96}px)`;
    strip.addEventListener("transitionend", finish, { once: true });
    setTimeout(finish, fast ? 800 : 2200); // 念のため
  }));

  return {
    title: actionName(rep.action),
    sub: weekLabel(G.L.year, G.week),
    body: [
      card(null, h("div", { class: "slot-machine" },
        h("p", { class: "muted small" }, `${ACTION_ICON[rep.action] || ""} 練習の成果は…`),
        win,
        result)),
      next,
    ],
  };
}

// ---------------------------------------------------------------- 試合

export function linescore(r) {
  const n = Math.max(9, r.line[0].length, r.line[1].length);
  const row = (side, name) => {
    const cells = [];
    for (let i = 0; i < n; i++) {
      const v = r.line[side][i];
      cells.push(h("td", {}, v === undefined ? (side === 1 && i === r.line[1].length && r.homeScore > r.awayScore ? "x" : "") : v));
    }
    return h("tr", {}, h("td", {}, name), cells,
      h("td", { class: "total" }, side ? r.homeScore : r.awayScore),
      h("td", {}, r.hits[side]), h("td", {}, r.errors[side]));
  };
  const head = [];
  for (let i = 0; i < n; i++) head.push(h("th", {}, i + 1));
  return h("div", { class: "table-scroll" }, h("table", { class: "linescore" },
    h("thead", {}, h("tr", {}, h("th", {}, ""), head, h("th", {}, "計"), h("th", {}, "安"), h("th", {}, "失"))),
    h("tbody", {}, row(0, teamShort(r.away)), row(1, teamShort(r.home)))));
}

function resultMark(r, myTeam) {
  if (r.tie) return h("span", { class: "wl tie" }, "分");
  const homeWin = r.homeScore > r.awayScore;
  const win = (r.home === myTeam) === homeWin;
  return h("span", { class: `wl ${win ? "win" : "lose"}` }, win ? "勝" : "負");
}

/** 1試合を1行で。押すとスコアの表と勝ち負けの投手が開く */
function gameRow(G, r, heroLine, title, compact = false) {
  const p = heroOf(G);
  const L = G.L;
  const pname = (id) => (id && L.players[id] ? L.players[id].name : null);
  const mine = r.home === p.teamId ? r.homeScore : r.awayScore;
  const theirs = r.home === p.teamId ? r.awayScore : r.homeScore;
  const opp = r.home === p.teamId ? r.away : r.home;
  const pitchers = [r.win && `勝 ${pname(r.win)}`, r.lose && `負 ${pname(r.lose)}`, r.save && `S ${pname(r.save)}`].filter(Boolean).join("　");
  return h("details", { class: "game-row" },
    h("summary", {},
      resultMark(r, p.teamId),
      h("span", { class: "opp" }, `${title ? title + " " : ""}vs ${teamShort(opp)}${r.walkoff ? "（サヨナラ）" : ""}`),
      h("span", { class: "score" }, `${mine}-${theirs}`),
      heroLine || !compact ? h("span", { class: "line" }, `⚾ ${heroLine ? gameLine(heroLine) : "出番なし"}`) : null),
    h("div", { class: "detail" }, linescore(r), pitchers ? h("p", { class: "muted small" }, pitchers) : null));
}

/** 何試合かの一覧カード */
function gameList(G, rows, heading) {
  const wins = rows.filter((x) => !x.r.tie && (x.r.home === heroOf(G).teamId) === (x.r.homeScore > x.r.awayScore)).length;
  const ties = rows.filter((x) => x.r.tie).length;
  const compact = rows.length > 6; // ポストシーズンなど試合が多いときは詰めて、出番のない試合の行を省く
  return h("section", { class: "card games" + (compact ? " compact" : "") },
    h("h2", { style: "margin-top:8px" }, `${heading}　${wins}勝${rows.length - wins - ties}敗${ties ? ties + "分" : ""}`),
    rows.map((x) => gameRow(G, x.r, x.heroLine, x.title, compact)));
}

const STAGE = { first: "第1ステージ", final: "ファイナル", series: "日本シリーズ" };

/** ポストシーズンは試合が多い（最大16試合ほど）ので、ステージごとに1行にまとめ、押すと各試合が開く */
function postList(G, games) {
  const me = heroOf(G).teamId;
  const won = (r) => !r.tie && (r.home === me) === (r.homeScore > r.awayScore);
  const KEYS = ["pa", "ab", "h", "d", "t", "hr", "rbi", "bb", "so", "sb", "r"];
  const rows = Object.keys(STAGE).map((st) => {
    const gs = games.filter((x) => x.stage === st);
    if (!gs.length) return null;
    const w = gs.filter(won).length, ties = gs.filter((x) => x.tie).length, l = gs.length - w - ties;
    const opp = gs[0].home === me ? gs[0].away : gs[0].home;
    const lines = gs.map((x) => x.heroLine).filter(Boolean);
    const keys = lines.length && isPitchStats(lines[0]) ? Object.keys(lines[0]) : KEYS;
    const sum = lines.length ? Object.fromEntries(keys.map((k) => [k, lines.reduce((a, x) => a + (x[k] || 0), 0)])) : null;
    return h("details", { class: "game-row" },
      h("summary", {},
        h("span", { class: `wl ${w > l ? "win" : "lose"}` }, w > l ? "勝" : "負"),
        h("span", { class: "opp" }, `${STAGE[st]} vs ${teamShort(opp)}`),
        h("span", { class: "score" }, `${w}勝${l}敗${ties ? ties + "分" : ""}`),
        h("span", { class: "line" }, `⚾ ${sum ? gameLine(sum) : "出番なし"}`)),
      h("div", { class: "detail games compact" }, gs.map((x) => gameRow(G, x, x.heroLine, null, true))));
  });
  return h("section", { class: "card games" }, h("h2", { style: "margin-top:8px" }, "🏆 ポストシーズン"), rows);
}

export function gamesScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const p = heroOf(G);
  if (!flow.played) {
    flow.played = [];
    let g;
    while ((g = nextGame(G))) flow.played.push(g);
  }
  const body = [];
  const played = flow.played;
  const kind = played[0] && played[0].kind;

  if (kind === "allStar") {
    const g = played[0];
    body.push(card("オールスター", h("p", {}, g.picked ? `オールスターに選ばれた！ ${gameLine(g.heroLine)}` : "今年は選ばれなかった。")));
  } else if (kind === "postseason") {
    const g = played[0];
    if (!g.games.length) body.push(card("ポストシーズン", h("p", {}, `${team(p.teamId)}は出場していない。`)));
    else body.push(postList(G, g.games));
    const post = G.L.post;
    if (post && post.done) body.push(card("日本一", h("p", {}, `${team(post.champion)}が日本一！`)));
    const line = G.ws.perf.post;
    if (appeared(line)) body.push(card("ポストシーズンの成績", h("p", {}, gameLine(line))));
  } else {
    const farmGames = played.filter((g) => g.level === "farm");
    const shown = played.filter((g) => g.level !== "farm" && g.result);
    if (shown.length) body.push(gameList(G, shown.map((g) => ({ r: g.result, heroLine: g.heroLine })), shown[0].kind === "exhibition" ? "🌸 オープン戦" : "⚾ 今週の試合"));
    const tot = G.ws.perf[shown.length && shown[0].kind === "exhibition" ? "ex" : "active"];
    if (shown.length && appeared(tot)) body.push(h("p", { class: "small", style: "margin:0 4px 8px" }, `${p.name}：${gameLine(tot)}${opsNote(tot)}`));
    if (farmGames.length) {
      const l = G.ws.perf.farm;
      body.push(card(`二軍の試合（${farmGames.length}試合）`,
        h("p", {}, appeared(l) ? gameLine(l) : p.injured ? "ケガで出場していない" : p.role === "p" ? "登板なし" : "出番なし"),
        appeared(l) && !isPitchStats(l) ? h("p", { class: "muted small" }, `今週のOPS ${f3(lineOps(l))}`) : null));
    }
  }
  body.push(h("div", { class: "sticky-cta" }, button("週のまとめへ", () => finishFlow(app))));
  return { title: "今週の試合", sub: weekLabel(G.L.year, G.week), body };
}

// ---------------------------------------------------------------- 週のまとめ

function newsFace(G, p, n, year, week) {
  const txt = n.text || "";
  if (n.type === "coach") return personFace("coach", { teamId: p.teamId, expression: "normal", size: 40 });
  if (n.type === "scandal") return personFace("tabloid", { seed: `scandal-${year}-${week}`, expression: "smile", size: 40 });
  if (n.type === "goal" || n.type === "goalMiss") {
    return personFace("manager", { teamId: p.teamId, expression: n.type === "goalMiss" ? "serious" : "smile", size: 40 });
  }
  if (n.type === "lesson") {
    const mp = p.life.mentor && G.L.players[p.life.mentor.id];
    return mp ? avatar(mp, { size: 40, condition: 3 }) : null;
  }
  if (n.type === "love") {
    const target = p.life.meetOffer || p.life.partner;
    return target ? personFace("partner", { seed: target.name, variant: target.kind, teamId: p.teamId, expression: "smile", size: 40 }) : null;
  }
  if (n.type === "family") {
    return p.life.spouse ? personFace("spouse", { seed: p.life.spouse.name, variant: p.life.spouse.kind, teamId: p.teamId, expression: "smile", size: 40 }) : null;
  }
  if (n.type === "dilemma") {
    if (txt.includes("密着") || txt.includes("取材")) return personFace("reporter", { seed: `rep-${year}-${week}`, expression: "smile", size: 40 });
    if (txt.includes("監督")) return personFace("manager", { teamId: p.teamId, expression: "normal", size: 40 });
    if (txt.includes("トレーナー")) return personFace("staff", { seed: `team-trainer-${p.teamId}`, variant: "trainer", expression: "normal", size: 40 });
  }
  if (txt.includes("記者") || txt.includes("取材")) {
    return personFace("reporter", { seed: `rep-${year}-${week}`, expression: "smile", size: 40 });
  }
  return null;
}

export function summaryScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const s = flow.summary;
  const p = heroOf(G);
  const rep = s.rep;
  const body = [];

  if (flow.saveError) body.push(h("div", { class: "banner red" }, flow.saveError));
  if (s.status) {
    const up = CONFIG.statuses.findIndex((x) => x.id === s.status.to) > CONFIG.statuses.findIndex((x) => x.id === s.status.from);
    body.push(h("div", { class: (up ? "banner" : "banner red") + " banner-avatar" }, avatar(p, { size: 48, condition: p.life.condition, mark: up ? "sparkle" : "gloom" }),
      h("div", {}, h("strong", {}, `${up ? "🎉 " : ""}${s.status.reason}`), h("br"), `${STATUS_ICON[s.status.from]} ${statusLabel(p, CONFIG, s.status.from)} → ${STATUS_ICON[s.status.to]} ${statusLabel(p, CONFIG, s.status.to)}`)));
  }
  // お知らせは大事な順に3つまで。残りは「ほか○件」を押すとその場で開く（新聞 › できごと にも残る）
  const ORDER = { awaken: 0, injury: 1, title: 2, lesson: 3, skill: 4, winter: 5, allStar: 6, coach: 7 };
  const news = s.news.filter((n) => n.type !== "status").sort((a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9));
  const room = s.status ? 2 : 3;
  const banner = (n) => {
    const face = newsFace(G, p, n, s.year, s.week);
    const cls = (n.type === "injury" ? "banner red" : "banner") + " small" + (face ? " banner-avatar" : "");
    return face
      ? h("div", { class: cls }, face, h("div", {}, `${NEWS_ICON[n.type] || "📣"} ${n.text}`))
      : h("div", { class: cls }, `${NEWS_ICON[n.type] || "📣"} ${n.text}`);
  };
  for (const n of news.slice(0, room)) body.push(banner(n));
  if (news.length > room) body.push(h("details", { class: "more-news" }, h("summary", {}, `ほか${news.length - room}件のできごと`), ...news.slice(room).map(banner)));

  // ライバルとの対決（おまかせでも実況を見せる。設定で消せる）
  if (app.S.settings.showDuels !== false) body.push(duelCard(G, s.duels));

  // 練習と今週の成績（1枚）
  const gains = Object.entries(rep.gains);
  const perfRows = [];
  const labels = { active: "一軍", farm: "二軍", ex: "オープン戦", post: "ポストシーズン", allStar: "オールスター" };
  for (const k of Object.keys(labels)) {
    const l = s.perf[k];
    if (appeared(l)) perfRows.push(h("dt", {}, `⚾ ${labels[k]}`), h("dd", { class: "small" }, `${gameLine(l)}${opsNote(l)}`));
  }
  const perfCard = card(`${rep.forcedRest ? "🩹" : ACTION_ICON[rep.action] || ""} ${rep.forcedRest ? (rep.action === "care" ? "ケガの治療（治療院）" : "ケガで休養") : actionName(rep.action) + (rep.extra ? "（居残りつき）" : "")}`,
    gains.length ? h("div", {}, gains.map(([k, v]) => gainLine(k, v, p))) : null,
    rep.gamble ? h("p", { class: "muted small" }, `${rep.gamble.bet}万円 賭けて、払い戻し ${rep.gamble.payout}万円（${rep.gamble.payout >= rep.gamble.bet ? "+" : "−"}${Math.abs(rep.gamble.payout - rep.gamble.bet)}万円）`)
      : rep.cost ? h("p", { class: "muted small" }, `${rep.cost}万円 使った`) : null,
    perfRows.length ? h("dl", { class: "kv", style: "margin-top:4px" }, perfRows) : null);
  body.push(perfCard);
  if (!flow.summaryHrFlashed) {
    const plan = planSummaryHrFlash(s, p, {
      gameMode: app.S.settings.gameMode,
      fast: app.S.settings.speed === "fast",
      reducedMotion: prefersReducedMotion(),
    });
    if (plan.flash) {
      flow.summaryHrFlashed = true;
      whiteFlash(perfCard, {
        subtle: plan.subtle,
        fast: app.S.settings.speed === "fast",
        durationMs: plan.flashMs,
      });
    }
  }

  const t = s.trust;
  body.push(card(`🤝 監督の信頼度 ${Math.round(p.life.trust)}（${t.delta >= 0 ? "+" : ""}${Math.round(t.delta * 10) / 10}）`,
    t.reasons.length
      ? h("ul", { class: "reasons" }, t.reasons.map((r) => h("li", {}, h("span", {}, r.text), h("span", { class: r.value >= 0 ? "up" : "down" }, `${r.value >= 0 ? "+" : ""}${Math.round(r.value * 10) / 10}`))))
      : h("p", { class: "muted small" }, "今週は変化なし")));

  // 体調・疲労・やる気と、お金の動き（1枚）
  body.push(h("section", { class: "card compact" }, h("dl", { class: "kv small" },
    h("dt", {}, "🩺 体調"), h("dd", {}, `${CONDITION_ICON[p.life.condition]} ${conditionName(p.life.condition)}`),
    h("dt", {}, "😮‍💨 疲労"), h("dd", {}, `${Math.round(rep.fatigueBefore)} → ${Math.round(p.life.fatigue)}`),
    h("dt", {}, "🔥 やる気"), h("dd", {}, rep.motivationBefore !== undefined && Math.round(rep.motivationBefore) !== Math.round(p.life.motivation) ? `${Math.round(rep.motivationBefore)} → ${Math.round(p.life.motivation)}` : Math.round(p.life.motivation)),
    mentorRow(p, rep),
    (s.money || []).map((m) => [h("dt", {}, `💴 ${m.text}`), h("dd", { class: m.amount >= 0 ? "up" : "" }, `${m.amount >= 0 ? "+" : ""}${money(m.amount)}`)]),
    s.money && s.money.length ? [h("dt", {}, "🏦 貯金"), h("dd", {}, money(p.life.money))] : null)));

  body.push(h("div", { class: "sticky-cta" }, button(s.yearEnd ? "シーズンのまとめへ" : "次の週へ", () => {
    if (s.yearEnd) app.go("yearEnd");
    else { app.S.flow = null; app.go("home"); }
  })));
  return { title: "週のまとめ", sub: weekLabel(s.year, s.week), body };
}

// ---------------------------------------------------------------- シーズンのまとめ

export function yearEndScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const y = app.S.flow.summary.yearEnd;
  const body = [];
  const season = y.season;

  if (y.heroTitles.length) body.push(h("div", { class: "banner" }, h("strong", {}, "🏆 表彰　"), y.heroTitles.join("・")));
  for (const n of y.news) {
    const face = newsFace(G, p, n, y.year, 40);
    const cls = (n.type === "danger" ? "banner red" : "banner") + " small" + (face ? " banner-avatar" : "");
    body.push(face
      ? h("div", { class: cls }, face, h("div", {}, `${NEWS_ICON[n.type] || "📣"} ${n.text}`))
      : h("div", { class: cls }, `${NEWS_ICON[n.type] || "📣"} ${n.text}`));
  }

  // 自分の成績と、年齢による衰え
  const loss = Object.entries(y.decline || {});
  body.push(h("section", { class: "card info-grid" },
    h("div", {}, h("span", { class: "muted small" }, `⚾ ${y.year}年目 一軍`), h("div", {}, season ? shortLine(season.s) : "—")),
    h("div", {}, h("span", { class: "muted small" }, "🏟️ 二軍"), h("div", {}, season ? shortLine(season.fs) : "—")),
    loss.length ? h("div", { class: "small", style: "grid-column:1/-1" }, "📉 衰え：", loss.map(([k, v]) => h("span", { class: "down", style: "margin-right:8px" }, `${abilityName(k)} ${Math.round(v * 10) / 10}`))) : null));

  // 引退・ポスティングの決断
  const decision = !!(y.retire || y.posting);
  if (G.retired) {
    body.unshift(h("div", { class: "banner red" }, h("strong", {}, `${G.retirement.age}歳のシーズンが終わった。`), h("br"), G.retirement.reason));
  } else if (y.retire && y.retire.type === "offer") {
    body.push(h("section", { class: "card" },
      h("h2", {}, "🧢 引退を勧められた"),
      h("p", { class: "small" }, `${y.seasonAge}歳。${y.retire.reason}。現役を続けるか、ここでユニフォームを脱ぐか。`),
      h("div", { class: "btn-row" },
        button("引退する", () => { chooseRetire(G, "自ら引退を決めた", y.seasonAge); app.save().then(() => app.go("retire")); }, "btn small secondary"),
        button("現役を続ける", () => { y.retire = null; app.refresh(); }, "btn small"))));
  } else if (y.posting && !heroOf(G).life.postingAsked) {
    body.push(h("section", { class: "card" },
      h("h2", {}, "✈️ メジャー挑戦"),
      h("p", { class: "small" }, "海の向こうで勝負したい気持ちが芽生えてきた。球団にポスティングを申し出る？"),
      h("div", { class: "btn-row" },
        button("今はやめておく", () => { y.posting = false; app.refresh(); }, "btn small secondary"),
        button("申し出る", async () => {
          heroOf(G).life.postingAsked = true;
          y.posting = false;
          await app.save();
          await alertDialog("球団は「気持ちはわかった。前向きに考えよう」と言ってくれた。\n\n……メジャー挑戦のつづきは、第3弾をお楽しみに！");
          app.refresh();
        }, "btn small"))));
  }

  // 最終順位・日本一・MVP・新人王
  const lg = CONFIG.teams[p.teamId].league;
  const items = [];
  if (y.awards) {
    for (const m of y.awards.mvp) items.push(`MVP（${CONFIG.leagues[m.league].short}）${m.name}`);
    for (const m of y.awards.rookie) items.push(`新人王（${CONFIG.leagues[m.league].short}）${m.name}`);
    for (const m of y.awards.bestPitcher || []) items.push(`最優秀投手賞（${CONFIG.leagues[m.league].short}）${m.name}`);
  }
  if (!decision && !G.retired) body.push(card(`🏁 ${leagueName(lg)} 最終順位`,
    y.standings && !decision && !G.retired ? h("table", { class: "table" },
      h("thead", {}, h("tr", {}, h("th", {}, "球団"), h("th", {}, "勝"), h("th", {}, "負"), h("th", {}, "分"))),
      h("tbody", {}, y.standings[lg].map((x, i) => h("tr", { class: x.teamId === p.teamId ? "me" : "" },
        h("td", {}, `${i + 1} ${teamShort(x.teamId)}`), h("td", {}, x.w), h("td", {}, x.l), h("td", {}, x.t))))) : null,
    y.seriesWinner !== null ? h("p", { class: "small", style: "margin:6px 0 0" }, `👑 日本一：${team(y.seriesWinner)}`) : null,
    items.length ? h("p", { class: "small muted", style: "margin:2px 0 0" }, `🎖️ ${items.join("　")}`) : null));

  const offerOpen = y.retire && y.retire.type === "offer" && !G.retired;
  body.push(h("div", { class: "sticky-cta" }, G.retired
    ? button("引退へ", () => { app.S.flow = null; app.go("retire"); })
    : button(`${G.L.year}年目へ（${p.age}歳）`, () => { app.S.flow = null; app.go("home"); }, "btn", { disabled: !!offerOpen })));
  return { title: "シーズン終了", sub: `${y.year}年目`, body };
}

/** 週の成績のうしろに添える一言（野手は OPS、投手はなし） */
function opsNote(l) {
  return isPitchStats(l) ? "" : `（OPS ${f3(lineOps(l))}）`;
}

// ---------------------------------------------------------------- 覚醒（暗転して数字が跳ね上がる）

export function awakenScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const a = app.S.flow.summary.awakening || [];
  const fast = app.S.settings.speed === "fast";
  const rows = a.map((c, i) => {
    if (c.pitch) return h("div", { class: "aw-row", style: `animation-delay:${(fast ? 0.3 : 1.4) + i * (fast ? 0.15 : 0.5)}s` }, h("span", {}, "新球種"), h("span", { class: "aw-num done" }, `${c.pitch} ${Math.round(c.lv)}`));
    const num = h("span", { class: "aw-num" }, Math.floor(c.before));
    // 数字をくるくる上げる
    setTimeout(() => {
      const from = Math.floor(c.before), to = Math.floor(c.after);
      let v = from;
      const t = setInterval(() => { v++; num.textContent = v; if (v >= to) { clearInterval(t); num.classList.add("done"); } }, fast ? 20 : 60);
    }, (fast ? 400 : 1800) + i * (fast ? 200 : 700));
    return h("div", { class: "aw-row", style: `animation-delay:${(fast ? 0.3 : 1.4) + i * (fast ? 0.15 : 0.5)}s` }, h("span", {}, c.name), h("span", {}, h("span", { class: "aw-before" }, `${Math.floor(c.before)} →`), num));
  });
  const next = button("週のまとめへ", () => app.go("summary"));
  return {
    title: "覚醒",
    sub: weekLabel(G.L.year, G.week - 1 < 0 ? 0 : G.week - 1),
    body: [
      h("section", { class: "awaken" },
        avatar(p, { size: 96, condition: 4, mark: "sparkle" }),
        h("p", { class: "aw-line", style: "animation-delay:0.2s" }, "……"),
        h("p", { class: "aw-line big", style: `animation-delay:${fast ? 0.2 : 0.8}s` }, "何かが、目覚めた。"),
        rows),
      h("div", { class: "sticky-cta" }, next),
    ],
  };
}
