// 会話の吹き出し（talk）と16:9場面の挿絵（sceneView）・時間帯・ポーズ・週の挿絵選択
import { CONFIG } from "../core/config.js";
import { weekInfo } from "../core/calendar.js";
import { Rng } from "../core/rng.js";
import { lookOf, normalizeLook } from "../core/look.js";
import { presidentOf } from "../core/hero/president.js";
import { getEncounterDef } from "../core/encounters/index.js";
import { resolveEncounterProfile } from "../core/hero/encounters.js";
import { managerFaceSeed } from "../core/league/managers.js";
import { sceneSvg, poseSvg } from "./svg/index.js";
import { teamArt, toSvgLook, expressionOf, renderMascotSvg } from "./svgBridge.js";
import { avatarSvg, numberOf } from "./avatar.js";
import { personSvg, partnerSvgLook } from "./people.js";
import { appeared } from "./format.js";
import { prefersReducedMotion } from "./fx.js";
import { h, setChildren } from "./dom.js";

const VALID_TIMES = new Set(["day", "evening", "night"]);
const NIGHT_GAMES = new Set(["league", "interleague", "allStar", "postseason"]);

const escHtml = (x) =>
  String(x ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);

/**
 * 暦（週番号）やオプションから場面の時間帯（'day' | 'evening' | 'night'）を決める
 * 試合の週の夜は night、秋季キャンプは evening、オフ・休日・自主トレ・春季キャンプ等は day
 */
export function sceneTime(week, opts = {}) {
  if (typeof opts.time === "string" && VALID_TIMES.has(opts.time)) return opts.time;
  if (opts.night) return "night";
  if (opts.evening) return "evening";
  if (opts.day || opts.holiday) return "day";
  if (!Number.isFinite(week)) return "day";
  const cfg = opts.cfg || CONFIG;
  let info;
  try {
    info = weekInfo(week, cfg);
  } catch {
    return "day";
  }
  if (NIGHT_GAMES.has(info.games)) return "night";
  if (info.phase && info.phase.id === "fallCamp") return "evening";
  return "day";
}

/** 主人公のポーズ SVG 文字列（viewBox 0 0 240 240）を返す。DOM 不使用 */
export function heroPoseSvg(hero, poseId, opts = {}) {
  const rawLook = opts.look ? normalizeLook(opts.look, lookOf(hero)) : lookOf(hero);
  const { gender, skinTone, hairColor, look } = toSvgLook(rawLook);
  const art = teamArt(opts.teamId ?? hero?.teamId);
  const color = opts.color || art.color;
  const ink = opts.ink || art.ink;
  const letter = typeof opts.letter === "string" ? opts.letter : art.letter;
  const number = opts.number ?? numberOf(hero);
  const expression = expressionOf({
    condition: opts.condition ?? hero?.life?.condition,
    injured: opts.injured ?? Boolean(hero?.injured || hero?.life?.injury),
    expression: opts.expression,
  });
  const apiOpts = {
    gender,
    skinTone,
    hairColor,
    look: { ...look, gender, skinTone, hairColor },
    color,
    ink,
    letter,
    number,
    expression,
  };
  if (opts.outfit) apiOpts.outfit = opts.outfit;
  return poseSvg(poseId || "standing", apiOpts);
}

/** 交際相手・配偶者のポーズ SVG 文字列（viewBox 0 0 240 240）を返す。顔アイコンと同じ外見を使用 */
export function partnerPoseSvg(partner, poseId = "wedding", opts = {}) {
  const pObj = typeof partner === "string" ? { name: partner } : (partner || {});
  const seed = opts.seed ?? pObj.name ?? "partner-0";
  const variant = opts.variant ?? pObj.kind;
  const kind = opts.kind === "spouse" || opts.isSpouse ? "spouse" : "partner";
  const pl = partnerSvgLook({
    kind,
    seed,
    variant,
    teamId: opts.teamId,
    skinTone: opts.skinTone,
    hairColor: opts.hairColor,
  });
  const art = teamArt(opts.teamId);
  return poseSvg(poseId || "wedding", {
    gender: pl.gender,
    skinTone: pl.skinTone,
    hairColor: pl.hairColor,
    look: pl.look,
    color: opts.color || art.color,
    ink: opts.ink || art.ink,
    letter: typeof opts.letter === "string" ? opts.letter : art.letter,
    expression: opts.expression || "smile",
  });
}

/** 主人公のポーズ要素（<span class="hero-pose">）を返す */
export function heroPose(hero, poseId, opts = {}) {
  const wrap = document.createElement("span");
  wrap.className = "hero-pose";
  if (Number.isFinite(opts.size) && opts.size > 0) {
    wrap.style.setProperty("--pose-size", `${opts.size}px`);
  }
  wrap.innerHTML = heroPoseSvg(hero, poseId, opts).trim();
  return wrap;
}

function resolveMascotSvg(spec, fallbackTeamId, defaultCfg) {
  const mTeamId = spec?.opts?.teamId ?? spec?.teamId ?? fallbackTeamId;
  const pose = spec?.opts?.pose ?? spec?.pose ?? "normal";
  const seed = spec?.opts?.seed ?? spec?.seed;
  const cfg = spec?.opts?.cfg ?? spec?.cfg ?? defaultCfg;
  return renderMascotSvg(mTeamId, { pose, size: 120, seed, cfg });
}

function normalizeSlots(people, pose, hero, teamId, mascot = null, defaultCfg = CONFIG) {
  const mainList = [];
  const cornerList = [];
  const pushItem = (item) => {
    if (!item) return;
    if (typeof Node !== "undefined" && item instanceof Node) {
      mainList.push({ el: item, isPose: item.classList?.contains("hero-pose") || false, isMascot: item.classList?.contains("mascot-icon") || false });
      return;
    }
    if (typeof item === "string") {
      mainList.push({ svg: item, isPose: false, isMascot: false });
      return;
    }
    if (item.kind === "mascot") {
      const svg = resolveMascotSvg(item, teamId, defaultCfg);
      if (!svg) return;
      const resolved = { ...item, svg, isMascot: true, isPose: false };
      if (item.pos === "corner-br") cornerList.push({ pos: "corner-br", svg, isMascot: true, isPose: false });
      else mainList.push(resolved);
      return;
    }
    if (item.pos === "corner-br") {
      cornerList.push(item);
      return;
    }
    mainList.push(item);
  };

  if (Array.isArray(people)) {
    for (const item of people) pushItem(item);
  }
  const pushPoseSpec = (p) => {
    if (!p) return;
    if (typeof p === "string") {
      mainList.push({ poseId: p, hero });
    } else if (typeof Node !== "undefined" && p instanceof Node) {
      mainList.push({ el: p, isPose: true });
    } else if (typeof p === "object") {
      mainList.push({ ...p, poseId: p.poseId || p.id || "standing", hero: p.hero || hero });
    }
  };
  if (Array.isArray(pose)) {
    for (const p of pose) pushPoseSpec(p);
  } else if (pose) {
    pushPoseSpec(pose);
  }
  if (mascot) {
    const mSpec = typeof mascot === "object" ? mascot : { pose: typeof mascot === "string" ? mascot : "normal" };
    const svg = resolveMascotSvg(mSpec, teamId, defaultCfg);
    if (svg) {
      const mPos = mSpec.pos === "left" || mSpec.pos === "center" || mSpec.pos === "right" || mSpec.pos === "corner-br" ? mSpec.pos : "corner-br";
      const entry = { pos: mPos, svg, isMascot: true, isPose: false };
      if (mPos === "corner-br") cornerList.push(entry);
      else mainList.push(entry);
    }
  }

  const trimmed = mainList.slice(0, 3);
  const autoPos = trimmed.length === 1 ? ["center"] : trimmed.length === 2 ? ["left", "right"] : ["left", "center", "right"];

  const resolveSlot = (item, pos) => {
    if (item.el) {
      return { pos, el: item.el, isPose: Boolean(item.isPose), isMascot: Boolean(item.isMascot) };
    }
    if (item.svg) {
      return { pos, svg: item.svg, isPose: Boolean(item.isPose), isMascot: Boolean(item.isMascot) };
    }
    if (item.poseId || item.pose) {
      const pSpec = typeof item.pose === "object" ? item.pose : item;
      const pid = pSpec.poseId || pSpec.id || (typeof item.pose === "string" ? item.pose : "standing");
      const partnerTarget = pSpec.partner || item.partner;
      if (partnerTarget || pSpec.kind === "partner" || pSpec.kind === "spouse" || item.kind === "partner" || item.kind === "spouse") {
        const pKind = pSpec.kind === "spouse" || item.kind === "spouse" ? "spouse" : "partner";
        return { pos, svg: partnerPoseSvg(partnerTarget, pid, { teamId, ...pSpec, kind: pKind }), isPose: true, isMascot: false };
      }
      const hObj = pSpec.hero || item.hero || hero;
      return { pos, svg: heroPoseSvg(hObj, pid, { teamId, ...pSpec }), isPose: true, isMascot: false };
    }
    if (item.kind === "player" || item.kind === "hero") {
      const pl = item.player || hero || { id: 0, teamId };
      return {
        pos,
        svg: avatarSvg(pl, { size: 120, bg: false, blink: false, ...(item.opts || {}) }),
        isPose: false,
        isMascot: false,
      };
    }
    if (item.kind) {
      return {
        pos,
        svg: personSvg(item.kind, { size: 120, bg: false, blink: false, teamId, ...(item.opts || {}) }),
        isPose: false,
        isMascot: false,
      };
    }
    return { pos, svg: "", isPose: false, isMascot: false };
  };

  const out = trimmed.map((item, idx) => {
    const pos = item.pos === "left" || item.pos === "center" || item.pos === "right" ? item.pos : autoPos[idx];
    return resolveSlot(item, pos);
  });
  for (const c of cornerList) {
    out.push(resolveSlot(c, "corner-br"));
  }
  return out.filter((s) => s.el || s.svg);
}

function buildSceneBg(opts = {}) {
  const sceneId = opts.sceneId || "managerRoom";
  const time = VALID_TIMES.has(opts.time) ? opts.time : "day";
  const art = teamArt(opts.teamId, opts.cfg || CONFIG);
  const apiOpts = {
    time,
    color: opts.color || art.color,
    ink: opts.ink || art.ink,
    letter: typeof opts.letter === "string" ? opts.letter : art.letter,
    seed: opts.seed ?? `${sceneId}-${opts.variant || ""}-${time}-${opts.teamId ?? 0}`,
  };
  if (opts.variant) apiOpts.variant = opts.variant;
  return sceneSvg(sceneId, apiOpts);
}

function stageClassName(opts = {}) {
  const cls = ["scene-stage"];
  if (opts.fast) cls.push("fast");
  if (opts.noAnim || prefersReducedMotion()) cls.push("no-anim");
  if (opts.compact) cls.push("compact");
  if (opts.className) cls.push(opts.className);
  return cls.join(" ");
}

/** 16:9 場面の挿絵 HTML 文字列を返す（DOM 不使用） */
export function sceneViewHtml(opts = {}) {
  const bgSvg = buildSceneBg(opts);
  const slots = normalizeSlots(opts.people, opts.pose, opts.hero, opts.teamId, opts.mascot, opts.cfg || CONFIG);
  const slotsHtml = slots.map((s) => {
    const inner = s.svg || s.el?.outerHTML || "";
    const kindCls = s.isPose ? "is-pose" : s.isMascot ? "is-mascot" : "is-face";
    return `<div class="scene-slot pos-${s.pos} ${kindCls}">${inner}</div>`;
  }).join("");
  const capHtml = opts.caption ? `<div class="scene-caption">${escHtml(opts.caption)}</div>` : "";
  const aria = opts.ariaLabel ? ` role="img" aria-label="${escAttrSafe(opts.ariaLabel)}"` : "";
  return `<div class="${stageClassName(opts)}"${aria}><div class="scene-bg" aria-hidden="true">${bgSvg}</div><div class="scene-layer" aria-hidden="true">${slotsHtml}</div>${capHtml}</div>`;
}

const escAttrSafe = (x) => escHtml(x);

/**
 * 16:9 シーン背景の上に人物（顔・ポーズ）を重ねた挿絵を返す。
 * DOM がない環境（Node）や asString: true の場合は HTML 文字列を返す。
 */
export function sceneView(opts = {}) {
  if (typeof document === "undefined" || opts.asString) {
    return sceneViewHtml(opts);
  }
  const bgSvg = buildSceneBg(opts);
  const slots = normalizeSlots(opts.people, opts.pose, opts.hero, opts.teamId, opts.mascot, opts.cfg || CONFIG);

  const bgEl = h("div", { class: "scene-bg", "aria-hidden": "true" });
  bgEl.innerHTML = bgSvg;

  const layerEl = h("div", { class: "scene-layer", "aria-hidden": "true" });
  for (const s of slots) {
    const kindCls = s.isPose ? "is-pose" : s.isMascot ? "is-mascot" : "is-face";
    const slotEl = h("div", { class: `scene-slot pos-${s.pos} ${kindCls}` });
    if (s.el) slotEl.append(s.el);
    else slotEl.innerHTML = s.svg;
    layerEl.append(slotEl);
  }

  const props = { class: stageClassName(opts) };
  if (opts.ariaLabel) {
    props.role = "img";
    props["aria-label"] = opts.ariaLabel;
  }
  return h("div", props, bgEl, layerEl, opts.caption ? h("div", { class: "scene-caption" }, opts.caption) : null);
}

function normalizeTalkLines(lines) {
  if (Array.isArray(lines)) return lines.map((x) => String(x ?? "").trim()).filter(Boolean);
  if (typeof lines === "string") {
    const t = lines.trim();
    return t ? [t] : [];
  }
  return [];
}

/** 会話の吹き出し HTML 文字列を返す（DOM 不使用） */
export function talkHtml({ face = null, name = "", lines = [], fast = false, compact = false } = {}) {
  const list = normalizeTalkLines(lines);
  const faceStr = typeof face === "string" ? face : face?.outerHTML || "";
  const faceHtml = faceStr ? `<div class="talk-face">${faceStr}</div>` : "";
  const nameHtml = name ? `<div class="talk-name">${escHtml(name)}</div>` : "";
  const showAll = fast || list.length <= 1;
  const shown = showAll ? list : [list[0]];
  const linesHtml = shown.map((t) => `<p class="talk-line">${escHtml(t)}</p>`).join("");
  const footHtml = !showAll
    ? `<div class="talk-foot"><span class="talk-page muted small">1/${list.length}</span><button type="button" class="btn small secondary talk-next">次へ ▶</button></div>`
    : "";
  const cls = ["talk-box", compact ? "compact" : "", fast ? "fast" : ""].filter(Boolean).join(" ");
  return `<div class="${cls}">${faceHtml}<div class="talk-bubble">${nameHtml}<div class="talk-text">${linesHtml}</div>${footHtml}</div></div>`;
}

/**
 * 顔アイコンと名前つきの吹き出し。複数の行は「次へ」で順に出す（fast なら全部いっぺん）
 * DOM がない環境（Node）や asString: true の場合は HTML 文字列を返す。
 */
export function talk({ face = null, name = "", lines = [], fast = false, compact = false, onDone = null, asString = false } = {}) {
  if (typeof document === "undefined" || asString) {
    return talkHtml({ face, name, lines, fast, compact });
  }
  const list = normalizeTalkLines(lines);
  let faceEl = null;
  if (face) {
    if (typeof Node !== "undefined" && face instanceof Node) {
      faceEl = h("div", { class: "talk-face" }, face);
    } else if (typeof face === "string") {
      faceEl = h("div", { class: "talk-face" });
      faceEl.innerHTML = face;
    }
  }

  const textBox = h("div", { class: "talk-text" });
  const footBox = h("div", { class: "talk-foot" });
  const showAll = fast || list.length <= 1;
  let idx = 0;

  const renderLines = () => {
    if (showAll) {
      setChildren(textBox, list.map((t) => h("p", { class: "talk-line" }, t)));
      footBox.hidden = true;
      if (typeof onDone === "function") onDone();
      return;
    }
    setChildren(textBox, h("p", { class: "talk-line" }, list[idx] ?? ""));
    if (idx >= list.length - 1) {
      setChildren(footBox);
      footBox.hidden = true;
      if (typeof onDone === "function") onDone();
    } else {
      footBox.hidden = false;
      const nextBtn = h("button", {
        type: "button",
        class: "btn small secondary talk-next",
        onclick: () => {
          idx++;
          renderLines();
        },
      }, "次へ ▶");
      setChildren(footBox, h("span", { class: "talk-page muted small" }, `${idx + 1}/${list.length}`), nextBtn);
    }
  };

  const cls = ["talk-box", compact ? "compact" : "", fast ? "fast" : ""].filter(Boolean).join(" ");
  const bubble = h("div", { class: "talk-bubble" },
    name ? h("div", { class: "talk-name" }, name) : null,
    textBox,
    footBox);
  renderLines();
  return h("div", { class: cls }, faceEl, bubble);
}

/** 式の規模 id を chapel の variant へ変換する */
export function weddingChapelVariant(weddingId) {
  if (weddingId === "small") return "plain";
  if (weddingId === "grand") return "gorgeous";
  return "normal";
}

/** 自主トレ先 id を背景シーン id へ変換する */
export function campSceneId(campId) {
  if (campId === "abroad") return "modernGym";
  if (campId === "home") return "farmField";
  return "tropicalField";
}

/** デート先 id を背景シーン id へ変換する */
export function dateSceneId(place) {
  if (place === "park") return "themePark";
  if (place === "onsen" || place === "trip") return "onsen";
  return "proposal";
}

const HOUSE_VARIANT = {
  mansion: "apartment",
  luxury: "luxury",
  house1: "house",
  house2: "mansion",
  house3: "estate",
};

/** 住まい id を sceneSvg("house") の variant へ変換する（寮・未知は undefined） */
export function houseSceneVariant(homeId) {
  return HOUSE_VARIANT[homeId];
}

/** 住まい id を背景シーンの { sceneId, variant } へ変換する */
export function homeSceneSpec(homeId) {
  if (homeId === "dorm") return { sceneId: "dorm", variant: undefined };
  return { sceneId: "house", variant: houseSceneVariant(homeId) };
}

function partnerOptsFor(target, p, expression = "smile", mark = null) {
  if (!target) return null;
  const opts = {
    seed: target.name,
    variant: target.kind,
    teamId: p.teamId,
    expression,
  };
  if (mark) opts.mark = mark;
  return { kind: "partner", opts };
}

function spouseScenePeople(p, childOnly = false) {
  const life = p.life || {};
  const spouse = life.spouse;
  const kids = life.children || [];
  const parentLook = lookOf(p);
  const out = [];
  if (spouse) {
    out.push({
      pos: "left",
      kind: "spouse",
      opts: { seed: spouse.name, variant: spouse.kind, teamId: p.teamId, expression: "smile" },
    });
  }
  if (kids.length) {
    const k = kids[kids.length - 1];
    out.push({
      pos: spouse ? "right" : "center",
      kind: "child",
      opts: {
        seed: k.name,
        age: childOnly ? 0 : 4,
        skinTone: parentLook.skinTone,
        hairColor: parentLook.hairColor,
        expression: "smile",
      },
    });
  } else if (!childOnly) {
    out.push({
      pos: spouse ? "right" : "center",
      kind: "hero",
      player: p,
      opts: { wearCap: false, condition: 3 },
    });
  }
  return out;
}

/**
 * 週のまとめ（summaryScreen）で出す挿絵を、その週でいちばん大きいできごと1枚だけ選ぶ。
 * 何もなければ null を返す。
 */
export function pickWeekScene(G, s, p) {
  if (!s || !p) return null;
  const rep = s.rep || {};
  const news = Array.isArray(s.news) ? s.news : [];
  const time = sceneTime(s.week);
  const findIdx = (pred) => news.findIndex(pred);
  let phId = null;
  let weekInPhase = -1;
  try {
    const wInfo = weekInfo(s.week);
    phId = wInfo.phase?.id || null;
    weekInPhase = wInfo.weekInPhase ?? -1;
  } catch {
    phId = null;
    weekInPhase = -1;
  }

  // 1. ケガをした週
  const injuryIdx = findIdx((n) => n.type === "injury");
  if (rep.injury || injuryIdx >= 0) {
    return {
      target: injuryIdx >= 0 ? "news" : "action",
      newsIndex: injuryIdx >= 0 ? injuryIdx : undefined,
      newsItem: injuryIdx >= 0 ? news[injuryIdx] : undefined,
      sceneOpts: {
        sceneId: "clinic",
        time,
        teamId: p.teamId,
        people: [{ pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: "serious" } }],
        pose: { poseId: "down", hero: p, expression: "injured", pos: "right" },
      },
    };
  }

  // 2. 子どもが生まれた
  const birthIdx = findIdx((n) => n.type === "family" && String(n.text || "").includes("生まれた"));
  if (birthIdx >= 0) {
    return {
      target: "news",
      newsIndex: birthIdx,
      newsItem: news[birthIdx],
      sceneOpts: {
        sceneId: "nursery",
        time: "day",
        teamId: p.teamId,
        people: spouseScenePeople(p, true),
      },
    };
  }

  // 2.5 優勝（日本一・リーグ優勝）
  const isJapanChamp = phId === "postseason" && weekInPhase === 1 && G?.L?.post?.done && G.L.post.champion === p.teamId;
  const isLeagueChamp = phId === "postseason" && weekInPhase === 0 && Array.isArray(G?.L?.awards?.champions) && G.L.awards.champions.includes(p.teamId);
  if (isJapanChamp || isLeagueChamp) {
    return {
      target: "action",
      sceneOpts: {
        sceneId: "allStar",
        time: "night",
        teamId: p.teamId,
        people: [{ pos: "center", kind: "hero", player: p, opts: { condition: 4 } }],
        mascot: { teamId: p.teamId, pose: "cheer", pos: "corner-br" },
      },
    };
  }

  // 2.8 国際大会
  const mainIntlIdx = findIdx((n) => n.type === "intl" && n.main);
  const intlIdx = mainIntlIdx >= 0 ? mainIntlIdx : findIdx((n) => n.type === "intl");
  if (s.intl || intlIdx >= 0) {
    const intl = s.intl || {};
    const n = intlIdx >= 0 ? news[intlIdx] : null;
    const sel = intl.heroSelected ?? Boolean(n && n.selected);
    const pl = intl.placement || (n && n.placement) || "group";
    const jp = CONFIG.intl?.japan || { color: "#1b365d", ink: "#ffffff", letter: "J" };
    const isFinal = pl === "champion" || pl === "runnerUp";
    return {
      target: intlIdx >= 0 ? "news" : "action",
      newsIndex: intlIdx >= 0 ? intlIdx : undefined,
      newsItem: n || undefined,
      sceneOpts: sel
        ? {
            sceneId: isFinal ? "intlStadium" : "intlCeremony",
            variant: isFinal ? "final" : undefined,
            time: isFinal ? "night" : "day",
            color: jp.color,
            ink: jp.ink,
            letter: jp.letter,
            pose: { poseId: "nationalTeam", hero: p, color: jp.color, ink: jp.ink, letter: jp.letter },
          }
        : {
            sceneId: "intlStadium",
            variant: "group",
            time: "day",
            color: jp.color,
            ink: jp.ink,
            letter: jp.letter,
          },
    };
  }

  // 3. オールスター
  const allStarIdx = findIdx((n) => n.type === "allStar");
  if (allStarIdx >= 0 || appeared(s.perf?.allStar)) {
    return {
      target: allStarIdx >= 0 ? "news" : "action",
      newsIndex: allStarIdx >= 0 ? allStarIdx : undefined,
      newsItem: allStarIdx >= 0 ? news[allStarIdx] : undefined,
      sceneOpts: {
        sceneId: "allStar",
        time: "night",
        teamId: p.teamId,
        people: [
          { kind: "hero", player: p, opts: { condition: 4 } },
          { kind: "mascot", opts: { teamId: p.teamId, pose: "wave" } },
        ],
      },
    };
  }

  // 4. 二軍に落ちた週
  if (s.status && s.status.to === "farm" && s.status.from !== "farm") {
    return {
      target: "status",
      sceneOpts: {
        sceneId: "farmField",
        time,
        teamId: p.teamId,
        people: [{ kind: "hero", player: p, opts: { condition: 1 } }],
      },
    };
  }

  // 5. スキャンダル
  const scandalIdx = findIdx((n) => n.type === "scandal");
  if (scandalIdx >= 0) {
    return {
      target: "news",
      newsIndex: scandalIdx,
      newsItem: news[scandalIdx],
      sceneOpts: {
        sceneId: "tabloidCover",
        time: "night",
        teamId: p.teamId,
        people: [{ kind: "tabloid", opts: { seed: `scandal-${s.year}-${s.week}`, expression: "smile" } }],
      },
    };
  }

  // 6. 交際・出会い
  const loveIdx = findIdx((n) => n.type === "love");
  if (loveIdx >= 0) {
    const target = p.life?.meetOffer || p.life?.partner;
    const loveNews = news[loveIdx];
    const loveScene = rep.action === "date" ? dateSceneId(rep.place) : "proposal";
    const reaction = rep.action === "date" ? (loveNews.reaction || rep.date?.reaction) : null;
    const pExpr = reaction === "dislike" ? "sad" : "smile";
    const pMark = reaction === "like" ? "heart" : reaction === "dislike" ? "sweat" : null;
    const hCond = reaction === "like" ? 4 : reaction === "dislike" ? 1 : 3;
    const people = [];
    const pSlot = partnerOptsFor(target, p, pExpr, pMark);
    if (pSlot) people.push({ pos: "left", ...pSlot });
    people.push({ pos: pSlot ? "right" : "center", kind: "hero", player: p, opts: { wearCap: false, condition: hCond } });
    return {
      target: "news",
      newsIndex: loveIdx,
      newsItem: loveNews,
      sceneOpts: {
        sceneId: loveScene,
        time: loveScene === "proposal" ? "evening" : "day",
        teamId: p.teamId,
        people,
      },
    };
  }

  // 7. 子ども・家族のできごと
  const famIdx = findIdx((n) => n.type === "family" && !String(n.text || "").includes("気まずい"));
  if (famIdx >= 0) {
    const hasKids = (p.life?.children || []).length > 0;
    const homeSpec = hasKids ? { sceneId: "nursery", variant: undefined } : homeSceneSpec(p.life?.home);
    return {
      target: "news",
      newsIndex: famIdx,
      newsItem: news[famIdx],
      sceneOpts: {
        sceneId: homeSpec.sceneId,
        ...(homeSpec.variant ? { variant: homeSpec.variant } : {}),
        time: "day",
        teamId: p.teamId,
        people: spouseScenePeople(p, false),
      },
    };
  }

  // 8. 監督・コーチのできごと
  const mgrIdx = findIdx((n) => n.type === "goal" || n.type === "goalMiss" || n.type === "coach" || n.type === "manager" || (n.type === "dilemma" && String(n.text || "").includes("監督")));
  if (mgrIdx >= 0) {
    const n = news[mgrIdx];
    const isCoach = n.type === "coach";
    const mTeam = n.teamId ?? p.teamId;
    const mOpts = n.type === "manager" && n.managerName
      ? { teamId: mTeam, seed: managerFaceSeed({ name: n.managerName, since: n.managerSince }, mTeam), ...(n.managerAge ? { age: n.managerAge } : {}), expression: "normal" }
      : { teamId: p.teamId, expression: n.type === "goalMiss" ? "serious" : isCoach ? "normal" : "smile" };
    return {
      target: "news",
      newsIndex: mgrIdx,
      newsItem: n,
      sceneOpts: {
        sceneId: "managerRoom",
        time,
        teamId: mTeam,
        people: [
          {
            pos: "left",
            kind: isCoach ? "coach" : "manager",
            opts: mOpts,
          },
          { pos: "right", kind: "hero", player: p, opts: { condition: p.life?.condition ?? 2 } },
        ],
      },
    };
  }

  // 9. CM・密着取材の迷い
  const mediaIdx = findIdx((n) => n.type === "dilemma" && (String(n.text || "").includes("CM") || String(n.text || "").includes("密着")));
  if (mediaIdx >= 0) {
    return {
      target: "news",
      newsIndex: mediaIdx,
      newsItem: news[mediaIdx],
      sceneOpts: {
        sceneId: "cmStudio",
        time: "day",
        teamId: p.teamId,
        people: [{ kind: "reporter", opts: { seed: `cm-${s.year}-${s.week}`, expression: "smile" } }],
      },
    };
  }

  // 10. キャプテン就任・退任
  const capIdx = findIdx((n) => n.type === "captain" && (n.action === "appointed" || n.action === "removed"));
  if (capIdx >= 0) {
    const n = news[capIdx];
    const appointed = n.action === "appointed";
    return {
      target: "news",
      newsIndex: capIdx,
      newsItem: n,
      sceneOpts: {
        sceneId: "managerRoom",
        time,
        teamId: p.teamId,
        people: appointed
          ? [{ pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "smile" } }]
          : [
              { pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "serious" } },
              { pos: "right", kind: "hero", player: p, opts: { condition: p.life?.condition ?? 2 } },
            ],
        pose: appointed ? { poseId: "captain", hero: p, teamId: p.teamId, pos: "right" } : null,
      },
    };
  }

  // 10.5 秘境の特訓
  const mcampIdx = findIdx((n) => n.type === "mountainCamp");
  if (mcampIdx >= 0) {
    const n = news[mcampIdx];
    const isFail = n.action === "fail" || n.action === "expired";
    const exp = n.action === "success" || n.action === "note" ? "smile" : isFail ? "serious" : "normal";
    return {
      target: "news",
      newsIndex: mcampIdx,
      newsItem: n,
      sceneOpts: {
        sceneId: "mountainCamp",
        variant: isFail ? "fail" : "success",
        time: "day",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "oldMaster", opts: { seed: "mountain-master", variant: "hanten", expression: exp } },
          { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life?.condition ?? 2 } },
        ],
      },
    };
  }

  // 10.6 出会いイベント
  const encIdx = findIdx((n) => n.type === "encounter");
  if (encIdx >= 0) {
    const n = news[encIdx];
    const def = getEncounterDef(n.encounterId);
    const prof = def ? resolveEncounterProfile(G, def) : null;
    const face = prof?.face || { kind: "oldMaster", seed: "mountain-master", variant: "hanten" };
    return {
      target: "news",
      newsIndex: encIdx,
      newsItem: n,
      sceneOpts: {
        sceneId: n.stage === "chat" && n.chatIndex === 1 ? "baseballClinic" : "farmField",
        time: n.stage === "chat" && n.chatIndex === 1 ? "day" : "evening",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: face.kind, opts: { ...face, expression: "normal" } },
          { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life?.condition ?? 2 } },
        ],
      },
    };
  }

  // 11. 契約更改の時期
  const contractIdx = findIdx((n) => n.type === "contract");
  if (contractIdx >= 0) {
    const pres = presidentOf(p.teamId);
    return {
      target: "news",
      newsIndex: contractIdx,
      newsItem: news[contractIdx],
      sceneOpts: {
        sceneId: "officeRoom",
        time,
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "president", opts: { seed: pres.seed, teamId: p.teamId } },
          { pos: "right", pose: { poseId: "suit", hero: p } },
        ],
      },
    };
  }

  // 11. ウインターリーグ
  const winterIdx = findIdx((n) => n.type === "winter");
  if (winterIdx >= 0 || rep.action === "winter") {
    return {
      target: winterIdx >= 0 ? "news" : "action",
      newsIndex: winterIdx >= 0 ? winterIdx : undefined,
      newsItem: winterIdx >= 0 ? news[winterIdx] : undefined,
      sceneOpts: {
        sceneId: "tropicalField",
        time: "day",
        teamId: p.teamId,
        people: [{ kind: "hero", player: p, opts: { condition: p.life?.condition ?? 2 } }],
      },
    };
  }

  // 11.5 オフのファン感謝デー（ファンに関わるできごとがあればそこに出す）
  if (phId === "offseason") {
    const fansIdx = findIdx((n) => n.type === "fans");
    if (fansIdx >= 0) {
      return {
        target: "news",
        newsIndex: fansIdx,
        newsItem: news[fansIdx],
        sceneOpts: {
          sceneId: "fanDay",
          time: "day",
          teamId: p.teamId,
          people: [
            { kind: "hero", player: p, opts: { condition: 3 } },
            { kind: "mascot", opts: { teamId: p.teamId, pose: "cheer" } },
          ],
        },
      };
    }
  }

  // 12. その週の行動（上に該当なしの場合のみ）
  if (rep.action === "care") {
    const injured = Boolean(p.life?.injury);
    return {
      target: "action",
      sceneOpts: {
        sceneId: "clinic",
        time: "day",
        teamId: p.teamId,
        people: injured
          ? [{ pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: "normal" } }]
          : [
              { pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: "smile" } },
              { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life?.condition ?? 2 } },
            ],
        pose: injured ? { poseId: "down", hero: p, expression: "injured", pos: "right" } : null,
      },
    };
  }

  if (rep.action === "gamble" && !rep.forcedRest) {
    const variant = Rng.fromSeed(`${G.seed}-gamble-${s.year}-${s.week}`).pick(["horse", "boat"]);
    return {
      target: "action",
      sceneOpts: {
        sceneId: "raceTrack",
        variant,
        time: "day",
        teamId: p.teamId,
        people: [{ kind: "hero", player: p, opts: { wearCap: false, condition: p.life?.condition ?? 2 } }],
      },
    };
  }

  if (rep.action === "clinic" && !rep.forcedRest) {
    return {
      target: "action",
      sceneOpts: {
        sceneId: "baseballClinic",
        time: "day",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "hero", player: p, opts: { condition: 3 } },
          { pos: "right", kind: "child", opts: { seed: `clinic-kid-${s.year}-${s.week}`, stage: "elementary", expression: "smile" } },
        ],
      },
    };
  }

  if ((rep.action === "play" || rep.action === "outing") && !rep.forcedRest) {
    const sceneId = rep.outing?.spotType === "onsen"
      ? "onsen"
      : Rng.fromSeed(`${G.seed}-play-${s.year}-${s.week}`).pick(["themePark", "onsen"]);
    return {
      target: "action",
      sceneOpts: {
        sceneId,
        time: "day",
        teamId: p.teamId,
        people: [{ kind: "hero", player: p, opts: { wearCap: false, condition: 3 } }],
      },
    };
  }

  if (rep.action === "date" && !rep.forcedRest) {
    const target = p.life?.partner;
    const dateScene = dateSceneId(rep.place);
    const reaction = rep.date?.reaction;
    const pExpr = reaction === "dislike" ? "sad" : "smile";
    const pMark = reaction === "like" ? "heart" : reaction === "dislike" ? "sweat" : null;
    const hCond = reaction === "like" ? 4 : reaction === "dislike" ? 1 : 3;
    const people = [];
    const pSlot = partnerOptsFor(target, p, pExpr, pMark);
    if (pSlot) people.push({ pos: "left", ...pSlot });
    people.push({ pos: pSlot ? "right" : "center", kind: "hero", player: p, opts: { wearCap: false, condition: hCond } });
    return {
      target: "action",
      sceneOpts: {
        sceneId: dateScene,
        time: dateScene === "proposal" ? "evening" : "day",
        teamId: p.teamId,
        people,
      },
    };
  }

  if (rep.action === "family" && !rep.forcedRest) {
    const hasKids = (p.life?.children || []).length > 0;
    const homeSpec = hasKids ? { sceneId: "nursery", variant: undefined } : homeSceneSpec(p.life?.home);
    return {
      target: "action",
      sceneOpts: {
        sceneId: homeSpec.sceneId,
        ...(homeSpec.variant ? { variant: homeSpec.variant } : {}),
        time: "day",
        teamId: p.teamId,
        people: spouseScenePeople(p, false),
      },
    };
  }

  if (rep.action === "trainer" && !rep.forcedRest) {
    return {
      target: "action",
      sceneOpts: {
        sceneId: "modernGym",
        time: "day",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "staff", opts: { seed: "staff-trainer", variant: "trainer", expression: "smile" } },
          { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life?.condition ?? 2 } },
        ],
      },
    };
  }

  if (phId === "selfTraining" && p.life?.camp && p.life.camp.id !== "home") {
    const camp = p.life.camp;
    const starPlayer = camp.star && G?.L?.players ? G.L.players[camp.star.id] : null;
    const people = starPlayer
      ? [
          { pos: "left", kind: "player", player: starPlayer, opts: { condition: 3 } },
          { pos: "right", kind: "hero", player: p, opts: { condition: p.life?.condition ?? 2 } },
        ]
      : [{ kind: "hero", player: p, opts: { condition: p.life?.condition ?? 2 } }];
    return {
      target: "action",
      sceneOpts: {
        sceneId: campSceneId(camp.id),
        time: "day",
        teamId: p.teamId,
        people,
      },
    };
  }

  // 13. オフ最初の週で他のできごとがなければ、ファン感謝デーを週のまとめに小さく出す
  if (phId === "offseason" && weekInPhase === 0) {
    return {
      target: "fanDay",
      sceneOpts: {
        sceneId: "fanDay",
        time: "day",
        teamId: p.teamId,
        people: [
          { kind: "hero", player: p, opts: { condition: 3 } },
          { kind: "mascot", opts: { teamId: p.teamId, pose: "cheer" } },
        ],
      },
    };
  }

  return null;
}

function paperArtTime(art, issue, cfg) {
  if (typeof art.time === "string" && VALID_TIMES.has(art.time)) return art.time;
  const sceneId = art.id || "allStar";
  if (sceneId === "allStar" || sceneId === "tabloidCover") return "night";
  if (sceneId === "intlStadium") return art.variant === "final" ? "night" : "day";
  if (sceneId === "retireCeremony") return "evening";
  if (sceneId === "clinic" || sceneId === "managerRoom") return sceneTime(issue.week, { cfg });
  return "day";
}

/**
 * 新聞の号（issue.art）から sceneView 用のオプションを組み立てる。
 * 古い号などで art がなければ null を返す。
 */
export function paperArtSceneOpts(issue, hero, opts = {}) {
  if (!issue || !issue.art || typeof issue.art !== "object") return null;
  const art = issue.art;
  const cfg = opts.cfg || CONFIG;
  const teamId = art.teamId ?? hero?.teamId ?? 0;
  // 過去の号は当時所属していた球団のユニフォーム・色・当時の表情で描く
  const heroForTeam = hero ? (hero.teamId === teamId ? hero : { ...hero, teamId }) : { id: 0, teamId };
  const isInjured = art.expr === "injured";
  const sceneId = art.id || "allStar";
  const seed = `paper-${issue.id ?? 0}-${issue.year ?? 1}-${issue.week ?? 0}`;
  const time = paperArtTime(art, issue, cfg);

  const base = {
    sceneId,
    variant: art.variant,
    time,
    teamId,
    seed,
    cfg,
    fast: Boolean(opts.fast),
    noAnim: Boolean(opts.noAnim),
    className: opts.className || "paper-art",
    ariaLabel: opts.ariaLabel || "新聞1面の挿絵",
  };

  if (art.kind === "game") {
    return {
      ...base,
      pose: {
        poseId: art.poseId || (heroForTeam.role === "p" ? "pitching" : "batting"),
        hero: heroForTeam,
        teamId,
        expression: art.expr || "smile",
        injured: isInjured,
        pos: "center",
      },
    };
  }

  if (art.kind === "mascot") {
    return {
      ...base,
      people: [{ pos: "center", kind: "mascot", opts: { teamId, pose: art.poseId || "cheer", seed: `${seed}-mascot`, cfg } }],
    };
  }

  if (art.kind === "champion") {
    return {
      ...base,
      people: [
        { kind: "hero", player: heroForTeam, opts: { condition: 4, injured: false } },
        { kind: "mascot", opts: { teamId, pose: "cheer", seed: `${seed}-mascot`, cfg } },
      ],
    };
  }

  if (sceneId === "intlStadium" || sceneId === "intlCeremony") {
    const jp = cfg.intl?.japan || { color: "#1b365d", ink: "#ffffff", letter: "J" };
    const out = { ...base, color: jp.color, ink: jp.ink, letter: jp.letter };
    if (art.poseId) {
      out.pose = {
        poseId: art.poseId,
        hero: heroForTeam,
        color: jp.color,
        ink: jp.ink,
        letter: jp.letter,
        expression: art.expr || "smile",
        injured: isInjured,
      };
    }
    return out;
  }

  if (sceneId === "clinic") {
    return {
      ...base,
      people: [{ pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: "serious" } }],
      pose: {
        poseId: art.poseId || "down",
        hero: heroForTeam,
        teamId,
        expression: art.expr || "injured",
        injured: true,
        pos: "right",
      },
    };
  }

  if (sceneId === "mountainCamp") {
    const isFail = art.variant === "fail";
    const people = [{ pos: "left", kind: "oldMaster", opts: { seed: "mountain-master", variant: "hanten", expression: isFail ? "serious" : "smile" } }];
    if (art.poseId) {
      return {
        ...base,
        people,
        pose: {
          poseId: art.poseId,
          hero: heroForTeam,
          teamId,
          expression: art.expr || (isFail ? "injured" : "smile"),
          injured: isInjured,
          pos: "right",
        },
      };
    }
    people.push({ pos: "right", kind: "hero", player: heroForTeam, opts: { wearCap: false, condition: isFail ? 1 : 3, injured: false } });
    return { ...base, people };
  }

  if (sceneId === "managerRoom") {
    const mSeed = art.managerName ? managerFaceSeed({ name: art.managerName, since: art.managerSince }, teamId) : undefined;
    const mBase = { teamId, ...(mSeed ? { seed: mSeed } : {}), ...(art.managerAge ? { age: art.managerAge } : {}) };
    if (art.poseId === "captain") {
      return {
        ...base,
        people: [{ pos: "left", kind: "manager", opts: { ...mBase, expression: "smile" } }],
        pose: { poseId: "captain", hero: heroForTeam, teamId, expression: art.expr || "smile", injured: false, pos: "right" },
      };
    }
    if (art.actor === "otherManager") {
      return {
        ...base,
        people: [{ pos: "center", kind: "manager", opts: { ...mBase, expression: "normal" } }],
      };
    }
    if (art.actor === "newManager") {
      return {
        ...base,
        people: [
          { pos: "left", kind: "manager", opts: { ...mBase, expression: "normal" } },
          { pos: "right", kind: "hero", player: heroForTeam, opts: { condition: 3, injured: false } },
        ],
      };
    }
    const isSad = art.actor === "managerSad";
    return {
      ...base,
      people: [
        { pos: "left", kind: "manager", opts: { ...mBase, expression: isSad ? "serious" : "smile" } },
        { pos: "right", kind: "hero", player: heroForTeam, opts: { condition: isSad ? 1 : 3, injured: false } },
      ],
    };
  }

  if (sceneId === "tabloidCover") {
    return {
      ...base,
      people: [{ kind: "tabloid", opts: { seed: `scandal-${issue.year ?? 1}-${issue.week ?? 0}`, expression: "smile" } }],
    };
  }

  if (sceneId === "officeRoom") {
    const pres = presidentOf(teamId);
    return {
      ...base,
      people: [
        { pos: "left", kind: "president", opts: { seed: pres.seed, teamId } },
        { pos: "right", pose: { poseId: art.poseId || "suit", hero: heroForTeam, teamId, expression: art.expr || "normal", injured: false } },
      ],
    };
  }

  if (sceneId === "chapel") {
    const spouse = heroForTeam.life?.spouse || heroForTeam.life?.partner;
    const heroPose = {
      poseId: art.poseId || "wedding",
      hero: heroForTeam,
      teamId,
      expression: art.expr || "smile",
      injured: false,
      pos: spouse ? "left" : "center",
    };
    return {
      ...base,
      pose: spouse
        ? [
            heroPose,
            { poseId: "wedding", partner: spouse, kind: heroForTeam.life?.spouse ? "spouse" : "partner", teamId, expression: "smile", pos: "right" },
          ]
        : heroPose,
    };
  }

  if (sceneId === "retireCeremony") {
    return {
      ...base,
      variant: art.variant || (heroForTeam.role === "p" ? "pitcher" : "batter"),
      pose: { poseId: art.poseId || "retire", hero: heroForTeam, teamId, expression: art.expr || "smile", injured: false, pos: "center" },
    };
  }

  if (sceneId === "allStar") {
    if (art.actor === "heroMascotWave") {
      return {
        ...base,
        people: [
          { kind: "hero", player: heroForTeam, opts: { condition: 4, injured: false } },
          { kind: "mascot", opts: { teamId, pose: "wave", seed: `${seed}-mascot`, cfg } },
        ],
      };
    }
    if (art.poseId) {
      return {
        ...base,
        pose: { poseId: art.poseId, hero: heroForTeam, teamId, expression: art.expr || "smile", injured: isInjured, pos: "center" },
      };
    }
    return {
      ...base,
      people: [{ kind: "hero", player: heroForTeam, opts: { condition: 4, injured: false } }],
    };
  }

  if (sceneId === "farmField") {
    if (art.poseId) {
      return {
        ...base,
        pose: { poseId: art.poseId, hero: heroForTeam, teamId, expression: art.expr || "normal", injured: isInjured, pos: "center" },
      };
    }
    return {
      ...base,
      people: [{ kind: "hero", player: heroForTeam, opts: { condition: art.expr === "sad" ? 1 : 2, injured: false } }],
    };
  }

  if (sceneId === "fanDay") {
    return {
      ...base,
      people: [
        { kind: "hero", player: heroForTeam, opts: { condition: 4, injured: false } },
        { kind: "mascot", opts: { teamId, pose: "cheer", seed: `${seed}-mascot`, cfg } },
      ],
    };
  }

  if (sceneId === "baseballClinic") {
    return {
      ...base,
      people: [
        { pos: "left", kind: "hero", player: heroForTeam, opts: { condition: 3, injured: false } },
        { pos: "right", kind: "child", opts: { seed: `${seed}-kid`, stage: "elementary", expression: "smile" } },
      ],
    };
  }

  if (sceneId === "nursery") {
    const people = spouseScenePeople(heroForTeam, true);
    if (!people.length) people.push({ kind: "hero", player: heroForTeam, opts: { wearCap: false, condition: 3, injured: false } });
    return { ...base, people };
  }

  if (art.poseId) {
    return {
      ...base,
      pose: { poseId: art.poseId, hero: heroForTeam, teamId, expression: art.expr || "normal", injured: isInjured, pos: "center" },
    };
  }
  return {
    ...base,
    people: [{ kind: "hero", player: heroForTeam, opts: { condition: art.expr === "sad" ? 1 : 3, injured: false } }],
  };
}

/** 新聞1面の挿絵（DOM があれば要素、Node 等や asString: true なら HTML 文字列、art なしなら null） */
export function paperArtView(issue, hero, opts = {}) {
  const sceneOpts = paperArtSceneOpts(issue, hero, opts);
  if (!sceneOpts) return null;
  return sceneView(opts.asString ? { ...sceneOpts, asString: true } : sceneOpts);
}
