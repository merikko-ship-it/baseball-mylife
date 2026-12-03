// 生活とお金（第2弾 2d）：住まい・専属スタッフ・特注の道具・車、ファン数とイメージ。DOM は使わない。
// 数値は config の life。効き目は小さめ（野球7：生活3）
import { CONFIG, weeksPerYear } from "../config.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const round10 = (v) => Math.round(v / 10) * 10;

/** 生活の数値がまだない主人公に、決まった値を入れる（新しい主人公・古いセーブ） */
export function ensureLife(p, cfg = CONFIG) {
  const life = p.life;
  if (!life) return p;
  const C = cfg.life;
  if (life.fans == null) life.fans = p.ikusei ? C.fans.startIkusei : C.fans.start;
  if (life.image == null) life.image = C.image.start;
  if (!life.home) life.home = "dorm";
  if (!life.staff) life.staff = {};
  if (!Array.isArray(life.gear)) life.gear = [];
  if (!Array.isArray(life.cars)) life.cars = [];
  return p;
}

export const homeDef = (id, cfg = CONFIG) => cfg.life.homes.find((x) => x.id === id) || cfg.life.homes[0];
export const staffDef = (id, cfg = CONFIG) => cfg.life.staff.find((x) => x.id === id);
export const carDef = (id, cfg = CONFIG) => cfg.life.cars.find((x) => x.id === id);
export const gearItems = (p, cfg = CONFIG) => cfg.life.gear.items[p.role === "p" ? "p" : "f"];

const home = (p, cfg) => homeDef(p.life.home || "dorm", cfg);
const hired = (p, cfg) => cfg.life.staff.filter((s) => p.life.staff && p.life.staff[s.id]);
const bestCar = (p, cfg) => (p.life.cars || []).map((id) => carDef(id, cfg)).filter(Boolean).sort((a, b) => b.price - a.price)[0] || null;

// ---------------------------------------------------------------- 効き目（week.js などから使う）

/** 休養で取れる疲れの倍率 */
export const restMul = (p, cfg = CONFIG) => 1 + (home(p, cfg).rest || 0);
/** 遊びに行ったときのやる気の上乗せ */
export const playBonus = (p, cfg = CONFIG) => (home(p, cfg).play || 0) + ((bestCar(p, cfg) || {}).play || 0);
/** やる気が高いときの下がる速さの倍率 */
export const keepMotivationMul = (p, cfg = CONFIG) => (home(p, cfg).keepMotivation ? cfg.life.keepMotivationMul : 1);
/** ケガの起こりやすさの倍率（栄養士） */
export const lifeInjuryMul = (p, cfg = CONFIG) => hired(p, cfg).reduce((m, s) => m * (s.injuryMul || 1), 1);
/** 練習の伸びの倍率（専属トレーナー） */
export const lifeGrowthMul = (p, cfg = CONFIG) => hired(p, cfg).reduce((m, s) => m * (s.growthMul || 1), 1);
/** 衰えの倍率（専属トレーナー） */
export const lifeDeclineMul = (p, cfg = CONFIG) => hired(p, cfg).reduce((m, s) => m * (s.declineMul || 1), 1);
/** ケガの週数の倍率（専属の治療師） */
export const lifeHealMul = (p, cfg = CONFIG) => hired(p, cfg).reduce((m, s) => m * (s.healMul || 1), 1);
/** 毎週の疲れの回復の上乗せ（専属の治療師） */
export const lifeRecovery = (p, cfg = CONFIG) => hired(p, cfg).reduce((m, s) => m + (s.recovery || 0), 0);
/** スロットの当たりやすさの上乗せ（特注の道具） */
export function gearBonus(p, cfg = CONFIG) {
  const G = cfg.life.gear;
  const n = (p.life.gear || []).length;
  return n * G.slotEach + (n >= gearItems(p, cfg).length ? G.setBonus : 0);
}

// ---------------------------------------------------------------- ファン数・イメージ

/** ファンを増やす（イメージで増え方が変わる。減らすときはそのまま）。越えた節目を返す */
export function addFans(p, n, cfg = CONFIG) {
  const life = p.life;
  const before = life.fans;
  const m = n > 0 ? 0.5 + life.image / 120 : 1;
  life.fans = Math.max(0, Math.round(before + n * m));
  return cfg.life.fans.milestones.filter((x) => before < x && life.fans >= x);
}

export function addImage(p, d, cfg = CONFIG) {
  const I = cfg.life.image;
  p.life.image = clamp(p.life.image + d, I.min, I.max);
}

export function fansText(n) {
  if (n >= 10000) return `${Math.floor(n / 1000) / 10}万人`;
  return `${n.toLocaleString("ja-JP")}人`;
}

const milestoneNews = (list) => list.map((x) => ({ type: "fans", text: `ファンが${fansText(x)}を超えた！` }));

/** 1週間のファンの増え方（出た試合の数から） */
export function weeklyFans(p, activeGames, farmGames, cfg = CONFIG) {
  const F = cfg.life.fans;
  return milestoneNews(addFans(p, activeGames * F.perGame + farmGames * F.perFarmGame, cfg));
}

/** 年の終わりのファンの増え方（その年の評価点から） */
export function yearEndFans(p, score, cfg = CONFIG) {
  if (!(score > 0)) return [];
  return milestoneNews(addFans(p, score * cfg.life.fans.perScore, cfg));
}

/** 契約更改の評価点に足す「人気」の点 */
export function fansScore(p, cfg = CONFIG) {
  const C = cfg.life.contractFans;
  return Math.min(C.max, ((p.life.fans || 0) / 100000) * C.perLakh);
}

// ---------------------------------------------------------------- 毎月・毎年のお金

/** 月の住まいの出費 [{ text, amount }] */
export function monthlyCosts(p, cfg = CONFIG) {
  const h = home(p, cfg);
  return h.rent ? [{ text: h.id === "dorm" ? "寮費" : `${h.name}の家賃`, amount: -h.rent }] : [];
}

/** 家賃を払えないとき（貯金がマイナス）は寮に戻る。戻ったらできごとを返す */
export function checkRent(p, cfg = CONFIG) {
  const h = home(p, cfg);
  if (p.life.money >= 0 || !h.rent || h.id === "dorm") return [];
  p.life.home = "dorm";
  return [{ type: "danger", text: `家賃が払えず、${h.name}を出て寮に戻った` }];
}

/** 年の終わり：専属スタッフの来年の1年分を払う。足りなければ契約が切れる。返り値 { money: [...], news: [...] } */
export function renewStaff(p, cfg = CONFIG) {
  const money = [], news = [];
  for (const s of hired(p, cfg)) {
    if (p.life.money >= s.perYear) {
      p.life.money -= s.perYear;
      money.push({ text: `${s.name}（1年分）`, amount: -s.perYear });
    } else {
      delete p.life.staff[s.id];
      news.push({ type: "danger", text: `お金が足りず、${s.name}との契約が切れた` });
    }
  }
  return { money, news };
}

/** 年の終わり：特注の道具はその年かぎり */
export function yearEndLife(p) {
  p.life.gear = [];
}

// ---------------------------------------------------------------- 買う・やめる（お金の画面から）

/** 途中で雇うときの、残りの週の分 */
export function staffCostNow(s, week, cfg = CONFIG) {
  const n = weeksPerYear(cfg);
  return Math.max(10, round10((s.perYear * (n - week)) / n));
}

/** 住まいを移るときにかかるお金（今の家を手放して戻る分は引いたもの）と、戻る分 */
export function moveCost(p, id, cfg = CONFIG) {
  const to = homeDef(id, cfg), from = home(p, cfg);
  const pay = to.price || to.move || 0;
  const back = from.price ? Math.round(from.price * cfg.life.sellRate) : 0;
  return { pay, back, net: pay - back };
}

/** その住まいに移れるか { ok, reason } */
export function canMove(p, id, cfg = CONFIG) {
  const to = homeDef(id, cfg);
  if (!to || to.id !== id) return { ok: false, reason: "その住まいはない" };
  if (p.life.home === id) return { ok: false, reason: "今の住まい" };
  const c = moveCost(p, id, cfg);
  // 家賃のところは、移るお金のほかに3か月分の家賃が払えること
  const need = c.net + (to.rent && to.id !== "dorm" ? to.rent * 3 : 0);
  if (p.life.money < need) return { ok: false, reason: "お金が足りない" };
  return { ok: true, reason: null };
}

/** 住まいを移る。できごとの文を返す */
export function moveHome(p, id, cfg = CONFIG) {
  const ok = canMove(p, id, cfg);
  if (!ok.ok) throw new Error(ok.reason);
  const from = home(p, cfg), to = homeDef(id, cfg);
  const c = moveCost(p, id, cfg);
  p.life.money -= c.net;
  p.life.home = id;
  const lines = [];
  if (c.back) lines.push(`${from.name}を手放した（${c.back}万円が戻った）`);
  if (to.price) {
    lines.push(`${to.name}を買った！`);
    const ms = addFans(p, to.fans || 0, cfg);
    if (to.fans) lines.push(`ファンが増えた（${fansText(p.life.fans)}）`);
    for (const x of ms) lines.push(`ファンが${fansText(x)}を超えた！`);
  } else lines.push(to.id === "dorm" ? "寮に戻った" : `${to.name}に引っ越した`);
  return lines.join("\n");
}

export function canHire(p, id, week, cfg = CONFIG) {
  const s = staffDef(id, cfg);
  if (!s) return { ok: false, reason: "そのスタッフはいない" };
  if (p.life.staff[id]) return { ok: false, reason: "契約中" };
  if (p.life.money < staffCostNow(s, week, cfg)) return { ok: false, reason: "お金が足りない" };
  return { ok: true, reason: null };
}

/** 専属スタッフを雇う（その年の残りの分を払う） */
export function hireStaff(p, id, week, cfg = CONFIG) {
  const ok = canHire(p, id, week, cfg);
  if (!ok.ok) throw new Error(ok.reason);
  const s = staffDef(id, cfg);
  p.life.money -= staffCostNow(s, week, cfg);
  p.life.staff[id] = true;
  return `${s.name}と契約した。来年の分からは、年の終わりに${s.perYear}万円ずつ払う`;
}

/** 専属スタッフとの契約をやめる（払った分は戻らない） */
export function dismissStaff(p, id, cfg = CONFIG) {
  const s = staffDef(id, cfg);
  if (!s || !p.life.staff[id]) throw new Error("契約していない");
  delete p.life.staff[id];
  return `${s.name}との契約をやめた`;
}

export function canBuyGear(p, item, cfg = CONFIG) {
  if (!gearItems(p, cfg).some(([id]) => id === item)) return { ok: false, reason: "その道具はない" };
  if (p.life.gear.includes(item)) return { ok: false, reason: "今年の分は作った" };
  if (p.life.money < cfg.life.gear.price) return { ok: false, reason: "お金が足りない" };
  return { ok: true, reason: null };
}

/** 特注の道具を作る（その年の終わりまで） */
export function buyGear(p, item, cfg = CONFIG) {
  const ok = canBuyGear(p, item, cfg);
  if (!ok.ok) throw new Error(ok.reason);
  p.life.money -= cfg.life.gear.price;
  p.life.gear.push(item);
  const name = gearItems(p, cfg).find(([id]) => id === item)[1];
  const full = p.life.gear.length >= gearItems(p, cfg).length;
  return `${name}を作った。${full ? "3つそろった！ スロットの当たりが出やすくなる" : "スロットの当たりが少し出やすくなる"}`;
}

export function canBuyCar(p, id, cfg = CONFIG) {
  const c = carDef(id, cfg);
  if (!c) return { ok: false, reason: "その車はない" };
  if (p.life.cars.includes(id)) return { ok: false, reason: "持っている" };
  if (p.life.money < c.price) return { ok: false, reason: "お金が足りない" };
  return { ok: true, reason: null };
}

/** 車を買う：ファンとやる気が上がる */
export function buyCar(p, id, cfg = CONFIG) {
  const ok = canBuyCar(p, id, cfg);
  if (!ok.ok) throw new Error(ok.reason);
  const c = carDef(id, cfg);
  p.life.money -= c.price;
  p.life.cars.push(id);
  p.life.motivation = clamp(p.life.motivation + c.motivation, cfg.motivation.min, cfg.motivation.max);
  const ms = addFans(p, c.fans, cfg);
  return [`${c.name}を買った！ やる気が上がった`, ...ms.map((x) => `ファンが${fansText(x)}を超えた！`)].join("\n");
}

/** 毎月の出費の一覧（お金の画面）。スタッフは年の分を12で割って見せる */
export function spendingList(p, cfg = CONFIG) {
  const out = [];
  const h = home(p, cfg);
  if (h.rent) out.push({ text: h.id === "dorm" ? "寮費" : `${h.name}の家賃`, perMonth: h.rent });
  for (const s of hired(p, cfg)) out.push({ text: s.name, perMonth: Math.round((s.perYear / 12) * 10) / 10 });
  return out;
}
