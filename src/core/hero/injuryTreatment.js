// ケガの治し方の選択（T-054）：じっくり治す／早く戻る／手術する。DOM 不使用
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { phaseRange } from "../calendar.js";
import { standings, leaders, CATEGORIES } from "../league/season.js";
import { heroChallenges } from "../league/records.js";
import { battleStanding } from "./posBattle.js";
import { absWeekOf } from "./items.js";
import { addExp } from "./upgrade.js";
import { addAbility, abilityLabel } from "./abilities.js";
import { injuryTreatmentIssue } from "../newspaper.js";
import { addAlbum } from "./album.js";
import { familyName } from "../names.js";

function unwrapHero(GOrP) {
  if (GOrP && GOrP.L && GOrP.L.players) {
    return { G: GOrP, p: GOrP.L.players[GOrP.heroId] || null };
  }
  return { G: null, p: GOrP || null };
}

function gbText(gb) {
  const v = Math.round((Number(gb) || 0) * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** 手術費用（年俸の一定割合・最低保証あり・10万円単位） */
export function surgeryCost(p, cfg = CONFIG) {
  const S = cfg.injuryTreatment.surgery;
  const unit = S.costUnit || 10;
  const salary = p?.life?.salary || 0;
  const raw = Math.round((salary * S.costRate) / unit) * unit;
  return Math.max(S.minCost, raw);
}

/** 早く戻るときの残り週数（×0.5・切り上げ・最低1週） */
export function earlyReturnWeeks(weeksLeft, cfg = CONFIG) {
  return Math.max(1, Math.ceil((weeksLeft || 0) * cfg.injuryTreatment.early.weeksMul));
}

/** 手術するときの残り週数（×1.25・切り上げ・最低1週） */
export function surgeryWeeks(weeksLeft, cfg = CONFIG) {
  return Math.max(1, Math.ceil((weeksLeft || 0) * cfg.injuryTreatment.surgery.weeksMul));
}

/** 治し方を選べる条件を満たすか（中程度・重傷かつ未決定） */
export function canChooseTreatment(p, cfg = CONFIG) {
  const inj = p?.life?.injury;
  const minW = cfg.injuryTreatment?.minWeeks ?? 3;
  if (!inj || !(inj.weeksLeft > 0)) return false;
  if ((inj.weeks ?? inj.weeksLeft) < minW) return false;
  if (inj.plan) return false;
  return true;
}

/** 返答待ちの「ケガの治し方」があるか */
export function pendingTreatment(p, cfg = CONFIG) {
  return canChooseTreatment(p, cfg) && !!p.life.injury.pendingPlan;
}

/** 迷う材料として添える今の状況（読み取り専用・乱数非消費） */
export function injuryContextLines(G, cfg = CONFIG) {
  if (!G || !G.L || !G.L.players) return [];
  const p = G.L.players[G.heroId];
  if (!p) return [];
  const L = G.L;
  const C = cfg.injuryTreatment?.context || {};
  const maxGb = C.pennantMaxGb ?? 3;
  const maxWeeks = C.pennantMaxWeeksLeft ?? 10;
  const topN = C.titleRaceTopN ?? 3;
  const lg = cfg.teams?.[p.teamId]?.league;
  const out = [];

  // 1. 優勝争いの最中（首位と3ゲーム差以内・公式戦の残り10週以内）
  if (L.phase === "regular" && L.day > 0 && lg != null) {
    const sr = phaseRange("seasonSecond", cfg);
    const weeksLeft = sr ? sr.end - (G.week ?? 0) : 0;
    if (weeksLeft >= 1 && weeksLeft <= maxWeeks) {
      const sd = standings(L, lg);
      const idx = sd.findIndex((x) => x.teamId === p.teamId);
      if (idx >= 0) {
        const myRow = sd[idx];
        if (idx > 0 && myRow.gb <= maxGb) {
          out.push({ kind: "pennant", label: `優勝争いの最中（首位と${gbText(myRow.gb)}ゲーム差・残り${weeksLeft}週）` });
        } else if (idx === 0 && sd[1] && sd[1].gb <= maxGb) {
          out.push({ kind: "pennant", label: `優勝争いの最中（首位・2位と${gbText(sd[1].gb)}ゲーム差・残り${weeksLeft}週）` });
        }
      }
    }
  }

  // 2. 記録に挑戦中
  const ch = heroChallenges(L, p, cfg);
  if (ch.length > 0) {
    out.push({ kind: "record", label: `記録に挑戦中（${ch[0].name} ${ch[0].remainShort}）` });
  }

  // 3. タイトル争い中
  if (L.phase === "regular" && L.day > 0 && p.level === "active" && lg != null) {
    let best = null;
    for (const cat of CATEGORIES) {
      if (!cat.title) continue;
      if (!p.twoWay && (cat.role === "p") !== (p.role === "p")) continue;
      const list = leaders(L, lg, cat.id, topN, cfg);
      const idx = list.findIndex((x) => x.p.id === p.id);
      if (idx >= 0) {
        const rank = idx + 1;
        if (!best || rank < best.rank) best = { title: cat.title, rank };
      }
    }
    if (best) {
      out.push({ kind: "title", label: `タイトル争い中（${best.title} ${best.rank}位）` });
    }
  }

  // 4. ポジション争い：劣勢・互角
  const pb = battleStanding(L, p, cfg, G.week);
  if (pb && (pb.standing === "behind" || pb.standing === "even")) {
    out.push({ kind: "posBattle", label: `ポジション争い：${pb.standingLabel}（vs ${pb.rival.name}）` });
  }

  return out;
}

/** 状況の一行（いちばん優先度の高いもの。なければ null） */
export function injuryContextLine(G, cfg = CONFIG) {
  const list = injuryContextLines(G, cfg);
  return list.length ? list[0].label : null;
}

/** 選べる治し方の一覧と状況の1行を返す */
export function treatmentOptions(GOrP, cfg = CONFIG) {
  const { G, p } = unwrapHero(GOrP);
  const inj = p?.life?.injury || null;
  const contexts = G ? injuryContextLines(G, cfg) : [];
  const contextLine = contexts[0]?.label || null;

  if (!canChooseTreatment(p, cfg)) {
    return { eligible: false, injury: inj, contextLine, contexts, options: [] };
  }

  const T = cfg.injuryTreatment;
  const weeksBefore = inj.weeksLeft;
  const alreadyOld = !!p.skills?.oldInjury;
  const oldChance = T.early.oldInjuryChance?.[inj.id] ?? T.early.oldInjuryChance?.moderate ?? 0.3;
  const earlyWeeks = earlyReturnWeeks(weeksBefore, cfg);
  const rehabMnt = T.rest.rehabExp?.mnt ?? 3;

  const options = [
    {
      id: "rest",
      label: "じっくり治す",
      ok: true,
      reason: null,
      cost: 0,
      weeksBefore,
      weeksAfter: weeksBefore,
      rehabExp: { ...(T.rest.rehabExp || {}) },
      sub: `週数はそのまま（${weeksBefore}週）。休む間、毎週「心 +${rehabMnt}」が入り、古傷は付かない`,
    },
    {
      id: "early",
      label: "早く戻る",
      ok: true,
      reason: null,
      cost: 0,
      weeksBefore,
      weeksAfter: earlyWeeks,
      riskWeeks: T.early.riskWeeks,
      riskInjuryMul: T.early.riskInjuryMul,
      oldInjuryChance: oldChance,
      alreadyHasOldInjury: alreadyOld,
      sub: `残り${earlyWeeks}週に短縮。復帰後${T.early.riskWeeks}週はケガしやすさ×${T.early.riskInjuryMul}・調子−1${alreadyOld ? "（古傷は所持済み）" : `・${Math.round(oldChance * 100)}%で「古傷」`}`,
    },
  ];

  if (inj.id === "major") {
    const cost = surgeryCost(p, cfg);
    const sWeeks = surgeryWeeks(weeksBefore, cfg);
    const hasMoney = (p.life.money || 0) >= cost;
    const hasLoss = Object.keys(inj.loss || {}).length > 0;
    const lossNames = Object.keys(inj.loss || {}).map((k) => abilityLabel(k, cfg)).join("・");
    const extraParts = [
      hasLoss ? `治ったときに${lossNames}が戻る` : "万全の完治を目指す",
      alreadyOld ? `${Math.round(T.surgery.cureOldInjuryChance * 100)}%で「古傷」解消` : null,
    ].filter(Boolean).join("、");
    options.push({
      id: "surgery",
      label: "手術する",
      ok: hasMoney,
      reason: hasMoney ? null : "お金が足りない",
      cost,
      weeksBefore,
      weeksAfter: sWeeks,
      hasLoss,
      hasOldInjury: alreadyOld,
      sub: hasMoney
        ? `残り${sWeeks}週に延びるが、${extraParts}`
        : `お金が足りない（必要：${cost.toLocaleString("ja-JP")}万円）`,
    });
  }

  return { eligible: true, injury: inj, contextLine, contexts, options };
}

/**
 * 選んだ治し方を適用する（"rest" | "early" | "surgery"）
 * @returns {{ plan: string, weeksBefore: number, weeksAfter: number, cost: number, gotOldInjury: boolean, injuryName: string, news: Array, issue: object|null }}
 */
export function applyTreatment(GOrP, plan, rng = null, cfg = CONFIG) {
  const { G, p } = unwrapHero(GOrP);
  if (!canChooseTreatment(p, cfg)) throw new Error("今はケガの治し方を選べない");
  if (!["rest", "early", "surgery"].includes(plan)) throw new Error(`選べない治し方：${plan}`);

  const inj = p.life.injury;
  const before = inj.weeksLeft;
  const year = G?.L?.year ?? 1;
  const week = G?.week ?? 0;
  const T = cfg.injuryTreatment;
  let cost = 0;
  let gotOldInjury = false;
  let newsText;

  if (plan === "rest") {
    inj.plan = "rest";
    inj.pendingPlan = false;
    newsText = `${inj.name}はじっくり治す方針を選んだ（残り${inj.weeksLeft}週）`;
  } else if (plan === "early") {
    const E = T.early;
    const after = earlyReturnWeeks(before, cfg);
    inj.plan = "early";
    inj.pendingPlan = false;
    inj.weeksLeft = after;
    const curAbs = absWeekOf(year, week, cfg) ?? 0;
    inj.riskUntilWeek = curAbs + after + E.riskWeeks;

    if (!p.skills) p.skills = {};
    if (!p.skills.oldInjury) {
      const chance = E.oldInjuryChance?.[inj.id] ?? E.oldInjuryChance?.moderate ?? 0.3;
      const useRng = rng || Rng.fromSeed(`${G?.seed || "inj"}-oldinj-${year}-${week}-${p.life.injuries || 0}`);
      if (useRng.chance(chance)) {
        p.skills.oldInjury = true;
        gotOldInjury = true;
      }
    }
    newsText = `${inj.name}は痛みをおして早期復帰を選択（残り${before}週 → ${after}週${gotOldInjury ? "・古傷が付いた" : ""}）`;
  } else {
    if (inj.id !== "major") throw new Error("手術は重傷のときだけ選べます");
    cost = surgeryCost(p, cfg);
    if ((p.life.money || 0) < cost) throw new Error("お金が足りない");
    const after = surgeryWeeks(before, cfg);
    p.life.money -= cost;
    inj.plan = "surgery";
    inj.pendingPlan = false;
    inj.weeksLeft = after;
    inj.surgeryCost = cost;
    // 手術を選んだら海外医師の案内は出さない（出ているものも閉じる）
    p.life.doctorOffer = null;
    inj.doctorChecked = true;
    inj.doctorDone = true;
    newsText = `${inj.name}は完治を目指して手術を決断（費用 ${cost.toLocaleString("ja-JP")}万円・残り${before}週 → ${after}週）`;
  }

  const issue = G ? injuryTreatmentIssue(G, { plan, injuryName: inj.name, weeksAfter: inj.weeksLeft }) : null;
  return {
    plan,
    weeksBefore: before,
    weeksAfter: inj.weeksLeft,
    cost,
    gotOldInjury,
    injuryName: inj.name,
    news: [{ type: "injury", text: newsText }],
    issue,
  };
}

/** 未回答のまま週が進む・おまかせ実行のとき「じっくり治す」で確定する */
export function settlePendingTreatment(GOrP, cfg = CONFIG) {
  const { p } = unwrapHero(GOrP);
  if (!pendingTreatment(p, cfg)) return null;
  return applyTreatment(GOrP, "rest", null, cfg);
}

/** じっくり治すで休養中に毎週入るリハビリの経験点 */
export function grantRehabExp(p, cfg = CONFIG) {
  const rehab = cfg.injuryTreatment?.rest?.rehabExp;
  if (!rehab) return {};
  return addExp(p, rehab, 1, cfg);
}

/** ケガが治ったときの後処理（早期復帰の再発リスク・調子ダウン／手術の能力回復・古傷解消・年記録） */
export function onInjuryHealed(p, inj, meta = {}, cfg = CONFIG) {
  if (!inj || !p?.life) return { plan: null };
  const year = meta.year ?? 1;
  const week = meta.week ?? 0;
  const curAbs = absWeekOf(year, week, cfg) ?? 0;

  if (inj.plan === "early") {
    const E = cfg.injuryTreatment.early;
    const riskUntilWeek = curAbs + E.riskWeeks;
    p.life.injuryRiskUntilWeek = riskUntilWeek;
    addAlbum(p, {
      year,
      age: p.age,
      week,
      kind: "injuryReturn",
      title: `${familyName(p.name)}、痛みをおして早期復帰！`,
      text: `${inj.name}からいち早く戦列に戻り、チームの勝利のためにグラウンドへ立った。`,
    }, cfg);
    return {
      plan: "early",
      riskUntilWeek,
      conditionDelta: E.returnConditionDelta ?? -1,
    };
  }

  if (inj.plan === "surgery") {
    const restored = {};
    for (const [k, v] of Object.entries(inj.loss || {})) {
      const amount = v < 0 ? -v : v;
      if (amount > 0 && p.ab && k in p.ab) {
        const moved = addAbility(p, k, amount, cfg);
        if (moved > 0) restored[k] = moved;
      }
    }
    let curedOldInjury = false;
    if (p.skills && p.skills.oldInjury) {
      const S = cfg.injuryTreatment.surgery;
      const useRng = meta.rng || Rng.fromSeed(`${meta.seed || "inj"}-cure-old-${year}-${week}-${p.life?.injuries || 0}`);
      if (useRng.chance(S.cureOldInjuryChance)) {
        delete p.skills.oldInjury;
        curedOldInjury = true;
      }
    }
    p.life.surgeryReturnYear = year;
    addAlbum(p, {
      year,
      age: p.age,
      week,
      kind: "injuryReturn",
      title: `${familyName(p.name)}、手術とリハビリを経て復帰！`,
      text: `${inj.name}の手術を乗り越え、万全を目指して再びグラウンドへ戻ってきた。`,
    }, cfg);
    return {
      plan: "surgery",
      restored,
      curedOldInjury,
      surgeryReturnYear: year,
    };
  }

  return { plan: inj.plan || null };
}

/** 早期復帰後のケガのしやすさ倍率（8週経過で自動的に 1 に戻る） */
export function treatmentInjuryMul(p, year, week, cfg = CONFIG) {
  const until = p?.life?.injuryRiskUntilWeek;
  if (!Number.isFinite(until)) return 1;
  const curAbs = absWeekOf(year ?? 1, week ?? 0, cfg);
  if (curAbs == null) return 1;
  if (curAbs <= until) return cfg.injuryTreatment?.early?.riskInjuryMul ?? 1.8;
  p.life.injuryRiskUntilWeek = null;
  return 1;
}

/** ホーム等のケガ状態表示（選んだ治し方を小さく添える） */
export function injuryPlanStatusText(injury, compact = false) {
  if (!injury) return "";
  const w = injury.weeksLeft;
  if (injury.plan === "surgery") {
    return compact ? `🩹 手術後のリハビリ あと${w}週` : `🩹 手術後のリハビリ（${injury.name}）・あと${w}週`;
  }
  if (injury.plan === "early") {
    return compact ? `🩹 早期復帰へ あと${w}週` : `🩹 早期復帰へ調整中（${injury.name}）・あと${w}週`;
  }
  if (injury.plan === "rest") {
    return compact ? `🩹 じっくり療養中 あと${w}週` : `🩹 じっくり療養中（${injury.name}）・あと${w}週`;
  }
  return compact
    ? `🩹 ケガ あと${w}週`
    : `🩹 ケガ（${injury.name}）で離脱中・あと${w}週は休養のみ`;
}
