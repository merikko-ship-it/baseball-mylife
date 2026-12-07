// 添付A：src/core/config.js のトップレベルに lifeSystems として追加する（中身はそのまま）
// 変更点は1つだけ：spike 工房（元「所沢スパイク工房」prefId "saitama"）を静岡に移した（埼玉に球団がない・実在球団を連想させるため）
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
    extremeTheoryCost: 30000,
    antiAgingCost: 200,
    breakResearchCost: 150,
    breakResearchRates: [0.65, 0.85, 1.0],
  },
},
