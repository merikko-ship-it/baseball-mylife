// タイトル・セーブ枠の選択・セーブ管理（書き出し・読み込み・削除）
import { h, button, card, confirmDialog, alertDialog } from "../dom.js";
import { listSlots, loadFromSlot, deleteSlot, saveToSlot, loadHall } from "../storage.js";
import { exportString, importString } from "../../core/save.js";

export function titleScreen(app) {
  const slots = listSlots();
  const hasSave = slots.some(Boolean);
  return {
    title: "野球マイライフ",
    body: [
      h("div", { class: "title-hero" },
        h("div", { class: "logo" }, h("span", {}, "BASEBALL MY LIFE"), "野球マイライフ"),
        h("p", {}, h("span", { class: "phrase" }, "ドラフトで入団して、"), h("span", { class: "phrase" }, "引退までのプロ野球人生を送ろう"))),
      button("はじめから", () => app.go("slots", { mode: "new" })),
      button("つづきから", () => app.go("slots", { mode: "load" }), "btn secondary", { disabled: !hasSave }),
      button("セーブ管理", () => app.go("manage"), "btn secondary"),
      button("⚙️ 設定", () => app.go("settings"), "btn secondary"),
      loadHall().length ? button(`🏛️ 殿堂（${loadHall().length}人）`, () => app.go("hall"), "btn secondary") : null,
      h("p", { class: "muted small center", style: "margin-top:18px" }, "セーブはこの端末の中に保存されます。消えたときのために、ときどき「セーブ管理」から書き出しておいてください。"),
    ],
  };
}

function slotCard(i, meta, onclick, label) {
  return h("button", { class: "action", type: "button", onclick },
    h("span", { class: "a-name" },
      `セーブ ${i + 1}`,
      meta
        ? h("small", {}, `${meta.name}（${meta.team}）${meta.retired ? "引退" : `${meta.year}年目 ${meta.age}歳・${meta.status}`}`, h("br"), meta.career)
        : h("small", {}, "空き")),
    h("span", { class: "a-fat" }, label));
}

/** はじめから（枠を選ぶ）・つづきから（枠を読み込む） */
export function slotsScreen(app, { mode }) {
  const slots = listSlots();
  const list = slots.map((meta, i) => {
    if (mode === "new") {
      return slotCard(i, meta, async () => {
        if (meta && !(await confirmDialog(`セーブ ${i + 1} の「${meta.name}」を消して、新しく始めますか？`, "消して始める"))) return;
        app.S.slot = i;
        app.S.newHero = null;
        app.go("create");
      }, meta ? "上書き" : "ここに作る");
    }
    return slotCard(i, meta, async () => {
      if (!meta) return;
      try {
        app.S.G = await loadFromSlot(i);
        app.S.slot = i;
        app.S.flow = null;
        app.go("home");
      } catch (e) {
        await alertDialog(e.message);
      }
    }, meta ? "読み込む" : "");
  });
  return {
    title: mode === "new" ? "はじめから" : "つづきから",
    body: [
      h("p", { class: "muted small" }, mode === "new" ? "保存する枠を選んでください" : "続きを遊ぶ選手を選んでください"),
      h("div", { class: "action-list" }, list),
      h("div", { class: "spacer" }),
      button("もどる", () => app.go("title"), "btn secondary"),
    ],
  };
}

/** 書き出した文字列を表示して、コピーしやすくする */
export async function showExport(app, G) {
  const text = await exportString(G);
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch { /* コピーできない環境では下の欄から手でコピーしてもらう */ }
  app.updateSettings({ lastExport: Date.now() });
  const area = h("textarea", { class: "input", readOnly: true, value: text, onfocus: (e) => e.target.select() });
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      h("p", {}, copied
        ? "セーブデータをコピーしました。メモアプリなどに貼り付けて保管してください。"
        : "下の文字列をすべて選んでコピーし、メモアプリなどに貼り付けて保管してください。"),
      area,
      h("p", { class: "muted small", style: "margin-top:8px" }, `長さ ${Math.round(text.length / 1024)}KB`),
      button("コピーする", async (e) => {
        area.focus();
        area.setSelectionRange(0, text.length);
        let ok = false;
        try { await navigator.clipboard.writeText(text); ok = true; } catch { try { ok = document.execCommand("copy"); } catch { ok = false; } }
        e.target.textContent = ok ? "コピーしました" : "選んだ文字列を長押ししてコピーしてください";
      }, "btn secondary"),
      button("閉じる", () => overlay.remove())));
  document.body.append(overlay);
}

/** 文字列を貼り付けて、指定の枠に読み込む */
export async function doImport(app, text, slot) {
  try {
    const G = await importString(text);
    await saveToSlot(slot, G);
    return G;
  } catch (e) {
    await alertDialog(e.message);
    return null;
  }
}

/**
 * 読み込みの小窓：文字列を貼り付けて読み込む。fixedSlot があればその枠に、なければ枠を選ぶ
 * @returns Promise<{ G, slot } | null>
 */
export function importDialog(app, fixedSlot = null) {
  return new Promise((resolve) => {
    const slots = listSlots();
    let target = fixedSlot ?? Math.max(0, slots.findIndex((m) => !m));
    const area = h("textarea", { class: "input", placeholder: "YML1. で始まる文字列を貼り付け", style: "min-height:96px" });
    const pick = fixedSlot === null ? h("div", { class: "choices three", style: "margin-top:8px" }, slots.map((m, i) => {
      const b = h("button", { class: "choice", type: "button", "aria-pressed": String(i === target), onclick: () => {
        target = i;
        for (const x of pick.children) x.setAttribute("aria-pressed", String(x === b));
      } }, `セーブ ${i + 1}`, h("span", { class: "sub" }, m ? "上書き" : "空き"));
      return b;
    })) : null;
    const close = (v) => { overlay.remove(); resolve(v); };
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        h("p", {}, "書き出しておいた文字列を貼り付けると、その時点から再開できます。"),
        area,
        pick,
        h("div", { class: "dialog-buttons", style: "margin-top:12px" },
          button("やめる", () => close(null), "btn secondary"),
          button("読み込む", async () => {
            const m = listSlots()[target];
            if (m && !(await confirmDialog(`セーブ ${target + 1} の「${m.name}」を上書きします。`, "上書きする"))) return;
            const G = await doImport(app, area.value, target);
            if (G) close({ G, slot: target });
          }))));
    document.body.append(overlay);
  });
}

export function manageScreen(app) {
  const slots = listSlots();
  const rows = slots.map((meta, i) => h("section", { class: "card slot-row" },
    h("div", { class: "slot-info" },
      h("strong", {}, `セーブ ${i + 1}`),
      meta
        ? h("div", { class: "small" }, `${meta.name}（${meta.team}）${meta.year}年目・${meta.status}`)
        : h("div", { class: "muted small" }, "空き")),
    meta ? h("div", { class: "slot-buttons" },
      button("書き出す", async () => {
        try { await showExport(app, await loadFromSlot(i)); } catch (e) { await alertDialog(e.message); }
      }, "btn small secondary"),
      button("消す", async () => {
        if (!(await confirmDialog(`セーブ ${i + 1} の「${meta.name}」を消します。元に戻せません。`, "消す"))) return;
        deleteSlot(i);
        app.refresh();
      }, "btn small danger")) : null));

  return {
    title: "セーブ管理",
    body: [
      ...rows,
      button("📋 文字列から読み込む", async () => {
        const r = await importDialog(app);
        if (r) { await alertDialog(`セーブ ${r.slot + 1} に読み込みました。`); app.refresh(); }
      }, "btn secondary"),
      button("もどる", () => app.go("title"), "btn secondary"),
    ],
  };
}
