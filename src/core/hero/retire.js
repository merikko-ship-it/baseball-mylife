// 引退：34歳を過ぎると毎年オフに判定（勧められて自分で決める）、38歳で強制、戦力外（第1弾では引退扱い）。
// 引退したら、通算成績・タイトル・年度別成績と「称号」をまとめる。称号の言葉は本作オリジナル
import { CONFIG } from "../config.js";
import { overall } from "../league/player.js";
import { addStats, blankBatting, blankPitching, avg, ops, era, f3 } from "../league/stats.js";
import { familyFarewell } from "./family.js";

/**
 * そのシーズンの終わりの判定（年齢を足す前に呼ぶ）
 * @param prevOverall 1年前の能力の平均（衰えの大きさを見る）
 * @returns { type: "forced"|"released"|"offer", reason } | null
 */
export function retirementCheck(G, prevOverall, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId], R = cfg.retire;
  const age = p.age;
  const extra = p.longevity || 0; // 選手生命が長い区分は、引退の年齢も遅い
  const hist = p.history || [];
  const last = hist[hist.length - 1];
  const games = last && last.year === L.year ? last.s.g : 0;
  const ovr = overall(p);
  if (age >= R.forcedAge + extra) return { type: "forced", reason: `${age}歳。ユニフォームを脱ぐときが来た` };
  if (p.ikusei) {
    const years = L.year - p.joinedYear + 1;
    if (years >= R.ikuseiLastYears || (years >= R.ikuseiYears && ovr < R.ikuseiMinOverall)) return { type: "released", reason: "支配下登録されないまま、戦力外通告を受けた" };
  }
  const recent = hist.slice(-R.noGamesYears);
  if (age >= R.noGamesMinAge && recent.length >= R.noGamesYears && recent.every((h) => h.s.g === 0)) return { type: "released", reason: `${R.noGamesYears}年続けて一軍に出られず、戦力外通告を受けた` };
  if (age >= R.declineAge + extra && prevOverall !== null && prevOverall - ovr >= R.declineDrop && games < (p.role === "p" ? R.pitcher.declineGames : R.declineGames)) return { type: "released", reason: "力の衰えが隠せず、戦力外通告を受けた" };
  if (p.role === "p") {
    // 投手：能力が落ちて防御率も悪い、または登板が少ない
    const P = R.pitcher;
    const seasonEra = last && last.year === L.year && last.s.out ? era(last.s) : Infinity;
    if (age >= R.offerAge + extra && ((ovr < P.offerOverall && seasonEra > P.offerEra) || games < P.offerGames)) return { type: "offer", reason: "球団から、そろそろ引退してはどうかと勧められた" };
    return null;
  }
  const seasonOps = last && last.year === L.year && last.s.pa ? ops(last.s) : 0;
  if (age >= R.offerAge + extra && ((ovr < R.offerOverall && seasonOps < R.offerOps) || games < R.offerGames)) return { type: "offer", reason: "球団から、そろそろ引退してはどうかと勧められた" };
  return null;
}

/** 引退する（ゲームはここで終わり）。まとめを作って G.retirement に残す。age は引退したシーズンの年齢 */
export function retireNow(G, reason, age = null) {
  const L = G.L, p = L.players[G.heroId];
  if (p.life) p.life.multiYear = null;
  const pit = p.role === "p";
  const career = (p.history || []).reduce((a, x) => addStats(a, x.s), pit ? blankPitching() : blankBatting());
  const career2 = p.twoWay
    ? (p.history || []).reduce((a, x) => (x.s2 ? addStats(a, x.s2) : a), pit ? blankBatting() : blankPitching())
    : null;
  const counts = {};
  for (const t of p.titles) counts[t.name] = (counts[t.name] || 0) + 1;
  G.retired = true;
  G.retirement = {
    year: p.history && p.history.length ? p.history[p.history.length - 1].year : L.year, // 最後に戦ったシーズン
    age: age ?? p.age,
    reason,
    name: p.name,
    teamId: p.teamId,
    pos: p.pos,
    number: p.number,
    years: (p.history || []).length,
    career,
    ...(p.twoWay ? { twoWay: true, career2 } : {}),
    titles: counts,
    role: pit ? "p" : "f",
    seasons: (p.history || []).map((x) => (pit
      ? { year: x.year, age: x.age, teamId: x.teamId, g: x.s.g, gs: x.s.gs, w: x.s.w, l: x.s.l, sv: x.s.sv, hld: x.s.hld || 0, so: x.s.so, out: x.s.out, era: x.s.out ? era(x.s).toFixed(2) : "—" }
      : { year: x.year, age: x.age, teamId: x.teamId, g: x.s.g, avg: f3(avg(x.s)), h: x.s.h, hr: x.s.hr, rbi: x.s.rbi, sb: x.s.sb, ops: f3(ops(x.s)) })),
    ...(p.twoWay ? {
      seasons2: (p.history || []).filter((x) => x.s2).map((x) => (pit
        ? { year: x.year, age: x.age, teamId: x.teamId, g: x.s2.g, avg: f3(avg(x.s2)), h: x.s2.h, hr: x.s2.hr, rbi: x.s2.rbi, sb: x.s2.sb, ops: f3(ops(x.s2)) }
        : { year: x.year, age: x.age, teamId: x.teamId, g: x.s2.g, gs: x.s2.gs, w: x.s2.w, l: x.s2.l, sv: x.s2.sv, hld: x.s2.hld || 0, so: x.s2.so, out: x.s2.out, era: x.s2.out ? era(x.s2).toFixed(2) : "—" })),
    } : {}),
    honor: honorTitle(career, counts, (p.history || []).length),
    family: familyFarewell(p), // 家族の言葉（第2弾 L3）
    intl: {
      count: p.life?.intl?.count || 0,
      champions: p.life?.intl?.champions || 0,
      records: structuredClone(p.life?.intl?.records || []),
    },
  };
  return G.retirement;
}

/** 称号（人生をひとことで）。いちばん目立つ実績から */
export function honorTitle(c, titles, years) {
  if ("out" in c) return pitcherHonor(c, titles, years);
  const n = (k) => titles[k] || 0;
  const hits = c.h || 0, hr = c.hr || 0, sb = c.sb || 0;
  const titleCount = Object.values(titles).reduce((a, b) => a + b, 0);
  if (n("MVP") >= 3) return `MVP${n("MVP")}回、時代を背負った大黒柱`;
  if (hr >= 500) return `通算${hr}本塁打、球場を沸かせた大砲`;
  if (hits >= 2000) return `${hits}安打を積み上げたヒットメーカー`;
  if (n("首位打者") >= 2) return `首位打者${n("首位打者")}回のバットマイスター`;
  if (n("本塁打王") >= 2) return `本塁打王${n("本塁打王")}回の長距離砲`;
  if (n("盗塁王") >= 2 || sb >= 300) return `通算${sb}盗塁、ダイヤモンドを駆けた韋駄天`;
  if (Object.keys(titles).filter((k) => k.startsWith("守備の名手賞")).reduce((a, k) => a + titles[k], 0) >= 3) return "守りで試合をつくった名手";
  if (n("MVP") >= 1) return "頂点を知るスター";
  if (titleCount >= 3) return `タイトル${titleCount}つ、記録に残る名選手`;
  if (n("新人王") >= 1) return "鮮烈な一年目を刻んだ新星";
  if (hits >= 1000) return `${hits}安打、長く愛されたいぶし銀`;
  if ((c.g || 0) >= 500) return `${c.g}試合に出場した頼れる働き者`;
  if (years >= 10) return "最後まであきらめなかった努力の人";
  return "夢を追いかけた野球人";
}

/** 投手の称号 */
function pitcherHonor(c, titles, years) {
  const n = (k) => titles[k] || 0;
  const w = c.w || 0, sv = c.sv || 0, hld = c.hld || 0, so = c.so || 0, g = c.g || 0;
  const titleCount = Object.values(titles).reduce((a, b) => a + b, 0);
  if (n("MVP") >= 3) return `MVP${n("MVP")}回、時代を背負った大エース`;
  if (w >= 200) return `通算${w}勝、マウンドに君臨した大エース`;
  if (sv >= 250) return `通算${sv}セーブ、最後の砦の守護神`;
  if (n("最優秀投手賞") >= 2) return `最優秀投手賞${n("最優秀投手賞")}回、球界を代表するエース`;
  if (n("最多奪三振") >= 2 || so >= 2000) return `通算${so}奪三振、三振の山を築いた剛腕`;
  if (n("最優秀防御率") >= 2) return `最優秀防御率${n("最優秀防御率")}回、打者を封じた精密機械`;
  if (n("最多勝") >= 2) return `最多勝${n("最多勝")}回、勝てる投手の代名詞`;
  if (hld >= 200) return `${hld}ホールド、ブルペンを支えた鉄腕`;
  if (sv >= 100) return `${sv}セーブ、九回を任された抑えの切り札`;
  if (n("MVP") >= 1) return "頂点を知るスター";
  if (titleCount >= 3) return `タイトル${titleCount}つ、記録に残る名投手`;
  if (n("新人王") >= 1) return "鮮烈な一年目を刻んだ新星";
  if (w >= 100) return `${w}勝、長くローテーションを守った柱`;
  if (g >= 400) return `${g}登板、チームのために腕を振り続けた働き者`;
  if (years >= 10) return "最後まであきらめなかった努力の人";
  return "夢を追いかけた野球人";
}

/** ポスティング（メジャー挑戦）を申し出られるか */
export function canAskPosting(G, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId], P = cfg.posting;
  if (p.life.postingAsked) return false;
  const years = L.year - p.joinedYear + 1;
  return p.age >= P.minAge && p.age <= P.maxAge && years >= P.minYears && overall(p) >= P.minOverall && p.life.status === "core";
}
