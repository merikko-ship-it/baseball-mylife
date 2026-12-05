// 出会いイベント共通の LINE 風会話小窓・案内帯・ホームボタン（T-039）。計算は core/hero/encounters.js
import { h, setChildren, button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import { getEncounterDef } from "../../core/encounters/index.js";
import { pendingEncounter, buildEncounterConversation, answerEncounter } from "../../core/hero/encounters.js";
import { personFace } from "../people.js";
import { sceneView } from "../scene.js";

function buildSceneEl(spec, player, face, fast) {
  if (!spec) return null;
  const people = spec.people ? spec.people : [
    { pos: "left", kind: face.kind || "oldMaster", opts: { ...face, expression: spec.expression || face.expression || "normal" } },
    ...(player ? [{ pos: "right", kind: "hero", player, opts: { wearCap: false, condition: player.life?.condition ?? 2 } }] : []),
  ];
  return sceneView({
    sceneId: spec.sceneId || "farmField",
    variant: spec.variant,
    time: spec.time || "day",
    teamId: player?.teamId ?? 0,
    people,
    fast,
    compact: true,
  });
}

/**
 * LINE 風に1つずつ吹き出しが出て、タップで送り・まとめて表示・2択返答ができる会話ダイアログ
 */
export function createChatDialog(opts = {}) {
  const fast = Boolean(opts.fast);
  const player = opts.player || null;
  const face = opts.face || { kind: "oldMaster", seed: "mountain-master", variant: "hanten" };
  const speakerName = opts.speakerName || "";
  const cancelLabel = opts.cancelLabel === undefined ? "あとで" : opts.cancelLabel;
  const okLabel = opts.okLabel || "OK";

  const queue = [...(opts.lines || [])];
  let shownCount = 0;
  let phase = "intro"; // "intro" | "choose" | "reply" | "done"
  let currentSceneKey = opts.scene ? JSON.stringify(opts.scene) : "";

  const sceneHost = opts.scene
    ? h("div", { class: "dialog-scene enc-scene" }, buildSceneEl(opts.scene, player, face, fast))
    : null;
  const headerBar = opts.title || opts.headerExtra
    ? h("div", { class: "enc-head" },
      opts.headerExtra || null,
      opts.title ? h("strong", { class: "enc-title" }, opts.title) : null)
    : null;

  const chatEl = h("div", { class: "enc-chat", "aria-live": "polite" });
  const nextBtn = button("次へ ▶", () => advance(), "btn small secondary enc-next-btn", { sfx: false });
  const pageEl = h("span", { class: "muted small enc-page" }, "");
  const skipBtn = button("まとめて表示", () => skipAll(), "btn small secondary enc-skip-btn", { sfx: false });
  const controlsEl = h("div", { class: "enc-controls" }, pageEl, skipBtn, nextBtn);

  const choicesEl = h("div", { class: "camp-list enc-choices" });
  choicesEl.hidden = true;

  const footEl = h("div", { class: "enc-foot" });
  const cancelBtn = cancelLabel
    ? button(cancelLabel, async () => {
      overlay.remove();
      if (typeof opts.onCancel === "function") await opts.onCancel();
    }, "btn secondary enc-cancel-btn")
    : null;
  const okBtn = button(okLabel, async () => {
    overlay.remove();
    if (typeof opts.onDone === "function") await opts.onDone();
  }, "btn enc-ok-btn");
  okBtn.hidden = true;
  if (cancelBtn) footEl.append(cancelBtn);
  footEl.append(okBtn);

  const dialogEl = h("div", { class: "dialog enc-dialog" },
    headerBar,
    sceneHost,
    chatEl,
    controlsEl,
    choicesEl,
    footEl);
  const overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" }, dialogEl);

  const updateScene = (sceneSpec) => {
    if (!sceneHost || !sceneSpec) return;
    const key = JSON.stringify(sceneSpec);
    if (key === currentSceneKey) return;
    currentSceneKey = key;
    setChildren(sceneHost, buildSceneEl(sceneSpec, player, face, fast));
  };

  const appendBubble = (item) => {
    if (!item) return;
    if (item.scene) updateScene(item.scene);
    const side = item.side || "npc";
    if (side === "note") {
      chatEl.append(h("div", { class: "enc-msg is-note" },
        h("div", { class: "enc-note" }, item.text)));
    } else if (side === "hero") {
      chatEl.append(h("div", { class: "enc-msg is-hero" },
        h("div", { class: "enc-bubble is-hero" },
          h("p", { class: "enc-text" }, item.text))));
    } else {
      const f = personFace(face.kind || "oldMaster", {
        ...face,
        expression: item.expression || face.expression || "normal",
        teamId: player?.teamId ?? face.teamId ?? 0,
        size: 36,
      });
      chatEl.append(h("div", { class: "enc-msg is-npc" },
        h("div", { class: "enc-face" }, f),
        h("div", { class: "enc-bubble is-npc" },
          speakerName ? h("div", { class: "enc-name" }, speakerName) : null,
          h("p", { class: "enc-text" }, item.text))));
    }
    if (typeof chatEl.scrollHeight === "number") {
      chatEl.scrollTop = chatEl.scrollHeight;
    }
  };

  const syncControls = () => {
    const remaining = queue.length - shownCount;
    if (remaining > 0 && (phase === "intro" || phase === "reply")) {
      controlsEl.hidden = false;
      pageEl.textContent = `${shownCount}/${queue.length}`;
      nextBtn.disabled = false;
      skipBtn.disabled = false;
      choicesEl.hidden = true;
      okBtn.hidden = true;
      if (cancelBtn) cancelBtn.hidden = phase !== "intro";
      return;
    }
    controlsEl.hidden = true;
    if (phase === "intro") {
      phase = "choose";
    }
    if (phase === "choose") {
      choicesEl.hidden = false;
      okBtn.hidden = true;
      if (cancelBtn) cancelBtn.hidden = false;
    } else if (phase === "reply" || phase === "done") {
      phase = "done";
      choicesEl.hidden = true;
      if (cancelBtn) cancelBtn.hidden = true;
      okBtn.hidden = false;
    }
  };

  const advance = () => {
    if (shownCount >= queue.length) {
      syncControls();
      return false;
    }
    appendBubble(queue[shownCount++]);
    syncControls();
    return true;
  };

  const skipAll = () => {
    while (shownCount < queue.length) {
      appendBubble(queue[shownCount++]);
    }
    syncControls();
  };

  const pickChoice = async (choice) => {
    if (phase !== "choose") return;
    choicesEl.hidden = true;
    if (cancelBtn) cancelBtn.hidden = true;
    phase = "reply";

    let res = null;
    try {
      res = typeof opts.onChoose === "function" ? await opts.onChoose(choice) : null;
    } catch (e) {
      phase = "choose";
      syncControls();
      await alertDialog(String(e?.message || e));
      return;
    }

    if (res && (res.handOff || res.closeImmediate)) {
      overlay.remove();
      return;
    }

    const speech = res?.speech || choice.speech || choice.label;
    appendBubble({ side: "hero", text: speech });
    if (res?.scene) updateScene(res.scene);

    const replies = [...(res?.reply || [])];
    if (Array.isArray(res?.outcomeNotes) && res.outcomeNotes.length) {
      replies.push({ side: "note", text: res.outcomeNotes.join("・") });
    }

    if (replies.length === 0) {
      phase = "done";
      syncControls();
      return;
    }

    for (const r of replies) queue.push(r);
    if (fast) {
      skipAll();
    } else {
      appendBubble(queue[shownCount++]);
      syncControls();
    }
  };

  for (const c of (opts.choices || [])) {
    const b = h("button", {
      class: "camp-opt enc-choice-btn",
      type: "button",
      disabled: !!c.disabled,
      onclick: () => pickChoice(c),
    },
    h("span", { class: "camp-head" },
      h("b", {}, c.label),
      c.right ? h("span", { class: "small" }, c.right) : null),
    c.sub ? h("span", { class: "muted small" }, c.sub) : null);
    choicesEl.append(b);
  }

  chatEl.addEventListener("click", () => {
    if (phase === "intro" || phase === "reply") advance();
  });

  if (queue.length > 0) {
    if (fast) skipAll();
    else {
      appendBubble(queue[shownCount++]);
      syncControls();
    }
  } else {
    syncControls();
  }

  if (opts.autoAppend !== false && typeof document !== "undefined" && document.body) {
    document.body.append(overlay);
  }

  return {
    overlay,
    chatEl,
    sceneHost,
    nextBtn,
    skipBtn,
    choicesEl,
    okBtn,
    cancelBtn,
    advance,
    skipAll,
    pickChoice,
    getShownCount: () => shownCount,
    getPhase: () => phase,
  };
}

/** ホームの「やること」に出すボタン */
export function encounterTodo(app, p, short) {
  const pend = pendingEncounter(p);
  if (!pend) return [];
  const def = getEncounterDef(pend.id);
  const label = typeof def?.todoLabel === "function"
    ? def.todoLabel(pend.stage, short)
    : (short ? "🗣️ 出会い" : "🗣️ 出会いのできごと");
  return [button(label, () => encounterDialog(app), "btn small")];
}

/** 週のまとめ・まとめて進める画面に出す案内帯 */
export function encounterBanner(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const pend = pendingEncounter(p);
  if (!pend) return null;
  const conv = buildEncounterConversation(G, pend);
  if (!conv) return null;
  const def = getEncounterDef(pend.id);
  const face = personFace(conv.face.kind || "oldMaster", {
    ...conv.face,
    expression: "normal",
    teamId: p.teamId,
    size: 40,
  });
  const msg = typeof def?.bannerText === "function"
    ? def.bannerText(pend.stage, conv.profile)
    : `${conv.speakerName}と顔を合わせた`;
  return h("div", { class: "banner banner-avatar doctor-banner" },
    face,
    h("div", { class: "doctor-banner-body" },
      h("div", { class: "small" }, `🗣️ ${msg}`),
      button("話を聞く", () => encounterDialog(app, opts), "btn small")));
}

/** 出会いイベントの会話ダイアログを開く */
export function encounterDialog(app, opts = {}) {
  if (typeof document !== "undefined" && document.querySelector?.(".overlay")) return;
  const G = app.S.G;
  const p = heroOf(G);
  const pend = pendingEncounter(p);
  if (!pend) return;
  const conv = buildEncounterConversation(G, pend);
  if (!conv) return;
  const fast = app.S.settings.speed === "fast";

  return createChatDialog({
    title: conv.speakerName,
    speakerName: conv.speakerName,
    face: conv.face,
    scene: conv.scene,
    player: p,
    lines: conv.lines,
    choices: conv.choices,
    fast,
    onChoose: async (choice) => {
      const res = answerEncounter(G, choice.id);
      G.log = G.log || [];
      for (const n of res.news) G.log.push({ year: G.L.year, week: G.week, ...n });
      if (opts.summary && Array.isArray(opts.summary.news)) opts.summary.news.push(...res.news);
      if (opts.batchTotals && Array.isArray(opts.batchTotals.news)) {
        const w = Math.max(0, G.week - 1);
        opts.batchTotals.news.push(...res.news.map((n) => ({ ...n, week: w })));
      }
      await app.save();
      return {
        speech: res.speech,
        reply: res.reply,
        outcomeNotes: res.outcome?.effectNotes || [],
      };
    },
    onDone: () => app.refresh(),
  });
}
