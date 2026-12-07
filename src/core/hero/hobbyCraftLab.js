// src/core/hero/hobbyCraftLab.js
// フェーズ3：趣味7種・職人の工房Ⅰ〜Ⅳ（偽物救済）・地域別科学ラボの純粋ロジック（DOM不使用）

import { addExp, addShard, addSkillHint } from "./upgrade.js";
import { getPrefConfig, getTownState } from "./outing.js";

/** セーブ互換：フェーズ3用フィールドを冪等に補完 */
export function ensurePhase3(hero, cfg, rng) {
  if (!hero.life) hero.life = {};
  const life = hero.life;

  if (!life.hobbies || typeof life.hobbies !== "object") life.hobbies = {};
  if (typeof life.lastTourneyYear !== "number") life.lastTourneyYear = -1;
  if (!Array.isArray(life.trophyShelf)) life.trophyShelf = [];

  if (!life.craft || typeof life.craft !== "object") {
    life.craft = {
      materials: { wood: 0, leather: 0, resin: 0 },
      matProg: { wood: 0, leather: 0, resin: 0 },
      workshops: {},
      gear: {},
    };
  }
  if (!life.craft.materials) life.craft.materials = { wood: 0, leather: 0, resin: 0 };
  if (!life.craft.matProg) life.craft.matProg = { wood: 0, leather: 0, resin: 0 };
  if (!life.craft.workshops) life.craft.workshops = {};
  if (!life.craft.gear) life.craft.gear = {};

  // 職人データ未生成ならシード乱数で初期化（プレイごとに本物75%/偽物25%決定）
  if (cfg?.lifeSystems?.craft && rng) {
    const cCfg = cfg.lifeSystems.craft;
    for (const ws of cCfg.workshops) {
      if (!life.craft.workshops[ws.id]) {
        const ln = cCfg.lastNames[Math.floor(rng() * cCfg.lastNames.length)];
        const fn = cCfg.firstNames[Math.floor(rng() * cCfg.firstNames.length)];
        life.craft.workshops[ws.id] = {
          name: `${ln} ${fn}`,
          faceSeed: Math.floor(rng() * 100000),
          isFake: rng() < cCfg.fakeChance,
          revealed: false,
          rescueUnlocked: false,
          rescued: false,
        };
      }
      if (!life.craft.gear[ws.id]) {
        life.craft.gear[ws.id] = { tier: 0, isGenuine: false };
      }
    }
  }

  if (!life.lab || typeof life.lab !== "object") {
    life.lab = {
      invest: {},
      activeMission: null,
      completedMissions: [],
      analysisKey: null,
      analysisWeeks: 0,
      analysisCountYear: 0,
      analysisYear: -1,
      potUnlocked: false,
      extremeUnlocked: false,
      antiAgingYear: -1,
      breakFailCount: 0,
    };
  }
  if (!life.lab.invest) life.lab.invest = {};
  if (!Array.isArray(life.lab.completedMissions)) life.lab.completedMissions = [];

  return life;
}

/** 週経過のカウントダウン（毎週末に1回呼ぶ） */
export function tickPhase3Week(hero) {
  const lab = hero.life?.lab;
  if (!lab) return;
  if (lab.analysisWeeks > 0) {
    lab.analysisWeeks -= 1;
    if (lab.analysisWeeks <= 0) lab.analysisKey = null;
  }
  if (lab.activeMission) {
    lab.activeMission.weeksLeft -= 1;
    if (lab.activeMission.weeksLeft <= 0) {
      lab.activeMission = null; // 期限切れで失敗
    }
  }
}

// =========================================================================
// 1. 趣味（7種・ランクD〜S・道具★1〜3・全国大会）
// =========================================================================

export function getHobbyState(hero, hobbyId) {
  const st = hero.life?.hobbies?.[hobbyId];
  return st || { rank: 0, gauge: 0, toolTier: 0, wins: 0 };
}

/** 趣味を遊ぶ（1週消費） */
export function playHobby(hero, hobbyId, cfg) {
  const life = ensurePhase3(hero, cfg);
  const hCfg = cfg.lifeSystems.hobbies;
  const def = hCfg.defs.find((d) => d.id === hobbyId);
  if (!def) return { ok: false, reason: "不明な趣味" };
  if ((life.money || 0) < def.cost) return { ok: false, reason: `所持金不足（${def.cost}万円）` };

  const cur = { ...getHobbyState(hero, hobbyId) };
  const tierInfo = hCfg.toolTiers[cur.toolTier] || hCfg.toolTiers[0];

  life.money -= def.cost;
  life.fatigue = Math.max(0, (life.fatigue || 0) - (def.rec || 0));
  const gainedExp = addExp(hero, def.exp || {}, 1);

  const notes = [];
  let rankedUp = false;

  if (cur.rank < tierInfo.maxRank) {
    cur.gauge += tierInfo.gain;
    const need = hCfg.rankNeed[cur.rank] || 9999;
    if (cur.gauge >= need) {
      cur.gauge = 0;
      cur.rank += 1;
      rankedUp = true;
      const lbl = hCfg.rankLabels[cur.rank];
      notes.push(`${def.name}がランク「${lbl}」にアップ！`);
      if (cur.rank === 1 || cur.rank === 3) {
        addShard(hero, "hobby", "s", 1);
        notes.push("趣味のかけら（小）を獲得！");
      } else if (cur.rank === 2) {
        const b = addExp(hero, def.exp || {}, 1.5);
        Object.entries(b).forEach(([k, v]) => {
          gainedExp[k] = (gainedExp[k] || 0) + v;
        });
        notes.push("コツを掴んでボーナス経験点を獲得！");
      } else if (cur.rank === 4 || cur.rank === 5) {
        addShard(hero, "hobby", "l", 1);
        addSkillHint(hero, def.superHint, cur.rank === 5 ? 3 : 2);
        notes.push("趣味のかけら（大）＆極意特能の閃きを獲得！");
      }
    }
  } else {
    notes.push(`現在の道具（${tierInfo.label}）の上限ランクです。上位の道具を買うとさらに伸びます。`);
  }

  life.hobbies[hobbyId] = cur;
  return { ok: true, def, state: cur, gainedExp, rankedUp, notes };
}

/** 趣味道具の購入（週消費なし） */
export function buyHobbyTool(hero, hobbyId, targetTier, cfg) {
  const life = ensurePhase3(hero, cfg);
  const def = cfg.lifeSystems.hobbies.defs.find((d) => d.id === hobbyId);
  const tool = def?.tools?.[targetTier];
  if (!tool) return { ok: false, reason: "道具が見つかりません" };
  const cur = { ...getHobbyState(hero, hobbyId) };
  if (cur.toolTier >= targetTier) return { ok: false, reason: "同等以上の道具を所持しています" };
  if ((life.money || 0) < tool.price) return { ok: false, reason: `所持金不足（${tool.price}万円）` };

  life.money -= tool.price;
  cur.toolTier = targetTier;
  life.hobbies[hobbyId] = cur;
  if (targetTier === 3 && !life.trophyShelf.includes(`tool_${hobbyId}`)) {
    life.trophyShelf.push(`tool_${hobbyId}`);
  }
  return { ok: true, tool, state: cur };
}

/** 年1回の趣味全国大会（秋・ランクB以上・1週消費） */
export function enterHobbyTournament(hero, hobbyId, tactic, year, cfg, rng) {
  const life = ensurePhase3(hero, cfg);
  if (life.lastTourneyYear === year) return { ok: false, reason: "今年の全国大会は出場済みです" };
  const def = cfg.lifeSystems.hobbies.defs.find((d) => d.id === hobbyId);
  const cur = { ...getHobbyState(hero, hobbyId) };
  if (!def || cur.rank < 3) return { ok: false, reason: "ランクB以上から出場できます" };

  // 基礎勝率：ランクB(3)=45%, A(4)=68%, S(5)=88% ＋ 道具補正 ＋ 作戦補正
  let rate = cur.rank === 3 ? 0.45 : cur.rank === 4 ? 0.68 : 0.88;
  rate += cur.toolTier * 0.05;
  if (tactic === "gamble") rate += rng() < 0.5 ? 0.18 : -0.15;
  rate = Math.max(0.15, Math.min(0.95, rate));

  life.lastTourneyYear = year;
  const won = rng() < rate;
  const notes = [];

  if (won) {
    cur.wins = (cur.wins || 0) + 1;
    life.hobbies[hobbyId] = cur;
    addShard(hero, "hobby", "l", 2);
    addExp(hero, { mnt: 45, tec: 30 }, 1);
    const trophyId = `tourney_${hobbyId}`;
    if (!life.trophyShelf.includes(trophyId)) life.trophyShelf.push(trophyId);
    notes.push(`全国${def.name}大会で堂々の優勝！趣味のかけら（大）×2を獲得！`);
    if (cur.wins === 3) {
      addShard(hero, "rainbow", "l", 1);
      notes.push("通算3度目の優勝！伝説の愛好家として万能のかけら（大）を獲得！");
    }
  } else {
    addShard(hero, "hobby", "s", 1);
    addExp(hero, { mnt: 25 }, 1);
    notes.push(`全国${def.name}大会は惜しくも入賞止まり…悔しさをバネに趣味のかけら（小）＆心+25。`);
  }
  return { ok: true, won, notes };
}

// =========================================================================
// 2. 職人の工房（素材集め → 専用モデルⅠ〜Ⅳ・偽物25%＆救済ドラマ）
// =========================================================================

/** 素材スポット活動（1週消費）または一括寄付（週消費なし） */
export function gatherCraftMaterial(hero, matId, mode, cfg) {
  const life = ensurePhase3(hero, cfg);
  const mat = cfg.lifeSystems.craft.materials.find((m) => m.id === matId);
  if (!mat) return { ok: false, reason: "不明な素材" };

  if (mode === "donate") {
    if ((life.money || 0) < mat.donateCost) return { ok: false, reason: `寄付金不足（${mat.donateCost}万円）` };
    life.money -= mat.donateCost;
    life.craft.materials[matId] = (life.craft.materials[matId] || 0) + 1;
    return { ok: true, obtained: true, msg: `${mat.spotName}への寄付のお礼に「${mat.name}」を受け取った！` };
  }

  if ((life.money || 0) < mat.actCost) return { ok: false, reason: `費用不足（${mat.actCost}万円）` };
  life.money -= mat.actCost;
  life.craft.matProg[matId] = (life.craft.matProg[matId] || 0) + 1;
  addExp(hero, { str: 14, mnt: 12 }, 1);

  if (life.craft.matProg[matId] >= mat.needProg) {
    life.craft.matProg[matId] = 0;
    life.craft.materials[matId] = (life.craft.materials[matId] || 0) + 1;
    return { ok: true, obtained: true, msg: `活動が実り「${mat.name}」を1つ手に入れた！` };
  }
  return { ok: true, obtained: false, msg: `${mat.spotName}で作業を手伝った（進捗 ${life.craft.matProg[matId]}/${mat.needProg}）` };
}

/** 工房で初回制作（Tier 0 -> 1）または修理進化（Tier 1 -> 4） */
export function craftOrUpgradeGear(hero, wsId, cfg, rng) {
  const life = ensurePhase3(hero, cfg, rng);
  const cCfg = cfg.lifeSystems.craft;
  const ws = cCfg.workshops.find((w) => w.id === wsId);
  if (!ws) return { ok: false, reason: "不明な工房" };

  const artisan = life.craft.workshops[wsId];
  const gear = life.craft.gear[wsId];

  if (artisan.revealed && !artisan.rescued) {
    return { ok: false, reason: "この職人は偽物でした。救済イベントから本物の師匠に依頼できます。" };
  }
  if (gear.tier >= 4) return { ok: false, reason: "すでに最終モデルⅣに到達しています" };

  // 初回制作
  if (gear.tier === 0) {
    if ((life.craft.materials[ws.matId] || 0) < 1) return { ok: false, reason: "専用素材が足りません" };
    if ((life.money || 0) < ws.makeCost) return { ok: false, reason: `制作費不足（${ws.makeCost}万円）` };
    life.craft.materials[ws.matId] -= 1;
    life.money -= ws.makeCost;
    gear.tier = 1;
    gear.isGenuine = !artisan.isFake;
    addShard(hero, "town", "s", 1);
    return {
      ok: true,
      tier: 1,
      fakeExposed: false,
      msg: `${artisan.name}の手で「${ws.itemLabel}Ⅰ」が完成した！街のかけら（小）獲得。`,
    };
  }

  // 修理進化（Tier 1 -> 2 -> 3 -> 4）
  const nextTier = gear.tier + 1;
  const cost = ws.upCosts[gear.tier] || 60;
  if ((life.money || 0) < cost) return { ok: false, reason: `修理費不足（${cost}万円）` };
  life.money -= cost;

  // 偽物発覚チェック（救済前のみ）
  if (artisan.isFake && !artisan.rescued) {
    const chance = cCfg.revealChanceByNextTier[nextTier] ?? 1.0;
    if (rng() < chance) {
      artisan.revealed = true;
      artisan.rescueUnlocked = true;
      gear.tier = 0;
      gear.isGenuine = false;
      addExp(hero, { mnt: cCfg.rescueMentalExp }, 1);
      return {
        ok: true,
        tier: 0,
        fakeExposed: true,
        msg: `なんと粗悪品だった！${artisan.name}は夜逃げしてしまった…悔しさで心+${cCfg.rescueMentalExp}。噂を聞いた別都市の本物師匠から連絡が来た！`,
      };
    }
  }

  gear.tier = nextTier;
  gear.isGenuine = true;
  const notes = [`「${ws.itemLabel} ${["", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"][nextTier]}」へ進化した！`];
  if (nextTier === 4) {
    addShard(hero, "town", "l", 1);
    addSkillHint(hero, ws.superHint, 3);
    if (!life.trophyShelf.includes(`gear_${wsId}`)) life.trophyShelf.push(`gear_${wsId}`);
    notes.push("最終モデル到達！街のかけら（大）＆極意特能の閃きLv3を獲得！");
  }
  return { ok: true, tier: nextTier, fakeExposed: false, msg: notes.join(" ") };
}

/** 偽物被害後の救済ドラマ：本物の師匠職人が素材なし・無料でモデルⅡを打ち直してくれる */
export function rescueFakeWorkshop(hero, wsId, cfg) {
  const life = ensurePhase3(hero, cfg);
  const ws = cfg.lifeSystems.craft.workshops.find((w) => w.id === wsId);
  const artisan = life.craft.workshops[wsId];
  const gear = life.craft.gear[wsId];
  if (!ws || !artisan?.rescueUnlocked || artisan.rescued) {
    return { ok: false, reason: "救済イベントは発生していません" };
  }
  artisan.name = `名匠・${artisan.name.split(" ")[0]}師匠`;
  artisan.isFake = false;
  artisan.revealed = false;
  artisan.rescued = true;
  gear.tier = 2;
  gear.isGenuine = true;
  addShard(hero, "bond", "s", 1);
  return {
    ok: true,
    msg: `同情してくれた本物の師匠が、素材不要・無料で「${ws.itemLabel} Ⅱ」を打ち直してくれた！絆のかけら（小）獲得。`,
  };
}

/** 骨董ランクB以上で見える真贋ヒント */
export function getArtisanHint(hero, wsId) {
  const antiqueRank = getHobbyState(hero, "antique").rank;
  const artisan = hero.life?.craft?.workshops?.[wsId];
  if (!artisan || artisan.revealed || artisan.rescued || antiqueRank < 3) return "";
  if (artisan.isFake) {
    return antiqueRank >= 4
      ? "【骨董眼】道具の手入れが雑だ…偽物職人の匂いがする"
      : "【骨董眼】腕の割に言葉が少し軽い気がする…";
  }
  return "【骨董眼】使い込まれた道具に迷いがない。本物の職人だ";
}

/** 試合・能力計算から呼ぶ装備ボーナス合計 */
export function getCraftGearBonus(hero, cfg) {
  const abBonus = {};
  let expMul = 0;
  const gearMap = hero.life?.craft?.gear || {};
  for (const ws of cfg.lifeSystems.craft.workshops) {
    const g = gearMap[ws.id];
    if (!g || g.tier <= 0) continue;
    const raw = ws.bonuses[g.tier];
    if (!raw) continue;
    // 偽物は性能半減
    const scale = g.isGenuine ? 1 : 0.5;
    for (const [k, v] of Object.entries(raw)) {
      if (k === "expMul") expMul += v * scale;
      else abBonus[k] = (abBonus[k] || 0) + Math.floor(v * scale);
    }
  }
  return { abBonus, expMul };
}

// =========================================================================
// 3. 地域別・科学ラボ（動作解析・街別極意ミッション・限界突破）
// =========================================================================

export function isLabBranchUnlocked(hero, prefId, cfg) {
  const town = getTownState(hero, prefId);
  const inv = hero.life?.lab?.invest?.[prefId] || 0;
  return town.lv >= 4 || inv >= cfg.lifeSystems.lab.branchUnlockInvest;
}

export function investLab(hero, prefId, amount, cfg) {
  const life = ensurePhase3(hero, cfg);
  if (amount <= 0 || (life.money || 0) < amount) return { ok: false, reason: "所持金不足" };
  life.money -= amount;
  life.lab.invest[prefId] = (life.lab.invest[prefId] || 0) + amount;
  return { ok: true, total: life.lab.invest[prefId] };
}

/** 動作解析（指定カテゴリの経験点10週間+35%、年2回まで） */
export function startLabAnalysis(hero, expKey, year, cfg) {
  const life = ensurePhase3(hero, cfg);
  const lCfg = cfg.lifeSystems.lab;
  if (life.lab.analysisYear !== year) {
    life.lab.analysisYear = year;
    life.lab.analysisCountYear = 0;
  }
  if (life.lab.analysisCountYear >= lCfg.analysisYearlyCap) {
    return { ok: false, reason: `動作解析は年${lCfg.analysisYearlyCap}回までです` };
  }
  if ((life.money || 0) < lCfg.analysisCost) return { ok: false, reason: `費用不足（${lCfg.analysisCost}万円）` };
  life.money -= lCfg.analysisCost;
  life.lab.analysisKey = expKey;
  life.lab.analysisWeeks = lCfg.analysisWeeks;
  life.lab.analysisCountYear += 1;
  return { ok: true, expKey, weeks: lCfg.analysisWeeks };
}

export function getLabAnalysisMul(hero, expKey, cfg) {
  const lab = hero.life?.lab;
  if (!lab || lab.analysisWeeks <= 0 || lab.analysisKey !== expKey) return 1;
  return 1 + (cfg.lifeSystems?.lab?.analysisMul || 0.35);
}

/** 地域限定の極意特能昇格ミッション受注 */
export function startLabMission(hero, prefId, skillId, cfg) {
  const life = ensurePhase3(hero, cfg);
  const lCfg = cfg.lifeSystems.lab;
  if (!isLabBranchUnlocked(hero, prefId, cfg)) {
    return { ok: false, reason: "なじみ度Lv.4以上、または支部へ2,000万円投資が必要です" };
  }
  if (life.lab.activeMission) return { ok: false, reason: "進行中のミッションがあります（同時受注は1件まで）" };
  const pref = getPrefConfig(prefId, cfg);
  if (!pref.labSkills?.includes(skillId)) return { ok: false, reason: "この地域のラボでは扱っていない研究です" };

  const def = cfg.skills.defs.find((d) => d.id === skillId);
  if (!def || def.kind !== "super") return { ok: false, reason: "対象の極意特能が見つかりません" };
  if (hero.skills?.[skillId]) return { ok: false, reason: "すでに習得済みです" };

  // 下位特能チェック
  if (def.base) {
    const baseDef = cfg.skills.defs.find((d) => d.id === def.base);
    const baseVal = hero.skills?.[def.base];
    const ready = baseDef?.kind === "grade" ? baseVal === "A" : !!baseVal;
    if (!ready) return { ok: false, reason: `前提「${baseDef?.name || def.base}」を先に習得してください` };
  }
  if ((life.money || 0) < lCfg.missionCost) return { ok: false, reason: `受注料不足（${lCfg.missionCost}万円）` };

  life.money -= lCfg.missionCost;
  const isPitch = def.role === "p";
  const metric = isPitch ? "so" : "hits";
  const goal = isPitch ? 20 : 18;
  const goalLabel = isPitch ? "奪三振 20個" : "安打 18本";

  life.lab.activeMission = {
    prefId,
    skillId,
    skillName: def.name,
    metric,
    progress: 0,
    goal,
    goalLabel,
    weeksLeft: lCfg.missionWeeks,
  };
  return { ok: true, mission: life.lab.activeMission };
}

/** 試合週の成績でミッション進捗を進める（weekStats: { hits, hr, so, wins }） */
export function advanceLabMission(hero, weekStats = {}, cfg) {
  const m = hero.life?.lab?.activeMission;
  if (!m) return null;
  const add = weekStats[m.metric] || 0;
  if (add <= 0) return null;
  m.progress += add;
  if (m.progress >= m.goal) {
    if (!hero.skills) hero.skills = {};
    hero.skills[m.skillId] = true;
    hero.life.lab.completedMissions.push(m.skillId);
    hero.life.lab.activeMission = null;
    addShard(hero, "glory", "l", 1);
    return { completed: true, skillId: m.skillId, skillName: m.skillName };
  }
  return { completed: false, progress: m.progress, goal: m.goal };
}

/** 本拠地ラボ限界突破メニュー実行（80以上の強化費用0.7倍・永続経験点+30%・アンチエイジング・変化球研究） */
export function execLabSpecial(hero, homePrefId, kind, year, cfg, rng) {
  const life = ensurePhase3(hero, cfg, rng);
  const lCfg = cfg.lifeSystems.lab;
  const homeInv = life.lab.invest[homePrefId] || 0;
  if (homeInv < lCfg.homeBreakthroughInvest) {
    return { ok: false, reason: `本拠地ラボへ累計1億円の投資が必要です（現在 ${homeInv}万円）` };
  }

  if (kind === "pot") {
    if (life.lab.potUnlocked) return { ok: false, reason: "すでに解放済みです" };
    if ((life.money || 0) < lCfg.potLimitBreakCost) return { ok: false, reason: "費用不足（2億円）" };
    life.money -= lCfg.potLimitBreakCost;
    life.lab.potUnlocked = true;
    const lbFrom = lCfg.potLimitBreakFrom ?? 80;
    return { ok: true, msg: `限界突破完了！${lbFrom}を超える能力の強化費用が下がった` };
  }

  if (kind === "extreme") {
    if (life.lab.extremeUnlocked) return { ok: false, reason: "すでに習得済みです" };
    if ((life.money || 0) < lCfg.extremeTheoryCost) return { ok: false, reason: "費用不足（3億円）" };
    life.money -= lCfg.extremeTheoryCost;
    life.lab.extremeUnlocked = true;
    const boost = lCfg.extremeTheoryExpBoost ?? 0.90;
    life.expBoostPermanent = (life.expBoostPermanent || 0) + boost;
    return { ok: true, msg: `極限トレーニング理論を確立！すべての獲得経験点が永続で+${Math.round(boost * 100)}%になった！` };
  }

  if (kind === "antiAging") {
    if ((hero.age || 20) < 30) return { ok: false, reason: "30歳以上から利用できます" };
    if (life.lab.antiAgingYear === year) return { ok: false, reason: "今年はすでに実施済みです" };
    if ((life.money || 0) < lCfg.antiAgingCost) return { ok: false, reason: `費用不足（${lCfg.antiAgingCost}万円）` };
    life.money -= lCfg.antiAgingCost;
    life.lab.antiAgingYear = year;
    return { ok: true, msg: "アンチエイジング解析を完了！今年の衰え緩和＆ケガ率が下がった。" };
  }

  if (kind === "breakResearch") {
    if ((life.money || 0) < lCfg.breakResearchCost) return { ok: false, reason: `費用不足（${lCfg.breakResearchCost}万円）` };
    life.money -= lCfg.breakResearchCost;
    const rates = lCfg.breakResearchRates;
    const rate = rates[Math.min(rates.length - 1, life.lab.breakFailCount || 0)];
    if (rng() < rate) {
      life.lab.breakFailCount = 0;
      addExp(hero, { brk: 90, tec: 40 }, 1);
      addShard(hero, "glory", "s", 1);
      return { ok: true, success: true, msg: "変化球研究が大成功！変+90・技+40＆栄光のかけら（小）獲得！" };
    }
    life.lab.breakFailCount = (life.lab.breakFailCount || 0) + 1;
    addExp(hero, { brk: 25, mnt: 20 }, 1);
    const nextRate = Math.round((rates[Math.min(rates.length - 1, life.lab.breakFailCount)] || 1) * 100);
    return { ok: true, success: false, msg: `今回は惜しくも失敗…しかしデータが蓄積された（次回成功率 ${nextRate}%）。` };
  }

  return { ok: false, reason: "不明なメニュー" };
}
