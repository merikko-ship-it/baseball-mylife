// 二世選手（T-057）：親の情報の引き継ぎ・記録継承・親子の比較・解説コメント・節目判定
// DOM 不使用・本筋 G.rng 非消費（引き継ぎ抽選・コメントは独立シード Rng.fromSeed を使用）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { familyName } from "../names.js";
import { lookFromSeed, normalizeLook, generatePersonFromSeed } from "../look.js";
import { clamp } from "../league/player.js";
import { avg, era, f3, batStatsOf, pitStatsOf, addStats, blankBatting, blankPitching } from "../league/stats.js";
import { skillDef, gradeValue, forRole, pickRivalTeam } from "../league/skills.js";
import { ensureRecords, RECORD_DEFS } from "../league/records.js";
import { ensurePhase3 } from "./hobbyCraftLab.js";
import { buildHallAlbum } from "./album.js";

const round3 = (v) => Math.round(v * 1000) / 1000;
const round2 = (v) => Math.round(v * 100) / 100;

/** 引退した選手データから、プロを目指せる子どもの一覧を返す */
export function legacyChildren(G) {
  const p = G?.L?.players?.[G?.heroId];
  const kids = p?.life?.children;
  return Array.isArray(kids) ? kids.filter((c) => c && c.name) : [];
}

/** 引退画面から「子どもがプロを目指す」を始められるか */
export function canStartSecondGen(G) {
  return Boolean(G?.retired && legacyChildren(G).length > 0);
}

/** 親の見た目の一部（肌色・髪色・目か眉のどちらか）を子に引き継ぐ */
export function inheritLookFromParent(parentLook, child, seed, cfg = CONFIG) {
  const rng = Rng.fromSeed(`legacy-look:${seed ?? child?.name ?? "child"}`);
  const childGen = generatePersonFromSeed("child", {
    seed: child?.name || seed || "child",
    age: 18,
  }, cfg);
  const gender = childGen.gender === "female" ? "female" : "male";
  const base = lookFromSeed(seed ?? child?.name ?? "child", { gender, age: 18, role: "f" }, cfg);
  if (!parentLook || typeof parentLook !== "object") {
    return normalizeLook({ ...base, beard: "none" }, base, cfg);
  }
  const patch = {
    ...base,
    gender,
    beard: "none",
  };
  if (parentLook.skinTone) patch.skinTone = parentLook.skinTone;
  if (parentLook.hairColor) patch.hairColor = parentLook.hairColor;
  if (rng.chance(0.5)) {
    if (parentLook.eyes) patch.eyes = parentLook.eyes;
  } else if (parentLook.brows) {
    patch.brows = parentLook.brows;
  }
  return normalizeLook(patch, base, cfg);
}

/** 現在のリーグ記録から、次の世代へ引き継ぐレコード表を作る */
export function extractLegacyRecords(G, cfg = CONFIG) {
  const L = G?.L;
  if (!L) return {};
  const recs = ensureRecords(L, cfg) || {};
  const hero = L.players?.[G.heroId];
  const heroName = hero?.name || G?.retirement?.name || "";
  const out = {};
  for (const def of RECORD_DEFS) {
    const r = recs[def.id];
    if (!r) continue;
    const isThisParent = r.heroId != null && r.heroId === G.heroId;
    const entry = {
      value: r.value,
      holder: isThisParent ? heroName : r.holder,
      teamId: r.teamId ?? null,
      year: null, // 新しい時代では歴代記録として扱う
    };
    if (isThisParent) entry.parentHolder = true;
    out[def.id] = entry;
  }
  return out;
}

/** 新しいリーグの L.records に、親の時代から引き継いだ記録を入れる */
export function applyLegacyRecords(L, legacy, cfg = CONFIG) {
  if (!L) return ensureRecords(L, cfg);
  const src = legacy?.inheritedRecords || legacy?.records;
  if (src && typeof src === "object") {
    const next = {};
    for (const def of RECORD_DEFS) {
      const r = src[def.id];
      if (!r || typeof r !== "object") continue;
      next[def.id] = {
        value: r.value,
        holder: r.holder,
        teamId: r.teamId ?? null,
        year: r.year ?? null,
        ...(r.parentHolder ? { parentHolder: true } : {}),
      };
    }
    L.records = next;
  }
  return ensureRecords(L, cfg);
}

function buildParentByAge(p, role) {
  const byAge = {};
  const hist = Array.isArray(p?.history) ? p.history.slice().sort((a, b) => (a.year || 0) - (b.year || 0)) : [];
  let cumH = 0;
  let cumHr = 0;
  let cumW = 0;
  let cumSv = 0;
  for (const x of hist) {
    if (!x || !Number.isFinite(x.age) || !x.s) continue;
    const s = x.s;
    if (role === "p") {
      cumW += s.w || 0;
      cumSv += s.sv || 0;
      const prev = byAge[x.age];
      const out = (prev?.out || 0) + (s.out || 0);
      const er = (prev?.er || 0) + (s.er || 0);
      const w = (prev?.w || 0) + (s.w || 0);
      const sv = (prev?.sv || 0) + (s.sv || 0);
      const g = (prev?.g || 0) + (s.g || 0);
      byAge[x.age] = {
        g,
        w,
        sv,
        out,
        er,
        era: out > 0 ? round2((er * 27) / out) : null,
        cumW,
        cumSv,
      };
    } else {
      cumH += s.h || 0;
      cumHr += s.hr || 0;
      const prev = byAge[x.age];
      const ab = (prev?.ab || 0) + (s.ab || 0);
      const h = (prev?.h || 0) + (s.h || 0);
      const hr = (prev?.hr || 0) + (s.hr || 0);
      const g = (prev?.g || 0) + (s.g || 0);
      byAge[x.age] = {
        g,
        ab,
        h,
        hr,
        avg: ab > 0 ? round3(h / ab) : null,
        cumH,
        cumHr,
      };
    }
  }
  return byAge;
}

function compactCareerStats(career, role) {
  const c = career || {};
  if (role === "p") {
    return {
      g: c.g || 0,
      gs: c.gs || 0,
      w: c.w || 0,
      l: c.l || 0,
      sv: c.sv || 0,
      hld: c.hld || 0,
      out: c.out || 0,
      er: c.er || 0,
      so: c.so || 0,
    };
  }
  return {
    g: c.g || 0,
    ab: c.ab || 0,
    h: c.h || 0,
    hr: c.hr || 0,
    rbi: c.rbi || 0,
    sb: c.sb || 0,
  };
}

function extractInheritableParentSkills(p, role, cfg = CONFIG) {
  const out = {};
  if (!p?.skills || typeof p.skills !== "object") return out;
  const down = cfg.legacy?.gradeStepDown ?? 1;
  for (const [id, val] of Object.entries(p.skills)) {
    const def = skillDef(id, cfg);
    if (!def || !forRole(def, role)) continue;
    if (def.kind === "minus" || def.kind === "super" || def.heroOnly) continue;
    if (def.kind === "grade") {
      const idx = cfg.skills.grades.indexOf(val);
      // 1段下げても D (index 3) より上に残る段階のみ保持
      if (idx - down > 3) out[id] = val;
    } else if (def.kind === "plus" && val === true) {
      out[id] = true;
    }
  }
  return out;
}

/**
 * 引退した G から、二世用の軽量な親情報 G.legacy を作る（数KB以内）
 */
export function buildLegacyFromRetired(G, opts = {}, cfg = CONFIG) {
  const p = G?.L?.players?.[G?.heroId];
  if (!p) throw new Error("引退した選手が見つかりません");
  const r = G.retirement || {};
  const role = p.role === "p" ? "p" : "f";
  const Lcfg = cfg.legacy || {};

  const hist = Array.isArray(p.history) ? p.history : [];
  const rawCareer = r.career || hist.reduce((a, x) => addStats(a, x.s), role === "p" ? blankPitching() : blankBatting());
  const parentCareer = compactCareerStats(rawCareer, role);
  const rawCareer2 = p.twoWay
    ? (r.career2 || hist.reduce((a, x) => (x.s2 ? addStats(a, x.s2) : a), role === "p" ? blankBatting() : blankPitching()))
    : null;
  const parentCareer2 = rawCareer2 && (rawCareer2.g || 0) > 0
    ? compactCareerStats(rawCareer2, role === "p" ? "f" : "p")
    : null;

  const parentTitles = {};
  if (r.titles && typeof r.titles === "object") {
    for (const [k, v] of Object.entries(r.titles)) {
      if (v > 0) parentTitles[k] = v;
    }
  } else {
    for (const t of p.titles || []) {
      if (t?.name) parentTitles[t.name] = (parentTitles[t.name] || 0) + 1;
    }
  }

  const keys = role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
  const topCount = Lcfg.topAbilityCount ?? 2;
  const parentTopAbilities = keys
    .slice()
    .sort((a, b) => ((p.ab?.[b] ?? 0) - (p.ab?.[a] ?? 0)))
    .slice(0, topCount);

  const maxAlbum = Lcfg.parentAlbumMax ?? 24;
  const parentAlbumTitles = buildHallAlbum(p, cfg)
    .slice(0, maxAlbum)
    .map((e) => ({ year: e.year, age: e.age, title: e.title }));

  const lookSrc = p.look || null;
  const parentLook = lookSrc ? {
    gender: lookSrc.gender || p.gender || "male",
    bodyType: lookSrc.bodyType,
    skinTone: lookSrc.skinTone,
    hairColor: lookSrc.hairColor,
    hairStyle: lookSrc.hairStyle,
    eyes: lookSrc.eyes,
    brows: lookSrc.brows,
    eyewear: lookSrc.eyewear,
  } : null;

  const child = opts.child || null;
  return {
    generation: (G.legacy?.generation || 1) + 1,
    parentName: p.name,
    parentRole: role,
    parentTeamId: r.teamId ?? p.teamId,
    parentYears: r.years ?? hist.length,
    parentAge: r.age ?? p.age,
    parentHonor: r.honor || "",
    parentTitles,
    parentCareer,
    ...(parentCareer2 ? { parentCareer2 } : {}),
    parentByAge: buildParentByAge(p, role),
    parentAlbumTitles,
    parentTopAbilities,
    parentSkills: extractInheritableParentSkills(p, role, cfg),
    parentFans: Math.round(p.life?.fans || 0),
    parentLook,
    ...(child?.name ? { childName: child.name } : {}),
    inheritedRecords: extractLegacyRecords(G, cfg),
  };
}

/** セーブに入る軽量な G.legacy の形に整える（一時的な inheritedRecords は除く） */
export function sanitizeLegacyForSave(legacy, cfg = CONFIG) {
  if (!legacy || typeof legacy !== "object") return null;
  const out = structuredClone(legacy);
  delete out.inheritedRecords;
  delete out.records;
  if (!Array.isArray(out.parentAlbumTitles)) out.parentAlbumTitles = [];
  if (out.parentAlbumTitles.length > (cfg.legacy?.parentAlbumMax ?? 24)) {
    out.parentAlbumTitles = out.parentAlbumTitles.slice(0, cfg.legacy?.parentAlbumMax ?? 24);
  }
  if (!out.reported || typeof out.reported !== "object") {
    out.reported = { combined: {}, ageSurpass: {} };
  } else {
    out.reported.combined = out.reported.combined || {};
    out.reported.ageSurpass = out.reported.ageSurpass || {};
  }
  if (!out.commentState || typeof out.commentState !== "object") {
    out.commentState = { year: 0, count: 0, lastWeek: -99 };
  }
  return out;
}

/** ドラフト「おまかせ」時の球団選択（親の最終球団に重みを足す） */
export function pickLegacyDraftTeam(rng, parentTeamId, cfg = CONFIG) {
  const teams = cfg.teams || [];
  if (!teams.length) return 0;
  const wParent = cfg.legacy?.draftParentTeamWeight ?? 2.5;
  const weights = teams.map((t) => (t.id === parentTeamId ? wParent : 1));
  const idx = rng.weighted(weights);
  return teams[idx]?.id ?? 0;
}

/**
 * 新しい二世選手に親からの引き継ぎを適用する（本筋 G.rng 非消費）
 * - 同じ役割のときだけ：親の上位能力2つに初期値 +3、特殊能力1つ（段階は1段下）
 * - お金は引き継がない。代わりに工房の道具1段目を1つもらえる
 * - 親のファン数の5%を引き継ぐ
 */
export function applyLegacyInheritance(G, legacy, cfg = CONFIG) {
  const p = G?.L?.players?.[G?.heroId];
  if (!p || !legacy) return null;
  const Lcfg = cfg.legacy || {};
  const rng = Rng.fromSeed(`${G.seed}-legacy-inherit-${legacy.generation || 2}`);
  const sameRole = p.role === legacy.parentRole;

  const inheritedAbilities = [];
  if (sameRole && Array.isArray(legacy.parentTopAbilities)) {
    const bonus = Lcfg.abilityBonus ?? 3;
    const keys = p.role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
    for (const k of legacy.parentTopAbilities.slice(0, Lcfg.topAbilityCount ?? 2)) {
      if (!keys.includes(k) || typeof p.ab?.[k] !== "number") continue;
      p.ab[k] = clamp(Math.round(p.ab[k] + bonus), cfg.ability.min, cfg.ability.max);
      if (p.potBase) p.potBase[k] = p.ab[k];
      if (p.pot) p.pot[k] = Math.max(p.pot[k], p.ab[k]);
      inheritedAbilities.push(k);
    }
  }

  let inheritedSkill = null;
  if (sameRole && legacy.parentSkills && typeof legacy.parentSkills === "object") {
    p.skills = p.skills || {};
    const grades = cfg.skills.grades;
    const down = Lcfg.gradeStepDown ?? 1;
    const candidates = [];
    for (const [id, val] of Object.entries(legacy.parentSkills)) {
      const def = skillDef(id, cfg);
      if (!def || !forRole(def, p.role)) continue;
      if (def.kind === "minus" || def.kind === "super" || def.heroOnly) continue;
      if (def.kind === "grade") {
        const idx = grades.indexOf(val);
        const newIdx = idx - down;
        if (newIdx <= 3) continue; // D 以下は意味がない
        const curIdx = typeof p.skills[id] === "string" ? grades.indexOf(p.skills[id]) : 3;
        if (newIdx > curIdx) {
          candidates.push({ id, name: def.name, kind: "grade", value: grades[newIdx] });
        }
      } else if (def.kind === "plus" && val === true && p.skills[id] !== true) {
        candidates.push({ id, name: def.name, kind: "plus", value: true });
      }
    }
    if (candidates.length > 0) {
      const picked = rng.pick(candidates);
      p.skills[picked.id] = picked.value;
      if (picked.id === "rival" && p.rivalTeam == null) {
        p.rivalTeam = pickRivalTeam(rng, p, cfg);
      }
      inheritedSkill = { id: picked.id, name: picked.name, value: picked.value };
    }
  }

  // お金は引き継がず、親からの道具（工房の1段目）を1つ贈られる
  let inheritedGear = null;
  const p3Rng = Rng.fromSeed(`p3-${p.id}`);
  ensurePhase3(p, cfg, () => p3Rng.next());
  const workshops = cfg.lifeSystems?.craft?.workshops || [];
  const gearPool = p.role === "p"
    ? workshops.filter((w) => w.id === "glove" || w.id === "spike")
    : workshops;
  if (gearPool.length > 0) {
    const ws = rng.pick(gearPool);
    const tier = Lcfg.giftGearTier ?? 1;
    p.life.craft.gear[ws.id] = { tier, isGenuine: true, fromParent: true };
    inheritedGear = { id: ws.id, label: `${ws.itemLabel} Ⅰ`, tier };
  }

  // ファン数：親の5%を上乗せして始める
  const carryFans = Math.max(0, Math.round((legacy.parentFans || 0) * (Lcfg.fanCarryRate ?? 0.05)));
  if (carryFans > 0) {
    p.life.fans = (p.life.fans || 0) + carryFans;
  }

  const summary = {
    abilities: inheritedAbilities,
    skill: inheritedSkill,
    gear: inheritedGear,
    fans: carryFans,
  };
  if (G.legacy) G.legacy.inherited = summary;
  return summary;
}

/** 主人公の通算成績（過去年度 + 今季一軍。ポストシーズン等の二重計上を防ぐ） */
export function heroTotalStats(G, role = null) {
  const p = G?.L?.players?.[G?.heroId];
  if (!p) return null;
  const r = role || p.role;
  const useBat = r !== "p";
  const blank = useBat ? blankBatting : blankPitching;
  const histList = Array.isArray(p.history) ? p.history : [];
  const hist = histList.reduce((acc, x) => {
    const line = useBat
      ? (p.role === "p" ? x.s2 : x.s)
      : (p.role === "p" ? x.s : x.s2);
    return line ? addStats(acc, line) : acc;
  }, blank());
  const cObj = useBat ? batStatsOf(p, "c") : pitStatsOf(p, "c");
  const base = blank();
  for (const k of Object.keys(base)) {
    if (typeof base[k] === "number") {
      base[k] = Math.max(hist[k] || 0, cObj?.[k] || 0);
    }
  }
  const curYear = G?.L?.year;
  const alreadyClosed = G?.L?.phase === "post" || (curYear != null && histList.some((x) => x && x.year === curYear));
  const cur = !alreadyClosed ? (useBat ? batStatsOf(p, "s") : pitStatsOf(p, "s")) : null;
  return cur ? addStats(base, cur) : base;
}

/**
 * 成績「自分 › 親との比較」用データを返す
 */
export function compareWithParentAtAge(G, cfg = CONFIG) {
  const legacy = G?.legacy;
  const p = G?.L?.players?.[G?.heroId];
  if (!legacy || !p) return null;

  const sameRole = p.role === legacy.parentRole;
  const age = p.age;
  const parentSeason = sameRole ? (legacy.parentByAge?.[age] || null) : null;

  const isPit = p.role === "p";
  const curS = isPit ? (pitStatsOf(p, "s") || blankPitching()) : (batStatsOf(p, "s") || blankBatting());
  const curCareer = heroTotalStats(G, p.role) || (isPit ? blankPitching() : blankBatting());
  const curBatCareer = heroTotalStats(G, "f") || blankBatting();
  const curPitCareer = heroTotalStats(G, "p") || blankPitching();

  const parentCareer = legacy.parentCareer || {};
  const parentMainBat = legacy.parentRole === "p" ? (legacy.parentCareer2 || null) : parentCareer;
  const parentMainPit = legacy.parentRole === "p" ? parentCareer : (legacy.parentCareer2 || null);

  return {
    generation: legacy.generation || 2,
    parentName: legacy.parentName,
    parentRole: legacy.parentRole,
    parentTeamId: legacy.parentTeamId,
    sameRole,
    age,
    season: isPit
      ? {
          hero: { g: curS.g || 0, w: curS.w || 0, sv: curS.sv || 0, era: curS.out > 0 ? round2(era(curS)) : null },
          parent: parentSeason ? { g: parentSeason.g, w: parentSeason.w, sv: parentSeason.sv, era: parentSeason.era } : null,
        }
      : {
          hero: { g: curS.g || 0, h: curS.h || 0, hr: curS.hr || 0, avg: curS.ab > 0 ? round3(avg(curS)) : null },
          parent: parentSeason ? { g: parentSeason.g, h: parentSeason.h, hr: parentSeason.hr, avg: parentSeason.avg } : null,
        },
    cumAtAge: isPit
      ? {
          hero: { w: curCareer.w || 0, sv: curCareer.sv || 0 },
          parent: parentSeason ? { w: parentSeason.cumW, sv: parentSeason.cumSv } : null,
        }
      : {
          hero: { h: curCareer.h || 0, hr: curCareer.hr || 0 },
          parent: parentSeason ? { h: parentSeason.cumH, hr: parentSeason.cumHr } : null,
        },
    career: {
      bat: parentMainBat ? { hero: curBatCareer, parent: parentMainBat } : null,
      pit: parentMainPit ? { hero: curPitCareer, parent: parentMainPit } : null,
    },
    parentTitles: legacy.parentTitles || {},
    parentAlbumTitles: legacy.parentAlbumTitles || [],
  };
}

/** 実績「親を超えた」判定：通算の本塁打・安打・勝利のどれかで親を上回る */
export function hasSurpassedParentCareer(G, p) {
  const legacy = G?.legacy;
  if (!legacy || !p) return false;
  const pc = legacy.parentCareer || {};
  const pc2 = legacy.parentCareer2 || {};
  const batParent = legacy.parentRole === "p" ? pc2 : pc;
  const pitParent = legacy.parentRole === "p" ? pc : pc2;

  const batHero = heroTotalStats(G, "f") || blankBatting();
  const pitHero = heroTotalStats(G, "p") || blankPitching();

  if ((batParent.hr || 0) > 0 && (batHero.hr || 0) > batParent.hr) return true;
  if ((batParent.h || 0) > 0 && (batHero.h || 0) > batParent.h) return true;
  if ((pitParent.w || 0) > 0 && (pitHero.w || 0) > pitParent.w) return true;
  return false;
}

/**
 * 週末の親子節目判定（新聞の見出しとお知らせ用・本筋 G.rng 非消費）
 * 1) 親子で通算節目（100本塁打、1000安打、100勝など）
 * 2) 親の同じ年齢の数字を超えた
 */
export function checkLegacyNewsEvents(G, cfg = CONFIG) {
  const legacy = G?.legacy;
  const p = G?.L?.players?.[G?.heroId];
  if (!legacy || !p) return { events: [], news: [] };

  legacy.reported = legacy.reported || { combined: {}, ageSurpass: {} };
  legacy.reported.combined = legacy.reported.combined || {};
  legacy.reported.ageSurpass = legacy.reported.ageSurpass || {};

  const events = [];
  const news = [];
  const Lcfg = cfg.legacy || {};
  const ms = Lcfg.combinedMilestones || {};

  const batParent = legacy.parentRole === "p" ? (legacy.parentCareer2 || {}) : (legacy.parentCareer || {});
  const pitParent = legacy.parentRole === "p" ? (legacy.parentCareer || {}) : (legacy.parentCareer2 || {});
  const batHero = heroTotalStats(G, "f") || blankBatting();
  const pitHero = heroTotalStats(G, "p") || blankPitching();

  const combinedChecks = [
    { key: "hr", label: "本塁打", unit: "本", pVal: batParent.hr || 0, hVal: batHero.hr || 0, list: ms.hr || [] },
    { key: "h", label: "安打", unit: "安打", pVal: batParent.h || 0, hVal: batHero.h || 0, list: ms.h || [] },
    { key: "w", label: "勝利", unit: "勝", pVal: pitParent.w || 0, hVal: pitHero.w || 0, list: ms.w || [] },
    { key: "sv", label: "セーブ", unit: "セーブ", pVal: pitParent.sv || 0, hVal: pitHero.sv || 0, list: ms.sv || [] },
  ];

  for (const ck of combinedChecks) {
    if (ck.hVal <= 0 || ck.pVal <= 0) continue;
    const total = ck.pVal + ck.hVal;
    const passed = ck.list.filter((m) => ck.pVal < m && total >= m && !legacy.reported.combined[`${ck.key}:${m}`]);
    if (passed.length > 0) {
      const m = passed[passed.length - 1];
      for (const x of passed) legacy.reported.combined[`${ck.key}:${x}`] = true;
      const ev = {
        kind: "combined",
        stat: ck.key,
        milestone: m,
        label: `親子で通算${m}${ck.label}`,
        parentVal: ck.pVal,
        heroVal: ck.hVal,
        total,
        parentName: legacy.parentName,
      };
      events.push(ev);
      news.push({
        type: "legacy",
        kind: "combined",
        text: `【親子記録】${familyName(p.name)}と${legacy.parentName}さん（親）で親子通算${m}${ck.label}を達成！（親 ${ck.pVal}＋子 ${ck.hVal}）`,
      });
    }
  }

  // 同じ年齢のときの親のシーズン成績を超えたか（同役割のとき）
  if (p.role === legacy.parentRole) {
    const pAge = legacy.parentByAge?.[p.age];
    if (pAge) {
      const s = p.role === "p" ? pitStatsOf(p, "s") : batStatsOf(p, "s");
      if (s) {
        const ageChecks = p.role === "p"
          ? [
              { key: "w", label: "勝利", unit: "勝", hVal: s.w || 0, pVal: pAge.w || 0 },
              { key: "sv", label: "セーブ", unit: "セーブ", hVal: s.sv || 0, pVal: pAge.sv || 0 },
            ]
          : [
              { key: "hr", label: "本塁打", unit: "本", hVal: s.hr || 0, pVal: pAge.hr || 0 },
              { key: "h", label: "安打", unit: "安打", hVal: s.h || 0, pVal: pAge.h || 0 },
            ];
        for (const ac of ageChecks) {
          const repKey = `${p.age}:${ac.key}`;
          if (ac.pVal > 0 && ac.hVal > ac.pVal && !legacy.reported.ageSurpass[repKey]) {
            legacy.reported.ageSurpass[repKey] = true;
            const ev = {
              kind: "ageSurpass",
              age: p.age,
              stat: ac.key,
              label: ac.label,
              unit: ac.unit,
              heroVal: ac.hVal,
              parentVal: ac.pVal,
              parentName: legacy.parentName,
            };
            events.push(ev);
            news.push({
              type: "legacy",
              kind: "ageSurpass",
              text: `${p.age}歳の${ac.label}で${legacy.parentName}さん（親）の記録を超えた！（${ac.hVal}${ac.unit}／親 ${ac.pVal}${ac.unit}）`,
            });
          }
        }
      }
    }
  }

  return { events, news };
}

/**
 * 解説者になった親からの、試合あとの短いひと言（年に数回・本筋 G.rng 非消費）
 */
export function weeklyParentComment(G, perf, perf2, info, cfg = CONFIG) {
  const legacy = G?.legacy;
  const p = G?.L?.players?.[G?.heroId];
  if (!legacy || !p) return null;
  if (!info || (info.games !== "league" && info.games !== "interleague")) return null;

  const act = perf?.active;
  const act2 = perf2?.active;
  const bat = p.role === "p" ? act2 : act;
  const pit = p.role === "p" ? act : act2;
  const appearedBat = bat && (bat.pa || 0) > 0;
  const appearedPit = pit && (pit.g || 0) > 0;
  if (!appearedBat && !appearedPit) return null;

  const Lcfg = cfg.legacy || {};
  const st = legacy.commentState || (legacy.commentState = { year: 0, count: 0, lastWeek: -99 });
  const year = G.L?.year || 1;
  if (st.year !== year) {
    st.year = year;
    st.count = 0;
    st.lastWeek = -99;
  }
  if (st.count >= (Lcfg.commentMaxPerYear ?? 4)) return null;
  if (G.week - st.lastWeek < (Lcfg.commentCooldownWeeks ?? 4)) return null;

  const rng = Rng.fromSeed(`${G.seed}-legacy-comment-${year}-${G.week}`);
  if (!rng.chance(Lcfg.commentChance ?? 0.14)) return null;

  const nm = familyName(p.name);
  const parentShort = `${legacy.parentName}さん（親）`;
  let good = false;
  if (appearedPit && !appearedBat) {
    const eraWeek = pit.out > 0 ? (pit.er * 27) / pit.out : 99;
    good = (pit.w || 0) > 0 || (pit.sv || 0) > 0 || (pit.out >= 9 && eraWeek <= 3.0);
  } else if (appearedBat) {
    const avgWeek = bat.ab > 0 ? bat.h / bat.ab : 0;
    good = (bat.hr || 0) > 0 || avgWeek >= 0.3;
  }

  const praiseLines = p.role === "p"
    ? [
        `「今の腕の振りは良かったな。この調子で一球一球いこう」`,
        `「ピンチでも落ち着いていた。自信を持ってマウンドに立てばいい」`,
        `「自分のリズムで投げられていたな。次も楽しみだ」`,
      ]
    : [
        `「いいスイングができていたぞ。自分の間合いで振れている」`,
        `「狙い球を絞って振り切れていたな。見事な打撃だった」`,
        `「今の集中力を忘れなければ、数字は自然とついてくる」`,
      ];
  const adviceLines = p.role === "p"
    ? [
        `「少し力みが見えるぞ。低めを丁寧に突く基本に戻ろう」`,
        `「打たれたあとの切り替えが大事だ。次の登板で取り返せ」`,
        `「配球が単調になりかけている。捕手のサインを信じて投げろ」`,
      ]
    : [
        `「少し体が前に突っ込んでいるな。引きつけてセンター返しを意識しろ」`,
        `「結果が出ないときほど焦るな。自分のスイングを崩さないことだ」`,
        `「初球から受け身になっているぞ。思い切りよく振っていこう」`,
      ];

  const tone = good ? "praise" : "advice";
  const quote = rng.pick(good ? praiseLines : adviceLines);
  st.count += 1;
  st.lastWeek = G.week;

  return {
    type: "legacy",
    tone,
    speaker: parentShort,
    text: `解説席の${parentShort}から${nm}へひと言：${quote}`,
  };
}

/** 引退画面から選手作り画面へ渡す二世選手の下書き状態を作る */
export function buildSecondGenDraftState(G, child, cfg = CONFIG) {
  const p = G?.L?.players?.[G?.heroId];
  if (!p) throw new Error("引退した選手が見つかりません");
  const legacy = buildLegacyFromRetired(G, { child }, cfg);
  const fam = familyName(p.name) || "主人公";
  const giv = child?.name || "二世";
  const seed = `${G.seed || "g"}-${legacy.generation}-${giv}`;
  const look = inheritLookFromParent(legacy.parentLook, child, seed, cfg);

  return {
    role: "f",
    familyName: fam,
    givenName: giv,
    name: `${fam} ${giv}`,
    pos: "遊撃手",
    hand: "右投右打",
    type: "contact",
    pitches: [],
    forte: { strong: [], weak: [] },
    gender: look.gender,
    look,
    lookSeq: 1,
    legacy,
  };
}

export function formatCareerCompareLine(career, role) {
  if (!career) return "—";
  if (role === "p") {
    const e = career.out > 0 ? era(career).toFixed(2) : "—";
    return `${career.g || 0}登板 ${career.w || 0}勝${career.l || 0}敗${career.sv ? ` ${career.sv}S` : ""} 防御率${e} ${career.so || 0}奪三振`;
  }
  return `${career.g || 0}試合 打率${career.ab > 0 ? f3(avg(career)) : "—"} ${career.h || 0}安打 ${career.hr || 0}本 ${career.rbi || 0}打点`;
}
