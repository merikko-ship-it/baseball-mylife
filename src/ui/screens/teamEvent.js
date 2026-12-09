// 球団のイベント（T-058）：お誘いの小窓・案内帯・ホームボタン・ファン感謝デー出し物選択（375px 対応）
import { h, button, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { pendingTeamEvent, answerTeamEvent } from "../../core/hero/teamEvents.js";
import { presidentOf } from "../../core/hero/president.js";
import { checkAchievements } from "../../core/hero/achievements.js";
import { teamShort, mascotIcon } from "../format.js";
import { personSvg } from "../svg/index.js";
import { teamArt, finalizeFaceSvg } from "../svgBridge.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { pickDialog, finish } from "./family.js";
import { showAchievementToasts } from "./achievements.js";
import { playSfx } from "../sfx.js";

function faceNode(rawSvg, size, label) {
  const wrap = document.createElement("span");
  wrap.className = "avatar person-avatar";
  wrap.innerHTML = finalizeFaceSvg(rawSvg, {
    size,
    ariaLabel: `${label}の顔`,
    blink: size >= (CONFIG.look?.blinkMinSize ?? 44),
  }).trim();
  return wrap;
}

/** イベントごとの案内人の顔アイコン（src/ui/svg/API.md の personSvg を使用） */
export function teamEventFace(inv, p, size = 48, cfg = CONFIG) {
  if (!inv || !p) return null;
  const art = teamArt(p.teamId, cfg);
  if (inv.id === "fanDay") {
    return faceNode(
      personSvg("staff", {
        seed: `te-fanday-${p.teamId}`,
        variant: "trainer",
        expression: "smile",
        bg: true,
      }),
      size,
      "球団スタッフ"
    );
  }
  if (inv.id === "autograph") {
    return faceNode(
      personSvg("mob", {
        seed: `te-auto-${inv.year}-${inv.week}`,
        variant: "hoodie",
        expression: "smile",
        bg: true,
      }),
      size,
      "ファン"
    );
  }
  if (inv.id === "youthClinic") {
    return faceNode(
      personSvg("child", {
        seed: `te-clinic-${inv.year}-${inv.week}`,
        age: 10,
        expression: "smile",
        bg: true,
      }),
      size,
      "野球少年少女"
    );
  }
  if (inv.id === "hospitalVisit") {
    return faceNode(
      personSvg("mob", {
        seed: `te-hosp-${inv.year}-${inv.week}`,
        variant: "nurse",
        expression: "smile",
        bg: true,
      }),
      size,
      "施設のスタッフ"
    );
  }
  if (inv.id === "anniversary") {
    const pres = presidentOf(p.teamId);
    return faceNode(
      personSvg("president", {
        seed: pres.seed,
        color: art.color,
        ink: art.ink,
        letter: art.letter,
        expression: "smile",
        bg: true,
      }),
      size,
      pres.label
    );
  }
  if (inv.id === "firstPitch") {
    const guest = inv.guest || {};
    if (guest.kind === "ob") {
      return faceNode(
        personSvg("oldMaster", {
          seed: guest.seed || "te-ob",
          variant: "jersey",
          color: art.color,
          ink: art.ink,
          letter: art.letter,
          expression: "smile",
          bg: true,
        }),
        size,
        guest.name || "球団OB"
      );
    }
    return faceNode(
      personSvg("mob", {
        seed: guest.seed || "te-guest",
        variant: guest.variant || "idol",
        gender: guest.gender || "female",
        expression: "smile",
        bg: true,
      }),
      size,
      guest.name || "始球式ゲスト"
    );
  }
  if (inv.id === "localFestival") {
    return faceNode(
      personSvg("shopOwner", {
        seed: `te-fest-${inv.prefId || "tokyo"}-${inv.year}`,
        expression: "smile",
        bg: true,
      }),
      size,
      "商店街の店主"
    );
  }
  return faceNode(
    personSvg("staff", { seed: `te-${inv.id}-${p.teamId}`, variant: "trainer", expression: "smile", bg: true }),
    size,
    "球団スタッフ"
  );
}

function teamColorCard(inv, p, subText, cfg = CONFIG) {
  const art = teamArt(p.teamId, cfg);
  const mascot = mascotIcon(p.teamId, 38, { pose: "cheer" });
  return h("div", {
    class: "team-event-card",
    style: `background:linear-gradient(135deg, ${art.color}, #1e293b); color:${art.ink};`,
  },
  mascot || h("span", { class: "team-event-emblem", style: `border-color:${art.ink}` }, art.letter || "★"),
  h("div", { class: "team-event-card-meta" },
    h("div", { class: "team-event-card-kicker" }, `${teamShort(p.teamId)} 球団イベント`),
    h("div", { class: "team-event-card-title" }, inv.title),
    subText ? h("div", { class: "team-event-card-sub" }, subText) : null));
}

function teamEventVisualTop(inv, p, fast, time, cfg = CONFIG) {
  if (inv.id === "fanDay") {
    return sceneView({
      sceneId: "fanDay",
      time: "day",
      teamId: p.teamId,
      people: [
        { kind: "hero", player: p, opts: { condition: 3 } },
        { kind: "mascot", opts: { teamId: p.teamId, pose: "cheer" } },
      ],
      fast,
      compact: true,
    });
  }
  if (inv.id === "youthClinic") {
    return sceneView({
      sceneId: "baseballClinic",
      time: "day",
      teamId: p.teamId,
      people: [
        { pos: "left", kind: "hero", player: p, opts: { condition: 3 } },
        { pos: "right", kind: "child", opts: { seed: `te-clinic-${inv.year}-${inv.week}`, stage: "elementary", expression: "smile" } },
      ],
      fast,
      compact: true,
    });
  }
  if (inv.id === "hospitalVisit") {
    return sceneView({
      sceneId: "clinic",
      time: "day",
      teamId: p.teamId,
      people: [
        { pos: "left", kind: "hero", player: p, opts: { wearCap: false, condition: 3 } },
        { pos: "right", kind: "child", opts: { seed: `te-hosp-kid-${inv.year}-${inv.week}`, stage: "elementary", expression: "smile" } },
      ],
      fast,
      compact: true,
    });
  }
  if (inv.id === "anniversary") {
    return sceneView({
      sceneId: "allStar",
      time: "night",
      teamId: p.teamId,
      people: [
        { kind: "hero", player: p, opts: { condition: 4 } },
        { kind: "mascot", opts: { teamId: p.teamId, pose: "cheer" } },
      ],
      fast,
      compact: true,
    });
  }
  if (inv.id === "firstPitch") {
    const g = inv.guest || {};
    const roleLabel = inv.heroRole === "catcher" ? "捕手役" : "打席に立つ役";
    return teamColorCard(inv, p, `${g.title || "ゲスト"}・${g.name || ""}（${roleLabel}）`, cfg);
  }
  if (inv.id === "localFestival") {
    const food = inv.gourmet?.name ? `名物「${inv.gourmet.name}」` : "";
    return teamColorCard(inv, p, `${inv.prefName || "地元"}${food ? ` ／ ${food}` : ""}`, cfg);
  }
  return teamColorCard(inv, p, `${teamShort(p.teamId)} 特設イベント会場`, cfg);
}

function speakerTitle(inv) {
  if (inv.id === "firstPitch" && inv.guest) return `${inv.guest.title}・${inv.guest.name}`;
  if (inv.id === "anniversary") return "球団代表";
  if (inv.id === "localFestival") return `${inv.prefName || "地元"}・商店街`;
  if (inv.id === "youthClinic") return "少年野球チーム";
  if (inv.id === "hospitalVisit") return "訪問先のスタッフ";
  if (inv.id === "autograph") return "イベント担当";
  return "球団イベント担当";
}

function attendSubText(inv, cfg = CONFIG) {
  const def = (cfg.teamEvents?.list || CONFIG.teamEvents.list).find((x) => x.id === inv.id) || {};
  if (inv.id === "autograph") return `ファン +${def.fans ?? 650}・イメージ +${def.image ?? 1}（疲労 +${def.fatigue ?? 3}・行動は減らない）`;
  if (inv.id === "youthClinic") return `イメージ +${def.image ?? 3}・心の経験点 +${def.exp?.mnt ?? 14}（疲労 +${def.fatigue ?? 4}・行動は減らない）`;
  if (inv.id === "hospitalVisit") {
    return inv.hasDonation
      ? "イメージ大きく＋・寄付とあわせて届ける（疲労 +3・行動は減らない）"
      : `イメージ +${def.image ?? 4}・ファン +${def.fans ?? 300}（疲労 +${def.fatigue ?? 3}・行動は減らない）`;
  }
  if (inv.id === "anniversary") return "記念ユニフォームで注目度アップ（お立ち台・新聞が大きくなりやすい／疲労 +2）";
  if (inv.id === "firstPitch") return `ゲストと始球式で交流・ファン +${def.fans ?? 550}・やる気 +${def.motivation ?? 4}（疲労 +${def.fatigue ?? 2}）`;
  if (inv.id === "localFestival") {
    return inv.gourmet && !inv.alreadyCleared
      ? `「${inv.gourmet.name}」をご当地メシに追加・街のかけら（小）獲得（疲労 +${def.fatigue ?? 3}）`
      : `地元の人と交流・街のかけら（小）×2獲得（疲労 +${def.fatigue ?? 3}）`;
  }
  return "イベントに参加する（行動は減らない）";
}

function buildOptions(inv, p, cfg = CONFIG) {
  const te = p.life?.teamEvents || {};
  const ds = cfg.teamEvents?.declineStreak || CONFIG.teamEvents.declineStreak;
  const nextDecline = (te.declines || 0) + 1;
  const declineSub = nextDecline >= (ds.threshold ?? 2)
    ? "続けて断ると球団やファンの印象が少し下がる"
    : "今回は参加せず休む（特別な変化はなし）";

  if (inv.id === "fanDay") {
    const shows = inv.shows || cfg.teamEvents?.fanDayShows || CONFIG.teamEvents.fanDayShows;
    const matesTxt = (inv.mates || []).length
      ? `${inv.mates.map((m) => m.name).join("・")}との親密度＋`
      : "ファン・イメージ＋";
    return [
      ...shows.map((s) => ({
        value: `attend:${s.id}`,
        label: `${s.icon} ${s.name}で出る`,
        sub: `${s.desc}（${matesTxt}・疲労 +4）`,
      })),
      {
        value: "decline",
        label: "🙅 今回は断る",
        sub: declineSub,
      },
    ];
  }

  return [
    {
      value: "attend",
      label: "📣 参加する",
      sub: attendSubText(inv, cfg),
    },
    {
      value: "decline",
      label: "🙅 断る",
      sub: declineSub,
    },
  ];
}

/** ホームの「やること」に出すボタン */
export function teamEventTodo(app, p, short) {
  const inv = pendingTeamEvent(p);
  if (!inv) return [];
  return [button(short ? "📣 球団行事" : "📣 球団からのお誘い", () => teamEventDialog(app), "btn small")];
}

/** 週のまとめに出す案内帯 */
export function teamEventBanner(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const inv = pendingTeamEvent(p);
  if (!inv) return null;
  const face = teamEventFace(inv, p, 40);
  return h("div", { class: "banner banner-avatar doctor-banner team-event-banner" },
    face,
    h("div", { class: "doctor-banner-body" },
      h("div", { class: "small" }, `📣 球団からのお誘い：${inv.title}`),
      button("返事をする", () => teamEventDialog(app, opts), "btn small")));
}

/** 球団からのお誘い小窓（出る／断る・ファン感謝デーの出し物選択） */
export function teamEventDialog(app, opts = {}) {
  if (typeof document !== "undefined" && document.querySelector?.(".overlay")) return;
  const G = app.S.G;
  const p = heroOf(G);
  const inv = pendingTeamEvent(p);
  if (!inv) return;

  const fast = Boolean(app.S?.settings && app.S.settings.speed === "fast");
  const time = sceneTime(G.week);
  const face = teamEventFace(inv, p, 52);
  const visual = {
    scene: teamEventVisualTop(inv, p, fast, time),
    talk: talk({
      face,
      name: `${inv.title}（${speakerTitle(inv)}）`,
      lines: [inv.desc, "（このイベントに参加しても、今週の行動はそのまま選べます）"],
      fast,
      compact: true,
    }),
  };

  const options = buildOptions(inv, p);

  pickDialog(
    `📣 球団からのお誘い\n${inv.title}\n${inv.desc}`,
    options,
    "決める",
    async (picked) => {
      const attend = String(picked || "").startsWith("attend");
      const showId = attend && String(picked).includes(":") ? String(picked).split(":")[1] : undefined;
      let res;
      try {
        res = answerTeamEvent(G, { attend, showId });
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

      const achRes = checkAchievements(G, CONFIG, { year: G.L.year, week: G.week });
      if (achRes.unlocked.length) {
        for (const n of achRes.news) {
          G.log.push({ year: G.L.year, week: G.week, ...n });
          if (opts.summary && Array.isArray(opts.summary.news)) opts.summary.news.push(n);
        }
        if (opts.summary) {
          opts.summary.achievements = (opts.summary.achievements || []).concat(achRes.unlocked.map((x) => ({
            id: x.def.id,
            icon: x.def.icon,
            name: x.def.name,
            cat: x.def.cat,
            rewardText: x.reward?.label || "",
          })));
        }
        showAchievementToasts(achRes.unlocked.map((x) => ({
          id: x.def.id,
          icon: x.def.icon,
          name: x.def.name,
          cat: x.def.cat,
          rewardText: x.reward?.label || "",
        })), { fast });
      }

      if (res.attended) playSfx(res.great ? "great" : "coin");
      else playSfx("tap");

      const resultLines = res.dialogue
        ? [...res.dialogue.map((d) => `${d.speaker}：${d.text}`), ...res.notes]
        : res.notes;

      const resultVisual = {
        scene: teamEventVisualTop(inv, p, true, time),
        talk: talk({
          face: teamEventFace(inv, p, 48),
          name: inv.title,
          lines: resultLines,
          fast: true,
          compact: true,
        }),
      };
      await finish(app, res.message, resultVisual);
    },
    "あとで",
    null,
    face,
    visual
  );
}
