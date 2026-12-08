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

// 初期の仮記録をリセットし、純粋にシミュレーション内の最高値を拾う
for (const def of RECORD_DEFS) {
  L.records[def.id] = {
    value: def.lowerIsBetter ? Infinity : 0,
    holder: "",
    teamId: 0,
    year: 0,
  };
}

const t0 = Date.now();
console.log(`${SEASONS}シーズン計測開始（シード "${SEED}"、二軍あり）`);
for (let y = 0; y < SEASONS; y++) {
  playFullSeason(L, rng, { farm: true });
  offseason(L, rng);
  if ((y + 1) % 20 === 0) {
    console.log(`  ${y + 1}/${SEASONS} シーズン完了（${((Date.now() - t0) / 1000).toFixed(1)}秒）`);
  }
}

console.log("\n--- 100シーズンの最高値 ---");
for (const def of RECORD_DEFS) {
  const r = L.records[def.id];
  console.log(`${def.id.padEnd(11)} ${def.name.padEnd(14)} ${formatRecordValue(def.id, r.value)}（${r.holder}・${r.year}年目）`);
}

const obj = Object.fromEntries(RECORD_DEFS.map((d) => [d.id, L.records[d.id].value]));
console.log("\nCONFIG.records.initial 用:");
console.log(JSON.stringify(obj, null, 2));
console.log(`所要時間: ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
