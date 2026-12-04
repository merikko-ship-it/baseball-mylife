// 主人公の打席の「見せ方」と「指示」：配球（勝負球）、読みの当たり外れ、打ち方・作戦の補正、実況の文。
// 打席の結果そのものは game.js の確率で決まる。ここで作るカウントの流れは、その結果に合わせた演出。
// 実況の文はすべて本作オリジナル。
import { CONFIG } from "../config.js";
import { clamp } from "./player.js";
import { ensurePitches, sortedPitches, pickBreaking } from "./pitches.js";
import { fastballAdjust, insideShareAdjust } from "./skills.js";

/** 投手の持ち球（変化球の名前。変化量の大きい順） */
export function repertoire(p) {
  ensurePitches(p);
  return sortedPitches(p).map((x) => x.name);
}

/** 投手のタイプ：速球派・変化球派・バランス型 */
export function pitcherType(p, cfg = CONFIG) {
  const d = p.ab.velocity - p.ab.breaking;
  const g = cfg.league.direct.typeGap;
  return d >= g ? "速球派" : d <= -g ? "変化球派" : "バランス型";
}

/** 投手が直球を投げる割合 */
export function fastballShare(p, cfg = CONFIG, opt = null) {
  const F = cfg.league.direct.fastball;
  const base = clamp(F.base + (p.ab.velocity - p.ab.breaking) * F.perDiff, F.min, F.max);
  const adj = fastballAdjust(p, cfg, opt);
  return adj ? clamp(base + adj, 0.1, 0.9) : base;
}

/** 投手が勝負球を内角に投げる割合 */
export function insideShare(p, batter = null, cfg = CONFIG) {
  return clamp(0.5 + insideShareAdjust(p, batter, cfg), 0.1, 0.9);
}

/** 勝負球を決める { kind: "fast"|"break", name, lv, loc: "in"|"out" }。変化球は変化量が大きいほど選ばれやすい */
export function choosePitch(rng, p, cfg = CONFIG, opt = null) {
  ensurePitches(p, cfg);
  const fast = rng.chance(fastballShare(p, cfg, opt));
  const b = fast ? null : pickBreaking(rng, p, cfg);
  const loc = rng.chance(insideShare(p, opt ? (opt.batter || opt.bats || null) : null, cfg)) ? "in" : "out";
  if (!b) return { kind: "fast", name: "ストレート", lv: 0, loc };
  return { kind: "break", name: b.name, lv: b.lv, loc };
}

/**
 * 読み・打ち方・作戦を補正に入れる
 * @param mod game.js の ctx.mod
 * @param input { pitch: "fast"|"break"|null, loc: "in"|"out"|null, style: "aggressive"|"patient"|null, tactic }
 * @returns { right, wrong }（読みの当たりと外れの数）
 */
export function applyDirect(mod, input, pitch, cfg = CONFIG) {
  const D = cfg.league.direct;
  let right = 0, wrong = 0;
  if (input.pitch) (input.pitch === pitch.kind ? right++ : wrong++);
  if (input.loc) (input.loc === pitch.loc ? right++ : wrong++);
  const eff = right === 2 ? D.bothRight : right === 1 && wrong === 0 ? D.oneRight : right === 1 && wrong === 1 ? D.mixed : wrong > 0 ? D.wrong : null;
  if (eff) { mod.contact += eff.contact; mod.power += eff.power; }
  const st = input.style === "aggressive" ? D.aggressive : input.style === "patient" ? D.patient : null;
  if (st) { mod.kMul *= st.kMul; mod.bbMul *= st.bbMul; }
  if (input.tactic) {
    mod.tactic = input.tactic;
    if (input.tactic === "hitAndRun") { mod.contact += D.hitAndRun.contact; mod.kMul *= D.hitAndRun.kMul; }
  }
  return { right, wrong };
}

/** 作戦が選べるか（走者の状況から） */
export function tacticsAvailable(bases, outs) {
  const any = !!(bases[0] || bases[1] || bases[2]);
  return {
    bunt: any && outs < 2,
    hitAndRun: !!bases[0] && outs < 2,
    steal: (!!bases[0] && !bases[1]) || (!!bases[1] && !bases[2]),
  };
}

// ---------------------------------------------------------------- 実況

const LOC = { in: "内角", out: "外角" };
const NUM = ["初球", "2球目", "3球目", "4球目", "5球目", "6球目", "7球目", "8球目", "9球目", "10球目"];
const OF = ["レフト", "センター", "ライト"];
const IF = ["サード", "ショート", "セカンド", "ファースト"];
const GAP = ["左中間", "右中間", "三塁線", "一塁線"];

export function runnersText(bases) {
  const on = [0, 1, 2].filter((i) => bases[i]);
  if (!on.length) return "ランナーなし";
  if (on.length === 3) return "満塁";
  return on.map((i) => ["一", "二", "三"][i]).join("・") + "塁";
}

function pitchPhrase(rng, pitch, p, result = null) {
  // 見せ球は勝負球とは別に適当に選ぶ。ボールの球は「真ん中寄り」にしない
  const kind = rng.chance(0.5) ? "ストレート" : rng.pick(repertoire(p));
  const where = rng.pick(result === "ball" ? ["内角", "外角", "低め", "高め"] : ["内角", "外角", "低め", "高め", "真ん中寄り"]);
  return `${where}の${kind}`;
}

/** 結果に合うカウントの流れ（最後の1球の前まで）を作る。[{ text, kind: "ball"|"strike"|"foul" }] */
function countFlow(rng, ev, style) {
  let balls, strikes;
  if (ev === "K") { balls = rng.int(0, 3); strikes = 2; }
  else if (ev === "BB") { balls = 3; strikes = rng.int(0, 2); }
  else if (style === "aggressive") { balls = rng.chance(0.6) ? 0 : rng.int(0, 1); strikes = rng.chance(0.6) ? 0 : rng.int(0, 1); }
  else if (style === "patient") { balls = rng.int(1, 3); strikes = rng.int(1, 2); }
  else { balls = rng.int(0, 3); strikes = rng.int(0, 2); }
  const seq = [];
  for (let i = 0; i < balls; i++) seq.push("ball");
  for (let i = 0; i < strikes; i++) seq.push(rng.chance(0.45) ? "foul" : "strike");
  // 並べ替え（2ストライク後のファウルを少し足す）
  for (let i = seq.length - 1; i > 0; i--) { const j = rng.int(0, i); [seq[i], seq[j]] = [seq[j], seq[i]]; }
  if (strikes === 2 && rng.chance(0.35)) seq.push("foul");
  return seq;
}

const RESULT_WORD = { ball: ["見送ってボール", "外れてボール", "見極めてボール"], strike: ["見逃してストライク", "空振り", "見逃しのストライク"], foul: ["ファウル", "カットしてファウル", "当てたがファウル"] };

/**
 * 打席の実況（3〜5行）
 * @param ctx game.js の ctx（打席の前の状況）
 * @param r 打席の結果
 * @param pitch 勝負球
 * @param input 指示（なければ null）
 * @param read 読みの当たり外れ { right, wrong }
 */
export function narrate(rng, ctx, r, pitch, input, read) {
  const lines = [];
  const b = ctx.batter, p = ctx.pitcher;
  lines.push(`${ctx.inning}回${ctx.top ? "表" : "裏"}・${ctx.outs}アウト${runnersText(ctx.bases)}。${ctx.order}番 ${b.name}、マウンドは${p.name}（${pitcherType(p)}）。`);

  for (const e of r.pre || []) {
    if (e.hitAndRun) continue;
    const base = e.base === 2 ? "二塁" : "三塁";
    lines.push(e.ok ? `${e.runner.name}がスタート、${base}へ盗塁成功！` : `${e.runner.name}がスタート…${base}タッチアウト。`);
  }
  if (r.ev === "INNING_OVER") {
    lines.push("この回の攻撃はここまで。打席は次の回へ。");
    return lines;
  }

  const style = input ? input.style : null;
  if (r.ev === "SAC" || r.ev === "BUNT_HIT" || r.ev === "BUNT_FAIL") {
    lines.push(`サインはバント。${NUM[0]}、${LOC[pitch.loc]}の${pitch.name}にバットを寝かせる。`);
  } else {
    const flow = countFlow(rng, r.ev, style);
    if (flow.length) {
      // 2〜3球ずつ1行にまとめる
      const parts = flow.map((k, i) => `${NUM[i]}は${pitchPhrase(rng, pitch, p, k)}、${rng.pick(RESULT_WORD[k])}`);
      for (let i = 0; i < parts.length; i += 3) lines.push(parts.slice(i, i + 3).join("。") + "。");
    }
    const n = flow.length;
    lines.push(`${NUM[Math.min(n, NUM.length - 1)]}、${LOC[pitch.loc]}の${pitch.name}──`);
  }

  lines.push(resultText(rng, r, ctx));
  if (input && (input.pitch || input.loc)) {
    const want = [input.pitch ? (input.pitch === "fast" ? "直球" : "変化球") : null, input.loc ? LOC[input.loc] : null].filter(Boolean).join("・");
    const mark = read.right && !read.wrong ? "的中！" : read.right ? "半分的中" : "外れ…";
    lines.push(`（読み：${want} → ${mark}　実際は${LOC[pitch.loc]}の${pitch.name}）`);
  }
  return lines;
}

export function resultText(rng, r, ctx) {
  const ev = r.ev;
  let t;
  switch (ev) {
    case "HR": t = rng.pick([`打った瞬間それとわかる当たり！ ${rng.pick(OF)}スタンドへ飛び込むホームラン！`, `ぐんぐん伸びる打球は${rng.pick(OF)}へ…入った！ ホームラン！`]); break;
    case "3B": t = `${rng.pick(GAP)}を破る！ 打球が転がる間に三塁へ、スリーベース！`; break;
    case "2B": t = rng.pick([`${rng.pick(GAP)}を破るツーベース！`, `${rng.pick(OF)}の頭上を越える！ ツーベース！`]); break;
    case "1B": t = rng.pick([`${rng.pick(["三遊間", "一二塁間", "センター前", "レフト前", "ライト前"])}へはじき返すヒット！`, `しぶとく${rng.pick(OF)}前に落とすヒット！`]); break;
    case "BB": t = "ボール。フォアボールを選んで一塁へ。"; break;
    case "K": t = rng.pick(["空振り三振。", "見逃し三振。手が出なかった。", "バットが空を切って三振。"]); break;
    case "ROE": t = `${rng.pick(IF)}ゴロ…これをはじいてエラー！ 一塁セーフ。`; break;
    case "OUT":
      if (r.dp) t = `${rng.pick(IF)}ゴロ、ダブルプレー…。`;
      else if (r.sacFly) t = `${rng.pick(OF)}へ大きなフライ、タッチアップで三塁走者がかえる！ 犠牲フライ。`;
      else t = rng.pick([`${rng.pick(IF)}ゴロ。`, `${rng.pick(OF)}フライ。`, `${rng.pick(IF)}ライナー、好捕される。`, `打ち上げて${rng.pick(IF)}フライ。`]);
      break;
    case "SAC": t = "きっちり転がして送りバント成功。"; break;
    case "BUNT_HIT": t = "三塁線への絶妙なバント！ 一塁も間に合わずバントヒット！"; break;
    case "BUNT_FAIL": t = "打球が強すぎた！ 先の走者が封殺され、バント失敗。"; break;
    default: t = "";
  }
  if (r.scored > 0 && ev !== "OUT") {
    const before = ctx.score[ctx.top ? 0 : 1] - ctx.score[ctx.top ? 1 : 0];
    const after = before + r.scored;
    const tag = before < 0 && after > 0 ? "逆転！" : before === 0 && after > 0 ? "勝ち越し！" : before < 0 && after === 0 ? "同点！" : "";
    t += ` ${r.scored}点が入る。${tag}`;
  }
  return t.trim();
}
