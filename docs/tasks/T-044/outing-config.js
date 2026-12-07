// src/core/config.js の outing キー（prefectures 以外の共通設定）
export const OUTING_CONFIG_BASE = {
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
};
