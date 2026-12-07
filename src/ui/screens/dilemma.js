// 迷うできごと（第2弾 2e E3）の小窓。計算は core/hero/dilemmas.js
import { button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import { pendingDilemma, dilemmaTitle, answerDilemma } from "../../core/hero/dilemmas.js";
import { presidentOf } from "../../core/hero/president.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { pickDialog, finish } from "./family.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { peekName } from "../peek.js";
import { createInjuryFxOverlay, prefersReducedMotion } from "../fx.js";
import { playSfx } from "../sfx.js";

function dilemmaFace(G, p, d) {
  switch (d.kind) {
    case "hideInjury":
      return personFace("staff", { seed: `team-trainer-${p.teamId}`, variant: "trainer", expression: "serious", size: 52 });
    case "trade":
      return personFace("president", { seed: presidentOf(p.teamId).seed, teamId: p.teamId, expression: "serious", size: 52 });
    case "advice":
      return personFace("coach", { teamId: p.teamId, expression: "serious", size: 52 });
    case "interview":
      return personFace("reporter", { seed: `dilemma-interview-${d.year}-${d.week}`, expression: "smile", size: 52 });
    case "junior": {
      const y = Object.values(G.L.players).find((x) => !x.hero && x.teamId === p.teamId && x.name === d.name);
      return y ? avatar(y, { size: 52, condition: 3 }) : personFace("coach", { teamId: p.teamId, expression: "normal", size: 52 });
    }
    case "cm":
      return personFace("reporter", { seed: `dilemma-cm-${d.year}-${d.week}`, expression: "smile", size: 52 });
    case "twoWay":
      return personFace("manager", { teamId: p.teamId, expression: "serious", size: 52 });
    default:
      return null;
  }
}

function dilemmaVisual(G, p, d, face, safeLabel, fast) {
  const time = sceneTime(G.week);
  let sceneId = "managerRoom";
  let speaker = "監督";
  let people = null;

  switch (d.kind) {
    case "hideInjury":
      sceneId = "clinic";
      speaker = "トレーナー";
      people = [
        { pos: "left", kind: "staff", opts: { seed: `team-trainer-${p.teamId}`, variant: "trainer", expression: "serious" } },
        { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
      ];
      break;
    case "trade": {
      const pres = presidentOf(p.teamId);
      sceneId = "officeRoom";
      speaker = pres.label;
      people = [
        { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId, expression: "serious" } },
        { pos: "right", pose: { poseId: "suit", hero: p, teamId: p.teamId } },
      ];
      break;
    }
    case "advice": {
      sceneId = "managerRoom";
      speaker = "コーチ";
      const mentor = p.life.mentor && G.L?.players ? G.L.players[p.life.mentor.id] : null;
      people = [{ pos: "left", kind: "coach", opts: { teamId: p.teamId, expression: "serious" } }];
      if (mentor) people.push({ pos: "right", kind: "player", player: mentor, opts: { condition: 3 } });
      break;
    }
    case "interview":
      sceneId = "cmStudio";
      speaker = "テレビ局のスタッフ";
      people = [
        { pos: "left", kind: "reporter", opts: { seed: `dilemma-interview-${d.year}-${d.week}`, expression: "smile" } },
        { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
      ];
      break;
    case "junior": {
      sceneId = p.level === "active" ? "managerRoom" : "farmField";
      const y = Object.values(G.L.players).find((x) => !x.hero && x.teamId === p.teamId && x.name === d.name);
      speaker = y ? peekName(y.id, d.name || y.name) : (d.name || "若手選手");
      people = y
        ? [
            { pos: "left", kind: "player", player: y, opts: { condition: 3 } },
            { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
          ]
        : [{ pos: "left", kind: "coach", opts: { teamId: p.teamId, expression: "normal" } }];
      break;
    }
    case "cm":
      sceneId = "cmStudio";
      speaker = "広告代理店";
      people = [
        { pos: "left", kind: "reporter", opts: { seed: `dilemma-cm-${d.year}-${d.week}`, expression: "smile" } },
        { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: 3 } },
      ];
      break;
    case "twoWay":
      sceneId = "managerRoom";
      speaker = "監督";
      people = [
        { pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "serious" } },
        { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
      ];
      break;
    default:
      people = [{ kind: "manager", opts: { teamId: p.teamId, expression: "normal" } }];
  }

  return {
    scene: sceneView({ sceneId, time, teamId: p.teamId, people, fast, compact: true }),
    talk: talk({
      face,
      name: [dilemmaTitle(d), "（", speaker, "）"],
      lines: [d.text, `（決めないまま週を越すと「${safeLabel}」）`],
      fast,
      compact: true,
    }),
  };
}

/** ホームの「やること」に出すボタン */
export function dilemmaTodo(app, p, short) {
  const d = pendingDilemma(p);
  if (!d) return [];
  return [button(short ? "🤔 迷う" : `🤔 ${dilemmaTitle(d)}`, () => dilemmaDialog(app), "btn small")];
}

export function dilemmaDialog(app) {
  const G = app.S.G, p = heroOf(G);
  const d = pendingDilemma(p);
  if (!d) return;
  const safe = d.choices.find((c) => c.id === d.safe);
  const face = dilemmaFace(G, p, d);
  const fast = app.S.settings.speed === "fast";
  const visual = dilemmaVisual(G, p, d, face, safe.label, fast);
  pickDialog(`🤔 ${dilemmaTitle(d)}\n${d.text}\n（決めないまま週を越すと「${safe.label}」）`,
    d.choices.map((c) => ({ value: c.id, label: c.label, sub: c.sub })), "決める", async (choice) => {
      let news;
      try { news = answerDilemma(G, choice); } catch (e) { await alertDialog(String(e.message)); return; }
      G.log = G.log || [];
      for (const n of news) G.log.push({ year: G.L.year, week: G.week, ...n });
      const injNews = news.find((n) => n.type === "injury");
      if (injNews && typeof document !== "undefined" && document.body) {
        await new Promise((resolve) => {
          const ov = createInjuryFxOverlay(p.life.injury || injNews, {
            fast,
            reducedMotion: prefersReducedMotion(),
            onShow: () => playSfx("strikeout"),
            onDone: resolve,
            onCancel: resolve,
          });
          if (ov) document.body.append(ov);
          else resolve();
        });
      }
      await finish(app, news.map((n) => n.text).join("\n"));
    }, "あとで", null, face, visual);
}
