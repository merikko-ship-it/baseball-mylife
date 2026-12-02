// ホーム（週の画面）と、行動を選ぶ画面
import { h, button, card, meter, confirmDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekInfo, weekLabel } from "../../core/calendar.js";
import { heroOf, weekPlan } from "../../core/career.js";
import { availableActions, needsConfirm } from "../../core/hero/week.js";
import { shouldRemindExport } from "../storage.js";
import { abilityName, abil, rank, statusName, conditionName, team, money, fatigueWord, batLine } from "../format.js";
import { beginWeek } from "./week.js";
import { showExport } from "./title.js";

const COND_CHIP = ["red", "red", "gray", "green", "gold"];

export function abilityGrid(p) {
  return h("div", { class: "abilities" }, CONFIG.ability.keys.map((k) => {
    const r = rank(p.ab[k]);
    return h("div", { class: "ability" },
      h("span", { class: "name" }, abilityName(k)),
      h("span", { class: `rank rank-${r}` }, r),
      h("span", { class: "num" }, abil(p.ab[k])));
  }));
}

function weekGamesText(G, plan, p) {
  const g = plan.info.games;
  if (!g) return "試合なし";
  if (g === "allStar") return "オールスター（選ばれたら出場）";
  if (g === "postseason") return "ポストシーズン";
  if (g === "exhibition") return plan.games ? `オープン戦 ${plan.games}試合` : "オープン戦（育成は出場なし）";
  const lv = p.level === "active" ? "一軍" : "二軍";
  return `${g === "interleague" ? "交流戦" : "公式戦"} ${plan.games}試合（${lv}）`;
}

export function homeScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const life = p.life;
  const plan = weekPlan(G);
  const info = weekInfo(G.week);
  const body = [];

  if (shouldRemindExport(app.S.settings)) {
    body.push(h("div", { class: "banner" },
      "しばらくセーブを書き出していません。Safari はしばらく開かなかったサイトのデータを消すことがあるので、書き出しておきましょう。",
      button("いま書き出す", () => showExport(app, G).then(() => app.refresh()), "btn small secondary")));
  }
  if (life.injury) {
    body.push(h("div", { class: "banner red" }, `ケガ（${life.injury.name}）で離脱中。あと${life.injury.weeksLeft}週は休養しかできません。`));
  }

  body.push(card(null,
    h("div", { class: "row" },
      h("span", { class: "chip" }, statusName(life.status)),
      h("span", { class: "chip gray" }, info.phase.name),
      h("span", { class: `chip ${COND_CHIP[life.condition]}` }, conditionName(life.condition))),
    h("p", { style: "margin-top:8px" }, h("strong", {}, p.name), `　${team(p.teamId)}・${p.pos}・${p.age}歳`),
    h("p", { class: "muted small" }, `今週：${weekGamesText(G, plan, p)}`)));

  body.push(card("コンディション",
    meter(`疲労（${fatigueWord(life.fatigue)}）`, life.fatigue, 100, { cls: life.fatigue > 70 ? "bad" : life.fatigue > 50 ? "warn" : "" }),
    meter("やる気", life.motivation),
    meter("監督の信頼度", life.trust, 100, { cls: "trust" })));

  body.push(card("能力", abilityGrid(p)));

  const s = p.s, fs = p.fs;
  body.push(card("今季の成績",
    h("dl", { class: "kv" },
      h("dt", {}, "一軍"), h("dd", { class: "small" }, batLine(s)),
      h("dt", {}, "二軍"), h("dd", { class: "small" }, batLine(fs)))));

  body.push(card("お金",
    h("dl", { class: "kv" },
      h("dt", {}, "年俸"), h("dd", {}, money(life.salary)),
      h("dt", {}, "貯金"), h("dd", {}, money(life.money)))));

  body.push(h("div", { class: "sticky-cta" }, button("行動を選ぶ", () => app.go("actions"))));

  return { title: "ホーム", sub: weekLabel(G.L.year, G.week), body };
}

function actionEffect(a) {
  if (!a.grows) return a.id === "rest" ? "疲れが取れる・体調が戻りやすい" : "やる気が上がる・お金がかかる";
  if (a.grows === "choose") return "選んだ能力が大きく伸びる・信頼度も上がる";
  return Object.keys(a.grows).map((k) => abilityName(k)).join("・") + "が伸びる" + (a.injuryMul ? "・ケガしやすい" : "");
}

export function actionsScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const sel = { action: null, extra: false, target: null };
  const list = h("div", { class: "action-list" });
  const extras = h("div");
  const go = button("この行動で1週間すごす", async () => {
    if (!sel.action) return;
    if (needsConfirm(p, sel.action) && !(await confirmDialog(`疲れがたまっています（疲労 ${Math.round(p.life.fatigue)}）。\n無理をして練習しますか？ ケガをしやすくなります。`, "無理をする"))) return;
    go.disabled = true;
    beginWeek(app, { action: sel.action, extra: sel.extra, target: sel.target });
  }, "btn", { disabled: true });

  const renderExtras = () => {
    const a = CONFIG.actions.find((x) => x.id === sel.action);
    extras.replaceChildren();
    if (!a) return;
    if (a.grows === "choose") {
      const box = h("div", { class: "choices" });
      for (const k of CONFIG.ability.keys) {
        const b = h("button", { class: "choice", type: "button", "aria-pressed": String(sel.target === k), onclick: () => {
          sel.target = k;
          for (const x of box.children) x.setAttribute("aria-pressed", String(x === b));
          go.disabled = false;
        } }, abilityName(k));
        box.append(b);
      }
      extras.append(h("div", { class: "cta-extra" }, h("div", { class: "small muted" }, "どの能力を鍛える？"), box));
    }
    if (a.grows) {
      const cb = h("input", { type: "checkbox", checked: sel.extra, onchange: (e) => { sel.extra = e.target.checked; } });
      extras.append(h("div", { class: "cta-extra" }, h("label", { class: "toggle" }, cb, h("span", {}, "居残り練習もする", h("span", { class: "muted small" }, `　伸び ×${CONFIG.extraPractice.growthMul}・疲れも ×${CONFIG.extraPractice.fatigueMul}`)))));
    }
    go.disabled = a.grows === "choose" && !sel.target;
  };

  for (const { action: a, ok, reason } of availableActions(p, G.week)) {
    const fat = a.fatigue > 0 ? `疲労 +${a.fatigue}` : `疲労 ${a.fatigue}`;
    const b = h("button", { class: "action", type: "button", disabled: !ok, "aria-pressed": "false", onclick: () => {
      sel.action = a.id;
      sel.target = null;
      for (const x of list.children) x.setAttribute("aria-pressed", String(x === b));
      renderExtras();
    } },
    h("span", { class: "a-name" }, a.name, h("small", {}, ok ? actionEffect(a) : reason)),
    h("span", { class: "a-fat" }, a.cost ? `${a.cost[0]}〜${a.cost[1]}万円` : fat));
    list.append(b);
  }

  return {
    title: "今週の行動",
    sub: `${weekLabel(G.L.year, G.week)}・疲労 ${Math.round(p.life.fatigue)}・${conditionName(p.life.condition)}`,
    body: [
      list,
      h("div", { class: "spacer" }),
      button("もどる", () => app.go("home"), "btn secondary"),
      h("div", { class: "sticky-cta" }, extras, go),
    ],
  };
}
