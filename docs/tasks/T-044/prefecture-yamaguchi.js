// config.outing.prefectures に追加する「山口」データ
// （広島の二軍遠征先として使う16県目のマップ。新潟・静岡・愛媛・沖縄および実在11県と完全同形式）
export const PREFECTURE_YAMAGUCHI = {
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
};
