// 長く遊んでも壊れないかの検証。いろいろな区分・遊び方で20年ずつ自動で遊ばせ、
// 毎年セーブ → 読み込み直した選手生活で続ける。数字の範囲・人数・セーブの大きさを確かめる
//   node scripts/check-careers.js              各区分3人 × 20年
//   node scripts/check-careers.js --n 1 --years 5
import { autoSpendExp } from "../src/core/hero/upgradeApply.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, startWeek, nextGame, beginGame, stepGame, finishWeek, weekIsWatchable, chooseRetire } from "../src/core/career.js";
import { serialize, deserialize, compress } from "../src/core/save.js";
import { availableActions, needsConfirm } from "../src/core/hero/week.js";
import { teamPlayers } from "../src/core/league/season.js";
import { skillList } from "../src/core/league/skills.js";
import { acceptWinter } from "../src/core/hero/events.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const N = Number(opt("n", 3));
const YEARS = Number(opt("years", 20));
const ONLY = opt("class", null); // 例: --class hs1 でその区分だけ
const AGE = opt("age", null) ? Number(opt("age", null)) : null; // 例: --age 18 でその入団年齢だけ
const problems = [];
const retired = [];
const fail = (where, msg) => { problems.push(`${where}: ${msg}`); };

const num = (v) => typeof v === "number" && Number.isFinite(v);

function checkState(G, where) {
  const p = heroOf(G), L = G.L;
  for (const k of CONFIG.ability.keys) {
    if (!num(p.ab[k]) || p.ab[k] < CONFIG.ability.min || p.ab[k] > CONFIG.ability.max) fail(where, `能力 ${k}=${p.ab[k]}`);
    if (!num(p.pot[k])) fail(where, `伸びしろ ${k}=${p.pot[k]}`);
  }
  const life = p.life;
  if (!num(life.fatigue) || life.fatigue < 0 || life.fatigue > 100) fail(where, `疲労 ${life.fatigue}`);
  if (!num(life.trust) || life.trust < 0 || life.trust > 100) fail(where, `信頼度 ${life.trust}`);
  if (!num(life.motivation) || life.motivation < 0 || life.motivation > 100) fail(where, `やる気 ${life.motivation}`);
  if (!num(life.money)) fail(where, `お金 ${life.money}`);
  if (life.condition < 0 || life.condition > 4) fail(where, `体調 ${life.condition}`);
  if (!CONFIG.statuses.some((s) => s.id === life.status)) fail(where, `立場 ${life.status}`);
  const activeStatus = ["bench", "starter", "core"].includes(life.status);
  if (activeStatus !== (p.level === "active")) fail(where, `立場 ${life.status} なのに ${p.level}`);
  if (!L.teams[p.teamId].players.includes(p.id)) fail(where, "主人公が球団にいない");
  for (const T of L.teams) {
    const ps = teamPlayers(L, T.id);
    const f = ps.filter((x) => x.role === "f" && !x.hero).length, pp = ps.filter((x) => x.role === "p").length;
    if (f !== CONFIG.league.roster.orgFielders || pp !== CONFIG.league.roster.orgPitchers) fail(where, `球団${T.id}の人数 野手${f} 投手${pp}`);
    const act = teamPlayers(L, T.id, "active");
    const af = act.filter((x) => x.role === "f").length, ap = act.filter((x) => x.role === "p").length;
    if (af !== CONFIG.league.roster.activeFielders || ap !== CONFIG.league.roster.activePitchers) fail(where, `球団${T.id}の一軍 野手${af} 投手${ap}`);
    for (const x of ps) for (const k in x.ab) if (!num(x.ab[k])) fail(where, `${x.name} の ${k}=${x.ab[k]}`);
  }
}

function chooseAction(rng, G, week) {
  const p = heroOf(G);
  const ok = availableActions(p, week).filter((x) => x.ok).map((x) => x.action);
  const canRest = ok.some((a) => a.id === "rest");
  if (p.life.fatigue > 75 && canRest) return { action: "rest" };
  const a = rng.pick(ok);
  const c = { action: a.id, extra: rng.chance(0.3) };
  if (a.grows === "choose") c.target = rng.pick(CONFIG.ability.keys);
  if (needsConfirm(p, a.id) && canRest && rng.chance(0.5)) return { action: "rest" };
  return c;
}

function randomInput(rng, info) {
  const t = info.tactics;
  const tactics = [null, ...(t.bunt ? ["bunt"] : []), ...(t.hitAndRun ? ["hitAndRun"] : []), ...(t.steal ? ["steal"] : [])];
  return { pitch: rng.pick(["fast", "break", null]), loc: rng.pick(["in", "out", null]), style: rng.pick(["aggressive", "patient", null]), tactic: rng.pick(tactics) };
}

const t0 = Date.now();
let maxKB = 0, careers = 0, weeks = 0;
const evCount = {};
for (const dc of CONFIG.draftClasses.filter((d) => !ONLY || d.id === ONLY)) {
  for (let i = 0; i < N; i++) {
    if (AGE !== null && dc.ages[i % dc.ages.length] !== AGE) continue;
    const seed = `check-${dc.id}-${i}`;
    const rng = Rng.fromSeed(seed + "-bot");
    let G = newCareer(seed, { name: `検証${i}`, pos: CONFIG.positions[(i * 3) % 8], hand: CONFIG.handedness[i % 5], type: CONFIG.heroTypes[i % 4].id, draftClass: dc.id, age: dc.ages[i % dc.ages.length] });
    careers++;
    try {
      for (let y = 0; y < YEARS; y++) {
        for (let w = 0; w < weeksPerYear(); w++) {
          const where = `${dc.name}#${i} ${G.L.year}年目${G.week}週`;
          if (heroOf(G).life.winterOffer && rng.chance(0.5)) acceptWinter(G, rng.shuffle(CONFIG.ability.keys).slice(0, 2));
          autoSpendExp(heroOf(G)); // フェーズ1：たまった経験点を使う
          startWeek(G, chooseAction(rng, G, G.week));
          const mode = (y + w) % 3; // 0 おまかせ / 1 実況 / 2 指示
          if (mode > 0 && weekIsWatchable(G)) {
            while (G.ws.gamesLeft > 0) {
              beginGame(G, { interactive: true });
              let e;
              while ((e = stepGame(G, null)).type !== "end") {
                if (e.type === "pa" && mode === 2) e = stepGame(G, randomInput(rng, e.info));
                if (e.type === "end") break;
                if (e.type === "paResult" && (!e.lines.length || e.lines.some((t) => /undefined|NaN|null/.test(t)))) fail(where, `実況がおかしい: ${e.lines.join(" / ")}`);
              }
            }
          } else {
            while (nextGame(G));
          }
          const sum = finishWeek(G);
          weeks++;
          for (const n of sum.news) if (["lesson", "awaken", "winter", "coach"].includes(n.type)) evCount[n.type] = (evCount[n.type] || 0) + 1;
          for (const n of (sum.yearEnd ? sum.yearEnd.news : [])) if (["lesson", "winter"].includes(n.type)) evCount[n.type] = (evCount[n.type] || 0) + 1;
          if (sum.yearEnd && sum.yearEnd.retire && sum.yearEnd.retire.type === "offer" && rng.chance(0.5)) chooseRetire(G, sum.yearEnd.retire.reason, sum.yearEnd.seasonAge);
          if (G.retired) break;
        }
        if (G.retired) {
          const r = G.retirement;
          if (!r || !r.honor || /undefined|NaN|null/.test(r.honor + r.reason)) fail(`${dc.name}#${i}`, "引退のまとめがおかしい");
          retired.push(`${dc.name}#${i}: ${r.age}歳で引退（${r.reason}）「${r.honor}」`);
          G = deserialize(serialize(G));
          if (!G.retirement) fail(`${dc.name}#${i}`, "引退がセーブに残らない");
          break;
        }
        checkState(G, `${dc.name}#${i} ${G.L.year}年目のはじめ`);
        // 毎年セーブして読み込み直す
        const json = serialize(G);
        const kb = (await compress(json)).length / 1024;
        maxKB = Math.max(maxKB, kb);
        G = deserialize(json);
      }
    } catch (e) {
      fail(`${dc.name}#${i} ${G.L.year}年目${G.week}週`, `エラー ${e.stack.split("\n").slice(0, 3).join(" | ")}`);
    }
    const p = heroOf(G);
    console.log(`${dc.name}#${i}: 入団${p.startAge} 素質${p.talent ?? "-"} ${p.age}歳 立場${p.life.status} 能力平均${Math.round(Object.values(p.ab).reduce((a, b) => a + b, 0) / 6)} 通算${p.c.g}試合 ${p.c.h}安打 ${p.c.hr}本 タイトル${p.titles.length} ケガ${p.life.injuries}回 お金${Math.round(p.life.money)}万円 特殊能力 ${skillList(p).map((x) => x.name + (x.label || "")).join("・") || "なし"}`);
  }
}
for (const x of retired) console.log(x);
console.log(`イベントの回数（全員の合計）：${JSON.stringify(evCount)}`);
console.log(`\n${careers}人 × ${YEARS}年（${weeks}週）、圧縮したセーブの最大 ${maxKB.toFixed(0)}KB、${((Date.now() - t0) / 1000).toFixed(1)}秒`);
if (problems.length) {
  console.log(`\n問題 ${problems.length}件（最初の30件）:`);
  for (const x of problems.slice(0, 30)) console.log("  " + x);
  process.exitCode = 1;
} else console.log("問題なし");
