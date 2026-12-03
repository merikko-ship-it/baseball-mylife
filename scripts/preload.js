// index.html の modulepreload（読み込む JavaScript の一覧）を src/ から作り直す。
// ビルドなしの ES modules は import をたどって順に読むため、最初に全部を並べておくと一度に取りに行ける。
//   node scripts/preload.js          index.html を書き換える
//   node scripts/preload.js --check  一覧が古ければ知らせる（npm test から呼ぶ）
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const START = "<!-- modulepreload:start（node scripts/preload.js で作る） -->";
const END = "<!-- modulepreload:end -->";

function jsFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (name.endsWith(".js")) out.push(relative(root, p).split("\\").join("/"));
  }
  return out;
}

export function preloadBlock() {
  const files = jsFiles(join(root, "src")).filter((f) => f !== "src/ui/app.js");
  return [START, ...files.map((f) => `  <link rel="modulepreload" href="${f}">`), `  ${END}`].join("\n");
}

/** index.html の一覧が src/ と合っているか */
export function preloadUpToDate() {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const i = html.indexOf(START), j = html.indexOf(END);
  if (i < 0 || j < 0) return false;
  return html.slice(i, j + END.length) === preloadBlock();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = join(root, "index.html");
  const html = readFileSync(file, "utf8");
  if (process.argv.includes("--check")) {
    console.log(preloadUpToDate() ? "modulepreload の一覧は最新" : "modulepreload の一覧が古い：node scripts/preload.js を実行");
    process.exit(preloadUpToDate() ? 0 : 1);
  }
  const i = html.indexOf(START), j = html.indexOf(END);
  const next = i >= 0 && j >= 0
    ? html.slice(0, i) + preloadBlock() + html.slice(j + END.length)
    : html.replace('  <script type="module" src="src/ui/app.js"></script>', `  ${preloadBlock()}\n  <script type="module" src="src/ui/app.js"></script>`);
  writeFileSync(file, next);
  console.log("index.html の modulepreload を更新した");
}
