// お金と暮らし（第2弾 2d）：住まい・専属スタッフ・特注の道具・車。計算は core/hero/life.js
import { h, setChildren, button, card, confirmDialog, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import {
  homeDef, canMove, moveCost, moveHome, canHire, hireStaff, dismissStaff, staffCostNow,
  gearItems, canBuyGear, buyGear, canBuyCar, buyCar, spendingList, fansText, donate, socialPoints, campDef,
} from "../../core/hero/life.js";
import {
  ownedKeyItems, consumableDefs, consumableCount, canBuyConsumable, buyConsumable, hasUsableConsumable, activeEffects, buildTrophyShelf,
} from "../../core/hero/items.js";
import { money, itemIcon } from "../format.js";
import { personFace } from "../people.js";
import { carItemId, gearItemId } from "../svgBridge.js";
import { familyView } from "./family.js";
import { openItemUseSheet } from "./home.js";
import { sceneView, talk, sceneTime, homeSceneSpec } from "../scene.js";

const pct = (x) => `${Math.round(x * 100)}%`;

function homeEffect(x) {
  const out = [];
  if (x.rest) out.push(`休養 +${pct(x.rest)}`);
  if (x.play) out.push(`遊びのやる気 +${x.play}`);
  if (x.keepMotivation) out.push("やる気が下がりにくい");
  if (x.fans) out.push(`ファン +${fansText(x.fans)}`);
  return out.length ? out.join("・") : "ふつう";
}

function staffEffect(s) {
  if (s.injuryMul) return `ケガのしやすさ ×${s.injuryMul}`;
  if (s.growthMul) return `練習の伸び ×${s.growthMul}・衰え ×${s.declineMul}`;
  if (s.healMul) return `ケガの週数 ×${s.healMul}・疲れが毎週 ${s.recovery} 多く取れる`;
  return "";
}

/** 1行：顔（任意）と名前・効き目、右に値段とボタン */
function row(name, desc, price, action, icon = null) {
  return h("div", { class: "shop-row" },
    icon,
    h("div", { class: "shop-main" }, h("div", { class: "shop-name" }, name), h("div", { class: "muted small" }, desc)),
    h("div", { class: "shop-side" }, price ? h("div", { class: "small shop-price" }, price) : null, action));
}

const chip = (text) => h("span", { class: "chip green" }, text);

function homePeopleFor(p) {
  const life = p.life;
  return life.spouse
    ? [
        { pos: "left", kind: "spouse", opts: { seed: life.spouse.name, variant: life.spouse.kind, teamId: p.teamId, expression: "smile" } },
        { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: life.condition } },
      ]
    : [{ kind: "hero", player: p, opts: { wearCap: false, condition: life.condition } }];
}

function realtorResultDialog(p, homeItem, message, fast) {
  return new Promise((resolve) => {
    const homeSpec = homeSceneSpec(homeItem.id);
    const doneScene = sceneView({
      sceneId: homeSpec.sceneId,
      variant: homeSpec.variant,
      time: "day",
      teamId: p.teamId,
      people: homePeopleFor(p),
      fast,
      compact: true,
    });
    const doneTalk = talk({
      face: personFace("realtor", { seed: "realtor-main", expression: "smile", size: 44 }),
      name: "不動産屋",
      lines: message.split("\n"),
      fast: true,
      compact: true,
    });
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        doneScene,
        doneTalk,
        button("OK", () => { overlay.remove(); resolve(); })));
    document.body.append(overlay);
  });
}

function openRealtorDialog(app) {
  if (document.querySelector(".overlay")) return;
  const G = app.S.G;
  const p = heroOf(G);
  const life = p.life;
  const L = CONFIG.life;
  const cur = homeDef(life.home);
  const fast = app.S.settings.speed === "fast";

  let pickedId = null;

  const renderShopScene = (variant, expression = "smile") => sceneView({
    sceneId: "realtorShop",
    variant,
    time: "day",
    teamId: p.teamId,
    people: [
      { pos: "left", kind: "realtor", opts: { seed: "realtor-main", expression } },
      { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: life.condition } },
    ],
    fast,
    compact: true,
  });

  const renderTalk = (lines, expression = "smile") => talk({
    face: personFace("realtor", { seed: "realtor-main", expression, size: 44 }),
    name: "不動産屋",
    lines,
    fast: true,
    compact: true,
  });

  const sceneHost = h("div", { class: "dialog-scene" }, renderShopScene("shop", "smile"));
  const talkHost = h("div", {}, renderTalk([
    "「いらっしゃいませ！ 今の暮らしに合う物件をご案内しますよ。」",
    "気になる物件を選ぶと、内見にご案内します。",
  ]));

  const go = button("物件を選ぶ", async () => {
    const x = L.homes.find((item) => item.id === pickedId);
    if (!x) return;
    let msg;
    try { msg = moveHome(p, x.id, CONFIG, { year: G.L.year, week: G.week }); } catch (e) { await alertDialog(String(e.message)); return; }
    overlay.remove();
    await app.save();
    await realtorResultDialog(p, x, msg, fast);
    app.refresh();
  }, "btn", { disabled: true });

  const list = h("div", { class: "camp-list" });
  for (const x of L.homes) {
    const here = x.id === life.home;
    const ok = canMove(p, x.id);
    const price = x.price ? money(x.price) : `月${money(x.rent)}`;
    const btn = h("button", {
      class: "camp-opt",
      type: "button",
      "aria-pressed": "false",
      onclick: () => {
        pickedId = x.id;
        for (const el of list.children) el.setAttribute("aria-pressed", String(el === btn));
        const c = moveCost(p, x.id);
        const lines = [x.intro || homeEffect(x)];
        if (here) {
          lines.push("「いまお住まいの物件ですね。」");
        } else {
          const notes = [];
          if (x.price) notes.push(`購入費 ${money(x.price)}`);
          else if (x.move) notes.push(`引っ越し ${money(x.move)}・月${money(x.rent)}`);
          else notes.push(`寮費 月${money(x.rent)}`);
          if (c.back) notes.push(`今の${cur.name}は ${money(c.back)} で下取り`);
          if (!ok.ok) notes.push(ok.reason);
          lines.push(notes.join("／"));
        }
        setChildren(sceneHost, renderShopScene("viewing", ok.ok ? "smile" : "normal"));
        setChildren(talkHost, renderTalk(lines, ok.ok ? "smile" : "normal"));
        if (!ok.ok) {
          go.disabled = true;
          go.textContent = ok.reason;
        } else {
          go.disabled = false;
          go.textContent = x.price ? "この家を買う" : x.id === "dorm" ? "寮に戻る" : "ここに引っ越す";
        }
      },
    },
    h("span", { class: "camp-head" },
      h("b", {}, x.name),
      here ? chip("今の住まい") : h("span", { class: "small" }, price)),
    x.intro ? h("span", { class: "small" }, x.intro) : null,
    h("span", { class: "muted small" }, `${homeEffect(x)}${!here && !ok.ok ? `（${ok.reason}）` : ""}`));
    list.append(btn);
  }

  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      sceneHost,
      talkHost,
      list,
      h("div", { class: "dialog-buttons", style: "margin-top:12px" },
        button("閉じる", () => overlay.remove(), "btn secondary"),
        go)));
  document.body.append(overlay);
}

export function moneyScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const life = p.life;
  const L = CONFIG.life;

  // 買う前に確かめ、買ったら保存して知らせる
  const act = (question, fn) => async () => {
    if (!(await confirmDialog(question, "はい"))) return;
    let msg;
    try { msg = fn(); } catch (e) { await alertDialog(String(e.message)); return; }
    await app.save();
    await alertDialog(msg);
    app.refresh();
  };
  const buy = (label, ok, onclick) => button(ok.ok ? label : ok.reason, onclick, "btn small", { disabled: !ok.ok });

  const spend = spendingList(p);
  const perMonth = spend.reduce((a, b) => a + b.perMonth, 0);
  const body = [
    h("section", { class: "card info-grid" },
      h("div", {}, h("span", { class: "muted small" }, "🏦 貯金"), h("div", { class: life.money < 0 ? "down" : "" }, money(life.money))),
      h("div", {}, h("span", { class: "muted small" }, "💴 年俸"), h("div", {}, money(life.salary))),
      h("div", {}, h("span", { class: "muted small" }, "📣 ファン"), h("div", {}, fansText(life.fans))),
      h("div", {}, h("span", { class: "muted small" }, "✨ イメージ"), h("div", {}, String(Math.round(life.image))))),
    card(`🧾 毎月の出費 ${money(Math.round(perMonth))}`,
      h("dl", { class: "kv" }, spend.map((x) => [h("dt", {}, x.text), h("dd", {}, money(x.perMonth))])),
      h("p", { class: "muted small", style: "margin:6px 0 0" }, "給料は月ごとに年俸の12分の1。専属スタッフは年の終わりに来年の1年分をまとめて払う（ここでは月割りで表示）")),
  ];

  // 住まい
  const cur = homeDef(life.home);
  const fast = app.S.settings.speed === "fast";
  const homeSpec = homeSceneSpec(life.home);
  const homeScene = sceneView({
    sceneId: homeSpec.sceneId,
    variant: homeSpec.variant,
    time: sceneTime(G.week),
    teamId: p.teamId,
    people: homePeopleFor(p),
    fast,
    compact: true,
  });
  const realtorTip = talk({
    face: personFace("realtor", { seed: "realtor-main", expression: "smile", size: 40 }),
    name: "不動産屋",
    lines: ["「暮らしに合う住まいをご案内します」"],
    fast: true,
    compact: true,
  });
  body.push(card(`🏠 住まい：${cur.name}`,
    homeScene,
    cur.intro ? h("p", { class: "small", style: "margin:0 0 4px" }, cur.intro) : null,
    h("p", { class: "muted small", style: "margin:0 0 8px" }, `効果：${homeEffect(cur)}（${cur.price ? `売却時 ${money(Math.round(cur.price * L.sellRate))}` : `月${money(cur.rent)}`}）`),
    realtorTip,
    button("🏢 不動産屋で住まいを替える", () => openRealtorDialog(app)),
    h("p", { class: "muted small", style: "margin:6px 0 0" }, "家賃が払えなくなると寮に戻ります")));

  // 専属スタッフ
  body.push(card("👥 専属スタッフ", L.staff.map((s) => {
    const on = !!life.staff[s.id];
    const now = staffCostNow(s, G.week);
    const face = personFace("staff", { seed: `staff-${s.id}`, variant: s.id, expression: on ? "smile" : "normal", size: 44 });
    const action = on
      ? button("やめる", act(`${s.name}との契約をやめますか？\n払った分は戻りません。`, () => dismissStaff(p, s.id)), "btn small secondary")
      : buy("雇う", canHire(p, s.id, G.week), act(`${s.name}を雇いますか？\n今年の残りの分 ${money(now)} を払います。来年の分からは、年の終わりに${money(s.perYear)}ずつ。`, () => hireStaff(p, s.id, G.week)));
    return row(s.name + (on ? "（契約中）" : ""), staffEffect(s), `年${money(s.perYear)}`, action, face);
  })));

  // 特注の道具
  const items = gearItems(p);
  body.push(card(
    h("span", { class: "icon-label" }, itemIcon(p.role === "p" ? "gear-pitcherGlove" : "gear-glove", 22, { teamId: p.teamId }), h("span", {}, `特注の道具（${life.gear.length}/${items.length}）`)),
    items.map(([id, name]) => {
      const have = life.gear.includes(id);
      return row(name, "練習の成果と大成功が少し出やすい（今年の終わりまで）", money(L.gear.price),
        have ? chip("今年の分あり") : buy("作る", canBuyGear(p, id), act(`${name}を${money(L.gear.price)}で作りますか？\n今年の終わりまで使えます。`, () => buyGear(p, id))),
        itemIcon(gearItemId(id, p.role), 40, { teamId: p.teamId }));
    }),
    h("p", { class: "muted small", style: "margin:6px 0 0" }, "3つそろうと、さらに練習の成果と大成功が出やすくなる")));

  // 車
  body.push(card(
    h("span", { class: "icon-label" }, itemIcon("car-domestic", 22, { teamId: p.teamId }), h("span", {}, "車")),
    L.cars.map((c) => {
      const have = life.cars.includes(c.id);
      return row(c.name, `買うとやる気 +${c.motivation}・ファン +${fansText(c.fans)}。遊びのやる気 +${c.play}`, money(c.price),
        have ? chip("持っている") : buy("買う", canBuyCar(p, c.id), act(`${c.name}を${money(c.price)}で買いますか？`, () => buyCar(p, c.id))),
        itemIcon(carItemId(c), 40, { teamId: p.teamId }));
    })));

  // 持ち物（大切な持ち物・消耗品）（T-040）
  const keyItems = ownedKeyItems(p);
  const keySection = keyItems.length
    ? h("div", { class: "key-item-grid" }, keyItems.map(({ def, meta }) => {
      const iconEl = def.svgId
        ? itemIcon(def.svgId, 34, { teamId: p.teamId, number: def.svgNumber })
        : h("span", { class: "item-emoji", "aria-hidden": "true" }, def.emoji || "🎒");
      const metaParts = [];
      if (Number.isFinite(meta.year)) metaParts.push(`${meta.year}年目`);
      if (meta.from) metaParts.push(meta.from);
      const sourceText = metaParts.length ? `\n入手：${metaParts.join("・")}` : def.source ? `\n入手：${def.source}` : "";
      return h("button", {
        class: "key-item-btn",
        type: "button",
        onclick: () => alertDialog(`${def.name}\n\n${def.desc}${sourceText}`),
      }, iconEl, h("span", { class: "key-item-name" }, def.name));
    }))
    : h("p", { class: "muted small", style: "margin:0 0 8px" }, "まだ大切な持ち物はない（キャプテン就任・優勝・出会いなどで手に入ることがある）");

  const maxStack = CONFIG.items?.maxStack ?? 5;
  const bagTotal = consumableDefs().reduce((sum, d) => sum + consumableCount(p, d.id), 0);
  const usable = hasUsableConsumable(G);
  const curEffects = activeEffects(G);
  const bagRows = consumableDefs().map((d) => {
    const cnt = consumableCount(p, d.id);
    return row(
      `${d.name}（${cnt}/${maxStack}）`,
      d.desc,
      money(d.price),
      buy("買う", canBuyConsumable(p, d.id), act(`${d.name}を${money(d.price)}で買いますか？\n${d.desc}`, () => buyConsumable(p, d.id))),
      h("span", { class: "item-emoji-badge", "aria-hidden": "true" }, d.emoji || "🎒"),
    );
  });

  const bagUseBar = bagTotal > 0 || curEffects.length
    ? h("div", { class: "item-bar", style: "margin:6px 0 8px" },
      bagTotal > 0 ? button(`🎒 持ち物を使う（残 ${bagTotal}個）`, () => openItemUseSheet(app), "btn small" + (usable ? "" : " secondary") + " item-bag-btn") : null,
      curEffects.length
        ? h("div", { class: "item-active-chips" }, curEffects.map((ef) => h("span", { class: "chip green" }, `${ef.def?.emoji || "🎒"} ${ef.def?.name || ef.id}${ef.def?.effect?.injuryMul ? `（あと${ef.left}週）` : ""}`)))
        : null)
    : null;

  body.push(card(
    "🎒 持ち物",
    h("div", { class: "item-subhead small muted" }, "大切な持ち物（タップで説明）"),
    keySection,
    h("div", { class: "item-subhead small muted", style: "margin-top:10px" }, `消耗品（各${maxStack}個まで）`),
    bagUseBar,
    bagRows,
    h("p", { class: "muted small", style: "margin:6px 0 0" }, "ここ・ホーム・今週の行動画面の「🎒 持ち物を使う」から使えます（1種類1週1個まで）")));

  // 記念品の棚（T-040：保存せず記録から毎回作る）
  const shelf = buildTrophyShelf(p);
  const renderShelfCell = (it) => h("div", { class: "trophy-cell" },
    itemIcon(it.svgId, 34, { teamId: p.teamId, number: it.number }),
    h("span", { class: "trophy-label" }, it.label),
    Number.isFinite(it.year) ? h("span", { class: "trophy-year muted" }, `${it.year}年目`) : null);
  const collapseAt = CONFIG.items?.shelf?.collapseAt ?? 8;
  const shelfHead = shelf.total
    ? h("span", {}, `🏆 記念品の棚（${shelf.total}個）`)
    : "🏆 記念品の棚";
  if (!shelf.total) {
    body.push(card(shelfHead, h("p", { class: "muted small", style: "margin:0" }, "まだ記念品はない（タイトル・表彰・節目の記録・国際大会優勝で棚に並ぶ）")));
  } else {
    const headItems = shelf.items.slice(0, collapseAt);
    const restItems = shelf.items.slice(collapseAt);
    const yearSummary = shelf.byYear.length
      ? h("div", { class: "trophy-years muted small" }, shelf.byYear.map((y) => h("span", { class: "trophy-year-chip" }, `${y.year}年目 ${y.count}個`)))
      : null;
    body.push(card(
      shelfHead,
      yearSummary,
      h("div", { class: "trophy-shelf" }, headItems.map(renderShelfCell)),
      restItems.length
        ? h("details", { class: "trophy-more" },
          h("summary", {}, `ほか ${restItems.length}個をすべて見る`),
          h("div", { class: "trophy-shelf", style: "margin-top:6px" }, restItems.map(renderShelfCell)))
        : null));
  }

  // 寄付（L2）
  const A = L.socialAward;
  const pts = socialPoints(p);
  const g = life.giving || { total: 0, clinics: 0 };
  body.push(card(
    h("span", { class: "icon-label" }, itemIcon("charityMedal", 22, { teamId: p.teamId }), h("span", {}, "寄付・社会貢献")),
    L.donate.map((d) => {
      const label = d.amount >= 10000 ? `${d.amount / 10000}億円` : `${d.amount}万円`;
      return row(`${label}を寄付`, `ファン +${fansText(d.fans)}・イメージ +${d.image}`, null,
        button(life.money >= d.amount ? "寄付する" : "お金が足りない", act(`${label}を寄付しますか？`, () => donate(p, d.amount)), "btn small", { disabled: life.money < d.amount }));
    }),
    h("div", { class: "icon-note", style: "margin:6px 0 0" },
      itemIcon("charityMedal", 24, { teamId: p.teamId }),
      h("p", { class: "muted small", style: "margin:0" },
        `今年の社会貢献：${Math.floor(pts * 10) / 10}点（${A.need}点で年末に社会貢献賞。寄付${A.perPoint}万円で1点、野球教室1回で1点）。これまでの寄付 ${money(g.total || 0)}`))));

  // 家族（L3）
  body.push(card("👪 家族", familyView(p, G.L.year)));

  // 決めた自主トレ先
  if (life.camp) body.push(card("🏝️ 1月の自主トレ", h("p", { class: "small", style: "margin:0" }, `${campDef(life.camp.id).name}${life.camp.star ? `（${life.camp.star.name}と）` : ""}`)));

  body.push(h("div", { class: "sticky-cta" }, button("もどる", () => app.go("home"), "btn secondary")));
  return { title: "お金と暮らし", sub: weekLabel(G.L.year, G.week), body };
}
