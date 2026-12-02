import { newCareer, advanceWeek, heroOf, startWeek } from "../src/core/career.js";
import { serialize, deserialize, exportString, importString, saveSummary, compress, decompress } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const play = (G, n) => {
  const p = heroOf(G);
  for (let i = 0; i < n; i++) advanceWeek(G, p.life.fatigue > 60 || p.life.injury ? { action: "rest" } : { action: "batting" });
};

export const tests = {
  "セーブして読み込むと、同じ続きになる": () => {
    const A = newCareer("save", HERO);
    play(A, 14);
    const B = deserialize(serialize(A));
    play(A, 6);
    play(B, 6);
    equal(serialize({ ...A }).replace(/"savedAt":\d+/, ""), serialize({ ...B }).replace(/"savedAt":\d+/, ""));
  },

  "週の途中はセーブできない": () => {
    const G = newCareer("mid", HERO);
    startWeek(G, { action: "rest" });
    let threw = false;
    try { serialize(G); } catch { threw = true; }
    ok(threw);
  },

  "書き出した文字列を読み込める（改行が混ざっても）": async () => {
    const G = newCareer("export", HERO);
    play(G, 12);
    const s = await exportString(G);
    ok(s.startsWith("YML1."), "目印がない");
    const withBreaks = s.slice(0, 50) + "\n  " + s.slice(50, 120) + "\r\n" + s.slice(120);
    const H = await importString(withBreaks);
    equal(heroOf(H).name, "山田 太郎");
    equal(H.week, G.week);
  },

  "壊れた文字列はわかりやすく失敗する": async () => {
    for (const bad of ["", "abc", "YML1.Zxxxx", "YML1.Q123"]) {
      let msg = null;
      try { await importString(bad); } catch (e) { msg = e.message; }
      ok(msg && /[ぁ-んァ-ン]/.test(msg), `「${bad}」で日本語のエラーが出ない: ${msg}`);
    }
  },

  "圧縮すると十分に小さくなる（1シーズン後で300KB未満）": async () => {
    const G = newCareer("size", HERO);
    play(G, 41);
    const raw = serialize(G);
    const packed = await compress(raw);
    equal(await decompress(packed), raw);
    ok(packed.length < 300000, `圧縮後 ${Math.round(packed.length / 1024)}KB（元 ${Math.round(raw.length / 1024)}KB）`);
  },

  "概要に選手名・球団・年が入る": () => {
    const G = newCareer("sum", HERO);
    const s = saveSummary(G);
    equal(s.name, "山田 太郎");
    equal(s.year, 1);
    ok(s.team.length > 2);
  },
};
