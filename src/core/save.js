// セーブデータの形。DOM は使わない（Node でも動く）。
// 端末内の保存（localStorage）は src/ui/storage.js が受け持つ
import { Rng } from "./rng.js";
import { CONFIG, weeksPerYear } from "./config.js";
import { phaseWeek } from "./calendar.js";
import { overall } from "./league/player.js";
import { avg, era, f3, ensureTwoWayStats, batStatsOf, pitStatsOf } from "./league/stats.js";
import { statusLabel } from "./hero/trust.js";
import { ensurePitches } from "./league/pitches.js";
import { ensureLife } from "./hero/life.js";
import { rollNpcSkills, pickRivalTeam } from "./league/skills.js";
import { lookFromSeed, normalizeLook } from "./look.js";
import { ensureAllCaptains } from "./hero/captain.js";
import { normalizeForte } from "./hero/abilities.js";
import { ensurePartnerPrefs } from "./hero/family.js";
import { ensurePhase3 } from "./hero/hobbyCraftLab.js";
import { ensureOuting } from "./hero/outing.js";
import { absWeekOf } from "./hero/items.js";
import { ensureRecords, ensureHeroRecordState } from "./league/records.js";
import { ensurePosBattle } from "./hero/posBattle.js";
import { ensureAchievements, backfillAchievements } from "./hero/achievements.js";
import { ensureAlbum, backfillAlbum } from "./hero/album.js";
import { ensureTeamEvents } from "./hero/teamEvents.js";
import { ensureDisciple } from "./hero/disciple.js";
import { ensureManagers } from "./league/managers.js";

export const SAVE_VERSION = 1;
const EXPORT_PREFIX = "YML1."; // 書き出した文字列の頭につける目印

// 旧41週の暦（古いセーブを新しい暦の同じ時期・同じ位置へ読み替えるために保持）
const OLD_CALENDAR_41 = [
  ["selfTraining", 2],
  ["springCamp", 4],
  ["exhibition", 3],
  ["seasonFirst", 8],
  ["interleague", 3],
  ["allStar", 1],
  ["seasonSecond", 13],
  ["postseason", 2],
  ["fallCamp", 2],
  ["offseason", 3],
];

/** 旧41週の週番号を、現在の暦の同じ時期・同じ位置の週番号へ読み替える */
export function remapWeek41(oldWeek, cfg = CONFIG) {
  if (!Number.isFinite(oldWeek)) return oldWeek;
  let w = Math.max(0, Math.min(40, Math.floor(oldWeek)));
  for (const [phaseId, len] of OLD_CALENDAR_41) {
    if (w < len) return phaseWeek(phaseId, w, cfg);
    w -= len;
  }
  return phaseWeek("offseason", -1, cfg);
}

function remapCalendarFields(o, cfg = CONFIG) {
  const mapW = (w) => remapWeek41(w, cfg);
  if (typeof o.week === "number") o.week = mapW(o.week);
  if (Array.isArray(o.log)) {
    for (const n of o.log) if (n && typeof n.week === "number") n.week = mapW(n.week);
  }
  if (o.paper) {
    if (Array.isArray(o.paper.issues)) {
      for (const x of o.paper.issues) if (x && typeof x.week === "number") x.week = mapW(x.week);
    }
    if (Array.isArray(o.paper.archive)) {
      for (const x of o.paper.archive) if (x && typeof x.week === "number") x.week = mapW(x.week);
    }
  }
  const hero = o.L && o.L.players && o.L.players[o.heroId];
  const life = hero && hero.life;
  if (!life) return;

  if (life.p3ActWeek && typeof life.p3ActWeek.week === "number") {
    life.p3ActWeek.week = mapW(life.p3ActWeek.week);
  }
  if (life.contract && typeof life.contract.holdWeek === "number") {
    life.contract.holdWeek = mapW(life.contract.holdWeek);
  }
  if (Array.isArray(life.recent)) {
    for (const r of life.recent) if (r && typeof r.week === "number") r.week = mapW(r.week);
  }
  if (life.scandal && typeof life.scandal.week === "number") {
    life.scandal.week = mapW(life.scandal.week);
  }
  if (life.dilemma && typeof life.dilemma.week === "number") {
    life.dilemma.week = mapW(life.dilemma.week);
  }
  if (Array.isArray(life.dilemmaLog)) {
    for (const d of life.dilemmaLog) if (d && typeof d.week === "number") d.week = mapW(d.week);
  }
  if (life.doctorOffer && typeof life.doctorOffer.week === "number") {
    life.doctorOffer.week = mapW(life.doctorOffer.week);
  }
  if (life.captainOffer && typeof life.captainOffer.week === "number") {
    life.captainOffer.week = mapW(life.captainOffer.week);
  }
  if (life.mountainCampOffer && typeof life.mountainCampOffer.week === "number") {
    life.mountainCampOffer.week = mapW(life.mountainCampOffer.week);
  }
  if (life.encounterPending && typeof life.encounterPending.week === "number") {
    life.encounterPending.week = mapW(life.encounterPending.week);
  }
  if (life.managerInterview && typeof life.managerInterview.week === "number") {
    life.managerInterview.week = mapW(life.managerInterview.week);
  }
  if (life.teamEvents?.pending && typeof life.teamEvents.pending.week === "number") {
    life.teamEvents.pending.week = mapW(life.teamEvents.pending.week);
  }
  if (life.discipleOffer && typeof life.discipleOffer.week === "number") {
    life.discipleOffer.week = mapW(life.discipleOffer.week);
  }
  if (life.posBattle && typeof life.posBattle === "object") {
    const pb = life.posBattle;
    if (pb.pending && typeof pb.pending.week === "number") pb.pending.week = mapW(pb.pending.week);
    if (pb.showdown && typeof pb.showdown.week === "number") pb.showdown.week = mapW(pb.showdown.week);
    if (pb.injuryBoostWeek && typeof pb.injuryBoostWeek.week === "number") pb.injuryBoostWeek.week = mapW(pb.injuryBoostWeek.week);
  }
  if (life.encounters && typeof life.encounters === "object") {
    for (const st of Object.values(life.encounters)) {
      if (st && typeof st.lastWeek === "number") st.lastWeek = mapW(st.lastWeek);
    }
  }
  if (life.items && typeof life.items === "object") {
    if (life.items.key && typeof life.items.key === "object") {
      for (const meta of Object.values(life.items.key)) {
        if (meta && typeof meta.week === "number") meta.week = mapW(meta.week);
      }
    }
    if (life.items.usedWeek && typeof life.items.usedWeek.abs === "number") {
      const oldAbs = life.items.usedWeek.abs;
      const oldYear = Math.floor(oldAbs / 41) + 1;
      const oldW = ((oldAbs % 41) + 41) % 41;
      life.items.usedWeek.abs = absWeekOf(oldYear, mapW(oldW), cfg);
    }
    if (Array.isArray(life.items.effects) && o.L && typeof o.L.year === "number" && typeof o.week === "number") {
      const curAbs = absWeekOf(o.L.year, o.week, cfg);
      for (const ef of life.items.effects) {
        if (ef && typeof ef.until === "number" && typeof ef.left === "number" && curAbs != null) {
          ef.until = curAbs + Math.max(1, ef.left) - 1;
        }
      }
    }
  }
  if (typeof life.lastBirthWeek === "number") {
    const yr = Math.floor(life.lastBirthWeek / 100);
    const wk = life.lastBirthWeek % 100;
    life.lastBirthWeek = yr * 100 + mapW(wk);
  }
  if (life.achievements && typeof life.achievements === "object") {
    for (const rec of Object.values(life.achievements)) {
      if (rec && typeof rec.week === "number") rec.week = mapW(rec.week);
    }
  }
  if (Array.isArray(life.album)) {
    for (const e of life.album) {
      if (e && typeof e.week === "number") e.week = mapW(e.week);
    }
  }
}

/** 選手生活をセーブ用のただのオブジェクトにする（週の途中ではセーブしない） */
export function toSaveObject(G) {
  if (G.ws) throw new Error("週の途中はセーブできない");
  return {
    v: SAVE_VERSION,
    cal: weeksPerYear(CONFIG),
    seed: G.seed,
    rng: G.rng.getState(),
    L: G.L,
    heroId: G.heroId,
    week: G.week,
    retired: !!G.retired,
    retirement: G.retirement || null,
    ...(G.legacy ? { legacy: G.legacy } : {}),
    log: G.log || [],
    paper: G.paper || null,
    savedAt: Date.now(),
  };
}

/** セーブ用のオブジェクトから選手生活に戻す */
export function fromSaveObject(o) {
  if (!o || typeof o !== "object" || !o.L || !Array.isArray(o.rng)) throw new Error("セーブデータの形が正しくありません");
  const m = migrate(o);
  return {
    version: 1,
    seed: m.seed,
    rng: new Rng(m.rng),
    L: m.L,
    heroId: m.heroId,
    week: m.week,
    ws: null,
    retired: m.retired,
    retirement: m.retirement || null,
    ...(m.legacy ? { legacy: m.legacy } : {}),
    log: m.log || [],
    paper: m.paper || null,
  };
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
    ensureOuting(o.L.players[o.heroId]);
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
    if (hero.life && hero.life.injuryRiskUntilWeek != null && !Number.isFinite(hero.life.injuryRiskUntilWeek)) {
      hero.life.injuryRiskUntilWeek = null;
    }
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
    if (hero.twoWay) {
      ensureTwoWayStats(hero);
      if (hero.role === "p" && !hero.subPos) {
        hero.subPos = CONFIG.hero?.twoWay?.pitcherFieldPos || CONFIG.outfieldPos || "外野手";
      }
    }
  }
  // 第2弾 2f T-029：古いセーブでも全12球団に1人ずつキャプテンを補完（rng は消費しない）
  if (o.L && Array.isArray(o.L.teams)) ensureAllCaptains(o.L, CONFIG);
  // T-055：古いセーブに全12球団の監督を補完（since はその年、rng 非消費）
  if (o.L && Array.isArray(o.L.teams)) ensureManagers(o.L, CONFIG, o.seed);
  // 第2弾 2f T-032：国際大会の履歴を補完
  if (o.L && !Array.isArray(o.L.intlHistory)) o.L.intlHistory = [];
  // T-051：古いセーブにリーグ記録の本を補完（rng は消費しない）
  if (o.L) ensureRecords(o.L, CONFIG);
  if (hero && hero.life) ensureHeroRecordState(hero, o.L?.year ?? null);
  // T-052：古いセーブにポジション争いを補完（rng は消費しない）
  if (hero && hero.life) ensurePosBattle(o.L, hero, o.week || 0, CONFIG);
  // T-053：古いセーブは読み込み時点で取れている実績をまとめて付ける（ごほうびなし・rng 非消費）
  if (hero && hero.life) {
    if (!hero.life.achievements || typeof hero.life.achievements !== "object" || Array.isArray(hero.life.achievements)) {
      backfillAchievements({ L: o.L, heroId: o.heroId, week: o.week || 0, paper: o.paper || null, legacy: o.legacy || null }, CONFIG);
    } else {
      ensureAchievements(hero);
    }
    if (o.legacy && typeof o.legacy === "object") {
      if (!o.legacy.reported || typeof o.legacy.reported !== "object") {
        o.legacy.reported = { combined: {}, ageSurpass: {} };
      } else {
        o.legacy.reported.combined = o.legacy.reported.combined || {};
        o.legacy.reported.ageSurpass = o.legacy.reported.ageSurpass || {};
      }
      if (!o.legacy.commentState || typeof o.legacy.commentState !== "object") {
        o.legacy.commentState = { year: 0, count: 0, lastWeek: -99 };
      }
    }
    // T-056：古いセーブは年が分かる記録からアルバムを補完（rng 非消費）
    if (!Array.isArray(hero.life.album)) {
      backfillAlbum({ L: o.L, heroId: o.heroId, week: o.week || 0 }, CONFIG);
    } else {
      ensureAlbum(hero);
    }
    ensureTeamEvents(hero);
    ensureDisciple(hero);
  }
  // T-043：41週時代のセーブを新しい暦へ読み替える（1回限り）
  const calNow = weeksPerYear(CONFIG);
  if (!o.cal || o.cal === 41) {
    if (calNow !== 41) remapCalendarFields(o, CONFIG);
    o.cal = calNow;
  }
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
  const baseCareer = pit
    ? c.g ? `一軍通算 ${c.g}登板 ${c.w}勝${c.l}敗${c.sv ? ` ${c.sv}S` : ""} 防御率${eraT(c)}` : p.fs && p.fs.g ? `一軍登板なし・二軍 今季${p.fs.g}登板 防御率${eraT(p.fs)}` : "一軍登板なし"
    : c.g
    ? `一軍通算 ${c.g}試合 打率${f3(avg(c))} ${c.hr || 0}本`
    : p.fs && p.fs.g ? `一軍出場なし・二軍 今季${p.fs.g}試合 打率${f3(avg(p.fs))} ${p.fs.hr || 0}本` : "一軍出場なし"; // 二軍暮らしでも何もしていないように見えないように
  let subCareer = "";
  if (p.twoWay) {
    const subC = pit ? batStatsOf(p, "c") : pitStatsOf(p, "c");
    if (subC && subC.g > 0) {
      subCareer = pit
        ? ` ／ 打者 ${subC.g}試合 打率${f3(avg(subC))} ${subC.hr || 0}本`
        : ` ／ 投手 ${subC.g}登板 ${subC.w}勝${subC.l}敗 防御率${eraT(subC)}`;
    }
  }
  return {
    name: p.name,
    team: t.city + t.nickname,
    year: G.L.year,
    week: G.week,
    age: p.age,
    status: st ? (pit ? statusLabel(p, cfg) : st.name) : "",
    overall: overall(p),
    career: baseCareer + subCareer,
    retired: !!G.retired,
    savedAt: Date.now(),
  };
}
