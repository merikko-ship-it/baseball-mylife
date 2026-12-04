// 12球団の選手能力データ（HTML断片）と生年月日（NPB公式の球団別選手一覧）を1回だけ取得し、
// data/private/ に保存する。すでにあるファイルはスキップし、サイトごとに5秒以上あける。
// 使い方: node scripts/fetch-real-data.js
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const BASELESS_BASE = "https://www.baseless.org/data/source/2026";
const VERSION = "1_40";
const NPB_BASE = "https://npb.jp/bis/teams";

const RAW_ABILITY_DIR = path.resolve("data/private/raw", `2026_${VERSION}`);
const RAW_NPB_DIR = path.resolve("data/private/raw/npb_2026");
const BIRTH_OUT = path.resolve("data/private/birthdates_2026.json");
const DELAY_MS = 5500;

// baseless 球団コードと NPB 球団コードの対応（セ6・パ6）
const TEAMS = [
  { code: "T", npb: "t" },
  { code: "BA", npb: "db" },
  { code: "C", npb: "c" },
  { code: "D", npb: "d" },
  { code: "S", npb: "s" },
  { code: "G", npb: "g" },
  { code: "H", npb: "h" },
  { code: "F", npb: "f" },
  { code: "OBU", npb: "b" },
  { code: "E", npb: "e" },
  { code: "L", npb: "l" },
  { code: "M", npb: "m" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function existsNonEmpty(filePath) {
  try {
    const st = await stat(filePath);
    return st.size > 0;
  } catch {
    return false;
  }
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "baseball-mylife-personal-importer/1.0" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function downloadAll(targets, outDir) {
  await mkdir(outDir, { recursive: true });
  let fetched = 0;
  let skipped = 0;
  for (const t of targets) {
    const dest = path.join(outDir, t.file);
    if (await existsNonEmpty(dest)) {
      console.log(`[skip] ${t.file}`);
      skipped++;
      continue;
    }
    if (fetched > 0) await sleep(DELAY_MS);
    console.log(`[fetch] ${t.url}`);
    const body = await fetchText(t.url);
    await writeFile(dest, body, "utf8");
    console.log(`[saved] ${t.file} (${body.length} chars)`);
    fetched++;
  }
  return { fetched, skipped };
}

function parseAbilityPlayers(html, teamCode) {
  const cards = html.split("<hr>").map((s) => s.trim()).filter(Boolean);
  const players = [];
  for (const raw of cards) {
    const m = raw.match(/<b class="([pb]) [^>]*>([\s\S]*)$/);
    if (!m) continue;
    const role = m[1];
    const inner = m[2];
    const nm = role === "p"
      ? inner.match(/<b>\s*<b><b>([^<]+)<\/b><\/b>\s*<b>([^<]*)<\/b>/)
      : inner.match(/<b>\s*<b>([^<]+)<\/b>\s*<b>([^<]*)<\/b>/);
    if (!nm) continue;
    players.push({
      team: teamCode,
      role,
      name: nm[1].trim(),
      number: nm[2].trim(),
    });
  }
  return players;
}

function parseNpbRoster(html) {
  const rows = [];
  const re = /<tr class="roster(?:Player|Retire)"><td>([^<]*)<\/td><td class="rosterRegister"><a [^>]*>([^<]+)<\/a><\/td><td>([^<]+)<\/td>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const number = m[1].trim();
    const fullName = m[2].trim();
    const birthRaw = m[3].trim();
    const birth = /^\d{4}\.\d{2}\.\d{2}$/.test(birthRaw) ? birthRaw.replace(/\./g, "-") : "";
    rows.push({ number, fullName, birth });
  }
  return rows;
}

const VARIANT_MAP = {
  "髙": "高", "﨑": "崎", "嵜": "崎", "邊": "辺", "邉": "辺",
  "濱": "浜", "澤": "沢", "國": "国", "齋": "斉", "齊": "斉",
  "德": "徳", "條": "条", "嶋": "島", "廣": "広", "櫻": "桜",
  "龍": "竜", "惠": "恵", "眞": "真", "實": "実", "萬": "万",
  "學": "学", "榮": "栄", "堯": "尭", "禮": "礼", "栁": "柳",
  "桒": "桑", "吉": "吉", "𠮷": "吉", "塚": "塚", "瀨": "瀬",
  "黑": "黒", "劍": "剣", "鐵": "鉄", "鷗": "鴎",
};

function normalizeName(s) {
  let out = String(s || "").normalize("NFKC");
  out = out.replace(/jr\.?/gi, "ジュニア");
  out = out.replace(/[\s\u3000・.．･\-ー－]/g, "");
  out = out.replace(/[ぁ-ん]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  let res = "";
  for (const ch of out) res += VARIANT_MAP[ch] || ch;
  return res.toLowerCase();
}

function namesMatch(regName, fullName) {
  const a = normalizeName(regName);
  const b = normalizeName(fullName);
  if (!a || !b) return false;
  return b.includes(a) || a.includes(b);
}

async function main() {
  console.log("=== 1. 能力データ (baseless.org) ===");
  const abilityTargets = [
    { file: "versions.js", url: `${BASELESS_BASE}/versions.js` },
    ...TEAMS.map((t) => ({
      file: `${VERSION}_dat_${t.code}.html`,
      url: `${BASELESS_BASE}/${VERSION}_dat_${t.code}.html`,
    })),
  ];
  const abRes = await downloadAll(abilityTargets, RAW_ABILITY_DIR);
  console.log(`能力データ完了: 取得 ${abRes.fetched} 件 / スキップ ${abRes.skipped} 件\n`);

  console.log("=== 2. 生年月日データ (NPB公式) ===");
  const npbTargets = TEAMS.map((t) => ({
    file: `rst_${t.npb}.html`,
    url: `${NPB_BASE}/rst_${t.npb}.html`,
  }));
  const npbRes = await downloadAll(npbTargets, RAW_NPB_DIR);
  console.log(`NPB選手一覧完了: 取得 ${npbRes.fetched} 件 / スキップ ${npbRes.skipped} 件\n`);

  console.log("=== 3. 人数集計と生年月日の突き合わせ ===");
  const matched = [];
  const unmatched = [];
  let totalP = 0;
  let totalB = 0;

  for (const t of TEAMS) {
    const abHtml = await readFile(path.join(RAW_ABILITY_DIR, `${VERSION}_dat_${t.code}.html`), "utf8");
    const npbHtml = await readFile(path.join(RAW_NPB_DIR, `rst_${t.npb}.html`), "utf8");
    const players = parseAbilityPlayers(abHtml, t.code);
    const roster = parseNpbRoster(npbHtml);

    const byNumber = new Map();
    for (const r of roster) {
      if (!byNumber.has(r.number)) byNumber.set(r.number, []);
      byNumber.get(r.number).push(r);
    }

    const pCount = players.filter((p) => p.role === "p").length;
    const bCount = players.filter((p) => p.role === "b").length;
    totalP += pCount;
    totalB += bCount;

    let teamMatched = 0;
    for (const p of players) {
      const cands = byNumber.get(p.number) || [];
      let hit = null;
      let reason = "";

      if (cands.length === 0) {
        // 背番号が見つからない場合でも、同じ球団内で名前が一意に合うか確認して理由を明確にする
        const nameHits = roster.filter((r) => namesMatch(p.name, r.fullName));
        if (nameHits.length === 1) {
          reason = `背番号不一致（能力:${p.number} / NPB:${nameHits[0].number} ${nameHits[0].fullName}）`;
        } else {
          reason = `NPB一覧に背番号 ${p.number} なし`;
        }
      } else {
        const nameOk = cands.filter((c) => namesMatch(p.name, c.fullName));
        if (nameOk.length === 1) {
          hit = nameOk[0];
        } else if (nameOk.length > 1) {
          reason = `同背番号・同系名が複数（${nameOk.map((c) => c.fullName).join(", ")}）`;
        } else {
          reason = `同背番号だが名前不一致（能力:${p.name} / NPB:${cands.map((c) => c.fullName).join(", ")}）`;
        }
      }

      if (hit && hit.birth) {
        matched.push({
          team: p.team,
          number: p.number,
          name: p.name,
          fullName: hit.fullName,
          birth: hit.birth,
        });
        teamMatched++;
      } else {
        unmatched.push({
          team: p.team,
          number: p.number,
          name: p.name,
          reason: hit && !hit.birth ? "NPB一覧に生年月日記載なし" : reason,
        });
      }
    }

    console.log(
      `  ${t.code.padEnd(3)} : 投手 ${String(pCount).padStart(2)} / 野手 ${String(bCount).padStart(2)} / 計 ${String(players.length).padStart(2)} | 生年月日一致 ${String(teamMatched).padStart(2)}/${players.length}`
    );
  }

  const total = totalP + totalB;
  console.log(`\n合計: 投手 ${totalP} / 野手 ${totalB} / 計 ${total}`);
  console.log(`生年月日一致: ${matched.length} / ${total} (${((matched.length / total) * 100).toFixed(1)}%)`);
  console.log(`未一致: ${unmatched.length} 名`);
  if (unmatched.length > 0) {
    console.log("\n未一致一覧:");
    for (const u of unmatched) {
      console.log(`  - [${u.team}] #${u.number} ${u.name} : ${u.reason}`);
    }
  }

  await writeFile(BIRTH_OUT, JSON.stringify(matched, null, 2) + "\n", "utf8");
  console.log(`\n保存: ${BIRTH_OUT} (${matched.length} 件)`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
