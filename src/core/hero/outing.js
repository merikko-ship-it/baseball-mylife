// src/core/hero/outing.js
// お出かけ・箱庭マップ・なじみ度・ご当地メシ・おみやげ・誘うの純粋ロジック（DOM不使用）

import { CONFIG, weeksPerYear } from "../config.js";
import { addExp, addShard } from "./upgrade.js";
import { getTeamPrefs } from "./teamPrefs.js";

/** 既存セーブ互換：訪れた街だけ保存する軽量構造を冪等に補完 */
export function ensureOuting(hero) {
  if (!hero.life) hero.life = {};
  const life = hero.life;
  if (!life.towns || typeof life.towns !== "object") life.towns = {};
  if (!life.souvenirs || typeof life.souvenirs !== "object") life.souvenirs = {};
  if (!Array.isArray(life.gourmetCleared)) life.gourmetCleared = [];
  if (!life.giftLastWeek || typeof life.giftLastWeek !== "object") life.giftLastWeek = {};
  if (typeof life.hasPillow !== "boolean") life.hasPillow = false;
  if (typeof life.hasHinoki !== "boolean") life.hasHinoki = false;
  if (typeof life.hasPrivateJet !== "boolean") life.hasPrivateJet = false;
  if (typeof life.gourmetAllAwarded !== "boolean") life.gourmetAllAwarded = false;
  return life;
}

/** 都道府県マスター設定を取得（未一致時は東京または先頭へフォールバック） */
export function getPrefConfig(prefId, cfg = CONFIG) {
  const list = cfg?.outing?.prefectures || [];
  return list.find((p) => p.id === prefId) || list.find((p) => p.id === "tokyo") || list[0];
}

/** 球団IDから本拠地の県ID（homePref）を返す（T-042互換） */
export function cityPrefId(teamId, cfg = CONFIG) {
  const teams = cfg?.teams || CONFIG.teams;
  const team = Array.isArray(teams)
    ? (teams[teamId]?.id === teamId ? teams[teamId] : teams.find((t) => t?.id === teamId) || teams[teamId])
    : teams?.[teamId];
  return getTeamPrefs(team).homePref;
}

/** 年またぎ対応の通しの週番号を返す */
export function outingAbsWeek(year, week, cfg = CONFIG) {
  return year * weeksPerYear(cfg) + week;
}

/** 街のなじみ度状態を取得（必ず { lv, pt, visits } を返す） */
export function getTownState(hero, prefId) {
  const life = ensureOuting(hero);
  const raw = life.towns[prefId];
  if (!raw || typeof raw !== "object") {
    return { lv: 1, pt: 0, visits: 0 };
  }
  return {
    lv: typeof raw.lv === "number" ? raw.lv : 1,
    pt: typeof raw.pt === "number" ? raw.pt : 0,
    visits: typeof raw.visits === "number" ? raw.visits : 0,
  };
}

function calcFamiliarityLv(pt, thresholds) {
  let lv = 1;
  for (let i = 0; i < thresholds.length; i++) {
    if (pt >= thresholds[i]) lv = i + 1;
  }
  return lv;
}

/** 県のピン定義を解決し、行き先スポット配列を返す */
export function getPrefSpots(pref, cfg) {
  const common = cfg.outing.commonSpots;
  return (pref.pins || []).map((pin) => {
    let data;
    if (pin.spotKey === "g1") data = { ...pref.gourmet[0], type: "gourmet", icon: "food1" };
    else if (pin.spotKey === "g2") data = { ...pref.gourmet[1], type: "gourmet", icon: "food2" };
    else if (pin.spotKey === "special") data = { ...pref.specialSpot };
    else data = { ...common[pin.spotKey], id: `${pref.id}_${pin.spotKey}`, icon: pin.spotKey };
    return { ...data, spotKey: pin.spotKey, x: pin.x, y: pin.y };
  });
}

/** 毎週マップ上にランダム出現する顔アイコン＆「！」を決定（シード乱数 rng() 使用） */
export function rollWeeklyMarkers(hero, pref, isHome, cfg, rng) {
  const spots = getPrefSpots(pref, cfg);
  const town = getTownState(hero, pref.id);
  const unlocked = spots.filter((s) => s.lv <= town.lv);
  if (!unlocked.length) return {};

  const markers = {};
  const count = isHome ? (rng() < 0.6 ? 2 : 1) : (rng() < 0.75 ? 1 : 0);
  const pool = [...unlocked];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const spot = pool.splice(idx, 1)[0];
    const r = rng();
    if (isHome) {
      if (r < 0.30) markers[spot.id] = { kind: "senior", label: "先輩", badge: "先" };
      else if (r < 0.60 && hero.life?.partner) markers[spot.id] = { kind: "partner", label: hero.life.partner.name || "彼女", badge: "♡" };
      else if (r < 0.80) markers[spot.id] = { kind: "mate", label: "同期", badge: "同" };
      else markers[spot.id] = { kind: "event", label: "気になる出来事", badge: "！" };
    } else {
      if (r < 0.25) markers[spot.id] = { kind: "rival", label: "ライバル", badge: "好" };
      else if (r < 0.65) markers[spot.id] = { kind: "event", label: "気になる出来事", badge: "！" };
      else markers[spot.id] = { kind: "senior", label: "先輩", badge: "先" };
    }
  }
  return markers;
}

/** 誘える相手一覧を返す */
export function getInvitablePeople(hero, isHome) {
  const list = [
    { id: "senior", name: "ベテラン先輩", role: "先輩", line: "おっ、いい店知ってるな！すぐ行くよ" },
    { id: "mate", name: "仲間の選手", role: "仲間", line: "ちょうど腹減ってたんだ、行こうぜ！" },
  ];
  if (isHome && hero.life?.partner) {
    list.unshift({
      id: "partner",
      name: hero.life.partner.name || "彼女",
      role: "彼女",
      line: "誘ってくれてありがとう！楽しみにしてるね",
    });
  }
  return list;
}

/** お出かけ実行（1週消費のメイン処理） */
export function executeOuting(hero, prefId, spot, opts = {}, cfg, rng) {
  const life = ensureOuting(hero);
  const pref = getPrefConfig(prefId, cfg);
  const isHome = !!opts.isHome;
  const mode = opts.mode || "solo"; // "solo" | "join" | "invite"
  const companion = opts.companion || null; // { id, name, line }
  const marker = opts.marker || null;

  const town = { ...getTownState(hero, prefId) };
  const famCfg = cfg.outing.familiarity;
  const invCfg = cfg.outing.invite;

  // 費用計算（Lv.5は20%オフ、自分から誘う時は1.6倍、合流は割り勘で通常料金）
  let cost = spot.cost || 0;
  if (town.lv >= 5) cost = Math.round(cost * famCfg.lv5Discount);
  if (mode === "invite") cost = Math.round(cost * invCfg.costMul);

  if ((life.money || 0) < cost) {
    return { ok: false, reason: `所持金が足りません（必要：${cost}万円）` };
  }

  const chat = [];
  let actualMode = mode;

  // 誘う場合の会話1往復＆断られ判定
  if (mode === "invite" && companion) {
    chat.push({ side: "me", text: `今日、「${spot.name}」に行かない？` });
    if (rng() < invCfg.refuseChance) {
      chat.push({ side: "npc", name: companion.name, text: "ごめん、今日は先約があって…また今度誘って！" });
      actualMode = "solo";
      cost = town.lv >= 5 ? Math.round((spot.cost || 0) * famCfg.lv5Discount) : (spot.cost || 0);
    } else {
      chat.push({ side: "npc", name: companion.name, text: companion.line });
    }
  } else if (mode === "join" && marker) {
    chat.push({ side: "npc", name: marker.label, text: `おっ、偶然だな！「${spot.name}」で一緒に行くか！` });
  }

  // 支払い＆疲労回復
  life.money = Math.max(0, (life.money || 0) - cost);
  const rec = spot.rec || 0;
  if (rec > 0) life.fatigue = Math.max(0, (life.fatigue || 0) - rec);

  const notes = [];
  const gainedExp = addExp(hero, spot.exp || {}, actualMode !== "solo" ? 1.15 : 1, cfg);

  // ぶらつくのランダム小イベント（良い75% / 悪い25%）
  if (spot.type === "stroll") {
    if (rng() < cfg.outing.stroll.goodChance) {
      const bonus = addExp(hero, { tec: 10, mnt: 12 }, 1, cfg);
      Object.entries(bonus).forEach(([k, v]) => {
        gainedExp[k] = (gainedExp[k] || 0) + v;
      });
      notes.push(`${pref.name}の商店街で店主と意気投合！耳寄りな話を聞いた。`);
      if (rng() < 0.25) {
        addShard(hero, "town", "s", 1);
        notes.push("街のかけら（小）を手に入れた！");
      }
    } else {
      life.fatigue = Math.min(100, (life.fatigue || 0) + 8);
      const bonus = addExp(hero, { mnt: 15 }, 1, cfg);
      gainedExp.mnt = (gainedExp.mnt || 0) + (bonus.mnt || 0);
      notes.push("裏道で少し迷ってしまった…少し疲れたがメンタルが鍛えられた。");
    }
  }

  // 神社・温泉の調子アップ
  if (spot.type === "shrine" || spot.type === "onsen") {
    if (rng() < (spot.type === "onsen" ? 0.5 : 0.35)) {
      life.condition = Math.min(4, (life.condition ?? 2) + 1);
      notes.push("気分スッキリ！調子が1段階上がった。");
    }
  }

  // ご当地メシ初制覇チェック（分母・対象数は prefectures の数から動的算出）
  if (spot.type === "gourmet" && !life.gourmetCleared.includes(spot.id)) {
    life.gourmetCleared.push(spot.id);
    addShard(hero, "town", "s", 1);
    notes.push(`「${spot.name}」を初制覇！街のかけら（小）を獲得。`);
    const prefList = cfg.outing.prefectures || [];
    const baseIds = prefList.map((p) => p.gourmet?.[0]?.id).filter(Boolean);
    if (baseIds.length > 0 && baseIds.every((id) => life.gourmetCleared.includes(id)) && !life.gourmetAllAwarded) {
      life.gourmetAllAwarded = true;
      addShard(hero, "town", "l", 2);
      notes.push(`全${prefList.length}エリアの定番メシを制覇！街のかけら（大）×2を獲得！`);
    }
  }

  // 同行ボーナス（絆のかけら＆親密度）
  if (actualMode === "invite" && companion) {
    if (companion.id === "partner" && life.partner) {
      const maxAff = cfg?.life?.love?.full ?? 100;
      life.partner.affinity = Math.min(maxAff, (life.partner.affinity || 0) + invCfg.affinityGain);
    } else if (companion.id === "senior" && life.mentor) {
      const maxAff = cfg?.events?.mentor?.full ?? 100;
      life.mentor.affinity = Math.min(maxAff, (life.mentor.affinity || 0) + invCfg.affinityGain);
    }
    if (rng() < 0.45) {
      addShard(hero, "bond", "s", 1);
      notes.push(`${companion.name}との仲が深まった！絆のかけら（小）を獲得。`);
    }
  } else if (actualMode === "join" && marker) {
    if (marker.kind === "rival") {
      const b = addExp(hero, { mnt: 20, tec: 15 }, 1, cfg);
      Object.entries(b).forEach(([k, v]) => {
        gainedExp[k] = (gainedExp[k] || 0) + v;
      });
      addShard(hero, "glory", "s", 1);
      notes.push("ライバルと語り合い闘志が燃えた！栄光のかけら（小）を獲得。");
    } else if (marker.kind === "event") {
      addShard(hero, "rainbow", "s", 1);
      notes.push("不思議な出会いがあった！万能のかけら（小）を獲得。");
    } else {
      addShard(hero, "bond", "s", 1);
      notes.push(`${marker.label}と楽しい時間を過ごした！絆のかけら（小）を獲得。`);
    }
  }

  // なじみ度アップ＆霧解除判定
  const baseFam = spot.type === "stroll" || spot.type === "gourmet" ? 2 : 1;
  const famGain = isHome ? baseFam : baseFam * famCfg.awayMul;
  const prevLv = town.lv;
  town.pt += famGain;
  town.visits += 1;
  town.lv = calcFamiliarityLv(town.pt, famCfg.thresholds);
  life.towns[prefId] = town;

  const unlockedNames = [];
  if (town.lv > prevLv) {
    const spots = getPrefSpots(pref, cfg);
    spots
      .filter((s) => s.lv > prevLv && s.lv <= town.lv)
      .forEach((s) => unlockedNames.push(s.name));
    if (town.lv >= 5) {
      addShard(hero, "town", "l", 1);
      notes.push(`${pref.name}の「街の顔」になった！施設料金20%オフ＆街のかけら（大）獲得！`);
    } else {
      addShard(hero, "town", "s", 1);
      notes.push(`${pref.name}のなじみ度が Lv.${town.lv} にアップ！`);
    }
  } else if (town.lv >= 5 && rng() < famCfg.lv5GiftChance) {
    life.fatigue = Math.max(0, (life.fatigue || 0) - 10);
    notes.push("常連サービスで差し入れをもらった！（疲労-10）");
  }

  return {
    ok: true,
    cost,
    rec,
    gainedExp,
    famGain,
    prevLv,
    newLv: town.lv,
    unlockedNames,
    chat,
    notes,
  };
}

/** おみやげ購入（週消費なし） */
export function buySouvenir(hero, souvenir) {
  const life = ensureOuting(hero);
  if ((life.money || 0) < souvenir.price) return { ok: false, reason: "所持金不足" };
  life.money -= souvenir.price;
  life.souvenirs[souvenir.id] = (life.souvenirs[souvenir.id] || 0) + 1;
  return { ok: true, count: life.souvenirs[souvenir.id] };
}

/** おみやげを渡す（同一相手は4週に1回まで有効・週消費なし） */
export function giveSouvenir(hero, souvenir, targetId, week, cfg = CONFIG) {
  const life = ensureOuting(hero);
  if ((life.souvenirs[souvenir.id] || 0) <= 0) return { ok: false, reason: "所持していません" };
  if (targetId === "partner" && !life.partner) return { ok: false, reason: "交際相手がいません" };
  if (targetId === "senior" && !life.mentor) return { ok: false, reason: "先輩がいません" };
  const last = life.giftLastWeek[targetId] ?? -99;
  if (week - last < 4) return { ok: false, reason: "同じ相手へは月1回（4週おき）まで渡せます" };

  life.souvenirs[souvenir.id] -= 1;
  if (life.souvenirs[souvenir.id] <= 0) delete life.souvenirs[souvenir.id];
  life.giftLastWeek[targetId] = week;

  if (targetId === "partner" && life.partner) {
    const maxAff = cfg?.life?.love?.full ?? 100;
    life.partner.affinity = Math.min(maxAff, (life.partner.affinity || 0) + souvenir.power);
  } else if (targetId === "manager" && typeof life.trust === "number") {
    life.trust = Math.min(100, life.trust + souvenir.power);
  } else if (targetId === "senior" && life.mentor) {
    const maxAff = cfg?.events?.mentor?.full ?? 100;
    life.mentor.affinity = Math.min(maxAff, (life.mentor.affinity || 0) + souvenir.power);
  }
  if (souvenir.price >= 5) addShard(hero, "bond", "s", 1);
  return { ok: true, gain: souvenir.power };
}

/** 本屋での購入（自分用＝即経験点／仲間用＝絆かけら＆親密UP） */
export function buyBook(hero, book) {
  const life = ensureOuting(hero);
  if ((life.money || 0) < book.price) return { ok: false, reason: "所持金不足" };
  life.money -= book.price;
  if (book.target === "self") {
    const gained = addExp(hero, book.exp || {}, 1);
    return { ok: true, gained, msg: `『${book.name}』を読破した！` };
  }
  addShard(hero, "bond", "s", 1);
  return { ok: true, msg: `仲間に『${book.name}』を贈った！絆のかけら（小）獲得。` };
}

function homeTierIndex(home, cfg = CONFIG) {
  if (typeof home === "number") return home;
  const homes = cfg?.life?.homes || CONFIG.life.homes || [];
  const idx = homes.findIndex((h) => h.id === home);
  return idx >= 0 ? idx : 0;
}

/** 生活便利グッズ購入（安眠まくら・ひのき風呂・プライベートジェット） */
export function buyLifeGood(hero, good, cfg = CONFIG) {
  const life = ensureOuting(hero);
  if (life[good.flag]) return { ok: false, reason: "購入済み" };
  if (good.minHome && homeTierIndex(life.home, cfg) < good.minHome) return { ok: false, reason: "一戸建て以上が必要" };
  if (good.minSalary && (life.salary || 0) < good.minSalary) return { ok: false, reason: `年俸${good.minSalary / 10000}億円以上が必要` };
  if ((life.money || 0) < good.price) return { ok: false, reason: "所持金不足" };
  life.money -= good.price;
  life[good.flag] = true;
  return { ok: true };
}
