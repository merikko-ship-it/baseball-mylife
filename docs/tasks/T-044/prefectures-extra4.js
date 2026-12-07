// お出かけ：config.outing.prefectures に追記する4県（架空球団の本拠地用：新潟・静岡・愛媛・沖縄）
// ユーザーが Gemini と作成（2026-12-07）。Claude が実在の商品名・ブランド名だけ架空の言い方に置き換えた：
//   うなぎパイ風 → うなぎの焼き菓子／クラウンメロン → マスクメロン／紅まどんな → まどんな柑橘／今治タオル → こまい織タオル／石垣牛 → 南国和牛
// それ以外はそのまま。お出かけ本体（config.outing・outing.js の画面）を作るカードで、実在12球団の街のデータと一緒に入れる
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
