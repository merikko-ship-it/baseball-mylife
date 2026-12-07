// ギャンブルとスキャンダル（第2弾 L4）。DOM は使わない。数値は config の life.gamble と life.scandal
//   競馬・競艇（架空のレース）：払い戻しは平均75%。行くほど「のめりこみ」（隠し）がたまる
//   週刊誌の目：のめりこみ・夜遊び（遊びの連続）・高い車・人気から、毎週の確率で記者の連絡が来る
//   連絡が来たら「もみ消す・正直に謝る・知らんぷり」。決めないまま週を越すと知らんぷり
import { CONFIG } from "../config.js";
import { addFans, addImage, carDef } from "./life.js";
import { isMarried } from "./family.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const GB = (cfg) => cfg.life.gamble;
const SC = (cfg) => cfg.life.scandal;

function ensure(p) {
  const life = p.life;
  if (life.addict == null) life.addict = 0;
  if (life.night == null) life.night = 0;
  if (life.hushCount == null) life.hushCount = 0;
  return life;
}

// ---------------------------------------------------------------- ギャンブル

/** 賭けの結果を引く（倍率） */
function drawOdds(rng, cfg) {
  const O = GB(cfg).odds;
  return O[rng.weighted(O.map((x) => x[1]))][0];
}

/** 競馬・競艇に行った週（week.js から）。返り値 { bet, payout, mul, news } */
export function goGamble(p, amount, rng, cfg = CONFIG) {
  const G = GB(cfg);
  const b = G.bets.find((x) => x.amount === amount) || G.bets[0];
  const life = ensure(p);
  if (life.money < b.amount) throw new Error("お金が足りない");
  const mul = drawOdds(rng, cfg);
  const payout = Math.round(b.amount * mul);
  life.money += payout - b.amount;
  life.addict = clamp(life.addict + b.addict, 0, 100);
  if (mul > 1) life.motivation = clamp(life.motivation + G.winMotivation, cfg.motivation.min, cfg.motivation.max);
  const news = [];
  if (mul >= G.bigWin) news.push({ type: "gamble", text: `大当たり！ ${b.amount}万円が${payout}万円になった` });
  else if (mul > 1) news.push({ type: "gamble", text: `当たった。${b.amount}万円が${payout}万円に` });
  else news.push({ type: "gamble", text: `外れ。${b.amount}万円が消えた` });
  return { bet: b.amount, payout, mul, news };
}

// ---------------------------------------------------------------- 週刊誌の目

/** 今週、記者の連絡が来る確率 */
export function scandalChance(p, cfg = CONFIG) {
  const S = SC(cfg), life = ensure(p);
  const car = Math.max(0, ...(life.cars || []).map((id) => (carDef(id, cfg) || {}).attention || 0));
  const s = life.addict * S.addictW + life.night * S.nightW + car * S.carW + ((life.fans || 0) / 100000) * S.fanW - S.free;
  return clamp(s / S.div, 0, S.maxChance);
}

/** いちばん目立つ原因 */
function mainCause(p, cfg) {
  const S = SC(cfg), life = p.life;
  const car = Math.max(0, ...(life.cars || []).map((id) => (carDef(id, cfg) || {}).attention || 0));
  const parts = [["gamble", life.addict * S.addictW], ["night", life.night * S.nightW], ["car", car * S.carW]];
  return parts.sort((a, b) => b[1] - a[1])[0][0];
}

/** もみ消しの値段 */
export function hushCost(p, cfg = CONFIG) {
  const H = SC(cfg).hush, life = ensure(p);
  const rate = Math.min(H.maxRate, H.baseRate + H.stepRate * life.hushCount);
  return Math.max(H.min, Math.round((life.salary * rate) / 10) * 10);
}

/**
 * 週の終わり（career.js から）：のめりこみ・夜遊びの変化、イメージの戻り、記者の連絡。
 * 前の週の連絡に答えていなければ、知らんぷりしたことにする
 * @returns できごと
 */
export function weeklyScandal(G, rep, rng, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId], life = ensure(p);
  const S = SC(cfg);
  const news = [];
  if (life.scandal && life.scandal.pending) news.push(...answerScandal(G, "ignore", rng, cfg));
  // のめりこみと夜遊び
  if (rep.action !== "gamble" || rep.forcedRest) life.addict = Math.max(0, life.addict - GB(cfg).addictDecay);
  life.night = life.night * S.nightDecay + ((rep.action === "play" || rep.action === "outing") && !rep.forcedRest ? 1 : 0);
  // イメージは少しずつ60へ戻る。低いと監督の目も厳しい
  const I = cfg.life.image;
  if (life.image < I.start) addImage(p, S.imageRecover, cfg);
  if (life.image < S.lowImage) life.trust = clamp(life.trust + S.lowImageTrust, 0, 100);
  // 記者の連絡
  if (life.scandalCool > 0) life.scandalCool--;
  else if (rng.chance(scandalChance(p, cfg))) {
    const kind = mainCause(p, cfg);
    life.scandal = { pending: true, kind, year: L.year, week: G.week };
    life.scandalCool = S.cooldown;
    news.push({ type: "scandal", text: `週刊誌の記者から連絡が来た。「${S.kinds[kind].title}」について聞きたいという…（ホームから答える）` });
  }
  return news;
}

/** 記事になる：イメージ・ファン・信頼度・やる気が下がる。返り値はできごと */
function publish(p, kind, mul, cfg) {
  const S = SC(cfg), k = S.kinds[kind], life = p.life;
  addImage(p, k.image * mul, cfg);
  addFans(p, Math.round(life.fans * k.fansRate * mul), cfg);
  life.trust = clamp(life.trust + k.trust * mul, 0, 100);
  life.motivation = clamp(life.motivation + k.motivation * mul + (isMarried(p) ? S.marriedMotivation : 0), cfg.motivation.min, cfg.motivation.max);
  life.scandals = (life.scandals || 0) + 1;
  const news = [{ type: "scandal", text: `週刊誌に「${k.title}」が載った。${k.text.replace("を、週刊誌に撮られた", "").replace("を、", "")}…イメージが下がった` }];
  if (isMarried(p)) news.push({ type: "family", text: "家でも気まずい空気が流れた…" });
  return news;
}

/**
 * 記者の連絡に答える
 * @param choice "hush"（もみ消す）| "apologize"（正直に謝る）| "ignore"（知らんぷり）
 * @returns できごと
 */
export function answerScandal(G, choice, rng, cfg = CONFIG) {
  const p = G.L.players[G.heroId], life = ensure(p);
  const S = SC(cfg);
  const sc = life.scandal;
  if (!sc || !sc.pending) throw new Error("記者からの連絡はない");
  sc.pending = false;
  life.scandal = null;
  const news = [];
  if (choice === "hush") {
    const cost = hushCost(p, cfg);
    if (life.money < cost) throw new Error("お金が足りない");
    life.money -= cost;
    life.hushCount++;
    if (rng.chance(S.hush.success)) news.push({ type: "money", text: `${cost}万円を払って、記事を止めてもらった` });
    else {
      news.push({ type: "scandal", text: `${cost}万円を払ったのに、記事は止まらなかった。「もみ消そうとした」ことまで書かれた` });
      news.push(...publish(p, sc.kind, S.hush.failMul, cfg));
    }
  } else if (choice === "apologize") {
    const fine = Math.max(S.apology.fineMin, Math.round((life.salary * S.apology.fineRate) / 10) * 10);
    life.money -= fine;
    news.push(...publish(p, sc.kind, S.apology.mul, cfg));
    news.push({ type: "scandal", text: `会見で頭を下げた。球団から罰金${fine}万円。心を入れ替える` });
    life.addict = 0;
    life.night = 0;
  } else {
    if (rng.chance(S.ignore.escape)) news.push({ type: "scandal", text: "知らんぷりを決めこんだ。…記事は出なかったようだ" });
    else news.push(...publish(p, sc.kind, S.ignore.mul, cfg));
  }
  return news;
}
