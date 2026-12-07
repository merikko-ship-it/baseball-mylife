import { CONFIG } from "../src/core/config.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, startWeek, beginGame, stepGame, nextGame, finishWeek, advanceWeek } from "../src/core/career.js";
import { heroKeys, becomeTwoWay, roleAbilityAvg, twoWayPitchMode, canTwoWayBat, twoWayBatTier } from "../src/core/hero/abilities.js";
import { abilityKeys } from "../src/core/league/player.js";
import { teamDepthChart, DH } from "../src/core/league/lineup.js";
import { teamPlayers, resetRosters, leaders, closeRegularSeason, qualifying } from "../src/core/league/season.js";
import { batStatsOf, pitStatsOf, ensureTwoWayStats } from "../src/core/league/stats.js";
import { availableActions, playWeek } from "../src/core/hero/week.js";
import { weeklyDilemma, pendingDilemma, answerDilemma, canOfferTwoWay } from "../src/core/hero/dilemmas.js";
import { weeklyTrust, reviewStatus, blankLine, blankPitchLine } from "../src/core/hero/trust.js";
import { evaluate } from "../src/core/hero/contract.js";
import { makeGoal, goalProgress } from "../src/core/hero/goals.js";
import { gameIssue } from "../src/core/newspaper.js";
import { heroCaps, upgradeHeroAbility } from "../src/core/hero/upgradeApply.js";
import { renderUpgradeScreen } from "../src/ui/screens/upgrade.js";
import { careerStatsOf, renderPlayerCardContent } from "../src/ui/peek.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const FIELDER = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1" };
const PITCHER = { role: "p", name: "佐藤 剛", hand: "右投左打", type: "fastball", draftClass: "col1" };

function setAllAb(p, val) {
  for (const k of heroKeys(p)) p.ab[k] = val;
}

export const tests = {
  "二刀流打診：条件を満たすと秋季キャンプ第1週に届き、満たさないと来ない": () => {
    const fall0 = phaseWeek("fallCamp", 0);
    const fall1 = phaseWeek("fallCamp", 1);
    const G = newCareer("tw-cond", FIELDER);
    const p = heroOf(G);

    // 1年目・能力不足・ベンチでは来ない
    G.L.year = 1;
    G.week = fall0;
    p.age = 24;
    p.life.status = "starter";
    setAllAb(p, 80);
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);

    // 2年目でも能力平均75未満・スタメン未満・31歳以上・第2週では来ない
    G.L.year = 2;
    setAllAb(p, 74);
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);
    setAllAb(p, 80);
    p.life.status = "bench";
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);
    p.life.status = "starter";
    p.age = 31;
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);
    p.age = 25;
    equal(canOfferTwoWay(G, weekInfo(fall1)), false);

    // 条件をすべて満たすと dilemmaCool > 0 でも秋季キャンプ第1週に届く
    p.life.dilemmaCool = 3;
    ok(roleAbilityAvg(p) >= 75);
    equal(canOfferTwoWay(G, weekInfo(fall0)), true);
    const news = weeklyDilemma(G, weekInfo(fall0));
    ok(news.some((n) => n.text.includes("二刀流")), "二刀流の打診ニュースが出ない");
    equal(pendingDilemma(p).kind, "twoWay");

    // 断っても翌年また条件を満たせば打診が来る
    const dec = answerDilemma(G, "decline");
    ok(dec[0].text.includes("断り"), "辞退文言がない");
    equal(!!p.twoWay, false);
    G.L.year = 3;
    ok(canOfferTwoWay(G, weekInfo(fall0)));
    weeklyDilemma(G, weekInfo(fall0));
    equal(pendingDilemma(p).kind, "twoWay");
  },

  "二刀流受諾：野手→投手／投手→野手で相手側能力が作られ、一度受けると戻らない": () => {
    const fall0 = phaseWeek("fallCamp", 0);
    // 野手 → 投手
    const Gf = newCareer("tw-f2p", FIELDER);
    const pf = heroOf(Gf);
    Gf.L.year = 2;
    Gf.week = fall0;
    pf.age = 24;
    pf.life.status = "starter";
    setAllAb(pf, 80);
    pf.ab.arm = 90;
    pf.ab.mental = 83;
    weeklyDilemma(Gf, weekInfo(fall0));
    const accF = answerDilemma(Gf, "accept");
    equal(pf.twoWay, true);
    equal(pf.ab.velocity, 54); // 90 * 0.6
    equal(pf.ab.control, 40);
    equal(pf.ab.stamina, 40);
    equal(pf.ab.breaking, 40);
    equal(pf.ab.mental, 83);
    equal(pf.pitches.length, 1);
    ok(accF[0].text.includes("二刀流への挑戦が始まった"), "開始メッセージがない");
    Gf.L.year = 3;
    equal(canOfferTwoWay(Gf, weekInfo(fall0)), false);

    // 投手 → 野手
    const Gp = newCareer("tw-p2f", PITCHER);
    const pp = heroOf(Gp);
    Gp.L.year = 2;
    pp.age = 24;
    pp.life.status = "core";
    for (const k of CONFIG.league.pitcherKeys) pp.ab[k] = 80;
    pp.ab.velocity = 110; // クランプ上限60確認
    pp.ab.mental = 77;
    const res = becomeTwoWay(pp, Rng.fromSeed("tw-p2f-rng"));
    equal(res.ok, true);
    equal(pp.twoWay, true);
    equal(pp.ab.contact, 40);
    equal(pp.ab.power, 40);
    equal(pp.ab.speed, 40);
    equal(pp.ab.fielding, 40);
    equal(pp.ab.arm, 60);
    equal(pp.ab.mental, 77);
    equal(pp.subPos, "外野手");
    equal(pp.pos, "投手");
  },

  "二刀流の能力・練習・能力強化・架空選手非影響・古いセーブ互換": () => {
    const G = newCareer("tw-act", FIELDER);
    const p = heroOf(G);
    becomeTwoWay(p, Rng.fromSeed("tw-act-rng"));

    // heroKeys は野手+投手の10項目を返し、架空選手は変わらない
    const keys = heroKeys(p);
    equal(keys.length, 10);
    ok(keys.includes("contact") && keys.includes("velocity") && keys.includes("breaking"), "両方の能力を含まない");
    const npcF = Object.values(G.L.players).find((x) => !x.hero && x.role === "f");
    const npcP = Object.values(G.L.players).find((x) => !x.hero && x.role === "p");
    equal(heroKeys(npcF).length, 6);
    equal(heroKeys(npcP).length, 5);
    equal(abilityKeys(npcF.role).length, 6);
    equal(abilityKeys(npcP.role).length, 5);

    // 野手・投手両方の練習メニューが選べる
    const av = availableActions(p, phaseWeek("seasonFirst", 0));
    const okIds = new Set(av.filter((x) => x.ok).map((x) => x.action.id));
    ok(okIds.has("batting") && okIds.has("pitching") && okIds.has("breakingBall") && okIds.has("newPitch"), "両方の練習が選べない");

    // 能力強化・練習・お守り画面表示が動作する
    p.life.childGiftBuffWeeks = 4;
    const rep = playWeek(p, G.rng, { week: phaseWeek("seasonFirst", 0), action: "breakingBall", games: 0 });
    ok((rep.exp?.brk || 0) > 0, "二刀流の投手練習で経験点が入らない");
    p.life.exp = { str: 500, agi: 500, brk: 500, tec: 500, mnt: 500 };
    const upRes = upgradeHeroAbility(p, "control");
    equal(upRes.ok, true);
    equal(p.ab.control, 41);

    const html = renderUpgradeScreen({ hero: p, caps: heroCaps(p), cfg: CONFIG, tab: "ab" });
    ok(html.includes("経験点3倍 残3週"), "お守りバフ表示がない");
    ok(html.includes("球速") && html.includes("ミート"), "能力強化画面に両方の能力が出ない");

    // 古いセーブ（twoWay / childGiftYear なし）をそのまま読み込んで動かせる
    const saved = JSON.parse(serialize(G));
    delete saved.L.players[saved.heroId].twoWay;
    delete saved.L.players[saved.heroId].twoWayStats;
    delete saved.L.players[saved.heroId].subPos;
    delete saved.L.players[saved.heroId].life.childGiftYear;
    const restored = deserialize(JSON.stringify(saved));
    const rp = heroOf(restored);
    equal(heroKeys(rp).length, 6);

    // 二刀流セーブで twoWayStats が欠損した古いセーブでも補完される
    const savedTw = JSON.parse(serialize(G));
    delete savedTw.L.players[savedTw.heroId].twoWayStats;
    const restoredTw = deserialize(JSON.stringify(savedTw));
    const rtw = heroOf(restoredTw);
    ok(rtw.twoWayStats && rtw.twoWayStats.s && "out" in rtw.twoWayStats.s, "twoWayStats が補完されない");
  },

  "二刀流の起用：野手→二刀流・投手→二刀流と一軍枠の保全": () => {
    const Gf = newCareer("tw-lineup-f", FIELDER);
    const pf = heroOf(Gf);
    pf.level = "active";
    pf.life.status = "starter";
    pf.life.playPos = pf.pos;
    becomeTwoWay(pf, Rng.fromSeed("tw-lf"));

    // 投手平均 < 50：ローテにも中継ぎにも入らない
    pf.ab.velocity = 45; pf.ab.control = 45; pf.ab.stamina = 45; pf.ab.breaking = 45;
    equal(twoWayPitchMode(pf), null);
    let dc = teamDepthChart(Gf.L, pf.teamId, { level: "active" });
    equal(dc.rotation.some((x) => x.id === pf.id), false);
    equal(dc.relievers.some((x) => x.id === pf.id), false);

    // 投手平均 50〜59：中継ぎのみ
    pf.ab.velocity = 55; pf.ab.control = 55; pf.ab.stamina = 55; pf.ab.breaking = 55;
    equal(twoWayPitchMode(pf), "rp");
    dc = teamDepthChart(Gf.L, pf.teamId, { level: "active" });
    equal(dc.rotation.some((x) => x.id === pf.id), false);
    equal(dc.relievers.some((x) => x.id === pf.id), true);

    // 投手平均 >= 60：starter ならローテ末尾、core なら先頭
    pf.ab.velocity = 70; pf.ab.control = 70; pf.ab.stamina = 70; pf.ab.breaking = 70;
    equal(twoWayPitchMode(pf), "sp");
    dc = teamDepthChart(Gf.L, pf.teamId, { level: "active" });
    equal(dc.rotation[dc.rotation.length - 1].id, pf.id);
    equal(dc.lineup.some((x) => x.p.id === pf.id), true);
    pf.life.status = "core";
    dc = teamDepthChart(Gf.L, pf.teamId, { level: "active" });
    equal(dc.rotation[0].id, pf.id);

    // 投手→二刀流：野手平均 < 60 なら打順に入らず、>= 60 なら外野または DH で入る
    const Gp = newCareer("tw-lineup-p", PITCHER);
    const pp = heroOf(Gp);
    pp.level = "active";
    pp.life.status = "starter";
    pp.life.pitchRole = "sp";
    becomeTwoWay(pp, Rng.fromSeed("tw-lp"));
    equal(canTwoWayBat(pp), false);
    dc = teamDepthChart(Gp.L, pp.teamId, { level: "active" });
    equal(dc.lineup.some((x) => x.p.id === pp.id), false);

    pp.ab.contact = 70; pp.ab.power = 70; pp.ab.speed = 70; pp.ab.arm = 70; pp.ab.fielding = 70;
    equal(canTwoWayBat(pp), true);
    dc = teamDepthChart(Gp.L, pp.teamId, { level: "active" });
    equal(dc.lineup.some((x) => x.p.id === pp.id), true);
    equal(dc.rotation.some((x) => x.id === pp.id), true);

    // resetRosters：一軍枠（野手・投手）が壊れない
    resetRosters(Gf.L);
    const activeF = teamPlayers(Gf.L, pf.teamId, "active").filter((x) => x.role === "f").length;
    const activeP = teamPlayers(Gf.L, pf.teamId, "active").filter((x) => x.role === "p").length;
    equal(activeF, CONFIG.league.roster.activeFielders);
    equal(activeP, CONFIG.league.roster.activePitchers);
  },

  "二刀流の試合出場・成績分離・実況モード・試合経験点": () => {
    const G = newCareer("tw-game", FIELDER);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "core";
    p.life.playPos = p.pos;
    p.life.trust = 85;
    for (const k of heroKeys(p)) p.ab[k] = 75;
    becomeTwoWay(p, Rng.fromSeed("tw-g-rng"));
    p.ab.velocity = 75; p.ab.control = 75; p.ab.stamina = 75; p.ab.breaking = 75;

    // 1試合目（先発予定日）を指示モードで進めると投打の両方で止まり、完走できる
    G.week = phaseWeek("seasonFirst", 0);
    startWeek(G, { action: "rest" });
    ok(beginGame(G, { interactive: true }));
    let sawPitch = false, sawBat = false, ev;
    while ((ev = stepGame(G, ev?.type === "pull" ? { stay: false } : ev?.type === "pa" ? (ev.info.pitching ? (ev.info.pinch ? { pinch: { force: "K", contact: 0, power: 0, log: [] } } : { plan: { mix: null, loc: null, approach: null } }) : { pitch: null, loc: null, style: null, tactic: null }) : null)).type !== "end") {
      if (ev.type === "pa") {
        if (ev.info.pitching) sawPitch = true;
        else sawBat = true;
      }
    }
    ok(sawPitch && sawBat, "先発日の実況・指示モードで投打両方で止まらない");
    ok((ev.out.heroLine?.pa || 0) > 0, "先発日に打席に立っていない");
    ok((ev.out.heroSubLine?.g || 0) > 0, "先発日に登板していない");
    const dhSlot = ev.out.result && G.ws.games[0];
    ok(!!dhSlot, "試合結果が記録されている");

    // 翌試合（先発翌日）は野手出場も休養になる
    const g2 = nextGame(G);
    equal(g2.heroLine.pa, 0);
    equal(g2.heroSubLine.g, 0);

    // 残りの試合を進めて週を終える：打者・投手の両方の成績が分かれて残り、試合経験点も両方入る
    const sum = finishWeek(G);
    ok(p.s.pa > 0 && p.s.g > 0, "打撃成績が貯まっていない");
    const ps = pitStatsOf(p, "s");
    ok(ps && ps.g === 1 && ps.gs === 1 && ps.out > 0, "投手成績が分かれて貯まっていない");
    equal("out" in p.s, false);
    equal("pa" in ps, false);
    const brkTotal = (sum.rep.gameExp?.brk || 0) + (p.life.expCarry?.brk || 0);
    const agiTotal = (sum.rep.gameExp?.agi || 0) + (p.life.expCarry?.agi || 0);
    ok(brkTotal > 0 && agiTotal > 0, "二刀流の試合経験点が投打両方に入っていない");
  },

  "二刀流のタイトル・履歴・年俸・信頼・目標・新聞・選手名鑑": () => {
    const G = newCareer("tw-awards", FIELDER);
    const p = heroOf(G);
    p.level = "active";
    p.life.status = "core";
    p.life.playPos = p.pos;
    becomeTwoWay(p, Rng.fromSeed("tw-aw"));
    for (const k of heroKeys(p)) p.ab[k] = 80;
    ensureTwoWayStats(p);

    // 規定打席・規定投球回を満たすシーズン成績をセット
    G.L.day = 143;
    const q = qualifying(G.L);
    p.s.g = 130; p.s.pa = q.pa + 50; p.s.ab = q.pa; p.s.h = Math.round(q.pa * 0.42); p.s.hr = 55; p.s.rbi = 130; p.s.bb = 50;
    p.s.pos[p.pos] = 100; p.s.pos[DH] = 20;
    const ps = pitStatsOf(p, "s");
    ps.g = 24; ps.gs = 24; ps.out = q.out + 30; ps.w = 22; ps.l = 1; ps.er = 10; ps.r = 10; ps.so = 240;

    // リーダーズに打撃・投手の両方で載る
    const lgId = CONFIG.teams[p.teamId].league;
    ok(leaders(G.L, lgId, "avg", 5).some((x) => x.p.id === p.id), "打率ランキングに二刀流が載らない");
    ok(leaders(G.L, lgId, "era", 5).some((x) => x.p.id === p.id), "防御率ランキングに二刀流が載らない");

    // タイトル・年度別履歴・通算成績
    closeRegularSeason(G.L);
    const titles = p.titles.map((t) => t.name);
    ok(titles.includes("首位打者") && titles.includes("最優秀防御率") && titles.includes("最優秀投手賞"), "二刀流が投打両方のタイトルを取れない");
    ok(p.history.length === 1 && p.history[0].s2 && p.history[0].s2.w === 22, "年度別履歴に s2 が残らない");

    // 年俸評価：投打両方の働きが評価点に入る
    const evBoth = evaluate(p, G.L, p.history[0].s, CONFIG, p.history[0].fs, p.history[0].s2, p.history[0].fs2);
    const evBatOnly = evaluate(p, G.L, p.history[0].s, CONFIG, p.history[0].fs, blankPitchLine(), null);
    ok(evBoth.score > evBatOnly.score, "二刀流の投手成績が年俸評価点に加算されていない");

    // 信頼・昇降格：打撃不振でも投手好調なら降格しない
    p.life.trust = 65;
    p.life.status = "core";
    p.life.recent = Array.from({ length: 6 }, () => ({ year: G.L.year, week: 10, level: "active", ...blankLine(), pa: 20, ab: 20, h: 1 }));
    p.life.recent2 = Array.from({ length: 6 }, () => ({ year: G.L.year, week: 10, level: "active", ...blankPitchLine(), g: 1, gs: 1, out: 21, er: 1, r: 1, w: 1 }));
    const perfBadBat = { active: { ...blankLine(), pa: 20, ab: 20, h: 1 }, farm: blankLine(), ex: blankLine(), post: blankLine() };
    const perfGoodPit = { active: { ...blankPitchLine(), g: 1, gs: 1, out: 21, er: 1, r: 1, w: 1 }, farm: blankPitchLine(), ex: blankPitchLine(), post: blankPitchLine() };
    const stRes = reviewStatus(G.L, p, { week: 20, info: weekInfo(20), perf: perfBadBat, perf2: perfGoodPit, inSeason: true });
    equal(stRes, null);
    const tr = weeklyTrust(p, perfBadBat, { action: "rest", forcedRest: false, games: 6 }, weekInfo(20), CONFIG, G.L, perfGoodPit);
    ok(tr.reasons.some((r) => r.text.includes("一軍の投球")), "weeklyTrust に副役割の成績が入っていない");

    // 監督の課題：二刀流複合課題
    const goal = makeGoal(p);
    equal(goal.kind, "twoWay");
    ok(goal.text.includes("または"), "二刀流課題の文言が正しくない");

    // 新聞：勝ち投手＋本塁打で二刀流見出し
    const oppId = (p.teamId + 1) % CONFIG.teams.length;
    const issue = gameIssue(G, {
      result: { home: p.teamId, away: oppId, homeScore: 4, awayScore: 1, innings: 9 },
      heroLine: { ...blankLine(), pa: 4, ab: 4, h: 2, hr: 1, rbi: 2, games: 1 },
      heroSubLine: { ...blankPitchLine(), g: 1, gs: 1, w: 1, out: 21, er: 1, r: 1, h: 4, so: 8, games: 1 },
      facts: { pitched: true, milestones: [] },
    });
    ok(issue && (issue.head.includes("投") || issue.head.includes("勝")), "二刀流の活躍見出しが出ていない");
    ok(!issue.head.includes("大谷") && !issue.head.includes("スロット") && !issue.head.includes("虹"), "禁止語が含まれている");

    // peek.js の通算成績取得（オフ移行後は p.c と一致）
    equal(careerStatsOf(G.L, p, "f").h, p.c.h);
    equal(careerStatsOf(G.L, p, "p").w, pitStatsOf(p, "c").w);
  },

  "投手→二刀流の野手としての起用：野手能力の平均で代打・スタメン・主力に分かれ、投手の信頼の段階より上にはならない": () => {
    const G = newCareer("tw-tier", PITCHER);
    const p = heroOf(G);
    becomeTwoWay(p, G.rng, CONFIG);
    const setBat = (v) => { for (const k of ["contact", "power", "speed", "arm", "fielding"]) p.ab[k] = v; };
    p.life.status = "core";
    setBat(55); equal(twoWayBatTier(p, CONFIG), null);
    setBat(64); equal(twoWayBatTier(p, CONFIG), "bench");
    setBat(73); equal(twoWayBatTier(p, CONFIG), "starter");
    setBat(80); equal(twoWayBatTier(p, CONFIG), "core");
    p.life.status = "starter";
    equal(twoWayBatTier(p, CONFIG), "starter");
    p.life.status = "bench";
    equal(twoWayBatTier(p, CONFIG), "bench");
  },
};
