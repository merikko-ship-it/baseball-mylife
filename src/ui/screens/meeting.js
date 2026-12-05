// 監督との面談画面：主人公が作戦の傾向を選ぶ（第2弾 N9 T-011）
import { h, button, card, setChildren, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { tendencyList, tendencyDef } from "../../core/league/skills.js";
import {
  meetingPhaseId, canHoldMeeting, availableTendencies,
  exclusivePartner, meetingPeriodLabel, applyMeeting,
} from "../../core/hero/meeting.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { tendencyChip } from "../skillview.js";
import { sceneView, talk, sceneTime } from "../scene.js";

const PHASE_TALK = {
  springCamp: "「今季の戦い方を相談しよう。おまえの持ち味に合わせて作戦の傾向を決めてくれ（あとからでも変えられるぞ）」",
  allStar: "「前半戦おつかれさま。後半戦に向けて、作戦の傾向を見直すか？」",
  offseason: "「来季の戦い方を相談しよう。伸ばしたい役割に合わせて作戦の傾向を決めてくれ」",
};

/** 監督との面談画面 */
export function meetingScreen(app, params = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const back = params.back || "home";
  const backParams = params.backParams || {};
  const goBack = () => app.go(back, backParams);

  if (!canHoldMeeting(G)) {
    return {
      title: "監督との面談",
      sub: weekLabel(G.L.year, G.week),
      body: [
        card(null, h("p", { class: "small" }, `今は監督との面談の時期ではありません（${meetingPeriodLabel()}に話せます）。`)),
        button("もどる", goBack, "btn secondary"),
      ],
    };
  }

  const max = CONFIG.tendencies.hero.max;
  const defs = availableTendencies(p);
  let picked = tendencyList(p).map((x) => x.id);
  const summaryBox = h("div", { class: "td-summary" });
  const listBox = h("div", { class: "camp-list" });
  let busy = false;
  const okBtn = button("", async () => {
    if (busy) return;
    busy = true;
    try {
      const res = applyMeeting(G, picked);
      await app.save();
      await alertDialog(res.text);
      goBack();
    } catch (e) {
      await alertDialog(String((e && e.message) || e));
    } finally {
      busy = false;
    }
  });

  const toggle = (id) => {
    if (picked.includes(id)) {
      picked = picked.filter((x) => x !== id);
    } else {
      const partner = exclusivePartner(id);
      const next = partner ? picked.filter((x) => x !== partner) : picked.slice();
      if (next.length >= max) return;
      next.push(id);
      picked = next;
    }
    sync();
  };

  const sync = () => {
    const chips = picked.length
      ? h("div", { class: "td-chips" }, picked.map((id) => tendencyChip(tendencyDef(id))))
      : h("span", { class: "muted small" }, "いまは「おまかせ（指定なし）」");
    const clearBtn = picked.length
      ? button("すべて外す", () => { picked = []; sync(); }, "btn small secondary", { style: "width:auto;min-height:32px;padding:4px 10px;font-size:12px" })
      : null;
    setChildren(summaryBox, chips, clearBtn);

    listBox.replaceChildren();
    for (const d of defs) {
      const selected = picked.includes(d.id);
      const partnerId = exclusivePartner(d.id);
      const hasPartner = !!(partnerId && picked.includes(partnerId));
      const full = !selected && !hasPartner && picked.length >= max;
      const partnerDef = hasPartner ? tendencyDef(partnerId) : null;
      const tag = selected
        ? "✓ 選択中"
        : partnerDef
          ? `入替：${partnerDef.name}`
          : full
            ? "上限"
            : "";
      listBox.append(h("button", {
        class: "camp-opt td-opt",
        type: "button",
        disabled: full,
        "aria-pressed": String(selected),
        onclick: () => toggle(d.id),
      },
      h("span", { class: "camp-head" }, h("b", {}, d.name), tag ? h("span", { class: "td-tag" }, tag) : null),
      h("span", { class: "muted small" }, d.desc)));
    }
    okBtn.textContent = `この方針で決める（${picked.length}/${max}）`;
  };

  sync();
  const ph = meetingPhaseId(G);
  const talkText = PHASE_TALK[ph] || PHASE_TALK.springCamp;
  const roleLabel = p.role === "p" ? "投手" : "野手";
  const fast = app.S.settings.speed === "fast";

  return {
    title: "監督との面談",
    sub: weekLabel(G.L.year, G.week),
    body: [
      h("section", { class: "card hero-card" },
        avatar(p, { size: 56, condition: p.life.condition }),
        h("div", {},
          h("div", { class: "hero-name" }, "監督との面談"),
          h("div", { class: "muted small" }, `${roleLabel}の作戦の傾向（最大${max}つ）`))),
      card(null,
        sceneView({
          sceneId: "managerRoom",
          time: sceneTime(G.week),
          teamId: p.teamId,
          people: [
            { pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "normal" } },
            { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
          ],
          fast,
        }),
        talk({
          face: personFace("manager", { teamId: p.teamId, expression: "normal", size: 48 }),
          name: "監督",
          lines: [talkText],
          fast,
        }),
        summaryBox),
      card(`📋 ${roleLabel}の作戦の傾向`,
        h("p", { class: "muted small", style: "margin-bottom:4px" }, `同時に${max}つまで選べます（0つでおまかせ）。対になる傾向は片方だけです。`),
        listBox),
      h("div", { class: "sticky-cta" },
        okBtn,
        button("もどる", goBack, "btn secondary")),
    ],
  };
}
