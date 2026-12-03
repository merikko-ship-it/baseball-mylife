import { CONFIG } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ensureRivals, rivalOf, rivalPlayer, renameRival, raceLine } from "../src/core/hero/rivals.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1" };
const PITCHER = { role: "p", name: "佐藤 次郎", hand: "右投右打", type: "fastball", draftClass: "col1" };

/** 1年分を進めて、ライバルの知らせを集める */
function playYear(G) {
  const news = [];
  const start = G.L.year;
  while (G.L.year === start && !G.retired) {
    const p = heroOf(G);
    const s = advanceWeek(G, p.life.fatigue > 60 ? { action: "rest" } : { action: "batting" });
    news.push(...s.news.filter((n) => n.type === "rival"));
    if (s.yearEnd) news.push(...s.yearEnd.news.filter((n) => n.type === "rival"));
  }
  return news;
}

export const tests = {
  "ライバル：入団と同時に2人。野手の主人公なら、対決の相手は同じリーグの投手、タイトル争いの相手は別リーグの野手": () => {
    const G = newCareer("rv-make", HERO);
    const p = heroOf(G);
    const d = rivalPlayer(G, rivalOf(G, "duel")), t = rivalPlayer(G, rivalOf(G, "title"));
    equal(d.role, "p");
    equal(t.role, "f");
    const lg = (x) => CONFIG.teams[x.teamId].league;
    equal(lg(d), lg(p));
    ok(d.teamId !== p.teamId, "同じ球団にいる");
    ok(lg(t) !== lg(p), "タイトル争いの相手が同じリーグ");
    ok(Math.abs(d.age - p.age) <= 1 && Math.abs(t.age - p.age) <= 1, "年が離れている");
    const potAvg = (x) => Object.values(x.pot).reduce((a, b) => a + b, 0) / Object.values(x.pot).length;
    ok(potAvg(d) >= 74 && potAvg(t) >= 74, "素質が低い");
  },

  "ライバル：投手の主人公なら、対決の相手は打者、タイトル争いの相手は投手": () => {
    const G = newCareer("rv-pitch", PITCHER);
    equal(rivalPlayer(G, rivalOf(G, "duel")).role, "f");
    equal(rivalPlayer(G, rivalOf(G, "title")).role, "p");
  },

  "ライバル：1年やると対決が記録され、タイトル争いと今季の対決の知らせが出る。セーブしても残る": () => {
    const G = newCareer("rv-year", HERO);
    const news = playYear(G);
    ok(news.some((n) => n.text.includes("同じ年のドラフト")), "入団の知らせがない");
    const d = rivalOf(G, "duel");
    if (heroOf(G).s.pa === 0 && d.h2h.pa === 0) return; // 一軍に上がれなかった年（シードしだい）
    const G2 = deserialize(serialize(G));
    equal(rivalOf(G2, "duel").h2h.pa, d.h2h.pa);
    equal(rivalPlayer(G2, rivalOf(G2, "duel")).rivalKind, "duel");
  },

  "ライバル：何年かやれば対決がある（一軍の主人公なら年に数打席以上）": () => {
    let total = 0;
    for (const seed of ["rv-a", "rv-b"]) {
      const G = newCareer(seed, HERO);
      for (let y = 0; y < 3; y++) playYear(G);
      total += rivalOf(G, "duel").h2h.pa;
    }
    ok(total >= 10, `対決が少ない（${total}打席）`);
  },

  "ライバル：古いセーブ（ライバルがいない）でも、次の週に2人を作る。名前を付け直せる": () => {
    const G = newCareer("rv-old", HERO);
    const p = heroOf(G);
    for (const r of p.life.rivals.list) { const x = G.L.players[r.id]; G.L.teams[x.teamId].players.splice(G.L.teams[x.teamId].players.indexOf(x.id), 1); delete G.L.players[r.id]; }
    delete p.life.rivals;
    advanceWeek(G, { action: "rest" });
    ok(p.life.rivals && p.life.rivals.list.length === 2, "作られていない");
    ok(renameRival(G, "duel", "  鬼塚   剛  "), "付け直せない");
    equal(rivalOf(G, "duel").name, "鬼塚 剛");
    equal(rivalPlayer(G, rivalOf(G, "duel")).name, "鬼塚 剛");
    ok(raceLine(G).catName === "本塁打", "パワー型は本塁打で争う");
  },
};
