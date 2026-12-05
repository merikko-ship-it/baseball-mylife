// ライバルの画面（第2弾 2b）。計算は core/hero/rivals.js
//   成績 › ライバル のタブ、週のまとめの「宿命の対決」、ホームのタイトル争いのマス、名前の付け直し
import { h, button, card } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { overall } from "../../core/league/player.js";
import { avg, era, innings } from "../../core/league/stats.js";
import { heroRivals, rivalPlayer, renameRival, h2hText, catName, catValue, raceLine } from "../../core/hero/rivals.js";
import { teamShort, f3, itemIcon } from "../format.js";
import { avatar } from "../avatar.js";
import { peekName, linkPlayerNames } from "../peek.js";
import { familyName } from "../../core/names.js";

const EV_NAME = { "1B": "ヒット", "2B": "二塁打", "3B": "三塁打", HR: "ホームラン", BB: "四球", K: "三振", OUT: "凡退", ROE: "エラーで出塁", SAC: "犠打", SF: "犠牲フライ", BUNT_HIT: "バントヒット", BUNT_FAIL: "バント失敗", DP: "併殺打", GIDP: "併殺打" };

/** 今季の成績を1行に */
function seasonText(p) {
  const s = p.s;
  if (p.role === "p") {
    if (!s.g) return "一軍の登板なし";
    return `${s.g}登板 ${s.w}勝${s.l}敗${s.sv ? ` ${s.sv}S` : ""} 防御率${s.out ? era(s).toFixed(2) : "—"} ${s.so}奪三振（${innings(s.out)}回）`;
  }
  if (!s.pa) return "一軍の出場なし";
  return `${s.g}試合 打率${f3(avg(s))} ${s.hr}本 ${s.rbi}打点 ${s.sb}盗塁`;
}

function careerText(p) {
  const c = p.c;
  if (p.role === "p") return c.g ? `通算 ${c.w}勝${c.l}敗${c.sv ? ` ${c.sv}S` : ""} ${c.so}奪三振` : "通算の一軍成績なし";
  return c.pa ? `通算 打率${f3(avg(c))} ${c.hr}本 ${c.h}安打` : "通算の一軍成績なし";
}

/** タイトルを「本塁打王2・MVP1」のように */
function titleCount(titles) {
  const m = {};
  for (const t of titles) { const k = t.name.replace(/（.+?）/, ""); m[k] = (m[k] || 0) + 1; }
  return Object.entries(m).map(([k, n]) => `${k}${n > 1 ? `×${n}` : ""}`).join("・");
}

/** 成績 › ライバル */
export function rivalsView(app, G) {
  const R = heroRivals(G);
  if (!R) return [h("p", { class: "muted small" }, "ライバルはまだいない")];
  const hero = G.L.players[G.heroId];
  const out = [];
  for (const r of R.list) {
    const p = rivalPlayer(G, r);
    const head = r.kind === "duel" ? "⚔️ 対決の相手" : "🏆 タイトル争いの相手";
    const role = r.role === "p" ? "投手" : p ? p.pos : r.pos;
    const rows = [];
    if (p) {
      rows.push(h("div", { class: "rival-head" },
        avatar(p, { size: 52, mark: p.injured ? "sweat" : null }),
        h("div", {},
          h("div", { class: "hero-name", style: "font-size:17px" },
            peekName(p.id, r.name),
            p.captain || p.life?.captain ? itemIcon("captain", 18, { teamId: p.teamId, ariaLabel: "キャプテン", decorative: false }) : null,
            h("span", { class: "hero-num" }, `総合${overall(p)}`)),
          h("div", { class: "muted small" }, `${teamShort(p.teamId)}・${role}・${p.age}歳・${p.injured ? "🩹ケガ" : p.level === "active" ? "一軍" : "二軍"}`),
          h("button", { type: "button", class: "grid-link small link", onclick: () => renameDialog(app, r.kind, r.name) }, "✏️ 名前を変える"))));
      rows.push(h("p", { class: "small", style: "margin:6px 0 0" }, `今季：${seasonText(p)}`));
      rows.push(h("p", { class: "muted small", style: "margin:2px 0 0" }, `${careerText(p)}${p.titles.length ? `／${titleCount(p.titles)}` : ""}`));
    } else {
      rows.push(h("p", { class: "small" }, `${r.name}（${role}）は${r.retired ? `${r.retired.year}年目のオフに引退した` : "もういない"}`));
    }
    if (r.kind === "duel") {
      const t = r.h2h;
      const ba = t.ab ? f3(t.h / t.ab) : "—";
      rows.push(h("p", { class: "small", style: "margin:8px 0 0" }, h("strong", {}, `通算の対決：${t.pa ? h2hText(t) : "まだ対戦なし"}`), t.ab ? `（打率${ba}）` : ""));
      const years = Object.keys(r.years).sort((a, b) => b - a).slice(0, 5);
      if (years.length) rows.push(h("p", { class: "muted small", style: "margin:2px 0 0" }, years.map((y) => `${y}年目 ${h2hText(r.years[y])}`).join("／")));
      rows.push(h("p", { class: "muted small", style: "margin:4px 0 0" }, hero.role === "p" ? "（ライバルの打撃成績。一軍の公式戦とポストシーズン）" : "（一軍の公式戦とポストシーズン）"));
    } else if (p) {
      rows.push(h("p", { class: "small", style: "margin:8px 0 0" }, h("strong", {}, `今季の${catName(r.cat)}：自分 ${catValue(r.cat, hero.s)} ／ `, peekName(p.id, familyName(r.name)), ` ${catValue(r.cat, p.s)}`)));
    }
    out.push(card(head, ...rows));
  }
  out.push(h("p", { class: "muted small", style: "margin:0 4px" }, "同じ年にプロ入りした2人。対決でいい結果を出すと、やる気と覚醒ゲージが上がります"));
  return out;
}

/** 名前を付け直す小窓 */
function renameDialog(app, kind, name) {
  const input = h("input", { type: "text", value: name, maxLength: 12, class: "input", style: "margin:8px 0 14px", "aria-label": "ライバルの名前" });
  const close = () => overlay.remove();
  const ok = async () => {
    if (renameRival(app.S.G, kind, input.value)) {
      try { await app.save(); } catch (e) { /* 次の週の終わりに保存される */ }
    }
    close();
    app.refresh();
  };
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
    h("div", { class: "dialog" },
      h("p", {}, "ライバルの名前（姓と名のあいだは空白）"),
      input,
      h("div", { class: "dialog-buttons" }, button("やめる", close, "btn secondary"), button("決める", ok))));
  document.body.append(overlay);
  input.focus();
}

/**
 * 週のまとめの「宿命の対決」：1打席ずつ。最初の打席は開いて、残りは押すと開く
 * @param duels finishWeek の summary.duels（まとめて進めたときは全部の週の分）
 */
export function duelCard(G, duels) {
  if (!duels || !duels.length) return null;
  const R = heroRivals(G);
  const r = R && R.list.find((x) => x.kind === "duel");
  const name = r ? r.name : "ライバル";
  const hero = G?.L?.players?.[G.heroId];
  const rp = r ? rivalPlayer(G, r) : null;
  const contextPlayers = [hero, rp].filter(Boolean);
  const items = duels.map((d, i) => {
    const mark = d.win ? (d.big ? "◎" : "○") : "×";
    const label = `${mark} ${i + 1}打席目：${EV_NAME[d.ev] || d.ev}`;
    return h("details", { class: "duel", open: i === 0 ? true : null },
      h("summary", {}, label),
      ...d.lines.map((t) => h("p", { class: "feed-line static" }, linkPlayerNames(t, G, { contextPlayers }))));
  });
  return card(h("span", {}, "⚔️ 宿命の対決 vs ", rp ? peekName(rp.id, name) : name), ...items);
}

/** ホームの1マス：タイトル争いの差（押すと成績 › ライバル） */
export function raceCell(app, G) {
  const x = raceLine(G);
  if (!x) return null;
  return h("button", { class: "grid-link", type: "button", onclick: () => app.go("stats", { view: "rivals" }) },
    h("span", { class: "small link" }, `⚔️ ${x.catName}争い ›`),
    h("div", {}, `自分 ${x.me} ／ ${familyName(x.name)} ${x.them}`));
}
