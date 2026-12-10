// 迷うできごと（第2弾 2e E3）。DOM は使わない。数値は config の dilemmas
//   損と得が両方ある選択を、年に3〜4回出す。ホームの「やること」から選ぶ。答えないまま週を越すと「無難なほう」
//   種類：ケガを隠して出るか・トレードの打診・コーチと先輩の意見が割れた・密着取材か練習か・若手の面倒を見るか・派手なCMに出るか
//   乱数は本筋とは別（週と種類から決まる）。選び直してもやり直しても同じ結果になる
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { weekInfo } from "../calendar.js";
import { clamp, overall } from "../league/player.js";
import { teamPlayers } from "../league/season.js";
import { heroKeys, addAbility, abilityLabel, forteGrowthMul, becomeTwoWay, roleAbilityAvg } from "./abilities.js";
import { statusIndex } from "./trust.js";
import { addFans, addImage } from "./life.js";
import { injure } from "./week.js";
import { maybeOfferDoctor } from "./doctor.js";
import { ensureMentor } from "./events.js";
import { stripCaptainOnTrade } from "./captain.js";
import { breakWall } from "./slot.js";
import { addAlbum } from "./album.js";
import { checkDiscipleGraduation } from "./disciple.js";
import { familyName } from "../names.js";

const D = (cfg) => cfg.dilemmas;
const nick = (id, cfg) => cfg.teams[id].nickname;
const city = (id, cfg) => cfg.teams[id].city;

/** 最大値（100）の中で上げる */
function grow(p, k, amount, cfg) {
  const room = Math.max(0, cfg.ability.max - p.ab[k]);
  return addAbility(p, k, Math.min(amount * forteGrowthMul(p, k, cfg), room), cfg);
}

/** いちばん低い能力 */
function weakest(p, cfg) {
  return heroKeys(p, cfg).filter((k) => cfg.ability.max - p.ab[k] > 0.5).sort((a, b) => p.ab[a] - p.ab[b])[0] || heroKeys(p, cfg)[0];
}

const abName = (k, cfg) => abilityLabel(k, cfg);

// ---------------------------------------------------------------- 種類ごと

const KINDS = {
  hideInjury: {
    title: "体の違和感",
    ok(G, info, cfg) {
      const p = hero(G), life = p.life;
      return (info.games === "league" || info.games === "interleague") && p.level === "active" && !life.injury && life.fatigue >= D(cfg).hideInjury.fatigue;
    },
    make() {
      return {
        text: "試合前、わき腹に小さな違和感。トレーナーに言えば今週はベンチ。黙っていれば、試合に出られる…",
        choices: [
          { id: "hide", label: "黙って出る", sub: "うまくいけば信頼度とやる気が上がる。ただ、ケガになることがある" },
          { id: "honest", label: "トレーナーに言う", sub: "疲れがしっかり取れる。信頼度は少し下がる" },
        ],
        safe: "honest",
      };
    },
    answer(G, d, choice, rng, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).hideInjury;
      if (choice === "hide") {
        if (rng.chance(C.injureChance)) {
          const inj = injure(p, rng, cfg);
          p.injured = true;
          const out = [{ type: "injury", text: `無理がたたった…ケガ（${inj.name}・${inj.weeks}週）` }];
          const docRng = Rng.fromSeed(`${G.seed}-doc-offer-${G.L.year}-${G.week}-${p.life.injuries || 0}`);
          const docOffer = maybeOfferDoctor(p, docRng, cfg, { year: G.L.year, week: G.week });
          if (docOffer) {
            out.push({ type: "doctor", text: `海外の最先端クリニックの医師から新しい治療の案内が届いた（費用 ${docOffer.cost.toLocaleString("ja-JP")}万円）` });
          }
          return out;
        }
        life.trust = clamp(life.trust + C.trust, 0, 100);
        life.motivation = clamp(life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
        return [{ type: "dilemma", text: `痛みをこらえて出場。監督「あいつは休まないな」（信頼度 +${C.trust}）` }];
      }
      life.fatigue = clamp(life.fatigue + C.honestFatigue, 0, 100);
      life.trust = clamp(life.trust + C.honestTrust, 0, 100);
      return [{ type: "dilemma", text: `トレーナーに伝えて、しっかり休んだ（疲労 ${C.honestFatigue}・信頼度 ${C.honestTrust}）` }];
    },
  },

  trade: {
    title: "トレードの打診",
    ok(G, info, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).trade, L = G.L;
      const st = life.status;
      const phaseOk = Array.isArray(C.phases) ? C.phases.includes(info.phase.id) : ((info.games === "league" || info.games === "interleague") && G.week <= C.lastWeek);
      return phaseOk && (st === "farm" || st === "bench")
        && p.age >= C.minAge && L.year - p.joinedYear >= C.minYears && (life.trust < C.maxTrust || L.year - p.joinedYear >= C.stuckYears)
        && (life.lastTradeOffer == null || L.year - life.lastTradeOffer >= C.everyYears);
    },
    make(G, rng, cfg) {
      const p = hero(G), C = D(cfg).trade;
      p.life.lastTradeOffer = G.L.year;
      const R = p.life.rivals;
      const duelTeam = R && R.list.find((x) => x.kind === "duel") && G.L.players[R.list.find((x) => x.kind === "duel").id];
      const lg = cfg.teams[p.teamId].league;
      const teams = cfg.teams.filter((t) => t.league === lg && t.id !== p.teamId && (!duelTeam || t.id !== duelTeam.teamId));
      const to = rng.pick(teams).id;
      return {
        to,
        text: `球団から呼ばれた。「${nick(to, cfg)}が、君をほしがっている」。${city(to, cfg)}で出直すか、ここで勝負を続けるか`,
        choices: [
          { id: "go", label: `${nick(to, cfg)}へ移籍する`, sub: `新しい球団で、監督の信頼度 ${C.newTrust} から出直し。今の先輩とは別れる` },
          { id: "stay", label: "残って勝負する", sub: `「ここで見返します」信頼度 +${C.stayTrust}` },
        ],
        safe: "stay",
      };
    },
    answer(G, d, choice, rng, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).trade;
      if (choice === "go") {
        const from = p.teamId;
        moveTeam(G, d.to);
        const capNews = stripCaptainOnTrade(G, from, cfg);
        life.trust = Math.max(life.trust, C.newTrust);
        life.motivation = clamp(life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
        life.mentor = null;
        ensureMentor(G, cfg);
        life.trades = (life.trades || 0) + 1;
        life.paperTrade = { from, to: d.to }; // 次のスポーツ新聞の1面に
        const discGrad = checkDiscipleGraduation(G, cfg);
        return [{ type: "trade", big: true, from, text: `${nick(from, cfg)}から${nick(d.to, cfg)}へ移籍！ 新天地で出直す` }, ...capNews, ...discGrad];
      }
      life.trust = clamp(life.trust + C.stayTrust, 0, 100);
      return [{ type: "dilemma", text: `トレードを断り、残ることにした。「ここで見返します」（信頼度 +${C.stayTrust}）` }];
    },
  },

  advice: {
    title: "割れた意見",
    ok(G, info, cfg) {
      const p = hero(G);
      return (info.phase.id === "springCamp" || info.phase.id === "fallCamp") && !!p.life.mentor && !!G.L.players[p.life.mentor.id];
    },
    make(G, rng, cfg) {
      const p = hero(G);
      const keys = p.role === "p" ? ["control", "velocity"] : ["contact", "power"];
      const k = keys.sort((a, b) => p.ab[a] - p.ab[b])[0];
      const what = p.role === "p" ? "投球フォーム" : "打撃フォーム";
      return {
        key: k,
        text: `コーチは「${what}を変えろ。${abName(k, cfg)}はもっと伸びる」。先輩の${p.life.mentor.name}は「今のままでいい。崩すな」。どちらを信じる？`,
        choices: [
          { id: "coach", label: "コーチに従う", sub: `はまれば${abName(k, cfg)}が大きく伸び、経験点も得られる。合わずに下がることもある` },
          { id: "mentor", label: "先輩を信じる", sub: "先輩との親密度と、精神が上がる" },
        ],
        safe: "mentor",
      };
    },
    answer(G, d, choice, rng, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).advice;
      if (choice === "coach") {
        life.trust = clamp(life.trust + C.coachTrust, 0, 100);
        if (rng.chance(C.goodChance)) {
          const g = grow(p, d.key, C.good, cfg);
          breakWall(p, d.key, C.potUp, cfg);
          return [{ type: "dilemma", text: `新しいフォームがはまった！ ${abName(d.key, cfg)} +${Math.round(g * 10) / 10}、${abName(d.key, cfg)}の経験点を得た` }];
        }
        const g = addAbility(p, d.key, C.bad, cfg);
        return [{ type: "dilemma", text: `新しいフォームがしっくりこない…${abName(d.key, cfg)} ${Math.round(g * 10) / 10}` }];
      }
      const m = life.mentor;
      if (m) m.affinity = Math.min(cfg.events.mentor.full - 1, m.affinity + C.mentorAffinity);
      const g = grow(p, "mental", C.mentorMental, cfg);
      return [{ type: "dilemma", text: `先輩を信じて、今のフォームを磨いた（先輩との親密度 +${C.mentorAffinity}${g > 0 ? `・精神 +${Math.round(g * 10) / 10}` : ""}）` }];
    },
  },

  interview: {
    title: "密着取材",
    ok(G, info, cfg) {
      return (hero(G).life.fans || 0) >= D(cfg).interview.minFans && info.phase.id !== "postseason";
    },
    make(G, rng, cfg) {
      const p = hero(G);
      return {
        text: "テレビ局から、1週間の密着取材の申し込み。受ければ、練習のあとも取材に付き合うことになる",
        choices: [
          { id: "accept", label: "取材を受ける", sub: "ファンが増え、イメージとやる気が上がる" },
          { id: "practice", label: "練習を優先する", sub: `${abName(weakest(p, cfg), cfg)}が少し伸びる。信頼度も少し上がる` },
        ],
        safe: "practice",
      };
    },
    answer(G, d, choice, rng, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).interview;
      if (choice === "accept") {
        const n = Math.max(C.fansMin, Math.round((life.fans || 0) * C.fansRate));
        addFans(p, n, cfg);
        addImage(p, C.image, cfg);
        life.motivation = clamp(life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
        return [{ type: "dilemma", text: `密着番組が放送された。ファン +${n.toLocaleString()}人、イメージ +${C.image}` }];
      }
      const k = weakest(p, cfg);
      const g = grow(p, k, C.practice, cfg);
      life.trust = clamp(life.trust + C.practiceTrust, 0, 100);
      return [{ type: "dilemma", text: `取材を断って練習した。${abName(k, cfg)} +${Math.round(g * 10) / 10}・信頼度 +${C.practiceTrust}` }];
    },
  },

  junior: {
    title: "若手の頼み",
    ok(G, info, cfg) {
      const p = hero(G);
      return p.age >= D(cfg).junior.minAge && youngster(G) !== null && info.phase.id !== "postseason";
    },
    make(G, rng, cfg) {
      const y = youngster(G);
      return {
        name: y.name,
        text: `若手の${y.name}（${y.age}歳）が「教えてください！」と頼みに来た。面倒を見れば、自分の練習の時間は減る`,
        choices: [
          { id: "teach", label: "面倒を見る", sub: "やる気・信頼度・イメージが上がる。少し疲れる" },
          { id: "self", label: "自分の練習を優先する", sub: "苦手な能力が少し伸びる" },
        ],
        safe: "self",
      };
    },
    answer(G, d, choice, rng, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).junior;
      if (choice === "teach") {
        life.motivation = clamp(life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
        life.trust = clamp(life.trust + C.trust, 0, 100);
        addImage(p, C.image, cfg);
        life.fatigue = clamp(life.fatigue + C.fatigue, 0, 100);
        return [{ type: "dilemma", text: `${d.name}に、自分の経験を伝えた。「先輩みたいになります！」（やる気 +${C.motivation}・信頼度 +${C.trust}）` }];
      }
      const k = weakest(p, cfg);
      const g = grow(p, k, C.practice, cfg);
      return [{ type: "dilemma", text: `${d.name}の頼みは断って、自分の練習をした。${abName(k, cfg)} +${Math.round(g * 10) / 10}` }];
    },
  },

  cm: {
    title: "CMの出演依頼",
    ok(G, info, cfg) {
      return (hero(G).life.fans || 0) >= D(cfg).cm.minFans;
    },
    make(G, rng, cfg) {
      const p = hero(G), C = D(cfg).cm;
      const fee = Math.max(C.min, Math.round((p.life.salary * C.rate) / 10) * 10);
      return {
        fee,
        text: `派手なCMの出演依頼が来た。ギャラは${fee.toLocaleString()}万円。ただ、ふざけた役どころで…`,
        choices: [
          { id: "accept", label: "出る", sub: `${fee.toLocaleString()}万円。「野球に集中しろ」と言われることもある` },
          { id: "decline", label: "断る", sub: "「野球一筋だ」とイメージが上がる" },
        ],
        safe: "decline",
      };
    },
    answer(G, d, choice, rng, cfg) {
      const p = hero(G), life = p.life, C = D(cfg).cm;
      if (choice === "accept") {
        life.money += d.fee;
        if (rng.chance(C.riskChance)) {
          addImage(p, C.riskImage, cfg);
          life.trust = clamp(life.trust + C.riskTrust, 0, 100);
          return [{ type: "money", text: `CMのギャラ ${d.fee.toLocaleString()}万円。…ところが「野球に集中しろ」と批判の声も（イメージ ${C.riskImage}・信頼度 ${C.riskTrust}）` }];
        }
        return [{ type: "money", text: `CMが流れ始めた。ギャラ ${d.fee.toLocaleString()}万円` }];
      }
      addImage(p, C.declineImage, cfg);
      return [{ type: "dilemma", text: `CMの話を断った。「野球で見せたい」（イメージ +${C.declineImage}）` }];
    },
  },

  twoWay: {
    title: "二刀流への挑戦",
    ok: () => false, // 秋季キャンプ第1週の確定条件で出す（通常抽選には混ぜない）
    make(G) {
      const nextRole = hero(G).role === "p" ? "野手" : "投手";
      return {
        text: `監督に呼ばれた。「お前の力なら、${nextRole}としてもやれるはずだ。二刀流に挑戦してみないか？」`,
        choices: [
          { id: "accept", label: "二刀流に挑戦する", sub: `${nextRole}の能力と練習が解放される（一度受けると戻らない）` },
          { id: "decline", label: "今の役割に専念する", sub: "今回は断る（条件を満たせば来年以降も声がかかる）" },
        ],
        safe: "decline",
      };
    },
    answer(G, d, choice, rng, cfg) {
      if (choice === "accept") {
        const hp = hero(G);
        const res = becomeTwoWay(hp, rng, cfg);
        if (res.ok) {
          addAlbum(hp, {
            year: G.L.year,
            age: hp.age,
            week: G.week ?? 40,
            kind: "twoWay",
            title: `${familyName(hp.name)}、二刀流への挑戦！`,
            text: res.pitch
              ? `投打の両立を宣言し、新たな武器「${res.pitch.name}」を手に二刀流が始まった。`
              : "投打の二刀流として新たな挑戦に踏み出した。",
          }, cfg);
        }
        return [{ type: "dilemma", text: res.pitch ? `二刀流への挑戦が始まった！ 変化球「${res.pitch.name}」を覚えた` : "二刀流への挑戦が始まった！" }];
      }
      return [{ type: "dilemma", text: "二刀流の打診を断り、今の役割に専念することにした" }];
    },
  },
};

/** 秋季キャンプ第1週に二刀流の打診条件を満たしているか */
export function canOfferTwoWay(G, info, cfg = CONFIG) {
  const p = hero(G), life = p?.life, TW = cfg.hero?.twoWay;
  if (!p || !p.hero || !life || !TW || p.twoWay) return false;
  if (info?.phase?.id !== (TW.offerPhase || "fallCamp") || info.weekInPhase !== (TW.offerWeekInPhase ?? 0)) return false;
  if (G.L.year - (p.joinedYear ?? 1) + 1 < TW.minYear) return false;
  if (p.age > TW.maxAge) return false;
  if (roleAbilityAvg(p, cfg) < TW.minAvg) return false;
  if (statusIndex(life.status, cfg) < statusIndex(TW.minTrust, cfg)) return false;
  return true;
}

const hero = (G) => G.L.players[G.heroId];

/** 同じ球団の、いちばん若い22歳以下の選手（役割は主人公と同じ） */
function youngster(G) {
  const p = hero(G);
  const c = teamPlayers(G.L, p.teamId).filter((x) => !x.hero && x.role === p.role && x.age <= 22);
  if (!c.length) return null;
  return c.reduce((a, b) => (overall(b) > overall(a) ? b : a));
}

/** 主人公を別の球団へ */
export function moveTeam(G, to) {
  const L = G.L, p = hero(G);
  const T = L.teams[p.teamId];
  T.players.splice(T.players.indexOf(p.id), 1);
  p.teamId = to;
  L.teams[to].players.push(p.id);
  if (p.life) {
    p.life.multiYear = null;
    p.life.managerInterview = null;
    p.life.managerAppealYear = null;
    p.life.managerPosBonus = null;
  }
}

// ---------------------------------------------------------------- 出す・答える

/** 今出ている迷い（なければ null） */
export const pendingDilemma = (p) => (p.life.dilemma && p.life.dilemma.pending ? p.life.dilemma : null);
export const dilemmaTitle = (d) => KINDS[d.kind].title;

/**
 * 週の終わり（career.js から）：前の週の迷いに答えていなければ無難なほうに。次を出すか決める
 * @returns できごと
 */
export function weeklyDilemma(G, info, cfg = CONFIG) {
  const p = hero(G), life = p.life, C = D(cfg);
  const news = [];
  if (pendingDilemma(p)) {
    const d = life.dilemma;
    news.push({ type: "dilemma", text: `「${KINDS[d.kind].title}」は決めきれないまま…` }, ...answerDilemma(G, d.safe, cfg));
  }
  if (G.retired) return news;
  const seen = life.dilemmaSeen || {};
  if (seen.twoWay !== G.L.year && canOfferTwoWay(G, info, cfg)) {
    if (life.dilemmaCool > 0) life.dilemmaCool--;
    const rng = Rng.fromSeed(`${G.seed}-dl-twoWay-${G.L.year}-${G.week}`);
    const d = { kind: "twoWay", year: G.L.year, week: G.week, pending: true, ...KINDS.twoWay.make(G, rng, cfg) };
    life.dilemma = d;
    life.dilemmaSeen = { ...seen, twoWay: G.L.year };
    news.push({ type: "dilemma", text: "監督から「二刀流に挑戦してみないか」と打診された（ホームから選ぶ）" });
    return news;
  }
  if (life.dilemmaCool > 0) { life.dilemmaCool--; return news; }
  const rng = Rng.fromSeed(`${G.seed}-dl-${G.L.year}-${G.week}`);
  if (!rng.chance(C.chance)) return news;
  const kinds = Object.keys(KINDS).filter((k) => k !== "twoWay" && seen[k] !== G.L.year && KINDS[k].ok(G, info, cfg));
  if (!kinds.length) return news;
  const kind = kinds[rng.weighted(kinds.map((k) => C.weights[k] || 1))];
  const d = { kind, year: G.L.year, week: G.week, pending: true, ...KINDS[kind].make(G, rng, cfg) };
  life.dilemma = d;
  life.dilemmaSeen = { ...seen, [kind]: G.L.year };
  life.dilemmaCool = C.cooldown;
  news.push({ type: "dilemma", text: `迷う：${KINDS[kind].title}（ホームから選ぶ）` });
  return news;
}

/**
 * 迷いに答える
 * @returns できごと
 */
export function answerDilemma(G, choice, cfg = CONFIG) {
  const p = hero(G), life = p.life;
  const d = pendingDilemma(p);
  if (!d) throw new Error("迷っていることはない");
  if (!d.choices.some((c) => c.id === choice)) throw new Error(`選べない：${choice}`);
  const rng = Rng.fromSeed(`${G.seed}-dla-${d.year}-${d.week}-${d.kind}-${choice}`);
  d.pending = false;
  life.dilemma = null;
  const news = KINDS[d.kind].answer(G, d, choice, rng, cfg);
  life.dilemmaLog = (life.dilemmaLog || []).concat({ year: d.year, week: d.week, kind: d.kind, choice }).slice(-60);
  return news;
}
