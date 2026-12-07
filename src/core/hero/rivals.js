// ライバル（第2弾 2b）。DOM は使わない。数値は config の rivals
//   同じ世代の架空のスター2人。入団のときに作り、リーグの選手として同じように試合に出て、オフに育つ
//   - 対決の相手（kind "duel"）：主人公と逆の役割（野手の主人公なら投手）。同じリーグの他球団 → 一軍の公式戦でよく当たる
//   - タイトル争いの相手（kind "title"）：主人公と同じ役割。別のリーグ → 数字を比べる。交流戦・日本シリーズで顔を合わせる
//   記録は主人公の life.rivals に置く（セーブに自然に入る）
import { CONFIG } from "../config.js";
import { phaseWeek } from "../calendar.js";
import { Rng } from "../rng.js";
import { createPlayer, overall, clamp } from "../league/player.js";
import { CATEGORIES } from "../league/season.js";
import { choosePitch, narrate } from "../league/atbat.js";
import { f3 } from "../league/stats.js";

const RV = (cfg) => cfg.rivals;
const blankH2H = () => ({ pa: 0, ab: 0, h: 0, hr: 0, so: 0, bb: 0 });
const teamShort = (id, cfg) => (id == null ? "" : cfg.teams[id].nickname);

/** タイトル争いで比べる部門（主人公のタイプから） */
function raceCat(hero) {
  if (hero.role === "p") return "so";
  return { power: "hr", speed: "sb", contact: "avg", fielding: "h" }[hero.heroType] || "h";
}

/** 部門の数字を文字に */
export function catValue(cat, s) {
  const c = CATEGORIES.find((x) => x.id === cat);
  const v = c.value(s);
  if (cat === "avg" || cat === "obp" || cat === "ops") return s.ab ? f3(v) : "—";
  if (cat === "era") return s.out ? v.toFixed(2) : "—";
  return String(v);
}
export const catName = (cat) => CATEGORIES.find((x) => x.id === cat).name;

/** ライバルの記録（なければ作る）。古いセーブでも、ここで2人を作る */
export function ensureRivals(G, cfg = CONFIG) {
  const L = G.L, hero = L.players[G.heroId], life = hero.life;
  if (life.rivals) return life.rivals;
  const rng = Rng.fromSeed(`${G.seed}-rivals`); // 本筋の乱数を動かさない
  const R = { list: [], introduced: false, kStreak: 0 };
  life.rivals = R;
  for (const kind of ["duel", "title"]) R.list.push(makeRival(G, hero, kind, rng, cfg));
  return R;
}

function makeRival(G, hero, kind, rng, cfg) {
  const L = G.L, C = RV(cfg);
  const role = kind === "duel" ? (hero.role === "p" ? "f" : "p") : hero.role;
  const myLg = cfg.teams[hero.teamId].league;
  const teams = cfg.teams.filter((t) => (kind === "duel" ? t.league === myLg && t.id !== hero.teamId : t.league !== myLg));
  const teamId = rng.pick(teams).id;
  const age = Math.max(18, hero.age + rng.int(-1, 1));
  const level = overall(hero) + C.levelPlus;
  const pos = role === "p" ? undefined : rng.pick(cfg.positions.filter((x) => x !== "捕手"));
  const p = createPlayer(L, rng, { role, pos, age, level, potRange: C.potential, typeWeights: C.typeWeights }, cfg);
  if (role === "p" && p.ab.stamina < C.minStamina) {
    p.ab.stamina = C.minStamina + rng.int(0, 8);
    p.pot.stamina = Math.max(p.pot.stamina, p.ab.stamina + 5);
  }
  p.teamId = teamId;
  p.level = "farm";
  p.joinedYear = L.year;
  p.rivalKind = kind;
  p.keepHistory = true;
  L.teams[teamId].players.push(p.id);
  return { id: p.id, kind, name: p.name, role, pos: p.pos, cat: kind === "title" ? raceCat(hero) : null, h2h: blankH2H(), years: {}, wasActive: false, injuredWeeks: 0, retired: null, snap: null, seriesYear: null };
}

/** ライバルの選手（引退していれば null） */
export const rivalPlayer = (G, r) => G.L.players[r.id] || null;
export const rivalOf = (G, kind) => {
  const R = heroRivals(G);
  return R ? R.list.find((r) => r.kind === kind) : null;
};
export const heroRivals = (G) => G.L.players[G.heroId].life.rivals || null;

/** 名前を付け直す */
export function renameRival(G, kind, name) {
  const r = rivalOf(G, kind);
  const n = String(name || "").trim().replace(/\s+/g, " ").slice(0, 12);
  if (!r || !n) return false;
  r.name = n;
  const p = rivalPlayer(G, r);
  if (p) p.name = n;
  return true;
}

// ---------------------------------------------------------------- 対決（1打席ごと）

/**
 * 主人公の試合の打席のあと（career.js の hooks から）。ライバルとの打席なら記録して、実況を残す
 * 数えるのは一軍の公式戦・交流戦・ポストシーズンだけ
 */
export function noteDuel(G, ctx, r, cfg = CONFIG) {
  const ws = G.ws;
  if (!ws || r.ev === "INNING_OVER") return;
  const kind = ws.plan.info.games;
  if (kind !== "league" && kind !== "interleague" && kind !== "postseason") return;
  const L = G.L, hero = L.players[G.heroId];
  if (hero.level !== "active") return;
  const heroBat = ctx.batter === hero && ctx.pitcher.rivalKind === "duel";
  const heroPitch = ctx.pitcher === hero && ctx.batter.rivalKind === "duel";
  if (!heroBat && !heroPitch) return;
  const R = ensureRivals(G, cfg);
  const rv = R.list.find((x) => x.kind === "duel");
  // 記録はいつも「主人公側から見た打席」：主人公が打者ならその成績、投手ならライバルの打撃成績
  const add = (h) => {
    h.pa++;
    if (r.ev === "BB") { h.bb++; return; }
    if (r.ev === "SAC") return;
    h.ab++;
    if (r.ev === "K") h.so++;
    if (r.ev === "1B" || r.ev === "2B" || r.ev === "3B" || r.ev === "HR" || r.ev === "BUNT_HIT") h.h++;
    if (r.ev === "HR") h.hr++;
  };
  add(rv.h2h);
  add((rv.years[L.year] = rv.years[L.year] || blankH2H()));
  // 主人公の勝ち負け
  const hit = r.ev === "1B" || r.ev === "2B" || r.ev === "3B" || r.ev === "HR" || r.ev === "BUNT_HIT";
  const big = heroBat ? r.ev === "HR" : r.ev === "K";
  const win = heroBat ? hit || r.ev === "BB" : !hit && r.ev !== "BB";
  if (heroBat) R.kStreak = r.ev === "K" ? (R.kStreak || 0) + 1 : 0;
  // 実況（本筋の乱数は使わない）
  ws.duels = ws.duels || [];
  const narr = Rng.fromSeed(`${G.seed}-duel-${L.year}-${G.week}-${rv.h2h.pa}`);
  const pitch = ctx.pitch || choosePitch(narr, ctx.pitcher, cfg);
  const lines = narrate(narr, ctx, r, pitch, ctx.input || null, ctx.read || { right: 0, wrong: 0 });
  ws.duels.push({ heroBat, ev: r.ev, win, big, kStreak: heroBat ? R.kStreak : 0, lines, stage: kind === "postseason" ? "post" : "league" });
}

// ---------------------------------------------------------------- 対決を増やす：ライバルの投手の先発

/**
 * リーグの試合の spec に足すもの（career.js の sideFor から。主人公の球団でない側）
 * 主人公が一軍の打者で、ライバルの投手が一軍にいれば、主人公の球団との試合で先発させる。間があいていない日は先発させない
 */
export function rivalSide(G, teamId, level, opp, cfg = CONFIG) {
  if (level !== "active" || G.L.phase !== "regular") return null; // ポストシーズンは球団のローテのまま
  const hero = G.L.players[G.heroId];
  const R = hero.life.rivals;
  const r = R && R.list.find((x) => x.kind === "duel" && x.role === "p");
  const p = r && G.L.players[r.id];
  if (!p || p.teamId !== teamId || p.level !== "active" || p.injured) return null;
  const rested = r.lastStartYear !== G.L.year || G.L.day - r.lastStartDay >= RV(cfg).duelRest;
  if (!rested) return { avoid: p };
  if (opp !== hero.teamId || hero.role !== "f" || hero.level !== "active" || hero.injured) return null;
  // 先発するかは日ごとに決める（本筋の乱数は使わない）
  return Rng.fromSeed(`${G.seed}-duelsp-${G.L.year}-${G.L.day}`).chance(RV(cfg).duelStart) ? { starter: p } : null;
}

/** 1日の試合のあと：ライバルの投手が先発したかを見て、最後に投げた日を覚える */
export function trackRivalStarts(G) {
  const R = G.L.players[G.heroId].life.rivals;
  const r = R && R.list.find((x) => x.kind === "duel" && x.role === "p");
  const p = r && G.L.players[r.id];
  if (!p) return;
  const gs = p.s.gs || 0;
  if (r.lastGsYear !== G.L.year) { r.lastGsYear = G.L.year; r.lastGs = 0; }
  if (gs > (r.lastGs || 0)) { r.lastStartDay = G.L.day - 1; r.lastStartYear = G.L.year; }
  r.lastGs = gs;
}

// ---------------------------------------------------------------- 週の終わり

const HIT_EV = new Set(["1B", "2B", "3B", "HR", "BUNT_HIT"]);

/** 今週の対決をひとことに */
function duelText(duels, heroBat, name) {
  const h = blankH2H();
  for (const d of duels) {
    h.pa++;
    if (d.ev === "BB") { h.bb++; continue; }
    if (d.ev === "SAC") continue;
    h.ab++;
    if (d.ev === "K") h.so++;
    if (HIT_EV.has(d.ev)) h.h++;
    if (d.ev === "HR") h.hr++;
  }
  if (heroBat) return `宿命の対決：${name}から${h2hText(h)}`;
  return `宿命の対決：${name}を${h.ab}打数${h.h}安打${h.so ? `・${h.so}三振` : ""}${h.hr ? `（被本塁打${h.hr}）` : ""}に抑えた`.replace("0安打", "無安打");
}

/** 打数・安打の文 */
export function h2hText(h) {
  const parts = [`${h.ab}打数${h.h}安打`];
  if (h.hr) parts.push(`${h.hr}本塁打`);
  if (h.bb) parts.push(`${h.bb}四球`);
  if (h.so) parts.push(`${h.so}三振`);
  return parts.join("・");
}

/**
 * 週の終わり（career.js の finishWeek から。覚醒の判定より前）
 * 対決の成果（やる気・覚醒ゲージ）、ライバルの昇格・ケガ・オールスター・タイトル争い・日本シリーズの知らせ
 */
export function weeklyRivals(G, info, cfg = CONFIG) {
  const rng = Rng.fromSeed(`${G.seed}-rv-${G.L.year}-${G.week}`); // 本筋の乱数を動かさない
  const L = G.L, hero = L.players[G.heroId], life = hero.life, C = RV(cfg);
  const R = ensureRivals(G, cfg);
  const news = [];
  const ws = G.ws;
  const duel = R.list.find((x) => x.kind === "duel"), title = R.list.find((x) => x.kind === "title");
  const dp = rivalPlayer(G, duel), tp = rivalPlayer(G, title);
  const who = (r, p) => `${teamShort(p ? p.teamId : null, cfg)}の${r.name}`;

  if (!R.introduced) {
    R.introduced = true;
    const pd = dp ? `${who(duel, dp)}（${duel.role === "p" ? "投手" : dp.pos}）` : duel.name;
    const pt = tp ? `${who(title, tp)}（${title.role === "p" ? "投手" : tp.pos}）` : title.name;
    news.push({ type: "rival", text: `同じ年のドラフトで、${pd}と${pt}もプロ入り。どちらも「世代No.1」の呼び声が高い。負けられない…` });
  }

  // 対決の成果
  const duels = (ws && ws.duels) || [];
  if (duels.length) {
    let mot = 0, gauge = 0;
    for (const d of duels) {
      const w = d.big && d.win ? C.bigWin : d.win ? C.win : null;
      if (w) { mot += w.motivation; gauge += w.gauge; }
    }
    mot = Math.min(mot, C.maxPerWeek.motivation);
    gauge = Math.min(gauge, C.maxPerWeek.gauge);
    life.motivation = clamp(life.motivation + mot, cfg.motivation.min, cfg.motivation.max);
    life.awake = life.awake || { gauge: 0, count: 0 };
    life.awake.gauge = Math.min(100, life.awake.gauge + gauge);
    const heroBat = duels[0].heroBat;
    const hr = duels.some((d) => d.heroBat && d.ev === "HR");
    const streak = duels.reduce((m, d) => Math.max(m, d.kStreak || 0), 0);
    const n = { type: "rival", text: duelText(duels, heroBat, duel.name) + (mot ? `（やる気 +${mot}）` : "") };
    if (hr) { n.big = "hr"; n.text = `${duel.name}から、宿命の一発！ ` + n.text; }
    if (streak >= C.kStreak) { n.big = "k"; n.streak = streak; n.text += `。${streak}打席連続の三振…`; }
    // 投手の主人公：ライバルを三振に取った・一発を浴びた
    if (!heroBat && duels.some((d) => !d.heroBat && d.ev === "K")) { n.big = "pk"; n.text = `${duel.name}から三振を奪った！ ` + n.text; }
    else if (!heroBat && duels.some((d) => !d.heroBat && d.ev === "HR")) n.big = "phr";
    news.push(n);
  }

  // ライバルが一軍に上がった（最初の1回）
  for (const [r, p] of [[duel, dp], [title, tp]]) {
    if (!p || r.wasActive || p.level !== "active") continue;
    r.wasActive = true;
    const heroUp = hero.level === "active";
    news.push({ type: "rival", text: heroUp ? `ライバルの${r.name}も一軍に上がってきた` : `ライバルの${r.name}が、ひと足先に一軍に上がった。追いかけろ！` });
  }

  // ケガ（公式戦の週に、一軍のライバルがまれに）と復帰
  const inSeason = info.games === "league" || info.games === "interleague";
  for (const [r, p] of [[duel, dp], [title, tp]]) {
    if (!p) continue;
    if (r.injuredWeeks > 0) {
      r.injuredWeeks--;
      if (r.injuredWeeks === 0) { p.injured = false; news.push({ type: "rival", text: `ライバルの${r.name}がケガから戻ってきた` }); }
    } else if (inSeason && p.level === "active" && rng.chance(C.injury.chance)) {
      r.injuredWeeks = rng.int(C.injury.weeks[0], C.injury.weeks[1]);
      p.injured = true;
      news.push({ type: "rival", text: `ライバルの${r.name}がケガで離脱（${r.injuredWeeks}週）。「早く戻ってこい」` });
    }
  }

  // オールスター
  if (info.games === "allStar" && L.allStar && L.allStar.year === L.year) {
    const ros = L.allStar.rosters;
    const inAS = (id) => ros.some((x) => x.includes(id));
    const me = inAS(hero.id);
    for (const [r, p] of [[duel, dp], [title, tp]]) {
      if (!p || !inAS(p.id)) continue;
      const sameLg = cfg.teams[p.teamId].league === cfg.teams[hero.teamId].league;
      if (me) news.push({ type: "rival", text: sameLg ? `オールスターで、ライバルの${r.name}と同じベンチに。ふだんの敵が、今日は味方` : `オールスターで、ライバルの${r.name}と顔を合わせた` });
      else news.push({ type: "rival", text: `ライバルの${r.name}はオールスターに選ばれた。…来年こそ` });
    }
  }

  // タイトル争いの最終盤
  const raceWeek = C.racePhase ? phaseWeek(C.racePhase, C.raceWeekInPhase ?? -3, cfg) : C.raceWeek;
  if (G.week === raceWeek && tp && hero.level === "active" && (hero.role === "p" ? hero.s.out >= 90 : hero.s.pa >= 150)) {
    news.push({ type: "rival", text: `タイトル争いは最終盤。${catName(title.cat)}：自分 ${catValue(title.cat, hero.s)} ／ ${title.name} ${catValue(title.cat, tp.s)}` });
  }

  // ポストシーズンでライバルの球団と当たる
  if (info.games === "postseason" && L.post && L.post.series) {
    for (const [r, p] of [[duel, dp], [title, tp]]) {
      if (!p || r.seriesYear === L.year) continue;
      const S = L.post.series.find((s) => (s.high === hero.teamId && s.low === p.teamId) || (s.low === hero.teamId && s.high === p.teamId));
      if (!S) continue;
      r.seriesYear = L.year;
      const stage = S.stage === "series" ? "日本シリーズ" : "クライマックス";
      news.push({ type: "rival", big: "series", text: `${stage}で、ライバルの${r.name}の${teamShort(p.teamId, cfg)}と激突！` });
    }
  }
  return news;
}

// ---------------------------------------------------------------- 年の終わり

/** オフの前（career.js の yearEnd から）：ライバルのタイトル、タイトル争いの結果、今季の対決をまとめ、引退に備えて控えておく */
export function rivalsYearEnd(G, cfg = CONFIG) {
  const L = G.L, hero = L.players[G.heroId];
  const R = ensureRivals(G, cfg);
  const news = [];
  for (const r of R.list) {
    const p = rivalPlayer(G, r);
    if (!p) continue;
    const t = p.titles.filter((x) => x.year === L.year).map((x) => x.name);
    if (t.length) news.push({ type: "rival", text: `ライバルの${r.name}が${t.slice(0, 3).join("・")}${t.length > 3 ? "など" : ""}に輝いた` });
    if (r.kind === "title" && (hero.s.pa >= 100 || hero.s.out >= 60)) {
      const a = CATEGORIES.find((x) => x.id === r.cat).value(hero.s), b = CATEGORIES.find((x) => x.id === r.cat).value(p.s);
      const won = r.cat === "era" ? a < b : a > b;
      news.push({ type: "rival", text: `今季の${catName(r.cat)}：自分 ${catValue(r.cat, hero.s)} ／ ${r.name} ${catValue(r.cat, p.s)}。${won ? "今年はこっちの勝ち！" : a === b ? "引き分け" : "来年こそ…"}` });
    }
    const y = r.years[L.year];
    if (r.kind === "duel" && y && y.pa) news.push({ type: "rival", text: `今季の${r.name}との対決：${h2hText(y)}` });
    r.snap = { age: p.age, years: p.years, c: { ...p.c }, titles: p.titles.length, teamId: p.teamId };
  }
  return news;
}

/** オフのあと：ライバルの引退 */
export function rivalsAfterOff(G) {
  const R = heroRivals(G);
  if (!R) return [];
  const news = [];
  for (const r of R.list) {
    if (r.retired || G.L.players[r.id]) continue;
    r.retired = { year: G.L.year - 1, age: r.snap ? r.snap.age + 1 : null };
    news.push({ type: "rival", text: `ライバルの${r.name}が現役を引退した。${r.kind === "duel" && r.h2h.pa ? `通算の対決は${h2hText(r.h2h)}。` : ""}「君がいたから、ここまでやれた」` });
  }
  return news;
}

/** ホームの1マス用：タイトル争いの差（今季）。比べられなければ null */
export function raceLine(G) {
  const r = rivalOf(G, "title");
  const p = r && rivalPlayer(G, r);
  if (!p) return null;
  const hero = G.L.players[G.heroId];
  return { name: r.name, cat: r.cat, catName: catName(r.cat), me: catValue(r.cat, hero.s), them: catValue(r.cat, p.s) };
}
