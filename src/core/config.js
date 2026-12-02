// ゲームの数値はすべてここにまとめる（確率・上がり幅・しきい値）。
// 出どころは docs/spec-phase1.md。数字を変えたら scripts/ のシミュレーションで確かめること。

export const CONFIG = {
  // ---- 能力 ----
  ability: {
    keys: ["contact", "power", "speed", "arm", "fielding", "mental"],
    names: { contact: "ミート", power: "パワー", speed: "走力", arm: "肩力", fielding: "守備力", mental: "精神" },
    min: 1,
    max: 100,
  },

  // ---- リーグと球団（2026-12-03 決定：球団名は案A、リーグ名は案①） ----
  // short は新聞の見出しや順位表で使う略し方
  leagues: [
    { id: 0, name: "蒼星リーグ", reading: "そうせい", short: "蒼" },
    { id: 1, name: "紅陽リーグ", reading: "こうよう", short: "紅" },
  ],
  teams: [
    { id: 0, league: 0, city: "札幌", nickname: "オーロラーズ" },
    { id: 1, league: 0, city: "仙台", nickname: "スタッグス" },
    { id: 2, league: 0, city: "新潟", nickname: "ブリザーズ" },
    { id: 3, league: 0, city: "東京", nickname: "スカイランナーズ" },
    { id: 4, league: 0, city: "横浜", nickname: "ハーバーシールズ" },
    { id: 5, league: 0, city: "静岡", nickname: "フェニックス" },
    { id: 6, league: 1, city: "名古屋", nickname: "オルカズ" },
    { id: 7, league: 1, city: "大阪", nickname: "サンダーボルツ" },
    { id: 8, league: 1, city: "神戸", nickname: "ポートスターズ" },
    { id: 9, league: 1, city: "松山", nickname: "シトラス" },
    { id: 10, league: 1, city: "福岡", nickname: "ブレイズ" },
    { id: 11, league: 1, city: "沖縄", nickname: "マンタレイズ" },
  ],

  positions: ["捕手", "一塁手", "二塁手", "三塁手", "遊撃手", "左翼手", "中堅手", "右翼手"],
  handedness: ["右投右打", "右投左打", "右投両打", "左投左打", "左投右打"],

  // 選手作成のタイプ（選んだ能力が +8）
  heroTypes: [
    { id: "contact", name: "巧打", bonus: { contact: 8 } },
    { id: "power", name: "長距離", bonus: { power: 8 } },
    { id: "speed", name: "俊足", bonus: { speed: 8 } },
    { id: "fielding", name: "守備職人", bonus: { fielding: 8 } },
  ],

  // ---- 成長の型 ----
  growthTypes: ["early", "normal", "late", "genius"],
  growthTypeNames: { early: "早熟", normal: "普通", late: "晩成", genius: "天才" },
  genius: { potentialBonus: 5, potentialCap: 99, growthMul: 1.3 },

  // ---- ドラフト区分 ----
  // typeWeights は [早熟, 普通, 晩成, 天才] の%。金額は万円
  draftClasses: [
    { id: "hs1", name: "高卒1位", ages: [18], avg: 48, potential: [88, 95], typeWeights: [20, 50, 28, 2], salary: 1200, bonus: 10000 },
    { id: "hsLow", name: "高卒下位（3〜5位）", ages: [18], avg: 42, potential: [75, 90], typeWeights: [10, 40, 49, 1], salary: 600, bonus: 3000 },
    { id: "col1", name: "大卒1位", ages: [22], avg: 60, potential: [82, 88], typeWeights: [30, 60, 8, 2], salary: 1500, bonus: 10000 },
    { id: "corpHigh", name: "社会人上位（1〜2位）", ages: [24], avg: 63, potential: [78, 85], typeWeights: [55, 40, 4, 1], salary: 1500, bonus: 8000 },
    { id: "colLow", name: "大卒・社会人下位", ages: [22, 24], avg: 52, potential: [70, 85], typeWeights: [30, 55, 14, 1], salary: 800, bonus: 2000 },
    { id: "ikusei", name: "育成", ages: [18, 22], avg: 38, potential: [60, 95], typeWeights: [20, 35, 42, 3], salary: 300, bonus: 300, ikusei: true },
  ],

  // ---- 1年の暦（1ターン＝1週） ----
  // growth は練習の伸びの倍率
  calendar: [
    { id: "selfTraining", name: "自主トレ", month: 1, weeks: 2, growth: 1.0, games: false },
    { id: "springCamp", name: "春季キャンプ", month: 2, weeks: 4, growth: 1.3, games: false, specialPractice: true },
    { id: "exhibition", name: "オープン戦", month: 3, weeks: 3, growth: 1.0, games: "exhibition" },
    { id: "seasonFirst", name: "公式戦 前半", month: 4, weeks: 8, growth: 0.6, games: "league" },
    { id: "interleague", name: "交流戦", month: 6, weeks: 3, growth: 0.6, games: "interleague" },
    { id: "allStar", name: "オールスター", month: 7, weeks: 1, growth: 1.0, games: "allStar" },
    { id: "seasonSecond", name: "公式戦 後半", month: 7, weeks: 13, growth: 0.6, games: "league" },
    { id: "postseason", name: "ポストシーズン", month: 10, weeks: 2, growth: 1.0, games: "postseason" },
    { id: "fallCamp", name: "秋季キャンプ", month: 11, weeks: 2, growth: 1.3, games: false },
    { id: "offseason", name: "オフ", month: 12, weeks: 3, growth: 1.0, games: false },
  ],

  // ---- 週の行動 ----
  // fatigue は疲労の増減、grows は伸びる能力
  actions: [
    { id: "batting", name: "打撃練習", grows: ["contact"], fatigue: 12 },
    { id: "slugging", name: "長打練習", grows: ["power"], fatigue: 14 },
    { id: "baserunning", name: "走塁練習", grows: ["speed"], fatigue: 12 },
    { id: "defense", name: "守備練習", grows: ["fielding", "arm"], fatigue: 12 },
    { id: "weights", name: "筋トレ", grows: ["power", "arm"], fatigue: 15, injuryMul: 1.5 },
    { id: "mental", name: "メンタルトレーニング", grows: ["mental"], fatigue: 6 },
    { id: "special", name: "特打・特守", grows: "choose", fatigue: 20, campOnly: true, trust: true },
    { id: "rest", name: "休養", grows: [], fatigue: -30 },
    { id: "play", name: "遊びに行く", grows: [], fatigue: -15, cost: [3, 10] },
  ],
  extraPractice: { growthMul: 1.5, fatigueMul: 1.5 }, // 居残り練習

  // ---- スロット ----
  slot: {
    results: [
      { value: 0, tier: "normal" },
      { value: 1, tier: "normal" },
      { value: 2, tier: "normal" },
      { value: 3, tier: "normal" },
      { value: 5, tier: "gold" },
      { value: 8, tier: "gold" },
      { value: 12, tier: "rainbow" },
    ],
    // 年齢の効き方 [この年齢以下, 倍率]
    ageMul: [[22, 1.3], [26, 1.0], [29, 0.7], [Infinity, 0.4]],
    nearCapRange: 10, // 上限まで残りこれ未満で伸びが半分
    nearCapMul: 0.5,
  },

  // ---- 体調・疲労・ケガ ----
  condition: {
    levels: ["絶不調", "不調", "普通", "好調", "絶好調"],
    abilityEffect: [-5, -2, 0, 2, 5],
  },
  fatigue: { min: 0, max: 100, perGame: 4, warnAt: 70 },
  injury: {
    threshold: 50, // 疲労がこれを超えると判定
    base: 0.01,
    perFatigue: 0.001,
    severities: [
      { id: "minor", name: "軽傷", weeks: [1, 2] },
      { id: "moderate", name: "中程度", weeks: [3, 6] },
      { id: "major", name: "重傷", weeks: [8, 16], abilityLoss: [3, 5] },
    ],
  },

  // ---- セーブ ----
  save: {
    slots: 3,
    exportReminderDays: 14,
  },
};

/** 球団の正式名（例：札幌オーロラーズ） */
export function teamName(teamId, cfg = CONFIG) {
  const t = cfg.teams[teamId];
  return t.city + t.nickname;
}

/** 暦の合計週数（約41） */
export function weeksPerYear(cfg = CONFIG) {
  return cfg.calendar.reduce((s, p) => s + p.weeks, 0);
}
