// セーブデータの形。DOM は使わない（Node でも動く）。
// 端末内の保存（localStorage）は src/ui/storage.js が受け持つ
import { Rng } from "./rng.js";
import { CONFIG } from "./config.js";
import { overall } from "./league/player.js";
import { avg, era, f3 } from "./league/stats.js";
import { statusLabel } from "./hero/trust.js";
import { ensurePitches } from "./league/pitches.js";
import { ensureLife } from "./hero/life.js";
import { rollNpcSkills, pickRivalTeam } from "./league/skills.js";
import { lookFromSeed, normalizeLook } from "./look.js";
import { ensureAllCaptains } from "./hero/captain.js";
import { normalizeForte } from "./hero/abilities.js";
import { ensurePartnerPrefs } from "./hero/family.js";
import { ensurePhase3 } from "./hero/hobbyCraftLab.js";

export const SAVE_VERSION = 1;
const EXPORT_PREFIX = "YML1."; // 書き出した文字列の頭につける目印

/** 選手生活をセーブ用のただのオブジェクトにする（週の途中ではセーブしない） */
export function toSaveObject(G) {
  if (G.ws) throw new Error("週の途中はセーブできない");
  return {
    v: SAVE_VERSION,
    seed: G.seed,
    rng: G.rng.getState(),
    L: G.L,
    heroId: G.heroId,
    week: G.week,
    retired: !!G.retired,
    retirement: G.retirement || null,
    log: G.log || [],
    paper: G.paper || null,
    savedAt: Date.now(),
  };
}

/** セーブ用のオブジェクトから選手生活に戻す */
export function fromSaveObject(o) {
  if (!o || typeof o !== "object" || !o.L || !Array.isArray(o.rng)) throw new Error("セーブデータの形が正しくありません");
  const m = migrate(o);
  return { version: 1, seed: m.seed, rng: new Rng(m.rng), L: m.L, heroId: m.heroId, week: m.week, ws: null, retired: m.retired, retirement: m.retirement || null, log: m.log || [], paper: m.paper || null };
}

/** 古いセーブを今の形に直す（版が上がったらここに足す） */
function migrate(o) {
  if (o.v > SAVE_VERSION) throw new Error("新しい版のセーブデータです。ページを更新してください");
  // 第2弾 N1：球種がまだない投手に配る（選手の番号から決まるので、何度読み込んでも同じ）
  for (const p of Object.values(o.L.players || {})) ensurePitches(p);
  // 第2弾 2d：生活とお金（ファン数・イメージ・住まいなど）／第2弾 2g：slotLog → practiceLog 引き継ぎ
  if (o.L.players && o.L.players[o.heroId]) ensureLife(o.L.players[o.heroId]);  // ensureLife の中で ensureExp（経験点・かけら）も補う
  if (o.L.players && o.L.players[o.heroId]) {
    const p3Rng = Rng.fromSeed(`p3-${o.heroId}`);
    ensurePhase3(o.L.players[o.heroId], CONFIG, () => p3Rng.next());
  }
  // 第2弾 N9 T-011：作戦の傾向が欠けている古いセーブを補う
  if (o.L.players && o.L.players[o.heroId] && (!o.L.players[o.heroId].tendencies || typeof o.L.players[o.heroId].tendencies !== "object")) {
    o.L.players[o.heroId].tendencies = {};
  }
  // 第2弾 N5：投手の特殊能力。前のセーブの架空の投手に、選手の番号から決まる乱数で持たせる
  if (o.L && !o.L.pitcherSkills) {
    for (const p of Object.values(o.L.players || {})) if (p.role === "p" && !p.hero && !p.skills) rollNpcSkills(Rng.fromSeed(`pskill-${p.id}`), p);
    o.L.pitcherSkills = true;
  }
  // 第2弾 N9：因縁の相手の相手球団が欠けているセーブを補う
  for (const p of Object.values(o.L.players || {})) {
    if (p.skills && p.skills.rival && p.rivalTeam == null) p.rivalTeam = pickRivalTeam(Rng.fromSeed(`rival-${p.id}`), p);
  }
  // 第2弾 2f T-015：主人公の性別・外見が欠けている古いセーブを補う（男性・シードの外見）
  const hero = o.L && o.L.players && o.L.players[o.heroId];
  if (hero) {
    if (hero.gender !== "male" && hero.gender !== "female") {
      hero.gender = hero.look?.gender === "female" ? "female" : "male";
    }
    const baseLook = lookFromSeed(hero.id, { gender: hero.gender, age: hero.age, role: hero.role }, CONFIG);
    hero.look = hero.look ? normalizeLook({ ...hero.look, gender: hero.gender }, baseLook, CONFIG) : baseLook;
    if (hero.life && hero.life.doctorOffer && !hero.life.injury) hero.life.doctorOffer = null;
    if (hero.life) {
      const my = hero.life.multiYear;
      if (!my || typeof my !== "object" || !my.years || !my.left || my.left <= 0) {
        hero.life.multiYear = null;
      }
      if (hero.life.partner) ensurePartnerPrefs(hero.life.partner, CONFIG);
      if (hero.life.meetOffer) ensurePartnerPrefs(hero.life.meetOffer, CONFIG);
    }
    hero.forte = hero.forte && typeof hero.forte === "object"
      ? normalizeForte(hero.forte, hero.role, CONFIG)
      : { strong: [], weak: [] };
  }
  // 第2弾 2f T-029：古いセーブでも全12球団に1人ずつキャプテンを補完（rng は消費しない）
  if (o.L && Array.isArray(o.L.teams)) ensureAllCaptains(o.L, CONFIG);
  // 第2弾 2f T-032：国際大会の履歴を補完
  if (o.L && !Array.isArray(o.L.intlHistory)) o.L.intlHistory = [];
  return o;
}

export function serialize(G) {
  return JSON.stringify(toSaveObject(G));
}

export function deserialize(json) {
  return fromSaveObject(JSON.parse(json));
}

// ---------------------------------------------------------------- 圧縮（書き出し文字列・端末内の保存）

function toBase64(bytes) {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

function fromBase64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

/** 文字列を圧縮して、コピーしやすい文字列にする */
export async function compress(text) {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream === "undefined") return "R" + toBase64(bytes); // 圧縮できない環境
  return "Z" + toBase64(await pipe(bytes, new CompressionStream("deflate-raw")));
}

export async function decompress(packed) {
  const kind = packed[0], body = packed.slice(1);
  if (kind === "R") return new TextDecoder().decode(fromBase64(body));
  if (kind === "Z") {
    if (typeof DecompressionStream === "undefined") throw new Error("この端末では読み込めません");
    return new TextDecoder().decode(await pipe(fromBase64(body), new DecompressionStream("deflate-raw")));
  }
  throw new Error("セーブデータの形が正しくありません");
}

/** 書き出し用の文字列 */
export async function exportString(G) {
  return EXPORT_PREFIX + (await compress(serialize(G)));
}

/** 書き出した文字列から選手生活に戻す。前後の空白や改行は無視する */
export async function importString(str) {
  const s = String(str || "").replace(/\s+/g, "");
  if (!s.startsWith(EXPORT_PREFIX)) throw new Error("「YML1.」で始まる文字列を貼り付けてください");
  let json;
  try {
    json = await decompress(s.slice(EXPORT_PREFIX.length));
  } catch {
    throw new Error("文字列が途中で切れているか、形が正しくありません");
  }
  return deserialize(json);
}

/** タイトル画面に出す概要 */
export function saveSummary(G, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const t = cfg.teams[p.teamId];
  const st = cfg.statuses.find((s) => s.id === p.life.status);
  const c = p.c;
  const pit = p.role === "p";
  const eraT = (s) => (s.out ? era(s).toFixed(2) : "—");
  return {
    name: p.name,
    team: t.city + t.nickname,
    year: G.L.year,
    week: G.week,
    age: p.age,
    status: st ? (pit ? statusLabel(p, cfg) : st.name) : "",
    overall: overall(p),
    career: pit
      ? c.g ? `一軍通算 ${c.g}登板 ${c.w}勝${c.l}敗${c.sv ? ` ${c.sv}S` : ""} 防御率${eraT(c)}` : p.fs && p.fs.g ? `一軍登板なし・二軍 今季${p.fs.g}登板 防御率${eraT(p.fs)}` : "一軍登板なし"
      : c.g
      ? `一軍通算 ${c.g}試合 打率${f3(avg(c))} ${c.hr || 0}本`
      : p.fs && p.fs.g ? `一軍出場なし・二軍 今季${p.fs.g}試合 打率${f3(avg(p.fs))} ${p.fs.hr || 0}本` : "一軍出場なし", // 二軍暮らしでも何もしていないように見えないように
    retired: !!G.retired,
    savedAt: Date.now(),
  };
}
