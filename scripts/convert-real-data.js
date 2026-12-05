// data/private/raw/ の選手能力HTML・生年月日・meta_2026.json から
// ゲームで読み込める単一JSONファイル（data/private/real_2026_1_40.json）を生成する
// 使い方: node scripts/convert-real-data.js
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { convertRoster } from "./convert-lib.js";

const RAW_DIR = path.resolve("data/private/raw/2026_1_40");
const BIRTH_PATH = path.resolve("data/private/birthdates_2026.json");
const META_PATH = path.resolve("data/private/meta_2026.json");
const OUT_PATH = path.resolve("data/private/real_2026_1_40.json");
const VERSION = "1_40";

async function main() {
  const meta = JSON.parse(await readFile(META_PATH, "utf8"));
  const birthdates = JSON.parse(await readFile(BIRTH_PATH, "utf8"));
  const teamHtmls = {};
  for (const t of meta.teams) {
    const file = path.join(RAW_DIR, `${VERSION}_dat_${t.code}.html`);
    teamHtmls[t.code] = await readFile(file, "utf8");
  }

  const { pack, report } = convertRoster({ teamHtmls, birthdates, meta });
  await writeFile(OUT_PATH, JSON.stringify(pack) + "\n", "utf8");

  const totP = report.teamCounts.reduce((s, x) => s + x.p, 0);
  const totF = report.teamCounts.reduce((s, x) => s + x.f, 0);
  console.log(`変換完了: ${OUT_PATH}`);
  console.log(`合計: ${pack.players.length} 名（投手 ${totP} / 野手 ${totF}）`);
  const shiftEntries = Object.entries(report.abilityShift || {});
  if (shiftEntries.length) {
    console.log(`能力補正: ${shiftEntries.map(([k, v]) => `${k} ${v > 0 ? `+${v}` : v}`).join(", ")}`);
  }
  console.log(`作戦の傾向持ち: ${report.tendencyPlayers} 名 / 因縁の相手持ち: ${report.rivalPlayers} 名`);
  console.log(`表示名マップ: 特殊能力 ${Object.keys(pack.skillNames || {}).length} 種 / 作戦の傾向 ${Object.keys(pack.tendencyNames || {}).length} 種 / 球団別 ${Object.keys(pack.rivalTeamNames || {}).length} 球団`);
  console.log("\n球団別人数:");
  for (const tc of report.teamCounts) {
    console.log(`  ${tc.code.padEnd(3)} : 投手 ${String(tc.p).padStart(2)} / 野手 ${String(tc.f).padStart(2)} / 計 ${tc.total}`);
  }
  console.log("\n適用した補正:");
  for (const ov of report.appliedOverrides) {
    console.log(`  [${ov.team}] #${ov.number} ${ov.from} → ${ov.to} (${ov.birth})`);
  }
  console.log(`\n生年月日欠損（仮年齢）: ${report.missingBirthdates.length} 名`);
  for (const m of report.missingBirthdates) {
    console.log(`  [${m.team}] #${m.number} ${m.name} → 仮年齢 ${m.assignedAge}`);
  }
  console.log("\n球種の置換:");
  for (const [k, cnt] of Object.entries(report.pitchSubstitutions).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k}: ${cnt} 件`);
  }
  console.log(`\n同一投手内の球種衝突（最大変化量を採用）: ${report.pitchCollisions.length} 件`);
  console.log("\n第2ストレート (s0):");
  for (const [k, v] of Object.entries(report.secondFastballs)) {
    console.log(`  ${k}: ${v.count} 件 (${v.kept ? "変化量1で採用" : "本作にないため除外"})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
