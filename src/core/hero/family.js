// 交際・結婚・家族（第2弾 L3）。イベント中心で軽め。DOM は使わない。数値は config の life.love と life.family
//   出会い（年に1〜2回の知らせ）→ 会う → デートで親密度 → 交際 → プロポーズ（指輪）→ 結婚式 → 子ども
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { weekInfo } from "../calendar.js";
import { SURNAMES, PARTNER_NAMES, CHILD_NAMES } from "../league/names.js";
import { familyName } from "../names.js";
import { childStageOf } from "../look.js";
import { addFans, addImage } from "./life.js";
import { addShard } from "./upgrade.js";
import { addAlbum } from "./album.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LV = (cfg) => cfg.life.love;
const FM = (cfg) => cfg.life.family;
const motivate = (p, d, cfg) => { p.life.motivation = clamp(p.life.motivation + d, cfg.motivation.min, cfg.motivation.max); };

export const isMarried = (p) => !!(p.life && p.life.spouse);
export const partnerOf = (p) => (p.life && p.life.partner) || null;
export const dateDef = (id, cfg = CONFIG) => LV(cfg).dates.find((x) => x.id === id);
export const traitDef = (id, cfg = CONFIG) => LV(cfg).traits.find((x) => x.id === id);
export const kindDef = (id, cfg = CONFIG) => LV(cfg).kinds.find((x) => x.id === id);

/** 交際の段階の呼び名 */
export function stageName(x) {
  return x.stage === "dating" ? "交際中" : "気になる人";
}

// ---------------------------------------------------------------- 毎週

/**
 * 週の終わりの家族まわり：出会い・親密度の自然な下がり・子ども・家族の小さなできごと
 * @param rep 週の記録（デートしたか）
 * @returns できごと
 */
export function weeklyFamily(G, rep, rng, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId], life = p.life;
  const info = weekInfo(G.week, cfg);
  const news = [];
  const V = LV(cfg), F = FM(cfg);
  // ---- 出会い ----
  if (!isMarried(p) && !life.partner && !life.meetOffer && p.age >= V.meetMinAge && rng.chance(V.meetChance)) {
    const kind = rng.pick(V.kinds), trait = rng.pick(V.traits);
    const name = `${rng.pick(SURNAMES)} ${rng.pick(PARTNER_NAMES)}`;
    const { favorite, dislike } = pickDatePrefs(`love-pref-${G.seed}-${L.year}-${G.week}-${name}`, trait.id, cfg);
    life.meetOffer = { name, kind: kind.id, trait: trait.id, favorite, dislike };
    news.push({ type: "love", text: kind.text.replace("{name}", familyName(name)) });
  }
  // ---- 交際：デートしない週が続くと親密度が下がる ----
  const x = life.partner;
  if (x) {
    if (rep.action === "date" && !rep.forcedRest) x.idle = 0;
    else x.idle = (x.idle || 0) + 1;
    if (x.stage === "dating") x.weeks = (x.weeks || 0) + 1;
    if (x.idle > V.decayAfter) {
      x.affinity = Math.max(0, x.affinity - V.decay);
      if (x.affinity <= 0) {
        life.partner = null;
        news.push({ type: "love", text: `${x.name}さんとは、すれ違いが続いて連絡が途絶えた…` });
      }
    }
  }
  // ---- 結婚したあと ----
  if (isMarried(p)) {
    const kids = life.children || (life.children = []);
    // 春季キャンプ第1週に1歳以上の子どもから「お守り」（経験点3倍・年1回）
    if (info.phase.id === "springCamp" && info.weekInPhase === 0 && life.childGiftYear !== L.year) {
      const minAge = F.childGiftMinAge ?? 1;
      const giftWeeks = F.childGiftWeeks ?? 4;
      const eligible = kids.filter((k) => L.year - k.year >= minAge);
      if (eligible.length > 0) {
        life.childGiftBuffWeeks = giftWeeks;
        life.childGiftYear = L.year;
        const k = eligible[L.year % eligible.length];
        const stage = childStageOf(L.year - k.year, cfg);
        const mul = cfg.expGrowth?.childGiftMul ?? 3;
        const giftText = stage === "baby"
          ? `${k.name}の手形入りのお守りをもらった！ ${giftWeeks}週のあいだ、経験点が${mul}倍`
          : stage === "toddler"
            ? `${k.name}から似顔絵つきのお守りをもらった！ ${giftWeeks}週のあいだ、経験点が${mul}倍`
            : stage === "elementary"
              ? `${k.name}から手作りのお守りをもらった！ ${giftWeeks}週のあいだ、経験点が${mul}倍`
              : `${k.name}から「ケガしないでね」とお守りをもらった！ ${giftWeeks}週のあいだ、経験点が${mul}倍`;
        news.push({ type: "family", childGift: true, text: giftText });
        addAlbum(p, {
          year: L.year,
          age: p.age,
          week: G.week,
          kind: "childCharm",
          title: `${k.name}からもらった大切なお守り`,
          text: `${L.year}年の春、${k.name}からの贈り物を胸にグラウンドへ向かった。`,
        }, cfg);
      }
    }
    const since = life.lastBirthWeek == null ? Infinity : (L.year * 100 + G.week) - life.lastBirthWeek;
    if (kids.length < F.maxChildren && since >= F.childGapWeeks && rng.chance(F.childChance)) {
      const name = rng.pick(CHILD_NAMES.filter((n) => !kids.some((k) => k.name === n)));
      kids.push({ name, year: L.year });
      life.lastBirthWeek = L.year * 100 + G.week; // 年をまたぐ比べ方は粗くてよい（40週あける目安）
      motivate(p, F.childMotivation, cfg);
      addFans(p, F.childFans, cfg);
      const ord = ["第一子", "第二子", "第三子"][kids.length - 1] || "子ども";
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week,
        kind: "childBirth",
        title: `${ord}・${name}が誕生！`,
        text: `新しい家族を迎え、親としての責任と喜びが胸に広がった。`,
      }, cfg);
      news.push({ type: "family", text: `${["第一子", "第二子", "第三子"][kids.length - 1]}の${name}が生まれた！ ${p.gender === "female" ? "母親" : "父親"}としての自覚がわいてきた` });
    } else if ((info.games === "postseason" || info.games === "allStar") && !life.familyCheered?.[`${L.year}-${info.games}`]) {
      life.familyCheered = { ...(life.familyCheered || {}), [`${L.year}-${info.games}`]: true };
      motivate(p, F.bigStageMotivation, cfg);
      news.push({ type: "family", text: `${info.games === "postseason" ? "大一番" : "オールスター"}に家族が見に来てくれた。力がわいてくる` });
    } else if (kids.length && rng.chance(F.smallEventChance)) {
      const k = rng.pick(kids);
      const lines = [
        `${k.name}が「${p.gender === "female" ? "ママ" : "パパ"}の試合、また見に行きたい」と言ってくれた`,
        `${k.name}がテレビの前でバットを振るまねをしていたらしい`,
        `${k.name}の描いた似顔絵が、ロッカーに貼ってある`,
        `休みの日に${k.name}とキャッチボールをした`,
      ];
      motivate(p, F.smallEventMotivation, cfg);
      news.push({ type: "family", text: rng.pick(lines) });
    }
  }
  return news;
}

// ---------------------------------------------------------------- 出会い・デート

/** 出会った人のデートの好み（好き1つ・苦手1つ）をシードから決める */
export function pickDatePrefs(seedKey, traitId, cfg = CONFIG) {
  const V = LV(cfg);
  const rng = Rng.fromSeed(seedKey);
  const trait = traitDef(traitId, cfg);
  const pool = new Set(Array.isArray(trait?.likePool) ? trait.likePool : trait?.likes ? [trait.likes] : []);
  const bias = V.likeBiasWeight || 3;
  const weights = V.dates.map((d) => (pool.has(d.id) ? bias : 1));
  const favorite = (V.dates[rng.weighted(weights)] || V.dates[0]).id;
  const others = V.dates.filter((d) => d.id !== favorite);
  const dislike = (others.length ? rng.pick(others) : V.dates[0]).id;
  return { favorite, dislike };
}

/** 交際相手・出会い候補に好き・苦手・行った場所の記録がなければ補完する（古いセーブ互換） */
export function ensurePartnerPrefs(x, cfg = CONFIG) {
  if (!x || typeof x !== "object") return x;
  const V = LV(cfg);
  const ids = V.dates.map((d) => d.id);
  if (!ids.includes(x.favorite)) {
    const traitLike = traitDef(x.trait, cfg)?.likes;
    x.favorite = ids.includes(traitLike)
      ? traitLike
      : Rng.fromSeed(`love-fav-${x.name || ""}-${x.kind || ""}-${x.trait || ""}`).pick(ids);
  }
  if (!ids.includes(x.dislike) || x.dislike === x.favorite) {
    const others = ids.filter((id) => id !== x.favorite);
    x.dislike = others.length
      ? Rng.fromSeed(`love-dis-${x.name || ""}-${x.kind || ""}-${x.trait || ""}`).pick(others)
      : x.favorite;
  }
  if (!Array.isArray(x.visited)) x.visited = [];
  return x;
}

/** デートの行き先が解放されているか */
export function dateUnlockStatus(partner, date, cfg = CONFIG) {
  if (!partner || !date) return { unlocked: false, reason: null };
  const u = date.unlock;
  if (!u) return { unlocked: true, reason: null };
  const isDating = partner.stage === "dating" || partner.stage === "engaged";
  if (u.stage === "dating") {
    if (!isDating) return { unlocked: false, reason: u.label };
    if (u.minWeeks != null && (partner.weeks || 0) < u.minWeeks) return { unlocked: false, reason: u.label };
    return { unlocked: true, reason: null };
  }
  if (u.minAffinity != null) {
    if (isDating || (partner.affinity || 0) >= u.minAffinity) return { unlocked: true, reason: null };
    return { unlocked: false, reason: u.label };
  }
  return { unlocked: true, reason: null };
}

/** デート先の選択肢一覧（解放状態・費用・一度行ったかの印つき） */
export function dateOptions(p, cfg = CONFIG) {
  const x = partnerOf(p);
  if (!x) return [];
  ensurePartnerPrefs(x, cfg);
  const money = p.life?.money || 0;
  return LV(cfg).dates.map((d) => {
    const st = dateUnlockStatus(x, d, cfg);
    const affordable = money >= d.cost[1];
    const visited = x.visited.includes(d.id);
    const mark = visited ? (x.favorite === d.id ? "like" : x.dislike === d.id ? "dislike" : null) : null;
    return {
      date: d,
      unlocked: st.unlocked,
      affordable,
      ok: st.unlocked && affordable,
      lockReason: st.reason,
      visited,
      mark,
    };
  });
}

/** 出会った人と会ってみる（気になる人になる） */
export function acceptMeet(p, cfg = CONFIG) {
  const m = p.life.meetOffer;
  if (!m) throw new Error("出会いの話はない");
  p.life.meetOffer = null;
  p.life.partner = ensurePartnerPrefs({
    name: m.name,
    kind: m.kind,
    trait: m.trait,
    favorite: m.favorite,
    dislike: m.dislike,
    visited: [],
    stage: "met",
    affinity: LV(cfg).metStart,
    idle: 0,
    weeks: 0,
  }, cfg);
  return `${m.name}さんと連絡を取り合うようになった。${traitDef(m.trait, cfg).name}らしい`;
}

export function declineMeet(p) {
  p.life.meetOffer = null;
}

/** デートの親密度の上がり方（好きで ×2、苦手で -5） */
export function dateGain(p, placeId, cfg = CONFIG) {
  const x = partnerOf(p), d = dateDef(placeId, cfg);
  if (!x || !d) return 0;
  ensurePartnerPrefs(x, cfg);
  const V = LV(cfg);
  if (x.favorite === d.id) return d.aff * V.likeMul;
  if (x.dislike === d.id) return V.dislikeAff;
  return d.aff;
}

/** デートした週（week.js から）：親密度を上下させ、費用を返す。行った場所を記録する */
export function goOnDate(p, placeId, rng, cfg = CONFIG) {
  const x = partnerOf(p);
  const d = dateDef(placeId, cfg) || LV(cfg).dates[0];
  if (!x) throw new Error("デートの相手がいない");
  ensurePartnerPrefs(x, cfg);
  const st = dateUnlockStatus(x, d, cfg);
  if (!st.unlocked) throw new Error(`まだこの行き先は選べない（${st.reason || ""}）`);
  const V = LV(cfg);
  const liked = x.favorite === d.id;
  const disliked = x.dislike === d.id;
  const reaction = liked ? "like" : disliked ? "dislike" : "normal";
  const gain = dateGain(p, d.id, cfg);
  const affinityBefore = x.affinity;
  x.affinity = clamp(x.affinity + gain, 0, V.full);
  x.idle = 0;
  if (!x.visited.includes(d.id)) x.visited.push(d.id);
  const news = [];
  if (liked) news.push({ type: "love", reaction: "like", place: d.id, text: `${x.name}さんと${d.name}へ。すごく喜んでくれた！` });
  else if (disliked) news.push({ type: "love", reaction: "dislike", place: d.id, text: `${x.name}さんと${d.name}へ。あまり楽しそうではなかった…` });
  if (x.stage === "met" && x.affinity >= V.datingAt) {
    x.stage = "dating";
    x.weeks = 0;
    addShard(p, "bond", "s"); // フェーズ1：交際で絆のかけら
    news.push({ type: "love", text: `${x.name}さんと付き合うことになった！` });
  }
  return { cost: rng.int(d.cost[0], d.cost[1]), news, place: d.id, reaction, gain, affinityBefore, affinityAfter: x.affinity };
}

/** プロポーズできるか */
export function canPropose(p, cfg = CONFIG) {
  const x = partnerOf(p), V = LV(cfg);
  return !!(x && x.stage === "dating" && x.affinity >= V.full && (x.weeks || 0) >= V.proposeAfterWeeks);
}

/** プロポーズの、うまくいく確率 */
export function proposeChance(p, ringId, cfg = CONFIG) {
  const V = LV(cfg), r = V.rings.find((x) => x.id === ringId);
  return clamp(V.proposeBase + (r ? r.bonus : 0), 0, 0.95);
}

/** プロポーズ（指輪を買う）。うまくいけば婚約し、次は結婚式を選ぶ。返り値 { ok, text } */
export function propose(p, ringId, rng, cfg = CONFIG) {
  const V = LV(cfg), x = partnerOf(p);
  const r = V.rings.find((y) => y.id === ringId);
  if (!canPropose(p, cfg)) throw new Error("まだプロポーズの時期ではない");
  if (!r) throw new Error("その指輪はない");
  if (p.life.money < r.price) throw new Error("お金が足りない");
  p.life.money -= r.price;
  if (rng.chance(proposeChance(p, ringId, cfg))) {
    x.stage = "engaged";
    return { ok: true, text: `「はい、よろしくお願いします」\n${x.name}さんと婚約した！ 結婚式を決めよう` };
  }
  x.affinity = Math.max(1, x.affinity + V.failAffinity);
  return { ok: false, text: `「…もう少しだけ、考える時間がほしい」\n今回はうまくいかなかった。また気持ちを伝えよう` };
}

/** 結婚式を挙げる（式の大きさを選ぶ）。寮にいたらマンションへ移る */
export function holdWedding(G, weddingId, cfg = CONFIG) {
  const p = G.L.players[G.heroId], life = p.life, x = partnerOf(p);
  const w = LV(cfg).weddings.find((y) => y.id === weddingId);
  if (!x || x.stage !== "engaged") throw new Error("婚約していない");
  if (!w) throw new Error("その式はない");
  if (life.money < w.price) throw new Error("お金が足りない");
  life.money -= w.price;
  life.spouse = { name: x.name, kind: x.kind, trait: x.trait, year: G.L.year };
  addShard(p, "bond", "l"); // フェーズ1：結婚で絆のかけら（大）
  life.partner = null;
  life.children = life.children || [];
  addFans(p, w.fans, cfg);
  addImage(p, w.image, cfg);
  const lines = [`${w.name}を挙げ、${x.name}さんと結婚した！`];
  if (w.id === "grand") lines.push("豪華な式はニュースでも大きく取り上げられた");
  if (life.home === "dorm") { life.home = "mansion"; lines.push("寮を出て、ふたりでマンションに住むことにした"); }
  const chapelVar = w.id === "small" ? "plain" : w.id === "grand" ? "gorgeous" : "normal";
  addAlbum(p, {
    year: G.L.year,
    age: p.age,
    week: G.week ?? 44,
    kind: "married",
    title: `${familyName(p.name)}、${x.name}さんと結婚！`,
    text: `${w.name}を挙げ、生涯のパートナーと新たな一歩を踏み出した。`,
    scene: `chapel:${chapelVar}`,
  }, cfg);
  return lines.join("\n");
}

// ---------------------------------------------------------------- 効き目・お金

/** 家族の生活費（月） */
export function familyCost(p, cfg = CONFIG) {
  if (!isMarried(p)) return 0;
  const F = FM(cfg);
  return F.livingPerMonth + F.perChildMonth * (p.life.children || []).length;
}
export const familyRestBonus = (p, cfg = CONFIG) => (isMarried(p) ? FM(cfg).restBonus : 0);
export const familyKeepMul = (p, cfg = CONFIG) => (isMarried(p) ? FM(cfg).keepMotivationMul : 1);

/** 引退のときの家族の言葉 */
export function familyFarewell(p) {
  const life = p.life || {};
  if (life.spouse) {
    const kids = life.children || [];
    if (kids.length) return `${life.spouse.name}と${kids.map((k) => k.name).join("・")}が、花束を持って待っていた。「おつかれさま、${p.gender === "female" ? "ママ" : "パパ"}」`;
    return `${life.spouse.name}が「ずっと見てたよ。おつかれさま」と迎えてくれた`;
  }
  if (life.partner && life.partner.stage !== "met") return `${life.partner.name}さんが、球場の外で待っていてくれた`;
  return null;
}
