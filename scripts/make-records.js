// 今のリーグの計算で100シーズン回し、各歴代記録の最高値（config.records.initial の素）を出す
//   node scripts/make-records.js
//   node scripts/make-records.js --seasons 100 --seed records100
import { Rng } from "../src/core/rng.js";
import { createLeague, playFullSeason, offseason } from "../src/core/league/season.js";
import { RECORD_DEFS, formatRecordValue } from "../src/core/league/records.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const SEASONS = Number(opt("seasons", 100));
const SEED = opt("seed", "records100");

const rng = Rng.fromSeed(SEED);
const L = createLeague(rng);

// はじめの記録の決め方（2026-12-09 Claude）：
//   シーズン記録・連続記録＝毎年のリーグ1位の値を集め、上位 PCT（既定 10%）に入る値（すごいが、主人公が手の届く記録）
//   通算記録＝最初の CAREER_YEARS 年（既定 30 年）の最高値
const PCT = Number(opt("pct", 0.1));
const CAREER_YEARS = Number(opt("career-years", 30));
const reset = (def) => ({ value: def.lowerIsBetter ? Infinity : 0, holder: "", teamId: 0, year: 0 });
for (const def of RECORD_DEFS) L.records[def.id] = reset(def);

const yearly = Object.fromEntries(RECORD_DEFS.filter((d) => d.kind !== "career").map((d) => [d.id, []]));
const career = {};
const t0 = Date.now();
console.log(`${SEASONS}シーズン計測開始（シード "${SEED}"、二軍あり）`);
for (let y = 0; y < SEASONS; y++) {
  for (const def of RECORD_DEFS) if (def.kind !== "career") L.records[def.id] = reset(def); // その年の1位だけを拾う
  playFullSeason(L, rng, { farm: true });
  for (const def of RECORD_DEFS) {
    const v = L.records[def.id].value;
    if (def.kind === "career") { if (y < CAREER_YEARS) career[def.id] = v; }
    else if (Number.isFinite(v) && v > 0) yearly[def.id].push(v);
  }
  offseason(L, rng);
  if ((y + 1) % 20 === 0) console.log(`  ${y + 1}/${SEASONS} シーズン完了（${((Date.now() - t0) / 1000).toFixed(1)}秒）`);
}

const obj = {};
console.log(`\n--- 毎年の1位の上位${Math.round(PCT * 100)}%（通算は最初の${CAREER_YEARS}年の最高） ---`);
for (const def of RECORD_DEFS) {
  let v;
  if (def.kind === "career") v = career[def.id];
  else {
    const arr = yearly[def.id].slice().sort((a, b) => (def.lowerIsBetter ? a - b : b - a));
    v = arr[Math.max(0, Math.floor(arr.length * PCT) - 1)];
  }
  obj[def.id] = v;
  console.log(`${def.id.padEnd(11)} ${def.name.padEnd(14)} ${formatRecordValue(def.id, v)}`);
}
console.log("\nCONFIG.records.initial 用:");
console.log(JSON.stringify(obj, null, 2));
console.log(`所要時間: ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
