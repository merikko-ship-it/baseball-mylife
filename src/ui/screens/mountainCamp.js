// 秘境の特訓と「伝説の練習ノート」（T-031）の小窓・案内帯・リール演出。計算は core/hero/mountainCamp.js
import { h, button, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { pendingMountainCamp, hasLegendNote, answerMountainCamp } from "../../core/hero/mountainCamp.js";
import { personFace } from "../people.js";
import { itemIcon } from "../format.js";
import { sceneView, talk } from "../scene.js";
import { prefersReducedMotion } from "../fx.js";
import { playSfx } from "../sfx.js";
import { pickDialog, finish } from "./family.js";

const REEL_CELL_H = 64;
const REEL_DECOYS = [
  { text: "能力 大幅UP", tone: "super" },
  { text: "特訓 失敗…", tone: "fail" },
  { text: "特殊能力 習得", tone: "success" },
  { text: "ケガ 離脱…", tone: "fail" },
  { text: "金特級 覚醒!?", tone: "super" },
  { text: "能力 ダウン…", tone: "fail" },
];

function formatReelOutcome(res) {
  if (res.success && res.reward === "ability") {
    const g = Math.round((res.gain || 0) * 10) / 10;
    return { text: `${res.name} +${g}`, tone: "super" };
  }
  if (res.success && res.reward === "skill") {
    return { text: `特能「${res.skillLabel}」`, tone: res.isSuper ? "super" : "success" };
  }
  if (res.success) {
    return { text: "特訓 完走！", tone: "success" };
  }
  if (res.penalty === "injury") {
    return { text: `負傷（${res.weeks}週）`, tone: "fail" };
  }
  return { text: `${res.name} −${res.loss}`, tone: "fail" };
}

/**
 * 秘境の特訓の結果リール（2〜3秒、タップで止まる、fast/reducedMotion で即結果）
 */
export function createMountainCampReel(res, opts = {}) {
  const fast = Boolean(opts.fast);
  const reducedMotion = opts.reducedMotion ?? prefersReducedMotion();
  const durationMs = opts.durationMs ?? CONFIG.mountainCamp?.reelDurationMs ?? 2400;
  const onDone = typeof opts.onDone === "function" ? opts.onDone : null;
  const outcome = formatReelOutcome(res);

  if (fast || reducedMotion) {
    const finalCell = h("div", { class: `honor-cell mcamp-cell final ${outcome.tone}` }, outcome.text);
    const strip = h("div", { class: "slot-strip" }, finalCell);
    const win = h("div", { class: `slot-window honor-window mcamp-window ${res.success ? (outcome.tone === "super" ? "flash-rainbow" : "flash-gold") : "flash-fail"}` }, strip);
    const wrap = h("div", { class: "mcamp-reel-wrap" }, win);
    if (onDone) onDone(res);
    return { el: wrap, stop: () => {}, isDone: () => true };
  }

  const n = 12;
  const cells = [];
  for (let i = 0; i < n - 1; i++) {
    const d = REEL_DECOYS[i % REEL_DECOYS.length];
    cells.push(h("div", { class: `honor-cell mcamp-cell ${d.tone}` }, d.text));
  }
  cells.push(h("div", { class: `honor-cell mcamp-cell final ${outcome.tone}` }, outcome.text));

  const strip = h("div", { class: "slot-strip" }, cells);
  const win = h("div", { class: "slot-window honor-window mcamp-window" }, strip);
  const tapBtn = button("タップで止める", () => stop(), "btn small secondary mcamp-stop-btn");
  const hint = h("div", { class: "muted small mcamp-tap-hint" }, "リールをタップしても止められます");
  const wrap = h("div", { class: "mcamp-reel-wrap" }, win, tapBtn, hint);

  let done = false;
  let timer = null;

  const stop = () => {
    if (done) return;
    done = true;
    if (timer != null) { clearTimeout(timer); timer = null; }
    strip.style.transition = "none";
    strip.style.transform = `translateY(-${(n - 1) * REEL_CELL_H}px)`;
    win.classList.add(res.success ? (outcome.tone === "super" ? "flash-rainbow" : "flash-gold") : "flash-fail");
    tapBtn.disabled = true;
    tapBtn.hidden = true;
    hint.hidden = true;
    if (onDone) onDone(res);
  };

  win.addEventListener("click", stop);

  const scheduleStart = () => {
    strip.style.transition = `transform ${durationMs}ms cubic-bezier(0.15, 0.6, 0.2, 1)`;
    strip.style.transform = `translateY(-${(n - 1) * REEL_CELL_H}px)`;
  };
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => requestAnimationFrame(scheduleStart));
  } else {
    setTimeout(scheduleStart, 16);
  }
  timer = setTimeout(stop, durationMs + 60);

  return { el: wrap, stop, isDone: () => done };
}

function showMountainCampResultDialog(p, res, fast) {
  return new Promise((resolve) => {
    const exp = res.accepted ? (res.success ? "smile" : "serious") : "normal";
    const line = !res.accepted
      ? "「そうか、無理は禁物じゃ。また気が向いたら山へ来るがよい。」"
      : res.success
        ? "「見事じゃ！ 地獄の特訓をやり抜いたな。来季の活躍を楽しみにしておるぞ。」"
        : "「むう…少し厳しすぎたかのう。焦らず立て直すのじゃ。」";

    const resultScene = sceneView({
      sceneId: "mountainCamp",
      variant: res.accepted && !res.success ? "fail" : "success",
      time: "day",
      teamId: p.teamId,
      people: [
        { pos: "left", kind: "oldMaster", opts: { seed: "mountain-master", variant: "hanten", expression: exp } },
        { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life.condition } },
      ],
      fast,
      compact: true,
    });
    const resultTalk = talk({
      face: personFace("oldMaster", { seed: "mountain-master", variant: "hanten", expression: exp, size: 48 }),
      name: "謎の元名選手",
      lines: [line, res.news[0].text],
      fast: true,
      compact: true,
    });
    const okBtn = button("OK", () => { overlay.remove(); resolve(); });

    if (!res.accepted || fast || prefersReducedMotion()) {
      if (res.accepted) {
        try { playSfx(res.success ? "coin" : "strikeout"); } catch {}
      }
      const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
        h("div", { class: "dialog" },
          resultScene,
          resultTalk,
          okBtn));
      document.body.append(overlay);
      return;
    }

    const bodyHost = h("div", { class: "mcamp-result-body" });
    bodyHost.hidden = true;
    const reel = createMountainCampReel(res, {
      fast: false,
      reducedMotion: false,
      onDone: () => {
        try { playSfx(res.success ? "coin" : "strikeout"); } catch {}
        bodyHost.append(resultScene, resultTalk, okBtn);
        bodyHost.hidden = false;
      },
    });
    const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialog" },
        h("div", { class: "muted small center", style: "margin-bottom:4px" }, "🏔️ 秘境の特訓 結果"),
        reel.el,
        bodyHost));
    document.body.append(overlay);
  });
}

/** ホームの「やること」に出すボタン */
export function mountainCampTodo(app, p, short) {
  if (!pendingMountainCamp(p)) return [];
  return [button(short ? "🏔️ 特訓" : "🏔️ 秘境の特訓", () => mountainCampDialog(app), "btn small")];
}

/** 週のまとめ・まとめて進める画面に出す案内帯 */
export function mountainCampBanner(app, opts = {}) {
  const p = heroOf(app.S.G);
  const offer = pendingMountainCamp(p);
  if (!offer) return null;
  const face = personFace("oldMaster", { seed: "mountain-master", variant: "hanten", expression: "normal", size: 40 });
  const hasNote = hasLegendNote(p);
  const msg = hasNote
    ? "山奥の謎の元名選手が地獄の特訓に誘ってきた（伝説の練習ノートあり）"
    : "山奥の謎の元名選手が地獄の特訓に誘ってきた";
  return h("div", { class: "banner banner-avatar doctor-banner" },
    face,
    h("div", { class: "doctor-banner-body" },
      h("div", { class: "small" }, `🏔️ ${msg}`),
      button("話を聞く", () => mountainCampDialog(app, opts), "btn small")));
}

/** 秘境の特訓の誘いを聞くダイアログ */
export function mountainCampDialog(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const offer = pendingMountainCamp(p);
  if (!offer) return;

  const M = CONFIG.mountainCamp;
  const hasNote = hasLegendNote(p);
  const fast = app.S.settings.speed === "fast";
  const basePct = Math.round(M.baseSuccessChance * 100);
  const notePct = Math.round(M.noteSuccessChance * 100);

  const face = personFace("oldMaster", { seed: "mountain-master", variant: "hanten", expression: "normal", size: 52 });
  const scene = sceneView({
    sceneId: "mountainCamp",
    variant: "success",
    time: "day",
    teamId: p.teamId,
    people: [
      { pos: "left", kind: "oldMaster", opts: { seed: "mountain-master", variant: "hanten", expression: "normal" } },
      { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life.condition } },
    ],
    fast,
    compact: true,
  });

  const talkLines = [
    "「ほう、若いの。わしの山奥で地獄の特訓に挑んでみる気はないか？」",
    hasNote
      ? `「おお、それは伝説の練習ノートではないか！ ノートを使えば成功の見込みは${notePct}%じゃ（使うとなくなる）。」`
      : `「成功すれば一気に化けるが（${basePct}%）、失敗すればケガやスランプの危険もあるぞ。」`,
  ];
  const bubble = talk({
    face,
    name: "謎の元名選手",
    lines: talkLines,
    fast,
    compact: true,
  });

  const choices = [];
  if (hasNote) {
    choices.push({
      value: "accept-note",
      label: "📓 伝説の練習ノートを使って特訓を受ける",
      right: `成功 ${notePct}%`,
      sub: "ノートは1回でなくなる。成功で能力大幅UP(+8〜15)か特殊能力（金特級も）",
    });
  }
  choices.push({
    value: "accept",
    label: hasNote ? "ノートを使わずに特訓を受ける" : "地獄の特訓を受ける",
    right: `成功 ${basePct}%`,
    sub: "成功で能力大幅UP(+8〜15)か特殊能力／失敗でケガ(3〜6週)か能力ダウン",
  });
  choices.push({
    value: "decline",
    label: "断る",
    right: "安全",
    sub: "無理はせず、いつものオフの調整を続ける",
  });

  const noteBadge = hasNote ? itemIcon("legendNote", 20, { teamId: p.teamId }) : null;
  pickDialog(
    "🏔️ 山奥の謎の元名選手\n地獄の特訓に挑みますか？",
    choices,
    "決める",
    async (choice) => {
      let res;
      try {
        res = answerMountainCamp(G, choice);
      } catch (e) {
        await alertDialog(String(e.message));
        return;
      }
      G.log = G.log || [];
      for (const n of res.news) G.log.push({ year: G.L.year, week: G.week, ...n });
      if (opts.summary && Array.isArray(opts.summary.news)) opts.summary.news.push(...res.news);
      if (opts.batchTotals && Array.isArray(opts.batchTotals.news)) {
        const w = Math.max(0, G.week - 1);
        opts.batchTotals.news.push(...res.news.map((n) => ({ ...n, week: w })));
      }
      await app.save();
      await showMountainCampResultDialog(p, res, fast);
      app.refresh();
    },
    "あとで",
    null,
    noteBadge || face,
    { scene, talk: bubble }
  );
}
