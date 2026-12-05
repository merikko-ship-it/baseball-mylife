// 契約更改（12月のオフ）：その年の評価点から年俸の提示額を決め、3択で交渉する
// 金額はすべてゲーム内の設定（実在のルールには合わせない）
import { CONFIG } from "../config.js";
import { clamp } from "../league/player.js";
import { ops, era } from "../league/stats.js";
import { fansScore, fansText } from "./life.js";
import { goalsCleared } from "./goals.js";
import { intlPlacementLabel } from "./intl.js";

/**
 * その年の評価点（0〜100）と内訳
 * @param season その年の一軍成績（p.history の最後の s）
 */
export function evaluate(p, L, season, cfg = CONFIG, farm = null) {
  const S = cfg.contract.score;
  const parts = [];
  const add = (text, value) => { if (value) parts.push({ text, value: Math.round(value * 10) / 10 }); };
  if (p.role === "p") pitchParts(add, season, farm, S.pitch);
  else batParts(add, season, farm, S);
  const titles = p.titles.filter((t) => t.year === L.year).map((t) => t.name);

  for (const t of titles) {
    if (t === "MVP") add("MVP", S.mvp);
    else if (t === "新人王") add("新人王", S.rookie);
    else if (t.startsWith("ベストナイン")) add(t, S.bestNine);
    else if (t.startsWith("守備の名手賞")) add(t, S.goldGlove);
    else if (t === "社会貢献賞") add(t, S.social || 0);
    else add(t, S.title);
  }
  if (L.allStar && L.allStar.year === L.year && L.allStar.rosters.some((r) => r.includes(p.id))) add("オールスター出場", S.allStar);
  const intlRec = (p.life?.intl?.records || []).find((r) => r.year === L.year);
  if (intlRec && intlRec.contractScore) {
    add(`日本代表（${intlPlacementLabel(intlRec.placement)}${intlRec.active ? "・活躍" : ""}）`, intlRec.contractScore);
  }
  add(`監督の信頼度 ${Math.round(p.life.trust)}`, p.life.trust * S.trustMul);
  const gc = goalsCleared(p, L.year);
  if (gc) add(`監督の課題を${gc}つ達成`, gc * (cfg.goals ? cfg.goals.contract : 0));
  if (p.life.fans) add(`人気（ファン${fansText(p.life.fans)}）`, fansScore(p, cfg));
  const score = Math.max(0, parts.reduce((a, b) => a + b.value, 0)); // 上は頭打ちなし（100を超える大活躍もある）
  return { score: Math.round(score * 10) / 10, parts };
}

/** 野手の成績の評価 */
function batParts(add, season, farm, S) {
  const s = season || { g: 0, pa: 0 };
  add(`出場 ${s.g}試合`, (s.g / 143) * S.gamesWeight);
  if (s.pa > 0) add(`打撃 OPS ${ops(s).toFixed(3).replace(/^0/, "")}`, (ops(s) - S.opsBase) * S.opsMul * Math.min(1, s.pa / S.opsFullPA));
  // 二軍の成績：一軍の出場が少ない選手ほど重く見る
  if (farm && farm.g > 0) {
    const w = Math.max(0, 1 - s.g / S.farmUntilGames);
    if (w > 0) {
      add(`二軍で${farm.g}試合`, Math.min(1, farm.g / S.farmGames) * S.farmGamesWeight * w);
      if (farm.pa > 0) add(`二軍の打撃 OPS ${ops(farm).toFixed(3).replace(/^0/, "")}`, (ops(farm) - S.farmOpsBase) * S.farmOpsMul * Math.min(1, farm.pa / S.opsFullPA) * w);
    }
  }
}

/** 投手の成績の評価（第2弾 N5）。先発か中継ぎかで式を変える */
function pitchParts(add, season, farm, P) {
  const s = season || { g: 0, gs: 0, out: 0 };
  const ip = (s.out || 0) / 3;
  const eraTxt = s.out ? era(s).toFixed(2) : "";
  if (s.g > 0 && s.gs * 2 >= s.g) {
    add(`先発 ${s.gs}試合・${Math.floor(ip)}回`, (ip / P.spIP) * P.spWeight);
    add(`防御率 ${eraTxt}`, (P.eraBase - era(s)) * P.eraMul * Math.min(1, ip / P.eraFullIP));
    add(`${s.w}勝`, s.w * P.win);
  } else if (s.g > 0) {
    add(`${s.g}登板`, (s.g / P.rpApps) * P.rpWeight);
    if (s.out) add(`防御率 ${eraTxt}`, (P.eraBase - era(s)) * P.eraMul * Math.min(1, ip / P.eraFullIPRelief));
    add(`${s.sv}セーブ`, s.sv * P.save);
    add(`${s.hld || 0}ホールド`, (s.hld || 0) * P.hold);
  }
  if (farm && farm.g > 0) {
    const w = Math.max(0, 1 - (s.g || 0) / P.farmUntilApps);
    if (w > 0) {
      add(`二軍で${farm.g}登板`, Math.min(1, farm.g / P.farmApps) * P.farmAppsWeight * w);
      if (farm.out) add(`二軍の防御率 ${era(farm).toFixed(2)}`, (P.farmEraBase - era(farm)) * P.farmEraMul * Math.min(1, farm.out / 3 / P.farmEraFullIP) * w);
    }
  }
}

/** 評価に見合う年俸の目安（万円） */
export function salaryValue(score, cfg = CONFIG) {
  const t = cfg.contract.value;
  if (score <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    const [s1, v1] = t[i], [s0, v0] = t[i - 1];
    if (score <= s1) return v0 * Math.pow(v1 / v0, (score - s0) / (s1 - s0));
  }
  // 表の最後（評価点100・5億）より上は、1点ごとに beyondPer ずつ
  const [sl, vl] = t[t.length - 1];
  return vl + (score - sl) * cfg.contract.beyondPer;
}

/** 評価点から提示額（万円）：今の年俸から目安へ近づける */
export function offerFor(salary, score, ikusei, cfg = CONFIG) {
  const C = cfg.contract;
  const value = salaryValue(score, cfg);
  let target = value > salary ? salary + (value - salary) * C.upShare : salary - (salary - value) * C.downShare;
  target = clamp(target, salary * (1 + C.minRate), salary * (1 + C.maxRate));
  const min = ikusei ? cfg.ikusei.minSalary : cfg.minSalary;
  const max = ikusei ? cfg.ikusei.maxSalary : Infinity; // 支配下は上限なし
  const offer = Math.min(max, Math.max(min, Math.round(target / 10) * 10));
  return { rate: salary ? offer / salary - 1 : 0, offer, value: Math.round(value / 10) * 10 };
}

/** 契約更改を始める（12月の最初の週の前に呼ぶ） */
export function openContract(G, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId];
  const last = p.history && p.history.length ? p.history[p.history.length - 1] : null;
  const season = last && last.year === L.year ? last.s : null;
  const ev = evaluate(p, L, season, cfg, last && last.year === L.year ? last.fs : null);
  const o = offerFor(p.life.salary, ev.score, p.ikusei, cfg);
  p.life.contract = { year: L.year, score: ev.score, parts: ev.parts, before: p.life.salary, offer: o.offer, rate: o.rate, value: o.value, holds: 0, asked: false, done: false };
  return p.life.contract;
}

/** 前の計算式のまま開いている交渉（目安の値がない）を、今の計算で出し直す。保留・増額の回数はそのまま */
export function refreshOldOffer(G, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done || c.value != null) return false;
  const o = offerFor(c.before, c.score, p.ikusei, cfg);
  let offer = o.offer;
  if (c.raised) offer = Math.round((offer * (1 + cfg.contract.ask.extra)) / 10) * 10;
  Object.assign(c, { offer, rate: c.before ? offer / c.before - 1 : 0, value: o.value });
  return true;
}

/** その場でサイン。新しい年俸は翌年から */
export function signContract(G) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done) throw new Error("契約更改は終わっている");
  c.done = true;
  p.life.nextSalary = c.offer;
  return c;
}

/** 増額を求める（1回だけ）。通れば提示額が上がる。断られると信頼度が下がる */
export function askRaise(G, rng, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done || c.asked) throw new Error("増額は求められない");
  const A = cfg.contract.ask;
  c.asked = true;
  const chance = clamp((c.score - cfg.contract.raiseCenter) / 70, A.chanceMin, A.chanceMax);
  if (rng.chance(chance)) {
    c.offer = p.ikusei ? Math.min(cfg.ikusei.maxSalary, Math.round((c.offer * (1 + A.extra)) / 10) * 10) : Math.round((c.offer * (1 + A.extra)) / 10) * 10;
    c.raised = true;
    return { ok: true, offer: c.offer };
  }
  p.life.trust = clamp(p.life.trust + A.failTrust, cfg.trust.min, cfg.trust.max);
  return { ok: false, offer: c.offer };
}

/** 保留（翌週に再交渉。2回まで） */
export function holdContract(G, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done || c.holds >= cfg.contract.holdMax) throw new Error("これ以上は保留できない");
  c.holds++;
  c.holdWeek = G.week;
  return c;
}

/**
 * 投手：来季は先発をやりたいか、中継ぎで勝負したいかを伝える（契約更改のあいだ。何度でも変えられる）
 * @param wish "sp"（先発）/ "rp"（中継ぎ）/ null（監督に任せる）
 */
export function setRoleWish(G, wish) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (p.role !== "p") throw new Error("投手だけが希望を出せる");
  if (!c || c.done) throw new Error("契約更改のときに伝える");
  if (wish !== "sp" && wish !== "rp" && wish !== null) throw new Error("希望は先発か中継ぎ");
  p.life.roleWish = wish;
  c.roleWish = wish;
  return wish;
}

/** 交渉できる状態か（12月で、まだ決まっていない。保留した週はもう交渉しない） */
export function contractPending(G) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  return !!(c && !c.done && c.year === G.L.year && c.holdWeek !== G.week);
}

/** 年の終わり：決まっていなければサインし、新しい年俸に切り替える */
export function closeContract(p) {
  const c = p.life.contract;
  const out = [];
  if (c && !c.done) { c.done = true; p.life.nextSalary = c.offer; out.push({ type: "contract", text: `契約更改：期限までに答えず、提示額の${c.offer.toLocaleString("ja-JP")}万円でサイン` }); }
  if (p.life.nextSalary) {
    const before = p.life.salary;
    p.life.salary = p.life.nextSalary;
    p.life.nextSalary = null;
    if (c) out.push({ type: "contract", text: `来季の年俸は${p.life.salary.toLocaleString("ja-JP")}万円（${p.life.salary >= before ? "+" : ""}${Math.round(((p.life.salary - before) / before) * 100)}%）` });
  }
  p.life.contract = null;
  return out;
}
