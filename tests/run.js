// Node で実行： node tests/run.js
import { runAll } from "./all.js";

import { preloadUpToDate } from "../scripts/preload.js";

const { passed, failed, lines } = await runAll();
console.log(lines.join("\n"));
// index.html の modulepreload が src/ のファイルと合っているか（Node だけで見る）
const preloadOk = preloadUpToDate();
console.log(preloadOk ? "✓ index.html の modulepreload は最新" : "✗ index.html の modulepreload が古い：node scripts/preload.js を実行");
console.log(`\n${passed + (preloadOk ? 1 : 0)} 件成功 / ${failed + (preloadOk ? 0 : 1)} 件失敗`);
if (failed || !preloadOk) process.exit(1);
