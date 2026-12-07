// src/ui/screens/outing.js
// 「お出かけ」箱庭マップ画面（375px縦画面・2タップ操作＋誰かを誘う）

import {
  ensureOuting,
  getPrefConfig,
  getTownState,
  getPrefSpots,
  getInvitablePeople,
} from "../../core/hero/outing.js";
import { renderTownMapSvg } from "../svg/mapSvg.js";

/**
 * クリック／変更イベントで配線する data- 属性一覧
 * - data-out-close="1"           : お出かけ画面を閉じて戻る
 * - data-out-pref="1"            : (change) ジェット機所持時の移動先都道府県切り替え（select.value = prefId）
 * - data-map-spot="<spotId>"     : マップ上のピンを選択（下部カード表示）
 * - data-out-go="solo" | "join"  : 選択中スポットへ1人で行く / マーカー相手と合流する（1週消費）
 * - data-out-modal="invite"|"mall"|"book"|"bag"|"" : サブモーダル開閉（空文字で閉じる）
 * - data-out-open-p3="hobby"|"craft"|"lab" : フェーズ3（趣味・工房・科学ラボ）画面の該当タブを開く
 * - data-out-pick-who="<whoId>"  : 「誰かを誘う」モーダルで相手を決定してお出かけ実行（1週消費）
 * - data-out-buy-sv="<svId>"     : モールでご当地おみやげを購入（週消費なし）
 * - data-out-buy-good="<goodId>" : モールで生活便利グッズを購入（週消費なし）
 * - data-out-buy-book="<bookId>" : 書店で本を購入（週消費なし）
 * - data-out-give="<svId>:<targetId>" : おみやげ袋から相手（partner/manager/senior）へ贈呈（週消費なし）
 * - data-out-done="1"            : 結果画面の確認後、次の週へ進む
 */
export const OUTING_DATA_ATTRS = [
  "data-out-close",
  "data-out-pref",
  "data-map-spot",
  "data-out-go",
  "data-out-modal",
  "data-out-open-p3",
  "data-out-pick-who",
  "data-out-buy-sv",
  "data-out-buy-good",
  "data-out-buy-book",
  "data-out-give",
  "data-out-done",
];

/**
 * @param {object} state {
 *   hero, prefId, isHome, season, weatherLabel, cfg,
 *   selectedSpotId, markers, subModal: null|"invite"|"mall"|"book"|"bag",
 *   result?: object, toast?: string, canSwitchPref?: boolean
 * }
 */
export function renderOutingScreen(state) {
  const {
    hero,
    prefId,
    isHome = true,
    season = "spring",
    weatherLabel = "晴",
    cfg,
    selectedSpotId = "",
    markers = {},
    subModal = null,
    result = null,
    toast = "",
    canSwitchPref = false,
  } = state;

  const life = ensureOuting(hero);
  const pref = getPrefConfig(prefId, cfg);
  const town = getTownState(hero, prefId);
  const spots = getPrefSpots(pref, cfg);
  const sel = spots.find((s) => s.id === selectedSpotId) || null;
  const thresholds = cfg.outing.familiarity.thresholds;
  const nextPt = thresholds[town.lv] || thresholds[thresholds.length - 1];
  const pct = town.lv >= 5 ? 100 : Math.min(100, Math.round((town.pt / nextPt) * 100));
  const gourmetTotal = (cfg.outing.prefectures || []).length * 2;

  // 結果表示モード（お出かけ実行後）
  if (result) {
    const chatHtml = (result.chat || []).map((c) => `
      <div class="out-bubble ${c.side === "me" ? "is-me" : "is-npc"}">
        ${c.name ? `<small>${c.name}</small>` : ""}
        <p>${c.text}</p>
      </div>
    `).join("");

    const expText = Object.entries(result.gainedExp || {})
      .map(([k, v]) => `${cfg.expGrowth?.labels?.[k] || k}+${v}`)
      .join(" / ");

    return `
      <section class="out-screen">
        <div class="out-result-card">
          <h3>${pref.name}のお出かけ結果</h3>
          ${chatHtml ? `<div class="out-chat">${chatHtml}</div>` : ""}
          <ul class="out-res-list">
            <li>費用：<b>${result.cost}万円</b> ／ 疲労回復：<b>-${result.rec}</b></li>
            ${expText ? `<li>獲得経験点：<b>${expText}</b></li>` : ""}
            <li>${pref.name}のなじみ度：<b>+${result.famGain}</b>（現在 Lv.${result.newLv}）</li>
            ${result.unlockedNames?.length ? `<li class="is-unlock">新スポット解放：<b>${result.unlockedNames.join("・")}</b></li>` : ""}
            ${(result.notes || []).map((n) => `<li>${n}</li>`).join("")}
          </ul>
          <button class="out-primary-btn" data-out-done="1">次の週へ進む</button>
        </div>
      </section>
    `;
  }

  // ジェット機移動セレクタ（オフ・空き週のみ）
  const prefSwitchHtml = canSwitchPref ? `
    <select class="out-pref-select" data-out-pref="1">
      ${(cfg.outing.prefectures || []).map((p) => `<option value="${p.id}" ${p.id === prefId ? "selected" : ""}>✈ ${p.name}</option>`).join("")}
    </select>
  ` : `<span class="out-place-badge">${isHome ? "本拠地" : "遠征先"}</span>`;

  // 下部：選択スポットのミニカード（2タップ目）
  let cardHtml = `
    <div class="out-hint-card">
      <p>マップのピンをタップして行き先を選ぼう</p>
      <div class="out-quick-row">
        <button class="out-sub-btn" data-out-modal="bag">おみやげを渡す</button>
        <span class="out-gourmet-cnt">メシ制覇 ${life.gourmetCleared.length}/${gourmetTotal}</span>
      </div>
    </div>
  `;

  if (sel) {
    const unlocked = sel.lv <= town.lv;
    const marker = markers[sel.id];
    const discCost = town.lv >= 5 ? Math.round((sel.cost || 0) * cfg.outing.familiarity.lv5Discount) : (sel.cost || 0);
    const expPreview = Object.entries(sel.exp || {})
      .map(([k, v]) => `${cfg.expGrowth?.labels?.[k] || k}+${v}`)
      .join(" ");

    if (!unlocked) {
      cardHtml = `
        <div class="out-spot-card is-locked">
          <strong>？？？</strong>
          <p>${pref.name}のなじみ度 <b>Lv.${sel.lv}</b> で霧が晴れて解放されます。</p>
        </div>
      `;
    } else {
      let actions = "";
      if (sel.type === "mall") {
        actions = `
          <button class="out-primary-btn" data-out-modal="mall">ショップを見る</button>
          <button class="out-sub-btn" data-out-go="solo">普通に買い物(1週)</button>
        `;
      } else if (sel.type === "book") {
        actions = `
          <button class="out-primary-btn" data-out-modal="book">本を選ぶ</button>
          <button class="out-sub-btn" data-out-go="solo">立ち読みで学ぶ(1週)</button>
        `;
      } else if (sel.type === "hobby" || sel.type === "craft" || sel.type === "material" || sel.type === "lab") {
        const p3Tab = sel.type === "material" ? "craft" : sel.type;
        const p3Label = p3Tab === "hobby" ? "趣味メニューを開く" : p3Tab === "craft" ? "工房・素材を開く" : "科学ラボを開く";
        actions = `
          <button class="out-primary-btn" data-out-open-p3="${p3Tab}">${p3Label}</button>
          <button class="out-sub-btn" data-out-go="solo">見学して帰る(1週)</button>
        `;
      } else if (marker) {
        actions = `
          <button class="out-primary-btn" data-out-go="join">${marker.label}と合流する</button>
          <button class="out-sub-btn" data-out-go="solo">1人で行く</button>
        `;
      } else {
        actions = `
          <button class="out-primary-btn" data-out-go="solo">1人で行く</button>
          <button class="out-sub-btn" data-out-modal="invite">誰かを誘う</button>
        `;
      }

      cardHtml = `
        <div class="out-spot-card">
          <div class="out-spot-head">
            <strong>${sel.name}</strong>
            <span class="out-cost">${discCost === 0 ? "無料" : `${discCost}万円`}</span>
          </div>
          <p class="out-spot-desc">${sel.desc}</p>
          <div class="out-spot-meta">
            ${sel.rec ? `<span>回復+${sel.rec}</span>` : ""}
            ${expPreview ? `<span>${expPreview}</span>` : ""}
            ${marker ? `<span class="is-mark">● ${marker.label}がいます</span>` : ""}
          </div>
          <div class="out-actions">${actions}</div>
        </div>
      `;
    }
  }

  // サブモーダル（誰かを誘う／モール／本屋／おみやげ贈呈）
  let modalHtml = "";
  if (subModal === "invite" && sel) {
    const people = getInvitablePeople(hero, isHome);
    const invCost = Math.round((sel.cost || 0) * cfg.outing.invite.costMul);
    modalHtml = `
      <div class="out-modal">
        <div class="out-modal-box">
          <h4>誰を「${sel.name}」に誘う？</h4>
          <p class="out-modal-note">費用目安：${invCost}万円（奢り・親密度UP／たまに断られます）</p>
          ${people.map((p) => `
            <button class="out-list-btn" data-out-pick-who="${p.id}">
              <strong>${p.name}</strong><span>${p.role}</span>
            </button>
          `).join("")}
          <button class="out-close-btn" data-out-modal="">キャンセル</button>
        </div>
      </div>
    `;
  } else if (subModal === "mall") {
    modalHtml = `
      <div class="out-modal">
        <div class="out-modal-box">
          <h4>${pref.name}コマイモール（週消費なし）</h4>
          <div class="out-sec-lbl">ご当地おみやげ</div>
          ${(pref.souvenirs || []).map((sv) => `
            <button class="out-list-btn" data-out-buy-sv="${sv.id}">
              <span><b>${sv.name}</b><small>${sv.desc}</small></span>
              <strong>${sv.price}万</strong>
            </button>
          `).join("")}
          <div class="out-sec-lbl">生活アイテム</div>
          ${(cfg.outing.lifeGoods || []).map((gd) => `
            <button class="out-list-btn" data-out-buy-good="${gd.id}" ${life[gd.flag] ? "disabled" : ""}>
              <span><b>${gd.name}</b><small>${gd.desc}</small></span>
              <strong>${life[gd.flag] ? "所持" : `${gd.price}万`}</strong>
            </button>
          `).join("")}
          <button class="out-close-btn" data-out-modal="">閉じる</button>
        </div>
      </div>
    `;
  } else if (subModal === "book") {
    modalHtml = `
      <div class="out-modal">
        <div class="out-modal-box">
          <h4>コマイ書店（週消費なし）</h4>
          ${(cfg.outing.books || []).map((bk) => `
            <button class="out-list-btn" data-out-buy-book="${bk.id}">
              <span><b>${bk.name}</b><small>${bk.desc}</small></span>
              <strong>${bk.price}万</strong>
            </button>
          `).join("")}
          <button class="out-close-btn" data-out-modal="">閉じる</button>
        </div>
      </div>
    `;
  } else if (subModal === "bag") {
    const ownedIds = Object.keys(life.souvenirs || {});
    const allSv = (cfg.outing.prefectures || []).flatMap((p) => p.souvenirs || []);
    modalHtml = `
      <div class="out-modal">
        <div class="out-modal-box">
          <h4>おみやげを渡す（月1回有効）</h4>
          ${ownedIds.length === 0 ? `<p class="out-modal-note">おみやげを持っていません。遠征先のモールで買おう！</p>` : ownedIds.map((id) => {
            const sv = allSv.find((x) => x.id === id);
            if (!sv) return "";
            return `
              <div class="out-give-row">
                <div><b>${sv.name}</b> ×${life.souvenirs[id]}</div>
                <div class="out-give-btns">
                  ${life.partner ? `<button data-out-give="${id}:partner">彼女へ</button>` : ""}
                  <button data-out-give="${id}:manager">監督へ</button>
                  <button data-out-give="${id}:senior">先輩へ</button>
                </div>
              </div>
            `;
          }).join("")}
          <button class="out-close-btn" data-out-modal="">閉じる</button>
        </div>
      </div>
    `;
  }

  return `
    <section class="out-screen">
      <header class="out-header">
        <button class="out-back" data-out-close="1">← 戻る</button>
        <div class="out-title">
          <strong>${pref.name}</strong> ${prefSwitchHtml}
        </div>
        <span class="out-money">${life.money || 0}万</span>
      </header>
      <div class="out-fam-bar">
        <span>なじみ度 <b>Lv.${town.lv}</b>${town.lv >= 5 ? "（街の顔）" : ""}</span>
        <div class="out-gauge"><div style="width:${pct}%"></div></div>
        <span>${weatherLabel}</span>
      </div>
      ${toast ? `<div class="out-toast">${toast}</div>` : ""}
      <div class="out-map-wrap">
        ${renderTownMapSvg({ pref, season, spots, townLv: town.lv, selectedSpotId, markers })}
      </div>
      ${cardHtml}
      ${modalHtml}
    </section>
  `;
}
