// 契約更改（12月のオフ）：その年の評価点から年俸の提示額を決め、3択で交渉する
// 金額はすべてゲーム内の設定（実在のルールには合わせない）
import { CONFIG } from "../config.js";
import { phaseWeek } from "../calendar.js";
import { clamp } from "../league/player.js";
import { ops, era } from "../league/stats.js";
import { fansScore, fansText, addImage } from "./life.js";
import { goalsCleared } from "./goals.js";
import { intlPlacementLabel } from "./intl.js";
import { contractIssue } from "../newspaper.js";
import { checkAchievements } from "./achievements.js";

/**
 * その年の評価点（0〜100）と内訳
 * @param season その年の一軍成績（p.history の最後の s）
 */
export function evaluate(p, L, season, cfg = CONFIG, farm = null, season2 = null, farm2 = null) {
  const S = cfg.contract.score;
  const parts = [];
  const add = (text, value) => { if (value) parts.push({ text, value: Math.round(value * 10) / 10 }); };
  if (p.role === "p") pitchParts(add, season, farm, S.pitch);
  else batParts(add, season, farm, S);
  if (p.twoWay) {
    const histRec = p.history?.find((x) => x.year === L.year);
    const s2 = season2 ?? histRec?.s2 ?? p.twoWayStats?.s ?? null;
    const f2 = farm2 ?? histRec?.fs2 ?? p.twoWayStats?.fs ?? null;
    const subActive = p.role === "p" ? (s2 && s2.pa > 0) : (s2 && s2.g > 0);
    const subFarm = !!(f2 && f2.g > 0);
    if (subActive || subFarm) {
      const subParts = [];
      const addSub = (text, value) => { if (value) subParts.push({ text, value: Math.round(value * 10) / 10 }); };
      if (p.role === "p") batParts(addSub, s2, f2, S);
      else pitchParts(addSub, s2, f2, S.pitch);
      const subTotal = subParts.reduce((a, b) => a + b.value, 0);
      if (subTotal > 0) parts.push(...subParts);
    }
  }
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

const round10 = (v) => Math.round(v / 10) * 10;

/** 増額が通ったときの新しい年俸（10万円単位・育成上限つき） */
function applyRaiseAmount(offer, value, ikusei, cfg = CONFIG) {
  const A = cfg.contract.ask;
  const extra = offer >= value ? offer * A.minExtra : Math.max(offer * A.minExtra, (value - offer) * A.gapShare);
  let next = round10(offer + extra);
  if (ikusei) next = Math.min(cfg.ikusei.maxSalary, next);
  return next;
}

/** 複数年契約の選択肢（選べないときは空配列） */
export function multiYearOptions(p, c, cfg = CONFIG) {
  const M = cfg.contract.multi;
  if (!M || !p || p.ikusei || !c || c.locked || c.done) return [];
  if (c.score < M.minScore) return [];
  const val = c.value ?? offerFor(c.before, c.score, p.ikusei, cfg).value;
  return [2, 3].filter((y) => M[y] != null).map((years) => {
    const rate = M[years];
    const salary = Math.max(cfg.minSalary, round10(val * rate));
    return { years, rate, salary, total: salary * years };
  });
}

/** 契約更改が始まる週の番号 */
export function contractStartWeek(cfg = CONFIG) {
  const C = cfg.contract;
  return C.phase ? phaseWeek(C.phase, C.weekInPhase ?? 0, cfg) : C.week;
}

/** 契約更改を始める（オフの最初の週の前に呼ぶ） */
export function openContract(G, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId];
  const last = p.history && p.history.length ? p.history[p.history.length - 1] : null;
  const season = last && last.year === L.year ? last.s : null;
  const farm = last && last.year === L.year ? last.fs : null;
  const season2 = last && last.year === L.year ? (last.s2 || null) : null;
  const farm2 = last && last.year === L.year ? (last.fs2 || null) : null;
  const ev = evaluate(p, L, season, cfg, farm, season2, farm2);
  const o = offerFor(p.life.salary, ev.score, p.ikusei, cfg);
  const my = p.life.multiYear;
  if (my && my.left > 1) {
    p.life.contract = {
      year: L.year,
      score: ev.score,
      parts: ev.parts,
      before: p.life.salary,
      offer: my.salary,
      rate: 0,
      value: o.value,
      holds: 0,
      asked: false,
      done: false,
      locked: true,
      multiYear: { years: my.years, left: my.left - 1, salary: my.salary, signedYear: my.signedYear },
    };
    return p.life.contract;
  }
  const multiExpired = !!(my && my.left <= 1);
  if (multiExpired) p.life.multiYear = null;
  p.life.contract = {
    year: L.year,
    score: ev.score,
    parts: ev.parts,
    before: p.life.salary,
    offer: o.offer,
    rate: o.rate,
    value: o.value,
    holds: 0,
    asked: false,
    done: false,
    ...(multiExpired ? { multiExpired: true } : {}),
  };
  return p.life.contract;
}

/** 前の計算式のまま開いている交渉（目安の値がない）を、今の計算で出し直す。保留・増額の回数はそのまま */
export function refreshOldOffer(G, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done || c.locked || c.value != null) return false;
  const o = offerFor(c.before, c.score, p.ikusei, cfg);
  let offer = o.offer;
  if (c.raised) {
    if (c.raisedOffer != null) {
      offer = c.raisedOffer;
    } else {
      offer = applyRaiseAmount(o.offer, o.value, p.ikusei, cfg);
      c.raisedOffer = offer;
    }
  }
  Object.assign(c, { offer, rate: c.before ? offer / c.before - 1 : 0, value: o.value });
  return true;
}

function recordContractAchievements(G, c, cfg) {
  const achRes = checkAchievements(G, cfg, { year: G.L.year, week: G.week });
  if (!achRes.unlocked.length) return;
  G.log = G.log || [];
  for (const n of achRes.news) G.log.push({ year: G.L.year, week: G.week, ...n });
  if (G.log.length > 300) G.log.splice(0, G.log.length - 300);
  c.lastAchievements = achRes.unlocked.map((x) => ({
    id: x.def.id,
    icon: x.def.icon,
    name: x.def.name,
    cat: x.def.cat,
    rewardText: x.reward?.label || "",
  }));
}

/** その場でサイン（複数年契約は years=2 または 3）。新しい年俸は翌年から */
export function signContract(G, years = 1, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done) throw new Error("契約更改は終わっている");
  if (c.locked) {
    c.done = true;
    p.life.nextSalary = c.offer;
    recordContractAchievements(G, c, cfg);
    return c;
  }
  const y = Number(years) || 1;
  if (y === 1) {
    c.done = true;
    c.signedYears = 1;
    p.life.nextSalary = c.offer;
    p.life.multiYear = null;
    recordContractAchievements(G, c, cfg);
    return c;
  }
  const opt = multiYearOptions(p, c, cfg).find((x) => x.years === y);
  if (!opt) throw new Error("複数年契約は選べない");
  c.done = true;
  c.signedYears = y;
  c.offer = opt.salary;
  c.rate = c.before ? c.offer / c.before - 1 : 0;
  p.life.nextSalary = opt.salary;
  p.life.multiYear = { years: y, left: y, salary: opt.salary, signedYear: G.L.year };
  contractIssue(G, { kind: "multiSign", years: y, salary: opt.salary, total: opt.total, before: c.before });
  recordContractAchievements(G, c, cfg);
  return c;
}

/** 増額を求める（1回だけ）。提示額と目安の差で確率と上がり幅が決まる */
export function askRaise(G, rng, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done || c.locked || c.asked) throw new Error("増額は求められない");
  const A = cfg.contract.ask;
  const value = c.value ?? offerFor(c.before, c.score, p.ikusei, cfg).value;
  const before = c.offer;
  const over = before >= value;
  const gap = value > 0 ? (value - before) / value : 0;
  const chance = over ? A.overChance : clamp(A.base + gap * A.gapMul, A.chanceMin, A.chanceMax);
  c.asked = true;
  if (rng.chance(chance)) {
    const next = applyRaiseAmount(before, value, p.ikusei, cfg);
    c.offer = next;
    c.rate = c.before ? next / c.before - 1 : 0;
    c.raised = true;
    c.raisedOffer = next;
    const gain = next - before;
    c.lastReply = { kind: "ask", ok: true, before, offer: next, gain, trustDrop: 0, over };
    return { ok: true, offer: next, before, gain, trustDrop: 0, over, chance };
  }
  const drop = rng.chance(A.failTrustChance);
  const trustDrop = drop ? A.failTrust : 0;
  if (drop) p.life.trust = clamp(p.life.trust + A.failTrust, cfg.trust.min, cfg.trust.max);
  c.lastReply = { kind: "ask", ok: false, before, offer: c.offer, gain: 0, trustDrop, over };
  return { ok: false, offer: c.offer, before, gain: 0, trustDrop, over, chance };
}

/** 粘る（翌週に再交渉。2回まで） */
export function holdContract(G, rng = G?.rng, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const c = p.life.contract;
  if (!c || c.done || c.locked || c.holds >= cfg.contract.holdMax) throw new Error("これ以上は粘れない");
  const H = cfg.contract.hold;
  const idx = c.holds;
  const before = c.offer;
  const value = c.value ?? offerFor(c.before, c.score, p.ikusei, cfg).value;
  const over = before >= value;
  let next = before;
  if (!over) {
    const closeRate = H.close[idx] ?? H.close[H.close.length - 1];
    next = round10(before + (value - before) * closeRate);
    next = Math.min(value, next);
    if (p.ikusei) next = Math.min(cfg.ikusei.maxSalary, next);
    next = Math.max(before, next);
  }
  const closed = next - before;
  let pressChance = over ? H.overChance : (H.pressChance[idx] ?? H.pressChance[H.pressChance.length - 1]);
  if (!over && value > 0 && before < value * H.lowRatio) pressChance *= 0.5;
  const press = rng ? rng.chance(pressChance) : false;
  let pressImage = 0;
  let pressTrust = 0;
  if (press) {
    pressImage = H.pressImage[idx] ?? H.pressImage[H.pressImage.length - 1];
    pressTrust = H.pressTrust[idx] ?? H.pressTrust[H.pressTrust.length - 1];
    if (p.life.image == null) p.life.image = cfg.life.image.start;
    addImage(p, pressImage, cfg);
    p.life.trust = clamp(p.life.trust + pressTrust, cfg.trust.min, cfg.trust.max);
  }
  c.offer = next;
  c.rate = c.before ? next / c.before - 1 : 0;
  c.holds++;
  c.holdWeek = G.week;
  c.lastReply = { kind: "hold", before, offer: next, closed, press, pressImage, pressTrust, over, holds: c.holds };
  contractIssue(G, { kind: "hold", press, holds: c.holds, offer: next, before, closed, over });
  return { offer: next, before, closed, press, pressImage, pressTrust, over, holds: c.holds };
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
  if (c && c.locked) {
    if (!c.done) {
      c.done = true;
      p.life.nextSalary = c.offer;
    }
    if (p.life.nextSalary) {
      p.life.salary = p.life.nextSalary;
      p.life.nextSalary = null;
      out.push({ type: "contract", text: `複数年契約（残り${c.multiYear.left}年）：来季の年俸は${p.life.salary.toLocaleString("ja-JP")}万円（変更なし）` });
    }
    if (p.life.multiYear) {
      p.life.multiYear.left--;
      if (p.life.multiYear.left <= 0) p.life.multiYear = null;
    }
    p.life.contract = null;
    return out;
  }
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
