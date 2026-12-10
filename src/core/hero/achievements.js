// 実績の一覧（T-053）：定義・達成判定・ごほうび付与・旧セーブ補完（DOM 不使用・G.rng 非消費）
import { CONFIG } from "../config.js";
import { avg, batStatsOf, pitStatsOf } from "../league/stats.js";
import { seasonDays } from "../league/schedule.js";
import { addShard } from "./upgrade.js";
import { hasKeyItem } from "./items.js";
import { interviewCharacter } from "./interview.js";
import { addAlbum } from "./album.js";
import { hasSurpassedParentCareer } from "./legacy.js";
import { familyName } from "../names.js";

export const ACHIEVEMENT_CATS = [
  { id: "baseball", icon: "⚾", name: "野球" },
  { id: "record",   icon: "🏆", name: "記録とタイトル" },
  { id: "life",     icon: "🏠", name: "生活" },
  { id: "story",    icon: "📖", name: "物語" },
];

const SHARD_NAME_MAP = {
  glory: "栄光のかけら",
  town: "街のかけら",
  bond: "絆のかけら",
  rainbow: "万能のかけら",
  hobby: "趣味のかけら",
};

/** かけら表示名（画面では rainbow を「万能のかけら」と表示する） */
export function shardRewardLabel(kind, size = "s") {
  const name = SHARD_NAME_MAP[kind] || SHARD_NAME_MAP.glory;
  return `${name}（${size === "l" ? "大" : "小"}）`;
}

/** 分類ごとの実績達成ごほうび */
export function achievementReward(cat, cfg = CONFIG) {
  const raw = cfg?.achievements?.rewards?.[cat];
  const kind = raw?.kind || "glory";
  const size = raw?.size === "l" ? "l" : "s";
  const count = raw?.count ?? 1;
  return { kind, size, count, label: shardRewardLabel(kind, size) };
}

function careerBatVal(G, p, key) {
  const c = batStatsOf(p, "c")?.[key] || 0;
  const s = batStatsOf(p, "s")?.[key] || 0;
  return G?.L?.phase === "post" ? Math.max(c, s) : c + s;
}

function careerPitVal(G, p, key) {
  const c = pitStatsOf(p, "c")?.[key] || 0;
  const s = pitStatsOf(p, "s")?.[key] || 0;
  return G?.L?.phase === "post" ? Math.max(c, s) : c + s;
}

function batSeasonLines(p) {
  const out = [];
  const cur = batStatsOf(p, "s");
  if (cur) out.push(cur);
  for (const h of p.history || []) {
    const s = p.role === "p" ? h.s2 : h.s;
    if (s) out.push(s);
  }
  return out;
}

function pitSeasonLines(p) {
  const out = [];
  const cur = pitStatsOf(p, "s");
  if (cur) out.push(cur);
  for (const h of p.history || []) {
    const s = p.role === "p" ? h.s : h.s2;
    if (s) out.push(s);
  }
  return out;
}

function twoWaySeasonPairs(p) {
  const pairs = [];
  const curBat = batStatsOf(p, "s");
  const curPit = pitStatsOf(p, "s");
  if (curBat && curPit) pairs.push([curBat, curPit]);
  for (const h of p.history || []) {
    const bat = p.role === "p" ? h.s2 : h.s;
    const pit = p.role === "p" ? h.s : h.s2;
    if (bat && pit) pairs.push([bat, pit]);
  }
  return pairs;
}

function qualPA(cfg = CONFIG) {
  return Math.round((cfg?.league?.qualify?.paPerGame ?? 3.1) * seasonDays(cfg));
}

function hasTripleCrown(p) {
  const byYear = new Map();
  for (const t of p.titles || []) {
    if (!t || t.year == null) continue;
    let set = byYear.get(t.year);
    if (!set) {
      set = new Set();
      byYear.set(t.year, set);
    }
    set.add(t.name);
  }
  for (const set of byYear.values()) {
    if (set.has("首位打者") && set.has("本塁打王") && set.has("打点王")) return true;
  }
  return false;
}

function allGourmetIds(cfg = CONFIG) {
  const ids = [];
  for (const pr of cfg?.outing?.prefectures || []) {
    for (const gm of pr.gourmet || []) {
      if (gm?.id) ids.push(gm.id);
    }
  }
  return ids;
}

function hasRivalWin(p) {
  const list = p.life?.rivals?.list;
  if (!Array.isArray(list)) return false;
  const duel = list.find((r) => r && r.kind === "duel");
  const h2h = duel?.h2h;
  if (!h2h || (h2h.ab || 0) < 10) return false;
  const rate = h2h.h / h2h.ab;
  return p.role === "p" ? rate <= 0.2 : rate >= 0.3;
}

export const ACHIEVEMENT_DEFS = [
  // ---- ⚾ 野球（14個・うち隠し1個） ----
  {
    id: "first_active",
    cat: "baseball",
    icon: "🏟️",
    name: "一軍の舞台へ",
    desc: "一軍に昇格する",
    check: (G, p) => ["bench", "starter", "core"].includes(p.life?.status) || p.level === "active" || careerBatVal(G, p, "g") > 0 || careerPitVal(G, p, "g") > 0,
  },
  {
    id: "first_hit",
    cat: "baseball",
    icon: "⚾",
    name: "プロ初安打",
    desc: "一軍の公式戦で初安打を放つ",
    check: (G, p) => careerBatVal(G, p, "h") >= 1,
  },
  {
    id: "first_hr",
    cat: "baseball",
    icon: "💥",
    name: "プロ初本塁打",
    desc: "一軍の公式戦で初本塁打を放つ",
    check: (G, p) => careerBatVal(G, p, "hr") >= 1,
  },
  {
    id: "season_30hr",
    cat: "baseball",
    icon: "🔥",
    name: "主砲の証",
    desc: "一軍のシーズンで30本塁打を達成する",
    check: (_G, p) => batSeasonLines(p).some((s) => (s.hr || 0) >= 30),
  },
  {
    id: "season_avg300",
    cat: "baseball",
    icon: "🎯",
    name: "3割打者",
    desc: "規定打席以上でシーズン打率.300を達成する",
    check: (_G, p, cfg) => {
      const q = qualPA(cfg);
      return batSeasonLines(p).some((s) => (s.pa || 0) >= q && avg(s) >= 0.3);
    },
  },
  {
    id: "season_30sb",
    cat: "baseball",
    icon: "💨",
    name: "韋駄天ランナー",
    desc: "一軍のシーズンで30盗塁を達成する",
    check: (_G, p) => batSeasonLines(p).some((s) => (s.sb || 0) >= 30),
  },
  {
    id: "career_1000h",
    cat: "baseball",
    icon: "🏏",
    name: "1000安打クラブ",
    desc: "一軍通算1000安打を達成する",
    check: (G, p) => careerBatVal(G, p, "h") >= 1000,
  },
  {
    id: "career_200hr",
    cat: "baseball",
    icon: "💣",
    name: "200本塁打のアーチスト",
    desc: "一軍通算200本塁打を達成する",
    check: (G, p) => careerBatVal(G, p, "hr") >= 200,
  },
  {
    id: "first_win",
    cat: "baseball",
    icon: "🌟",
    name: "プロ初勝利",
    desc: "一軍の公式戦で初勝利を挙げる",
    check: (G, p) => careerPitVal(G, p, "w") >= 1,
  },
  {
    id: "first_save",
    cat: "baseball",
    icon: "🔐",
    name: "守護神の一歩",
    desc: "一軍の公式戦で初セーブを記録する",
    check: (G, p) => careerPitVal(G, p, "sv") >= 1,
  },
  {
    id: "season_15w",
    cat: "baseball",
    icon: "👑",
    name: "エースの風格",
    desc: "一軍のシーズンで15勝を挙げる",
    check: (_G, p) => pitSeasonLines(p).some((s) => (s.w || 0) >= 15),
  },
  {
    id: "shutout",
    cat: "baseball",
    icon: "🛡️",
    name: "完封劇",
    desc: "一軍の公式戦で完封勝利を挙げる",
    check: (_G, p) => !!(p.life?.feats?.shutout || p.life?.feats?.noHitter || p.life?.feats?.perfect),
  },
  {
    id: "twoway_10_10",
    cat: "baseball",
    icon: "⚡",
    name: "二刀流の到達点",
    desc: "同じ年に一軍で10勝と10本塁打を両立する",
    check: (_G, p) => twoWaySeasonPairs(p).some(([b, pit]) => (b?.hr || 0) >= 10 && (pit?.w || 0) >= 10),
  },
  {
    id: "no_hitter",
    cat: "baseball",
    icon: "🌌",
    name: "伝説の無安打無得点",
    desc: "一軍の公式戦でノーヒットノーランか完全試合を達成する",
    hidden: true,
    check: (_G, p) => !!(p.life?.feats?.noHitter || p.life?.feats?.perfect),
  },

  // ---- 🏆 記録とタイトル（10個・うち隠し1個） ----
  {
    id: "first_title",
    cat: "record",
    icon: "🏆",
    name: "初タイトル",
    desc: "表彰や個人タイトルを初めて獲得する",
    check: (_G, p) => (p.titles || []).length >= 1,
  },
  {
    id: "mvp_award",
    cat: "record",
    icon: "👑",
    name: "球界の顔",
    desc: "リーグMVPを獲得する",
    check: (_G, p) => (p.titles || []).some((t) => t.name === "MVP"),
  },
  {
    id: "triple_crown",
    cat: "record",
    icon: "🔱",
    name: "三冠の頂",
    desc: "同じ年に首位打者・本塁打王・打点王をすべて獲得する",
    check: (_G, p) => hasTripleCrown(p),
  },
  {
    id: "best_nine_5",
    cat: "record",
    icon: "🎖️",
    name: "常連のベストナイン",
    desc: "ベストナインを通算5回獲得する",
    check: (_G, p) => (p.titles || []).filter((t) => t.name?.startsWith("ベストナイン")).length >= 5,
  },
  {
    id: "all_star",
    cat: "record",
    icon: "🌠",
    name: "夢の球宴",
    desc: "オールスターに選出される",
    check: (G, p) => !!p.life?.feats?.allStar || (G?.L?.allStar?.rosters || []).some((r) => r.includes(p.id)),
  },
  {
    id: "japan_champ",
    cat: "record",
    icon: "💍",
    name: "日本一の栄冠",
    desc: "チームの一員として日本一に輝く",
    check: (G, p) => hasKeyItem(p, "championRing") || !!(G?.L?.post?.done && G.L.post.champion === p.teamId),
  },
  {
    id: "intl_champ",
    cat: "record",
    icon: "🌏",
    name: "世界の頂点",
    desc: "日本代表として国際大会で優勝する",
    check: (_G, p) => (p.life?.intl?.champions || 0) >= 1,
  },
  {
    id: "record_challenge",
    cat: "record",
    icon: "🔥",
    name: "歴史に挑む者",
    desc: "リーグ記録に挑戦中になる",
    check: (_G, p) => Object.keys(p.life?.records?.challenging || {}).length > 0 || (p.life?.records?.brokenHistory || []).length > 0,
  },
  {
    id: "record_break",
    cat: "record",
    icon: "📖",
    name: "歴史を塗りかえる",
    desc: "リーグ記録を塗りかえる",
    check: (G, p) => (p.life?.records?.brokenHistory || []).length > 0 || Object.values(G?.L?.records || {}).some((r) => r && r.heroId === p.id),
  },
  {
    id: "salary_1oku",
    cat: "record",
    icon: "💰",
    name: "大台突破の1億円",
    desc: "年俸が1億円に到達する",
    hidden: true,
    check: (_G, p) => Math.max(p.life?.salary || 0, p.life?.nextSalary || 0) >= 10000,
  },

  // ---- 🏠 生活（11個・うち隠し1個） ----
  {
    id: "home_house1",
    cat: "life",
    icon: "🏡",
    name: "マイホーム購入",
    desc: "一戸建て以上の住まいを手に入れる",
    check: (_G, p) => ["house1", "house2", "house3"].includes(p.life?.home),
  },
  {
    id: "home_house2",
    cat: "life",
    icon: "🏰",
    name: "憧れの豪邸",
    desc: "豪邸以上の住まいを手に入れる",
    check: (_G, p) => ["house2", "house3"].includes(p.life?.home),
  },
  {
    id: "money_10oku",
    cat: "life",
    icon: "🏦",
    name: "資産10億円",
    desc: "貯金が10億円を超える",
    check: (_G, p) => (p.life?.money || 0) >= 100000,
  },
  {
    id: "outing_all_prefs",
    cat: "life",
    icon: "🗾",
    name: "全国制覇の旅人",
    desc: "16都道府県すべてにお出かけする",
    check: (_G, p, cfg) => {
      const prefs = cfg?.outing?.prefectures || [];
      return prefs.length > 0 && prefs.every((pr) => (p.life?.towns?.[pr.id]?.visits || 0) > 0);
    },
  },
  {
    id: "gourmet_all",
    cat: "life",
    icon: "🍜",
    name: "ご当地メシ完全制覇",
    desc: "各地のご当地メシをぜんぶ食べる",
    check: (_G, p, cfg) => {
      const ids = allGourmetIds(cfg);
      const cleared = p.life?.gourmetCleared || [];
      return ids.length > 0 && ids.every((id) => cleared.includes(id));
    },
  },
  {
    id: "hobby_max",
    cat: "life",
    icon: "🎨",
    name: "趣味の達人",
    desc: "どれかの趣味を最高ランク（S）にする",
    check: (_G, p) => Object.values(p.life?.hobbies || {}).some((st) => (st?.rank || 0) >= 5),
  },
  {
    id: "hobby_tourney",
    cat: "life",
    icon: "🏅",
    name: "趣味の全国王者",
    desc: "趣味の全国大会で優勝する",
    check: (_G, p) => Object.values(p.life?.hobbies || {}).some((st) => (st?.wins || 0) >= 1),
  },
  {
    id: "craft_max",
    cat: "life",
    icon: "🔨",
    name: "名匠の最終モデル",
    desc: "職人の工房の道具を最高段階（Ⅳ）にする",
    check: (_G, p) => Object.values(p.life?.craft?.gear || {}).some((g) => (g?.tier || 0) >= 4),
  },
  {
    id: "lab_limit_break",
    cat: "life",
    icon: "🔬",
    name: "科学の限界突破",
    desc: "本拠地の科学ラボで限界突破を完了する",
    check: (_G, p) => !!p.life?.lab?.potUnlocked,
  },
  {
    id: "social_award",
    cat: "life",
    icon: "🕊️",
    name: "地域への恩返し",
    desc: "社会貢献賞を受賞する",
    check: (_G, p) => (p.titles || []).some((t) => t.name === "社会貢献賞"),
  },
  {
    id: "supercar_owner",
    cat: "life",
    icon: "🏎️",
    name: "風を切る一台",
    desc: "スーパーカーを購入する",
    hidden: true,
    check: (_G, p) => (p.life?.cars || []).includes("super"),
  },
  {
    id: "team_event_fanday_5",
    cat: "life",
    icon: "🎉",
    name: "ファンに愛されて",
    desc: "ファン感謝デーに5回参加する",
    check: (_G, p) => (p.life?.teamEvents?.counts?.fanDay || 0) >= 5,
  },
  {
    id: "team_event_community_10",
    cat: "life",
    icon: "🤝",
    name: "地域の顔",
    desc: "地域の少年野球教室と病院・施設の訪問を合わせて10回参加する",
    check: (_G, p) => ((p.life?.teamEvents?.counts?.youthClinic || 0) + (p.life?.teamEvents?.counts?.hospitalVisit || 0)) >= 10,
  },

  // ---- 📖 物語（10個・うち隠し2個） ----
  {
    id: "married",
    cat: "story",
    icon: "💍",
    name: "人生の伴侶",
    desc: "結婚して家庭を築く",
    check: (_G, p) => !!p.life?.spouse,
  },
  {
    id: "child_charm",
    cat: "story",
    icon: "🧸",
    name: "小さなお守り",
    desc: "子どもからお守りをもらう",
    check: (_G, p) => p.life?.childGiftYear != null,
  },
  {
    id: "interview_10",
    cat: "story",
    icon: "🎤",
    name: "お立ち台の常連",
    desc: "ヒーローインタビューに10回立つ",
    check: (_G, p) => (p.life?.interview?.count || 0) >= 10,
  },
  {
    id: "interview_char",
    cat: "story",
    icon: "✨",
    name: "定着したキャラ",
    desc: "ヒーローインタビューでキャラが定着する",
    check: (_G, p, cfg) => !!interviewCharacter(p, cfg),
  },
  {
    id: "posbattle_win",
    cat: "story",
    icon: "⚔️",
    name: "定位置を奪い取る",
    desc: "ポジション争いに勝つ",
    check: (_G, p) => (p.life?.posBattle?.wins || 0) >= 1,
  },
  {
    id: "posbattle_teach",
    cat: "story",
    icon: "🌱",
    name: "次代へつなぐ技",
    desc: "世代交代のできごとで若手に教える",
    check: (_G, p) => !!p.life?.mentored || (p.life?.posBattle?.events || []).some((e) => e.kind === "generation" && e.choice === "teach"),
  },
  {
    id: "mountain_success",
    cat: "story",
    icon: "🏔️",
    name: "秘境を越えて",
    desc: "山ごもりで成功する",
    check: (G, p) => (p.life?.mountainCampWins || 0) >= 1 || [...(G?.paper?.issues || []), ...(G?.paper?.archive || [])].some((x) => x.kind === "mountainCamp" && x.art?.variant === "success"),
  },
  {
    id: "rival_win",
    cat: "story",
    icon: "🔥",
    name: "宿命を制す",
    desc: "ライバルとの通算対決で勝ち越す",
    check: (_G, p) => hasRivalWin(p),
  },
  {
    id: "surgery_comeback",
    cat: "story",
    icon: "🩹",
    name: "不屈のカムバック",
    desc: "手術から復帰して、その年に一軍に戻る",
    check: (G, p) => {
      const sy = p.life?.surgeryReturnYear;
      if (sy == null) return false;
      if (G?.L?.year != null && G.L.year !== sy) return false;
      return !p.life?.injury && (["bench", "starter", "core"].includes(p.life?.status) || p.level === "active");
    },
  },
  {
    id: "become_twoway",
    cat: "story",
    icon: "🌗",
    name: "二刀流の誕生",
    desc: "投手と野手の二刀流になる",
    hidden: true,
    check: (_G, p) => !!p.twoWay,
  },
  {
    id: "awaken_hero",
    cat: "story",
    icon: "⚡",
    name: "眠れる才能の覚醒",
    desc: "覚醒を経験する",
    hidden: true,
    check: (_G, p) => (p.life?.awake?.count || 0) >= 1,
  },
  {
    id: "three_managers",
    cat: "story",
    icon: "🧢",
    name: "3人の監督に仕えた",
    desc: "所属球団で監督が2回変わる",
    check: (_G, p) => (p.life?.managerChanges || 0) >= 2,
  },
  {
    id: "legacy_duo_titles",
    cat: "record",
    icon: "🏆",
    name: "親子二代のタイトル",
    desc: "親も自分もタイトルや表彰を獲得する",
    check: (G, p) => {
      const pt = G?.legacy?.parentTitles;
      const parentHas = pt && Object.values(pt).some((v) => v > 0);
      return Boolean(parentHas && (p.titles || []).length >= 1);
    },
  },
  {
    id: "legacy_surpass_parent",
    cat: "story",
    icon: "🌟",
    name: "親を超えた",
    desc: "通算の本塁打・安打・勝利のどれかで親を上回る",
    check: (G, p) => hasSurpassedParentCareer(G, p),
  },
  {
    id: "legacy_third_gen",
    cat: "story",
    icon: "🌳",
    name: "三代目",
    desc: "三世選手としてプロ入りする",
    hidden: true,
    check: (G) => (G?.legacy?.generation || 1) >= 3,
  },
  {
    id: "disciple_title",
    cat: "story",
    icon: "🎓",
    name: "名伯楽",
    desc: "育てた弟子がタイトルや表彰を獲得する",
    check: (_G, p) => {
      const curHas = (p.life?.disciple?.milestones || []).some((m) => String(m).startsWith("title:"));
      const pastHas = (p.life?.disciplesPast || []).some((d) => d && (d.hadTitle || (d.milestones || []).some((m) => String(m).startsWith("title:"))));
      return curHas || pastHas;
    },
  },
  {
    id: "disciple_grad_3",
    cat: "story",
    icon: "🌸",
    name: "教え子たち",
    desc: "弟子を3人卒業させる",
    check: (_G, p) => (p.life?.disciplesPast || []).length >= 3,
  },
];

/** `p.life.achievements` を補完して返す */
export function ensureAchievements(p) {
  if (!p?.life) return null;
  if (!p.life.achievements || typeof p.life.achievements !== "object" || Array.isArray(p.life.achievements)) {
    p.life.achievements = {};
  }
  return p.life.achievements;
}

/**
 * 全実績を判定し、新しく達成した実績を記録・ごほうび付与して返す
 * @param {object} opts { silent?: boolean, legacy?: boolean, year?: number|null, week?: number|null }
 */
export function checkAchievements(G, cfg = CONFIG, opts = {}) {
  const p = G?.L?.players?.[G.heroId];
  if (!p || !p.life) return { unlocked: [], news: [] };
  const map = ensureAchievements(p);
  const silent = !!opts.silent;
  const legacy = !!opts.legacy;
  const year = opts.year ?? G.L?.year ?? 1;
  const week = opts.week ?? G.week ?? 0;
  const unlocked = [];
  const news = [];

  for (const def of ACHIEVEMENT_DEFS) {
    if (map[def.id]) continue;
    if (!def.check(G, p, cfg)) continue;
    const record = legacy ? { year: null, week: null, legacy: true } : { year, week };
    map[def.id] = record;
    const reward = achievementReward(def.cat, cfg);
    if (!silent && !legacy) {
      addShard(p, reward.kind, reward.size, reward.count);
      news.push({
        type: "achievement",
        achievementId: def.id,
        icon: def.icon,
        name: def.name,
        rewardText: reward.label,
        text: `実績「${def.name}」を達成！（${reward.label}）`,
      });
    }
    if (!legacy && def.hidden) {
      addAlbum(p, {
        year,
        age: p.age,
        week,
        kind: "hiddenAch",
        title: `${familyName(p.name)}、「${def.name}」を達成！`,
        text: def.desc || `特別な条件を満たし、「${def.name}」の足跡を刻んだ。`,
      }, cfg);
    }
    unlocked.push({ def, record, reward });
  }
  return { unlocked, news };
}

/** 古いセーブ読み込み時：現時点で満たしている実績をまとめて付ける（ごほうびなし・以前から） */
export function backfillAchievements(G, cfg = CONFIG) {
  return checkAchievements(G, cfg, { silent: true, legacy: true });
}

/** 実績の進み具合を返す */
export function achievementProgress(p) {
  const map = p?.life?.achievements || {};
  const byCat = {};
  for (const c of ACHIEVEMENT_CATS) byCat[c.id] = { unlocked: 0, total: 0 };
  let unlocked = 0;
  for (const def of ACHIEVEMENT_DEFS) {
    const slot = byCat[def.cat] || (byCat[def.cat] = { unlocked: 0, total: 0 });
    slot.total++;
    if (map[def.id]) {
      unlocked++;
      slot.unlocked++;
    }
  }
  return { unlocked, total: ACHIEVEMENT_DEFS.length, byCat };
}
