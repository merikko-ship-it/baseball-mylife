// アイテム（大切な持ち物・消耗品・差し入れ・記念品の棚）：計算と状態管理のみ（DOM 不使用）
import { CONFIG, weeksPerYear } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";

const TITLE_SVG_MAP = {
  "首位打者": "title-battingAvg",
  "本塁打王": "title-homeRuns",
  "打点王": "title-rbi",
  "最多安打": "title-hits",
  "盗塁王": "title-steals",
  "最高出塁率": "title-obp",
  "最優秀防御率": "title-era",
  "最多勝": "title-wins",
  "最多奪三振": "title-strikeouts",
  "最多セーブ": "title-saves",
  "最多ホールド": "title-holds",
  "最優秀中継ぎ": "title-holds",
  "最高勝率": "title-wins",
  "MVP": "award-mvp",
  "新人王": "award-rookie",
  "ベストナイン": "award-bestNine",
  "守備の名手賞": "award-goldenGlove",
  "最優秀投手賞": "award-bestPitcher",
  "社会貢献賞": "charityMedal",
};

function resolveTitleSvgId(name) {
  if (typeof name !== "string") return null;
  let base = name.trim();
  if (!base) return null;
  base = base.replace(/\s*\d+回$/, "").replace(/（[^）]+）$/, "").replace(/\s*\d+回$/, "").trim();
  return TITLE_SVG_MAP[base] || null;
}

function unwrapHero(GOrP) {
  if (GOrP && GOrP.L && GOrP.L.players) {
    return { G: GOrP, p: GOrP.L.players[GOrP.heroId] || null };
  }
  return { G: null, p: GOrP || null };
}

export const keyItemDefs = (cfg = CONFIG) => cfg.items?.keyItems || [];
export const keyItemDef = (id, cfg = CONFIG) => keyItemDefs(cfg).find((x) => x.id === id) || null;
export const consumableDefs = (cfg = CONFIG) => cfg.items?.consumables || [];
export const consumableDef = (id, cfg = CONFIG) => consumableDefs(cfg).find((x) => x.id === id) || null;

/** 年・週を通算週番号にする */
export function absWeekOf(year, week, cfg = CONFIG) {
  if (!Number.isFinite(year) || !Number.isFinite(week)) return null;
  return (year - 1) * weeksPerYear(cfg) + week;
}

/**
 * 持ち物オブジェクト `p.life.items` を補完する。
 * 古いセーブの `p.life.legendNote === true` は `items.key.legendNote` へ移行する。
 */
export function ensureItems(p) {
  if (!p || !p.life) return null;
  const life = p.life;
  if (!life.items || typeof life.items !== "object") {
    life.items = { key: {}, bag: {}, effects: [], usedWeek: null };
  }
  const items = life.items;
  if (!items.key || typeof items.key !== "object") items.key = {};
  if (!items.bag || typeof items.bag !== "object") items.bag = {};
  if (!Array.isArray(items.effects)) items.effects = [];
  if (items.usedWeek && typeof items.usedWeek === "object") {
    if (!Array.isArray(items.usedWeek.ids)) items.usedWeek.ids = [];
  } else {
    items.usedWeek = null;
  }

  // 古いセーブ互換：legendNote を items.key.legendNote へ移す
  if (life.legendNote === true && !items.key.legendNote) {
    items.key.legendNote = { year: null, week: null, from: "引き継ぎ" };
  }
  if ("legendNote" in life) delete life.legendNote;

  for (const [id, cnt] of Object.entries(items.bag)) {
    const n = Math.floor(Number(cnt) || 0);
    if (n <= 0) delete items.bag[id];
    else items.bag[id] = n;
  }
  items.effects = items.effects.filter((e) => e && e.id && Number(e.left) > 0);
  return items;
}

// ---------------------------------------------------------------- 大切な持ち物

/** 指定した大切な持ち物を持っているか */
export function hasKeyItem(p, id) {
  const items = ensureItems(p);
  return Boolean(items && items.key && items.key[id]);
}

/** 指定した大切な持ち物の入手記録（持っていなければ null） */
export function getKeyItem(p, id) {
  const items = ensureItems(p);
  return (items && items.key && items.key[id]) || null;
}

/** 所持している大切な持ち物の一覧 [{ id, def, meta }] */
export function ownedKeyItems(p, cfg = CONFIG) {
  const items = ensureItems(p);
  if (!items) return [];
  const order = new Map(keyItemDefs(cfg).map((d, i) => [d.id, i]));
  return Object.entries(items.key)
    .sort(([a], [b]) => (order.get(a) ?? 999) - (order.get(b) ?? 999))
    .map(([id, meta]) => ({
      id,
      def: keyItemDef(id, cfg) || { id, name: meta?.name || id, emoji: "🎒", desc: meta?.desc || "", effect: {} },
      meta: meta || {},
    }));
}

/**
 * 大切な持ち物を渡す（1つずつ）。
 * すでに持っていれば null、新しく手に入れたらお知らせ1件を返す。
 */
export function giveKeyItem(GOrP, id, meta = {}, cfg = CONFIG) {
  const { G, p } = unwrapHero(GOrP);
  const items = ensureItems(p);
  if (!items || !id) return null;
  if (items.key[id]) return null;

  const def = keyItemDef(id, cfg);
  const name = def?.name || meta.name || id;
  items.key[id] = {
    year: meta.year ?? G?.L?.year ?? null,
    week: meta.week ?? G?.week ?? null,
    from: meta.from || "",
    ...(def ? {} : { name, ...(meta.desc ? { desc: meta.desc } : {}) }),
  };
  return {
    type: "item",
    action: "keyItem",
    itemId: id,
    text: meta.text || `大切な持ち物「${name}」を手に入れた！`,
  };
}

/** 大切な持ち物をなくす（消費など）。持っていて消せたら true */
export function removeKeyItem(p, id) {
  const items = ensureItems(p);
  if (!items || !items.key || !items.key[id]) return false;
  delete items.key[id];
  if (id === "legendNote" && p?.life && "legendNote" in p.life) delete p.life.legendNote;
  return true;
}

// ---------------------------------------------------------------- 消耗品（購入・所持・使用・効果）

export function consumableCount(p, id) {
  const items = ensureItems(p);
  return (items && items.bag && items.bag[id]) || 0;
}

export function totalConsumableCount(p, cfg = CONFIG) {
  const items = ensureItems(p);
  if (!items) return 0;
  return consumableDefs(cfg).reduce((s, d) => s + (items.bag[d.id] || 0), 0);
}

/** 消耗品を上限（maxStack=5）まで追加する */
export function addConsumable(p, id, n = 1, cfg = CONFIG) {
  const items = ensureItems(p);
  const def = consumableDef(id, cfg);
  if (!items || !def || n <= 0) return { added: 0, count: consumableCount(p, id), capped: false };
  const max = cfg.items?.maxStack ?? 5;
  const cur = items.bag[id] || 0;
  const next = Math.min(max, cur + n);
  const added = next - cur;
  if (next > 0) items.bag[id] = next;
  return { added, count: next, capped: cur + n > max };
}

/** 消耗品を買えるか { ok, reason } */
export function canBuyConsumable(p, id, cfg = CONFIG) {
  const def = consumableDef(id, cfg);
  if (!def || !p?.life) return { ok: false, reason: "そのアイテムはない" };
  const max = cfg.items?.maxStack ?? 5;
  if (consumableCount(p, id) >= max) return { ok: false, reason: "これ以上持てない" };
  if ((p.life.money ?? 0) < def.price) return { ok: false, reason: "お金が足りない" };
  return { ok: true, reason: null };
}

/** 消耗品を1個買う。できごとの文を返す */
export function buyConsumable(p, id, cfg = CONFIG) {
  const check = canBuyConsumable(p, id, cfg);
  if (!check.ok) throw new Error(check.reason);
  const def = consumableDef(id, cfg);
  p.life.money -= def.price;
  const res = addConsumable(p, id, 1, cfg);
  return `${def.name}を買った（所持 ${res.count}個）`;
}

function currentAbsWeek(GOrP, opts, cfg) {
  const { G } = unwrapHero(GOrP);
  const year = opts?.year ?? G?.L?.year ?? null;
  const week = opts?.week ?? G?.week ?? null;
  return absWeekOf(year, week, cfg);
}

function usedIdsThisWeek(items, curAbs) {
  const uw = items?.usedWeek;
  if (!uw || !Array.isArray(uw.ids)) return [];
  if (curAbs != null && uw.abs != null && uw.abs !== curAbs) return [];
  return uw.ids;
}

/** 今週その消耗品を使えるか { ok, reason } */
export function canUseConsumable(GOrP, id, opts = {}, cfg = CONFIG) {
  const { p } = unwrapHero(GOrP);
  const items = ensureItems(p);
  const def = consumableDef(id, cfg);
  if (!items || !def) return { ok: false, reason: "そのアイテムはない" };
  if ((items.bag[id] || 0) <= 0) return { ok: false, reason: "持っていない" };
  const curAbs = currentAbsWeek(GOrP, opts, cfg);
  if (usedIdsThisWeek(items, curAbs).includes(id)) {
    return { ok: false, reason: "今週はもう使った" };
  }
  return { ok: true, reason: null };
}

/** 今週使える消耗品が1つでもあるか */
export function hasUsableConsumable(GOrP, opts = {}, cfg = CONFIG) {
  return consumableDefs(cfg).some((d) => canUseConsumable(GOrP, d.id, opts, cfg).ok);
}

/**
 * 消耗品を1個使う（使った週の行動に効く）。
 * 1週につき1種類1個まで。`G.rng` は消費しない。
 */
export function useConsumable(GOrP, id, opts = {}, cfg = CONFIG) {
  const { G, p } = unwrapHero(GOrP);
  const check = canUseConsumable(GOrP, id, opts, cfg);
  if (!check.ok) throw new Error(check.reason);

  const items = ensureItems(p);
  const def = consumableDef(id, cfg);
  const eff = def.effect || {};
  const year = opts.year ?? G?.L?.year ?? 1;
  const week = opts.week ?? G?.week ?? 0;
  const curAbs = absWeekOf(year, week, cfg);

  // 個数を1減らす
  const nextCount = (items.bag[id] || 0) - 1;
  if (nextCount <= 0) delete items.bag[id];
  else items.bag[id] = nextCount;

  // 今週の使用済み記録
  const prevUsed = usedIdsThisWeek(items, curAbs);
  items.usedWeek = { abs: curAbs, ids: [...prevUsed, id] };

  const notes = [];
  let fatigueDelta = 0;
  if (typeof eff.fatigue === "number" && eff.fatigue !== 0) {
    const before = p.life.fatigue ?? 0;
    p.life.fatigue = clamp(before + eff.fatigue, cfg.fatigue.min, cfg.fatigue.max);
    fatigueDelta = Math.round((p.life.fatigue - before) * 10) / 10;
    notes.push(`疲労 ${Math.round(before)} → ${Math.round(p.life.fatigue)}`);
  }

  let conditionUp = false;
  if (typeof eff.conditionUpChance === "number" && eff.conditionUpChance > 0) {
    const useRng = opts.rng || Rng.fromSeed(`${G?.seed || "item"}-item-${year}-${week}-${id}`);
    const maxCond = (cfg.condition?.levels?.length || 5) - 1;
    if (useRng.chance(eff.conditionUpChance) && (p.life.condition ?? 2) < maxCond) {
      p.life.condition = (p.life.condition ?? 2) + 1;
      conditionUp = true;
      notes.push(`体調が「${cfg.condition.levels[p.life.condition]}」に上がった！`);
    } else {
      notes.push("体調は変わらなかった");
    }
  }

  let effectAdded = false;
  if (eff.growthMul || eff.injuryMul || eff.durationWeeks) {
    const dur = Math.max(1, eff.durationWeeks ?? 1);
    const until = curAbs != null ? curAbs + dur - 1 : null;
    const prev = items.effects.find((e) => e.id === id);
    if (prev) {
      prev.left = Math.max(prev.left || 0, dur);
      if (until != null) prev.until = prev.until != null ? Math.max(prev.until, until) : until;
    } else {
      items.effects.push({ id, until, left: dur });
    }
    effectAdded = true;
    if (eff.growthMul) notes.push(`今週の練習の伸び ×${eff.growthMul}`);
    if (eff.injuryMul) notes.push(`${dur}週間のケガのしやすさ ×${eff.injuryMul}`);
  }

  return {
    id,
    name: def.name,
    count: nextCount,
    fatigueDelta,
    conditionUp,
    effectAdded,
    text: `${def.name}を使った！（${notes.join("・")}）`,
  };
}

/** 発動中のアイテム効果一覧 [{ id, left, until, def }] */
export function activeEffects(GOrP, opts = {}, cfg = CONFIG) {
  const { p } = unwrapHero(GOrP);
  const items = ensureItems(p);
  if (!items) return [];
  const curAbs = opts.year != null && opts.week != null ? absWeekOf(opts.year, opts.week, cfg) : null;
  return items.effects
    .filter((e) => e && e.left > 0 && (curAbs == null || !Number.isFinite(e.until) || curAbs <= e.until))
    .map((e) => ({ id: e.id, left: e.left, until: e.until ?? null, def: consumableDef(e.id, cfg) }));
}

/** 週末に効果の残り週数を1減らし、今週の使用済み枠をリセットする */
export function tickItemEffects(p) {
  const items = ensureItems(p);
  if (!items) return;
  items.effects = items.effects
    .map((e) => ({ ...e, left: (e.left || 0) - 1 }))
    .filter((e) => e.left > 0);
  items.usedWeek = null;
}

// ---------------------------------------------------------------- 倍率ヘルパー

function mulFromKeyAndEffects(p, prop, cfg) {
  let mul = 1;
  for (const it of ownedKeyItems(p, cfg)) {
    const v = it.def?.effect?.[prop];
    if (typeof v === "number" && v > 0) mul *= v;
  }
  for (const ef of activeEffects(p, {}, cfg)) {
    const v = ef.def?.effect?.[prop];
    if (typeof v === "number" && v > 0) mul *= v;
  }
  return mul;
}

/** 大切な持ち物・消耗品による練習の伸びの倍率 */
export const itemGrowthMul = (p, cfg = CONFIG) => mulFromKeyAndEffects(p, "growthMul", cfg);
/** 消耗品によるケガのしやすさの倍率 */
export const itemInjuryMul = (p, cfg = CONFIG) => mulFromKeyAndEffects(p, "injuryMul", cfg);
/** 大切な持ち物による信頼度低下幅の倍率 */
export const itemTrustLossMul = (p, cfg = CONFIG) => mulFromKeyAndEffects(p, "trustLossMul", cfg);
/** 大切な持ち物によるやる気低下の速さの倍率 */
export const itemMotivationDropMul = (p, cfg = CONFIG) => mulFromKeyAndEffects(p, "motivationDropMul", cfg);

// ---------------------------------------------------------------- ファンからの差し入れ

/**
 * ファンが minFans（5000）以上のとき、週ごとに一定確率（3%）で消耗品を1個もらう。
 * `G.rng` は消費しない。
 */
export function weeklyFanGift(GOrP, rng = null, cfg = CONFIG, opts = {}) {
  const { G, p } = unwrapHero(GOrP);
  const G_CFG = cfg.items?.gift;
  if (!p?.life || !G_CFG) return [];
  if ((p.life.fans || 0) < G_CFG.minFans) return [];

  const year = opts.year ?? G?.L?.year ?? 1;
  const week = opts.week ?? G?.week ?? 0;
  const useRng = rng || Rng.fromSeed(`${G?.seed || "gift"}-fangift-${year}-${week}`);
  if (!useRng.chance(G_CFG.chance)) return [];

  const max = cfg.items?.maxStack ?? 5;
  const pool = (G_CFG.pool || []).filter((id) => consumableDef(id, cfg) && consumableCount(p, id) < max);
  if (!pool.length) return [];

  const picked = useRng.pick(pool);
  const def = consumableDef(picked, cfg);
  addConsumable(p, picked, 1, cfg);
  return [{
    type: "item",
    action: "fanGift",
    itemId: picked,
    text: `ファンからの差し入れで「${def.name}」をもらった！`,
  }];
}

// ---------------------------------------------------------------- 記念品の棚（保存せず記録から毎回作る）

/**
 * 今の記録（タイトル・表彰・社会貢献賞・国際大会金メダル・節目の記録）から記念品の棚を組み立てる。
 */
export function buildTrophyShelf(p, cfg = CONFIG) {
  if (!p) return { items: [], total: 0, byYear: [] };
  const items = [];

  // 1. タイトル・表彰・社会貢献賞
  for (const t of p.titles || []) {
    const svgId = resolveTitleSvgId(t?.name);
    if (!svgId) continue;
    items.push({
      kind: svgId === "charityMedal" ? "charity" : svgId.startsWith("award-") ? "award" : "title",
      svgId,
      label: t.name,
      year: Number.isFinite(t.year) ? t.year : null,
      number: null,
    });
  }

  // 2. 国際大会の金メダル
  const intlRecs = p.life?.intl?.records || [];
  let goldCount = 0;
  for (const r of intlRecs) {
    if (r?.placement === "champion") {
      goldCount++;
      items.push({
        kind: "intl",
        svgId: "intl-goldMedal",
        label: "国際大会 優勝",
        year: Number.isFinite(r.year) ? r.year : null,
        number: null,
      });
    }
  }
  if (goldCount === 0 && (p.life?.intl?.champions || 0) > 0) {
    for (let i = 0; i < p.life.intl.champions; i++) {
      items.push({ kind: "intl", svgId: "intl-goldMedal", label: "国際大会 優勝", year: null, number: null });
    }
  }

  // 3. 節目の記録のボール（数字入り）
  const isPit = p.role === "p";
  const msDefs = cfg.items?.shelf?.milestones?.[isPit ? "p" : "f"] || [];
  const hist = Array.isArray(p.history) ? p.history.slice().sort((a, b) => (a.year || 0) - (b.year || 0)) : [];
  const histG = hist.reduce((s, h) => s + (h.s?.g || 0), 0);
  const lastHist = hist[hist.length - 1];
  // closeRegularSeason 直後〜offseason 前は p.history と p.c に今季分がすでに入っている
  const seasonAlreadyMerged = Boolean(
    lastHist
    && p.prevYear === lastHist.year
    && (p.c?.g || 0) === histG
    && histG > 0
    && (p.s?.g || 0) > 0
    && (lastHist.s?.g || 0) === (p.s?.g || 0),
  );

  for (const { key, label, list } of msDefs) {
    let cum = 0;
    const hitYears = new Map();
    for (const h of hist) {
      cum += h.s?.[key] || 0;
      for (const m of list) {
        if (!hitYears.has(m) && cum >= m) hitYears.set(m, Number.isFinite(h.year) ? h.year : null);
      }
    }
    const baseTotal = Math.max(p.c?.[key] || 0, cum);
    const totalVal = baseTotal + (seasonAlreadyMerged ? 0 : (p.s?.[key] || 0));
    const fallbackYear = hist.length && !seasonAlreadyMerged ? (lastHist.year + 1) : (lastHist?.year ?? null);
    for (const m of list) {
      if (totalVal >= m) {
        items.push({
          kind: "milestone",
          svgId: "milestoneBall",
          label: `通算${m}${label}`,
          year: hitYears.has(m) ? hitYears.get(m) : fallbackYear,
          number: m,
        });
      }
    }
  }

  // 4. リーグ記録更新の記念ボール
  const recHist = p.life?.records?.brokenHistory;
  if (Array.isArray(recHist)) {
    for (const r of recHist) {
      if (!r || !r.name) continue;
      items.push({
        kind: "record",
        svgId: "milestoneBall",
        label: `新記録 ${r.name}`,
        year: Number.isFinite(r.year) ? r.year : null,
        number: Number.isInteger(r.value) ? r.value : null,
      });
    }
  }

  const yearMap = new Map();
  for (const it of items) {
    if (Number.isFinite(it.year)) yearMap.set(it.year, (yearMap.get(it.year) || 0) + 1);
  }
  const byYear = [...yearMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, count]) => ({ year, count }));

  return { items, total: items.length, byYear };
}
