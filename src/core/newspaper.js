// スポーツ新聞「コマイスポーツ」（架空の紙面）。主人公が一軍の試合に出た日と、毎週末に発行する。
// 1面の大見出しは、その日いちばん大きなできごとから作る（上ほど優先）：
//   1 優勝・日本一 / 2 サヨナラ打 / 3 プロ初安打・初本塁打、タイトル / 4 一軍昇格・スタメン抜てき / 5 猛打賞・2本塁打
//   6 決勝打 / 7 ケガ・二軍降格 / 8 記録達成 / 9 球団やリーグの話題
// 文章はすべて本作オリジナル。セーブが膨らまないよう、紙面は必要な分だけ残す
import { CONFIG } from "./config.js";
import { weekInfo } from "./calendar.js";
import { standings, leaders } from "./league/season.js";
import { avg, f3, era, batStatsOf, pitStatsOf } from "./league/stats.js";
import { familyName } from "./names.js";
import { managerStyleName } from "./league/managers.js";

export const PAPER_NAME = "コマイスポーツ";
const SEASON_MILESTONES = { h: [100, 150, 200], hr: [10, 20, 30, 40, 50, 60], rbi: [100], sb: [30, 50] };
const CAREER_MILESTONES = { h: [500, 1000, 1500, 2000, 2500, 3000], hr: [100, 200, 300, 400, 500, 600, 700, 800] };
const STAT_NAME = { h: "安打", hr: "本塁打", rbi: "打点", sb: "盗塁" };
// 投手（第2弾 N5）
const P_SEASON = { w: [10, 15, 20], so: [100, 150, 200, 250], sv: [20, 30, 40, 50], hld: [30, 40] };
const P_CAREER = { w: [50, 100, 150, 200], so: [500, 1000, 1500, 2000, 2500, 3000], sv: [100, 200, 250, 300] };
const P_NAME = { w: "勝", so: "奪三振", sv: "セーブ", hld: "ホールド" };

const teamShort = (id) => CONFIG.teams[id].nickname;

/** 不要な undefined キーを除いた小さな art メタ情報を組み立てる（DOM・SVG 文字列なし） */
function compactArt(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

function paper(G) {
  if (!G.paper) G.paper = { seq: 0, issues: [], archive: [] };
  return G.paper;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/** 決まった乱数（同じ号は何度作っても同じ文になる） */
function seeded(n) {
  let x = (n * 2654435761) >>> 0;
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
}

const eraText = (s) => (s.out ? era(s).toFixed(2) : "-.--");
const ipText = (out) => `${Math.floor(out / 3)}${out % 3 ? ` ${out % 3}/3` : ""}回`;

/** 主人公の成績ボックス：今日の成績と今季の通算 */
function heroBox(p, line, subLine = null) {
  if (p.twoWay) {
    const bat = batStatsOf(p, "s") || p.s;
    const pit = pitStatsOf(p, "s") || p.s;
    const bLine = p.role === "p" ? subLine : line;
    const pLine = p.role === "p" ? line : subLine;
    const todayParts = [];
    if (pLine && pLine.g) todayParts.push(`${ipText(pLine.out)} ${pLine.h}安打 ${pLine.r}失点 ${pLine.so}奪三振`);
    if (bLine && bLine.pa) todayParts.push(`${bLine.ab}打数${bLine.h}安打${bLine.hr ? ` ${bLine.hr}本塁打` : ""}${bLine.rbi ? ` ${bLine.rbi}打点` : ""}`);
    const seasonParts = [];
    if (bat && bat.g) seasonParts.push(`${bat.g}試合 打率${f3(avg(bat))} ${bat.hr}本 ${bat.rbi}打点`);
    if (pit && pit.g) seasonParts.push(`${pit.g}登板 ${pit.w}勝${pit.l}敗${pit.sv ? ` ${pit.sv}S` : ""} 防御率${eraText(pit)}`);
    return {
      today: todayParts.length ? todayParts.join(" ／ ") : null,
      season: seasonParts.length ? seasonParts.join(" ／ ") : `${bat?.g || 0}試合 打率${f3(avg(bat))}`,
    };
  }
  const s = p.s;
  if (p.role === "p") {
    return {
      today: line && line.g ? `${ipText(line.out)} ${line.h}安打 ${line.r}失点 ${line.so}奪三振` : null,
      season: `${s.g}登板 ${s.w}勝${s.l}敗${s.sv ? ` ${s.sv}S` : ""}${s.hld ? ` ${s.hld}H` : ""} 防御率${eraText(s)}`,
    };
  }
  return {
    today: line ? `${line.ab}打数${line.h}安打${line.hr ? ` ${line.hr}本塁打` : ""}${line.rbi ? ` ${line.rbi}打点` : ""}` : null,
    season: `${s.g}試合 打率${f3(avg(s))} ${s.hr}本 ${s.rbi}打点`,
  };
}

/** 節目の記録（この試合で越えたもの） */
export function milestonesCrossed(p, line) {
  const out = [];
  const s = batStatsOf(p, "s") || p.s, c = batStatsOf(p, "c") || p.c;
  for (const [k, list] of Object.entries(SEASON_MILESTONES)) {
    const now = s[k] || 0, before = now - (line[k] || 0);
    for (const m of list) if (before < m && now >= m) out.push(`今季${m}${STAT_NAME[k]}`);
  }
  for (const [k, list] of Object.entries(CAREER_MILESTONES)) {
    const now = (c[k] || 0) + (s[k] || 0), before = now - (line[k] || 0);
    for (const m of list) if (before < m && now >= m) out.push(`通算${m}${STAT_NAME[k]}`);
  }
  return out;
}

/** 投手の節目の記録（この試合で越えたもの） */
export function pitchMilestonesCrossed(p, line) {
  const out = [];
  const s = pitStatsOf(p, "s") || p.s, c = pitStatsOf(p, "c") || p.c;
  for (const [k, list] of Object.entries(P_SEASON)) {
    const now = s[k] || 0, before = now - (line[k] || 0);
    for (const m of list) if (before < m && now >= m) out.push(`今季${m}${P_NAME[k]}`);
  }
  for (const [k, list] of Object.entries(P_CAREER)) {
    const now = (c[k] || 0) + (s[k] || 0), before = now - (line[k] || 0);
    for (const m of list) if (before < m && now >= m) out.push(`通算${m}${P_NAME[k]}`);
  }
  return out;
}

/** 投手の主人公の試合の見出し（第2弾 N5） */
function pitchStory(rng, p, line, f, ctx) {
  const { nm, my, opp, score, won, tie } = ctx;
  const ps = pitStatsOf(p, "s") || p.s;
  const ip = ipText(line.out);
  const res = `チームは${opp}に${score}で${won ? "勝利" : tie ? "引き分け" : "敗れた"}。`;
  const today = `${ip}を投げて${line.h}安打${line.r}失点、${line.so}奪三振${line.bb ? `、${line.bb}四球` : ""}。`;
  if (f.perfect) return { pr: 1, head: `${nm} 完全試合！`, sub: `${opp}打線を一人も塁に出さず`, body: [`${nm}が${opp}戦で完全試合を達成した。27人の打者を、一人も塁に出さなかった。`, `${line.so}個の三振を奪い、最後の打者を打ち取ると、捕手と抱き合った。`, `${nm}「夢みたい。後ろを守ってくれたみんなのおかげ」`] };
  if (f.noHitter) return { pr: 2, head: `${nm} ノーヒットノーラン！`, sub: `${opp}打線を無安打に封じる`, body: [`${nm}が${opp}戦でノーヒットノーランを達成した。`, `${line.bb ? `${line.bb}四球を出しながらも` : ""}最後まで${opp}打線に安打を許さなかった。`, pick(rng, [`${nm}「途中から意識した。最後は足が震えた」`, `${nm}「一生忘れない日になった」`])] };
  if (f.firstWin) return { pr: 3, head: `${nm} プロ初勝利！`, sub: `${my}、${opp}に${score}`, body: [`${nm}が待望のプロ初勝利を挙げた。`, today, pick(rng, ["ウイニングボールを手に「一生の宝物」と笑った。", "ベンチ前で仲間から手荒い祝福を受けた。"])] };
  if (f.firstSave) return { pr: 3, head: `${nm} プロ初セーブ`, sub: `${my}、${opp}との接戦を${score}で制す`, body: [`最終回を任された${nm}が、リードを守ってプロ初セーブを挙げた。`, "「心臓が飛び出しそうだった」と苦笑いした。"] };
  if (f.shutout) return { pr: 3, head: pick(rng, [`${nm} 完封！`, `${nm} 9回0封`]), sub: `${my}、${opp}を${score}で下す`, body: [`${nm}が${opp}打線を${line.h}安打に抑え、完封勝利を挙げた。`, `${line.so}個の三振を奪った。`, pick(rng, [`${nm}「最後まで投げさせてもらえてうれしい」`, "首脳陣も「文句なし」と目を細めた。"])] };
  if (f.streak) return { pr: 4, head: `${nm} ${f.streak}回連続無失点`, sub: "鉄壁の投球が続く", body: [`${nm}がこの日も無失点に抑え、連続無失点を${f.streak}回に伸ばした。`, today, "「1点もやらないつもりで投げている」と表情を崩さなかった。"] };
  if (f.k10) return { pr: 5, head: `${nm} ${line.so}奪三振の快投`, sub: won ? `${my}、${opp}に${score}` : `${my}は${score}で${tie ? "引き分け" : "敗れる"}`, body: [`${nm}が三振の山を築いた。`, today, res] };
  if (f.cg && won) return { pr: 5, head: `${nm} 完投勝利`, sub: `${my}、${opp}に${score}`, body: [`${nm}が最後まで一人で投げ抜き、${opp}を下した。`, today, `${nm}「打線に助けられた」`] };
  if (f.milestones && f.milestones.length) return { pr: 8, head: `${nm} ${f.milestones[0]}`, sub: "節目の記録に到達", body: [`${nm}が${f.milestones[0]}に到達した。`, today, res] };
  if (line.w) return { pr: 6, head: pick(rng, [`${nm} ${ps.w}勝目`, `${nm} 好投で${ps.w}勝目`]), sub: `${my}、${opp}に${score}`, body: [today, res, pick(rng, ["「テンポよく投げられた」と振り返った。", "捕手の好リードにも感謝した。"])] };
  if (line.sv) return { pr: 6, head: `${nm} ${ps.sv}セーブ目`, sub: `${my}、${opp}に${score}`, body: [`最終回を${nm}が締めた。`, res] };
  if (line.l && line.r >= 5) return { pr: 7, head: `${nm} ${line.r}失点で${ps.l}敗目`, sub: `${my}、${opp}に${score}で敗れる`, body: [`${nm}が${opp}打線につかまった。`, today, "「申し訳ない。次で取り返す」と唇をかんだ。"] };
  return { pr: 9, head: won ? `${my} ${opp}を下す` : tie ? `${my} ${opp}と引き分け` : `${my} ${opp}に敗れる`, sub: `${nm}は${ip}${line.r}失点`, body: [`${my}は${opp}と対戦し、${score}で${won ? "勝利" : tie ? "引き分け" : "敗れた"}。`, `${nm}は${today}`] };
}

/** 二刀流が同じ試合で投打に活躍したときの見出し（オリジナルの言い回し） */
function twoWayStory(rng, p, pLine, bLine, f, ctx) {
  const { nm, my, opp, score } = ctx;
  const ps = pitStatsOf(p, "s") || p.s;
  const ip = ipText(pLine.out);
  const batSum = `${bLine.ab}打数${bLine.h}安打${bLine.hr ? `${bLine.hr}本塁打` : ""}${bLine.rbi ? `${bLine.rbi}打点` : ""}`;
  const pitSum = `${ip}を${pLine.r}失点、${pLine.so}奪三振`;

  if (pLine.w > 0 && bLine.hr > 0) {
    return {
      pr: 2,
      head: pick(rng, [
        `${nm} 投げて勝ち、打って一発！`,
        `${nm} 自ら援護弾で${ps.w}勝目！`,
        `${nm} 投打で主役！ 勝利＆${bLine.hr}本塁打`,
      ]),
      sub: `${my}、${opp}に${score}で勝利`,
      body: [
        `${nm}がマウンドと打席の両方で輝きを放った。`,
        `投げては${pitSum}で今季${ps.w}勝目を挙げ、打っては${batSum}の活躍。`,
        pick(rng, [`${nm}「投げる日も打席で貢献したかった」`, `${nm}「どっちの仕事も全力でやり切れた」`]),
      ],
    };
  }
  if ((f.shutout || f.cg || f.k10) && bLine.h >= 2) {
    const feat = f.shutout ? "完封" : f.k10 ? `${pLine.so}奪三振` : "完投";
    return {
      pr: 2,
      head: `${nm} 投打に圧倒！ ${feat}＆${bLine.h}安打`,
      sub: `${my}、${opp}戦を${score}`,
      body: [
        `${nm}が投げても打っても試合を支配した。`,
        `${pitSum}の力投に加え、バットでも${batSum}と止まらなかった。`,
        "相手ベンチも「一人二役とはこのことか」と脱帽した。",
      ],
    };
  }
  if (pLine.w > 0 && (bLine.h >= 3 || f.goAhead)) {
    return {
      pr: 3,
      head: `${nm} 投打で躍動！ ${ps.w}勝目＆${f.goAhead ? "決勝打" : `${bLine.h}安打`}`,
      sub: `${my}、${opp}に${score}で勝利`,
      body: [
        `${nm}が${pitSum}で${ps.w}勝目を挙げるとともに、打席でも${batSum}で勝利を呼び込んだ。`,
        `${nm}「一人二役の疲れより、勝てた喜びが大きい」`,
      ],
    };
  }
  if (bLine.hr > 0) {
    return {
      pr: 4,
      head: `${nm} マウンドと打席で存在感、豪快アーチ`,
      sub: `${my}は${opp}に${score}`,
      body: [
        `先発のマウンドに上がった${nm}が、打席でも${bLine.hr}本塁打を放った。`,
        `投球は${pitSum}、打撃は${batSum}だった。`,
      ],
    };
  }
  return null;
}

/**
 * 試合の号（主人公が一軍の試合に出た日）
 * @param game nextGame の out（result・heroLine・dayScores・facts）
 */
export function gameIssue(G, game) {
  const L = G.L, p = L.players[G.heroId];
  const r = game.result, line = game.heroLine, subLine = game.heroSubLine || null, f = game.facts || {};
  if (!r) return null;
  const P = paper(G);
  const id = ++P.seq;
  const rng = seeded(id + L.year * 1000);
  const mine = r.home === p.teamId ? r.homeScore : r.awayScore;
  const theirs = r.home === p.teamId ? r.awayScore : r.homeScore;
  const opp = teamShort(r.home === p.teamId ? r.away : r.home);
  const my = teamShort(p.teamId);
  const won = mine > theirs, tie = mine === theirs;
  const nm = familyName(p.name);
  const score = `${mine}-${theirs}`;
  const bLine = p.role === "p" ? subLine : line;
  const pLine = p.role === "p" ? line : subLine;
  let pr = 9, head, sub, body, art;

  if (f.pitched && pLine) {
    const tw = p.twoWay && bLine && bLine.pa > 0 && !f.perfect && !f.noHitter
      ? twoWayStory(rng, p, pLine, bLine, f, { nm, my, opp, score, won, tie })
      : null;
    if (tw) {
      ({ pr, head, sub, body } = tw);
      art = compactArt({ kind: "game", id: "allStar", poseId: bLine.hr > 0 ? "homerun" : "pitching", teamId: p.teamId });
    } else {
      ({ pr, head, sub, body } = pitchStory(rng, p, pLine, f, { nm, my, opp, score, won, tie }));
      if (p.twoWay && bLine && bLine.h > 0) {
        body.push(`打席でも${bLine.ab}打数${bLine.h}安打${bLine.hr ? `${bLine.hr}本塁打` : ""}を記録した。`);
      }
      art = compactArt({ kind: "game", id: "allStar", poseId: "pitching", teamId: p.teamId, expr: pLine.l && pLine.r >= 5 ? "sad" : undefined });
    }
    if (pr !== 8 && f.milestones && f.milestones.length) body.push(`この日、${f.milestones.join("・")}に到達した。`);
  } else if (f.walkoff) {
    pr = 2;
    head = f.walkoffHr ? `${nm} サヨナラ弾！` : pick(rng, [`${nm} サヨナラ打！`, `${nm} 劇的サヨナラ！`]);
    sub = pick(rng, [`${opp}を${score}で下す`, `${r.innings}回裏、${opp}を沈めた`]);
    body = [`${my}は${r.innings}回裏、${nm}が試合を決めた。`,
      f.walkoffHr ? "打球はそのままスタンドへ。ダイヤモンドを回る間、ベンチの仲間が本塁で待ち構えた。" : pick(rng, ["打球が外野を転がる間に走者がかえり、ベンチから仲間が飛び出した。", "スタンドが総立ちになる一打だった。"]),
      `${nm}「みんなが回してくれた打席。打つしかなかった」`];
    art = compactArt({ kind: "game", id: "allStar", poseId: f.walkoffHr ? "homerun" : "batting", teamId: p.teamId });
  } else if (f.firstHr || f.firstHit) {
    pr = 3;
    head = f.firstHr ? `${nm} プロ初アーチ！` : `${nm} プロ初安打！`;
    sub = f.firstHr ? `記念の一発で${won ? "チームの勝利に貢献" : "存在感"}` : `${won ? "チームも" + score + "で勝利" : "苦しい試合で光った一本"}`;
    body = [`${nm}が待望の${f.firstHr ? "プロ初本塁打" : "プロ初安打"}を記録した。`, `ボールは${pick(rng, ["ベンチに届けられ", "記念にもらい受け"])}、「一生の宝物です」と笑顔を見せた。`, `チームは${opp}に${score}で${won ? "勝利" : tie ? "引き分け" : "敗れた"}。`];
    art = compactArt({ kind: "game", id: "allStar", poseId: f.firstHr ? "homerun" : "batting", teamId: p.teamId });
  } else if (bLine && (bLine.h >= 3 || bLine.hr >= 2)) {
    pr = 5;
    head = bLine.hr >= 2 ? `${nm} ${bLine.hr}発！ 止まらない` : `${nm} ${bLine.h}安打 猛打賞`;
    sub = won ? (mine - theirs >= 3 ? `${my}、${opp}に${score}で快勝` : `${my}、${opp}との接戦を${score}で制す`) : `${my}は${score}で${tie ? "引き分け" : "惜敗"}`;
    body = [`${nm}が${bLine.ab}打数${bLine.h}安打${bLine.rbi ? `${bLine.rbi}打点` : ""}と大当たり。`, pick(rng, ["「ボールがよく見えている」と手ごたえを口にした。", "首脳陣も「今は何を投げられても打つ」と舌を巻いた。"]), `チームは${opp}に${score}で${won ? "勝利" : tie ? "引き分け" : "敗れた"}。`];
    art = compactArt({ kind: "game", id: "allStar", poseId: bLine.hr >= 2 ? "homerun" : "batting", teamId: p.teamId });
  } else if (f.goAhead && won) {
    pr = 6;
    head = pick(rng, [`${nm} 決勝打`, `${nm}の一打で勝ち越し`]);
    sub = `${my}、${opp}に${score}`;
    body = [`同点の場面で${nm}が勝ち越しの一打を放った。`, "このリードを投手陣が守り切った。", `${nm}「つなぐ気持ちで打席に入った」`];
    art = compactArt({ kind: "game", id: "allStar", poseId: "batting", teamId: p.teamId });
  } else if (f.milestones && f.milestones.length) {
    pr = 8;
    head = `${nm} ${f.milestones[0]}`;
    sub = `節目の記録に到達`;
    body = [`${nm}が${f.milestones[0]}に到達した。`, "「通過点。もっと積み上げたい」と前を向いた。", `チームは${opp}に${score}で${won ? "勝利" : tie ? "引き分け" : "敗れた"}。`];
    art = compactArt({ kind: "game", id: "allStar", poseId: String(f.milestones[0]).includes("本塁打") ? "homerun" : "batting", teamId: p.teamId });
  } else {
    head = won ? pick(rng, [`${my} ${opp}を下す`, `${my}、${score}で白星`]) : tie ? `${my} ${opp}と引き分け` : pick(rng, [`${my} ${opp}に敗れる`, `${my}、あと一本が出ず`]);
    sub = `${nm}は${bLine && bLine.pa ? `${bLine.ab}打数${bLine.h}安打` : "出番なし"}`;
    body = [`${my}は${opp}と対戦し、${score}で${won ? "勝利" : tie ? "引き分け" : "敗れた"}。`, bLine && bLine.pa ? `${nm}は${bLine.ab}打数${bLine.h}安打${bLine.rbi ? `${bLine.rbi}打点` : ""}。` : `${nm}に出番はなかった。`];
    art = !bLine || !bLine.pa
      ? compactArt({ kind: "mascot", id: "allStar", teamId: p.teamId })
      : compactArt({ kind: "game", id: "allStar", poseId: bLine.hr > 0 ? "homerun" : "batting", teamId: p.teamId });
  }
  // 記録は見出しにならなくても記事に添える
  if (!f.pitched && pr !== 8 && f.milestones && f.milestones.length) body.push(`この日、${f.milestones.join("・")}に到達した。`);

  if (game.anniversary) {
    const years = game.anniversary.years;
    if (pr === 9) {
      head = `${my} 創設${years}周年記念試合${won ? "を勝利で飾る！" : tie ? "は熱戦ドロー" : "は惜敗"}`;
      sub = `記念ユニフォームに大観衆、${nm}もグラウンドで躍動`;
      body.unshift(`球団創設${years}周年を記念した特別な一戦が行われ、選手たちは記念ユニフォームでプレーした。`);
    } else {
      sub = `【${years}周年記念試合】${sub}`;
      body.push(`球団創設${years}周年の記念ユニフォームで迎えた大一番で、満員のファンを沸かせた。`);
    }
    pr = Math.min(pr, 3);
  }

  const issue = {
    id, kind: "game", year: L.year, week: G.week, pr, head, sub, body, art,
    box: heroBox(p, line, subLine),
    scores: (game.dayScores || []).map((x) => [x.away, x.as, x.home, x.hs]),
    standings: compactStandings(L, CONFIG.teams[p.teamId].league),
  };
  P.issues.push(issue);
  return issue;
}

/** 中面の部門の上位3人（野手なら打撃3部門、投手なら投手3部門） */
function leaderBox(L, lg, p) {
  const cats = p.role === "p" ? ["era", "w", "so"] : ["avg", "hr", "rbi"];
  const fmt = (cat, v) => (cat === "avg" ? f3(v) : cat === "era" ? v.toFixed(2) : v);
  return cats.map((cat) => [cat, leaders(L, lg, cat, 3).map((x) => [x.p.name, x.p.teamId, fmt(cat, x.value), x.p.id === p.id ? 1 : 0])]);
}

function compactStandings(L, lg) {
  return standings(L, lg).map((x) => [x.teamId, x.rec.w, x.rec.l, x.rec.t]);
}

/**
 * 週末の号（毎週）。その週のいちばん大きなできごと（昇格・ケガ・タイトル・日本一など）か、球団の話題
 */
export function weeklyIssue(G, sum) {
  const L = G.L, p = L.players[G.heroId];
  const P = paper(G);
  const id = ++P.seq;
  const rng = seeded(id + L.year * 1000);
  const nm = familyName(p.name), my = teamShort(p.teamId);
  const lg = CONFIG.teams[p.teamId].league;
  let pr = 9, head, sub, body, art;
  const st = sum.status;
  const news = sum.news || [];
  const wInfo = weekInfo(sum.week);
  const phId = wInfo.phase.id;
  const isPostEnd = phId === "postseason" && wInfo.weekInPhase === wInfo.phase.weeks - 1;
  const afterPost = isPostEnd || phId === "fallCamp" || phId === "offseason";
  const inRegular = phId === "seasonFirst" || phId === "interleague" || phId === "allStar" || phId === "seasonSecond";
  const beforeSeason = phId === "selfTraining" || phId === "springCamp" || phId === "exhibition";
  const champ = L.post && L.post.done && L.post.champion !== null && afterPost ? L.post.champion : null;
  const title = news.find((n) => n.type === "title");
  const intlNews = news.find((n) => n.type === "intl" && n.main) || news.find((n) => n.type === "intl");
  const intl = sum.intl || null;
  const injury = news.find((n) => n.type === "injury");
  const awaken = news.find((n) => n.type === "awaken");
  const cap = sum.paperCaptain || news.find((n) => n.type === "captain" && (n.action === "appointed" || n.action === "removed"));
  const legacyEvs = Array.isArray(sum.legacyEvents) ? sum.legacyEvents : [];
  const legacyEv = legacyEvs[0] || null;
  const scandal = sum.paperScandal || news.find((n) => n.type === "scandal" && n.text.startsWith("週刊誌に「")); // 記事になった週だけ
  const rival = news.find((n) => n.type === "rival" && n.big); // 宿命の一発・連続三振・ライバルの球団とのシリーズ
  const up = st && CONFIG.statuses.findIndex((x) => x.id === st.to) > CONFIG.statuses.findIndex((x) => x.id === st.from);

  // 他球団が日本一でも、主人公が今季の表彰を受けていれば、そちらを1面に（オフの間ずっと1面に残るので）
  const myTitles = champ !== null && champ !== p.teamId && isPostEnd ? p.titles.filter((t) => t.year === L.year).map((t) => t.name) : [];
  const trade = sum.paperTrade;
  const recEvs = Array.isArray(sum.recordEvents) ? sum.recordEvents : [];
  const recBroken = recEvs.find((e) => e.kind === "broken");
  const recTied = recEvs.find((e) => e.kind === "tied");
  const recNear = recEvs.find((e) => e.kind === "near");
  const recStart = recEvs.find((e) => e.kind === "start");
  const recMissed = recEvs.find((e) => e.kind === "missed");
  const recPose = (ev) => (ev.role === "p" ? "pitching" : ev.id.includes("Hr") ? "homerun" : "batting");

  if (recBroken) {
    pr = 1;
    head = `歴史を塗り替えた！ ${nm} ${recBroken.name}新記録`;
    sub = `${recBroken.valText}をマーク、${recBroken.prevHolder}の${recBroken.prevValText}を超える`;
    body = [
      `${my}の${nm}が${recBroken.name}で${recBroken.valText}を記録し、リーグ記録を更新した。`,
      `これまでの記録は${recBroken.prevHolder}が持っていた${recBroken.prevValText}だった。`,
      pick(rng, [`${nm}「記録の本に自分の名前が残るなんて信じられない」`, `${nm}「支えてくれた仲間とファンのおかげでたどり着けた数字です」`]),
    ];
    art = compactArt({ kind: "game", id: "allStar", poseId: recPose(recBroken), teamId: p.teamId });
  } else if (trade) {
    pr = 3;
    head = `${nm} ${teamShort(trade.to)}へ電撃移籍`;
    sub = `${teamShort(trade.from)}から新天地へ`;
    body = [`${teamShort(trade.from)}の${nm}が、トレードで${teamShort(trade.to)}に移籍することが決まった。`, pick(rng, ["「チャンスをくれた球団に、結果で応えたい」と決意を語った。", `「${teamShort(trade.from)}のファンには感謝しかない」と別れを惜しんだ。`])];
    art = compactArt({ kind: "scene", id: "draft", poseId: "suit", teamId: trade.to });
  } else if (myTitles.length) {
    pr = 3;
    head = myTitles.length > 1 ? `${nm} ${myTitles[0]}など${myTitles.length}冠` : `${nm} ${myTitles[0]}`;
    sub = `日本一は${teamShort(champ)}`;
    body = [`今季の表彰で、${nm}は${myTitles.join("・")}に輝いた。`, `日本シリーズは${teamShort(champ)}が制した。${my}は来季の巻き返しを誓う。`];
    art = compactArt({ kind: "scene", id: "allStar", poseId: "suit", teamId: p.teamId });
  } else if (champ !== null && isPostEnd) {
    pr = 1;
    head = champ === p.teamId ? `${my}、歓喜の日本一！` : `${teamShort(champ)}が日本一`;
    sub = champ === p.teamId ? `${nm}も歓喜の輪に` : `${my}の挑戦は来季へ`;
    body = champ === p.teamId ? [`${my}が日本シリーズを制し、日本一に輝いた。`, `${nm}は「このチームで勝てて本当によかった」と声を震わせた。`] : [`日本シリーズは${teamShort(champ)}が制した。`, `${my}は来季の巻き返しを誓う。`];
    art = champ === p.teamId
      ? compactArt({ kind: "champion", id: "allStar", teamId: p.teamId })
      : compactArt({ kind: "mascot", id: "allStar", teamId: champ });
  } else if (recTied) {
    pr = 2;
    head = `${nm} 歴代記録に並ぶ！ ${recTied.name}${recTied.curText}`;
    sub = recTied.id === "seasonAvg" || recTied.id === "seasonEra"
      ? "このまま守り切れば歴史が動く大一番へ"
      : "あと1つで歴史が動く大一番へ";
    body = [
      `${my}の${nm}が${recTied.name}で${recTied.curText}に到達し、リーグ記録に並んだ。`,
      "記録を更新する瞬間を、球場中が固唾をのんで見守っている。",
      `${nm}「ここまで来たら、自分の名前を刻みたい」`,
    ];
    art = compactArt({ kind: "game", id: "allStar", poseId: recPose(recTied), teamId: p.teamId });
  } else if (title) {
    pr = 3;
    head = `${nm} ${title.text.replace("を獲得！", "")}獲得！`;
    sub = "シーズンの表彰が決まる";
    body = [`今季の表彰が発表され、${nm}が${title.text.replace("を獲得！", "")}に輝いた。`, "「支えてくれた人たちに感謝したい」と喜びを語った。"];
    art = compactArt({ kind: "scene", id: "allStar", poseId: "suit", teamId: p.teamId });
  } else if (intl || intlNews) {
    const sel = intl ? intl.heroSelected : Boolean(intlNews && intlNews.selected);
    const pl = intl ? intl.placement : (intlNews && intlNews.placement) || "group";
    const plLabel = pl === "champion" ? "世界一" : pl === "runnerUp" ? "準優勝" : pl === "semi" ? "ベスト4" : "予選敗退";
    const recStr = intl ? `${intl.wins}勝${intl.losses}敗${intl.ties ? `${intl.ties}分` : ""}` : "";
    if (sel) {
      pr = pl === "champion" ? 2 : 3;
      const isFinal = pl === "champion" || pl === "runnerUp";
      art = compactArt({ kind: "scene", id: isFinal ? "intlStadium" : "intlCeremony", variant: isFinal ? "final" : undefined, poseId: "nationalTeam", teamId: p.teamId });
      if (pl === "champion") {
        head = `侍 ${nm} 世界一に貢献！`;
        sub = `日本代表が国際大会を制覇${recStr ? `（${recStr}）` : ""}`;
        body = [`${my}の${nm}が日本代表の一員として国際大会を戦い、見事に頂点に立った。`, `${nm}「この日のために野球をやってきた。最高の仲間と勝ててうれしい」`];
      } else if (pl === "runnerUp") {
        head = `侍 ${nm} 国際大会で準優勝`;
        sub = `決勝で惜敗も堂々の銀メダル${recStr ? `（${recStr}）` : ""}`;
        body = [`日本代表に選ばれた${nm}は決勝まで勝ち上がったが、あと一歩届かなかった。`, `${nm}「悔しいけれど、世界の舞台で得たものをシーズンに持ち帰る」`];
      } else {
        head = `日本代表 ${nm}、世界と戦う`;
        sub = `国際大会は${plLabel}${recStr ? `（${recStr}）` : ""}`;
        body = [`${my}の${nm}が日本代表に選出され、4年に一度の国際大会に挑んだ。`, `${nm}「日の丸を背負った経験は必ずチームに還元したい」`];
      }
    } else {
      pr = 6;
      head = pl === "champion" ? "日本代表が国際大会で世界一！" : `日本代表は${plLabel}`;
      sub = `${nm}は選出外「次は選ばれる選手に」`;
      body = [`4年に一度の国際大会が行われ、日本代表は${plLabel}${recStr ? `（${recStr}）` : ""}で大会を終えた。`, `${nm}は「悔しさをバネにシーズンで結果を出したい」と前を向いた。`];
      art = compactArt({ kind: "scene", id: "intlStadium", variant: "group", teamId: p.teamId });
    }
  } else if (recNear) {
    pr = 3;
    head = `${nm} 新記録へ秒読み！ ${recNear.name}${recNear.remainShort}`;
    sub = `リーグ記録${recNear.targetText}に迫る快進撃`;
    body = [
      `${my}の${nm}が${recNear.name}で現在${recNear.curText}を記録し、リーグ記録（${recNear.targetText}）まで${recNear.remainShort}に迫った。`,
      recNear.role === "p"
        ? "圧巻の投球にファンも総立ちで声援を送っている。"
        : "連日の快音にファンも総立ちで声援を送っている。",
    ];
    art = compactArt({ kind: "game", id: "allStar", poseId: recPose(recNear), teamId: p.teamId });
  } else if (awaken) {
    pr = 4;
    head = `${nm} 覚醒`;
    sub = "首脳陣も驚く変身ぶり";
    body = [`${nm}の動きが見違えるように変わった。`, awaken.text.replace("覚醒！ ", "") + "。", "コーチ「何かをつかんだようだ」"];
    art = compactArt({ kind: "scene", id: "allStar", poseId: "awaken", teamId: p.teamId });
  } else if (cap) {
    const appointed = cap.action === "appointed";
    pr = appointed ? 4 : 5;
    head = appointed ? `${nm} 新キャプテンに就任` : `${nm} キャプテン退任`;
    sub = appointed ? `${my}、新体制でシーズンへ` : (cap.nextName ? `${cap.nextName}が後任に` : `${my}、新たな主将体制へ`);
    body = appointed
      ? [`${my}の新キャプテンに${nm}が就任した。`, "「チームを引っ張るつもりで戦いたい」と力を込めた。"]
      : [`${nm}が${my}のキャプテンから外れることになった。`, cap.nextName ? `後任は${cap.nextName}が務める。` : "「自分のプレーに集中して貢献したい」と語った。"];
    art = appointed
      ? compactArt({ kind: "scene", id: "managerRoom", poseId: "captain", teamId: p.teamId })
      : compactArt({ kind: "scene", id: "managerRoom", teamId: p.teamId, actor: "managerSad" });
  } else if (legacyEv) {
    pr = 4;
    if (legacyEv.kind === "combined") {
      const unitShort = legacyEv.stat === "hr" ? "本塁打" : legacyEv.stat === "h" ? "安打" : legacyEv.stat === "w" ? "勝" : "S";
      const unitBody = legacyEv.stat === "hr" ? "本塁打" : legacyEv.stat === "h" ? "安打" : legacyEv.stat === "w" ? "勝" : "セーブ";
      head = `${nm} 親子で通算${legacyEv.milestone}${unitShort}`;
      sub = `${legacyEv.parentName}さん（親）と刻んだ節目の数字`;
      body = [
        `${my}の${nm}が、${legacyEv.parentName}さん（親）との親子通算で${legacyEv.milestone}${unitBody}に到達した。`,
        `親の通算${legacyEv.parentVal}に自身の${legacyEv.heroVal}を重ね、合計${legacyEv.total}とした。`,
        `${nm}「親の背中を追いながら、ひとつの大きな数字に届いてうれしい」`,
      ];
      art = compactArt({ kind: "game", id: "allStar", poseId: p.role === "p" ? "pitching" : legacyEv.stat === "hr" ? "homerun" : "batting", teamId: p.teamId });
    } else {
      head = `${nm} 親の${legacyEv.age}歳を超えた！`;
      sub = `今季${legacyEv.heroVal}${legacyEv.unit}、${legacyEv.parentName}さん（親）の記録を上回る`;
      body = [
        `${my}の${nm}が${legacyEv.age}歳のシーズンで${legacyEv.label}${legacyEv.heroVal}${legacyEv.unit}をマークし、${legacyEv.parentName}さん（親）が同じ年齢で残した${legacyEv.parentVal}${legacyEv.unit}を超えた。`,
        `${nm}「同じ年の親の数字を意識していた。さらに上を目指したい」`,
      ];
      art = compactArt({ kind: "game", id: "allStar", poseId: p.role === "p" ? "pitching" : legacyEv.stat === "hr" ? "homerun" : "batting", teamId: p.teamId });
    }
  } else if (scandal) {
    pr = 6;
    const what = scandal.text.match(/「(.+?)」/)[1];
    head = `${nm} ${what}報道`;
    sub = "球団は事実関係を確認中";
    body = [`${my}の${nm}について、一部週刊誌が「${what}」を報じた。`, pick(rng, ["球団関係者は「本人から話を聞く」とコメントした。", "チーム内からは「今は野球に集中してほしい」との声も。"])];
    art = compactArt({ kind: "scene", id: "tabloidCover", teamId: p.teamId });
  } else if (st && up) {
    pr = 4;
    const rp = p.role === "p" && p.life.pitchRole === "rp";
    const pb = sum.paperPosBattle;
    head = st.to === "bench" ? `${nm} 一軍昇格 「チャンスはつかむ」`
      : st.to === "starter" ? (p.role !== "p" ? `${nm} スタメン抜てき` : rp ? `${nm} 勝ちパターン入り` : `${nm} 先発ローテ入り`)
        : st.to === "core" ? (p.role !== "p" ? `${nm} 中軸に座る` : rp ? `${nm} 守護神に指名` : `${nm} エースの座へ`) : `${nm} 支配下登録`;
    if (pb && pb.outcome === "won") {
      sub = `${pb.weeks}週間の${pb.rivalName}との${pb.pos}争いを制す`;
      body = [
        `${nm}が${st.reason.replace("！", "")}。`,
        `${pb.weeks}週間に及んだ${pb.rivalName}とのポジション争いに決着をつけた形だ。`,
        pick(rng, ["「ずっと意識していた相手。ここからが本当の勝負」と表情を引き締めた。", "首脳陣も「切磋琢磨がチームを強くした」と目を細めた。"]),
      ];
    } else {
      sub = st.reason;
      body = [`${nm}が${st.reason.replace("！", "")}。`, pick(rng, ["「ここからが勝負」と表情を引き締めた。", "首脳陣は「結果を出し続ければ使う」と期待を込めた。"])];
    }
    art = compactArt({ kind: "game", id: "allStar", poseId: p.role === "p" ? "pitching" : "batting", teamId: p.teamId });
  } else if (injury || (st && !up)) {
    pr = 7;
    const pb = sum.paperPosBattle;
    head = injury ? `${nm} 無念の離脱` : `${nm} 二軍で再調整`;
    if (!injury && pb && pb.outcome === "lost") {
      if (pb.isDisciple) {
        head = `${nm}と弟子・${familyName(pb.rivalName)}が師弟対決`;
        sub = `${pb.weeks}週間の競争を経て、${pb.rivalName}が一歩前へ`;
        body = [
          `${nm}が${st.reason}。`,
          `${pb.weeks}週間にわたり${pb.pos}を争ってきた弟子・${pb.rivalName}に、ついにその座を明け渡す形となった。`,
          `${nm}は「悔しさはあるが、ここまで育ってくれたことが誇らしくもある」と前を向いた。`,
        ];
      } else {
        sub = `${pb.weeks}週間続いた${pb.rivalName}との${pb.pos}争いに敗れる`;
        body = [
          `${nm}が${st.reason}。`,
          `${pb.weeks}週間続いた${pb.rivalName}とのポジション争いは、ひとまず相手に軍配が上がった。`,
          "「このままでは終われない。もう一度はい上がる」と巻き返しを誓った。",
        ];
      }
    } else {
      sub = injury ? injury.text : st.reason;
      body = injury ? [`${nm}が${injury.text.replace("ケガ", "けが")}で離脱することになった。`, "「早く戻れるように、できることをやる」と前を向いた。"] : [`${nm}が${st.reason}。`, "「もう一度、はい上がる」と巻き返しを誓った。"];
    }
    art = injury
      ? compactArt({ kind: "scene", id: "clinic", poseId: "down", teamId: p.teamId, expr: "injured" })
      : compactArt({ kind: "scene", id: "farmField", teamId: p.teamId, expr: "sad" });
  } else if (recStart) {
    pr = 5;
    head = `${nm} ${recStart.name}の記録へ挑戦`;
    sub = `現在${recStart.curText}、リーグ記録は${recStart.targetText}`;
    body = [
      `${my}の${nm}が${recStart.name}で快調なペースを見せている。`,
      `このままの勢いを保てば、歴代記録${recStart.targetText}も視界に入る。`,
    ];
    art = compactArt({ kind: "game", id: "allStar", poseId: recPose(recStart), teamId: p.teamId });
  } else if (recMissed) {
    pr = 5;
    head = `${nm} 記録更新は惜しくも届かず`;
    sub = `${recMissed.name}は${recMissed.curText}（記録 ${recMissed.targetText}）`;
    body = [
      `リーグ記録（${recMissed.targetText}）に迫っていた${my}の${nm}だったが、${recMissed.curText}で挑戦は幕を閉じた。`,
      "あと一歩のところで届かなかったものの、スタンドからは温かい拍手が送られた。",
      `${nm}「この悔しさを糧にして、また次のチャンスを狙いたい」`,
    ];
    art = compactArt({ kind: "game", id: "allStar", poseId: recMissed.role === "p" ? "pitching" : "batting", teamId: p.teamId, expr: "sad" });
  } else if (sum.paperAnniversary) {
    const anniv = sum.paperAnniversary;
    pr = 4;
    head = `${my} 創設${anniv.years}周年記念試合を開催`;
    sub = `記念ユニフォームに包まれた特別な一週間、${nm}も大歓声に応える`;
    body = [
      `${my}が球団創設${anniv.years}周年の記念試合を行い、球場は節目を祝うファンで埋め尽くされた。`,
      `${nm}は「歴史のあるユニフォームを着て戦えて身が引き締まった」と語った。`,
    ];
    art = compactArt({ kind: "scene", id: "allStar", poseId: p.role === "p" ? "pitching" : "batting", teamId: p.teamId });
  } else {
    if (rival) return rivalIssue(G, P, id, rng, sum, rival, nm, my, lg);
    // 球団・リーグの話題
    const sd = standings(L, lg);
    const rank = sd.findIndex((x) => x.teamId === p.teamId) + 1;
    const top = sd[0];
    if (inRegular) {
      head = rank === 1 ? `${my} 首位をがっちりキープ` : `${my}は${rank}位 首位${teamShort(top.teamId)}を追う`;
      sub = `${CONFIG.leagues[lg].name} ${top.rec.w}勝${top.rec.l}敗の${teamShort(top.teamId)}が首位`;
      body = [`${CONFIG.leagues[lg].name}は${teamShort(top.teamId)}が首位に立つ。`, rank === 1 ? `${my}は${sd[1] ? teamShort(sd[1].teamId) + "に" + sd[1].gb.toFixed(1) + "差" : ""}をつけている。` : `${my}は${sd[rank - 1].gb.toFixed(1)}ゲーム差の${rank}位。`];
    } else {
      head = beforeSeason ? `${my} 開幕へ着々` : `${my} 来季へ始動`;
      sub = beforeSeason ? "キャンプ・オープン戦で競争" : "オフも汗を流す";
      body = [`${my}の選手たちが${beforeSeason ? "開幕に向けて" : "来季に向けて"}汗を流している。`, `${nm}も「やることをやるだけ」と練習に打ち込んだ。`];
    }
    if (news.some((n) => n.type === "allStar")) {
      art = compactArt({ kind: "scene", id: "allStar", teamId: p.teamId, actor: "heroMascotWave" });
    } else if (news.some((n) => n.type === "contract")) {
      art = compactArt({ kind: "scene", id: "officeRoom", poseId: "suit", teamId: p.teamId });
    } else if (news.some((n) => n.type === "family" && String(n.text || "").includes("生まれた"))) {
      art = compactArt({ kind: "scene", id: "nursery", teamId: p.teamId });
    } else {
      art = compactArt({ kind: "mascot", id: inRegular ? "allStar" : "farmField", teamId: p.teamId });
    }
  }

  if (sum.paperPosBattleVisit && Array.isArray(body)) {
    const v = sum.paperPosBattleVisit;
    body.push(`なお、${nm}は${v.pos}を争ってきた${v.rivalName}のもとを見舞い、「早くグラウンドでまた競おう」と声をかけたという。`);
  }

  const issue = {
    id, kind: "weekly", year: L.year, week: sum.week, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** ライバルが見出しの号 */
function rivalIssue(G, P, id, rng, sum, n, nm, my, lg) {
  const L = G.L, p = L.players[G.heroId];
  const R = p.life.rivals, d = R && R.list.find((x) => x.kind === "duel");
  const rv = n.big === "series" ? (n.text.match(/ライバルの(.+?)の/) || [])[1] || "ライバル" : d ? d.name : "ライバル";
  const rf = familyName(rv);
  let head, sub, body, art;
  if (n.big === "hr") {
    head = `宿命の対決 ${nm}、${rf}から一発`;
    sub = "同期のライバルを打ち砕く";
    body = [`${nm}が、同じ年にプロ入りした${rv}からホームランを放った。`, pick(rng, ["「あいつの球だけは打ちたかった」と笑みを見せた。", "「次も打つ。向こうもそう思ってるはず」と火花を散らした。"])];
    art = compactArt({ kind: "game", id: "allStar", poseId: "homerun", teamId: p.teamId });
  } else if (n.big === "pk") {
    head = `宿命の対決 ${nm}、${rf}を三振に`;
    sub = "同期のライバルをねじ伏せる";
    body = [`${nm}が、同じ年にプロ入りした${rv}から三振を奪った。`, pick(rng, ["「あいつにだけは打たれたくない」と言い切った。", "マウンドで小さくガッツポーズを見せた。"])];
    art = compactArt({ kind: "game", id: "allStar", poseId: "pitching", teamId: p.teamId });
  } else if (n.big === "phr") {
    head = `${nm}、${rf}に痛恨の一発`;
    sub = "宿命の対決は完敗";
    body = [`${nm}が、同じ年にプロ入りした${rv}に本塁打を浴びた。`, "「あの1球だけは悔やんでも悔やみきれない」と唇をかんだ。"];
    art = compactArt({ kind: "game", id: "allStar", poseId: "pitching", teamId: p.teamId, expr: "sad" });
  } else if (n.big === "k") {
    head = `${nm}、${rf}に${n.streak}打席連続三振`;
    sub = "宿命の対決は完敗";
    body = [`${nm}が${rv}の前に${n.streak}打席連続で三振に倒れた。`, "「完全にやられた。このままでは終われない」と唇をかんだ。"];
    art = compactArt({ kind: "game", id: "allStar", poseId: "batting", teamId: p.teamId, expr: "sad" });
  } else {
    head = `${nm}と${rf}、宿命の対決へ`;
    sub = n.text.replace(/！$/, "");
    body = [`${n.text.replace("！", "。")}`, "同じ年にプロ入りした2人が、大舞台でぶつかる。"];
    art = compactArt({ kind: "game", id: "allStar", poseId: p.role === "p" ? "pitching" : "batting", teamId: p.teamId });
  }
  const issue = {
    id, kind: "weekly", year: L.year, week: sum.week, pr: 5, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** キャプテン就任・退任の特別号（見出し・ログ・アーカイブ用） */
export function captainIssue(G, opts = {}) {
  const L = G.L, p = L.players[G.heroId];
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const tId = opts.teamId ?? p.teamId;
  const my = teamShort(tId);
  const lg = CONFIG.teams[p.teamId].league;
  const appointed = opts.action !== "removed";
  const pr = appointed ? 4 : 5;
  const head = appointed ? `${nm} 新キャプテンに就任` : `${nm} キャプテン退任`;
  const sub = appointed
    ? `${my}、${nm}を中心に開幕へ`
    : (opts.nextName ? `${my}、後任は${opts.nextName}` : `${my}、主将が交代`);
  const body = appointed
    ? [`${my}は${nm}を今季のキャプテンに指名した。`, `${nm}「任されたからには、勝利のために先頭に立つ」`]
    : [`${my}の${nm}がキャプテンを外れた。`, opts.nextName ? `新しいキャプテンには${opts.nextName}が就任する。` : "チームは新たな体制でシーズンに臨む。"];

  const art = appointed
    ? compactArt({ kind: "scene", id: "managerRoom", poseId: "captain", teamId: tId })
    : compactArt({ kind: "scene", id: "managerRoom", teamId: tId, actor: "managerSad" });

  const issue = {
    id, kind: "captain", year: L.year, week: G.week, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** 秘境の特訓の結果の特別号（見出し・アーカイブ用） */
export function mountainCampIssue(G, res) {
  if (!res || !res.accepted) return null;
  const L = G.L, p = L.players[G.heroId];
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const my = teamShort(p.teamId);
  const lg = CONFIG.teams[p.teamId].league;
  let pr = 5, head, sub, body;

  if (res.success) {
    pr = 4;
    if (res.reward === "skill") {
      head = `${nm} 秘境で新境地「${res.skillLabel}」`;
      sub = "山奥の謎の元名選手のもとで地獄の特訓";
      body = [
        `${my}の${nm}がオフの秘境特訓をやり抜き、「${res.skillLabel}」を身につけた。`,
        `${nm}「きつかったけれど、とてつもない手ごたえをつかめた」`,
      ];
    } else if (res.reward === "ability") {
      const gInt = Math.round((res.gain || 0) * 10) / 10;
      head = `${nm} 秘境の特訓で${res.name}急上昇`;
      sub = `オフの特訓で+${gInt}の飛躍`;
      body = [
        `${my}の${nm}が山奥の特訓を完走し、${res.name}が大きく伸びた。`,
        `${nm}「来季のグラウンドで成果を見せたい」と手ごたえを語った。`,
      ];
    } else {
      head = `${nm} 秘境の特訓を完走`;
      sub = "過酷な鍛錬で手ごたえ";
      body = [`${my}の${nm}が山奥での特訓を乗り切った。`, `${nm}「心身ともにひと回り大きくなれた」`];
    }
  } else if (res.penalty === "injury") {
    pr = 6;
    head = `${nm} 秘境の特訓で無念の負傷`;
    sub = `全治${res.weeks}週の離脱`;
    body = [
      `${my}の${nm}がオフの秘境特訓中に足腰を痛め、${res.weeks}週の離脱となった。`,
      `${nm}「自分の甘さが出た。まずはしっかり治したい」`,
    ];
  } else {
    pr = 6;
    head = `${nm} 秘境の特訓でフォーム崩す`;
    sub = `${res.name}が落ち込み苦しいオフに`;
    body = [
      `${my}の${nm}が山奥の過酷な特訓に挑んだが、${res.name}を落としてしまった。`,
      `${nm}「もう一度基本から立て直す」と前を向いた。`,
    ];
  }

  const art = res.success
    ? compactArt({ kind: "scene", id: "mountainCamp", variant: "success", teamId: p.teamId })
    : res.penalty === "injury"
      ? compactArt({ kind: "scene", id: "mountainCamp", variant: "fail", poseId: "down", teamId: p.teamId, expr: "injured" })
      : compactArt({ kind: "scene", id: "mountainCamp", variant: "fail", teamId: p.teamId, expr: "sad" });

  const issue = {
    id, kind: "mountainCamp", year: L.year, week: G.week, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

function moneyText(man) {
  const m = Math.round(Math.abs(Number(man) || 0));
  if (m >= 10000) {
    const oku = Math.floor(m / 10000), rest = m % 10000;
    return `${oku}億${rest ? rest.toLocaleString("ja-JP") + "万" : ""}円`;
  }
  return `${m.toLocaleString("ja-JP")}万円`;
}

/** 契約更改の記事（粘る・複数年契約の合意） */
export function contractIssue(G, opts = {}) {
  const L = G.L, p = L.players[G.heroId];
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const my = teamShort(p.teamId);
  const lg = CONFIG.teams[p.teamId].league;
  let pr = 8, head, sub, body, art;

  if (opts.kind === "multiSign") {
    pr = 4;
    const years = opts.years || 2;
    const salTxt = moneyText(opts.salary);
    const totTxt = moneyText(opts.total ?? (opts.salary || 0) * years);
    head = `${nm} ${years}年契約でサイン！`;
    sub = `年俸${salTxt}（総額${totTxt}）で合意`;
    body = [
      `${my}の${nm}が契約更改に臨み、年俸${salTxt}の${years}年契約にサインした。`,
      `${nm}「長くチームで戦える評価をいただいた。期待に応える働きを見せたい」`,
    ];
    art = compactArt({ kind: "scene", id: "officeRoom", poseId: "suit", teamId: p.teamId, expr: "smile" });
  } else if (opts.press) {
    pr = 6;
    const holds = opts.holds || 1;
    head = holds >= 2 ? `${nm} 越年も？ 強気の交渉` : `${nm} 強気の保留、交渉は難航`;
    sub = `${my}との契約更改は平行線（${holds}度目）`;
    body = [
      `${my}の${nm}が契約更改で球団の提示を保留し、強気の交渉姿勢を見せた。`,
      `球団側は条件のすり合わせを続ける方針だが、溝はすぐには埋まりそうにない。`,
    ];
    art = compactArt({ kind: "scene", id: "officeRoom", poseId: "suit", teamId: p.teamId, expr: "sad" });
  } else {
    pr = 8;
    head = `${nm} 契約更改は継続交渉へ`;
    sub = "来週あらためて話し合いの場";
    body = [
      `${my}の${nm}が契約更改を行い、提示条件を持ち帰って検討することになった。`,
      `双方が納得できる着地点を探るため、来週ふたたび交渉の席に着く。`,
    ];
    art = compactArt({ kind: "scene", id: "officeRoom", poseId: "suit", teamId: p.teamId });
  }

  const issue = {
    id, kind: "contract", year: L.year, week: G.week, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** ケガの治し方を選んだときの小さな見出し（T-054） */
export function injuryTreatmentIssue(G, opts = {}) {
  const L = G.L, p = L.players[G.heroId];
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const my = teamShort(p.teamId);
  const lg = CONFIG.teams[p.teamId].league;
  const injuryName = opts.injuryName || "けが";
  const weeksAfter = opts.weeksAfter ?? p.life?.injury?.weeksLeft ?? 1;
  let pr = 8, head, sub, body, art;

  if (opts.plan === "early") {
    pr = 7;
    head = `${nm}、痛みをおして早期復帰へ`;
    sub = `${injuryName}の離脱を短縮（残り${weeksAfter}週の見込み）`;
    body = [
      `${my}の${nm}は${injuryName}の治療にあたり、早期復帰の方針を選択した。`,
      `${nm}「チームのために一日でも早くグラウンドへ戻りたい」`,
    ];
    art = compactArt({ kind: "scene", id: "clinic", poseId: "down", teamId: p.teamId, expr: "injured" });
  } else if (opts.plan === "surgery") {
    pr = 7;
    head = `${nm}が手術を決断`;
    sub = `完治を優先し長期離脱へ（残り${weeksAfter}週の見込み）`;
    body = [
      `${my}の${nm}は${injuryName}を根治するため、手術に踏み切ることを決めた。`,
      `${nm}「しっかり治して、万全の状態で戻ってきたい」`,
    ];
    art = compactArt({ kind: "scene", id: "clinic", teamId: p.teamId, expr: "normal" });
  } else {
    pr = 8;
    head = `${nm}、じっくり完治を目指す`;
    sub = `無理をせずリハビリ専念（残り${weeksAfter}週）`;
    body = [
      `${my}の${nm}は${injuryName}について、焦らず通常の療養で完治を目指す方針を選んだ。`,
      `${nm}「今のうちにできることを積み重ねて、復帰に備えたい」`,
    ];
    art = compactArt({ kind: "scene", id: "clinic", teamId: p.teamId, expr: "normal" });
  }

  const issue = {
    id, kind: "injuryTreatment", year: L.year, week: G.week, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** 監督交代の特別号（T-055）。主人公の球団なら大きく（pr=3）、他球団のみなら pr=6 */
export function managerChangeIssue(G, changes, cfg = CONFIG) {
  if (!G || !G.L || !Array.isArray(changes) || !changes.length) return null;
  const L = G.L, p = L.players[G.heroId];
  if (!p) return null;
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const lg = (cfg.teams || CONFIG.teams)[p.teamId].league;
  const heroCh = changes.find((c) => c.teamId === p.teamId) || null;
  const main = heroCh || changes[0];
  const tCfg = (cfg.teams || CONFIG.teams)[main.teamId] || CONFIG.teams[main.teamId];
  const tShort = tCfg?.nickname || teamShort(main.teamId);
  const tFull = `${tCfg?.city || ""}${tShort}`;
  const styleNm = managerStyleName(main.next.style, cfg);
  const pr = heroCh ? 3 : 6;
  const head = `${tShort}、新監督に${main.next.name}氏`;
  const sub = main.fromFormerPlayer
    ? `球団OBが${styleNm}の野球で新体制へ`
    : (main.next?.parentJunior && G.legacy)
      ? `${G.legacy.parentName}さん（親）の後輩が${styleNm}の野球で新体制へ`
      : `${styleNm}を掲げ新体制へ`;
  const body = [
    `${tFull}は来季の新監督に${main.next.name}氏（${main.next.age}歳）が就任すると発表した。`,
    main.prev
      ? `今季限りで退任した${main.prev.name}前監督の後を受け、${styleNm}を軸にチームの立て直しに臨む。`
      : `${styleNm}を軸に、新たなチームづくりを進める。`,
  ];
  const others = changes.filter((c) => c.teamId !== main.teamId);
  if (others.length) {
    const otherNames = others.map((c) => `${(cfg.teams || CONFIG.teams)[c.teamId]?.nickname || teamShort(c.teamId)}（${c.next.name}氏）`);
    body.push(`また、${otherNames.join("・")}でも新監督の就任が決まった。`);
  }
  if (heroCh) {
    body.push(`${nm}も「新しい監督のもとで一からアピールしていきたい」と気を引き締めた。`);
  }

  const art = heroCh
    ? compactArt({ kind: "scene", id: "managerRoom", actor: "newManager", teamId: main.teamId, managerName: main.next.name, managerAge: main.next.age, managerSince: main.next.since })
    : compactArt({ kind: "scene", id: "managerRoom", actor: "otherManager", teamId: main.teamId, managerName: main.next.name, managerAge: main.next.age, managerSince: main.next.since });

  const issue = {
    id, kind: "manager", year: L.year, week: G.week, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** 球団のイベント（ファン感謝デー・周年記念・野球教室の子のドラフト指名）の小さな記事（T-058・性別不問） */
export function teamEventIssue(G, opts = {}, cfg = CONFIG) {
  if (!G || !G.L) return null;
  const L = G.L, p = L.players[G.heroId];
  if (!p) return null;
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const my = teamShort(p.teamId);
  const lg = (cfg.teams || CONFIG.teams)[p.teamId].league;
  const wk = Number.isFinite(opts.week) ? opts.week : G.week;
  let pr = 7, head, sub, body, art;

  if (opts.kind === "fanDay") {
    const showName = opts.show?.name || "イベント";
    const mates = (opts.mates || []).map((m) => familyName(m.name)).filter(Boolean);
    const mateStr = mates.length ? `${mates.join("・")}らチームメイトと` : "仲間たちと";
    head = opts.great
      ? `${my}ファン感謝デー、${nm}の「${showName}」が大喝采！`
      : `${my}ファン感謝デー、${nm}らがファンと交流`;
    sub = `${mateStr}スタンドのファンを笑顔に`;
    body = [
      `${my}のファン感謝デーが開かれ、${nm}は「${showName}」で会場を盛り上げた。`,
      opts.great
        ? `客席からはひときわ大きな拍手が送られ、${nm}も「たくさんの声援が力になった」と笑顔を見せた。`
        : `${nm}は「オフのあいだにまたしっかり準備して、来季も球場を沸かせたい」と語った。`,
    ];
    art = compactArt({ kind: "scene", id: "fanDay", teamId: p.teamId });
  } else if (opts.kind === "prospectDraft" && opts.prospect) {
    const prObj = opts.prospect;
    const yearsAgo = Math.max(1, (L.year || 1) - (prObj.metYear || L.year));
    head = `あのとき野球教室で会った${prObj.name}がドラフト指名！`;
    sub = `${yearsAgo}年前の少年野球教室からプロの世界へ`;
    body = [
      `ドラフト会議で、${prObj.pos}の${prObj.name}が指名を受けた。`,
      `${yearsAgo}年前、${my}の${nm}が地域の少年野球教室で指導した際に目を輝かせていた子で、${nm}も「また同じプロの世界で会えるのが楽しみだ」と目を細めた。`,
    ];
    art = compactArt({ kind: "scene", id: "baseballClinic", teamId: p.teamId });
  } else {
    const years = opts.years || 50;
    head = `${my} 創設${years}周年記念試合へ`;
    sub = `記念ユニフォームで${nm}らが出場`;
    body = [
      `${my}が球団創設${years}周年を記念した特別試合を開催する。`,
      `${nm}は「歴史の節目にグラウンドへ立てる喜びをプレーで表したい」と意気込んだ。`,
    ];
    art = compactArt({ kind: "scene", id: "allStar", teamId: p.teamId });
  }

  const issue = {
    id, kind: "teamEvent", year: L.year, week: wk, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}

/** シーズンの終わり：節目の号（見出しの優先度が高い号）だけ残し、今季の号を片づける */
export function archiveSeason(G, keepPriority = 5, maxArchive = 80) {
  const P = paper(G);
  const keep = P.issues.filter((x) => x.pr <= keepPriority).map((x) => ({ ...x, scores: undefined, standings: undefined, leaders: undefined }));
  P.archive = P.archive.concat(keep);
  if (P.archive.length > maxArchive) P.archive.splice(0, P.archive.length - maxArchive);
  P.issues = [];
}

/** 最新号と、読み返せる号の一覧（新しい順） */
export function issueList(G) {
  const P = paper(G);
  return P.issues.concat(P.archive).slice().sort((a, b) => b.id - a.id);
}

/**
 * ヒーローインタビューで選んだ一言を、その試合の号と週末号の紙面に載せる
 */
export function attachInterviewQuote(G, interview, quote) {
  const q = String(quote || "").trim();
  if (!G || !G.paper || !Array.isArray(G.paper.issues) || !interview || !q) {
    return { gameIssue: null, weeklyIssue: null };
  }
  const p = G.L?.players?.[G.heroId];
  const nm = p ? familyName(p.name) : "選手";
  const line = `お立ち台で${nm}は「${q}」と語った。`;
  const issues = G.paper.issues;

  let gIssue = interview.issueId != null ? issues.find((x) => x.id === interview.issueId) : null;
  if (!gIssue) {
    for (let i = issues.length - 1; i >= 0; i--) {
      if (issues[i].kind === "game") { gIssue = issues[i]; break; }
    }
  }
  if (gIssue && gIssue.interviewQuote !== q) {
    const body = Array.isArray(gIssue.body) ? gIssue.body.slice() : [];
    const idx = body.findIndex((t) => typeof t === "string" && (t.startsWith(`${nm}「`) || t.startsWith(`お立ち台で${nm}は「`)));
    if (idx >= 0) body[idx] = line;
    else body.push(line);
    gIssue.body = body;
    gIssue.interviewQuote = q;
  }

  let wIssue = interview.weeklyIssueId != null ? issues.find((x) => x.id === interview.weeklyIssueId) : null;
  if (!wIssue) {
    for (let i = issues.length - 1; i >= 0; i--) {
      if (issues[i].kind === "weekly") { wIssue = issues[i]; break; }
    }
  }
  if (wIssue && wIssue.interviewQuote !== q) {
    if (wIssue.pr >= 8) wIssue.sub = `${nm}「${q}」`;
    const body = Array.isArray(wIssue.body) ? wIssue.body.slice() : [];
    const idx = body.findIndex((t) => typeof t === "string" && t.startsWith(`お立ち台で${nm}は「`));
    if (idx >= 0) body[idx] = line;
    else body.push(line);
    wIssue.body = body;
    wIssue.interviewQuote = q;
  }

  return { gameIssue: gIssue || null, weeklyIssue: wIssue || null };
}

/** 弟子の節目（一軍昇格・初本塁打・初勝利・規定到達・オールスター・タイトル）の記事（T-059・性別不問） */
export function discipleMilestoneIssue(G, ev, cfg = CONFIG) {
  if (!G || !G.L || !ev) return null;
  const L = G.L, p = L.players[G.heroId];
  if (!p) return null;
  const P = paper(G);
  const id = ++P.seq;
  const nm = familyName(p.name);
  const dFam = familyName(ev.discipleName || "若手");
  const dName = ev.discipleName || dFam;
  const my = teamShort(p.teamId);
  const lg = (cfg.teams || CONFIG.teams)[p.teamId].league;
  const wk = Number.isFinite(ev.week) ? ev.week : G.week;
  const pr = ev.kind === "title" ? 3 : 5;

  let head, sub, body;
  if (ev.kind === "title") {
    head = `${my}・${dFam}が${ev.label}！ 師匠の${nm}も目を細める`;
    sub = `師弟でつかんだ栄誉、大きく花開いた才能`;
    body = [
      `${my}の${dName}が今季の${ev.label}に輝いた。`,
      `日頃から技術や心構えを伝えてきた師匠の${nm}も目を細め、「自分のことのようにうれしい」と教え子の躍進をたたえた。`,
    ];
  } else if (ev.kind === "allStar") {
    head = `${my}・${dFam}が球宴へ！ 師匠の${nm}も目を細める`;
    sub = `オールスター選出、師弟で磨いた力が大舞台へ`;
    body = [
      `${my}の${dName}がオールスターに選出された。`,
      `ともに汗を流してきた師匠の${nm}も目を細め、「大舞台を楽しんでこい」とエールを送った。`,
    ];
  } else if (ev.kind === "firstHr") {
    head = `${my}・${dFam}がプロ初アーチ！ 師匠の${nm}も目を細める`;
    sub = `師弟の取り組みが実を結んだ記念の一発`;
    body = [
      `${my}の${dName}が待望のプロ初本塁打を放った。`,
      `打撃を教え続けてきた師匠の${nm}も目を細め、「ここからが本番だ」と温かい拍手を送った。`,
    ];
  } else if (ev.kind === "firstWin") {
    head = `${my}・${dFam}がプロ初勝利！ 師匠の${nm}も目を細める`;
    sub = `師弟の練習が実を結んだ記念の白星`;
    body = [
      `${my}の${dName}が待望のプロ初勝利を挙げた。`,
      `指導を重ねてきた師匠の${nm}も目を細め、「次の1勝へまた積み上げよう」と祝福した。`,
    ];
  } else if (ev.kind === "qualify") {
    const label = ev.discipleRole === "p" ? "規定投球回" : "規定打席";
    head = `${my}・${dFam}が${label}に到達！ 師匠の${nm}も目を細める`;
    sub = `シーズンを通しての活躍、主力へ成長`;
    body = [
      `${my}の${dName}が今季の${label}に到達した。`,
      `成長を見守ってきた師匠の${nm}も目を細め、「チームを支える存在になった」と成長を認めた。`,
    ];
  } else {
    head = `${my}・${dFam}が一軍昇格！ 師匠の${nm}も目を細める`;
    sub = `師弟で鍛えた力を一軍の舞台で試す`;
    body = [
      `${my}の${dName}が一軍昇格を果たした。`,
      `指導してきた師匠の${nm}も目を細め、「思い切って自分のプレーを見せてこい」と背中を押した。`,
    ];
  }

  const art = compactArt({
    kind: "game",
    id: "allStar",
    poseId: ev.discipleRole === "p" ? "pitching" : ev.kind === "firstHr" ? "homerun" : "batting",
    teamId: p.teamId,
  });

  const issue = {
    id, kind: "disciple", year: L.year, week: wk, pr, head, sub, body, art,
    box: heroBox(p, null),
    standings: compactStandings(L, lg),
    leaders: leaderBox(L, lg, p),
  };
  P.issues.push(issue);
  return issue;
}
