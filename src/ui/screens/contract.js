// 契約更改：評価点の内訳と提示額、サイン（1年・複数年）・増額を求める・粘る
import { h, button, card } from "../dom.js";
import { CONFIG, weeksPerYear } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { signContract, askRaise, holdContract, refreshOldOffer, multiYearOptions } from "../../core/hero/contract.js";
import { presidentOf, isBigContract } from "../../core/hero/president.js";
import { money } from "../format.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { tendencyList } from "../../core/league/skills.js";
import { canHoldMeeting } from "../../core/hero/meeting.js";
import { tendencyChip } from "../skillview.js";
import { showAchievementToasts } from "./achievements.js";

function replySummary(reply) {
  if (!reply) return null;
  if (reply.kind === "ask") {
    if (reply.ok) return `球団「期待を込めて ${money(reply.gain)} 上乗せしよう」`;
    return reply.trustDrop
      ? `球団「これが精一杯だ」（信頼 ${reply.trustDrop}）`
      : "球団「今の評価ではこれが精一杯だ」";
  }
  if (reply.kind === "hold") {
    if (reply.over) return "球団「これ以上は出せない」";
    return reply.closed > 0
      ? `球団「歩み寄って ${money(reply.closed)} 上積みした」`
      : "球団「条件はこれが精一杯だ」";
  }
  return null;
}

export function contractScreen(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const c = p.life.contract;
  if (!c) return { title: "契約更改", body: [card(null, h("p", {}, "今は契約更改の時期ではありません")), button("もどる", () => app.go("home"), "btn secondary")] };
  refreshOldOffer(G); // 前の計算式のまま開いていた交渉は出し直す
  const W = CONFIG.contract;
  const lastWeek = G.week >= weeksPerYear(CONFIG) - 1;
  const pct = c.before ? Math.round(((c.offer - c.before) / c.before) * 100) : 0;
  const fast = app.S.settings.speed === "fast";
  const pres = presidentOf(p.teamId);
  const { big, mega } = isBigContract(c);
  const presExpr = c.locked ? "smile" : (mega || big || pct >= 10 ? "smile" : pct < 0 ? "serious" : "normal");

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

  const meetingCard = canHoldMeeting(G) ? (() => {
    const tds = tendencyList(p);
    return card("🗣️ 監督との面談（作戦の傾向）",
      tds.length
        ? h("div", { class: "td-chips", style: "margin-bottom:8px" }, tds.map(tendencyChip))
        : h("p", { class: "muted small", style: "margin-bottom:8px" }, "いまは「おまかせ（指定なし）」"),
      button(tds.length ? "作戦の傾向を見直す" : "作戦の傾向を選ぶ", () => app.go("meeting", { back: "contract" }), "btn small secondary"));
  })() : null;

  // 複数年契約中の確認画面（交渉はない）
  if (c.locked && c.multiYear) {
    const my = c.multiYear;
    const body = [
      h("section", { class: "card hero-card" },
        avatar(p, { size: 56, condition: p.life.condition }),
        h("div", {},
          h("div", { class: "hero-name" }, `複数年契約（残り${my.left}年）`),
          h("div", { class: "muted small" }, `${my.years}年契約の継続中・今季の評価点 ${c.score}`))),
      card(null,
        sceneView({
          sceneId: "officeRoom",
          time: sceneTime(G.week),
          teamId: p.teamId,
          people: [
            { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: "smile" } },
            { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
          ],
          fast,
          compact: true,
        }),
        talk({
          face: personFace("president", { seed: pres.seed, teamId: p.teamId, expression: "smile", size: 48 }),
          name: pres.label,
          lines: [`「${p.name}、${my.years}年契約の途中だな。来季の年俸は引き続き ${money(c.offer)} だ」`],
          fast,
          compact: true,
        })),
      h("section", { class: "card offer" },
        h("div", { class: "offer-head" },
          personFace("president", { seed: pres.seed, teamId: p.teamId, expression: "smile", size: 48 }),
          h("div", { class: "muted small" }, `${my.years}年契約（残り${my.left}年）の年俸`),
          big ? h("span", { class: "chip gold", style: "margin-left:auto" }, mega ? "✨ 超大型契約" : "✨ 大型契約") : null),
        h("div", { class: "offer-amount" }, money(c.offer)),
        h("p", { class: "muted small", style: "margin:6px 0 0" }, "契約期間中は年俸が変わりません（最後の年が終わると通常の契約更改に戻ります）。")),
      meetingCard,
      h("div", { class: "sticky-cta contract-cta" },
        button("確認する", once(async () => {
          signContract(G);
          if (c.lastAchievements?.length) {
            showAchievementToasts(c.lastAchievements, { fast });
            delete c.lastAchievements;
          }
          await done([`「来季も頼むぞ。いいシーズンにしよう」`, `複数年契約（残り${my.left}年）・年俸 ${money(c.offer)} を確認した。`], "smile");
        }))),
    ];
    return { title: "契約更改", sub: weekLabel(G.L.year, G.week), body };
  }

  const presTalk = c.lastReply
    ? [replySummary(c.lastReply) || `「来季の年俸は ${money(c.offer)} だ」`]
    : mega
      ? [`「${p.name}、球界を代表する活躍だった。${money(c.offer)}という大型契約を提示させてもらう！」`]
      : big
        ? [`「${p.name}、素晴らしい働きだった。大台を超える年俸 ${money(c.offer)} を用意したぞ」`]
        : pct >= 10
          ? [`「今季の活躍（評価点 ${c.score}）を評価させてもらった。来季の年俸は ${money(c.offer)} でどうだ」`]
          : pct < 0
            ? [`「今季の評価は ${c.score} 点だ。厳しい提示だが、来季の年俸は ${money(c.offer)} でお願いしたい」`]
            : [`「今季の評価は ${c.score} 点。来季の年俸は ${money(c.offer)} を提示しよう」`];

  const gap = c.value != null ? c.value - c.offer : 0;
  const gapLine = c.value == null
    ? null
    : gap > 0
      ? h("div", { class: "offer-gap under" }, `目安 ${money(c.value)} との差：−${money(gap)}`)
      : gap < 0
        ? h("div", { class: "offer-gap over" }, `目安 ${money(c.value)} との差：+${money(-gap)}`)
        : h("div", { class: "offer-gap" }, `目安 ${money(c.value)} どおり`);

  const replyText = replySummary(c.lastReply);
  const multiOpts = multiYearOptions(p, c);
  const remainHolds = W.holdMax - c.holds;
  const holdDisabled = c.holds >= W.holdMax || lastWeek;
  const holdLabel = holdDisabled
    ? "もう粘れない"
    : [h("span", { class: "btn-main" }, `粘る（残り${remainHolds}回）`), h("span", { class: "btn-sub" }, "翌週に再交渉")];

  const body = [
    h("section", { class: "card hero-card" },
      avatar(p, { size: 52, condition: p.life.condition }),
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
        compact: true,
      }),
      talk({
        face: personFace("president", { seed: pres.seed, teamId: p.teamId, expression: presExpr, size: 44 }),
        name: pres.label,
        lines: presTalk,
        fast,
        compact: true,
      })),
    h("section", { class: "card offer" },
      h("div", { class: "offer-head" },
        personFace("president", { seed: pres.seed, teamId: p.teamId, expression: presExpr, size: 46 }),
        h("div", { class: "muted small" }, `${pres.label}からの提示額`),
        big ? h("span", { class: "chip gold", style: "margin-left:auto" }, mega ? "✨ 超大型契約" : "✨ 大型契約") : null),
      h("div", { class: "offer-amount" }, money(c.offer)),
      h("div", { class: pct >= 0 ? "up" : "down" }, `今の年俸 ${money(c.before)} から ${pct >= 0 ? "+" : ""}${pct}%${c.raised ? "（増額）" : ""}`),
      gapLine,
      replyText ? h("div", { class: "offer-reply" }, replyText) : null),
    card(`📋 評価点 ${c.score}`,
      h("ul", { class: "reasons" }, c.parts.map((x) => h("li", {}, h("span", {}, x.text), h("span", { class: x.value >= 0 ? "up" : "down" }, `${x.value >= 0 ? "+" : ""}${x.value}`))))),
    meetingCard,
    h("div", { class: "sticky-cta contract-cta" },
      button("サインする（1年）", once(async () => {
        signContract(G, 1);
        if (c.lastAchievements?.length) {
          showAchievementToasts(c.lastAchievements, { fast });
          delete c.lastAchievements;
        }
        const line = big
          ? `「ありがとう。${money(c.offer)}の大きな契約だ、来季もチームを頼むぞ」`
          : `「よし、サインありがとう。来季も頼むぞ」`;
        await done([line, `${money(c.offer)}（1年契約）でサインした。来季から新しい年俸です。`], "smile");
      })),
      multiOpts.length ? h("div", { class: "btn-row contract-multi" },
        multiOpts.map((opt) => button(
          [h("span", { class: "btn-main" }, `${opt.years}年契約でサイン`), h("span", { class: "btn-sub" }, `年俸 ${money(opt.salary)}`)],
          once(async () => {
            signContract(G, opt.years);
            if (c.lastAchievements?.length) {
              showAchievementToasts(c.lastAchievements, { fast });
              delete c.lastAchievements;
            }
            const mb = isBigContract(opt.salary);
            const line = mb.big
              ? `「ありがとう。年俸${money(opt.salary)}の${opt.years}年契約だ、これからも頼むぞ」`
              : `「よし、${opt.years}年契約で合意だな。腰を据えて頼むぞ」`;
            await done([line, `年俸 ${money(opt.salary)} の${opt.years}年契約でサインした。`], "smile");
          }),
          "btn small secondary btn-stack"
        ))) : null,
      h("div", { class: "btn-row" },
        button(c.asked ? "増額は求めた" : "増額を求める", once(async () => {
          if (c.asked) return;
          const r = askRaise(G, G.rng);
          await app.save();
          const lines = r.ok
            ? [`「分かった、期待を込めて ${money(r.gain)} 上乗せしよう。${money(r.offer)} でどうだ」`, `提示額は ${money(r.offer)} に上がった。`]
            : [
                `「今の評価ではこれが精一杯だ」`,
                r.trustDrop
                  ? `…断られた。監督の信頼度が少し下がった（${r.trustDrop}）。`
                  : "…断られた。今回は信頼度は下がらなかった。",
              ];
          await officeDialog(lines, r.ok ? "smile" : "serious");
          app.refresh();
        }), "btn small secondary", { disabled: c.asked }),
        button(holdLabel, once(async () => {
          if (holdDisabled) return;
          const r = holdContract(G, G.rng);
          const msg = [];
          if (r.over) {
            msg.push(`「これ以上は出せない。来週までに考えをまとめてきてくれ」`);
            msg.push(`提示額は ${money(r.offer)} のまま。来週また交渉する。`);
          } else {
            msg.push(`「わかった。球団も歩み寄って、来週は ${money(r.offer)} を提示しよう」`);
            msg.push(r.closed > 0 ? `提示額が ${money(r.closed)} 上がり ${money(r.offer)} になった。` : "来週また交渉する。");
          }
          if (r.press) {
            msg.push(`コマイスポーツに強気の交渉記事が載った（イメージ ${r.pressImage}・信頼 ${r.pressTrust}）。`);
          }
          await done(msg, r.press || r.over ? "serious" : "normal");
        }), "btn small secondary btn-stack", { disabled: holdDisabled }))),
  ];
  return { title: "契約更改", sub: weekLabel(G.L.year, G.week), body };
}
