import { CONFIG } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { overall } from "../src/core/league/player.js";
import { teamPlayers } from "../src/core/league/season.js";
import { applyRosterPack, clearRosterPack } from "../src/core/roster.js";
import { toSaveObject, fromSaveObject } from "../src/core/save.js";
import { pendingTodo } from "../src/core/batch.js";
import { addFans } from "../src/core/hero/life.js";
import { weeklyTrust } from "../src/core/hero/trust.js";
import { answerDilemma } from "../src/core/hero/dilemmas.js";
import { issueList } from "../src/core/newspaper.js";
import { presidentOf, isBigContract } from "../src/core/hero/president.js";
import {
  isCaptain,
  teamCaptain,
  ensureTeamCaptain,
  ensureAllCaptains,
  pendingCaptainOffer,
  reviewSpringCampCaptains,
  answerCaptainOffer,
  expireCaptainOffer,
  checkCaptainLoseStreak,
} from "../src/core/hero/captain.js";
import { personSvg } from "../src/ui/people.js";
import { sceneViewHtml, pickWeekScene } from "../src/ui/scene.js";
import { renderItemSvg } from "../src/ui/svgBridge.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "架空 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };

function buildMinimalRealRoster() {
  const leagues = [
    { id: 0, name: "実在リーグA", short: "実A" },
    { id: 1, name: "実在リーグB", short: "実B" },
  ];
  const teams = CONFIG.teams.map((t) => ({
    id: t.id,
    league: t.league,
    city: `実在市${t.id}`,
    nickname: `実在軍${t.id}`,
    color: t.color,
    ink: t.ink,
    letter: t.letter,
  }));
  const players = [];
  const positions = ["捕手", "一塁手", "二塁手", "三塁手", "遊撃手", "左翼手", "中堅手", "右翼手"];
  for (let t = 0; t < 12; t++) {
    for (let i = 0; i < 14; i++) {
      players.push({
        name: `実在 野手${t}-${i}`,
        teamId: t,
        role: "f",
        pos: positions[i % positions.length],
        age: 24 + (i % 10),
        hand: "右投右打",
        level: i < 10 ? "active" : "farm",
        ab: { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60 },
      });
    }
    for (let i = 0; i < 12; i++) {
      players.push({
        name: `実在 投手${t}-${i}`,
        teamId: t,
        role: "p",
        age: 24 + (i % 10),
        hand: "右投右打",
        level: i < 9 ? "active" : "farm",
        ab: { velocity: 62, control: 62, stamina: 62, breaking: 62, mental: 62 },
        pitches: [{ name: "スライダー", lv: 3 }],
      });
    }
  }
  return { format: "yml-roster", version: 1, label: "実在テスト用", leagues, teams, players };
}

export const tests = {
  "球団社長：12球団で決定論的に名前・シードが決まり重複せず、実在データでも架空人物で大型契約判定が正しい": () => {
    const names = new Set();
    const seeds = new Set();
    for (let id = 0; id < 12; id++) {
      const a = presidentOf(id);
      const b = presidentOf(id);
      equal(a.name, b.name);
      equal(a.seed, `president-${id}`);
      names.add(a.name);
      seeds.add(a.seed);
      const svg = personSvg("president", { seed: a.seed, teamId: id, expression: "smile", size: 48 });
      ok(svg.startsWith("<svg") && svg.endsWith("</svg>"), `社長SVGが不正: ${id}`);
    }
    equal(names.size, 12, "12球団の社長名が重複している");
    equal(seeds.size, 12);

    // 実在データ読み込み時でも社長名は球団 id から架空の人物になる
    const pack = buildMinimalRealRoster();
    applyRosterPack(pack);
    try {
      for (let id = 0; id < 12; id++) {
        const p = presidentOf(id);
        ok(!p.name.includes("実在"), `実在ロスターの名前が社長に混ざった: ${p.name}`);
      }
    } finally {
      clearRosterPack();
    }

    equal(isBigContract({ offer: 9990 }).big, false);
    equal(isBigContract({ offer: 10000 }).big, true);
    equal(isBigContract({ offer: 10000 }).mega, false);
    equal(isBigContract({ offer: 30000 }).mega, true);
  },

  "各球団にキャプテン1人・条件（一軍27歳以上）を満たし、翌年も条件内なら継続・外れたら交代": () => {
    const G = newCareer("cap-init", HERO);
    const L = G.L;
    for (const T of L.teams) {
      const caps = teamPlayers(L, T.id).filter((x) => isCaptain(x));
      equal(caps.length, 1, `球団${T.id}のキャプテン人数が1ではない: ${caps.length}`);
      const c = caps[0];
      ok(!c.hero);
      equal(c.level, "active");
      ok(c.age >= CONFIG.captain.minAge, `年齢不足の選手が選ばれた: ${c.age}`);
      const others = teamPlayers(L, T.id).filter((x) => !x.hero && x.level === "active" && x.age >= CONFIG.captain.minAge);
      const maxOvr = Math.max(...others.map(overall));
      ok(overall(c) >= maxOvr - 1e-9, "総合力最高でない選手が選ばれた");
    }

    // 前年キャプテンが条件を満たす限り、別の選手の総合力が上でも継続する
    const T0 = L.teams[1];
    const firstCap = teamCaptain(L, T0.id);
    const rivalNpc = teamPlayers(L, T0.id).find((x) => x !== firstCap && x.level === "active" && x.age >= CONFIG.captain.minAge);
    ok(rivalNpc, "交代候補NPCが見つからない");
    for (const k of Object.keys(rivalNpc.ab)) rivalNpc.ab[k] = 95;
    L.year = 2;
    const keepRes = ensureTeamCaptain(L, T0.id);
    equal(keepRes.captain.id, firstCap.id, "条件を満たしているのにキャプテンが代わった");

    // 二軍に落ちると交代する
    firstCap.level = "farm";
    const swapRes = ensureTeamCaptain(L, T0.id);
    equal(swapRes.captain.id, rivalNpc.id, "二軍落ちでも交代しなかった");
    equal(teamPlayers(L, T0.id).filter((x) => isCaptain(x)).length, 1);
  },

  "主人公の指名条件・春季キャンプ打診・受諾（C印・新聞・ログ）と断る・期限切れ": () => {
    const G = newCareer("cap-hero-offer", HERO);
    const p = heroOf(G);

    // 若い・二軍・信頼度不足では打診されない
    p.age = 25;
    p.level = "active";
    p.life.status = "core";
    p.life.trust = 95;
    let news = reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed("always-0"));
    equal(pendingCaptainOffer(p), null);
    equal(news.filter((n) => n.action === "offer").length, 0);

    p.age = 27;
    p.life.trust = 79;
    reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed("always-0"));
    equal(pendingCaptainOffer(p), null);

    p.life.trust = 85;
    p.level = "farm";
    reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed("always-0"));
    equal(pendingCaptainOffer(p), null);

    // 条件を満たすと春季キャンプで確率指名される（100回中およそ50%）
    let offered = 0;
    for (let i = 0; i < 120; i++) {
      p.level = "active";
      p.captain = null;
      p.life.captainOffer = null;
      p.life.captainDeclinedYear = null;
      reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed(`camp-rate-${i}`));
      if (pendingCaptainOffer(p)) offered++;
    }
    ok(offered > 40 && offered < 80, `指名回数が想定外: ${offered}/120`);

    // 断る：NPCが1人のまま維持され、同じ年は再打診されない
    p.life.captainOffer = null;
    p.life.captainDeclinedYear = null;
    let forceHit = 0;
    while (!pendingCaptainOffer(p)) {
      reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed(`force-${forceHit++}`));
    }
    equal(pendingTodo(G), "キャプテンの打診");
    const dec = answerCaptainOffer(G, "decline");
    equal(dec.accepted, false);
    equal(isCaptain(p), false);
    equal(p.life.captainDeclinedYear, G.L.year);
    equal(teamPlayers(G.L, p.teamId).filter((x) => isCaptain(x)).length, 1);
    ok(!teamCaptain(G.L, p.teamId).hero);

    // 同じ年は再打診されない
    reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed("force-0"));
    equal(pendingCaptainOffer(p), null);

    // 翌年（春季キャンプの週まで進めて確認）：打診されて受諾する
    G.L.year = 2;
    p.age = 28;
    p.life.trust = 90;
    p.life.captainDeclinedYear = null;
    G.week = phaseWeek("springCamp", 0); // springCamp 第1週
    let seedIdx = 0;
    while (!pendingCaptainOffer(p)) {
      reviewSpringCampCaptains(G, CONFIG, Rng.fromSeed(`accept-${seedIdx++}`));
    }
    const acc = answerCaptainOffer(G, "accept");
    equal(acc.accepted, true);
    equal(p.captain, 2);
    equal(isCaptain(p), true);
    equal(teamPlayers(G.L, p.teamId).filter((x) => isCaptain(x)).length, 1);
    const issues = issueList(G);
    ok(issues.some((x) => x.kind === "captain" && x.head.includes("新キャプテンに就任")), "就任の新聞見出しが出ていない");

    // 期限切れ：打診を放置して週を越すと見送りになる
    p.captain = null;
    p.life.captainOffer = { pending: true, year: 2, week: phaseWeek("springCamp", 0) };
    const expNews = expireCaptainOffer(G, CONFIG);
    equal(expNews.length, 1);
    equal(pendingCaptainOffer(p), null);
    equal(p.life.captainDeclinedYear, 2);
    equal(teamPlayers(G.L, p.teamId).filter((x) => isCaptain(x)).length, 1);
  },

  "主人公がキャプテンから外れる（信頼度低下・二軍落ち・トレード）と後任が選ばれ新聞に出る": () => {
    const G = newCareer("cap-remove", HERO);
    const p = heroOf(G);
    p.age = 28;
    p.level = "active";
    p.life.status = "core";
    p.life.trust = 90;
    p.life.captainOffer = { pending: true, year: 1, week: 2 };
    answerCaptainOffer(G, "accept");
    equal(isCaptain(p), true);

    // 信頼度が下がって翌年の春季キャンプで外れる
    G.L.year = 2;
    p.life.trust = CONFIG.captain.heroKeepMinTrust - 5;
    const remNews = reviewSpringCampCaptains(G);
    ok(remNews.some((n) => n.action === "removed"), "退任ニュースが出ていない");
    equal(isCaptain(p), false);
    equal(teamPlayers(G.L, p.teamId).filter((x) => isCaptain(x)).length, 1);
    ok(issueList(G).some((x) => x.kind === "captain" && x.head.includes("キャプテン退任")), "退任の新聞見出しが出ていない");

    // 再任後のトレード移籍でも外れ、旧球団に後任が立つ
    p.life.trust = 90;
    p.life.captainOffer = { pending: true, year: 2, week: phaseWeek("springCamp", 0) };
    answerCaptainOffer(G, "accept");
    const oldTeam = p.teamId;
    const toTeam = (oldTeam + 1) % 6;
    p.life.dilemma = {
      kind: "trade",
      year: 2,
      week: 12,
      pending: true,
      to: toTeam,
      text: "トレード打診",
      choices: [{ id: "go", label: "移籍" }, { id: "stay", label: "残留" }],
      safe: "stay",
    };
    const tNews = answerDilemma(G, "go");
    equal(p.teamId, toTeam);
    equal(isCaptain(p), false);
    ok(tNews.some((n) => n.type === "captain" && n.action === "removed"), "トレード退任ニュースがない");
    equal(teamPlayers(G.L, oldTeam).filter((x) => isCaptain(x)).length, 1);
    equal(teamPlayers(G.L, toTeam).filter((x) => isCaptain(x)).length, 1);
  },

  "キャプテン効果：信頼度プラス×1.1・ファン×1.1・5連敗以上でやる気−3": () => {
    // 信頼度とファン増加倍率
    const G1 = newCareer("cap-eff-a", HERO);
    const G2 = newCareer("cap-eff-a", HERO);
    const p1 = heroOf(G1);
    const p2 = heroOf(G2);
    p1.age = 28; p2.age = 28;
    p1.captain = 1; // p1 だけキャプテン

    const perf = { active: { pa: 0 }, farm: { pa: 0 }, ex: { pa: 0 }, post: { pa: 0 } };
    const rep = { action: "special", practiced: true };
    const info = { phase: { id: "springCamp" }, weekInPhase: 1 };
    const tNormal = weeklyTrust(p2, perf, rep, info, CONFIG, G2.L);
    const tCap = weeklyTrust(p1, perf, rep, info, CONFIG, G1.L);
    ok(tCap.delta > tNormal.delta, `キャプテンで信頼度が増えていない: ${tCap.delta} vs ${tNormal.delta}`);
    equal(Math.round(tCap.delta * 10), Math.round((tNormal.delta + Math.round(tNormal.delta * 0.1 * 10) / 10) * 10));

    // マイナスの信頼度には倍率をかけない
    const pNeg1 = heroOf(newCareer("cap-neg-1", HERO));
    const pNeg2 = heroOf(newCareer("cap-neg-1", HERO));
    pNeg1.captain = 1;
    const negRep = { action: "rest", forcedRest: false, games: 0, injury: { name: "捻挫" } };
    const tNegCap = weeklyTrust(pNeg1, perf, negRep, info, CONFIG, null);
    const tNegNorm = weeklyTrust(pNeg2, perf, negRep, info, CONFIG, null);
    equal(tNegCap.delta, tNegNorm.delta);

    // ファン増加 ×1.1（マイナスはそのまま）
    p1.life.fans = 10000;
    p2.life.fans = 10000;
    p1.life.image = 60; // m = 1.0
    p2.life.image = 60;
    addFans(p1, 1000);
    addFans(p2, 1000);
    equal(p1.life.fans, 11100);
    equal(p2.life.fans, 11000);
    addFans(p1, -500);
    equal(p1.life.fans, 10600);

    // 5連敗以上でやる気 -3（4連敗では下がらず、非キャプテンも下がらない）
    p1.life.motivation = 60;
    G1.L.teams[p1.teamId].rec.loseStreak = 4;
    const s4 = checkCaptainLoseStreak(G1, CONFIG, 4);
    equal(s4.triggered, false);
    equal(p1.life.motivation, 60);

    G1.L.teams[p1.teamId].rec.loseStreak = 5;
    const s5 = checkCaptainLoseStreak(G1, CONFIG, 5);
    equal(s5.triggered, true);
    equal(p1.life.motivation, 57);

    p2.life.motivation = 60;
    G2.L.teams[p2.teamId].rec.loseStreak = 6;
    const sNonCap = checkCaptainLoseStreak(G2, CONFIG, 6);
    equal(sNonCap.triggered, false);
    equal(p2.life.motivation, 60);
  },

  "古いセーブ読み込み：captain欠損セーブを復元すると12球団に1人ずつ補完され、rng状態は変わらない": () => {
    const G = newCareer("cap-old-save", HERO);
    const raw = toSaveObject(G);
    for (const pl of Object.values(raw.L.players)) delete pl.captain;
    const rngBefore = JSON.stringify(raw.rng);

    const restored = fromSaveObject(raw);
    equal(JSON.stringify(restored.rng.getState()), rngBefore, "migrateでrngが消費された");
    for (const T of restored.L.teams) {
      const caps = teamPlayers(restored.L, T.id).filter((x) => isCaptain(x));
      equal(caps.length, 1, `古いセーブ復元後の球団${T.id}のキャプテン数: ${caps.length}`);
    }
    advanceWeek(restored, { action: "rest" });
  },

  "UIモジュールと挿絵（球団社長の執務室・キャプテンポーズ・Cバッジ）がNodeで破綻しない": async () => {
    const G = newCareer("cap-ui", HERO);
    const p = heroOf(G);
    p.captain = 1;
    const pres = presidentOf(p.teamId);

    const officeHtml = sceneViewHtml({
      sceneId: "officeRoom",
      time: "day",
      teamId: p.teamId,
      people: [
        { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: "smile" } },
        { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
      ],
    });
    ok(officeHtml.includes("<svg") && !officeHtml.includes("NaN"));

    const capHtml = sceneViewHtml({
      sceneId: "managerRoom",
      time: "day",
      teamId: p.teamId,
      people: [{ pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "smile" } }],
      pose: { poseId: "captain", hero: p, teamId: p.teamId, pos: "right" },
    });
    ok(capHtml.includes("<svg") && !capHtml.includes("NaN"));

    const badgeSvg = renderItemSvg("captain", { size: 20, teamId: p.teamId, ariaLabel: "キャプテン", decorative: false });
    ok(badgeSvg.includes("<svg") && badgeSvg.includes('aria-label="キャプテン"'));

    const picked = pickWeekScene(G, {
      year: 1,
      week: 2,
      rep: { action: "batting", practiced: true },
      news: [{ type: "captain", action: "appointed", text: "キャプテンに就任した！" }],
    }, p);
    ok(picked && picked.sceneOpts.sceneId === "managerRoom" && picked.sceneOpts.pose?.poseId === "captain");

    await Promise.all([
      import("../src/ui/screens/captain.js"),
      import("../src/ui/screens/contract.js"),
      import("../src/ui/screens/week.js"),
      import("../src/ui/screens/home.js"),
      import("../src/ui/screens/batch.js"),
      import("../src/ui/screens/dilemma.js"),
      import("../src/ui/screens/rivals.js"),
      import("../src/ui/screens/tabs.js"),
    ]);
  },
};
