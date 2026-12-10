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
  // color：ユニフォームと帽子の色、ink：その上に書く文字の色（どちらもオリジナル）
  // letter：帽子・ロゴの頭文字、mascot：マスコットのモチーフ（src/ui/svg/API.md の mascotSvg）、mascotName：オリジナルのマスコット名。名前はマスコットに合わせて 2026-12-05 に変更
  teams: [
    { id: 0, league: 0, city: "札幌", nickname: "スノーウルヴズ", color: "#0f9b8e", ink: "#ffffff", letter: "W", mascot: "wolf", mascotName: "ウルポン" },
    { id: 1, league: 0, city: "仙台", nickname: "スタッグス", color: "#7a4a2a", ink: "#f6e7c8", letter: "S", mascot: "deer", mascotName: "スタックン" },
    { id: 2, league: 0, city: "新潟", nickname: "スノーベアーズ", color: "#5b7fa6", ink: "#ffffff", letter: "B", mascot: "bear", mascotName: "ベアルン" },
    { id: 3, league: 0, city: "東京", nickname: "スカイランナーズ", color: "#1e88e5", ink: "#ffffff", letter: "R", mascot: "cloud", mascotName: "モクラン" },
    { id: 4, league: 0, city: "横浜", nickname: "ハーバータートルズ", color: "#1b2f5e", ink: "#9fd8f0", letter: "T", mascot: "turtle", mascotName: "タートン" },
    { id: 5, league: 0, city: "静岡", nickname: "フェニックス", color: "#e8590c", ink: "#ffffff", letter: "P", mascot: "bird", mascotName: "フェニッチ" },
    { id: 6, league: 1, city: "名古屋", nickname: "オルカズ", color: "#1f2328", ink: "#ffffff", letter: "O", mascot: "dolphin", mascotName: "オルピン" },
    { id: 7, league: 1, city: "大阪", nickname: "ラッキーキャッツ", color: "#f2c230", ink: "#1f2328", letter: "C", mascot: "cat", mascotName: "フクにゃん" },
    { id: 8, league: 1, city: "神戸", nickname: "ラピッドラビッツ", color: "#6d3fc4", ink: "#ffffff", letter: "R", mascot: "rabbit", mascotName: "ラビタン" },
    { id: 9, league: 1, city: "愛媛", nickname: "シトラス", color: "#5f9e1f", ink: "#fff7d6", letter: "M", mascot: "fruit", mascotName: "シトりん" },
    { id: 10, league: 1, city: "福岡", nickname: "サンブレイズ", color: "#c62828", ink: "#ffffff", letter: "B", mascot: "sun", mascotName: "サンボー" },
    { id: 11, league: 1, city: "沖縄", nickname: "マンタレイズ", color: "#d6336c", ink: "#ffffff", letter: "M", mascot: "fish", mascotName: "マンティ" },
  ],

  positions: ["捕手", "一塁手", "二塁手", "三塁手", "遊撃手", "左翼手", "中堅手", "右翼手"],
  outfieldPos: "外野手", // 実在データ用の外野まとめ（主人公の作成や架空リーグの生成には使わない）
  handedness: ["右投右打", "右投左打", "右投両打", "左投左打", "左投右打"],

  // 選手作成のタイプ（選んだ能力が +8）
  heroTypes: [
    { id: "contact", name: "巧打", bonus: { contact: 8 } },
    { id: "power", name: "長距離", bonus: { power: 8 } },
    { id: "speed", name: "俊足", bonus: { speed: 8 } },
    { id: "fielding", name: "守備職人", bonus: { fielding: 8 } },
  ],
  // 投手のタイプ（第2弾）。変化球派は最初の変化球が1つ多く、決め球の変化量+1
  pitcherTypes: [
    { id: "fastball", name: "速球派", bonus: { velocity: 8 } },
    { id: "control", name: "技巧派", bonus: { control: 8 } },
    { id: "breaker", name: "変化球派", bonus: {}, extraPitch: 1, lvBonus: 1 },
    { id: "stamina", name: "スタミナ型", bonus: { stamina: 8 } },
  ],
  // 投手の主人公（第2弾）
  heroPitch: {
    kmh: { base: 120, per: 0.5 }, // 球速の表示：能力50＝145km/h、100＝170km/h（2026-12-07 変更。前は 125＋0.4×能力で 100＝165km/h）
    startPitches: 2, // 最初の変化球の数
    // 登板の疲れ：1回 perApp ＋ 対戦打者1人ごとに perBF。先発は前の先発から startGap 試合あける。中継ぎは3連投しない
    fatigue: { perApp: 2, perBF: 0.5 }, startGap: 6, maxStraight: 2, tiredSkip: 80,
    learn: { need: 10, max: 5 }, // 新しい球種：スロットの目の合計（時期・居残りの倍率込み）が need で1つ覚える。変化球は最大5つ
    // 指示モード（第2弾 N4）。打者は投手のタイプと自分のタイプで「狙い」を決める。投手の配球が狙いと外れると打ちにくく、当たると打たれやすい
    direct: {
      right: { contact: 7, power: 5 }, // 決めた項目（配球・コース）ごと：打者の狙いが当たった
      wrong: { contact: -6, power: -4 }, // 外れた
      inside: { hrMul: 1.1, kMul: 1.08 }, // 内角を攻める：三振も取れるが、長打の危険
      careful: { bbMul: 1.8, hitMul: 0.88, hrMul: 0.6 }, // 歩かせてもいい（くさいところ）
      lean: { powerFast: 0.1, powerIn: 0.6, contactOut: 0.6, typeGap: 6 }, // 打者の狙い：パワー型は直球・内角、ミート型は外角
      stay: { base: 0.15, perTrust: 0.006, max: 0.8 }, // 「もう1イニング」が通る確率 ＝ base ＋ 信頼度 × perTrust
    },
    // ピンチ（得点圏に走者）の1球ごと。打球になったら、そのあとは試合の計算（安打か凡打か）
    pinch: {
      miss: { base: 0.16, perControl: 0.003, min: 0.04, max: 0.3, ball: 0.55 }, // 狙いがずれる確率。ずれたら ball の割合でボール、残りは甘く入る
      chase: { base: 0.25, twoStrikes: 0.12, perDiff: 0.004, perLv: 0.03, min: 0.1, max: 0.55 }, // ボール球に手を出す
      chaseResult: { whiff: 0.55, foul: 0.3 }, // 手を出したとき（残りは打ち損じの打球）
      swing: { base: 0.47, twoStrikes: 0.33, threeBalls: -0.12, middle: 0.15, max: 0.95, edgeBall: 0.55, edgePerControl: 0.004 }, // ストライクゾーンの球を振る。見送った四すみの球は edgeBall でボールの判定（コントロールが高いほどストライクを取ってもらえる）
      whiff: { base: 0.16, perDiff: 0.005, perLv: 0.02, perVelocity: 0.002, perRead: 0.08, min: 0.05, max: 0.5 }, // 振って空振り
      foul: 0.5, // 当てたうちファウルになる割合
      contact: { both: { contact: 15, power: 10 }, one: { contact: 3, power: 2 }, none: { contact: -11, power: -7 }, middle: { contact: 8, power: 6 }, weak: { contact: -15, power: -12 } },
      lean: { in: 0.3, out: 0.3, high: 0.2, low: 0.2 }, // 打者が待つコース（打者のタイプで少し変わる）
    },
  },

  // ---- 成長の型 ----
  growthTypes: ["early", "normal", "late", "genius"],
  growthTypeNames: { early: "早熟", normal: "普通", late: "晩成", genius: "天才" },
  genius: { potentialBonus: 5, potentialCap: 99, growthMul: 1.3 },

  // ---- ドラフト区分 ----
  // typeWeights は [早熟, 普通, 晩成, 天才] の%。金額は万円
  // potential：ふつうの素質の幅（上は90まで。飛び抜けた素質は hero.star の「大器」だけ。天才型の割合もどの区分も2%）
  // talentSkew：素質の選び方。1なら幅の中で均等、大きいほど低めに寄る（上は出にくい当たり）
  // longevity：選手生命の長さ（年）。衰えの始まりと引退の年齢がこれだけ遅くなる
  draftClasses: [
    { id: "hs1", name: "高卒1位", ages: [18], avg: 48, potential: [62, 87], talentSkew: 5, typeWeights: [20, 50, 28, 2], salary: 1200, bonus: 10000 },
    { id: "hsLow", name: "高卒下位（3〜5位）", ages: [18], avg: 42, potential: [54, 90], talentSkew: 9, longevity: 3, typeWeights: [10, 40, 48, 2], salary: 600, bonus: 3000 },
    { id: "col1", name: "大卒1位", ages: [22], avg: 60, potential: [62, 88], talentSkew: 5, typeWeights: [30, 60, 8, 2], salary: 1500, bonus: 10000 },
    { id: "corpHigh", name: "社会人上位（1〜2位）", ages: [24], avg: 63, potential: [64, 90], talentSkew: 3, typeWeights: [55, 39, 4, 2], salary: 1500, bonus: 8000 },
    { id: "colLow", name: "大卒・社会人下位", ages: [22, 24], avg: 52, potential: [58, 90], talentSkew: 3, typeWeights: [30, 54, 14, 2], salary: 800, bonus: 2000 },
    { id: "ikusei", name: "育成", ages: [18, 22, 24], avg: 36, potential: [50, 87], talentSkew: 7, typeWeights: [20, 36, 42, 2], salary: 300, bonus: 300, ikusei: true,
      // 年齢（高卒・大卒・社会人）ごとに上書きする値
      byAge: { 18: { avg: 36, longevity: 3 }, 22: { avg: 45 }, 24: { avg: 50 } } },
  ],

  // ---- 1年の暦（1ターン＝1週） ----
  // growth は練習の伸びの倍率。months は時期が何か月にもまたがるときの、週ごとの月
  calendar: [
    { id: "selfTraining", name: "自主トレ", month: 1, weeks: 4, growth: 1.0, games: false, months: [1, 1, 1, 1] },
    { id: "springCamp", name: "春季キャンプ", month: 2, weeks: 4, growth: 1.3, games: false, specialPractice: true },
    { id: "exhibition", name: "オープン戦", month: 3, weeks: 3, growth: 1.0, games: "exhibition" },
    { id: "seasonFirst", name: "公式戦 前半", month: 4, weeks: 8, growth: 0.6, games: "league", months: [4, 4, 4, 4, 5, 5, 5, 5] },
    { id: "interleague", name: "交流戦", month: 6, weeks: 3, growth: 0.6, games: "interleague" },
    { id: "allStar", name: "オールスター", month: 7, weeks: 1, growth: 1.0, games: "allStar" },
    { id: "seasonSecond", name: "公式戦 後半", month: 7, weeks: 13, growth: 0.6, games: "league", months: [7, 7, 7, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9] },
    { id: "postseason", name: "ポストシーズン", month: 10, weeks: 2, growth: 1.0, games: "postseason" },
    { id: "fallCamp", name: "秋季キャンプ", month: 10, weeks: 3, growth: 1.3, games: false, months: [10, 10, 10] },
    { id: "offseason", name: "オフ", month: 11, weeks: 10, growth: 0.5, games: false, months: [11, 11, 11, 11, 11, 12, 12, 12, 12, 12] },
  ],

  // ---- 週の行動 ----
  // fatigue は疲労の増減。grows は伸びる能力と、その能力への効き（1 が満額）
  actions: [
    // role があるものは野手（f）か投手（p）だけの練習
    { id: "batting", name: "打撃練習", grows: { contact: 1 }, fatigue: 12, role: "f" },
    { id: "slugging", name: "長打練習", grows: { power: 1 }, fatigue: 14, role: "f" },
    { id: "baserunning", name: "走塁練習", grows: { speed: 1 }, fatigue: 12, role: "f" },
    { id: "defense", name: "守備練習", grows: { fielding: 1, arm: 0.6 }, fatigue: 12, role: "f" },
    { id: "weights", name: "筋トレ", grows: { power: 0.7, arm: 0.7 }, fatigue: 15, injuryMul: 1.5, role: "f" },
    // 投手の練習（第2弾）。変化球の練習は選んだ球種の変化量が上がる。新しい球種はスロットの目をためて覚える
    { id: "pitching", name: "投げ込み", grows: { control: 1, stamina: 0.4 }, fatigue: 12, role: "p" },
    { id: "longToss", name: "遠投・体幹", grows: { velocity: 1 }, fatigue: 12, role: "p" },
    { id: "roadwork", name: "走り込み", grows: { stamina: 1 }, fatigue: 15, role: "p" },
    { id: "breakingBall", name: "変化球の練習", grows: { breaking: 1 }, fatigue: 12, role: "p", pitch: true },
    { id: "newPitch", name: "新しい球種", grows: "newPitch", fatigue: 12, role: "p" },
    { id: "pWeights", name: "筋トレ", grows: { velocity: 0.7, stamina: 0.7 }, fatigue: 15, injuryMul: 1.5, role: "p" },
    { id: "mental", name: "メンタルトレーニング", grows: { mental: 1 }, fatigue: 6 },
    { id: "special", name: "特打・特守", nameP: "ブルペン特訓", grows: "choose", fatigue: 20, campOnly: true, growthMul: 1.3, luckBonus: 0.3 },
    { id: "rest", name: "休養", grows: null, fatigue: -40, conditionUp: 0.25, motivation: 3 },
    { id: "play", name: "遊びに行く", grows: null, fatigue: -15, cost: [3, 10], motivation: 15 },
    { id: "outing", name: "お出かけ", grows: null, fatigue: 0, motivation: 15 },
    // 先輩（ベテラン）との行動：先輩がいるときだけ
    { id: "mentorMeal", name: "先輩と食事", grows: null, fatigue: -10, cost: [5, 12], motivation: 8, mentor: 12 },
    // 後輩（弟子）との行動：弟子がいるときだけ
    { id: "teachDisciple", name: "後輩に教える", grows: null, fatigue: 6, motivation: 4, disciple: true },
    { id: "discipleMeal", name: "後輩と食事", grows: null, fatigue: -8, cost: [5, 12], motivation: 8, disciple: true },
    // お金を払う行動（2026-12-03 テストプレイで「お金の使い道がない」ため追加）
    // 個人トレーナー：選んだ能力を少し効率よく、疲れにくく鍛える。治療院：疲れを大きく取り、ケガ中でも選べて治りが1週早まる
    { id: "trainer", name: "個人トレーナー", grows: "choose", fatigue: 9, cost: [80, 120], growthMul: 1.2, luckBonus: 0.25 },
    // デート・家族と過ごす（第2弾 L3）：交際相手がいるとき・結婚したあと
    { id: "date", name: "デート", grows: null, fatigue: -10, motivation: 8, cost: [0, 80], love: "date" },
    { id: "family", name: "家族と過ごす", grows: null, fatigue: -20, motivation: 10, cost: [5, 20], love: "family" },
    // 競馬・競艇（第2弾 L4）：賭ける額を選ぶ。お金は賭け金。のめりこむと週刊誌に撮られやすい
    { id: "gamble", name: "競馬・競艇に行く", grows: null, fatigue: -5, motivation: 6, cost: [10, 1000], gamble: true },
    // 野球教室（第2弾 L2）：オフと、二軍にいる週だけ。ファンとイメージが上がる
    { id: "clinic", name: "野球教室", grows: null, fatigue: 4, motivation: 5, clinic: true },
    { id: "care", name: "治療院でケア", grows: null, fatigue: -45, cost: [20, 40], conditionUp: 0.3, injuryOk: true, healBonus: 1 },
    { id: "mentorTraining", name: "先輩と自主トレ", grows: "mentor", fatigue: 12, selfTrainingOnly: true, mentor: 10 },
    // ウインターリーグ中は、これしか選べない（休めない）
    { id: "winter", name: "ウインターリーグ", grows: "winter", fatigue: 16, winterOnly: true },
  ],
  extraPractice: { growthMul: 1.5, fatigueMul: 1.5 }, // 居残り練習（旧形式互換）

  // ---- 確定の練習（第2弾 2g：スロットをやめ、期待値で確定の伸びに） ----
  practice: {
    // 大成功：基本5%（当たりやすさ luck に応じて min〜max の範囲で上下）、出たら伸び ×mul
    great: { base: 0.05, perLuck: 0.04, min: 0.02, max: 0.10, mul: 3 },
    // 練習の仕方：normal（通常）/ hard（ハード、旧居残り）/ mates（仲間と、T-021 で本実装）
    modes: {
      normal: { growthMul: 1, fatigueMul: 1, injuryMul: 1, greatBase: 0.05, greatMin: 0.02, greatMax: 0.10 },
      hard:   { growthMul: 1.5, fatigueMul: 1.5, injuryMul: 2, greatBase: 0.08, greatMin: 0.04, greatMax: 0.14 },
      mates:  { growthMul: 0.9, fatigueMul: 0.7, injuryMul: 1, greatBase: 0.05, greatMin: 0.02, greatMax: 0.10 },
    },
    // 仲間と練習（第2弾 2g T-021）
    mates: {
      candidates: [2, 3], // 毎週出る候補の人数（最小〜最大）
      peerAgeDiff: 2, // 同期とみなす年齢差（±2歳）
      mentorChance: 0.5, // 先輩が候補に入る確率
      rivalChance: 0.7, // オフの週にライバルが候補に入る確率
      rivalPhases: ["selfTraining", "offseason"], // ライバルが候補に入る時期（＋ウインターリーグ中）
      growthMul: 0.9, // 得意が合わないときの伸び倍率
      fatigueMul: 0.7, // 得意が合わないときの疲れ倍率
      matchBaseMul: 1.2, // 得意が合ったときの基本倍率
      matchPerDiff: 0.02, // 能力差1ごとの上乗せ
      matchMaxMul: 1.8, // 得意が合ったときの倍率の上限
      matchFatigueMul: 1.0, // 得意が合ったときの疲れ倍率
      affinityGain: 8, // チームメイト・ライバルとの親密度の上がり幅
      mentorAffinityGain: 8, // 先輩との親密度の上がり幅
      affinityMax: 100, // 親密度の上限
      motivationBonus: 3, // 「仲間と」練習したときのやる気の上乗せ（ふだんの -1 のかわり）
      teachBase: 0.006, // 特殊能力の伝授確率（親密度0）。2026-12-05 Claude：2〜5%だと引退までに伝授4〜6個で多すぎたため約3分の1に
      teachMax: 0.015, // 特殊能力の伝授確率（親密度100）
      rivalGainMul: 0.5, // ライバルと練習したときの、ライバルの伸びの割合
    },
  },

  // ---- スロット（6段階。外れの +0 はなし。2026-12-03 遊んでもらった感想で変更） ----
  slot: {
    results: [
      { value: 1, tier: "normal" },
      { value: 2, tier: "normal" },
      { value: 3, tier: "normal" },
      { value: 5, tier: "gold" },
      { value: 8, tier: "gold" },
      { value: 12, tier: "rainbow" },
    ],
    // 出やすさ：weights[i] × exp(当たりやすさ × lean[i])。当たりやすさが上がるほど右（金・虹）に寄る
    weights: [80, 10.5, 3.5, 4.2, 1.4, 0.4],
    lean: [-0.8, -0.2, 0.3, 0.8, 1.2, 1.6],
    // 当たりやすさの足し引き
    luck: {
      condition: [-0.4, -0.2, 0, 0.2, 0.4], // 絶不調〜絶好調
      motivation: 0.25, // ×（やる気−50）÷50
      age: [[22, 0.15], [26, 0], [29, -0.15], [Infinity, -0.3]],
      headroom: 0.5, // ×（伸びしろまでの残り÷30、最大1）
      headroomBase: -0.3,
    },
    // 伸びの倍率：年齢 [この年齢以下, 倍率]
    ageMul: [[22, 1.3], [26, 1.0], [29, 0.7], [Infinity, 0.4]],
    // 成長の型ごとの年齢の効き方（ageMul に掛ける）
    typeAgeMul: {
      early: [[21, 0.9], [25, 1.05], [Infinity, 0.7]],
      normal: [[20, 0.65], [22, 0.85], [Infinity, 1.0]],
      late: [[22, 0.55], [24, 0.8], [29, 1.45], [Infinity, 1.1]],
      genius: [[Infinity, 1.0]],
    },
    nearCapRange: 20, // 上限まで残りこれ未満で伸びが nearCapMul 倍
    nearCapMul: 0.33,
    atCapRainbow: 1, // 上限に達したら、虹のときだけこれだけ伸びる
  },

  // ---- 体調・疲労・やる気・ケガ ----
  condition: {
    levels: ["絶不調", "不調", "普通", "好調", "絶好調"],
    abilityEffect: [-5, -2, 0, 2, 5],
    // 毎週、体調が上がる確率と下がる確率：基本 ± 調子のよさ × sens
    up: 0.22, down: 0.22, sens: 0.25, min: 0.05, max: 0.55,
    fatigueFrom: 70, // 疲労がこれを超えると下がりやすい
    fatigueScale: 80,
  },
  motivation: { start: 60, min: 0, max: 100, drift: 0.1, center: 55, practice: -1, injury: -15 },
  // perGame は仕様では +4 だったが、シーズン中ほぼ毎週休養になったので +2 に（2026-12-03）
  fatigue: { min: 0, max: 100, perGame: 2, warnAt: 70, weeklyRecovery: 6, start: 10 },
  injury: {
    threshold: 50, // 疲労がこれを超えると判定
    base: 0.01,
    perFatigue: 0.001,
    severities: [
      { id: "minor", name: "軽傷", weeks: [1, 2], weight: 60 },
      { id: "moderate", name: "中程度", weeks: [3, 6], weight: 30 },
      { id: "major", name: "重傷", weeks: [8, 16], weight: 10, abilityLoss: [3, 5], abilitiesHit: [1, 2] },
    ],
    // 投手は肩・ひじ。野手より重め（第2弾）
    pitcher: [
      { id: "minor", name: "肩の張り", weeks: [1, 2], weight: 55 },
      { id: "moderate", name: "ひじの炎症", weeks: [3, 8], weight: 33 },
      { id: "major", name: "肩の故障", weeks: [12, 30], weight: 12, abilityLoss: [3, 6], abilitiesHit: [1, 2], keys: ["velocity", "control", "stamina"] },
    ],
  },
  // 海外の最先端クリニックの医師（T-028）：大きなケガのときに確率で新しい治療を勧めてくる
  doctor: {
    minWeeks: 8,         // 大きなケガのしきい値（残り週数がこれ以上で判定）
    offerChance: 0.4,    // 治療を勧めてくる確率
    costRate: 0.1,       // 費用：年俸の10%
    minCost: 500,        // 最低費用：500万円
    costUnit: 10,        // 費用の丸め単位（万円）
    successChance: 0.6,  // 成功率（成功で残りの週が半分・切り上げ）
  },
  // ケガの治し方の選択（T-054）：中程度・重傷のときに治し方を選ぶ
  injuryTreatment: {
    minWeeks: 3,                 // 治し方を選べる最小週数（中程度・重傷）
    rest: {
      rehabExp: { mnt: 3 },      // 休んでいる間、毎週入る経験点（心 +3）
    },
    early: {
      weeksMul: 0.5,             // 残り週数の倍率（切り上げ、最低1週）
      riskWeeks: 8,              // 復帰後、ケガしやすい期間（週）
      riskInjuryMul: 1.8,        // その期間のケガのしやすさ倍率
      oldInjuryChance: {
        moderate: 0.3,           // 中程度で「古傷」が付く確率
        major: 0.5,              // 重傷で「古傷」が付く確率
      },
      returnConditionDelta: -1,  // 復帰した週に調子が1段下がる
    },
    surgery: {
      weeksMul: 1.25,            // 残り週数の倍率（切り上げ）
      costRate: 0.05,            // 費用：年俸の5%
      minCost: 200,              // 最低費用：200万円
      costUnit: 10,              // 費用の丸め単位（万円）
      cureOldInjuryChance: 0.5,  // 古傷を持っているときに消える確率
    },
    context: {
      pennantMaxGb: 3,           // 優勝争い：首位と3ゲーム差以内
      pennantMaxWeeksLeft: 10,   // 優勝争い：公式戦の残り10週以内
      titleRaceTopN: 3,          // タイトル争い：リーグ上位3位以内
    },
  },

  // キャプテン（T-029）：各球団に1人。春季キャンプで指名・継続を見直す
  captain: {
    minAge: 27,              // キャプテン候補の最低年齢
    heroMinTrust: 80,        // 主人公が指名される監督の信頼度
    heroKeepMinTrust: 65,    // 主人公が翌年もキャプテンを続ける信頼度
    heroOfferChance: 0.5,    // 条件を満たした主人公が指名される確率
    offerWeekInPhase: 0,     // 春季キャンプ第1週（week 2）
    trustMul: 1.1,           // 信頼度の増え方（プラスのみ）
    fansMul: 1.1,            // ファン数の増え方（プラスのみ）
    loseStreakThreshold: 5,  // チームがこの連敗数以上になるとやる気が下がりやすい
    loseStreakMotivation: -3,
  },

  // 出会いイベント（T-039）：人物ごとの物語（良い出会い・悪い出会いをプレイごとにシードで決定）
  encounters: {
    maxNewPerYear: 2,        // 1年に始まる新しい出会いの最大数（1〜2人）
    maxActive: 2,            // 同時に進む物語の最大数（2人まで）
    defaultBadChance: 0.25,  // 悪い版になる標準確率（全体で約75%良い・25%悪い）
    clueChanceBad: 0.55,     // 悪い版で怪しさの手がかりが出る確率（出ないこともある）
    clueChanceGood: 0.2,     // 良い版でも誤解しやすいひと言が出る確率
    earlyGainChanceBad: 0.4, // 悪い版でも序盤に小さな得をさせる確率
    goodMissChance: 0.15,    // 良い版でも本番の結果が外れる確率
  },

  // 秘境の特訓と「伝説の練習ノート」（T-031）：オフに年1回まで、山奥の謎の元名選手が地獄の特訓に誘う
  mountainCamp: {
    annualChance: 0.25,       // 1年あたりの発生確率（旧設定：未出会いの人には使わない）
    offerWeeks: 2,            // オフ3週のうち判定する週数（年越しの最終週を除く2週）
    meetPhases: ["exhibition", "seasonFirst", "interleague", "allStar", "seasonSecond"], // オープン戦〜公式戦後半（28週）
    meetAnnualChance: 0.5,    // 1シーズンで約50%出会う目安
    meetChance: 0.0245,       // 週ごとの出会い確率（28週で約50.1%）
    chatChance: 0.11,         // 出会った後、同じシーズン中に仲良くなる週確率
    maxChats: 2,              // 仲良くなる会話の最大回数（0〜2回）
    repeatChance: 0.35,       // 翌年以降、その年に仲良くなる会話がなかったときのオフ誘い確率
    regardBonusPerPoint: 0.01, // 見込み1点につき成功率 +1%
    regardMaxBonus: 0.06,     // 見込みによる成功率アップの上限（+6%）
    baseSuccessChance: 0.45,  // 通常時の成功率（45%）
    noteSuccessChance: 0.95,  // 伝説の練習ノート使用時の成功率（95%）
    abilityChance: 0.6,       // 成功時に能力UPになる割合（残りは特殊能力 40%）
    abilityGain: [12, 20],    // 成功時の能力上昇幅（伸びしろ上限超え可・能力最大値100は超えない）
    superSkillChance: 0.35,   // 特殊能力成功時に上位型（金特級）を優先して選ぶ割合
    failInjuryChance: 0.5,    // 失敗時にケガになる割合（残りは能力ダウン 50%）
    failInjuryWeeks: [3, 6],  // 失敗時のケガ週数（3〜6週）
    failAbilityLoss: [3, 5],  // 失敗時の能力ダウン幅（3〜5）
    winterGreatScore: 11,     // ウインターリーグ「大活躍」のしきい値（伝説の練習ノート獲得）
    reelDurationMs: 2400,     // 結果リールの回転時間（2〜3秒）
  },

  // 日本代表と国際大会（T-032）：4年に1度、2年目以降の3月（オープン戦第2週）に開催
  intl: {
    firstYear: 2,             // 初回開催年（2年目、以後4年ごと）
    interval: 4,              // 開催間隔（年）
    phaseId: "exhibition",    // 開催時期（オープン戦）
    weekInPhase: 1,           // その時期の2週目（週番号7＝3月第2週）
    roster: { total: 28, pitchers: 13, fielders: 15, minCatchers: 3, minPerPos: 1 },
    select: {
      titleBonus: 22,         // 前年のタイトル（1つごと）
      mvpBonus: 35,           // 前年のMVP
      bestNineBonus: 15,      // ベストナイン・最優秀投手賞・守備の名手賞
      abilityWeight: 1.0,     // 能力評価の重み
      prevStatWeight: 0.25,   // 前年活躍度（valueScore）の重み
      activeBonus: 8,         // 一軍所属ボーナス
      ikuseiPenalty: -40,     // 育成選手のペナルティ
    },
    japan: { id: "jp", name: "日本代表", short: "日本", color: "#1b365d", ink: "#ffffff", letter: "J" },
    // 対戦相手は完全オリジナルの架空の国
    nations: [
      { id: "astria", name: "アストリア代表", short: "アストリア", color: "#b91c1c", ink: "#ffffff", letter: "A", tier: "knockout", levelBonus: 12 },
      { id: "solaria", name: "ソラリア代表", short: "ソラリア", color: "#d97706", ink: "#ffffff", letter: "S", tier: "knockout", levelBonus: 10 },
      { id: "marinia", name: "マリニア代表", short: "マリニア", color: "#7c3aed", ink: "#ffffff", letter: "M", tier: "group", levelBonus: 8 },
      { id: "verdia", name: "ヴェルディア代表", short: "ヴェルディア", color: "#15803d", ink: "#ffffff", letter: "V", tier: "group", levelBonus: 7 },
      { id: "nordia", name: "ノルディア代表", short: "ノルディア", color: "#1d4ed8", ink: "#ffffff", letter: "N", tier: "group", levelBonus: 6 },
      { id: "coralia", name: "コラリア代表", short: "コラリア", color: "#0e7490", ink: "#ffffff", letter: "C", tier: "group", levelBonus: 4 },
    ],
    foreignNames: {
      given: ["レオ", "カイ", "ルカ", "ミロ", "テオ", "ノア", "リオン", "エリオ", "セバス", "ユリウス", "カイル", "レノ", "トマス", "ダンテ", "マルク", "ヴィクト", "ジノ", "ラウル", "ロメオ", "アベル", "シオン", "レイ", "イアン", "ニコ"],
      family: ["ヴァルデ", "ロッシオ", "コルテ", "ソラノ", "ベルナ", "モンテ", "カステ", "アルヴェ", "フォスタ", "ランディ", "モレナ", "サルト", "クレモ", "ドナート", "ガレノ", "ペリニ", "バルディ", "ナヴァロ", "シルヴァ", "リヴェラ", "フェリオ", "クラウス", "ベネット", "マーロウ"],
    },
    groupGames: 3,
    knockoutMaxInnings: 15,
    rewards: {
      selected: { fans: 12000, motivation: 10, contractScore: 4 },
      active: { fans: 10000, motivation: 6, contractScore: 4 },
      champion: { fans: 25000, motivation: 12, contractScore: 6 },
      runnerUp: { fans: 10000, motivation: 4, contractScore: 2 },
      semi: { fans: 4000, motivation: 2, contractScore: 1 },
    },
    activeThreshold: {
      batterHits: 4,
      batterHr: 1,
      batterRbi: 3,
      batterOps: 0.9,
      batterMinPA: 6,
      pitcherOuts: 9,
      pitcherMaxEra: 2.5,
      pitcherWinOrSave: 1,
    },
  },

  // ---- 主人公の作成 ----
  hero: {
    // 背番号の範囲（ドラフト区分ごと）。育成は3桁、支配下登録されると registeredNumbers から
    numbers: { hs1: [1, 30], col1: [1, 30], corpHigh: [1, 30], hsLow: [31, 69], colLow: [31, 69], ikusei: [100, 139] },
    registeredNumbers: [40, 69],
    abilitySd: 4, // 初期能力のばらつき
    typePotentialBonus: 3, // タイプで選んだ能力の伸びしろ
    // 大器：区分に関係なく同じ確率で、素質が飛び抜ける。遅く入団した大器は、伸びる期間が短い分だけ伸びが速い（18歳から1歳ごとに +lateBoost 倍）
    star: { chance: 0.03, talent: [93, 99], lateBoost: 0.12 },
    potentialSpread: 10, // 伸びしろは「素質」（区分の幅から1つ選ぶ）を中心に、能力ごとに ±この幅でばらつく
    potentialMinRoom: 5, // 伸びしろは初期能力より最低これだけ上
    // 得意・苦手（特化型を作るため。精神は対象外）
    forte: {
      maxStrong: 2,            // 得意の最大選択数（0〜2個）
      maxWeak: 2,              // 苦手の最大選択数（0〜2個）
      excludeKeys: ["mental"], // 選べない能力（精神は対象外）
      strongPot: 10,           // 得意の伸びしろ加算（基本）
      weakPot: -15,            // 苦手の伸びしろ加算
      weakBonusPerWeak: 5,     // 苦手1つごとに得意の伸びしろへさらに加算（苦手2つで+20）
      strongGrowthMul: 1.3,    // 得意の練習・イベントの伸び倍率
      weakGrowthMul: 0.6,      // 苦手の練習・イベントの伸び倍率
      strongStart: 3,          // 得意の初期能力加算
      weakStart: -8,           // 苦手の初期能力加算
    },
    // 二刀流の打診と初期能力（T-048）
    twoWay: {
      offerPhase: "fallCamp",
      offerWeekInPhase: 0,
      minYear: 2,           // 入団2年目以降
      maxAge: 30,           // 30歳以下
      minAvg: 75,           // 今の役割の能力の平均
      minTrust: "starter",  // 監督の信頼（スタメン以上）
      initBase: 40,         // もう片方の初期能力の基本値
      carryMul: 0.6,        // 野手→投手は肩力×これ、投手→野手は球速×これ
      carryMin: 30,         // 引き継ぎ能力の下限
      carryMax: 60,         // 引き継ぎ能力の上限
      pitcherFieldPos: "外野手", // 投手→野手の守備位置（外野）
      startAvg: 60,         // 野手→二刀流で先発ローテに入る投手4能力の平均
      reliefAvg: 50,        // 野手→二刀流で中継ぎ（週に1回まで）に入る投手4能力の平均
      batAvg: 60,           // 投手→二刀流で打順（DHまたは外野）に入る野手5能力の平均
      batStarterAvg: 70,    // 投手→二刀流：野手5能力の平均がこれ以上でスタメン（打順の下位）。未満は代打（ベンチ）
      batCoreAvg: 78,       // 投手→二刀流：これ以上で主力（打順の上位）。投手としての信頼の段階より上にはしない
      reliefGap: 6,         // 野手→二刀流の中継ぎ登板の最小間隔（試合数）
      restAfterStart: 1,    // 先発登板の翌試合は野手出場も休む（試合数）
      pitchFatigueMul: 0.6, // 二刀流で野手出場と登板が同週に重なるときの登板疲労の倍率
    },
  },

  // ---- 監督の信頼度と起用 ----
  // 立場は下から 育成 → 二軍 → 一軍ベンチ → スタメン（下位打線） → 主力（1〜5番）
  statuses: [
    { id: "ikusei", name: "育成" },
    { id: "farm", name: "二軍" },
    { id: "bench", name: "一軍ベンチ" },
    { id: "starter", name: "スタメン" },
    { id: "core", name: "主力" },
  ],
  // 投手の立場の呼び名（id は野手と同じ。先発か中継ぎかで変わる。第2弾）
  pitcherStatusNames: {
    bench: { low: "敗戦処理", high: "中継ぎ" }, // 信頼度 trust.pitch.mopupBelow 未満は敗戦処理
    starter: { sp: "先発ローテ", rp: "勝ちパターン" },
    core: { sp: "エース", rp: "守護神" },
  },
  trust: {
    min: 0,
    max: 100,
    // 入団時の信頼度（ドラフト区分ごと）
    start: { hs1: 30, hsLow: 25, col1: 45, corpHigh: 50, colLow: 30, ikusei: 15 },
    leagueOps: 0.69, // リーグ平均のOPS（sim-league の結果）
    // その週の成績：（OPS − リーグ平均）× perOps × 打席数の重み（fullPA 打席で満額）。二軍は farmMul 倍、
    // 二軍で打てなかったときは farmNegMul 倍（若手が二軍で苦しむのは当たり前なので、あまり下げない）
    perOps: 15, maxPerWeek: 4, minPA: 4, fullPA: 15, farmMul: 0.8, farmNegMul: 0.3,
    ability: 1, // 二軍・一軍ベンチの選手が、同じポジションのスタメンと互角以上なら、練習を見て毎週これだけ上がる
    special: 2, // 特打・特守
    campPractice: 1, // キャンプで練習した週（アピール）
    campRest: -1, // キャンプで休んだ週
    clutch: 2, // チャンスでの一打（7回以降、2点差以内で打点のつく安打）
    steal: 0.5, // 盗塁1つごと
    goodDefense: 0.5, // 好守・無失策の活躍
    error: -1, // 失策1つごと
    restStreak: 2, restStreakPenalty: -2, // 休養がこの週数続くと下がる（ケガの休養は除く）
    injury: -5, // ケガをした週
    // 見直しの条件
    toBench: 40, toStarter: 60, toCore: 80,
    benchDown: 30, starterDown: 50,
    recentWeeks: 3, // 好成績・不振を見る直近の週数
    goodOps: 0.05, // 好成績：直近のOPSがリーグ平均＋これ以上
    farmGoodOps: 0.05,
    // 二軍で打ちまくれば、信頼度が足りなくても一軍に呼ばれる（直近 weeks 週・pa 打席以上で OPS がリーグ平均＋ops 以上）。
    // 呼ばれたら信頼度を「すぐ落ちない高さ」（benchDown＋cushion）まで上げる（2026-12-03 テストプレイで「3年一軍に出られない」ため追加）
    farmCallUp: { weeks: 4, pa: 40, ops: 0.1, minTrust: 15, cushion: 5 },
    coreOps: 0.08, // 主力へ：直近のOPSがリーグ平均＋これ以上
    slumpOps: -0.15, // 不振：その週のOPSがリーグ平均＋これ未満（打席 slumpPA 以上）
    slumpPA: 10,
    benchSlumpWeeks: 4, benchSlumpPA: 12, benchSlumpOps: -0.2, // 一軍ベンチの「結果が出ない」
    longSlumpWeeks: 4, longSlumpOps: -0.1, // 主力の長い不振
    abilityMargin: 2, // 「同じポジションのスタメンと互角」の許し幅
    seriousInjuryWeeks: 3, // これ以上のケガは登録抹消（二軍へ）
    // 投手（第2弾）。成績は「9回あたりの失点」（RA9）で見る。リーグ平均の RA9 は sim-league の結果
    pitch: {
      leagueRA9: 3.9,
      perRun: 1.2, fullOuts: 15, minOuts: 3, // （リーグ平均 − RA9）× perRun × アウト数の重み（fullOuts で満額）
      win: 1, loss: -0.5, save: 1.5, hold: 1, blown: -2,
      farmGoodRA9: -0.5, // 二軍で好成績：直近の RA9 がリーグ平均＋これ以下（アウト9以上）
      farmCallUp: { weeks: 4, outs: 24, ra9: -1.2, minTrust: 15, cushion: 5 },
      benchSlump: { weeks: 4, outs: 9, ra9: 2.5 }, // 中継ぎの「結果が出ない」→ 二軍
      weekSlump: { spOuts: 9, rpOuts: 3, ra9: 3 }, // その週の不振（2週続くと降格）
      coreRA9: -1.0, coreOuts: { sp: 30, rp: 8 }, // エース・守護神へ：直近の RA9 がリーグ平均＋これ以下
      longSlump: { weeks: 4, outs: { sp: 30, rp: 8 }, ra9: 1.5 },
      mopupBelow: 45, // 信頼度がこれ未満の一軍の中継ぎは「敗戦処理」
      spStamina: 55, // 先発に回るスタミナ（希望が通れば spWishStamina から）
      spWishStamina: 45, wishTrust: 55,
      setupRank: 3, // 勝ちパターン：チームの中継ぎで力が3番目以内なら互角
    },
  },
  bench: { pinchChance: 0.35, pinchFromInning: 7 }, // 一軍ベンチの代打：1試合で出番がある確率
  ikusei: { deadlinePhase: "seasonSecond", deadlineWeekInPhase: 3, minOverall: 50, minTrust: 0, farmOps: 0, releaseYears: 3, minSalary: 300, maxSalary: 450 }, // 育成のうちは年俸450万まで（支配下登録で最低500万に）
  minSalary: 500, // 支配下の最低年俸（万円）
  // お金（万円）：年俸は月割りで毎月入る。寮費は毎月、用具代は年のはじめに
  money: { dormPerMonth: 5, equipmentPerYear: 30 },

  // ---- 生活とお金（第2弾 2d。2026-12-04 「お金の使い道がない」ため第3弾から前倒し）。金額は万円 ----
  // 野球に効く使い道は「選んだら少し得をする」くらい。全部そろえても通算成績が1割増えない程度にする
  life: {
    // ファン数：一軍の試合に出るたび perGame、二軍は perFarmGame。年の終わりに評価点 × perScore。
    // 増え方はイメージで変わる（× (0.5 + イメージ ÷ 120)。イメージ60で1倍）
    fans: { start: 3000, startIkusei: 300, perGame: 30, perFarmGame: 3, perScore: 300, milestones: [10000, 50000, 100000, 300000, 1000000] },
    image: { start: 60, min: 0, max: 100 },
    // 契約更改の評価点に「人気」を足す：ファン10万人あたり perLakh 点、最大 max 点
    contractFans: { perLakh: 4, max: 8 },
    // 住まい：rent は月の家賃、price は買う家の値段（月の出費なし）。move は引っ越しの費用（家賃の3か月分）
    //   rest：休養で取れる疲れの上乗せ（割合）、play：遊びのやる気の上乗せ、keepMotivation：やる気が下がりにくい
    homes: [
      { id: "dorm", name: "球団の寮", rent: 5, rest: 0, play: 0, intro: "球団施設に近く、若手が野球に集中できる定番の住まい。" },
      { id: "mansion", name: "マンション", rent: 30, move: 90, rest: 0.15, play: 3, intro: "静かな一人暮らしの部屋。移動のしやすさと休養のバランスが良好。" },
      { id: "luxury", name: "高級マンション", rent: 120, move: 360, rest: 0.25, play: 5, keepMotivation: true, intro: "眺めのいい広々空間。心身をしっかり整えたい選手に人気です。" },
      { id: "house1", name: "一戸建て", price: 10000, rest: 0.3, play: 5, keepMotivation: true, fans: 5000, intro: "ゆとりある間取りのマイホーム。家族ができても安心の広さです。" },
      { id: "house2", name: "豪邸", price: 30000, rest: 0.3, play: 6, keepMotivation: true, fans: 15000, intro: "専用トレーニングスペースも作れる、球界の主力にふさわしい一邸。" },
      { id: "house3", name: "大豪邸", price: 80000, rest: 0.3, play: 8, keepMotivation: true, fans: 40000, intro: "広大な敷地に充実の設備。トップスターの証ともいえる住まい。" },
    ],
    sellRate: 0.6, // 買った家を手放すと、値段のこれだけ戻る
    // 専属スタッフ：年の初めに1年分（途中で雇うと残りの週の分）。お金が足りないと契約が切れる
    staff: [
      { id: "nutrition", name: "栄養士", perYear: 600, injuryMul: 0.8 },
      { id: "trainer", name: "専属トレーナー", perYear: 1500, growthMul: 1.05, declineMul: 0.8 },
      { id: "therapist", name: "専属の治療師", perYear: 1000, healMul: 0.75, recovery: 3 },
    ],
    // 特注の道具：1つ price、その年の終わりまで。1つごとに luckEach、3つそろうと setBonus を当たりやすさに足す
    gear: {
      price: 300, luckEach: 0.03, setBonus: 0.04,
      items: { f: [["bat", "特注バット"], ["glove", "特注グラブ"], ["spikes", "特注スパイク"]], p: [["glove", "特注グラブ"], ["spikes", "特注スパイク"], ["shirt", "特注アンダーシャツ"]] },
    },
    // 車：買ったときにファンとやる気。遊びのやる気は持っている中でいちばん良い車の play。attention は週刊誌の目（L4 で使う）
    cars: [
      { id: "compact", name: "国産車", price: 300, fans: 500, motivation: 8, play: 2, attention: 0 },
      { id: "sedan", name: "高級車", price: 1500, fans: 3000, motivation: 12, play: 4, attention: 1 },
      { id: "super", name: "スーパーカー", price: 5000, fans: 10000, motivation: 18, play: 6, attention: 3 },
    ],
    keepMotivationMul: 0.5, // やる気が高いときに下がる速さ（keepMotivation の住まい）
    // ---- L2 オフの自主トレの行き先（秋季キャンプの終わりに選べるようになり、年が明けた自主トレの2週に効く） ----
    //   growthMul：自主トレの練習の伸び、injuryMul：ケガのしやすさ、keyGain：選んだ能力が自主トレの終わりに伸びる
    //   star：リーグの大物から声がかかった年だけ。lessonChance で先輩の指導と同じ「教え」（能力か特殊能力）
    camp: {
      openPhase: "fallCamp", openWeekInPhase: -1, // この週の終わりに選べるようになる
      places: [
        { id: "home", name: "地元で自主トレ", price: 0, growthMul: 1 },
        { id: "island", name: "暖かい島で合宿", price: 300, growthMul: 1.15, injuryMul: 0.8 },
        { id: "abroad", name: "海外の最新施設", price: 1500, growthMul: 1.3, keyGain: [2, 3] },
        { id: "star", name: "大物と合同自主トレ", price: 800, growthMul: 1.15, star: true, lessonChance: 0.6, motivation: 10 },
      ],
      invite: { minTrust: 60, minScore: 40, minAge: 27 }, // 信頼度か評価点のどちらかで声がかかる。大物は27歳以上
    },
    // ---- L2 寄付と野球教室・社会貢献賞 ----
    donate: [
      { amount: 100, fans: 300, image: 1 },
      { amount: 1000, fans: 2000, image: 4 },
      { amount: 10000, fans: 12000, image: 10 },
    ],
    clinic: { fans: 200, image: 1 }, // 野球教室1回
    // 社会貢献賞：その年の寄付 ÷ perPoint ＋ 野球教室の回数 が need 以上
    socialAward: { perPoint: 1000, need: 5, fans: 5000, image: 5 },
    // ---- L3 交際・結婚・家族（イベント中心で軽め。文章はすべて本作オリジナル） ----
    love: {
      meetChance: 0.035, // 相手がいない週ごとの出会いの確率（年に1〜2回）
      meetMinAge: 19,
      // 出会いの相手：kind は出会い方、likes はデートで喜ぶ行き先
      kinds: [
        { id: "announcer", name: "取材に来たアナウンサー", text: "取材に来たアナウンサーの{name}さんと、話がはずんだ" },
        { id: "childhood", name: "地元の幼なじみ", text: "帰省したとき、幼なじみの{name}さんと久しぶりに会った" },
        { id: "shop", name: "行きつけの店の人", text: "行きつけの定食屋で働く{name}さんと、顔なじみになった" },
        { id: "fan", name: "球場で出会った人", text: "球場の外でサインを頼まれた{name}さんと、連絡先を交換した" },
        { id: "friend", name: "友人の紹介", text: "友人の紹介で、{name}さんと食事をすることになった" },
      ],
      traits: [
        { id: "gourmet", name: "食べることが好き", likes: "meal", likePool: ["meal", "cafe"] },
        { id: "active", name: "体を動かすのが好き", likes: "park", likePool: ["park", "walk", "aquarium"] },
        { id: "travel", name: "旅が好き", likes: "trip", likePool: ["trip", "onsen", "movie"] },
      ],
      // デートの行き先。aff は親密度の上がり方、相手の好きな行き先なら likeMul 倍、苦手なら dislikeAff
      dates: [
        { id: "cafe", name: "カフェ", cost: [3, 5], aff: 8, unlock: null },
        { id: "meal", name: "食事", cost: [10, 20], aff: 12, unlock: null },
        { id: "walk", name: "公園を散歩", cost: [0, 2], aff: 7, unlock: null },
        { id: "movie", name: "映画", cost: [5, 8], aff: 11, unlock: { minAffinity: 35, label: "親しくなってから" } },
        { id: "aquarium", name: "水族館", cost: [8, 12], aff: 13, unlock: { minAffinity: 35, label: "親しくなってから" } },
        { id: "park", name: "テーマパーク", cost: [20, 30], aff: 15, unlock: { stage: "dating", label: "交際してから" } },
        { id: "trip", name: "小旅行", cost: [40, 50], aff: 20, unlock: { stage: "dating", label: "交際してから" } },
        { id: "onsen", name: "温泉旅行", cost: [60, 80], aff: 26, unlock: { stage: "dating", minWeeks: 10, label: "交際して10週から" } },
      ],
      likeMul: 2,
      dislikeAff: -5,
      likeBiasWeight: 3,
      dateFatigue: -10, dateMotivation: 8,
      metStart: 20, datingAt: 50, full: 100, // 親密度：会うと20から、50で交際、100でプロポーズできる
      proposeAfterWeeks: 10, // 交際してからこの週数がたつとプロポーズできる
      decayAfter: 4, decay: 4, // デートしない週がこれ以上続くと、毎週これだけ下がる。0 で自然消滅
      rings: [
        { id: "simple", name: "シンプルな指輪", price: 50, bonus: 0 },
        { id: "nice", name: "ブランドの指輪", price: 300, bonus: 0.1 },
        { id: "grand", name: "特注の大きな指輪", price: 1000, bonus: 0.15 },
      ],
      proposeBase: 0.65, failAffinity: -30, // うまくいく確率 = base + 指輪の bonus（親密度が満タンのとき）
      weddings: [
        { id: "small", name: "身内だけの式", price: 300, fans: 1000, image: 2 },
        { id: "normal", name: "ふつうの披露宴", price: 1500, fans: 5000, image: 2 },
        { id: "grand", name: "豪華な披露宴", price: 10000, fans: 20000, image: 3 },
      ],
    },
    family: {
      livingPerMonth: 30, perChildMonth: 10, // 家族の生活費（月）
      restBonus: 0.1, keepMotivationMul: 0.75, // 休養 +10%、やる気が下がりにくい（住まいとかけ合わせ）
      childChance: 0.02, childGapWeeks: 40, maxChildren: 3, childMotivation: 15, childFans: 1000,
      childGiftWeeks: 4, childGiftMinAge: 1,
      bigStageMotivation: 8, // ポストシーズン・オールスターの週に家族が見に来る
      smallEventChance: 0.03, smallEventMotivation: 5,
    },
    // ---- L4 ギャンブル（競馬・競艇。ゲームの中だけの架空のレース） ----
    //   払い戻しは平均75%（長く続けると必ず損をする）。addict は「のめりこみ」（隠し、0〜100）のたまり方
    gamble: {
      bets: [
        { amount: 10, addict: 6 },
        { amount: 100, addict: 10 },
        { amount: 1000, addict: 15 },
      ],
      odds: [[0, 0.769], [2, 0.15], [4, 0.06], [10, 0.021]], // [倍率, 確率]。平均 0.75
      bigWin: 10, // この倍率以上は「大当たり」
      motivation: 6, winMotivation: 6, fatigue: -5,
      addictDecay: 3, // 行かない週に抜ける分
    },
    // ---- L4 スキャンダル：週刊誌の目（のめりこみ・夜遊び・高い車・人気）から、毎週の確率で記者の連絡が来る ----
    scandal: {
      // 週の確率 = (のめりこみ × addictW ＋ 夜遊び × nightW ＋ 車の目立ち × carW ＋ ファン10万人ごと fanW − free) ÷ div（free 以下なら0）
      addictW: 1, nightW: 10, carW: 4, fanW: 2, free: 20, div: 700, maxChance: 0.25,
      nightDecay: 0.7, // 遊び（夜遊び）の積み重ねは毎週この割合に減る
      cooldown: 8, // 記者の連絡のあと、この週数はこない
      // 中身。hit は記事になったときの下がり方（イメージ・ファンの割合・信頼度・やる気）。いちばん目立つ原因で決まる
      kinds: {
        gamble: { title: "ギャンブル通い", text: "競馬場・競艇場に通いつめる姿を、週刊誌に撮られた", image: -12, fansRate: -0.06, trust: -6, motivation: -10 },
        night: { title: "深夜の夜遊び", text: "連日の夜遊びを、週刊誌に撮られた", image: -8, fansRate: -0.04, trust: -4, motivation: -8 },
        car: { title: "派手な車での深夜ドライブ", text: "高級車で深夜の街を走り回る姿を、週刊誌に撮られた", image: -6, fansRate: -0.03, trust: -3, motivation: -6 },
      },
      hush: { baseRate: 0.05, stepRate: 0.05, maxRate: 0.2, min: 100, success: 0.8, failMul: 2 }, // もみ消し：年俸 × 率（もみ消すたびに上がる）
      apology: { fineRate: 0.02, fineMin: 100, mul: 1 }, // 謝る：罰金（年俸 × 率）。のめりこみ・夜遊びは0に
      ignore: { escape: 0.5, mul: 1.5 }, // 知らんぷり：半分くらいで記事にならない。なったら1.5倍
      marriedMotivation: -10, // 結婚していると家でも気まずい
      lowImage: 40, lowImageTrust: -0.5, imageRecover: 0.1, // イメージが低いと毎週信頼度が下がる。イメージは60へ少しずつ戻る
    },
  },

  // ---- 監督からの課題（第2弾 2e E2）：公式戦の前半・後半のはじめに出て、終わりに判定 ----
  //   課題の数値は能力から決める（その能力なら「がんばれば届く」くらい）。打率は minPA 打席以上で判定
  goals: {
    // 一軍（スタメン・主力）：タイプの能力に合わせて1つ。half は半シーズン（約70試合）の目安
    avg: { base: 0.225, perPoint: 0.0022, step: 0.005, min: 0.230, max: 0.320, minPA: 120 }, // 打率 = base + (ミート − 50) × perPoint
    hr: { base: 5, perPoint: 0.32, min: 4, max: 25 }, // 本塁打 = base + (パワー − 50) × perPoint
    sb: { base: 2, perPoint: 0.35, min: 3, max: 25 }, // 盗塁 = base + (走力 − 50) × perPoint
    rbi: { base: 19, perPoint: 0.7, min: 15, max: 50 }, // 打点 = base + (能力の平均 − 50) × perPoint（守備型）
    benchHits: { base: 3, perPoint: 0.2, min: 3, max: 15 }, // 一軍ベンチ：一軍で安打
    farmAvg: { base: 0.240, perPoint: 0.002, step: 0.005, min: 0.235, max: 0.320, minPA: 80 }, // 二軍・育成：二軍で打率
    // 投手（一軍）
    era: { base: 4.6, perPoint: -0.04, step: 0.1, min: 2.2, max: 4.5, minOut: 120 }, // 防御率 = base + (能力の平均 − 50) × perPoint（以下）
    relief: { games: 18 }, // 中継ぎ：登板
    farmEra: { base: 4.6, perPoint: -0.04, step: 0.1, min: 2.5, max: 4.5, minOut: 60 },
    reward: { trust: 8, salaryRate: 0.03, minMoney: 100, motivation: 10 }, // 達成：信頼度・賞金（年俸 × 率）・やる気
    fail: { trust: -3, motivation: -5 },
    contract: 3, // 契約更改の評価点（達成1つごと）
  },

  // ---- ライバル（第2弾 2b）：同じ世代の架空のスター2人。対決の相手（主人公と逆の役割）とタイトル争いの相手（同じ役割） ----
  rivals: {
    potential: [80, 92], // 伸びしろの中心
    levelPlus: 6, // 最初の能力 = 主人公の能力の平均 + これ（少し先を行く）
    typeWeights: [35, 50, 10, 5], // 成長の型（早熟・普通・晩成・天才）
    minStamina: 62, // 対決の相手が投手なら、先発ローテに入れるだけのスタミナ
    duelRest: 5, // 対決の相手の投手は、前の先発から○日あいていれば、主人公の球団との試合で先発することがある（足りない日はほかの試合でも投げない）
    duelStart: 0.45, // そのときに先発する確率（主人公の球団とは年に25試合。全部だと多すぎる）
    // 対決の結果（1打席ごと）。週の終わりにまとめて効く
    win: { motivation: 3, gauge: 4 }, // 野手：安打・四球／投手：アウト
    bigWin: { motivation: 6, gauge: 10 }, // 野手：本塁打／投手：三振
    maxPerWeek: { motivation: 12, gauge: 20 },
    kStreak: 3, // ライバルに○打席連続三振で新聞
    injury: { chance: 0.004, weeks: [2, 8] }, // 公式戦の週に一軍のライバルがケガをする確率
    racePhase: "seasonSecond", raceWeekInPhase: -3, // タイトル争いの最終盤の知らせ（後半戦の残り3週）
  },

  // ---- 迷うできごと（第2弾 2e E3）：損得が両方ある選択。年に3〜4回。答えないまま週を越すと「無難なほう」 ----
  dilemmas: {
    chance: 0.25, // 毎週、出る確率（出せる種類があるとき）
    cooldown: 4, // 出たあと、次まであける週
    weights: { hideInjury: 3, trade: 4, advice: 2, interview: 1, junior: 2, cm: 2 }, // 出せる種類が重なったときの出やすさ
    hideInjury: { fatigue: 55, injureChance: 0.35, trust: 3, motivation: 5, honestFatigue: -20, honestTrust: -2 }, // ケガを隠して出るか
    trade: { maxTrust: 55, stuckYears: 3, minAge: 22, minYears: 1, phases: ["seasonFirst", "interleague"], newTrust: 55, motivation: 10, stayTrust: 3, everyYears: 2 }, // トレードの打診（公式戦の前半まで）
    advice: { goodChance: 0.6, good: 3, potUp: 2, bad: -2, coachTrust: 3, mentorAffinity: 25, mentorMental: 1 }, // コーチと先輩の意見が割れた（キャンプ）
    interview: { minFans: 5000, fansRate: 0.08, fansMin: 2000, image: 3, motivation: 3, practice: 0.8, practiceTrust: 1 }, // 密着取材か練習か
    junior: { minAge: 28, motivation: 6, trust: 2, image: 2, fatigue: 8, practice: 0.8 }, // 若手の面倒を見るか
    cm: { minFans: 30000, rate: 0.08, min: 300, riskChance: 0.25, riskImage: -6, riskTrust: -3, declineImage: 2 }, // 派手なCMに出るか
  },

  // ---- 契約更改（12月のオフ） ----
  contract: {
    phase: "offseason", weekInPhase: 0, // この週から交渉できる（最後の週までに決まらなければ、その場でサイン）
    // 評価点（0〜100）
    score: {
      gamesWeight: 40, // 一軍の出場試合 ÷ 143 × これ
      opsBase: 0.65, opsMul: 150, opsFullPA: 300, // （OPS − opsBase）× opsMul。打席が opsFullPA 未満なら打席数に比例して効かせる
      title: 15, mvp: 20, rookie: 20, allStar: 5, bestNine: 12, goldGlove: 12, // ベストナイン・守備の名手は 10・8 → 12（2026-12-03 とった実感が薄かった）
      trustMul: 0.1,
      social: 3, // 社会貢献賞（第2弾 L2）
      // 二軍の成績も評価に入れる（一軍の出場が少ないほど重く。一軍 farmUntilGames 試合で効かなくなる）
      // 2026-12-03 提示額の決め方を変えたとき、二軍だけで大きく上がりすぎないよう 15・80 → 8・50 に
      farmGamesWeight: 8, farmGames: 110, farmOpsBase: 0.65, farmOpsMul: 50, farmUntilGames: 60,
      // 投手（第2弾 N5。spec-phase2.md の式）。先発か中継ぎかは、登板の半分以上が先発かで決める
      //   先発：投球回 ÷ 180 × 40 ＋（3.50 − 防御率）× 8 ＋ 勝ち × 1
      //   中継ぎ：登板 ÷ 60 × 30 ＋（3.50 − 防御率）× 8 ＋ セーブ × 0.6 ＋ ホールド × 0.4
      //   防御率の分は、投球回が eraFullIP（先発）・eraFullIPRelief（中継ぎ）に届くまで比例して効かせる
      pitch: {
        spIP: 180, spWeight: 40, eraBase: 3.5, eraMul: 8, win: 1, eraFullIP: 100,
        rpApps: 60, rpWeight: 30, save: 0.6, hold: 0.4, eraFullIPRelief: 40,
        farmApps: 25, farmAppsWeight: 8, farmEraBase: 4.0, farmEraMul: 3, farmEraFullIP: 40, farmUntilApps: 20,
      },
    },
    // 提示額：評価点から「評価に見合う年俸（目安）」を出し、今の年俸からそこへ近づける。
    //   目安は [評価点, 万円] の表を、金額の比で滑らかにつないだもの（二軍で並 ≈ 700万、一軍半分 ≈ 2,500万、レギュラー ≈ 1億、MVP級 ≈ 5億）
    //   上がるときは差の upShare、下がるときは差の downShare だけ動く（1年の活躍で一気に上がり、1年の不振では下がりきらない）
    // 以前は「増減率 =（評価点 − 30）÷ 100」で、年俸が低い若手は活躍しても数%しか上がらなかった（2026-12-03 遊んでもらった感想）
    value: [[0, 300], [15, 900], [30, 2400], [55, 8000], [75, 18000], [90, 35000], [100, 50000]],
    upShare: 0.5, downShare: 0.35,
    minRate: -0.25, maxRate: 6.0, // 1年で下がるのは最大25%、上がるのは最大7倍（2026-12-03 3倍だと全試合出場・守備の名手の捕手が1,280万→3,840万止まりだった）
    beyondPer: 600, // 評価点100を超えた分は、1点ごとに目安が600万円上がる（年俸の上限はなし。2026-12-04 5億の上限を撤廃）
    ask: {
      base: 0.2,
      gapMul: 1.5,
      chanceMin: 0.05,
      chanceMax: 0.9,
      overChance: 0.05,
      minExtra: 0.05,
      gapShare: 0.5,
      failTrust: -5,
      failTrustChance: 0.5,
    },
    holdMax: 2,
    hold: {
      close: [0.4, 0.3],
      pressChance: [0.3, 0.6],
      pressImage: [-3, -5],
      pressTrust: [-2, -4],
      lowRatio: 0.7,
      overChance: 0.6,
    },
    multi: { 2: 0.95, 3: 0.9, minScore: 30 },
    bigOffer: 10000, // 1億円以上で大型契約の演出
    megaOffer: 30000, // 3億円以上で超大型契約の演出
  },

  // ---- 特殊能力（名前はすべて本作オリジナル） ----
  // kind：grade（A〜G の段階。D が普通で効果なし）/ plus（持っていれば得）/ minus（持っていると損）/ super（plus の強い版）
  // practice：きっかけがたまる練習（伸ばす能力）。base：上位型の元になる能力
  // 効果の数字は「段階1つあたり」（grade）か「持っているとき」（それ以外）
  skills: {
    defs: [
      { id: "clutch", name: "勝負どころ", kind: "grade", desc: "得点圏に走者がいると打てる", practice: ["contact", "mental"], effect: { contact: 1.5, power: 1 } },
      { id: "vsLefty", name: "左腕対策", kind: "grade", desc: "左投手に強い", practice: ["contact"], effect: { contact: 1.5 } },
      { id: "stealing", name: "盗塁センス", kind: "grade", desc: "盗塁を試みやすく、成功しやすい", practice: ["speed"], effect: { attempt: 0.12, success: 0.025 } },
      { id: "running", name: "走塁判断", kind: "grade", desc: "ヒットで次の塁を狙える", practice: ["speed"], effect: { extraBase: 0.035 } },
      { id: "throwing", name: "送球の精度", kind: "grade", desc: "失策が少ない", practice: ["fielding", "arm"], effect: { error: -0.08 } },
      { id: "durable", name: "体の強さ", kind: "grade", role: "both", desc: "ケガをしにくい", practice: ["power", "arm", "stamina"], effect: { injury: -0.12 } },
      { id: "recovery", name: "疲れの抜け", kind: "grade", role: "both", desc: "疲れが抜けやすい", practice: ["mental", "stamina"], effect: { recovery: 1.2 } },
      { id: "slugger", name: "長打の才", kind: "plus", desc: "打球が伸び、本塁打が出やすい", practice: ["power"], effect: { hrMul: 1.1 } },
      { id: "spray", name: "ミート巧者", kind: "plus", desc: "芯でとらえ、安打が出やすい", practice: ["contact"], effect: { hitMul: 1.025 } },
      { id: "eye", name: "見極め上手", kind: "plus", desc: "四球を選びやすい", practice: ["contact", "mental"], effect: { bbMul: 1.15 } },
      { id: "tough", name: "しぶとさ", kind: "plus", desc: "三振しにくい", practice: ["contact"], effect: { kMul: 0.94 } },
      { id: "leadoff", name: "先頭打者の鑑", kind: "plus", desc: "回の先頭打者のときに打てる", practice: ["contact", "speed"], effect: { contact: 5 } },
      { id: "legs", name: "足で稼ぐ", kind: "plus", desc: "足が速いと内野安打が増える", practice: ["speed"], effect: { hitMul: 1.03, minSpeed: 70 } },
      { id: "sunshine", name: "チームの太陽", kind: "plus", role: "both", desc: "明るさで監督の信頼を得る", practice: ["mental"], effect: { trust: 0.5 } },
      { id: "whiffs", name: "三振グセ", kind: "minus", desc: "三振しやすい", practice: ["contact"], effect: { kMul: 1.1 } },
      { id: "butter", name: "ポロリ癖", kind: "minus", desc: "失策しやすい", practice: ["fielding"], effect: { errorMul: 1.4 } },
      { id: "oldInjury", name: "古傷", kind: "minus", desc: "ケガをしやすい", practice: ["power"], effect: { injuryMul: 1.4 } },
      { id: "timid", name: "小心者", kind: "minus", desc: "得点圏で力が出ない", practice: ["mental"], effect: { contact: -4 } },
      { id: "showman", name: "千両役者", kind: "super", base: "clutch", desc: "得点圏でめっぽう強い（勝負どころの上）", practice: ["contact", "mental"], effect: { contact: 6, power: 4 } },
      { id: "cannon", name: "豪快弾", kind: "super", base: "slugger", desc: "とてつもない本塁打を打つ（長打の才の上）", practice: ["power"], effect: { hrMul: 1.16 } },
      // 投手（第2弾 N5）。role: "p"。pitcher は投手の力（pitchingRating）に足す分
      { id: "pPinch", name: "ピンチの粘り", kind: "grade", role: "p", desc: "得点圏に走者がいると力を発揮する", practice: ["mental", "control"], effect: { pitcher: 1.5 } },
      { id: "vsLeftyP", name: "左打者封じ", kind: "grade", role: "p", desc: "左打者に強い", practice: ["control", "breaking"], effect: { pitcher: 1.5 } },
      { id: "grit", name: "打たれ強さ", kind: "grade", role: "p", desc: "走者を背負っても崩れない", practice: ["mental", "stamina"], effect: { pitcher: 1 } },
      { id: "bite", name: "球のキレ", kind: "grade", role: "p", desc: "変化球で空振りを取れる", practice: ["breaking"], effect: { kMul: 0.04 } },
      { id: "rise", name: "球の伸び", kind: "grade", role: "p", desc: "直球で空振りを取れ、長打されにくい", practice: ["velocity"], effect: { kMul: 0.04, hrMul: -0.03 } },
      { id: "quick", name: "クイック", kind: "grade", role: "p", desc: "盗塁されにくい", practice: ["control"], effect: { attempt: -0.12, success: -0.025 } },
      { id: "punchout", name: "奪三振", kind: "plus", role: "p", desc: "追い込むと強く、三振を取りやすい", practice: ["velocity", "breaking"], effect: { kMul: 1.06 } },
      { id: "heavy", name: "重い球", kind: "plus", role: "p", desc: "芯で打たれても飛ばされにくい", practice: ["velocity"], effect: { hrMul: 0.88 } },
      { id: "lowZone", name: "低め集中", kind: "plus", role: "p", desc: "低めに集まり、長打と安打が減る", practice: ["control"], effect: { hrMul: 0.94, hitMul: 0.99 } },
      { id: "closeout", name: "逃げ切り", kind: "plus", role: "p", desc: "7回からの終盤に強い", practice: ["mental"], effect: { pitcher: 4, fromInning: 7 } },
      { id: "pickoff", name: "牽制上手", kind: "plus", role: "p", desc: "走者が走りにくい", practice: ["control"], effect: { attemptMul: 0.7 } },
      { id: "gopher", name: "一発病", kind: "minus", role: "p", desc: "本塁打を打たれやすい", practice: ["control"], effect: { hrMul: 1.15 } },
      { id: "wild", name: "四球癖", kind: "minus", role: "p", desc: "四球を出しやすい", practice: ["control"], effect: { bbMul: 1.2 } },
      { id: "slowStart", name: "立ち上がり難", kind: "minus", role: "p", desc: "先発した試合の1回に打たれやすい", practice: ["mental"], effect: { pitcher: -5 } },
      { id: "fade", name: "スタミナ切れ", kind: "minus", role: "p", desc: "18人目の打者から急に球威が落ちる", practice: ["stamina"], effect: { pitcher: -4, fromBatters: 18 } },
      { id: "monsterK", name: "怪物級の奪三振", kind: "super", role: "p", base: "punchout", desc: "三振の山を築く（奪三振の上）", practice: ["velocity", "breaking"], effect: { kMul: 1.12 } },
      { id: "ironArm", name: "鉄腕", kind: "super", role: "p", base: "recovery", desc: "登板の疲れがたまりにくい（疲れの抜けの上）", practice: ["stamina"], effect: { pitchFatigue: 0.7 } },
      // 新規（第2弾 N9：打者30・走者守備捕手10・両方6・投手32）
      { id: "walkoff", name: "幕切れの一打", kind: "plus", desc: "9回裏以降の同点・1点差の打席に強い", practice: ["contact", "mental"], npc: 0.19, effect: { contact: 4, power: 2, fromInning: 9, minLead: -1, maxLead: 0 } },
      { id: "basesFull", name: "満塁で燃える", kind: "plus", desc: "満塁の打席で打てる", practice: ["contact", "mental"], npc: 0.18, effect: { contact: 4, power: 2 } },
      { id: "rollover", name: "引っかけ癖", kind: "minus", desc: "一塁走者がいる凡打で併殺になりやすい", practice: ["contact"], npc: 0.18, effect: { dpMul: 1.4 } },
      { id: "moveRunner", name: "つなぐ打撃", kind: "plus", desc: "二塁走者がいると安打や進塁打が出やすい", practice: ["contact"], npc: 0.16, effect: { hitMul: 1.02, advanceMul: 1.5 } },
      { id: "hotStreak", name: "乗ったら止まらない", kind: "plus", desc: "その試合で安打を打ったあとは打てる", practice: ["contact"], npc: 0.15, effect: { contact: 3 } },
      { id: "tieBreaker", name: "均衡を破る", kind: "plus", desc: "6回以降の同点の打席で打てる", practice: ["contact", "mental"], npc: 0.15, effect: { contact: 3, power: 2, fromInning: 6 } },
      { id: "buntSure", name: "送りの確かさ", kind: "plus", desc: "送りバントが成功しやすい", practice: ["contact"], npc: 0.13, effect: { bunt: 0.08 } },
      { id: "allOut", name: "泥くさい全力", kind: "plus", desc: "全力疾走で安打が増えるがケガもしやすい", practice: ["speed"], npc: 0.11, effect: { hitMul: 1.015, injuryMul: 1.1 } },
      { id: "crowdPlate", name: "ベースに寄る構え", kind: "plus", desc: "内角の球で四球が増えるが当たりにくい", practice: ["mental"], npc: 0.1, effect: { bbMul: 1.3, contact: -2 } },
      { id: "foulAway", name: "ファウルで逃げる", kind: "plus", desc: "三振しにくく、粘って四球を選びやすい", practice: ["contact"], npc: 0.1, effect: { kMul: 0.96, bbMul: 1.05 } },
      { id: "firstLook", name: "初対戦の一振り", kind: "plus", desc: "その試合で投手との初対戦に強い", practice: ["contact"], npc: 0.1, effect: { contact: 2 } },
      { id: "pullPower", name: "懐を運ぶ", kind: "plus", desc: "内角の球で本塁打が出やすい", practice: ["power"], npc: 0.09, effect: { hrMul: 1.08 } },
      { id: "lastDitch", name: "土壇場の強さ", kind: "plus", desc: "2アウトで負けている打席に強い", practice: ["mental"], npc: 0.08, effect: { contact: 3, outs: 2 } },
      { id: "gapHitter", name: "中間を破る", kind: "plus", desc: "安打のうち二塁打が出やすい", practice: ["contact", "power"], npc: 0.07, effect: { doubleMul: 1.15 } },
      { id: "hrChain", name: "本塁打の連鎖", kind: "plus", desc: "その試合で本塁打を打ったあとも狙える", practice: ["power"], npc: 0.07, effect: { hrMul: 1.15 } },
      { id: "insideZone", name: "詰まらないバット", kind: "plus", desc: "内角の球をうまくさばける", practice: ["contact"], npc: 0.07, effect: { contact: 3 } },
      { id: "fastContact", name: "直球に振り遅れない", kind: "plus", desc: "勝負球が直球のときに当てやすい", practice: ["contact"], npc: 0.07, effect: { contact: 2.5 } },
      { id: "smallPower", name: "小兵の本塁打", kind: "plus", desc: "パワーが低めでも本塁打が出やすい", practice: ["power"], npc: 0.06, effect: { hrMul: 1.2, maxPower: 60 } },
      { id: "swingAll", name: "何でも振る", kind: "plus", desc: "四球が減るかわりに三振も減る", practice: ["contact"], npc: 0.04, effect: { bbMul: 0.75, kMul: 0.93 } },
      { id: "liner", name: "低い弾道", kind: "plus", desc: "鋭い打球で安打が増え、併殺になりにくい", practice: ["contact"], npc: 0.04, effect: { hitMul: 1.015, dpMul: 0.7 } },
      { id: "fastPower", name: "直球を引っぱたく", kind: "plus", desc: "勝負球が直球のときに長打力が増す", practice: ["power"], npc: 0.04, effect: { power: 3 } },
      { id: "homeCrowd", name: "歓声が力に", kind: "plus", desc: "本拠地の試合で力を発揮する", practice: ["mental"], npc: 0.03, effect: { contact: 1.5, power: 1 } },
      { id: "breakPower", name: "沈む球をすくう", kind: "plus", desc: "勝負球が変化球のときに長打力が増す", practice: ["power"], npc: 0.03, effect: { power: 3 } },
      { id: "breakContact", name: "曲がる球を待てる", kind: "plus", desc: "勝負球が変化球のときに当てやすい", practice: ["contact"], npc: 0.02, effect: { contact: 2.5 } },
      { id: "outsideZone", name: "外へ逃げる球を拾う", kind: "plus", desc: "外角の球をうまく拾える", practice: ["contact"], npc: 0.02, effect: { contact: 3 } },
      { id: "lowerOrder", name: "下位打線の要", kind: "plus", desc: "6番以降を打つときに力を発揮する", practice: ["contact"], npc: 0.02, effect: { contact: 2, fromOrder: 6 } },
      { id: "pinchHit", name: "代打の一振り", kind: "plus", desc: "代打で出た打席で力を発揮する", practice: ["contact", "mental"], npc: 0.02, effect: { contact: 4, power: 2 } },
      { id: "buntMaster", name: "転がしの極意", kind: "super", base: "buntSure", desc: "送りバントもバント安打も極める（送りの確かさの上）", practice: ["contact"], npc: 0.02, effect: { bunt: 0.15, buntHit: 0.04 } },
      { id: "insurance", name: "点差を広げる", kind: "plus", desc: "7回以降のリードしている打席に強い", practice: ["contact"], npc: 0.01, effect: { contact: 3, power: 1, fromInning: 7 } },
      { id: "charge", name: "バント封じの前進", kind: "plus", desc: "一・三塁を守るとき相手のバントを封じやすい", practice: ["fielding"], npc: 0.01, effect: { bunt: -0.06, buntHit: -0.03 } },
      // 走者・守備・捕手
      { id: "homeJump", name: "三塁からの好スタート", kind: "plus", desc: "犠飛や二塁からの本塁生還を狙いやすい", practice: ["speed"], npc: 0.05, effect: { sacFlyMul: 1.3, extraHome: 0.06 } },
      { id: "laserArm", name: "矢のような返球", kind: "plus", desc: "外野から相手走者の進塁を抑え、刺しやすい", practice: ["arm"], npc: 0.04, effect: { extraBase: -0.04, outRate: 0.05 } },
      { id: "plateGuard", name: "体を張る捕手", kind: "plus", desc: "捕手で本塁を狙う走者をアウトにしやすい", practice: ["fielding"], npc: 0.03, effect: { outRate: 0.06 } },
      { id: "glove", name: "堅実な守り", kind: "plus", desc: "守備に就くとチームの守備力を高める", practice: ["fielding"], npc: 0.03, effect: { def: 2 } },
      { id: "pest", name: "塁上のうるさ型", kind: "plus", desc: "一塁走者でいるあいだ相手投手を揺さぶる", practice: ["speed"], npc: 0.02, effect: { pitcher: -1.5 } },
      { id: "lowBlock", name: "低めを怖がらせない", kind: "plus", desc: "捕手で三塁走者がいるとき投手を支える", practice: ["fielding"], npc: 0.01, effect: { pitcher: 1.5 } },
      { id: "framing", name: "捕球の見せ方", kind: "plus", desc: "捕手で投手の四球を減らし三振を増やす", practice: ["fielding"], npc: 0.01, effect: { bbMul: 0.95, kMul: 1.02 } },
      { id: "framingPlus", name: "捕球の芸術", kind: "super", base: "framing", desc: "捕球で投手を大きく助ける（捕球の見せ方の上）", practice: ["fielding"], npc: 0.01, effect: { bbMul: 0.9, kMul: 1.04 } },
      { id: "rushDefense", name: "守りを焦らせる", kind: "plus", desc: "二・三塁走者でいるあいだ相手の失策を誘う", practice: ["speed"], npc: 0.01, effect: { errorMul: 1.3 } },
      { id: "catcherLead", name: "配球の組み立て", kind: "grade", desc: "捕手で出ているとき味方投手の力を引き出す", practice: ["fielding", "mental"], npc: 0.13, effect: { pitcher: 0.8 } },
      // 野手・投手の両方
      { id: "summer", name: "暑さに強い", kind: "plus", role: "both", desc: "7〜8月の試合で力を発揮する", practice: ["mental", "stamina"], npc: 0.02, effect: { contact: 2, power: 1, pitcher: 3, months: [7, 8] } },
      { id: "spring", name: "開幕ダッシュ", kind: "plus", role: "both", desc: "4〜5月の試合で力を発揮する", practice: ["mental"], npc: 0.02, effect: { contact: 2, power: 1, pitcher: 3, months: [4, 5] } },
      { id: "presence", name: "場の空気を変える", kind: "plus", role: "both", desc: "野手は前の打者を助け、投手は得点圏の強さを抑える", practice: ["mental"], npc: 0.01, effect: { nextContact: 1.5, rispMul: 0.5 } },
      { id: "bigStage", name: "大舞台の強さ", kind: "plus", role: "both", desc: "ポストシーズンや国際大会の試合で力を発揮する", practice: ["mental"], npc: 0.01, effect: { contact: 3, power: 2, pitcher: 4 } },
      { id: "autumn", name: "終盤戦の追い込み", kind: "plus", role: "both", desc: "9〜10月の公式戦で力を発揮する", practice: ["mental"], npc: 0.01, effect: { contact: 2, power: 1, pitcher: 3, months: [9, 10] } },
      { id: "rival", name: "因縁の相手", kind: "plus", role: "both", desc: "特定の相手球団との試合で力を発揮する", practice: ["mental"], npc: 0.12, effect: { contact: 2, power: 1, pitcher: 3 } },
      // 投手
      { id: "longPower", name: "長い回も同じ球", kind: "plus", role: "p", desc: "15人目以降も直球の威力が落ちない", practice: ["stamina", "velocity"], npc: 0.33, effect: { pitcher: 2, fromBatters: 15 } },
      { id: "hiddenArm", name: "出どころが見えない", kind: "plus", role: "p", desc: "その試合で初対戦の打者から三振を取りやすい", practice: ["velocity"], npc: 0.31, effect: { kMul: 1.04 } },
      { id: "hanger", name: "甘く入る", kind: "minus", role: "p", desc: "変化球を本塁打にされやすい", practice: ["control"], npc: 0.27, effect: { hrMul: 1.1 } },
      { id: "makeWait", name: "打者を待たせる", kind: "plus", role: "p", desc: "変化球で安打を打たれにくい", practice: ["control"], npc: 0.2, effect: { hitMul: 0.98 } },
      { id: "missBarrel", name: "芯を外す", kind: "plus", role: "p", desc: "走者がいるとき本塁打を打たれにくい", practice: ["velocity"], npc: 0.19, effect: { hrMul: 0.88 } },
      { id: "brushBack", name: "胸元の強気", kind: "plus", role: "p", desc: "内角の勝負球で抑えやすい", practice: ["control", "mental"], npc: 0.17, effect: { pitcher: 2 } },
      { id: "changeLook", name: "目先を変える", kind: "plus", role: "p", desc: "前の打者と違う球種で三振を取りやすい", practice: ["breaking"], npc: 0.14, effect: { kMul: 1.04 } },
      { id: "sameSideRun", name: "同じ側への食い込み", kind: "plus", role: "p", desc: "同じ左右の打者への直球で安打されにくい", practice: ["velocity"], npc: 0.13, effect: { hitMul: 0.97 } },
      { id: "longRelief", name: "イニングの長い救援", kind: "plus", role: "p", desc: "救援で回をまたいでも粘り強く投げられる", practice: ["stamina"], npc: 0.12, effect: { pitcher: 2, battersBonus: 4 } },
      { id: "popUp", name: "打ち上げさせる", kind: "plus", role: "p", desc: "安打が減るが、本塁打が増え併殺は減る", practice: ["velocity"], npc: 0.11, effect: { hitMul: 0.98, hrMul: 1.08, dpMul: 0.7 } },
      { id: "scatter", name: "的を絞らせない", kind: "plus", role: "p", desc: "四球は増えるが三振が増え安打が少し減る", practice: ["control"], npc: 0.11, effect: { bbMul: 1.12, kMul: 1.05, hitMul: 0.99 } },
      { id: "grounder", name: "内野で仕留める", kind: "plus", role: "p", desc: "本塁打が減り併殺が増えるが、安打が少し増える", practice: ["breaking"], npc: 0.11, effect: { hrMul: 0.92, hitMul: 1.01, dpMul: 1.3 } },
      { id: "runnerNerves", name: "走者がいると乱れる", kind: "minus", role: "p", desc: "走者がいると四球を出しやすい", practice: ["mental"], npc: 0.09, effect: { bbMul: 1.15 } },
      { id: "quickReady", name: "すぐ肩ができる", kind: "plus", role: "p", desc: "回の途中から登板した回に力を発揮する", practice: ["stamina"], npc: 0.09, effect: { pitcher: 3 } },
      { id: "pFielding", name: "投げた後の守り", kind: "plus", role: "p", desc: "安打を少し減らし、相手のバントを封じやすい", practice: ["control"], npc: 0.09, effect: { hitMul: 0.99, bunt: -0.05 } },
      { id: "lateMove", name: "手元で動く直球", kind: "plus", role: "p", desc: "直球で本塁打を打たれにくい", practice: ["velocity", "breaking"], npc: 0.08, effect: { hrMul: 0.92 } },
      { id: "crossAngle", name: "逆側打者への角度", kind: "plus", role: "p", desc: "逆の左右の打者への内角直球で抑えやすい", practice: ["control"], npc: 0.06, effect: { pitcher: 3 } },
      { id: "getAhead", name: "先手を取る投球", kind: "plus", role: "p", desc: "四球を出しにくい", practice: ["control"], npc: 0.06, effect: { bbMul: 0.92 } },
      { id: "meltdown", name: "崩れると止まらない", kind: "minus", role: "p", desc: "その回に2点以上失うと崩れやすい", practice: ["mental"], npc: 0.05, effect: { pitcher: -4, runsInInning: 2 } },
      { id: "bigOut", name: "ここ一番の一球", kind: "plus", role: "p", desc: "2アウト得点圏で力を発揮する", practice: ["mental"], npc: 0.05, effect: { pitcher: 3, outs: 2 } },
      { id: "unshaken", name: "打たれても動じない", kind: "plus", role: "p", desc: "失点直後に強いが、走者なしではやや緩む", practice: ["mental"], npc: 0.04, effect: { pitcherAfterRun: 3, pitcherEmpty: -0.5 } },
      { id: "noSupport", name: "援護に恵まれない", kind: "minus", role: "p", desc: "投げているあいだ味方の打撃が少し落ちる", practice: ["mental"], npc: 0.04, effect: { teamContact: -1 } },
      { id: "nearMiss", name: "あと一歩で崩れる", kind: "minus", role: "p", desc: "先発7回以降に無失点だと崩れやすい", practice: ["mental"], npc: 0.04, effect: { pitcher: -4, fromInning: 7 } },
      { id: "pacing", name: "抜くところは抜く", kind: "plus", role: "p", desc: "走者なしで省エネ、得点圏で力を出し長く投げられる", practice: ["stamina"], npc: 0.04, effect: { pitcherEmpty: -1.5, pitcherRisp: 2, battersBonus: 2 } },
      { id: "runnersOK", name: "走者を背負うと締まる", kind: "plus", role: "p", desc: "走者がいると四球が減り、盗塁もされにくい", practice: ["control"], npc: 0.03, effect: { bbMul: 0.88, attemptMul: 0.9 } },
      { id: "fallBehind", name: "カウントを悪くする", kind: "minus", role: "p", desc: "四球も安打も少し増えやすい", practice: ["control"], npc: 0.03, effect: { bbMul: 1.08, hitMul: 1.01 } },
      { id: "stopper", name: "途中からの封じ込め", kind: "plus", role: "p", desc: "走者ありで登板した最初の打者に強い", practice: ["mental"], npc: 0.02, effect: { pitcher: 4 } },
      { id: "callSupport", name: "援護を呼ぶ", kind: "plus", role: "p", desc: "投げているあいだ味方の打撃が少し上がる", practice: ["mental"], npc: 0.02, effect: { teamContact: 1 } },
      { id: "lightBall", name: "飛ばされやすい直球", kind: "minus", role: "p", desc: "直球を本塁打にされやすい", practice: ["velocity"], npc: 0.01, effect: { hrMul: 1.12 } },
      { id: "noLetUp", name: "大量リードでも緩まない", kind: "plus", role: "p", desc: "4点以上リードしている場面でも強い", practice: ["mental"], npc: 0.01, effect: { pitcher: 3, minLead: 4 } },
      { id: "fastStart", name: "初回から全開", kind: "plus", role: "p", desc: "先発した試合の1回に力を発揮する", practice: ["mental"], npc: 0.01, effect: { pitcher: 4 } },
      { id: "gyro", name: "浮き上がる直球", kind: "super", role: "p", base: "rise", desc: "直球で空振りを奪い本塁打も抑える（球の伸びの上）", practice: ["velocity"], npc: 0.01, effect: { kMul: 1.06, hrMul: 0.95 } },
      // ---- 極意特能（2026-12-07 フェーズ1：能力強化画面で経験点とかけらを払って覚える。heroOnly＝架空選手には配らない） ----
      // 野手用（13種）
      { id: "hitArtist",       name: "ヒットの匠",         kind: "super", heroOnly: true, base: "spray",        practice: ["contact"],            desc: "あらゆるコースを安打にする職人技",     effect: { hitMul: 1.07, contact: 4 },         cost: { exp: { tec: 110, mnt: 50 },  shards: { glory: { l: 1 }, town: { l: 1 } } } },
      { id: "hawkEye",         name: "千里の選球眼",       kind: "super", heroOnly: true, base: "eye",          practice: ["mental"],             desc: "ボール球を完璧に見極める驚異の目",     effect: { bbMul: 1.32, kMul: 0.92 },          cost: { exp: { mnt: 100, tec: 60 },  shards: { hobby: { l: 1 }, glory: { l: 1 } } } },
      { id: "unyieldingBat",   name: "不屈の粘り腰",       kind: "super", heroOnly: true, base: "tough",        practice: ["contact","mental"],   desc: "追い込まれても絶対に倒れない打撃",     effect: { kMul: 0.84, bbMul: 1.12 },          cost: { exp: { mnt: 90, tec: 70 },   shards: { bond: { l: 1 }, hobby: { l: 1 } } } },
      { id: "pulledThunder",   name: "豪雷プル",           kind: "super", heroOnly: true, base: "pullPower",    practice: ["power"],              desc: "引っ張った打球がスタンドへ突き刺さる", effect: { hrMul: 1.15, power: 4 },            cost: { exp: { str: 120, tec: 40 },  shards: { glory: { l: 1 }, hobby: { l: 1 } } } },
      { id: "gapSlicer",       name: "外野真っ二つ",       kind: "super", heroOnly: true, base: "gapHitter",    practice: ["contact","power"],    desc: "鋭い打球で外野の間を次々と破る",       effect: { doubleMul: 1.32, hitMul: 1.03 },    cost: { exp: { tec: 90, str: 70 },   shards: { town: { l: 1 }, glory: { l: 1 } } } },
      { id: "bulletLiner",     name: "弾丸ライナー",       kind: "super", heroOnly: true, base: "liner",        practice: ["power","contact"],    desc: "低い弾道で野手の間を射抜く",           effect: { hitMul: 1.05, dpMul: 0.5 },         cost: { exp: { str: 80, tec: 80 },   shards: { hobby: { l: 1 }, town: { l: 1 } } } },
      { id: "sonicLegs",       name: "韋駄天ステップ",     kind: "super", heroOnly: true, base: "legs",         practice: ["speed"],              desc: "圧巻のスピードで内野安打を量産する",   effect: { hitMul: 1.06, dpMul: 0.55 },        cost: { exp: { agi: 120, tec: 40 },  shards: { town: { l: 1 }, glory: { l: 1 } } } },
      { id: "fieldWizard",     name: "神業グラブ",         kind: "super", heroOnly: true, base: "glove",        practice: ["fielding"],           desc: "抜けるはずの打球を軽々とさばく",       effect: { def: 8 },                           cost: { exp: { agi: 80, tec: 80 },   shards: { hobby: { l: 1 }, bond: { l: 1 } } } },
      { id: "laserCanon",      name: "閃光スロー",         kind: "super", heroOnly: true, base: "throwing",     practice: ["arm"],                desc: "走者の進塁を許さない凄まじい返球",     effect: { def: 7 },                           cost: { exp: { str: 80, agi: 80 },   shards: { glory: { l: 1 }, town: { l: 1 } } } },
      { id: "leftyHunter",     name: "サウスポーハンター", kind: "super", heroOnly: true, base: "vsLefty",      practice: ["contact"],            desc: "左投手を完全に攻略する打撃センス",     effect: { contact: 5, power: 3 },             cost: { exp: { tec: 100, str: 60 },  shards: { town: { l: 1 }, bond: { l: 1 } } } },
      { id: "fastballCrusher", name: "剛球粉砕",           kind: "super", heroOnly: true, base: "fastPower",    practice: ["power"],              desc: "速球を力負けせず弾き返す豪打",         effect: { power: 7, hrMul: 1.1 },             cost: { exp: { str: 120, mnt: 40 },  shards: { glory: { l: 2 } } } },
      { id: "curveMaster",     name: "変化球ハンター",     kind: "super", heroOnly: true, base: "breakContact", practice: ["contact"],            desc: "曲がる球を完璧に待ち構えて打ち返す",   effect: { contact: 6, hitMul: 1.04 },         cost: { exp: { tec: 110, mnt: 50 },  shards: { hobby: { l: 1 }, glory: { l: 1 } } } },
      { id: "legendWalkoff",   name: "劇的フィニッシャー", kind: "super", heroOnly: true, base: "walkoff",      practice: ["mental","power"],     desc: "試合を決める驚異的な勝負強さ",         effect: { contact: 6, power: 6 },             cost: { exp: { mnt: 100, str: 70 },  shards: { bond: { l: 1 }, glory: { l: 1 } } } },
      // 投手用（8種）
      { id: "monsterHeavy",    name: "岩盤の球威",         kind: "super", heroOnly: true, role: "p", base: "heavy",      practice: ["velocity","stamina"], desc: "打球を一切飛ばさせない圧倒的な重み",     effect: { hrMul: 0.78, pitcher: 4 },              cost: { exp: { str: 120, mnt: 40 },  shards: { glory: { l: 1 }, town: { l: 1 } } } },
      { id: "pinpointMachine", name: "針穴コントロール",   kind: "super", heroOnly: true, role: "p", base: "lowZone",    practice: ["control"],            desc: "低めいっぱいに寸分違わず投げ切る",       effect: { bbMul: 0.82, hrMul: 0.88, pitcher: 3 }, cost: { exp: { tec: 110, mnt: 50 },  shards: { hobby: { l: 1 }, glory: { l: 1 } } } },
      { id: "razorBreak",      name: "剃刀ブレイク",       kind: "super", heroOnly: true, role: "p", base: "bite",       practice: ["breaking"],           desc: "打者の手元で鋭く曲がり落ちる魔球",       effect: { kMul: 1.14, hitMul: 0.96 },             cost: { exp: { brk: 120, tec: 40 },  shards: { glory: { l: 1 }, town: { l: 1 } } } },
      { id: "iceHeart",        name: "氷のメンタル",       kind: "super", heroOnly: true, role: "p", base: "pPinch",     practice: ["mental"],             desc: "どれほど追い込まれても微動だにしない",   effect: { pitcher: 6, hrMul: 0.9 },               cost: { exp: { mnt: 120, tec: 40 },  shards: { bond: { l: 1 }, hobby: { l: 1 } } } },
      { id: "ironSoul",        name: "折れない闘魂",       kind: "super", heroOnly: true, role: "p", base: "grit",       practice: ["mental","stamina"],   desc: "打たれても崩れず投げ抜く不屈の心",       effect: { pitcher: 5, hitMul: 0.96 },             cost: { exp: { mnt: 100, str: 60 },  shards: { bond: { l: 1 }, glory: { l: 1 } } } },
      { id: "leftySeal",       name: "左封じの極み",       kind: "super", heroOnly: true, role: "p", base: "vsLeftyP",   practice: ["control","breaking"], desc: "左打者を完全にねじ伏せる投球術",         effect: { pitcher: 5, kMul: 1.06 },               cost: { exp: { tec: 90, brk: 70 },   shards: { town: { l: 1 }, glory: { l: 1 } } } },
      { id: "noHomerWall",     name: "柵越え封鎖",         kind: "super", heroOnly: true, role: "p", base: "missBarrel", practice: ["control"],            desc: "徹底して芯を外し一発を封じ込める",       effect: { hrMul: 0.75, dpMul: 1.15 },             cost: { exp: { tec: 100, brk: 60 },  shards: { glory: { l: 1 }, hobby: { l: 1 } } } },
      { id: "doublePlayTrap",  name: "併殺マエストロ",     kind: "super", heroOnly: true, role: "p", base: "grounder",   practice: ["breaking"],           desc: "面白いようにゴロを打たせてピンチを断つ", effect: { dpMul: 1.5, hrMul: 0.88 },             cost: { exp: { brk: 100, tec: 60 },  shards: { town: { l: 1 }, bond: { l: 1 } } } },
      // 投打共通（2種）
      { id: "ironBody",        name: "超人の肉体",         kind: "super", heroOnly: true, role: "both", base: "durable",  practice: ["stamina","power"],  desc: "長丁場の連戦でもびくともしない頑丈さ",   effect: { injuryMul: 0.35 },                      cost: { exp: { str: 90, mnt: 70 },   shards: { hobby: { l: 1 }, bond: { l: 1 } } } },
      { id: "grandStar",       name: "大舞台の覇者",       kind: "super", heroOnly: true, role: "both", base: "bigStage", practice: ["mental"],           desc: "大歓声の中でこそ真価を発揮する主役",     effect: { contact: 5, power: 4, pitcher: 6 },     cost: { exp: { mnt: 120, tec: 60 },  shards: { glory: { l: 2 }, bond: { l: 1 } } } },
    ],
    grades: ["G", "F", "E", "D", "C", "B", "A"], // D が普通（効果 0）。A は +3、G は −3
    // 架空選手の持ち方
    npc: {
      gradeChance: 0.25, // 段階型それぞれが D 以外になる確率
      plusPerAbility: 0.004, // プラス型：関係する能力が65を超えた分 × これ（例：能力80で6%）
      plusBase: 0.03,
      minusChance: 0.04, // マイナス型それぞれを持つ確率
      superChance: 0.15, // 元の能力を持っている選手が上位型も持つ確率
      gradeCenter: { f: 62, p: 57 }, // 段階型がプラスにもマイナスにも寄らない能力（投手は二軍も含めた平均が57ほどなので低め。2026-12-04）
    },
    // 主人公の覚え方：スロットの金で1、虹で2、きっかけがたまる。threshold で覚える（段階は1段上がる）
    // focus：すでにきっかけのある能力に寄せる確率
    // atCap：今の上限に届いた能力の練習は、ふつうの目でもこの確率できっかけ +1（伸びない分を特殊能力に回す。25%だと1人あたりの特殊能力が7個→10個に増えすぎたので10%。2026-12-03）
    cue: { gold: 1, rainbow: 2, threshold: 3, atCap: 0.1, focus: 0.6, removeMinusChance: 0.5, superOnRainbowChance: 0.35 },
  },

  // ---- 作戦の傾向（第2弾 N9：野手12・両方2・投手18 = 32種） ----
  tendencies: {
    defs: [
      // 野手（12種）
      { id: "tFreeSwing", name: "早打ち", desc: "積極的に打ちにいき、エンドランが増えバントが減る", npc: 0.24, effect: { hitAndRunMul: 1.5, buntMul: 0.5, style: "aggressive", styleScale: 0.5 } },
      { id: "tRunHard", name: "次の塁へ攻める", desc: "次の塁を狙いやすいが、アウトになる危険も増す", npc: 0.2, effect: { extraBase: 0.05, outRate: 0.03 } },
      { id: "tForward", name: "前がかりの守り", desc: "守備範囲は広がるが、失策も増えやすい", npc: 0.16, effect: { def: 1, errorMul: 1.15 } },
      { id: "tGreenLight", name: "走れの合図", desc: "積極的に盗塁を試みる", npc: 0.13, effect: { attemptMul: 1.5 } },
      { id: "tWaitOut", name: "じっくり待つ", desc: "球をよく見極め、打席中に走者も走りやすい", npc: 0.12, effect: { style: "patient", styleScale: 0.5, runnerStealMul: 1.2 } },
      { id: "tFullSwing", name: "フルスイング", desc: "強振して長打を狙うかわりに当てにくく、バントが減る", npc: 0.11, effect: { power: 3, contact: -3, buntMul: 0.5 } },
      { id: "tSafeRun", name: "確実な時だけ走る", desc: "盗塁を控えるかわりに成功率が上がる", npc: 0.1, effect: { attemptMul: 0.6, success: 0.04 } },
      { id: "tConnector", name: "つなぎ役", desc: "送りバントのサインが出やすい", npc: 0.08, effect: { buntMul: 1.5 } },
      { id: "tShortSwing", name: "当てにいく", desc: "ミート重視で長打は減るが、エンドランが増える", npc: 0.08, effect: { contact: 3, power: -3, hitAndRunMul: 1.3 } },
      { id: "tBenchBat", name: "ベンチの切り札", desc: "先発よりは代打の切り札として起用されやすい", npc: 0.06, effect: { pinchMul: 1.3, startMul: 0.95 } },
      { id: "tLateLegs", name: "終盤の足", desc: "終盤の代走に選ばれやすい", npc: 0.05, effect: { pinchRunBonus: 18 } },
      { id: "tLateGlove", name: "終盤の守り", desc: "終盤リード時の守備固めに選ばれやすい", npc: 0.03, effect: { defSubBonus: 18 } },
      // 野手・投手の両方（2種）
      { id: "tStreaky", name: "波が大きい", role: "both", desc: "調子の好不調の波が大きい", npc: 0.08, effect: { condSwingMul: 1.5 } },
      { id: "tSteady", name: "波が小さい", role: "both", desc: "調子が大きく崩れにくい", npc: 0.03, effect: { condSwingMul: 0.6 } },
      // 投手（18種）
      { id: "tNoShake", name: "サインに首を振らない", role: "p", desc: "捕手のリードと捕球の効果が高まる", npc: 0.51, effect: { catcherMul: 1.5 } },
      { id: "tByFeel", name: "出来で組み立てを変える", role: "p", desc: "調子が良いと直球、悪いと変化球が増える", npc: 0.18, effect: { fastballByFeel: 0.08 } },
      { id: "tFinesse", name: "かわす投球", role: "p", desc: "変化球の割合が増える", npc: 0.13, effect: { fastball: -0.1 } },
      { id: "tPower", name: "力で押す", role: "p", desc: "直球の割合が増える", npc: 0.11, effect: { fastball: 0.1 } },
      { id: "tRhythm", name: "リズムのよい投球", role: "p", desc: "投げているあいだ味方の失策が減る", npc: 0.08, effect: { errorMul: 0.9 } },
      { id: "tMopUp", name: "負け試合もいとわない", role: "p", desc: "負けている場面の中継ぎに選ばれやすい", npc: 0.07, effect: { score: 25 } },
      { id: "tCloseGame", name: "僅差の継投要員", role: "p", desc: "2点差以内の場面の中継ぎに選ばれやすい", npc: 0.06, effect: { score: 20, maxDiff: 2 } },
      { id: "tLongLeash", name: "限界まで投げる", role: "p", desc: "先発で長いイニングを任されやすい", npc: 0.04, effect: { starterBatters: 3 } },
      { id: "tSetupAce", name: "勝ちパターンの一角", role: "p", desc: "8回リード時の中継ぎに選ばれやすい", npc: 0.04, effect: { score: 25, inning: 8 } },
      { id: "tWinHunger", name: "白星への執念", role: "p", desc: "先発5回リード時は目安を超えても投げきる", npc: 0.03, effect: { inning: 5 } },
      { id: "tCloserRole", name: "最後の砦", role: "p", desc: "抑えに起用されやすい", npc: 0.03, effect: { closerBonus: 15 } },
      { id: "tLeadRole", name: "リードを守る役", role: "p", desc: "リードしている場面の中継ぎに選ばれやすい", npc: 0.03, effect: { score: 20 } },
      { id: "tRubberFirst", name: "プレートの一塁側", role: "p", desc: "右打者に外角、左打者に内角が増える", npc: 0.01, effect: { insideVsRight: -0.1, insideVsLeft: 0.1 } },
      { id: "tGoDistance", name: "マウンドを譲らない", role: "p", desc: "先発で余力があれば9回も抑えに代えず続投する", npc: 0.01, effect: { fromInning: 9 } },
      { id: "tOneBatter", name: "一人だけの救援", role: "p", desc: "終盤の左打者にワンポイントで登板する", npc: 0.01, effect: { fromInning: 7, maxBatters: 1, score: 30, offPenalty: -20 } },
      { id: "tSaveHunt", name: "締めの場面で燃える", role: "p", desc: "抑えで3点差以内は登板しやすく、4点差以上は投げない", npc: 0.01, effect: { minLead: 0, maxLead: 3, noLeadFrom: 4, midInning: true } },
      { id: "tRubberThird", name: "プレートの三塁側", role: "p", desc: "右打者に内角、左打者に外角が増える", npc: 0.01, effect: { insideVsRight: 0.1, insideVsLeft: -0.1 } },
      { id: "tSaveEnergy", name: "余力を残す", role: "p", desc: "先発で早めに交代するかわりに疲れがたまりにくい", npc: 0.01, effect: { starterBatters: -2, pitchFatigue: 0.9 } },
    ],
    // 同時に持つと矛盾する対（架空選手・選択時にどちらか一方のみ）
    exclusive: [
      ["tFreeSwing", "tWaitOut"],
      ["tFullSwing", "tShortSwing"],
      ["tGreenLight", "tSafeRun"],
      ["tStreaky", "tSteady"],
      ["tFinesse", "tPower"],
      ["tRubberFirst", "tRubberThird"],
      ["tLongLeash", "tSaveEnergy"],
    ],
    // 自動の作戦（おまかせ・架空チーム）
    autoTactics: {
      bunt: { base: 0.06, closeBonus: 0.06, closeInning: 6, closeMaxDiff: 2, lowPowerBelow: 55, lowPowerMul: 1.5, highPowerFrom: 75, highPowerMul: 0.4, max: 0.45 },
      hitAndRun: { base: 0.05, minRunnerSpeed: 55, fastRunnerFrom: 70, fastRunnerMul: 1.4, max: 0.35 },
    },
    // 自動の代打・代走・守備固め（架空選手のみ）
    autoSub: {
      pinchHit: { fromInning: 7, maxBehind: 3, maxAhead: 1, minGain: 4, chance: 0.65 },
      pinchRun: { fromInning: 7, maxBehind: 2, maxAhead: 1, minSpeedGain: 12, minRunnerSpeed: 70, chance: 0.55 },
      defSub: { fromInning: 8, minLead: 1, maxLead: 4, minDefGain: 8, chance: 0.6 },
    },
    // 架空選手の試合ごとの調子補正と tByFeel の判定しきい値
    gameForm: { sd: 1.6, max: 4.5, goodFrom: 1.2, badBelow: -1.2 },
    // 主人公が監督との面談で選べる作戦の傾向（第2弾 N9 T-011）
    hero: {
      max: 3, // 同時に選べる上限（0〜max。0はおまかせ）
      meetingPhases: ["springCamp", "allStar", "offseason"], // 監督との面談で変更できる時期
      todoPhases: ["springCamp"], // ホームの「やること」に面談ボタンを出す時期
    },
  },

  // ---- 一気に伸びるイベント ----
  events: {
    // コーチの一言（練習した週にこの確率）
    coach: { chance: 0.07, revealYear: 2, revealPhase: "offseason", revealWeekInPhase: 0 },
    // ウインターリーグ：offerPhase/offerWeekInPhase の週末に声がかかり、startPhase/startWeekInPhase から weeks 週。手ごたえの合計で能力が伸びる
    winter: {
      maxAge: 24, offerPhase: "postseason", offerWeekInPhase: -1, offerChance: 0.6, startPhase: "fallCamp", startWeekInPhase: 0, weeks: 5,
      gain: { base: 3, perPoint: 0.25, center: 9, min: 2, max: 5 }, // 2026-12-03 強すぎたので半分ほどに // 1能力の伸び = base + (合計 − center) × perPoint
      poorScore: 7, poorTrust: -3, // 合計がこれ未満なら信頼度が下がる
      carryFatigue: 45, // 翌年の春に残る疲れ（これ以上）
    },
    // 先輩（ベテラン）の指導
    mentor: {
      minAge: 32, playTogether: 1, full: 100, keepAfterLesson: 0,
      lesson: { ability: 60, skill: 30, both: 10, gain: [5, 8] }, // 中身の割合と、能力の伸び
      lastLessonAffinity: 60, // 先輩が引退するとき、これ以上なら「最後の教え」
    },
    // 覚醒：ゲージは 0〜100（隠し）。1人の選手生活で最大 max 回
    awaken: {
      // たまり方：外れ（+1）が missStreak 回以上続いた練習ごとに miss、二軍で好成績なのに上がれない週、大舞台、ケガからの復帰
      miss: 0.4, missStreak: 3, farmStuck: 1.5, bigStage: 3, comeback: 8,
      typeMul: { early: 0.7, normal: 1, late: 1.5, genius: 1.2 },
      fallbackChance: 0.02, // 満タンなのにきっかけがない週に、ふと目覚める確率
      abilities: [2, 3], gain: [10, 15], potBonus: 3, max: 2, secondMul: 0.5, // 2回目のゲージのたまる速さ
      // 投手（第2弾）：二軍で9回あたりの失点がリーグより farmGoodRuns 少ない週（farmMinOuts アウト以上）。覚醒で新しい球種を覚える確率と、そのときの変化量
      farmMinOuts: 15, farmGoodRuns: 1.0, newPitchChance: 0.6, newPitchLv: 2,
    },
  },

  // ---- 引退・戦力外（毎年オフ、そのシーズンの年齢で判定） ----
  retire: {
    forcedAge: 38, // このシーズンを終えたら必ず引退
    offerAge: 34, // これ以上で、力や出場が落ちると引退を勧められる
    offerOverall: 62, offerOps: 0.7, offerGames: 40, // 能力の平均が offerOverall 未満で OPS も offerOps 未満、または出場が offerGames 未満
    noGamesYears: 2, noGamesMinAge: 27, // 一軍の出場がない年がこれだけ続くと戦力外
    declineDrop: 6, declineAge: 33, declineGames: 40, // 能力の平均がこれだけ落ち、出場も少ないと戦力外
    ikuseiYears: 3, ikuseiMinOverall: 55, ikuseiLastYears: 4, // 育成のまま3年目：力が足りなければ戦力外。4年目は必ず
    // 投手（第2弾）：能力の平均が offerOverall 未満で防御率も offerEra より悪い、または登板が offerGames 未満で引退を勧められる
    pitcher: { offerOverall: 57, offerEra: 4.0, offerGames: 15, declineGames: 15 },
  },
  posting: { minAge: 25, maxAge: 33, minYears: 6, minOverall: 78 }, // メジャー挑戦を申し出られる（第3弾へつづく）

  // ---- 30歳を過ぎてからの衰え（毎年オフ） ----
  // start：衰えが始まる年齢。各能力が −(base) −(年齢−start)×perYear
  decline: {
    start: { early: 28, normal: 31, late: 33, genius: 33 },
    base: [1, 3],
    perYear: 0.3,
    geniusMul: 0.7,
  },

  // ---- セーブ ----
  save: {
    slots: 3,
    exportReminderDays: 14,
  },

  // ---- リーグ全体の計算（オーナーペナントで調整済みの数字が土台） ----
  league: {
    pitcherKeys: ["velocity", "control", "stamina", "breaking", "mental"],
    pitcherNames: { velocity: "球速", control: "コントロール", stamina: "スタミナ", breaking: "変化球", mental: "精神" },

    // 日程：同じリーグ内125試合＋交流戦18試合。前半48日 → 交流戦18日 → 後半77日
    schedule: { leagueDays: 125, interleagueDays: 18, firstHalfDays: 48 },
    maxInnings: 12, // 12回で決着しなければ引き分け

    // 球団の人数：一軍は野手13・投手12、全体（一軍＋二軍）は野手30・投手30
    roster: {
      activeFielders: 13,
      activePitchers: 12,
      orgFielders: 30,
      orgPitchers: 30,
      minActiveCatchers: 2,
      rotation: 6,
      starterMinStamina: 45,
      // 野手30人の守備位置の内訳
      positionMix: { 捕手: 4, 一塁手: 3, 二塁手: 4, 三塁手: 3, 遊撃手: 4, 左翼手: 4, 中堅手: 4, 右翼手: 4 },
    },

    // 守備位置ごとの「守備の大事さ」（チームの守備力と、打順を決めるときの重み。外野手は左翼・中堅・右翼の平均として扱う）
    positionWeight: { 捕手: 0.12, 一塁手: 0.04, 二塁手: 0.15, 三塁手: 0.1, 遊撃手: 0.2, 左翼手: 0.08, 中堅手: 0.19, 右翼手: 0.12 },
    // 「外野手」を左翼・中堅・右翼へ自動で割り振るときの重み（中堅＝守備＋走力、右翼＝肩力、残り＝左翼）
    outfieldAssign: { cfFielding: 1, cfSpeed: 1, rfArm: 1 },
    // 本来の守備位置以外を守るときの守備力の割合
    positionFit: { same: 1, infield: 0.85, outfield: 0.9, toFirst: 0.9, toCatcher: 0.5, other: 0.75 },
    // 守備位置ごとの能力の傾向（選手を作るときに足す。外野手は左翼・中堅・右翼の平均）
    positionProfile: {
      捕手: { arm: 5, fielding: 2, speed: -4 },
      一塁手: { power: 4, fielding: -5, speed: -3 },
      二塁手: { fielding: 4, speed: 2, power: -2 },
      三塁手: { arm: 3, power: 2 },
      遊撃手: { fielding: 5, arm: 3, power: -3 },
      左翼手: { power: 2, fielding: -3 },
      中堅手: { speed: 4, fielding: 3 },
      右翼手: { arm: 4 },
      外野手: { power: 2 / 3, speed: 4 / 3, arm: 4 / 3 },
    },

    // 1打席の計算。「四球 → 三振 → 打球（安打か凡打）→ 安打の種類」の順
    pa: {
      avg: 62, // 能力の基準点
      // 打者と投手の力の差が knee を超えた分は slope 倍だけ効く（極端な能力で打率が上がりすぎないように）
      soft: { knee: 15, slope: 0.5 },
      bb: { base: 0.083, control: -0.0016, mental: 0.0005, min: 0.025, max: 0.16 },
      k: { base: 0.19, diff: 0.0045, min: 0.05, max: 0.42 },
      hit: { base: 0.305, diff: 0.0042, defense: -0.0018, min: 0.17, max: 0.47 },
      hr: { base: 0.1, power: 0.0058, pitcher: -0.0012, min: 0.012, max: 0.42 },
      double: 0.19,
      triple: { base: 0.018, speed: 0.0009, min: 0.004, max: 0.06 },
      doublePlay: 0.11,
      sacFly: 0.33, // 1死以下の凡打で三塁走者が還る
      advanceOnOut: 0.25, // 凡打で二塁走者が三塁へ
      scoreFromFirstOnDouble: { base: 0.4, speed: 0.01 },
      scoreFromSecondOnSingle: { base: 0.6, speed: 0.01 },
      firstToThirdOnSingle: { base: 0.27, speed: 0.008 },
      fatigue: { freeBatters: 20, perStamina: 0.15, perBatter: 0.01 }, // 投手の疲れ
    },

    // 指示モード：狙い球・コースの読みと打ち方の効き方
    direct: {
      bothRight: { contact: 15, power: 10 }, // 狙い球もコースも当たった
      oneRight: { contact: 8, power: 5 }, // 片方だけ指定して当たった
      mixed: { contact: -3, power: 0 }, // 片方当たり・片方外れ
      wrong: { contact: -11, power: -7 }, // 外れた（当たりがひとつもない）。でたらめに読んで得をしないように
      aggressive: { kMul: 0.85, bbMul: 0.6 }, // 積極的に：三振と四球が減る
      patient: { kMul: 1.12, bbMul: 1.35 }, // じっくり：四球が増えるが追い込まれやすい
      hitAndRun: { contact: 3, kMul: 0.9 },
      // 投手が直球を投げる割合：0.5 ＋（球速 − 変化球）× perDiff
      fastball: { base: 0.5, perDiff: 0.012, min: 0.3, max: 0.72 },
      typeGap: 6, // 球速と変化球の差がこれ以上で「速球派」「変化球派」
    },

    // 投手の球種（第2弾 N1）。ストレートのほかに変化球を1〜5つ、変化量1〜7で持つ
    pitches: {
      kinds: {
        スライダー: { group: "side", dir: "R", short: "スラ" },
        カットボール: { group: "side", dir: "UR", short: "カッ" },
        シュート: { group: "side", dir: "L", short: "シュ" },
        フォーク: { group: "drop", dir: "D", short: "フォ" },
        チェンジアップ: { group: "drop", dir: "D", short: "チェ" },
        シンカー: { group: "drop", dir: "DL", short: "シン" },
        カーブ: { group: "slow", dir: "DR", short: "カー" },
      },
      // 能力の「変化球」＝ base ＋ per ×（変化量の重みつき合計。大きい球種から順に weights の重み）
      derive: { base: 21, per: 5, weights: [1, 0.8, 0.6, 0.45, 0.35] },
      shape: [1, 0.75, 0.55, 0.45, 0.35], // 架空の投手の変化量の形（決め球が大きく、あとは小さく）
      count: { per: 3.5, min: 1, max: 5 }, // 球種の数 ＝ 1 ＋ 重みつき合計 ÷ per（選手ごとに±1）
      pickExp: 1.5, // 勝負球に選ばれやすさ ＝ 変化量 ^ pickExp
      // 勝負球の効き：変化量が lvCenter より1大きいごとに三振 ×(1+kPerLv)、安打 ×(1−hitPerLv)
      // lvCenter は架空の投手が勝負球に使う変化量の平均。系統の補正も、リーグ全体で平均すると ±0 になるようにしてある
      lvCenter: 3.8, kPerLv: 0.04, hitPerLv: 0.012,
      groups: {
        drop: { k: 1.04, hit: 1.01, hr: 0.95 }, // 落ちる球：空振りが取れて、長打になりにくい
        side: { k: 0.98, hit: 0.985, hr: 1.03 }, // 横の球：芯を外す
        slow: { k: 0.96, hit: 1.01, hr: 1.06 }, // 緩い球：タイミングを外すが、甘いと長打
      },
    },

    // 指示モードの作戦（バントの成功・バントヒットの確率）
    tactics: {
      bunt: { base: 0.62, contact: 0.008, min: 0.35, max: 0.92 },
      buntHit: { base: 0.05, speed: 0.002, min: 0.02, max: 0.12 },
    },

    // 盗塁。試みる確率 = top × ((走力 − from) ÷ (100 − from)) ^ exp。足が速いほど急に増える
    steal: {
      second: { minSpeed: 56, from: 58, exp: 1.15, top: 0.46, success: 0.6, perSpeed: 0.008, perArm: -0.004, min: 0.4, max: 0.95 },
      third: { minSpeed: 70, from: 68, exp: 1.3, top: 0.22, success: 0.55, perSpeed: 0.01, perArm: -0.004, min: 0.35, max: 0.92 },
    },

    // 失策：凡打のたびに、打球が飛んだ野手で判定
    error: {
      base: 0.022, perFielding: -0.0006, min: 0.005, max: 0.06,
      // 打球の飛ぶ先の割合
      target: { 捕手: 2, 一塁手: 9, 二塁手: 17, 三塁手: 14, 遊撃手: 19, 左翼手: 12, 中堅手: 15, 右翼手: 12 },
    },

    // 継投
    pitching: {
      starterBatters: 20, starterPerStamina: 0.15,
      starterRuns: 5, starterRunsAfter4th: 4,
      relieverBatters: 5,
      closerLeadMin: 1, closerLeadMax: 3,
    },

    // 規定打席・規定投球回（1試合あたり）
    qualify: { paPerGame: 3.1, outsPerGame: 3 },

    // 新人王の資格（一軍の出場がこれ未満で入団した選手）
    rookie: { maxPrevPA: 60, maxPrevOuts: 90, minPA: 150, minOuts: 150, minSaves: 10 },

    allStar: { games: 2, fielders: 16, pitchers: 12 },

    // ポストシーズン：各リーグ上位3球団 → 日本シリーズ
    postseason: {
      // maxGames：引き分けが続いたときの試合数の上限
      firstStage: { name: "プレーオフ 第1ステージ", wins: 2, maxGames: 3 },
      finalStage: { name: "プレーオフ ファイナル", wins: 4, topSeedAdvantage: 1, maxGames: 6 },
      series: { name: "日本シリーズ", wins: 4, maxGames: 8 },
    },

    // 架空選手を作るときの能力
    generate: {
      activeLevel: 63, // 一軍レギュラー級の平均
      teamSpread: 1.5, // 球団ごとの強さのばらつき
      benchDrop: 5,
      pitcherDrop: 3,
      farmLevel: 52,
      abilitySd: 7,
      goodBonus: 6, // 得意な能力
      min: 20, max: 95,
      // 年齢から伸びしろを決める：(28 − 年齢) × perYear ＋ ばらつき
      potentialPeakAge: 28, potentialPerYear: [1.0, 2.6], potentialSd: 7,
      realPotentialSd: 3, // 実在データ読み込み時の伸びしろ計算は従来のばらつきを保つ
      typeWeights: [25, 50, 23, 2], // 早熟・普通・晩成・天才
    },

    // 架空選手の1年ごとの成長（オフに1回）
    // grow: [この年齢以下, 伸びしろまでの残りに掛ける割合]。decline: 衰えが始まる年齢
    npcGrowth: {
      early: { grow: [[21, 0.32], [24, 0.3], [27, 0.12]], decline: 29 },
      normal: { grow: [[21, 0.2], [25, 0.24], [29, 0.15]], decline: 31 },
      late: { grow: [[23, 0.1], [27, 0.28], [30, 0.2]], decline: 33 },
      genius: { grow: [[21, 0.35], [25, 0.32], [29, 0.2]], decline: 33 },
      noise: 1.2,
      declineBase: [0.5, 2.0], declinePerYear: 0.35,
    },

    // 引退・ドラフト（オフ）
    offseason: {
      retireAge: 33, retirePerYear: 0.13, retireStarFactor: 0.5, starOvr: 75,
      weakOvr: 50, weakAge: 27, weakChance: 0.4,
      maxAge: 42,
      // 新人の区分：[割合, 年齢, 能力の平均, 伸びしろ（才能の中心）の下限, 上限]
      rookies: [
        [40, 18, 45, 50, 74],
        [35, 22, 53, 53, 72],
        [25, 24, 57, 55, 70],
        // まれに大物（リーグのスターになる新人。タイトル争いを主人公の独り勝ちにしないため）
        [1.5, 18, 48, 78, 88],
        [1.2, 22, 58, 76, 85],
      ],
    },
  },

  // ---- 外見・顔アイコン（v3 ベース、計算は look.js、描画は ui/avatar.js） ----
  look: {
    outline: "#1e293b",
    blinkMinSize: 56,
    rookieAge: 21,
    veteranAge: 32,
    femaleRate: 0.03,
    beardRookieRate: 0.12,
    beardVeteranMul: 1.5,
    pitcherEyeblackMul: 0.35,
    genders: [
      { id: "male", label: "男性" },
      { id: "female", label: "女性" },
    ],
    bodyTypes: [
      { id: "slim", label: "スリム", weight: 18, weightF: 28 },
      { id: "normal", label: "標準", weight: 44, weightF: 52 },
      { id: "muscular", label: "ガッチリ", weight: 24, weightF: 10 },
      { id: "chubby", label: "どっしり", weight: 14, weightF: 10 },
    ],
    skinTones: [
      { id: "pale", label: "色白", base: "#fdece0", shadow: "#e6c6b0", cheek: "#ff96a8", weight: 14 },
      { id: "light", label: "明るめ", base: "#fad4b4", shadow: "#dfa981", cheek: "#ff8da1", weight: 34 },
      { id: "warm", label: "標準", base: "#efb388", shadow: "#cc895c", cheek: "#e87a7a", weight: 28 },
      { id: "tanned", label: "日焼け", base: "#d7905d", shadow: "#b06b3c", cheek: "#cf6464", weight: 14 },
      { id: "brown", label: "褐色", base: "#a6643c", shadow: "#7e4625", cheek: "#a34a4a", weight: 6 },
      { id: "deep", label: "ダーク", base: "#6f3e23", shadow: "#4c2915", cheek: "#7a3535", weight: 4 },
    ],
    hairColors: [
      { id: "black", label: "黒", hex: "#1f2937", weight: 44, weightDark: 62 },
      { id: "darkBrown", label: "ダークブラウン", hex: "#4a3222", weight: 26, weightDark: 18 },
      { id: "brown", label: "茶髪", hex: "#7c4a2d", weight: 12, weightDark: 7 },
      { id: "lightBrown", label: "ライトブラウン", hex: "#b07543", weight: 6, weightDark: 4 },
      { id: "blonde", label: "金髪", hex: "#e5b84b", weight: 4, weightDark: 4 },
      { id: "ashGray", label: "アッシュグレー", hex: "#64748b", weight: 2.5, weightDark: 2 },
      { id: "silver", label: "銀髪", hex: "#cbd5e1", weight: 1.5, weightDark: 1 },
      { id: "wineRed", label: "ワインレッド", hex: "#9f2b3e", weight: 1.5, weightDark: 1 },
      { id: "pink", label: "ピンク", hex: "#e88ca5", weight: 1, weightDark: 0.5 },
      { id: "navyBlue", label: "ネイビーブルー", hex: "#2c4a7c", weight: 1.5, weightDark: 0.5 },
    ],
    hairStyles: {
      male: [
        { id: "short", label: "短髪", weight: 32 },
        { id: "spiky", label: "ツンツン", weight: 16 },
        { id: "center-part", label: "センター分け", weight: 12 },
        { id: "mash", label: "マッシュ", weight: 11 },
        { id: "slick-back", label: "オールバック", weight: 9 },
        { id: "buzz", label: "坊主", weight: 10 },
        { id: "long-hair", label: "ロン毛", weight: 5 },
        { id: "afro", label: "アフロ", weight: 3 },
        { id: "mohawk", label: "モヒカン", weight: 2 },
      ],
      female: [
        { id: "ponytail", label: "ポニーテール", weight: 24 },
        { id: "bob", label: "ボブ", weight: 18 },
        { id: "short-bob", label: "ショートボブ", weight: 16 },
        { id: "long-straight", label: "ロング", weight: 14 },
        { id: "wavy-long", label: "ゆるウェーブ", weight: 10 },
        { id: "side-tail", label: "サイドテール", weight: 7 },
        { id: "bun", label: "お団子", weight: 6 },
        { id: "twintails", label: "ツインテール", weight: 5 },
      ],
    },
    eyes: [
      { id: "normal", label: "標準", weight: 30 },
      { id: "determined", label: "熱血", weight: 20 },
      { id: "cool", label: "クール", weight: 16 },
      { id: "gentle", label: "たれ目", weight: 14 },
      { id: "bright", label: "パッチリ", weight: 12 },
      { id: "narrow", label: "糸目", weight: 8 },
    ],
    brows: [
      { id: "normal", label: "標準", weight: 40 },
      { id: "thick", label: "太眉", weight: 25 },
      { id: "fierce", label: "鋭い", weight: 20 },
      { id: "soft", label: "優しめ", weight: 15 },
    ],
    beards: [
      { id: "none", label: "なし", weight: 58 },
      { id: "stubble", label: "無精ヒゲ", weight: 16 },
      { id: "goatee", label: "あごヒゲ", weight: 9 },
      { id: "mustache", label: "口ヒゲ", weight: 7 },
      { id: "mustache-goatee", label: "口＋あごヒゲ", weight: 6 },
      { id: "full-beard", label: "フルビアード", weight: 4 },
    ],
    eyewears: [
      { id: "none", label: "なし", weight: 70 },
      { id: "square-glasses", label: "黒縁メガネ", weight: 9 },
      { id: "round-glasses", label: "丸メガネ", weight: 6 },
      { id: "sunglasses", label: "サングラス", weight: 8 },
      { id: "cap-goggles", label: "帽子ゴーグル", weight: 7 },
    ],
    gears: [
      { id: "eyeblack", label: "アイブラック", rate: 0.22 },
      { id: "necklace", label: "ネックレス", rate: 0.25 },
      { id: "bandage", label: "絆創膏", rate: 0 },
      { id: "bandana", label: "バンダナ", rate: 0.1 },
      { id: "bubblegum", label: "ガム風船", rate: 0.06 },
    ],
    marks: ["anger", "sweat", "heart", "idea", "gloom", "sparkle"],
    people: {
      kinds: ["manager", "coach", "reporter", "tabloid", "president", "realtor", "doctor", "oldMaster", "staff", "partner", "spouse", "child"],
      expressions: ["normal", "smile", "blush", "serious", "sad", "angry"],
      outfitColors: ["#2563eb", "#0ea5e9", "#16a34a", "#f59e0b", "#ec4899", "#8b5cf6", "#334155", "#0d9488", "#e11d48", "#64748b"],
      bgByKind: {
        manager: "#fed7aa",
        coach: "#ffedd5",
        reporter: "#fef08a",
        tabloid: "#e2e8f0",
        president: "#cbd5e1",
        realtor: "#dcfce7",
        doctor: "#e0f2fe",
        oldMaster: "#fef3c7",
        staff: "#e0f2fe",
        partner: "#fce7f3",
        spouse: "#fdf2f8",
        child: "#fef9c3",
      },
      partnerOutfits: {
        announcer: { outfitCategory: "formal", outfitStyle: "office-blazer", outfitColor: "#2563eb", bgColor: "#e0f2fe", wearCap: false, extras: { earrings: true } },
        childhood: { outfitCategory: "casual", outfitStyle: "hoodie", outfitColor: "#ec709b", bgColor: "#fce7f3", wearCap: false, extras: { hairRibbon: true } },
        shop: { outfitCategory: "work", outfitStyle: "shop-apron", outfitColor: "#d97706", bgColor: "#fef3c7", wearCap: false, extras: { headband: true } },
        fan: { outfitCategory: "uniform", outfitStyle: "jersey-solid", outfitColor: null, bgColor: "#fef9c3", wearCap: true, extras: {} },
        friend: { outfitCategory: "casual", outfitStyle: "cardigan", outfitColor: "#8b5cf6", bgColor: "#f3e8ff", wearCap: false, extras: { earrings: true, necklace: true } },
      },
      staffKinds: [
        { id: "nutrition", outfitCategory: "work", outfitStyle: "labcoat", outfitColor: "#f8fafc", extras: { clipboard: true } },
        { id: "trainer", outfitCategory: "casual", outfitStyle: "polo", outfitColor: "#0284c7", extras: { whistle: true } },
        { id: "therapist", outfitCategory: "work", outfitStyle: "scrubs", outfitColor: "#0d9488", extras: {} },
      ],
      childStages: [
        { id: "baby", maxAge: 2 },
        { id: "toddler", maxAge: 6 },
        { id: "elementary", maxAge: 12 },
        { id: "teen", maxAge: 99 },
      ],
    },
  },
  // ---- 経験点・極意のかけら・能力強化（2026-12-07 フェーズ1。hero/upgrade.js） ----
  // 練習・試合で経験点（力・速・変・技・心）とかけらを確定でため、好きなときに今の上限（capOf）まで能力を上げる・特能を覚える
  expGrowth: {
    keys: {
      f: ["str", "agi", "tec", "mnt"],
      p: ["str", "brk", "tec", "mnt"],
      twoWay: ["str", "agi", "brk", "tec", "mnt"],
    },
    labels: { str: "力", agi: "速", brk: "変", tec: "技", mnt: "心" },
    baseCostByVal: [
      { max: 59, cost: 8 },
      { max: 79, cost: 15 },
      { max: 89, cost: 25 },
      { max: 94, cost: 40 },
      { max: 100, cost: 60 },
    ],
    abCostMix: {
      contact:  { tec: 0.7, mnt: 0.3 },
      power:    { str: 0.8, tec: 0.2 },
      speed:    { agi: 0.8, str: 0.2 },
      arm:      { str: 0.5, agi: 0.3, tec: 0.2 },
      fielding: { agi: 0.5, tec: 0.5 },
      mental:   { mnt: 1.0 },
      velocity: { str: 0.8, tec: 0.2 },
      control:  { tec: 0.7, mnt: 0.3 },
      stamina:  { str: 0.6, mnt: 0.4 },
      breaking: { brk: 0.7, tec: 0.3 },
    },
    forteCostMul: { strong: 0.8, weak: 1.25 },
    // 練習で入る経験点の配分（比率として使う）。量は「前の練習の伸び × その能力の +1 の費用 × practiceExpScale」
    // ＝すぐ使えば前と同じ速さで伸びる。上限に届いていても経験点はたまる（2026-12-07 Claude：バランスを崩さないため）
    practiceBaseExp: {
      contact:  { tec: 22, mnt: 8 },
      power:    { str: 24, tec: 6 },
      speed:    { agi: 24, str: 6 },
      arm:      { str: 14, agi: 8, tec: 8 },
      fielding: { agi: 15, tec: 15 },
      mental:   { mnt: 26, tec: 6 },
      velocity: { str: 24, tec: 6 },
      control:  { tec: 22, mnt: 8 },
      stamina:  { str: 18, mnt: 12 },
      breaking: { brk: 22, tec: 8 },
    },
    practiceExpScale: 0.30,
    // 能力の値による経験点・伸びのブレーキ（[能力の値, 倍率]、間は直線でつなぐ。高いほど伸びが鈍る）
    highValueMul: [[52, 1.0], [68, 0.96], [76, 0.92], [80, 0.6], [84, 0.25], [90, 0.08], [100, 0.05]],
    // 成長の型×年齢の経験点倍率（[年齢, 倍率]、年齢の間は直線でつなぐ。練習・試合の両方に掛ける）
    typeAgeMul: {
      early:  [[18, 1.25], [22, 1.00], [25, 0.85], [28, 0.60]],
      normal: [[18, 0.95], [23, 0.85], [27, 1.00], [30, 0.80]],
      late:   [[18, 0.65], [24, 0.75], [28, 1.35], [32, 1.15]],
      genius: [[18, 1.25], [30, 1.15]],
    },
    // 試合に出た分の経験点（1試合あたり）。疲労が少ないほど満額（matchFatigueMul）
    matchBaseExp: {
      f: { str: 0.12, agi: 0.12, tec: 0.12, mnt: 0.12 },
      p: { str: 0.12, brk: 0.12, tec: 0.12, mnt: 0.12 },
    },
    childGiftMul: 3,
    matchFatigueMul: [
      { maxFatigue: 20, mul: 1.0 },
      { maxFatigue: 45, mul: 0.85 },
      { maxFatigue: 70, mul: 0.65 },
      { maxFatigue: 100, mul: 0.45 },
    ],
    // 練習の累計回数で栄光のかけら（生涯で1回ずつ）
    practiceShards: { s: [10, 20, 40], l: [30, 50] },
    // タイトル・表彰1つで栄光のかけら（大）、節目の記録で（小）
    titleShard: { kind: "glory", size: "l" },
    hintDiscount: [0, 0.2, 0.35, 0.5],
    shards: {
      kinds: [
        { id: "hobby",   name: "趣味のかけら", color: "#10b981" },
        { id: "bond",    name: "絆のかけら",   color: "#f43f5e" },
        { id: "town",    name: "街のかけら",   color: "#f59e0b" },
        { id: "glory",   name: "栄光のかけら", color: "#3b82f6" },
        { id: "rainbow", name: "虹のかけら",   color: "#a855f7", wild: true },
      ],
      exchange: { smallToLarge: 3, largeToRainbow: 2, smallToRainbowS: 3 },
      defaultSkillCost: {
        gradeUp:  { exp: 45,  shardSize: "s", shardCount: 1 },
        plus:     { exp: 65,  shardSize: "s", shardCount: 1 },
        minusDel: { exp: 80,  shardSize: "s", shardCount: 2 },
        super:    { exp: 160, shardSize: "l", shardCount: 2 },
      },
    },
  },

  lifeSystems: {
    hobbies: {
      rankLabels: ["未", "D", "C", "B", "A", "S"],
      rankNeed: [40, 100, 150, 250, 400],
      toolTiers: [
        { tier: 0, label: "レンタル", gain: 22, maxRank: 2 },
        { tier: 1, label: "★1 入門",  gain: 34, maxRank: 3 },
        { tier: 2, label: "★2 本格",  gain: 50, maxRank: 4 },
        { tier: 3, label: "★3 逸品",  gain: 72, maxRank: 5 },
      ],
      tournamentWeeks: [40, 41, 42, 43, 44],
      defs: [
        {
          id: "darts", name: "ダーツ", cost: 1, rec: 10, exp: { tec: 14, mnt: 10 },
          superHint: "pinpointMachine", desc: "安く始められ、手先の繊細さと集中力を養う",
          tools: [null, { name: "マイダーツ入門", price: 5 }, { name: "タングステン本格バレル", price: 35 }, { name: "名匠削り出し逸品ダーツ", price: 220 }],
        },
        {
          id: "reading", name: "読書", cost: 1, rec: 12, exp: { mnt: 18, tec: 8 },
          superHint: "hawkEye", desc: "コスパ最強。思考力と配球・選球のひらめきが伸びる",
          tools: [null, { name: "革のブックカバー", price: 5 }, { name: "特注リーディングチェア", price: 40 }, { name: "書斎アンティーク書棚", price: 240 }],
        },
        {
          id: "fishing", name: "釣り", cost: 2, rec: 16, exp: { mnt: 14, agi: 12 },
          superHint: "curveMaster", desc: "海や川でリフレッシュ。待つ力と反射神経が上がる",
          tools: [null, { name: "入門カーボンロッド", price: 10 }, { name: "本格オフショアリール", price: 55 }, { name: "伝説の竹竿・極", price: 280 }],
        },
        {
          id: "cooking", name: "料理", cost: 2, rec: 18, exp: { str: 12, tec: 14 },
          superHint: "ironBody", desc: "体力回復が高め。食事管理で頑丈な体を作る",
          tools: [null, { name: "鉄のマイフライパン", price: 12 }, { name: "堺の本格和包丁セット", price: 65 }, { name: "三ツ星仕様キッチン一式", price: 320 }],
        },
        {
          id: "music", name: "楽器", cost: 3, rec: 14, exp: { agi: 14, brk: 14 },
          superHint: "razorBreak", desc: "リズム感と指先の器用さが磨かれる",
          tools: [null, { name: "入門アコギ", price: 15 }, { name: "ヴィンテージ本格モデル", price: 80 }, { name: "世界的名工の逸品楽器", price: 360 }],
        },
        {
          id: "golf", name: "ゴルフ", cost: 6, rec: 12, exp: { str: 18, mnt: 14 },
          superHint: "pulledThunder", desc: "費用は高いがスイング軌道と人脈が一気に広がる",
          tools: [null, { name: "ハーフクラブセット", price: 20 }, { name: "カスタムフルセット", price: 110 }, { name: "黄金鍛造プロモデル", price: 450 }],
        },
        {
          id: "antique", name: "骨董", cost: 8, rec: 8, exp: { mnt: 22, tec: 14 },
          superHint: "noHomerWall", desc: "ランクB以上で職人の工房・オークションの真贋ヒントが見える",
          tools: [null, { name: "鑑定ルーペ", price: 25 }, { name: "古美術目録セット", price: 120 }, { name: "極上の鑑定士トランク", price: 500 }],
        },
      ],
    },
    craft: {
      fakeChance: 0.25,
      revealChanceByNextTier: { 2: 0.5, 3: 1.0, 4: 1.0 },
      rescueMentalExp: 80,
      materials: [
        { id: "wood",    name: "極上の名木",   spotPref: "hokkaido", spotName: "北の植樹の森",     actCost: 10, needProg: 3, donateCost: 200 },
        { id: "leather", name: "最高級の原革", spotPref: "miyagi",   spotName: "みちのくこまい牧場", actCost: 10, needProg: 3, donateCost: 200 },
        { id: "resin",   name: "超軽量新素材", spotPref: "kanagawa", spotName: "ベイ先端素材ラボ",   actCost: 10, needProg: 3, donateCost: 200 },
      ],
      workshops: [
        {
          id: "bat", name: "六甲バット工房", prefId: "hyogo", matId: "wood", itemLabel: "専用モデルバット",
          makeCost: 60, upCosts: [0, 30, 60, 120],
          bonuses: [null, { power: 2, contact: 1, expMul: 0.05 }, { power: 4, contact: 2, expMul: 0.10 }, { power: 6, contact: 4, expMul: 0.18 }, { power: 8, contact: 6, expMul: 0.25 }],
          superHint: "fastballCrusher",
        },
        {
          id: "glove", name: "なにわ革グラブ工房", prefId: "osaka", matId: "leather", itemLabel: "専用モデルグラブ",
          makeCost: 60, upCosts: [0, 30, 60, 120],
          bonuses: [null, { fielding: 2, control: 2, expMul: 0.05 }, { fielding: 4, control: 4, expMul: 0.10 }, { fielding: 6, control: 6, expMul: 0.18 }, { fielding: 8, control: 8, expMul: 0.25 }],
          superHint: "fieldWizard",
        },
        {
          id: "spike", name: "駿河スパイク工房", prefId: "shizuoka", matId: "resin", itemLabel: "専用モデルスパイク",
          makeCost: 60, upCosts: [0, 30, 60, 120],
          bonuses: [null, { speed: 2, velocity: 1, expMul: 0.05 }, { speed: 4, velocity: 2, expMul: 0.10 }, { speed: 6, velocity: 4, expMul: 0.18 }, { speed: 8, velocity: 6, expMul: 0.25 }],
          superHint: "sonicLegs",
        },
      ],
      firstNames: ["源蔵", "鉄五郎", "勘吉", "正宗", "弥助", "匠太郎", "龍二", "宗一郎"],
      lastNames:  ["黒田", "白石", "鍛冶", "木下", "革島", "針生", "匠田", "駒沢"],
    },
    lab: {
      branchUnlockInvest: 2000,
      homeBreakthroughInvest: 10000,
      analysisCost: 80,
      analysisWeeks: 10,
      analysisMul: 0.35,
      analysisYearlyCap: 2,
      missionCost: 1000,
      missionWeeks: 10,
      potLimitBreakCost: 20000,
      potLimitBreakFrom: 80,
      potLimitBreakCostMul: 0.4,
      extremeTheoryCost: 30000,
      extremeTheoryExpBoost: 0.60,
      antiAgingCost: 200,
      antiAgingDeclineMul: 0.5, // アンチエイジング解析をした年の衰えの倍率
      antiAgingInjuryMul: 0.7,  // その年のケガの確率の倍率
      breakResearchCost: 150,
      breakResearchRates: [0.65, 0.85, 1.0],
    },
  },

  items: {
    maxStack: 5,
    maxUsesPerWeek: 1,
    gift: { minFans: 5000, chance: 0.03, pool: ["drink", "protein"] },
    keyItems: [
      { id: "legendNote", name: "伝説の練習ノート", svgId: "legendNote", emoji: "📓", desc: "秘境の特訓で使うと成功率が95%になる（使うとなくなる・1冊まで）", source: "先輩の最後の教え・ウインターリーグの大活躍", consumable: true, effect: { mountainCampSuccess: true } },
      { id: "captainBand", name: "主将の腕章", svgId: "captain", emoji: "🎖️", desc: "監督の信頼度が下がるときの幅 ×0.8", source: "キャプテンに任命されたとき", effect: { trustLossMul: 0.8 } },
      { id: "intlMedal", name: "代表の金メダル", svgId: "intl-goldMedal", emoji: "🥇", desc: "やる気が下がる速さ ×0.8", source: "国際大会で優勝したとき", effect: { motivationDropMul: 0.8 } },
      { id: "championRing", name: "日本一のリング", svgId: "ring-3", emoji: "💍", desc: "練習の伸び ×1.02", source: "ポストシーズンで優勝したとき（1つ目だけ）", effect: { growthMul: 1.02 } },
      { id: "rookieBall", name: "初ヒットのボール", svgId: "milestoneBall", svgNumber: 1, emoji: "⚾", desc: "一軍で初安打（投手は初勝利か初セーブ）を記念した思い出の品", source: "一軍で初安打（投手は初勝利か初セーブ）のとき", effect: {} },
      { id: "recordBall", name: "記録のボール", svgId: "milestoneBall", emoji: "⚾", desc: "リーグ記録を更新した栄光の記念ボール", source: "リーグ記録を更新したとき", effect: {} },
    ],
    consumables: [
      { id: "drink", name: "栄養ドリンク", emoji: "🥤", price: 30, desc: "使った週：疲労 −20", effect: { fatigue: -20 } },
      { id: "protein", name: "プロテイン", emoji: "🥛", price: 50, desc: "使った週：練習の伸び ×1.2", effect: { growthMul: 1.2 } },
      { id: "massage", name: "マッサージ券", emoji: "💆", price: 80, desc: "使った週：疲労 −40、体調が1段上がる確率 30%", effect: { fatigue: -40, conditionUpChance: 0.3 } },
      { id: "charm", name: "必勝祈願のお守り", emoji: "🧧", price: 100, desc: "使ってから4週：ケガのしやすさ ×0.7", effect: { injuryMul: 0.7, durationWeeks: 4 } },
    ],
    shelf: {
      collapseAt: 8,
      milestones: {
        f: [
          { key: "h", label: "安打", list: [500, 1000, 1500, 2000, 2500, 3000] },
          { key: "hr", label: "本塁打", list: [100, 200, 300, 400, 500, 600, 700, 800] },
        ],
        p: [
          { key: "w", label: "勝", list: [50, 100, 150, 200] },
          { key: "so", label: "奪三振", list: [500, 1000, 1500, 2000, 2500, 3000] },
          { key: "sv", label: "セーブ", list: [100, 200, 250, 300] },
        ],
      },
    },
  },

  outing: {
    familiarity: {
      // Lv.1(0pt) / Lv.2(3pt) / Lv.3(7pt) / Lv.4(12pt) / Lv.5(20pt)
      thresholds: [0, 3, 7, 12, 20],
      awayMul: 2,          // 遠征先の街はなじみ度獲得2倍
      lv5Discount: 0.8,    // Lv.5「街の顔」で施設料金20%オフ
      lv5GiftChance: 0.25, // Lv.5訪問時に差し入れ（疲労回復）発生率
    },
    invite: {
      costMul: 1.6,
      refuseChance: 0.15,
      affinityGain: 4,
      trustGain: 4,
    },
    stroll: {
      famGain: 2,
      goodChance: 0.75,
    },
    lifeGoods: [
      { id: "pillow", name: "安眠オーダーまくら", price: 50, desc: "遠征週の休養回復 +15", flag: "hasPillow" },
      { id: "hinoki", name: "ひのき風呂リフォーム", price: 200, desc: "ホーム週の休養回復 +15（一戸建て以上）", flag: "hasHinoki", minHome: 3 },
      { id: "jet", name: "プライベートジェット", price: 50000, desc: "オフ・空き週に全エリアのマップへ移動可能", flag: "hasPrivateJet", minSalary: 30000 },
    ],
    books: [
      { id: "bk_contact", name: "ミートの極意書", price: 5, target: "self", exp: { tec: 30, mnt: 10 }, desc: "技+30・心+10" },
      { id: "bk_power", name: "フルスイング論", price: 5, target: "self", exp: { str: 30, tec: 10 }, desc: "力+30・技+10" },
      { id: "bk_speed", name: "盗塁と走塁の科学", price: 5, target: "self", exp: { agi: 30, mnt: 10 }, desc: "速+30・心+10" },
      { id: "bk_break", name: "魔球の変化学", price: 5, target: "self", exp: { brk: 30, tec: 10 }, desc: "変+30・技+10" },
      { id: "bk_mental", name: "不動心のつくり方", price: 5, target: "self", exp: { mnt: 38 }, desc: "心+38" },
      { id: "bk_gift_c", name: "名捕手ノート", price: 5, target: "mate", mateGain: 3, desc: "仲間に贈ると守備・配球と親密度UP" },
      { id: "bk_gift_b", name: "強打者への道", price: 5, target: "mate", mateGain: 3, desc: "仲間に贈ると打撃と親密度UP" },
      { id: "bk_gift_p", name: "エースの心得", price: 5, target: "mate", mateGain: 3, desc: "仲間に贈ると投球と親密度UP" },
    ],
    // 全都道府県マップに共通配置される行き先テンプレート
    commonSpots: {
      stroll: { type: "stroll", name: "商店街をぶらつく", lv: 1, cost: 0, rec: 5, exp: { mnt: 8 }, desc: "なじみ度+2。偶然の出会いや掘り出し物も" },
      book: { type: "book", name: "コマイ書店", lv: 1, cost: 5, rec: 8, exp: { mnt: 12 }, desc: "自分用の本や仲間への指南書を購入" },
      shrine: { type: "shrine", name: "ご当地神社", lv: 1, cost: 1, rec: 12, exp: { mnt: 15 }, desc: "願掛けで調子UP＆運試し" },
      mall: { type: "mall", name: "コマイモール", lv: 2, cost: 5, rec: 10, exp: { tec: 8 }, desc: "おみやげ・生活アイテム・趣味道具" },
      lab: { type: "lab", name: "コマイ科学ラボ", lv: 4, cost: 80, rec: 0, exp: { tec: 35, mnt: 25 }, desc: "動作解析＆ご当地極意特能の研究拠点" },
    },
    prefectures: [
      {
        id: "hokkaido",
        name: "北海道",
        terrain: "grid",
        theme: "#38bdf8",
        landmarks: ["clockTower", "tvTower", "pineTrees"],
        labSkills: ["hitArtist", "pinpointMachine", "laserCanon"],
        gourmet: [
          { id: "g_hk_1", name: "こまいスープカレー", lv: 1, cost: 2, rec: 22, exp: { str: 8, mnt: 10 }, desc: "スパイスの香りで疲れが吹き飛ぶ定番の一皿" },
          { id: "g_hk_2", name: "裏路地の極上ジンギスカン", lv: 3, cost: 5, rec: 34, exp: { str: 20, mnt: 12 }, desc: "常連しか知らない名店。パワーと気力が湧く" },
        ],
        souvenirs: [
          { id: "sv_hk_1", name: "こまい雪原バタークッキー", price: 1, power: 3, desc: "誰に渡しても喜ばれる北の定番菓子" },
          { id: "sv_hk_2", name: "特選毛ガニ直送便", price: 5, power: 8, desc: "自宅や監督に送ると大絶賛される豪華便" },
        ],
        specialSpot: { id: "sp_hk", type: "material", icon: "forest", name: "北の植樹の森", lv: 3, cost: 10, rec: 12, exp: { str: 16, mnt: 14 }, desc: "名木を育てる活動（オーダーバット素材の拠点）" },
        pins: [
          { spotKey: "stroll", x: 185, y: 185 },
          { spotKey: "g1", x: 95, y: 140 },
          { spotKey: "book", x: 275, y: 130 },
          { spotKey: "mall", x: 285, y: 245 },
          { spotKey: "g2", x: 80, y: 255 },
          { spotKey: "special", x: 165, y: 85 },
          { spotKey: "lab", x: 210, y: 295 },
        ],
      },
      {
        id: "miyagi",
        name: "宮城",
        terrain: "castle",
        theme: "#10b981",
        landmarks: ["castle", "zelkova", "hills"],
        labSkills: ["iceHeart", "gapSlicer", "fastballCrusher"],
        gourmet: [
          { id: "g_mg_1", name: "厚切り炭火牛タン定食", lv: 1, cost: 2, rec: 24, exp: { str: 14, mnt: 6 }, desc: "香ばしい厚切りタンと麦飯で体力回復" },
          { id: "g_mg_2", name: "老舗割烹のせり鍋", lv: 3, cost: 5, rec: 34, exp: { mnt: 20, tec: 12 }, desc: "根っこまで旨い出汁で心身ともに整う" },
        ],
        souvenirs: [
          { id: "sv_mg_1", name: "こまい枝豆あん餅", price: 1, power: 3, desc: "枝豆の優しい甘さが人気の手土産" },
          { id: "sv_mg_2", name: "熟成牛タン桐箱セット", price: 5, power: 8, desc: "先輩や監督の目が輝く極上ギフト" },
        ],
        specialSpot: { id: "sp_mg", type: "material", icon: "ranch", name: "みちのくこまい牧場", lv: 3, cost: 10, rec: 18, exp: { str: 14, agi: 14 }, desc: "良質な革を育む牧場（グラブ素材の拠点）" },
        pins: [
          { spotKey: "stroll", x: 190, y: 190 },
          { spotKey: "g1", x: 105, y: 150 },
          { spotKey: "shrine", x: 280, y: 115 },
          { spotKey: "mall", x: 280, y: 255 },
          { spotKey: "g2", x: 85, y: 265 },
          { spotKey: "special", x: 145, y: 90 },
          { spotKey: "lab", x: 210, y: 300 },
        ],
      },
      {
        id: "saitama",
        name: "埼玉",
        terrain: "castle",
        theme: "#6366f1",
        landmarks: ["bellTower", "greenHills", "domeRoof"],
        labSkills: ["monsterHeavy", "pulledThunder", "ironBody"],
        gourmet: [
          { id: "g_st_1", name: "肉汁こまいうどん", lv: 1, cost: 1, rec: 22, exp: { str: 10, agi: 8 }, desc: "コシの強い極太麺でコスパ抜群" },
          { id: "g_st_2", name: "蔵のまちの老舗うな重", lv: 3, cost: 5, rec: 38, exp: { str: 22, mnt: 12 }, desc: "秘伝のタレでスタミナ全開になる名店" },
        ],
        souvenirs: [
          { id: "sv_st_1", name: "こまい炭火醤油せんべい", price: 1, power: 3, desc: "パリッと香ばしい手焼きせんべい" },
          { id: "sv_st_2", name: "こまい特上新茶セット", price: 5, power: 8, desc: "上品な香りで目上の人に喜ばれる逸品" },
        ],
        specialSpot: { id: "sp_st", type: "hobby", icon: "cooking", name: "こまいアスリート料理教室", lv: 2, cost: 2, rec: 18, exp: { str: 12, tec: 14 }, desc: "体づくりの食事術を学べる人気の料理教室" },
        pins: [
          { spotKey: "stroll", x: 185, y: 180 },
          { spotKey: "g1", x: 95, y: 145 },
          { spotKey: "book", x: 275, y: 135 },
          { spotKey: "mall", x: 280, y: 245 },
          { spotKey: "g2", x: 90, y: 260 },
          { spotKey: "special", x: 175, y: 90 },
          { spotKey: "lab", x: 215, y: 295 },
        ],
      },
      {
        id: "chiba",
        name: "千葉",
        terrain: "port",
        theme: "#0ea5e9",
        landmarks: ["bayBridge", "lighthouse", "palmBay"],
        labSkills: ["leftyHunter", "noHomerWall", "bulletLiner"],
        gourmet: [
          { id: "g_cb_1", name: "漁港のなめろう丼", lv: 1, cost: 2, rec: 22, exp: { tec: 12, agi: 8 }, desc: "新鮮な青魚を味噌で叩いた漁師メシ" },
          { id: "g_cb_2", name: "海辺の伊勢海老炭火焼", lv: 3, cost: 5, rec: 34, exp: { str: 18, tec: 14 }, desc: "潮風を感じながら味わう贅沢な隠れ家" },
        ],
        souvenirs: [
          { id: "sv_cb_1", name: "殻付きこまい落花生", price: 1, power: 3, desc: "香ばしさが止まらない地元名産" },
          { id: "sv_cb_2", name: "潮風びわゼリー木箱", price: 5, power: 8, desc: "彼女や家族のテンションが上がる高級菓子" },
        ],
        specialSpot: { id: "sp_cb", type: "hobby", icon: "fishing", name: "海風の釣り桟橋", lv: 2, cost: 2, rec: 18, exp: { mnt: 16, tec: 10 }, desc: "潮風でリフレッシュできる海釣りスポット" },
        pins: [
          { spotKey: "stroll", x: 180, y: 175 },
          { spotKey: "g1", x: 90, y: 155 },
          { spotKey: "shrine", x: 270, y: 120 },
          { spotKey: "mall", x: 285, y: 225 },
          { spotKey: "g2", x: 105, y: 260 },
          { spotKey: "special", x: 215, y: 290 },
          { spotKey: "lab", x: 150, y: 90 },
        ],
      },
      {
        id: "tokyo",
        name: "東京",
        terrain: "grid",
        theme: "#ef4444",
        landmarks: ["redTower", "skyscrapers", "stationGate"],
        labSkills: ["grandStar", "legendWalkoff", "ironSoul"],
        gourmet: [
          { id: "g_tk_1", name: "下町のもんじゃ焼き", lv: 1, cost: 2, rec: 22, exp: { tec: 12, mnt: 8 }, desc: "鉄板を囲んで仲間と語らう大衆の味" },
          { id: "g_tk_2", name: "都心のカウンター鮨", lv: 3, cost: 6, rec: 36, exp: { tec: 20, mnt: 18 }, desc: "一流の空気に触れて集中力が研ぎ澄まされる" },
        ],
        souvenirs: [
          { id: "sv_tk_1", name: "こまい特製バターサンド", price: 1, power: 3, desc: "駅ナカで手軽に買える都心の定番菓子" },
          { id: "sv_tk_2", name: "老舗こまい金箔羊羹", price: 5, power: 8, desc: "重厚感たっぷりの贈答用名菓" },
        ],
        specialSpot: { id: "sp_tk", type: "auction", icon: "auction", name: "コマイ・オークション東京", lv: 3, cost: 5, rec: 8, exp: { mnt: 18, tec: 12 }, desc: "逸品や骨董が集う大都市の競売会場" },
        pins: [
          { spotKey: "stroll", x: 185, y: 185 },
          { spotKey: "g1", x: 95, y: 140 },
          { spotKey: "book", x: 275, y: 125 },
          { spotKey: "mall", x: 285, y: 240 },
          { spotKey: "g2", x: 90, y: 260 },
          { spotKey: "special", x: 185, y: 88 },
          { spotKey: "lab", x: 215, y: 298 },
        ],
      },
      {
        id: "kanagawa",
        name: "神奈川",
        terrain: "port",
        theme: "#2563eb",
        landmarks: ["ferrisWheel", "brickWarehouse", "bayBridge"],
        labSkills: ["leftySeal", "hawkEye", "curveMaster"],
        gourmet: [
          { id: "g_kn_1", name: "港町の中華街ランチ", lv: 1, cost: 2, rec: 24, exp: { str: 10, tec: 10 }, desc: "焼売とチャーハンで元気が出る定番店" },
          { id: "g_kn_2", name: "海を望む洋食グリル", lv: 3, cost: 5, rec: 34, exp: { tec: 18, mnt: 16 }, desc: "夜景が美しく、デートにも最適の名店" },
        ],
        souvenirs: [
          { id: "sv_kn_1", name: "港こまい特製焼売", price: 1, power: 3, desc: "冷めても美味しい港町の名物おみやげ" },
          { id: "sv_kn_2", name: "港町こまい紅茶缶セット", price: 5, power: 8, desc: "おしゃれな缶入りで彼女の評価急上昇" },
        ],
        specialSpot: { id: "sp_kn", type: "material", icon: "labMat", name: "ベイ先端素材ラボ", lv: 3, cost: 10, rec: 8, exp: { agi: 16, tec: 16 }, desc: "超軽量素材を開発する工房（スパイク素材の拠点）" },
        pins: [
          { spotKey: "stroll", x: 185, y: 175 },
          { spotKey: "g1", x: 95, y: 145 },
          { spotKey: "book", x: 275, y: 125 },
          { spotKey: "mall", x: 280, y: 225 },
          { spotKey: "g2", x: 95, y: 255 },
          { spotKey: "special", x: 220, y: 288 },
          { spotKey: "lab", x: 155, y: 88 },
        ],
      },
      {
        id: "aichi",
        name: "愛知",
        terrain: "grid",
        theme: "#f59e0b",
        landmarks: ["goldenCastle", "tvTower", "skyscrapers"],
        labSkills: ["fieldWizard", "unyieldingBat", "doublePlayTrap"],
        gourmet: [
          { id: "g_ac_1", name: "濃厚みそカツ定食", lv: 1, cost: 2, rec: 24, exp: { str: 14, tec: 6 }, desc: "赤味噌ダレが白米を呼ぶガッツリ系" },
          { id: "g_ac_2", name: "名代ひつまぶし本家", lv: 3, cost: 5, rec: 38, exp: { str: 18, mnt: 16 }, desc: "三度楽しめる絶品うなぎで疲労回復" },
        ],
        souvenirs: [
          { id: "sv_ac_1", name: "こまい海老せんべい", price: 1, power: 3, desc: "濃厚な海老の風味で万人受けする品" },
          { id: "sv_ac_2", name: "こまい秘伝手羽先重", price: 5, power: 8, desc: "チームメイトや先輩と盛り上がる一品" },
        ],
        specialSpot: { id: "sp_ac", type: "hobby", icon: "golf", name: "尾張こまいカントリークラブ", lv: 2, cost: 6, rec: 14, exp: { str: 14, mnt: 14 }, desc: "人脈も広がる本格ゴルフ場" },
        pins: [
          { spotKey: "stroll", x: 185, y: 185 },
          { spotKey: "g1", x: 95, y: 140 },
          { spotKey: "shrine", x: 275, y: 125 },
          { spotKey: "mall", x: 285, y: 245 },
          { spotKey: "g2", x: 90, y: 260 },
          { spotKey: "special", x: 180, y: 88 },
          { spotKey: "lab", x: 215, y: 298 },
        ],
      },
      {
        id: "osaka",
        name: "大阪",
        terrain: "river",
        theme: "#f97316",
        landmarks: ["tsutenTower", "riverBridge", "neonSign"],
        labSkills: ["sonicLegs", "razorBreak", "grandStar"],
        gourmet: [
          { id: "g_os_1", name: "人情お好み焼き・こまい", lv: 1, cost: 1, rec: 22, exp: { str: 10, mnt: 10 }, desc: "ソースの香りと店主のツッコミで元気倍増" },
          { id: "g_os_2", name: "石畳横丁の串カツ名店", lv: 3, cost: 5, rec: 34, exp: { agi: 18, tec: 16 }, desc: "揚げたての創作串が絶品の大人の隠れ家" },
        ],
        souvenirs: [
          { id: "sv_os_1", name: "アツアツこまい豚まん", price: 1, power: 3, desc: "差し入れにすればロッカーが沸く定番" },
          { id: "sv_os_2", name: "特選こまい昆布だし箱", price: 5, power: 8, desc: "料理好きな彼女や家族に大ヒット" },
        ],
        specialSpot: { id: "sp_os", type: "craft", icon: "craft", name: "なにわ革グラブ工房", lv: 3, cost: 20, rec: 5, exp: { tec: 22, agi: 12 }, desc: "球界屈指の職人が構えるグラブ工房" },
        pins: [
          { spotKey: "stroll", x: 185, y: 180 },
          { spotKey: "g1", x: 95, y: 135 },
          { spotKey: "book", x: 278, y: 125 },
          { spotKey: "mall", x: 280, y: 245 },
          { spotKey: "g2", x: 92, y: 255 },
          { spotKey: "special", x: 180, y: 88 },
          { spotKey: "lab", x: 215, y: 295 },
        ],
      },
      {
        id: "hyogo",
        name: "兵庫",
        terrain: "port",
        theme: "#eab308",
        landmarks: ["portTower", "mountain", "brickWarehouse"],
        labSkills: ["ironBody", "fastballCrusher", "monsterHeavy"],
        gourmet: [
          { id: "g_hg_1", name: "ふわふわこまい玉子焼き", lv: 1, cost: 1, rec: 22, exp: { tec: 10, mnt: 10 }, desc: "やわらか生地を出汁でいただく優しい味" },
          { id: "g_hg_2", name: "異人街通りの鉄板ステーキ", lv: 3, cost: 6, rec: 36, exp: { str: 24, mnt: 12 }, desc: "口の中でとろける極上赤身でパワー爆発" },
        ],
        souvenirs: [
          { id: "sv_hg_1", name: "港町こまいカスタードプリン", price: 1, power: 3, desc: "なめらか食感の港町スイーツ" },
          { id: "sv_hg_2", name: "特選霜降り赤身ロースト", price: 5, power: 8, desc: "勝負前の監督や家族への切り札" },
        ],
        specialSpot: { id: "sp_hg", type: "craft", icon: "craft", name: "六甲バット工房", lv: 3, cost: 20, rec: 5, exp: { str: 22, tec: 12 }, desc: "削り出し一筋、伝説のバット職人の工房" },
        pins: [
          { spotKey: "stroll", x: 185, y: 178 },
          { spotKey: "g1", x: 95, y: 145 },
          { spotKey: "shrine", x: 275, y: 120 },
          { spotKey: "mall", x: 282, y: 228 },
          { spotKey: "g2", x: 95, y: 258 },
          { spotKey: "special", x: 165, y: 88 },
          { spotKey: "lab", x: 220, y: 290 },
        ],
      },
      {
        id: "hiroshima",
        name: "広島",
        terrain: "river",
        theme: "#dc2626",
        landmarks: ["torii", "riverBridge", "hills"],
        labSkills: ["razorBreak", "laserCanon", "sonicLegs"],
        gourmet: [
          { id: "g_hr_1", name: "鉄板重ね焼きそば入り", lv: 1, cost: 1, rec: 24, exp: { agi: 12, str: 8 }, desc: "キャベツたっぷりでスタミナ満点" },
          { id: "g_hr_2", name: "瀬戸内の焼き牡蠣酒場", lv: 3, cost: 5, rec: 34, exp: { brk: 18, mnt: 16 }, desc: "海のミルクで疲れが抜ける隠れた名店" },
        ],
        souvenirs: [
          { id: "sv_hr_1", name: "こまい紅葉あん饅頭", price: 1, power: 3, desc: "こしあん・抹茶・チョコの定番セット" },
          { id: "sv_hr_2", name: "海辺の柑橘＆牡蠣燻製", price: 5, power: 8, desc: "お酒好きの先輩に大ウケの逸品" },
        ],
        specialSpot: { id: "sp_hr", type: "hobby", icon: "darts", name: "川沿いダーツ＆音楽堂", lv: 2, cost: 2, rec: 14, exp: { tec: 16, mnt: 12 }, desc: "序盤から安く通える集中力スポット" },
        pins: [
          { spotKey: "stroll", x: 185, y: 180 },
          { spotKey: "g1", x: 95, y: 138 },
          { spotKey: "book", x: 275, y: 125 },
          { spotKey: "mall", x: 282, y: 245 },
          { spotKey: "g2", x: 92, y: 258 },
          { spotKey: "special", x: 175, y: 88 },
          { spotKey: "lab", x: 215, y: 295 },
        ],
      },
      {
        id: "fukuoka",
        name: "福岡",
        terrain: "port",
        theme: "#facc15",
        landmarks: ["seaTower", "yataiRow", "bayBridge"],
        labSkills: ["pulledThunder", "pinpointMachine", "ironSoul"],
        gourmet: [
          { id: "g_fk_1", name: "川端の屋台とんこつ", lv: 1, cost: 1, rec: 22, exp: { str: 10, agi: 10 }, desc: "替え玉必至。他球団選手と鉢合わせすることも" },
          { id: "g_fk_2", name: "老舗の極上もつ鍋処", lv: 3, cost: 5, rec: 36, exp: { str: 20, mnt: 16 }, desc: "ぷりぷりモツとニンニクで翌週の調子が上向く" },
        ],
        souvenirs: [
          { id: "sv_fk_1", name: "こまいしっとりミルク饅頭", price: 1, power: 3, desc: "なめらか餡で誰に贈っても外さない土産" },
          { id: "sv_fk_2", name: "特選辛子明太子木箱", price: 5, power: 8, desc: "誰に渡しても大感謝される九州の切り札" },
        ],
        specialSpot: { id: "sp_fk", type: "auction", icon: "auction", name: "九州オークション＆骨董市", lv: 3, cost: 5, rec: 8, exp: { mnt: 18, tec: 14 }, desc: "珍品や名器が並ぶ西の競売スポット" },
        pins: [
          { spotKey: "stroll", x: 185, y: 176 },
          { spotKey: "g1", x: 95, y: 145 },
          { spotKey: "book", x: 275, y: 125 },
          { spotKey: "mall", x: 282, y: 228 },
          { spotKey: "g2", x: 95, y: 258 },
          { spotKey: "special", x: 218, y: 288 },
          { spotKey: "lab", x: 160, y: 88 },
        ],
      },
      {
        id: "niigata", name: "新潟", terrain: "river", theme: "#06b6d4",
        landmarks: ["archBridge", "seaTower", "hills"],
        labSkills: ["hitArtist", "iceHeart", "curveMaster"],
        gourmet: [
          { id: "g_ng_1", name: "へぎこまい蕎麦＆タレカツ", lv: 1, cost: 2, rec: 24, exp: { tec: 12, str: 8 }, desc: "つるっと喉ごしの良い蕎麦と甘辛カツで回復" },
          { id: "g_ng_2", name: "日本海のどぐろ囲炉裏焼き", lv: 3, cost: 5, rec: 36, exp: { mnt: 20, tec: 16 }, desc: "脂の乗った白身と新米で心身が研ぎ澄まされる" },
        ],
        souvenirs: [
          { id: "sv_ng_1", name: "笹だんご詰め合わせ", price: 1, power: 3, desc: "よもぎの香りが広がる昔ながらの銘菓" },
          { id: "sv_ng_2", name: "雪室熟成こしひかり＆地酒", price: 5, power: 8, desc: "監督や先輩から絶賛される北国の極上ギフト" },
        ],
        specialSpot: { id: "sp_ng", type: "hobby", icon: "fishing", name: "信濃川リバーサイド釣場", lv: 2, cost: 2, rec: 18, exp: { mnt: 16, agi: 10 }, desc: "大河の風に吹かれて集中力を養う釣り場" },
        pins: [
          { spotKey: "stroll", x: 185, y: 180 }, { spotKey: "g1", x: 95, y: 138 },  { spotKey: "book", x: 275, y: 125 },
          { spotKey: "mall", x: 282, y: 245 },   { spotKey: "g2", x: 92, y: 258 },  { spotKey: "special", x: 175, y: 88 },
          { spotKey: "lab", x: 215, y: 295 },
        ],
      },
      {
        id: "shizuoka", name: "静岡", terrain: "port", theme: "#22c55e",
        landmarks: ["castle", "bayBridge", "pineTrees"],
        labSkills: ["sonicLegs", "laserCanon", "bulletLiner"],
        gourmet: [
          { id: "g_sz_1", name: "黒出汁こまいおでん横丁", lv: 1, cost: 1, rec: 22, exp: { mnt: 10, agi: 10 }, desc: "だし粉たっぷり。常連と肩を並べる名物横丁" },
          { id: "g_sz_2", name: "駿河湾の桜えび＆生しらす懐石", lv: 3, cost: 5, rec: 36, exp: { agi: 20, tec: 16 }, desc: "獲れたての海の幸でキレとスピードが増す名店" },
        ],
        souvenirs: [
          { id: "sv_sz_1", name: "こまい茶＆うなぎの焼き菓子", price: 1, power: 3, desc: "移動のお供にも喜ばれる東海の定番土産" },
          { id: "sv_sz_2", name: "特選マスクメロン木箱", price: 5, power: 8, desc: "彼女や家族の目が輝く最高級フルーツ" },
        ],
        specialSpot: { id: "sp_sz", type: "craft", icon: "craft", name: "駿河スパイク工房", lv: 3, cost: 20, rec: 5, exp: { agi: 22, str: 12 }, desc: "足に吸いつく特注スパイク職人の工房" },
        pins: [
          { spotKey: "stroll", x: 185, y: 178 }, { spotKey: "g1", x: 95, y: 145 },  { spotKey: "shrine", x: 275, y: 120 },
          { spotKey: "mall", x: 282, y: 228 },   { spotKey: "g2", x: 95, y: 258 },  { spotKey: "special", x: 165, y: 88 },
          { spotKey: "lab", x: 220, y: 290 },
        ],
      },
      {
        id: "ehime", name: "愛媛", terrain: "castle", theme: "#f97316",
        landmarks: ["castle", "clockTower", "hills"],
        labSkills: ["fieldWizard", "hawkEye", "noHomerWall"],
        gourmet: [
          { id: "g_eh_1", name: "宇和島風こまい鯛めし", lv: 1, cost: 2, rec: 24, exp: { tec: 14, mnt: 8 }, desc: "ぷりぷりの鯛と卵ダレが絶妙な名物丼" },
          { id: "g_eh_2", name: "城下町の極上瀬戸内会席", lv: 3, cost: 5, rec: 36, exp: { mnt: 18, brk: 18 }, desc: "静かな座敷で味わう瀬戸内の旬。心が整う" },
        ],
        souvenirs: [
          { id: "sv_eh_1", name: "みかんタルト詰め合わせ", price: 1, power: 3, desc: "柑橘の爽やかな香りで外さない定番菓子" },
          { id: "sv_eh_2", name: "特選まどんな柑橘＆こまい織タオル", price: 5, power: 8, desc: "実用性と豪華さを兼ねた大人気の贈り物" },
        ],
        specialSpot: { id: "sp_eh", type: "onsen", icon: "onsen", name: "道後の古湯・こまい本館", lv: 2, cost: 2, rec: 44, exp: { mnt: 18 }, desc: "歴史ある名湯で心身リフレッシュ＆調子UP" },
        pins: [
          { spotKey: "stroll", x: 190, y: 190 }, { spotKey: "g1", x: 105, y: 150 }, { spotKey: "book", x: 280, y: 115 },
          { spotKey: "mall", x: 280, y: 255 },   { spotKey: "g2", x: 85, y: 265 },  { spotKey: "special", x: 145, y: 90 },
          { spotKey: "lab", x: 210, y: 300 },
        ],
      },
      {
        id: "okinawa", name: "沖縄", terrain: "port", theme: "#14b8a6",
        landmarks: ["castle", "bayBridge", "palmBay"],
        labSkills: ["grandStar", "fastballCrusher", "ironBody"],
        gourmet: [
          { id: "g_ok_1", name: "三枚肉こまいソーキそば", lv: 1, cost: 1, rec: 24, exp: { str: 12, mnt: 10 }, desc: "鰹出汁とトロトロ軟骨で元気が出る定番" },
          { id: "g_ok_2", name: "海辺の南国和牛炭火ステーキ", lv: 3, cost: 6, rec: 38, exp: { str: 24, mnt: 14 }, desc: "南国の夜風に吹かれながら味わう豪快な一皿" },
        ],
        souvenirs: [
          { id: "sv_ok_1", name: "黒糖ちんすこうセット", price: 1, power: 3, desc: "サクッと甘い南国の定番おみやげ" },
          { id: "sv_ok_2", name: "完熟マンゴー＆古酒ギフト", price: 5, power: 8, desc: "オフの話題をかっさらう豪華な南国便" },
        ],
        specialSpot: { id: "sp_ok", type: "hobby", icon: "golf", name: "美ら海オーシャンゴルフ", lv: 2, cost: 6, rec: 18, exp: { str: 14, mnt: 16 }, desc: "青い海を望む絶景コースで解放感抜群" },
        pins: [
          { spotKey: "stroll", x: 180, y: 175 }, { spotKey: "g1", x: 90, y: 155 },  { spotKey: "shrine", x: 270, y: 120 },
          { spotKey: "mall", x: 285, y: 225 },   { spotKey: "g2", x: 105, y: 260 }, { spotKey: "special", x: 215, y: 290 },
          { spotKey: "lab", x: 150, y: 90 },
        ],
      },
      {
        id: "yamaguchi",
        name: "山口",
        terrain: "river",
        theme: "#14b8a6",
        landmarks: ["archBridge", "torii", "hills"],
        labSkills: ["unyieldingBat", "doublePlayTrap", "ironSoul"],
        gourmet: [
          { id: "g_yg_1", name: "熱々こまい瓦そば", lv: 1, cost: 2, rec: 24, exp: { mnt: 12, agi: 10 }, desc: "香ばしい茶そばが二軍遠征の疲れを癒やす" },
          { id: "g_yg_2", name: "海峡のふぐ刺し割烹", lv: 3, cost: 5, rec: 36, exp: { tec: 20, mnt: 18 }, desc: "知る人ぞ知る隠れ名店。心技が一気に伸びる" },
        ],
        souvenirs: [
          { id: "sv_yg_1", name: "夏みかんこまい羊羹", price: 1, power: 3, desc: "爽やかな柑橘の香りが人気の手土産" },
          { id: "sv_yg_2", name: "名水こまい純米大吟醸", price: 5, power: 8, desc: "先輩や監督が大喜びする幻の地酒" },
        ],
        specialSpot: { id: "sp_yg", type: "onsen", icon: "onsen", name: "山あいの秘湯・こまい湯", lv: 2, cost: 2, rec: 42, exp: { mnt: 18 }, desc: "二軍遠征のオアシス。体力大幅回復＆調子UP" },
        pins: [
          { spotKey: "stroll", x: 185, y: 180 },
          { spotKey: "g1", x: 95, y: 140 },
          { spotKey: "shrine", x: 275, y: 125 },
          { spotKey: "mall", x: 280, y: 245 },
          { spotKey: "g2", x: 95, y: 258 },
          { spotKey: "special", x: 175, y: 88 },
          { spotKey: "lab", x: 215, y: 295 },
        ],
      },
    ],
  },
  interview: {
    characterThreshold: 5, // いちばん多い調子がこの回数以上でキャラ成立
    baseMotivation: 5, // 毎回のやる気上昇
    signatureFansMul: 2.0, // 決めぜりふのファン倍率
    scenes: {
      recordBreak: { priority: 110, baseFans: 2500 }, // リーグ記録更新
      perfect:     { priority: 100, baseFans: 2000 }, // 完全試合・ノーヒットノーラン
      walkoff:     { priority: 90,  baseFans: 1800 }, // サヨナラ
      twoWay:      { priority: 85,  baseFans: 1700 }, // 投打の活躍
      shutout:     { priority: 80,  baseFans: 1500 }, // 完封・完投・10奪三振の快投
      firstRecord: { priority: 75,  baseFans: 1400 }, // プロ初安打・初本塁打・初勝利・初セーブ
      multiHr:     { priority: 70,  baseFans: 1300 }, // 2本塁打以上
      threeHits:   { priority: 60,  baseFans: 1000 }, // 猛打賞（3安打以上）
      goAhead:     { priority: 55,  baseFans: 900  }, // 決勝打
      homerun:     { priority: 50,  baseFans: 700  }, // 本塁打
      anniversary: { priority: 48,  baseFans: 900  }, // 周年記念試合
      pitchWin:    { priority: 45,  baseFans: 500  }, // 好投勝利・セーブ
      milestone:   { priority: 40,  baseFans: 400  }, // 節目の記録
    },
    tones: {
      humble: { trust: 1, image: 1, motivation: 0, fansMul: 1.0 },
      hot:    { trust: 0, image: 0, motivation: 5, fansMul: 1.2 },
      funny:  { trust: 0, image: -1, motivation: 0, fansMul: 1.5 },
    },
    characters: {
      humble: { id: "humble", name: "謙虚な努力家", short: "謙虚" },
      hot:    { id: "hot",    name: "熱血漢",       short: "熱血" },
      funny:  { id: "funny",  name: "ムードメーカー", short: "お調子者" },
    },
  },

  records: {
    seed: "league-records-v1",
    // はじめの記録：毎年のリーグ1位の上位10%の値（通算は最初の30年の最高）。node scripts/make-records.js で出す（2026-12-09）
    initial: {
      seasonHr: 62, seasonH: 222, seasonAvg: 0.366, seasonRbi: 134, seasonSb: 81,
      seasonW: 19, seasonSo: 214, seasonEra: 1.00, seasonSv: 51,
      hitStreak: 33, scoreless: 42,
      careerHr: 551, careerH: 3007, careerW: 197, careerSv: 270,
    },
    challenge: {
      seasonMinProgress: 0.5, // シーズン半分を過ぎてから
      seasonPaceRatio: 0.95,  // ペースが記録の95%以上
      streakRatio: 0.6,       // 連続記録の60%以上
      careerRatio: 0.95,      // 通算記録の95%以上
      near: {
        seasonHr: 3, seasonH: 10, seasonAvg: 0.005, seasonRbi: 8, seasonSb: 4,
        seasonW: 2, seasonSo: 15, seasonEra: 0.1, seasonSv: 3,
        hitStreak: 3, scoreless: 5,
        careerHr: 3, careerH: 10, careerW: 2, careerSv: 3,
      },
    },
    reward: {
      fans: 5000,      // リーグ記録更新のファン大きく＋
      motivation: 15,  // やる気＋
    },
  },

  // チーム内のポジション争い（T-052）
  posBattle: {
    intervalMin: 4, // できごとの間隔（最小週数）
    intervalMax: 6, // できごとの間隔（最大週数）
    defendMaxDiff: 8, // 守る側：控え・二軍が主人公の評価から −8 以内なら「追う相手」
    defendKeepBuffer: 4, // いったん決まった追う相手がすぐ消えないための猶予
    generationHeroAge: 30, // 世代交代：主人公の年齢
    generationYoungAge: 25, // 世代交代：若手の年齢上限
    lossMotivation: -5, // 通常の相手に抜かれたときのやる気減少
    discipleLossMotivation: 0, // 弟子に抜かれたときはやる気が下がらない
    recentWeeks: 4, // 比べる画面の最近4週の成績
    standing: { evenGap: 5, aheadTrustMargin: 3 },
    weights: { rivalHot: 2, talk: 2, showdown: 2, generation: 3 },
    rivalHot: {
      fatigue: 8,
      motivation: 4,
      expF: { tec: 15, str: 10, agi: 10, mnt: 10 },
      expP: { str: 15, tec: 15, brk: 10, mnt: 10 },
    },
    talk: {
      expF: { agi: 15, tec: 15, mnt: 10 },
      expP: { tec: 15, brk: 15, mnt: 10 },
      rivalGain: 1,
      bondShards: 1,
      affinity: 8,
      motivation: 6,
    },
    showdown: {
      allOutMotivation: 4,
      allOutFatigue: 5,
      winTrust: 5,
      winMotivation: 5,
      loseTrust: -3,
      drawTrust: 1,
    },
    rivalInjury: {
      trustMul: 1.35,
      minBonus: 1.5,
      affinity: 15,
      motivation: 6,
    },
    generation: {
      rivalGain: 2,
      bondShardsL: 1,
      affinity: 15,
      keepMotivation: 10,
    },
  },

  // 実績の一覧（T-053）：分類ごとのごほうび（極意のかけら）
  achievements: {
    rewards: {
      baseball: { kind: "glory",   size: "s", count: 1 },
      record:   { kind: "rainbow", size: "s", count: 1 }, // 画面表示は「万能のかけら」
      life:     { kind: "town",    size: "s", count: 1 },
      story:    { kind: "bond",    size: "s", count: 1 },
    },
  },

  // 監督と、監督の交代（T-055）
  managers: {
    styleOrder: ["youth", "veteran", "offense", "defense", "pitching", "practice"],
    styles: {
      youth: {
        id: "youth",
        name: "若手重視",
        desc: "25歳以下の伸びしろに期待する（25歳以下の信頼度増 ×1.3・30歳以上 ×0.85）",
        greeting: "若い力にどんどんチャンスをやる。ベテランも結果で示してくれ。",
        youngMaxAge: 25,
        youngUpMul: 1.3,
        vetMinAge: 30,
        vetUpMul: 0.85,
      },
      veteran: {
        id: "veteran",
        name: "実績重視",
        desc: "一軍の主力・スタメンへの信頼が厚い（主力・スタメンの低下 ×0.7・二軍や控えの上昇 ×0.85）",
        greeting: "これまでチームを支えてきた実績を重んじる。控えは一軍の壁を越えてみせろ。",
        coreDownMul: 0.7,
        subUpMul: 0.85,
      },
      offense: {
        id: "offense",
        name: "打撃重視",
        desc: "打線の破壊力を最優先に評価する（打撃OPSの分 ×1.25・失策の低下 ×1.5）",
        greeting: "打ち勝つ野球を目指す。打席での結果と、守りのミスには厳しく見るぞ。",
        batOpsMul: 1.25,
        errorMul: 1.5,
      },
      defense: {
        id: "defense",
        name: "守備・走塁重視",
        desc: "堅実な守備と足を評価する（特守・好守・盗塁の分 ×1.4・打撃/投球成績の分 ×0.9）",
        greeting: "守り勝つ野球が基本だ。細かい走塁と堅い守備を疎かにするなよ。",
        defRunMul: 1.4,
        perfMul: 0.9,
      },
      pitching: {
        id: "pitching",
        name: "投手重視",
        desc: "投手陣の働きを細かく見ている（投手の成績の分 ×1.25）",
        greeting: "勝負はピッチャーからだ。マウンドでの一球一球を誰よりもしっかり見ている。",
        pitchPerfMul: 1.25,
      },
      practice: {
        id: "practice",
        name: "練習の虫",
        desc: "練習熱心な選手を好む（特打/特守・キャンプ練習 ×1.5・休養続きの低下 ×1.5）",
        greeting: "グラウンドで汗を流した分だけ裏切らない。練習への姿勢は必ず見ているぞ。",
        practiceMul: 1.5,
        restPenaltyMul: 1.5,
      },
    },
    ageRange: [45, 62],
    changeChance: {
      last: 0.6,
      fifth: 0.25,
      fourth: 0.1,        // 4位（Bクラス）。在任6年目からは Aクラスと同じ15%のほうを使う
      tenureMinYears: 6,
      tenureChance: 0.15,
    },
    formerPlayerChance: 0.3,
    formerPlayerBondTrust: 10,
    trustPullCenter: 50,
    trustPullKeepRate: 0.5,
    appealMul: 1.5,
    interview: {
      anywhereTrust: 3,
      posEvalBonus: 2,
    },
  },

  // 思い出のアルバム（T-056）
  album: {
    maxEntries: 80,
    maxPages: 24,
    hallMax: 24,
    keepTopCount: 5,
    yearPenalty: 12,
    weights: {
      draft: 100,
      noHitter: 98,
      recordBreak: 96,
      mvp: 95,
      japanChamp: 94,
      intlChamp: 93,
      twoWay: 92,
      firstTitle: 88,
      milestone: 86,
      married: 85,
      childBirth: 84,
      awaken: 82,
      hiddenAch: 80,
      firstHr: 78,
      firstHit: 76,
      firstWin: 76,
      firstActive: 74,
      posBattleWin: 72,
      generation: 72,
      discipleMilestone: 72,
      discipleTitle: 82,
      injuryReturn: 70,
      mountainCamp: 68,
      childCharm: 66,
      interviewChar: 64,
      fanDayGreat: 64,
      anniversaryHero: 76,
      buyHome: 62,
      newManager: 58,
    },
    scenes: {
      draft: { id: "draft", time: "day" },
      firstActive: { id: "allStar", time: "night" },
      firstHit: { id: "allStar", time: "night" },
      firstWin: { id: "allStar", time: "night" },
      firstHr: { id: "allStar", time: "night" },
      firstTitle: { id: "allStar", time: "night" },
      mvp: { id: "allStar", time: "night" },
      japanChamp: { id: "allStar", time: "night" },
      intlChamp: { id: "intlCeremony", time: "day" },
      recordBreak: { id: "allStar", time: "night" },
      milestone: { id: "allStar", time: "night" },
      noHitter: { id: "allStar", time: "night" },
      posBattleWin: { id: "managerRoom", time: "day" },
      generation: { id: "managerRoom", time: "evening" },
      discipleMilestone: { id: "allStar", time: "day" },
      discipleTitle: { id: "allStar", time: "night" },
      interviewChar: { id: "cmStudio", time: "day" },
      fanDayGreat: { id: "fanDay", time: "day" },
      anniversaryHero: { id: "allStar", time: "night" },
      injuryReturn: { id: "clinic", time: "day" },
      newManager: { id: "managerRoom", time: "day" },
      married: { id: "chapel", variant: "normal", time: "day" },
      childBirth: { id: "nursery", time: "day" },
      childCharm: { id: "nursery", time: "day" },
      twoWay: { id: "managerRoom", time: "evening" },
      buyHome: { id: "house", variant: "house", time: "day" },
      awaken: null,
      mountainCamp: { id: "mountainCamp", variant: "success", time: "day" },
      hiddenAch: null,
    },
  },

  // 二世選手（T-057）
  legacy: {
    topAbilityCount: 2,
    abilityBonus: 3,
    skillCount: 1,
    gradeStepDown: 1,
    giftGearTier: 1,
    fanCarryRate: 0.05,
    draftParentTeamWeight: 2.5,
    parentJuniorManagerChance: 0.25,
    parentJuniorOtherTeamChance: 0.08,
    parentJuniorTrustBonus: 5,
    commentChance: 0.14,
    commentMaxPerYear: 4,
    commentCooldownWeeks: 4,
    parentAlbumMax: 24,
    combinedMilestones: {
      hr: [50, 100, 200, 300, 500, 700, 1000],
      h: [500, 1000, 1500, 2000, 3000, 4000],
      w: [50, 100, 150, 200, 300],
      sv: [50, 100, 200, 300],
    },
  },

  // 球団のイベント（T-058）
  teamEvents: {
    autoAttendMaxFatigue: 65, // おまかせ（まとめて進める）：疲労がこの値以下なら出る
    declineStreak: {
      threshold: 2, // 1回断るだけは変化なし。連続この回数以上で球団の印象が小さく下がる
      fans: -150,
      image: -2,
      trust: -1,
    },
    anniversary: {
      // 各球団の1年目時点の創設年数（10年ごとに周年記念試合）
      teamBaseYears: [48, 55, 42, 69, 58, 46, 67, 74, 53, 44, 61, 40],
      interviewFansMul: 1.5,
    },
    fanDayShows: [
      { id: "talent", icon: "🎭", name: "かくし芸", desc: "とっておきの特技やモノマネで会場を沸かせる" },
      { id: "match", icon: "⚾", name: "ファンとの野球対決", desc: "子どもたちやファンと笑顔で真剣勝負" },
      { id: "talk", icon: "🎤", name: "トークショー", desc: "チームメイトと舞台に立ち、シーズンの裏話を語る" },
    ],
    guests: [
      {
        id: "actor_komai",
        kind: "celebrity",
        name: "駒井 はるか",
        title: "俳優",
        variant: "onepiece",
        gender: "female",
        seed: "guest-actor-komai",
        lines: {
          catcher: ["マウンドからの風景ってすごい迫力ですね！ 思い切って投げます、受け止めてください！", "ナイスキャッチです！ さすがプロのミットですね、しびれました！"],
          batter: ["本物のバッターボックスに立てるなんて夢みたいです！ 振り切ってみせますね！", "おおっ、きれいなスイング！ 球場の一体感、最高ですね！"],
        },
      },
      {
        id: "singer_shiratori",
        kind: "celebrity",
        name: "白鳥 リク",
        title: "シンガー",
        variant: "jacket",
        gender: "male",
        seed: "guest-singer-shiratori",
        lines: {
          catcher: ["ライブとは違う緊張感ですね！ 全力で一球届けます！", "しっかり捕ってくれて安心しました！ 今日の試合、応援しています！"],
          batter: ["スタジアムに立つと歌いたくなりますね！ いい球をお願いします！", "さすがの雰囲気づくりですね！ 僕もスタンドから声を届けます！"],
        },
      },
      {
        id: "comedian_tsukishima",
        kind: "celebrity",
        name: "月島 ケンタ",
        title: "お笑い芸人",
        variant: "hoodie",
        gender: "male",
        seed: "guest-comedian-tsukishima",
        lines: {
          catcher: ["目指せ160キロ！ ……は無理なので、気持ちだけ剛速球でいきます！", "うわ、構えられただけでプロっぽい！ 落とさず捕ってくれて感謝です！"],
          batter: ["今日はバックスクリーン狙いでいきますよ！ 手加減なしでお願いしますね！", "いやー、空振りでも気持ちいい！ お客さんも盛り上がって最高です！"],
        },
      },
      {
        id: "caster_aoyagi",
        kind: "celebrity",
        name: "青柳 ミナ",
        title: "キャスター",
        variant: "suit",
        gender: "female",
        seed: "guest-caster-aoyagi",
        lines: {
          catcher: ["いつもは放送席からですが、今日はマウンドから一球入魂でいきます！", "真っすぐミットに収まってホッとしました！ 素晴らしい試合を期待しています！"],
          batter: ["取材する側として、ぜひ打席の景色も体感してみたかったんです！", "やっぱりグラウンドの空気は格別ですね！ 今日も熱い戦いを伝えてきます！"],
        },
      },
      {
        id: "idol_takanashi",
        kind: "celebrity",
        name: "小鳥遊 ユメ",
        title: "アイドル",
        variant: "idol",
        gender: "female",
        seed: "guest-idol-takanashi",
        lines: {
          catcher: ["球場の声援がキラキラしてて素敵です！ 届くように精いっぱい投げます！", "キャッチありがとうございます！ 勝利のパワーを送りますね！"],
          batter: ["大きなバットにドキドキします！ 元気いっぱい振りますね！", "わあ、大歓声！ みなさんと一緒にチームを応援します！"],
        },
      },
      {
        id: "ob_komai_t",
        kind: "ob",
        name: "駒井 鉄平",
        title: "球団OB・元エース",
        seed: "guest-ob-komai-t",
        lines: {
          catcher: ["懐かしいマウンドだな。昔のつもりで、ど真ん中に放り込むぞ！", "いいミットの音だ！ その調子で投手陣をしっかり頼むぞ。"],
          batter: ["久しぶりにこの打席に立つと血が騒ぐな。現役の気迫を見せてくれ！", "ほう、いい目をしているな。今年のチームを背負って頼むぞ！"],
        },
      },
      {
        id: "ob_ozora",
        kind: "ob",
        name: "大空 剛志",
        title: "球団OB・大打者",
        seed: "guest-ob-ozora",
        lines: {
          catcher: ["現役のころは投げる機会なんてなかったがな、今日は思い切り腕を振るぞ！", "おっ、いい構えだな！ そのまま試合でもバットを振り抜いてこい！"],
          batter: ["この球場の風は昔から変わらないな。フルスイングで盛り上げよう！", "ナイス雰囲気だ！ お客さんを沸かせる一打を期待してるぞ！"],
        },
      },
      {
        id: "ob_kuroiwa",
        kind: "ob",
        name: "黒岩 誠司",
        title: "球団OB・元守護神",
        seed: "guest-ob-kuroiwa",
        lines: {
          catcher: ["九回のマウンドを思い出すな。一球だけ本気でいかせてもらうぞ！", "おお、びくともしないな！ 頼もしい姿を見せてもらったよ。"],
          batter: ["現役の気迫を近くで感じられるのは嬉しいね。思い切りいこう！", "その落ち着きがあれば大丈夫だ。今日も勝ちをつかんでくれ！"],
        },
      },
      {
        id: "ob_kazama",
        kind: "ob",
        name: "風見 陽一",
        title: "球団OB・元盗塁王",
        seed: "guest-ob-kazama",
        lines: {
          catcher: ["足には自信があったが、肩もまだまだいけるところを見せるぞ！", "きれいな捕球だ！ グラウンドを駆け回る活躍、楽しみにしてるぞ！"],
          batter: ["打ったら一塁まで走ってやろうかと思ったよ。芝の匂いがいいな！", "軽快な身のこなしだな！ その勢いで今日も暴れてこい！"],
        },
      },
    ],
    prospectDraftDelay: [4, 7], // 少年野球教室で出会った子がドラフト指名されるまでの年数
    prospectMaxKeep: 10,
    list: [
      {
        id: "fanDay",
        name: "ファン感謝デー",
        phases: ["offseason"],
        weekInPhase: 1, // オフ第2週・毎年
        activeOnly: true,
        maxPerYear: 1,
        chance: 1.0,
        greatChance: 0.30,
        fans: 800,
        greatFans: 1600,
        image: 3,
        greatImage: 5,
        mateAffinity: 8,
        greatMateAffinity: 14,
        mateCount: 2,
        fatigue: 4,
        motivation: 4,
      },
      {
        id: "autograph",
        name: "サイン会",
        phases: ["seasonFirst", "interleague", "seasonSecond"],
        minStatus: "core", // 主力以上
        oncePerMonth: true,
        cooldownWeeks: 4,
        maxPerYear: 5,
        chance: 0.16,
        fans: 650,
        image: 1,
        fatigue: 3,
      },
      {
        id: "youthClinic",
        name: "地域の少年野球教室",
        phases: ["offseason", "selfTraining"],
        offseasonMinWeekInPhase: 3,
        maxPerYear: 1,
        chance: 0.28,
        image: 3,
        fans: 350,
        exp: { mnt: 14 },
        fatigue: 4,
        prospectChance: 0.35,
      },
      {
        id: "hospitalVisit",
        name: "病院・施設の訪問",
        phases: ["offseason"],
        maxPerYear: 1,
        chance: 0.32,
        image: 4,
        fans: 300,
        fatigue: 3,
        donateSynergy: { image: 3, fans: 400, motivation: 3 },
      },
      {
        id: "anniversary",
        name: "球団の周年記念試合",
        phases: ["seasonFirst", "seasonSecond"],
        seasonFirstMinWeekInPhase: 2,
        seasonSecondMaxWeekInPhase: 10,
        activeOnly: true,
        anniversaryOnly: true,
        maxPerYear: 1,
        chance: 1.0,
        fans: 500,
        image: 2,
        fatigue: 2,
        motivation: 4,
      },
      {
        id: "firstPitch",
        name: "始球式のゲスト",
        phases: ["seasonFirst", "interleague", "seasonSecond"],
        activeOnly: true,
        cooldownWeeks: 6,
        maxPerYear: 2,
        chance: 0.11,
        fans: 550,
        image: 1,
        motivation: 4,
        fatigue: 2,
      },
      {
        id: "localFestival",
        name: "地元の商店街のお祭り",
        phases: ["offseason"],
        maxPerYear: 1,
        chance: 0.32,
        fans: 350,
        image: 2,
        fatigue: 3,
        townShards: 1,
        extraTownShardsIfCleared: 1,
      },
    ],
  },

  // 後輩に教える（弟子をとる：T-059）
  disciple: {
    heroMinAge: 28,
    heroMinActiveYears: 5,
    juniorMaxAge: 23,
    graduateAge: 30,
    offerPhase: "springCamp",
    offerWeekInPhase: 0,
    candidateCount: 2,
    teachExp: { mnt: 12, tec: 12 },
    teachGain: [1, 2],
    teachAffinity: 6,
    mealAffinity: 12,
    matesGainMul: 1.5,
    teachSkillMinAffinity: 50,
    teachSkillBaseChance: 0.08,
    teachSkillMaxChance: 0.25,
    milestoneReward: { trust: 2, image: 2 },
    titleBondShard: { kind: "bond", size: "l", count: 1 },
    formerDiscipleManagerChance: 0.55,
    formerDisciplePickWeight: 3,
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
