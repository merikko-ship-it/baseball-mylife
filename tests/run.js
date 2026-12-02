// Node で実行： node tests/run.js
import { runAll } from "./all.js";

const { passed, failed, lines } = await runAll();
console.log(lines.join("\n"));
console.log(`\n${passed} 件成功 / ${failed} 件失敗`);
if (failed) process.exit(1);
