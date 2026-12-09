// 生活とお金（第2弾 2d）：住まい・専属スタッフ・特注の道具・車、ファン数とイメージ。DOM は使わない。
// 数値は config の life。効き目は小さめ（野球7：生活3）
import { CONFIG, weeksPerYear } from "../config.js";
import { weekInfo } from "../calendar.js";
import { overall } from "../league/player.js";
import { heroKeys, abilityLabel } from "./abilities.js";
import { teachFrom, eventRaise } from "./events.js";
import { isCaptain } from "./captain.js";
import { ensureIntl } from "./intl.js";
import { ensureItems } from "./items.js";
import { ensureExp } from "./upgrade.js";
import { ensureInterview } from "./interview.js";
import { addAlbum } from "./album.js";
import { ensureTeamEvents } from "./teamEvents.js";
import { familyName } from "../names.js";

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
  if (!life.mates || typeof life.mates !== "object") life.mates = {};
  ensureItems(p);
  if (life.multiYear === undefined) life.multiYear = null;
  if (!life.encounters || typeof life.encounters !== "object") life.encounters = {};
  if (life.encounterPending === undefined) life.encounterPending = null;
  ensureExp(p); // フェーズ1：経験点・かけら（古いセーブは0から）
  ensureIntl(p);
  if (!life.practiceLog || typeof life.practiceLog !== "object") {
    const s = life.slotLog;
    life.practiceLog = s && typeof s === "object"
      ? { count: s.spins || 0, great: (s.gold || 0) + (s.rainbow || 0), insight: 0, teach: 0 }
      : { count: 0, great: 0, insight: 0, teach: 0 };
    if ("slotLog" in life) delete life.slotLog;
  } else {
    if (life.practiceLog.count == null) life.practiceLog.count = 0;
    if (life.practiceLog.great == null) life.practiceLog.great = 0;
    if (life.practiceLog.insight == null) life.practiceLog.insight = 0;
    if (life.practiceLog.teach == null) life.practiceLog.teach = 0;
  }
  ensureInterview(p);
  ensureTeamEvents(p);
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
/** 当たりやすさの上乗せ（特注の道具） */
export function gearBonus(p, cfg = CONFIG) {
  const G = cfg.life.gear;
  const n = (p.life.gear || []).length;
  return n * (G.luckEach ?? G.slotEach ?? 0) + (n >= gearItems(p, cfg).length ? G.setBonus : 0);
}

// ---------------------------------------------------------------- ファン数・イメージ

/** ファンを増やす（イメージで増え方が変わる。減らすときはそのまま）。越えた節目を返す */
export function addFans(p, n, cfg = CONFIG) {
  const life = p.life;
  const before = life.fans;
  const capMul = n > 0 && isCaptain(p) ? (cfg.captain?.fansMul ?? 1.1) : 1;
  const m = n > 0 ? (0.5 + life.image / 120) * capMul : 1;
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
export function moveHome(p, id, cfg = CONFIG, meta = {}) {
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
    const houseMap = { house1: "house", house2: "mansion", house3: "estate" };
    const yr = Number.isFinite(meta.year) ? meta.year : 1;
    const wk = Number.isFinite(meta.week) ? meta.week : 0;
    if (Number.isFinite(meta.year)) p.life.homeBoughtYear = meta.year;
    addAlbum(p, {
      year: yr,
      age: p.age,
      week: wk,
      kind: "buyHome",
      title: `${familyName(p.name)}、${to.name}を購入！`,
      text: `${to.name}を手に入れ、野球に打ち込む理想の暮らしを整えた。`,
      scene: `house:${houseMap[id] || "house"}`,
    }, cfg);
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
  return `${name}を作った。${full ? "3つそろった！ 練習の成果と大成功が出やすくなる" : "練習の成果と大成功が少し出やすくなる"}`;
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
  if (p.life.spouse) { const F = cfg.life.family; out.push({ text: "家族の生活費", perMonth: F.livingPerMonth + F.perChildMonth * (p.life.children || []).length }); }
  return out;
}

// ---------------------------------------------------------------- L2 オフの自主トレの行き先

export const campDef = (id, cfg = CONFIG) => cfg.life.camp.places.find((x) => x.id === id);

/** 今年の自主トレ（年が明けた最初の2週）に効いている行き先 */
function activeCamp(p, week, cfg) {
  const c = p.life.camp;
  if (!c || weekInfo(week, cfg).phase.id !== "selfTraining") return null;
  return campDef(c.id, cfg) || null;
}
/** 自主トレの練習の伸びの倍率 */
export const campGrowthMul = (p, week, cfg = CONFIG) => (activeCamp(p, week, cfg) || {}).growthMul || 1;
/** 自主トレ中のケガのしやすさ */
export const campInjuryMul = (p, week, cfg = CONFIG) => (activeCamp(p, week, cfg) || {}).injuryMul || 1;

/**
 * 秋季キャンプの終わり：行き先を選べるようにする。信頼度か評価点が高い年は、リーグの大物（同じ役割・ほかの球団）から誘いが来る
 * @returns できごと
 */
export function openCampChoice(G, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId], life = p.life;
  const I = cfg.life.camp.invite;
  const score = life.contract && life.contract.year === L.year ? life.contract.score : 0;
  let star = null;
  if (life.trust >= I.minTrust || score >= I.minScore) {
    const role = p.role === "p" ? "p" : "f";
    const cand = L.teams.filter((T) => T.id !== p.teamId).flatMap((T) => T.players.map((id) => L.players[id])).filter((x) => x && !x.hero && (x.role === "p" ? "p" : "f") === role && x.age >= I.minAge);
    cand.sort((a, b) => overall(b) - overall(a));
    if (cand.length) star = { id: cand[0].id, name: cand[0].name, teamId: cand[0].teamId };
  }
  life.campChoice = { year: L.year, star };
  life.camp = null;
  const news = [{ type: "camp", text: "オフの自主トレの行き先を決める時期だ（ホームの「自主トレ先」から）" }];
  if (star) news.push({ type: "camp", text: `${star.name}から「1月の自主トレ、一緒にやらないか」と誘われた` });
  return news;
}

/** 選べる行き先 [{ place, ok, reason }] */
export function campOptions(p, cfg = CONFIG) {
  const ch = p.life.campChoice;
  return cfg.life.camp.places.map((x) => {
    let reason = null;
    if (!ch) reason = "今は選べない";
    else if (x.star && !ch.star) reason = "誘いが来ていない";
    else if (p.life.money < x.price) reason = "お金が足りない";
    return { place: x, ok: !reason, reason };
  });
}

/** 行き先を決める（その場で払う）。海外の施設は伸ばしたい能力 key を選ぶ */
export function chooseCamp(p, id, key, cfg = CONFIG) {
  const o = campOptions(p, cfg).find((x) => x.place.id === id);
  if (!o) throw new Error("その行き先はない");
  if (!o.ok) throw new Error(o.reason);
  const x = o.place;
  if (x.keyGain && !heroKeys(p, cfg).includes(key)) throw new Error("伸ばしたい能力を選んでください");
  p.life.money -= x.price;
  p.life.camp = { id, key: x.keyGain ? key : null, star: x.star ? p.life.campChoice.star : null };
  p.life.campChoice = null;
  if (x.star) return `${p.life.camp.star.name}との合同自主トレに決めた`;
  return `1月の自主トレは「${x.name}」に決めた`;
}

/** 年の終わり：決めていなければ地元で */
export function settleCamp(p, cfg = CONFIG) {
  if (p.life.campChoice && !p.life.camp) p.life.camp = { id: "home", key: null, star: null };
  p.life.campChoice = null;
}

/** 自主トレの終わり：海外の施設の上乗せ・大物の教え。返り値はできごと */
export function finishCamp(G, rng, cfg = CONFIG) {
  const p = G.L.players[G.heroId], life = p.life;
  const c = life.camp;
  life.camp = null;
  if (!c) return [];
  const x = campDef(c.id, cfg);
  const news = [];
  if (x.keyGain && c.key) {
    const g = eventRaise(p, c.key, rng.int(x.keyGain[0], x.keyGain[1]), cfg);
    news.push({ type: "camp", text: g > 0 ? `海外の最新施設での自主トレの成果：${abilityLabel(c.key, cfg)} +${Math.round(g * 10) / 10}` : "海外の最新施設で刺激を受けた（これ以上は伸びなかった）" });
  }
  if (x.star && c.star) {
    const m = G.L.players[c.star.id];
    if (x.motivation) life.motivation = clamp(life.motivation + x.motivation, cfg.motivation.min, cfg.motivation.max);
    if (m && rng.chance(x.lessonChance)) for (const t of teachFrom(p, m, rng, `合同自主トレ・${c.star.name}の教え`, cfg)) news.push({ type: "lesson", text: t });
    else news.push({ type: "camp", text: `${c.star.name}との合同自主トレで大いに刺激を受けた（やる気が上がった）` });
  }
  return news;
}

// ---------------------------------------------------------------- L2 寄付・野球教室・社会貢献賞

function giving(p) {
  if (!p.life.giving) p.life.giving = { donated: 0, clinics: 0, total: 0 };
  return p.life.giving;
}

/** 寄付する（金額は config の donate から） */
export function donate(p, amount, cfg = CONFIG) {
  const d = cfg.life.donate.find((x) => x.amount === amount);
  if (!d) throw new Error("その金額は選べない");
  if (p.life.money < amount) throw new Error("お金が足りない");
  p.life.money -= amount;
  const g = giving(p);
  g.donated += amount;
  g.total += amount;
  addImage(p, d.image, cfg);
  const ms = addFans(p, d.fans, cfg);
  return [`${amount >= 10000 ? `${amount / 10000}億円` : `${amount}万円`}を寄付した。ファンとイメージが上がった`, ...ms.map((x) => `ファンが${fansText(x)}を超えた！`)].join("\n");
}

/** 野球教室を開いた週（week.js から） */
export function holdClinic(p, cfg = CONFIG) {
  const C = cfg.life.clinic;
  giving(p).clinics++;
  addImage(p, C.image, cfg);
  return milestoneNews(addFans(p, C.fans, cfg));
}

/** 野球教室ができる週か（オフか、二軍・育成で公式戦の時期） */
export function clinicOk(p, week, cfg = CONFIG) {
  const info = weekInfo(week, cfg);
  if (info.phase.id === "offseason") return true;
  const inSeason = info.games === "league" || info.games === "interleague";
  return inSeason && (p.life.status === "farm" || p.life.status === "ikusei");
}

/** 社会貢献の点（その年の寄付と野球教室） */
export function socialPoints(p, cfg = CONFIG) {
  const g = giving(p), A = cfg.life.socialAward;
  return g.donated / A.perPoint + g.clinics;
}

/** 年の終わり：社会貢献賞の判定（その年の分はここで0に戻す）。返り値はできごと */
export function socialAward(p, year, cfg = CONFIG) {
  const A = cfg.life.socialAward;
  const won = socialPoints(p, cfg) >= A.need;
  const g = giving(p);
  g.donated = 0;
  g.clinics = 0;
  if (!won) return [];
  p.titles.push({ year, name: "社会貢献賞" });
  addImage(p, A.image, cfg);
  addFans(p, A.fans, cfg);
  return [{ type: "title", text: "社会貢献賞を受賞！ 寄付や野球教室が認められた" }];
}
