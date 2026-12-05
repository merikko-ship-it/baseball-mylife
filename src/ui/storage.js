// 端末内の保存（localStorage）：セーブ枠3つと設定
import { CONFIG } from "../core/config.js";
import { serialize, deserialize, compress, decompress, saveSummary } from "../core/save.js";

const KEY = "yml.";
const slotKey = (i) => `${KEY}slot.${i}`;
const metaKey = (i) => `${KEY}meta.${i}`;

function get(k) {
  try { return localStorage.getItem(k); } catch { return null; }
}
function set(k, v) {
  localStorage.setItem(k, v);
}

/** 各セーブ枠の概要（空なら null） */
export function listSlots() {
  const out = [];
  for (let i = 0; i < CONFIG.save.slots; i++) {
    const m = get(metaKey(i));
    out.push(m ? JSON.parse(m) : null);
  }
  return out;
}

export async function saveToSlot(i, G) {
  const packed = await compress(serialize(G));
  try {
    set(slotKey(i), packed);
    set(metaKey(i), JSON.stringify(saveSummary(G)));
  } catch (e) {
    throw new Error("端末に保存できませんでした（空き容量が足りないかもしれません）。設定から書き出しておいてください");
  }
}

export async function loadFromSlot(i) {
  const packed = get(slotKey(i));
  if (!packed) throw new Error("この枠にはセーブがありません");
  return deserialize(await decompress(packed));
}

export function deleteSlot(i) {
  localStorage.removeItem(slotKey(i));
  localStorage.removeItem(metaKey(i));
}

// ---- 設定 ----
const DEFAULT_SETTINGS = {
  gameMode: "auto", // おまかせ（実況・指示は M5）
  speed: "normal", // 演出の速さ normal / fast
  sound: true, // 効果音 ON / OFF（第2弾 2f）
  pinchAuto: false, // 投手の指示モードで、ピンチも打者ごとの方針で進める（第2弾 N4）
  showDuels: true, // ライバルとの対決の実況を、週のまとめに出す（第2弾 2b）
  peekHintSeen: false, // 選手名の長押し案内を見たか（T-035）
  lastExport: null, // 最後に書き出した日時
  firstPlayed: null,
};

export function loadSettings() {
  const s = get(`${KEY}settings`);
  return { ...DEFAULT_SETTINGS, ...(s ? JSON.parse(s) : {}) };
}

export function saveSettings(s) {
  try { set(`${KEY}settings`, JSON.stringify(s)); } catch { /* 設定が保存できなくても遊べる */ }
}

/** 書き出しを勧めるか（前回の書き出しから14日以上、または一度も書き出していなくて始めてから14日以上） */
export function shouldRemindExport(settings, now = Date.now()) {
  const days = CONFIG.save.exportReminderDays * 86400000;
  const since = settings.lastExport || settings.firstPlayed;
  return !!since && now - since >= days;
}

// ---- 殿堂（引退した選手。セーブ枠とは別に残す） ----
export function loadHall() {
  const s = get(`${KEY}hall`);
  return s ? JSON.parse(s) : [];
}

/** 殿堂に入れる（同じ選手は1回だけ） */
export function addToHall(entry) {
  const list = loadHall();
  if (list.some((x) => x.key === entry.key)) return list;
  list.unshift(entry);
  try { set(`${KEY}hall`, JSON.stringify(list.slice(0, 100))); } catch { /* 保存できなくても続ける */ }
  return list;
}

// ---- カスタム球団データ（第2弾 2c） ----
const ROSTER_KEY = `${KEY}customRoster`;

export function loadCustomRoster() {
  const s = get(ROSTER_KEY);
  return s ? JSON.parse(s) : null;
}

export function saveCustomRoster(data) {
  try {
    set(ROSTER_KEY, JSON.stringify(data));
  } catch {
    throw new Error("端末に保存できませんでした（空き容量が足りないかもしれません）");
  }
}

export function deleteCustomRoster() {
  localStorage.removeItem(ROSTER_KEY);
}
