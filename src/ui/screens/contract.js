// 契約更改：評価点の内訳と提示額、3択（サイン・増額を求める・保留）
import { h, button, card, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { signContract, askRaise, holdContract, refreshOldOffer } from "../../core/hero/contract.js";
import { presidentOf, isBigContract } from "../../core/hero/president.js";
import { money } from "../format.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { tendencyList } from "../../core/league/skills.js";
import { canHoldMeeting } from "../../core/hero/meeting.js";
import { tendencyChip } from "../skillview.js";

export function contractScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const c = p.life.contract;
  if (!c) return { title: "契約更改", body: [card(null, h("p", {}, "今は契約更改の時期ではありません")), button("もどる", () => app.go("home"), "btn secondary")] };
  refreshOldOffer(G); // 前の計算式のまま開いていた交渉は出し直す
  const W = CONFIG.contract;
  const lastWeek = G.week >= 40;
  const pct = Math.round(((c.offer - c.before) / c.before) * 100);
  const fast = app.S.settings.speed === "fast";
  const pres = presidentOf(p.teamId);
  const { big, mega } = isBigContract(c);
  const presExpr = mega || big || pct >= 10 ? "smile" : pct < 0 ? "serious" : "normal";
  const presTalk = mega
    ? [`「${p.name}、球界を代表する活躍だった。${money(c.offer)}という大型契約を提示させてもらう！」`]
    : big
      ? [`「${p.name}、素晴らしい働きだった。大台を超える年俸 ${money(c.offer)} を用意したぞ」`]
      : pct >= 10
        ? [`「今季の活躍（評価点 ${c.score}）を評価させてもらった。来季の年俸は ${money(c.offer)} でどうだ」`]
        : pct < 0
          ? [`「今季の評価は ${c.score} 点だ。厳しい提示だが、来季の年俸は ${money(c.offer)} でお願いしたい」`]
          : [`「今季の評価は ${c.score} 点。来季の年俸は ${money(c.offer)} を提示しよう」`];

  const officeDialog = (lines, expr = "normal") => new Promise((resolve) => {
    const ov = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        sceneView({
          sceneId: "officeRoom",
          time: sceneTime(G.week),
          teamId: p.teamId,
          people: [
            { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: expr } },
            { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
          ],
          fast,
          compact: true,
        }),
        talk({
          face: personFace("president", { seed: pres.seed, teamId: p.teamId, expression: expr, size: 48 }),
          name: pres.label,
          lines,
          fast: true,
          compact: true,
        }),
        button("OK", () => { ov.remove(); resolve(); })));
    document.body.append(ov);
  });

  const done = async (lines, expr = presExpr) => {
    await app.save();
    if (lines) await officeDialog(Array.isArray(lines) ? lines : [lines], expr);
    app.go("home");
  };

  // 2度押し（iPhone のダブルタップなど）で、終わった交渉をもう一度しないように
  let busy = false;
  const once = (fn) => async () => {
    if (busy || c.done) return;
    busy = true;
    try { await fn(); } finally { busy = false; }
  };
  const body = [
    h("section", { class: "card hero-card" },
      avatar(p, { size: 56, condition: p.life.condition }),
      h("div", {}, h("div", { class: "hero-name" }, "契約更改"), h("div", { class: "muted small" }, `${G.L.year}年目のシーズンの評価`))),
    card(null,
      sceneView({
        sceneId: "officeRoom",
        time: sceneTime(G.week),
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: presExpr } },
          { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
        ],
        fast,
      }),
      talk({
        face: personFace("president", { seed: pres.seed, teamId: p.teamId, expression: presExpr, size: 48 }),
        name: pres.label,
        lines: presTalk,
        fast,
        compact: true,
      })),
    card(`📋 評価点 ${c.score}`,
      h("ul", { class: "reasons" }, c.parts.map((x) => h("li", {}, h("span", {}, x.text), h("span", { class: x.value >= 0 ? "up" : "down" }, `${x.value >= 0 ? "+" : ""}${x.value}`))))),
    h("section", { class: "card offer" },
      h("div", { class: "offer-head" },
        personFace("president", { seed: pres.seed, teamId: p.teamId, expression: presExpr, size: 52 }),
        h("div", { class: "muted small" }, `${pres.label}からの提示額`),
        big ? h("span", { class: "chip gold", style: "margin-left:auto" }, mega ? "✨ 超大型契約" : "✨ 大型契約") : null),
      h("div", { class: "offer-amount" }, money(c.offer)),
      h("div", { class: pct >= 0 ? "up" : "down" }, `今の年俸 ${money(c.before)} から ${pct >= 0 ? "+" : ""}${pct}%${c.raised ? "（増額に応じてくれた）" : ""}`),
      c.value ? h("div", { class: "muted small", style: "margin-top:4px" }, `評価に見合う年俸の目安：${money(c.value)}`) : null),
    canHoldMeeting(G) ? (() => {
      const tds = tendencyList(p);
      return card("🗣️ 監督との面談（作戦の傾向）",
        tds.length
          ? h("div", { class: "td-chips", style: "margin-bottom:8px" }, tds.map(tendencyChip))
          : h("p", { class: "muted small", style: "margin-bottom:8px" }, "いまは「おまかせ（指定なし）」"),
        button(tds.length ? "作戦の傾向を見直す" : "作戦の傾向を選ぶ", () => app.go("meeting", { back: "contract" }), "btn small secondary"));
    })() : null,
    h("div", { class: "sticky-cta" },
      button("サインする", once(async () => {
        signContract(G);
        const line = big
          ? `「ありがとう。${money(c.offer)}の大きな契約だ、来季もチームを頼むぞ」`
          : `「よし、サインありがとう。来季も頼むぞ」`;
        await done([line, `${money(c.offer)}でサインした。来季から新しい年俸です。`], "smile");
      })),
      h("div", { class: "btn-row" },
        button(c.asked ? "増額は求めた" : "増額を求める", once(async () => {
          if (c.asked) return;
          const r = askRaise(G, G.rng);
          await app.save();
          await officeDialog(
            r.ok
              ? [`「分かった、期待を込めて少し上乗せしよう。${money(r.offer)}でどうだ」`, `提示額は ${money(r.offer)} に上がった。`]
              : [`「今の評価ではこれが精一杯だ」`, `…断られた。監督の信頼度が少し下がった（${W.ask.failTrust}）。`],
            r.ok ? "smile" : "serious"
          );
          app.refresh();
        }), "btn small secondary", { disabled: c.asked }),
        button(c.holds >= W.holdMax || lastWeek ? "もう保留できない" : `保留（あと${W.holdMax - c.holds}回）`, once(async () => {
          if (c.holds >= W.holdMax || lastWeek) return;
          holdContract(G);
          await done(["「焦ることはない。よく考えて、来週また話をしよう」", "保留した。来週また交渉する。"], "normal");
        }), "btn small secondary", { disabled: c.holds >= W.holdMax || lastWeek }))),
  ];
  return { title: "契約更改", sub: weekLabel(G.L.year, G.week), body };
}
