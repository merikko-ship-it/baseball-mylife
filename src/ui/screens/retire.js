// 引退：通算成績・タイトル・年度別成績と、人生スロット風の「称号」。殿堂に入れて次の人生へ
import { h, button, card } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { intlPlacementLabel } from "../../core/hero/intl.js";
import { avg, ops, era, f3, innings } from "../../core/league/stats.js";
import { teamShort, team, titleIcon, itemIcon } from "../format.js";
import { avatar } from "../avatar.js";
import { addToHall, loadHall } from "../storage.js";
import { careerMilestones } from "../svgBridge.js";
import { personFace } from "../people.js";
import { sceneView, talk } from "../scene.js";
import { buildHallAlbum } from "../../core/hero/album.js";
import { canStartSecondGen, legacyChildren, buildSecondGenDraftState } from "../../core/hero/legacy.js";

const DECOYS = ["ヒットメーカー", "長距離砲", "韋駄天", "名手", "いぶし銀", "大黒柱", "新星", "努力の人", "職人", "スター"];
const DECOYS_P = ["大エース", "守護神", "剛腕", "精密機械", "鉄腕", "ブルペンの柱", "新星", "努力の人", "職人", "スター"];

const eraOf = (c) => (c.out ? era(c).toFixed(2) : "—");

/** 殿堂に残す通算の1行 */
function careerLine(r) {
  const c = r.career;
  const main = r.role === "p"
    ? `${c.g}登板 ${c.w}勝${c.l}敗${c.sv ? ` ${c.sv}S` : ""}${c.hld ? ` ${c.hld}H` : ""} 防御率${eraOf(c)} ${c.so}奪三振`
    : `${c.g}試合 ${f3(avg(c))} ${c.h}安打 ${c.hr}本 ${c.rbi}打点 ${c.sb}盗塁`;
  if (r.twoWay && r.career2 && r.career2.g > 0) {
    const c2 = r.career2;
    const sub = r.role === "p"
      ? `${c2.g}試合 ${f3(avg(c2))} ${c2.h}安打 ${c2.hr}本 ${c2.rbi}打点`
      : `${c2.g}登板 ${c2.w}勝${c2.l}敗 防御率${eraOf(c2)} ${c2.so}奪三振`;
    return `${main} ／ ${sub}`;
  }
  return main;
}

/** 称号のリール（スロットのように回って止まる） */
function honorReel(honor, fast, pitcher = false) {
  const n = 14;
  const cells = [];
  const decoys = pitcher ? DECOYS_P : DECOYS;
  for (let i = 0; i < n - 1; i++) cells.push(decoys[i % decoys.length]);
  cells.push(honor);
  const strip = h("div", { class: "slot-strip" }, cells.map((t, i) => h("div", { class: "honor-cell" + (i === n - 1 ? " final" : "") }, t)));
  const win = h("div", { class: "slot-window honor-window" }, strip);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    strip.style.transition = `transform ${fast ? 0.6 : 2.2}s cubic-bezier(0.15, 0.6, 0.2, 1)`;
    strip.style.transform = `translateY(-${(n - 1) * 64}px)`;
  }));
  setTimeout(() => { strip.style.transition = "none"; strip.style.transform = `translateY(-${(n - 1) * 64}px)`; win.classList.add("flash-rainbow"); }, fast ? 700 : 2400);
  return win;
}

export function retireScreen(app, params) {
  const G = app.S.G;
  const r = G.retirement;
  const p = heroOf(G);
  const fast = app.S.settings.speed === "fast";
  // 殿堂に入れる（1回だけ）
  addToHall({
    key: `${G.seed}-${r.name}`, name: r.name, teamId: r.teamId, team: team(r.teamId), pos: r.pos, age: r.age, years: r.years, honor: r.honor,
    line: careerLine(r),
    titles: Object.entries(r.titles).map(([k, v]) => (v > 1 ? `${k}${v}回` : k)).slice(0, 6),
    album: buildHallAlbum(p, CONFIG),
    date: Date.now(),
  });
  const view = params.view || "career";
  const tabs = h("div", { class: "seg" }, [["career", "通算"], ["seasons", "年度別"]].map(([id, label]) =>
    h("button", { type: "button", "aria-pressed": String(id === view), onclick: () => app.go("retire", { view: id }) }, label)));
  const body = [];
  if (view === "career") {
    body.push(sceneView({
      sceneId: "retireCeremony",
      variant: r.role === "p" ? "pitcher" : "batter",
      time: "evening",
      teamId: r.teamId,
      pose: { poseId: "retire", hero: p, teamId: r.teamId },
      fast,
    }));
    body.push(h("section", { class: "card retire-head" },
      avatar(p, { size: 72, condition: 3 }),
      h("div", {},
        h("div", { class: "hero-name" },
          r.name,
          p.captain || p.life?.captain ? itemIcon("captain", 20, { teamId: r.teamId, ariaLabel: "キャプテン", decorative: false }) : null),
        h("div", { class: "muted small" }, `${team(r.teamId)}・${r.pos}・${r.age}歳で引退（プロ${r.years}年）`),
        h("div", { class: "small", style: "margin-top:4px" }, r.reason))));
    if (r.family) {
      const famPerson = p.life?.spouse
        ? { kind: "spouse", name: p.life.spouse.name, obj: p.life.spouse }
        : p.life?.partner
          ? { kind: "partner", name: p.life.partner.name, obj: p.life.partner }
          : null;
      if (famPerson) {
        body.push(card(null, talk({
          face: personFace(famPerson.kind, { seed: famPerson.obj.name, variant: famPerson.obj.kind, teamId: r.teamId, expression: "smile", size: 48 }),
          name: famPerson.name,
          lines: [r.family],
          fast,
          compact: true,
        })));
      } else {
        body.push(h("div", { class: "banner small" }, `💐 ${r.family}`));
      }
    }
    body.push(h("section", { class: "card center" }, h("div", { class: "muted small" }, "称号"), honorReel(r.honor, fast, r.role === "p")));
    const c = r.career;
    const titleCount = Object.values(r.titles).reduce((a, b) => a + b, 0);
    const cell = (label, v) => h("div", {}, h("span", { class: "muted small" }, label), h("div", {}, v));
    body.push(r.role === "p"
      ? h("section", { class: "card info-grid four" },
        cell("登板", c.g), cell("勝利", c.w), cell("敗戦", c.l), cell("防御率", eraOf(c)),
        cell("セーブ", c.sv), cell("ホールド", c.hld || 0), cell("奪三振", c.so), cell("投球回", innings(c.out).replace(/ .*/, "")))
      : h("section", { class: "card info-grid four" },
        cell("試合", c.g), cell("安打", c.h), cell("本塁打", c.hr), cell("打点", c.rbi),
        cell("打率", f3(avg(c))), cell("OPS", f3(ops(c))), cell("盗塁", c.sb), cell("タイトル", titleCount)));
    if (r.role === "p") body.push(h("p", { class: "muted small center" }, `先発 ${c.gs}・タイトル ${titleCount}`));
    if (r.twoWay && r.career2 && r.career2.g > 0) {
      const c2 = r.career2;
      body.push(r.role === "p"
        ? h("section", { class: "card info-grid four" },
          cell("試合", c2.g), cell("安打", c2.h), cell("本塁打", c2.hr), cell("打点", c2.rbi),
          cell("打率", f3(avg(c2))), cell("OPS", f3(ops(c2))), cell("盗塁", c2.sb), cell("二刀流", "打撃"))
        : h("section", { class: "card info-grid four" },
          cell("登板", c2.g), cell("勝利", c2.w), cell("敗戦", c2.l), cell("防御率", eraOf(c2)),
          cell("セーブ", c2.sv), cell("ホールド", c2.hld || 0), cell("奪三振", c2.so), cell("投球回", innings(c2.out).replace(/ .*/, ""))));
    }
    const titles = Object.entries(r.titles);
    body.push(card(
      h("span", { class: "icon-label" }, itemIcon("award-mvp", 20, { teamId: r.teamId }), h("span", {}, "獲得タイトル")),
      titles.length
        ? h("div", { class: "title-badges" }, titles.map(([k, v]) =>
          h("span", { class: "title-badge" }, titleIcon(k, 20, { teamId: r.teamId }), h("span", {}, v > 1 ? `${k} ${v}回` : k))))
        : h("p", { class: "muted small" }, "なし")));
    const milestones = careerMilestones(r.career, r.role === "p");
    if (milestones.length) {
      body.push(card(
        h("span", { class: "icon-label" }, itemIcon("milestoneBall", 20, { number: milestones[0].number, teamId: r.teamId }), h("span", {}, "節目の記録")),
        h("div", { class: "title-badges" }, milestones.map((m) =>
          h("span", { class: "title-badge" }, itemIcon("milestoneBall", 24, { number: m.number, teamId: r.teamId }), h("span", {}, m.label))))));
    }
    if (r.intl && r.intl.count > 0) {
      const jp = CONFIG.intl.japan;
      const intlBadges = [
        h("span", { class: "title-badge" }, itemIcon("intl-frame", 20, { color: jp.color, ink: jp.ink }), h("span", {}, `代表選出 ${r.intl.count}回`)),
      ];
      if (r.intl.champions > 0) {
        intlBadges.push(h("span", { class: "title-badge" }, itemIcon("intl-goldMedal", 22, { color: jp.color, ink: jp.ink }), h("span", {}, `世界一 ${r.intl.champions}回`)));
      }
      body.push(card(
        h("span", { class: "icon-label" }, itemIcon("intl-frame", 20, { color: jp.color, ink: jp.ink }), h("span", {}, "日本代表・国際大会")),
        h("div", { class: "title-badges" }, intlBadges),
        (r.intl.records || []).length ? h("div", { style: "margin-top:6px" }, r.intl.records.map((rec) =>
          h("div", { class: "small muted" }, `${rec.year}年目：${intlPlacementLabel(rec.placement)}（${rec.wins}勝${rec.losses}敗${rec.ties ? `${rec.ties}分` : ""}）${rec.active ? "・活躍" : ""}`))) : null));
    }
  } else {
    const PER = 9;
    const page = params.page || 0;
    const pages = Math.max(1, Math.ceil(r.seasons.length / PER));
    const pit = r.role === "p";
    const head = pit ? ["年", "球団", "登", "勝", "敗", "S/H", "防御率"] : ["年", "球団", "試合", "打率", "本", "点", "盗"];
    const row = (x) => (pit
      ? [x.g, x.w, x.l, x.sv ? `${x.sv}S` : x.hld ? `${x.hld}H` : "0", x.era]
      : [x.g, x.avg, x.hr, x.rbi, x.sb]);
    body.push(h("section", { class: "card" }, h("div", { class: "table-scroll" }, h("table", { class: "table" },
      h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
      h("tbody", {}, r.seasons.slice(page * PER, page * PER + PER).map((x) => h("tr", {}, h("td", {}, `${x.year}(${x.age})`), h("td", {}, teamShort(x.teamId)), row(x).map((v) => h("td", {}, v)))))))));
    if (r.twoWay && Array.isArray(r.seasons2) && r.seasons2.length) {
      const pit2 = !pit;
      const head2 = pit2 ? ["年", "球団", "登", "勝", "敗", "S/H", "防御率"] : ["年", "球団", "試合", "打率", "本", "点", "盗"];
      const row2 = (x) => (pit2
        ? [x.g, x.w, x.l, x.sv ? `${x.sv}S` : x.hld ? `${x.hld}H` : "0", x.era]
        : [x.g, x.avg, x.hr, x.rbi, x.sb]);
      body.push(card(pit2 ? "二刀流（投手）" : "二刀流（打撃）", h("div", { class: "table-scroll" }, h("table", { class: "table" },
        h("thead", {}, h("tr", {}, head2.map((x) => h("th", {}, x)))),
        h("tbody", {}, r.seasons2.slice(page * PER, page * PER + PER).map((x) => h("tr", {}, h("td", {}, `${x.year}(${x.age})`), h("td", {}, teamShort(x.teamId)), row2(x).map((v) => h("td", {}, v)))))))));
    }
    if (pages > 1) body.push(h("div", { class: "btn-row" },
      button("← 前", () => app.go("retire", { view, page: page - 1 }), "btn small secondary", { disabled: page === 0 }),
      button(`次 →（${page + 1}/${pages}）`, () => app.go("retire", { view, page: page + 1 }), "btn small secondary", { disabled: page >= pages - 1 })));
  }
  const canSecondGen = canStartSecondGen(G);
  const startSecondGen = () => {
    const kids = legacyChildren(G);
    if (!kids.length) return;
    const goWithChild = (child) => {
      app.S.newHero = buildSecondGenDraftState(G, child, CONFIG);
      app.go("create");
    };
    if (kids.length === 1) {
      goWithChild(kids[0]);
      return;
    }
    const curYear = r.year || G.L?.year || 1;
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        h("h3", { style: "margin:0 0 6px;font-size:16px" }, "👶 どの子どもがプロを目指す？"),
        h("p", { class: "muted small", style: "margin:0 0 10px" }, `${r.name}さん（親）のあとを継ぐ子どもを選んでください`),
        h("div", { class: "retire-child-pick" }, kids.map((k) => {
          const kAge = Math.max(1, curYear - (k.year || curYear) + 1);
          const face = personFace("child", {
            seed: k.name,
            age: kAge,
            skinTone: p.look?.skinTone,
            hairColor: p.look?.hairColor,
            size: 44,
          });
          return h("button", {
            type: "button",
            class: "choice retire-child-btn",
            onclick: () => {
              overlay.remove();
              goWithChild(k);
            },
          },
          face,
          h("span", { class: "retire-child-meta" },
            h("strong", {}, k.name),
            h("span", { class: "muted small" }, `${kAge}歳（${k.year || 1}年目に誕生）`)));
        })),
        h("div", { style: "margin-top:10px" },
          button("もどる", () => overlay.remove(), "btn secondary"))));
    document.body.append(overlay);
  };
  return {
    title: "引退",
    sub: `${r.year}年目のオフ`,
    body: [
      tabs,
      ...body,
      h("div", { class: "sticky-cta" },
        button("📷 アルバムをもう一度見る", () => app.go("album", { mode: "retire", page: 0 }), "btn secondary", { style: "margin-bottom:8px" }),
        canSecondGen
          ? button("👶 子どもがプロを目指す（二世選手で始める）", startSecondGen, "btn second-gen-btn", { style: "margin-bottom:8px" })
          : null,
        button("殿堂に入って、次の人生へ", () => app.toTitle())),
    ],
  };
}

export function hallScreen(app) {
  const list = loadHall();
  const page = (app.S.params && app.S.params.page) || 0;
  const PER = 5;
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const rows = list.slice(page * PER, page * PER + PER).map((x) => h("section", { class: "card compact" },
    h("div", {}, h("strong", {}, x.name), h("span", { class: "muted small" }, `　${x.team}・${x.age}歳で引退（${x.years}年）`)),
    h("div", { class: "small", style: "color:#7c3aed;font-weight:700" }, `「${x.honor}」`),
    h("div", { class: "small" }, x.line),
    x.titles.length
      ? h("div", { class: "title-badges compact", style: "margin-top:4px" }, x.titles.map((t) =>
        h("span", { class: "title-badge muted small" }, titleIcon(t, 16, { teamId: x.teamId }), h("span", {}, t))))
      : null,
    Array.isArray(x.album) && x.album.length
      ? h("div", { style: "margin-top:6px" },
        button(`📷 アルバム（${x.album.length}件）`, () => app.go("album", { mode: "hall", hallKey: x.key, backPage: page }), "btn small secondary hall-album-btn"))
      : null));
  const body = list.length ? rows : [card(null, h("p", { class: "muted" }, "まだ誰もいません。引退した選手がここに残ります。"))];
  if (pages > 1) body.push(h("div", { class: "btn-row" },
    button("← 前", () => app.go("hall", { page: page - 1 }), "btn small secondary", { disabled: page === 0 }),
    button(`次 →（${page + 1}/${pages}）`, () => app.go("hall", { page: page + 1 }), "btn small secondary", { disabled: page >= pages - 1 })));
  body.push(button("もどる", () => app.go("title"), "btn secondary"));
  return { title: "殿堂", body };
}

