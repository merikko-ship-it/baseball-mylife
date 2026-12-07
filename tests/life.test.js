import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { evaluate } from "../src/core/hero/contract.js";
import { serialize, deserialize } from "../src/core/save.js";
import { campOptions, chooseCamp, campGrowthMul, donate, socialPoints, clinicOk, moveHome, canMove, hireStaff, dismissStaff, buyGear, buyCar, gearBonus, restMul, lifeInjuryMul, staffCostNow, staffDef, ensureLife } from "../src/core/hero/life.js";
import { availableActions } from "../src/core/hero/week.js";
import { ok, equal } from "./assert.js";

const toWeek = (G, w) => { while (G.week !== w) advanceWeek(G, { action: "rest" }); };

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };

export const tests = {
  "生活：新しい主人公は寮・ファン・イメージを持つ。古いセーブにも入る": () => {
    const G = newCareer("life-new", HERO);
    const p = heroOf(G);
    equal(p.life.home, "dorm");
    equal(p.life.fans, CONFIG.life.fans.start);
    equal(p.life.image, CONFIG.life.image.start);
    delete p.life.fans; delete p.life.home; delete p.life.staff; delete p.life.gear; delete p.life.cars; delete p.life.image;
    const q = heroOf(deserialize(serialize(G)));
    equal(q.life.home, "dorm");
    equal(q.life.fans, CONFIG.life.fans.start);
    ok(Array.isArray(q.life.cars), "車の一覧がない");
  },

  "住まい：お金が足りないと移れない。マンションは家賃が毎月出て、休養がよく効く": () => {
    const G = newCareer("life-home", HERO);
    const p = heroOf(G);
    p.life.money = 50;
    equal(canMove(p, "mansion").ok, false);
    p.life.money = 1000;
    moveHome(p, "mansion");
    equal(p.life.home, "mansion");
    ok(p.life.money === 1000 - 90, `引っ越し代 ${1000 - p.life.money}`);
    ok(restMul(p) > 1, "休養の効き目が上がっていない");
    let rent = 0;
    for (let i = 0; i < 6; i++) rent += advanceWeek(G, { action: "rest" }).money.filter((x) => x.text.includes("家賃")).length;
    ok(rent >= 1, "家賃が出ていない");
  },

  "住まい：家を買うとファンが増え、別の家に移ると6割戻る": () => {
    const G = newCareer("life-house", HERO);
    const p = heroOf(G);
    p.life.money = 50000;
    const f0 = p.life.fans;
    moveHome(p, "house1");
    ok(p.life.fans > f0, "ファンが増えていない");
    equal(p.life.money, 40000);
    moveHome(p, "house2");
    equal(p.life.money, 40000 - 30000 + 6000);
  },

  "住まい：家賃が払えないと寮に戻る": () => {
    const G = newCareer("life-rent", HERO);
    const p = heroOf(G);
    p.life.money = 2000;
    moveHome(p, "luxury");
    p.life.money = -500;
    let back = false;
    for (let i = 0; i < 6 && !back; i++) back = advanceWeek(G, { action: "rest" }).news.some((n) => n.text.includes("寮に戻った"));
    ok(back, "寮に戻っていない");
    equal(p.life.home, "dorm");
  },

  "専属スタッフ：途中で雇うと残りの分だけ。栄養士でケガがしにくく、年のはじめに1年分を払う": () => {
    const G = newCareer("life-staff", HERO);
    const p = heroOf(G);
    p.life.money = 5000;
    for (let i = 0; i < 3; i++) advanceWeek(G, { action: "rest" });
    p.life.money = 5000;
    const cost = staffCostNow(staffDef("nutrition"), G.week);
    ok(cost < staffDef("nutrition").perYear, "残りの分になっていない");
    hireStaff(p, "nutrition", G.week);
    equal(p.life.money, 5000 - cost);
    ok(lifeInjuryMul(p) < 1, "ケガの倍率が変わっていない");
    // 年の終わりに来年の1年分
    let s;
    while (G.week !== 0) s = advanceWeek(G, { action: "rest" });
    ok(s.yearEnd.news.some((n) => n.text.includes("栄養士") && n.text.includes("600万円")), "1年分が引かれていない");
    dismissStaff(p, "nutrition");
    equal(lifeInjuryMul(p), 1);
  },

  "専属スタッフ：お金が足りないと年の終わりに契約が切れる": () => {
    const G = newCareer("life-staff2", HERO);
    const p = heroOf(G);
    p.life.money = 3000;
    hireStaff(p, "trainer", G.week);
    let s = advanceWeek(G, { action: "rest" });
    while (G.week !== 0) { p.life.money = Math.min(p.life.money, 100); s = advanceWeek(G, { action: "rest" }); }
    ok(s.yearEnd.news.some((n) => n.text.includes("契約が切れた")), "契約が切れていない");
    ok(!p.life.staff.trainer, "まだ契約している");
  },

  "道具：3つそろうと上乗せが増え、年の終わりでなくなる": () => {
    const G = newCareer("life-gear", HERO);
    const p = heroOf(G);
    p.life.money = 2000;
    buyGear(p, "bat");
    const one = gearBonus(p);
    buyGear(p, "glove"); buyGear(p, "spikes");
    ok(gearBonus(p) > one * 3, "3つそろえた上乗せがない");
    advanceWeek(G, { action: "rest" });
    while (G.week !== 0) advanceWeek(G, { action: "rest" });
    equal(gearBonus(p), 0);
  },

  "車：買うとファンとやる気が上がる。同じ車は2台買えない": () => {
    const G = newCareer("life-car", HERO);
    const p = heroOf(G);
    p.life.money = 1000;
    p.life.motivation = 50;
    const f0 = p.life.fans;
    buyCar(p, "compact");
    ok(p.life.fans > f0 && p.life.motivation > 50, "上がっていない");
    let threw = false;
    try { buyCar(p, "compact"); } catch { threw = true; }
    ok(threw, "2台買えた");
  },

  "ファン：試合に出ると増え、契約更改の評価に「人気」が入る": () => {
    const G = newCareer("life-fans", HERO);
    const p = heroOf(G);
    p.life.fans = 200000;
    const e = evaluate(p, G.L, null);
    ok(e.parts.some((x) => x.text.startsWith("人気")), "人気が評価にない");
    ok(e.parts.find((x) => x.text.startsWith("人気")).value <= CONFIG.life.contractFans.max, "上限を超えた");
    ensureLife(p);
  },

  "自主トレ：秋季キャンプの終わりに選べるようになり、海外の施設は年明けの自主トレの伸びが上がり、終わりに選んだ能力が伸びる": () => {
    const G = newCareer("life-camp", HERO);
    const p = heroOf(G);
    const campOpen = phaseWeek("fallCamp", -1);
    toWeek(G, campOpen);
    equal(campOptions(p)[0].ok, false);
    const s = advanceWeek(G, { action: "rest" });
    ok(s.news.some((n) => n.type === "camp"), "知らせがない");
    p.life.money = 5000;
    chooseCamp(p, "abroad", "contact");
    equal(p.life.money, 3500);
    toWeek(G, 0);
    ok(campGrowthMul(p, 0) > 1.2, "伸びの倍率が効いていない");
    const before = p.ab.contact;
    const selfWeeks = CONFIG.calendar.find((c) => c.id === "selfTraining").weeks;
    let s2 = null;
    for (let i = 0; i < selfWeeks; i++) s2 = advanceWeek(G, { action: "rest" });
    ok(s2.news.some((n) => n.text.includes("海外の最新施設")), "成果の知らせがない");
    ok(p.ab.contact > before, "能力が伸びていない");
    equal(p.life.camp, null);
    equal(campGrowthMul(p, selfWeeks), 1);
  },

  "自主トレ：決めないまま年を越すと地元で。大物の誘いがない年は合同自主トレを選べない": () => {
    const G = newCareer("life-camp2", HERO);
    const p = heroOf(G);
    p.life.trust = 0;
    toWeek(G, phaseWeek("fallCamp", -1) + 1);
    p.life.trust = 0;
    if (!p.life.campChoice.star) equal(campOptions(p).find((x) => x.place.id === "star").ok, false);
    toWeek(G, 0);
    equal(p.life.camp.id, "home");
  },

  "寄付と野球教室：ファンとイメージが上がり、合わせて5点で社会貢献賞": () => {
    const G = newCareer("life-give", HERO);
    const p = heroOf(G);
    p.life.money = 20000;
    const f0 = p.life.fans, i0 = p.life.image;
    donate(p, 1000);
    ok(p.life.fans > f0 && p.life.image > i0, "上がっていない");
    equal(socialPoints(p), 1);
    // 野球教室はオフだけ（二軍の公式戦の週も）
    ok(!availableActions(p, phaseWeek("springCamp", 0)).find((x) => x.action.id === "clinic").ok, "キャンプ中に選べた");
    const offLast3 = weeksPerYear() - 3;
    toWeek(G, offLast3);
    ok(clinicOk(p, offLast3), "オフに選べない");
    advanceWeek(G, { action: "clinic" });
    advanceWeek(G, { action: "clinic" });
    equal(socialPoints(p), 3);
    donate(p, 1000);
    const s = advanceWeek(G, { action: "clinic" }); // 最後の週：年の終わりに判定
    ok(s.yearEnd.news.some((n) => n.text.includes("社会貢献賞")), "社会貢献賞がない");
    ok(p.titles.some((t) => t.name === "社会貢献賞"), "タイトルにない");
    equal(socialPoints(p), 0);
  },
};
