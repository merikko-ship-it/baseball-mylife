// ヒーローインタビュー（お立ち台）画面：2問選んで1画面で結果を確認する
import { h, button, card } from "../dom.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { CONFIG } from "../../core/config.js";
import { answerInterview } from "../../core/hero/interview.js";
import { checkAchievements } from "../../core/hero/achievements.js";
import { fansText } from "../../core/hero/life.js";
import { attachInterviewQuote } from "../../core/newspaper.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { playSfx } from "../sfx.js";
import { enterAwaken } from "./week.js";

function pushWeekNews(G, s, item) {
  s.news.push(item);
  G.log = G.log || [];
  G.log.push({ year: s.year, week: s.week, ...item });
  if (G.log.length > 300) G.log.splice(0, G.log.length - 300);
}

export function interviewScreen(app) {
  const G = app.S.G;
  const flow = app.S.flow;
  const s = flow?.summary;
  const iv = s?.rep?.interview;
  if (!G || !s || !iv) {
    return {
      title: "ヒーローインタビュー",
      sub: "",
      body: [card(null, h("p", {}, "インタビューはありません。"), button("週のまとめへ", () => app.go("summary")))],
    };
  }

  const p = heroOf(G);
  const st = flow.interviewState || (flow.interviewState = {
    step: iv.answered ? 2 : 0,
    q1: null,
    q2: null,
    res: iv.result || null,
  });

  const meta = h("div", { class: "interview-meta" },
    h("span", { class: "chip" }, `🎤 ${iv.sceneLabel}`),
    iv.oppName ? h("span", { class: "chip gray" }, `vs ${iv.oppName} ${iv.score}`) : null,
    st.step < 2 ? h("span", { class: "muted small interview-progress" }, `${st.step + 1} / 2`) : null);

  const body = [];

  if (st.step < 2) {
    const q = iv.questions[st.step];
    const onPick = async (choice) => {
      if (st.step === 0) {
        st.q1 = choice;
        st.step = 1;
        playSfx("tap");
        app.refresh();
        return;
      }
      if (st.submitting) return;
      st.submitting = true;
      st.q2 = choice;
      const res = answerInterview(p, { interview: iv, q1: st.q1, q2: choice, year: s.year, week: s.week });
      if (res.quote) attachInterviewQuote(G, iv, res.quote);
      if (res.trustDelta) {
        s.trust.delta += res.trustDelta;
        s.trust.reasons.push({ text: "ヒーローインタビュー", value: res.trustDelta });
      }
      for (const m of res.fanMilestones || []) {
        pushWeekNews(G, s, { type: "fans", text: `ファンが${fansText(m)}を超えた！` });
      }
      pushWeekNews(G, s, { type: "interview", text: `ヒーローインタビュー（${iv.sceneLabel}）：${res.summaryText}` });
      if (res.charUnlocked) {
        pushWeekNews(G, s, { type: "interview", text: `お立ち台での受け答えから「${res.charUnlocked.name}」のキャラが定着した！` });
      }
      const achRes = checkAchievements(G, CONFIG, { year: s.year, week: s.week });
      if (achRes.unlocked.length) {
        for (const n of achRes.news) pushWeekNews(G, s, n);
        s.achievements = (s.achievements || []).concat(achRes.unlocked.map((x) => ({
          id: x.def.id,
          icon: x.def.icon,
          name: x.def.name,
          cat: x.def.cat,
          rewardText: x.reward?.label || "",
        })));
      }
      st.res = res;
      st.step = 2;
      st.submitting = false;
      playSfx(res.isSignature || res.charUnlocked ? "great" : "coin");
      try {
        await app.save();
      } catch (e) {
        flow.saveError = e.message;
      }
      app.refresh();
    };

    const choiceList = h("div", { class: "interview-choices" }, q.choices.map((c) =>
      h("button", {
        type: "button",
        class: "interview-choice" + (c.isSignature ? " signature" : ""),
        onclick: () => onPick(c),
      },
      h("span", { class: "interview-choice-tone" }, c.label),
      h("span", { class: "interview-choice-text" }, `「${c.text}」`))));

    body.push(h("section", { class: "card interview-card" },
      meta,
      h("div", { class: "interview-q" },
        personFace("reporter", { seed: `interview-${s.year}-${s.week}`, expression: "smile", size: 44 }),
        h("div", { class: "interview-q-body" },
          h("div", { class: "muted small" }, "お立ち台・インタビュアー"),
          h("p", { class: "interview-q-text" }, q.prompt))),
      choiceList));
  } else {
    const res = st.res || iv.result || {};
    const goNext = () => {
      if (s.awakening) enterAwaken(app);
      else app.go("summary");
    };
    body.push(h("section", { class: "card interview-card" },
      meta,
      h("div", { class: "interview-result-head" },
        avatar(p, { size: 52, condition: 4, mark: "sparkle" }),
        h("div", { class: "interview-result-quote" },
          h("div", { class: "muted small" }, p.name),
          h("p", {}, `「${res.quote || ""}」`))),
      h("p", { class: "interview-effect-line" }, res.summaryText || ""),
      res.charUnlocked
        ? h("div", { class: "banner small", style: "margin:8px 0 4px" }, `✨ キャラ「${res.charUnlocked.name}」になった！ 次から決めぜりふが選べる`)
        : null,
      h("p", { class: "muted small", style: "margin:4px 0 0" }, "📰 コマイスポーツにも一言が載った")));
    body.push(h("div", { class: "sticky-cta" }, button("週のまとめへ", goNext)));
  }

  return { title: "ヒーローインタビュー", sub: weekLabel(s.year, s.week), body };
}
