// 球団のイベント（T-058）：お誘いの抽選・参加/辞退の結果・ドラフト再会。DOM 不使用・G.rng 非消費
import { CONFIG, weeksPerYear, teamName } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";
import { teamPlayers } from "../league/season.js";
import { randomName } from "../league/names.js";
import { familyName } from "../names.js";
import { addFans, addImage, fansText } from "./life.js";
import { addExp, addShard } from "./upgrade.js";
import { ensureOuting, cityPrefId, getPrefConfig } from "./outing.js";
import { addAlbum } from "./album.js";
import { teamEventIssue } from "../newspaper.js";

const EVENT_IDS = [
  "fanDay",
  "autograph",
  "youthClinic",
  "hospitalVisit",
  "anniversary",
  "firstPitch",
  "localFestival",
];

function emptyCounts() {
  const out = {};
  for (const id of EVENT_IDS) out[id] = 0;
  return out;
}

/** p.life.teamEvents を保証して返す（古いセーブ互換・rng 非消費） */
export function ensureTeamEvents(p) {
  if (!p || !p.life) return null;
  const raw = p.life.teamEvents;
  if (!raw || typeof raw !== "object") {
    p.life.teamEvents = {
      pending: null,
      counts: emptyCounts(),
      declines: 0,
      yearLog: { year: 0, counts: {}, lastWeek: {}, lastMonth: {} },
      anniversaryActive: null,
      prospects: [],
    };
    return p.life.teamEvents;
  }
  if (!raw.counts || typeof raw.counts !== "object") raw.counts = emptyCounts();
  for (const id of EVENT_IDS) {
    if (!Number.isFinite(raw.counts[id])) raw.counts[id] = 0;
  }
  if (!Number.isFinite(raw.declines)) raw.declines = 0;
  if (raw.pending === undefined) raw.pending = null;
  if (!raw.yearLog || typeof raw.yearLog !== "object") {
    raw.yearLog = { year: 0, counts: {}, lastWeek: {}, lastMonth: {} };
  } else {
    if (!Number.isFinite(raw.yearLog.year)) raw.yearLog.year = 0;
    if (!raw.yearLog.counts || typeof raw.yearLog.counts !== "object") raw.yearLog.counts = {};
    if (!raw.yearLog.lastWeek || typeof raw.yearLog.lastWeek !== "object") raw.yearLog.lastWeek = {};
    if (!raw.yearLog.lastMonth || typeof raw.yearLog.lastMonth !== "object") raw.yearLog.lastMonth = {};
  }
  if (raw.anniversaryActive === undefined) raw.anniversaryActive = null;
  if (!Array.isArray(raw.prospects)) raw.prospects = [];
  return raw;
}

/** 返事待ちの球団イベントお誘い（なければ null） */
export function pendingTeamEvent(p) {
  return p?.life?.teamEvents?.pending || null;
}

/** 球団の創設からの年数（1年目基準＋経過年数） */
export function teamAnniversaryYears(teamId, year = 1, cfg = CONFIG) {
  const list = cfg?.teamEvents?.anniversary?.teamBaseYears || CONFIG.teamEvents.anniversary.teamBaseYears;
  const idx = Math.abs(Number(teamId) || 0) % list.length;
  const base = list[idx] ?? 50;
  return base + Math.max(0, (Number(year) || 1) - 1);
}

/** 10年ごとの周年記念年かどうか */
export function isAnniversaryYear(teamId, year = 1, cfg = CONFIG) {
  const y = teamAnniversaryYears(teamId, year, cfg);
  return y > 0 && y % 10 === 0;
}

function eventDef(id, cfg = CONFIG) {
  const list = cfg?.teamEvents?.list || CONFIG.teamEvents.list;
  return list.find((x) => x.id === id) || null;
}

function statusIndex(statusId, cfg = CONFIG) {
  const list = cfg?.statuses || CONFIG.statuses;
  return list.findIndex((s) => s.id === statusId);
}

/** その週に指定イベントの条件を満たしているか */
export function canInviteTeamEvent(G, def, info, cfg = CONFIG) {
  if (!G || !G.L || !def || !info?.phase) return false;
  const p = G.L.players?.[G.heroId];
  if (!p || !p.life) return false;
  if (p.life.injury || p.injured) return false;
  if (G.week >= weeksPerYear(cfg) - 1) return false;

  const phId = info.phase.id;
  if (!Array.isArray(def.phases) || !def.phases.includes(phId)) return false;
  if (def.weekInPhase != null && info.weekInPhase !== def.weekInPhase) return false;
  if (phId === "offseason" && def.offseasonMinWeekInPhase != null && info.weekInPhase < def.offseasonMinWeekInPhase) return false;
  if (phId === "seasonFirst" && def.seasonFirstMinWeekInPhase != null && info.weekInPhase < def.seasonFirstMinWeekInPhase) return false;
  if (phId === "seasonSecond" && def.seasonSecondMaxWeekInPhase != null && info.weekInPhase > def.seasonSecondMaxWeekInPhase) return false;

  if (def.activeOnly && p.level !== "active") return false;
  if (def.minStatus) {
    const need = statusIndex(def.minStatus, cfg);
    const cur = statusIndex(p.life.status, cfg);
    if (cur < 0 || cur < need) return false;
  }
  if (def.anniversaryOnly && !isAnniversaryYear(p.teamId, G.L.year, cfg)) return false;

  const te = ensureTeamEvents(p);
  const yr = G.L.year;
  const yLog = te.yearLog && te.yearLog.year === yr
    ? te.yearLog
    : { year: yr, counts: {}, lastWeek: {}, lastMonth: {} };

  if (def.maxPerYear != null && (yLog.counts[def.id] || 0) >= def.maxPerYear) return false;
  if (def.oncePerMonth && yLog.lastMonth[def.id] === info.month) return false;
  if (def.cooldownWeeks != null && yLog.lastWeek[def.id] != null && (G.week - yLog.lastWeek[def.id]) < def.cooldownWeeks) return false;

  return true;
}

function pickFanDayMates(G, rng, count = 2) {
  const p = G.L.players[G.heroId];
  const pool = teamPlayers(G.L, p.teamId).filter((x) => x && !x.hero && !x.injured);
  const mentorId = p.life?.mentor?.id;
  const nonMentors = pool.filter((x) => x.id !== mentorId && x.level === "active");
  const fallback = pool.filter((x) => x.id !== mentorId);
  const src = nonMentors.length >= count ? nonMentors : (fallback.length >= count ? fallback : pool);
  return rng.shuffle(src).slice(0, count).map((m) => ({ id: m.id, name: m.name }));
}

function buildInvitation(G, def, info, rng, cfg) {
  const p = G.L.players[G.heroId];
  const base = {
    id: def.id,
    title: def.name,
    year: G.L.year,
    week: G.week,
    month: info.month,
    teamId: p.teamId,
  };

  if (def.id === "fanDay") {
    const tName = teamName(p.teamId, cfg);
    return {
      ...base,
      title: "ファン感謝デー",
      desc: `${tName}のファン感謝デー！ どの出し物でファンとふれあうか選ぼう。`,
      mates: pickFanDayMates(G, rng, def.mateCount || 2),
      shows: (cfg.teamEvents?.fanDayShows || CONFIG.teamEvents.fanDayShows).map((s) => ({ ...s })),
    };
  }
  if (def.id === "autograph") {
    return {
      ...base,
      title: "球団主催のサイン会",
      desc: "球場前の特設会場でサイン会の案内が来た。ファンが増えるチャンスだ。",
    };
  }
  if (def.id === "youthClinic") {
    return {
      ...base,
      title: "地域の少年野球教室",
      desc: "地元の子どもたちに向けた野球教室のお誘い。基本を伝えることで心も磨かれる。",
    };
  }
  if (def.id === "hospitalVisit") {
    const hasDonation = Boolean(p.life.giving && (p.life.giving.donated > 0 || p.life.giving.total > 0));
    return {
      ...base,
      title: "病院・施設の訪問",
      desc: hasDonation
        ? "地域の病院・施設への訪問。今年の寄付とあわせて、道具や絵本を直接届けられる。"
        : "地域の病院や施設を訪問し、応援してくれている人たちに元気を届けよう。",
      hasDonation,
    };
  }
  if (def.id === "anniversary") {
    const annivYears = teamAnniversaryYears(p.teamId, G.L.year, cfg);
    return {
      ...base,
      title: `球団創設${annivYears}周年記念試合`,
      desc: `${annivYears}周年を祝う記念ユニフォームの特別試合。注目度が高く、活躍すれば大きく取り上げられる。`,
      annivYears,
    };
  }
  if (def.id === "firstPitch") {
    const guests = cfg.teamEvents?.guests || CONFIG.teamEvents.guests;
    const guest = rng.pick(guests);
    const heroRole = (p.role === "p" || p.pos === "捕手") ? "catcher" : "batter";
    const roleLabel = heroRole === "catcher" ? "捕手役" : "打席に立つ役";
    return {
      ...base,
      title: "始球式の相手役",
      desc: `試合前の始球式に${guest.title}・${guest.name}さんが登場。${roleLabel}として盛り上げよう。`,
      guest: {
        id: guest.id,
        kind: guest.kind,
        name: guest.name,
        title: guest.title,
        variant: guest.variant || null,
        gender: guest.gender || "male",
        seed: guest.seed,
        lines: guest.lines,
      },
      heroRole,
    };
  }
  if (def.id === "localFestival") {
    const prefId = cityPrefId(p.teamId, cfg);
    const pref = getPrefConfig(prefId, cfg);
    const cleared = Array.isArray(p.life.gourmetCleared) ? p.life.gourmetCleared : [];
    const gList = Array.isArray(pref?.gourmet) ? pref.gourmet : [];
    const unCleared = gList.find((g) => g && !cleared.includes(g.id));
    const gourmet = unCleared || gList[0] || null;
    return {
      ...base,
      title: `${pref?.name || "地元"}の商店街のお祭り`,
      desc: gourmet
        ? `本拠地・${pref.name}の商店街からお祭りの誘いが来た。名物「${gourmet.name}」も味わえそうだ。`
        : `本拠地・${pref?.name || "地元"}の商店街のお祭りに招かれた。`,
      prefId,
      prefName: pref?.name || "地元",
      gourmet: gourmet ? { id: gourmet.id, name: gourmet.name } : null,
      alreadyCleared: !unCleared && !!gourmet,
    };
  }
  return base;
}

/**
 * 今週の球団イベントお誘いを抽選する（最大1件、G.rng 非消費）
 * @returns {object|null} お誘いオブジェクト
 */
export function rollTeamEvent(G, info, cfg = CONFIG) {
  if (!G || !G.L || !info?.phase) return null;
  const p = G.L.players?.[G.heroId];
  if (!p || !p.life) return null;
  const te = ensureTeamEvents(p);
  if (te.pending) return null;
  if (p.life.injury || p.injured) return null;
  if (G.week >= weeksPerYear(cfg) - 1) return null;

  if (te.yearLog.year !== G.L.year) {
    te.yearLog = { year: G.L.year, counts: {}, lastWeek: {}, lastMonth: {} };
  }

  const rng = Rng.fromSeed(`${G.seed || "te"}-teamEvent-roll-${G.L.year}-${G.week}`);
  const list = cfg.teamEvents?.list || CONFIG.teamEvents.list;

  // ファン感謝デー・周年記念試合などの確定系を先に判定
  const ordered = [
    ...list.filter((d) => d.id === "fanDay" || d.id === "anniversary"),
    ...list.filter((d) => d.id !== "fanDay" && d.id !== "anniversary"),
  ];

  let pickedDef = null;
  for (const def of ordered) {
    if (!canInviteTeamEvent(G, def, info, cfg)) continue;
    if (rng.chance(def.chance ?? 0)) {
      pickedDef = def;
      break;
    }
  }
  if (!pickedDef) return null;

  const inv = buildInvitation(G, pickedDef, info, rng, cfg);
  te.pending = inv;
  te.yearLog.counts[pickedDef.id] = (te.yearLog.counts[pickedDef.id] || 0) + 1;
  te.yearLog.lastWeek[pickedDef.id] = G.week;
  te.yearLog.lastMonth[pickedDef.id] = info.month;
  return inv;
}

function fanMilestoneNews(ms) {
  return (ms || []).map((x) => ({ type: "fans", text: `ファンが${fansText(x)}を超えた！` }));
}

function raiseMateAffinity(p, mateId, gain, cfg) {
  if (!p?.life || mateId == null) return;
  if (p.life.mentor && p.life.mentor.id === mateId) {
    const max = cfg?.events?.mentor?.full ?? CONFIG.events.mentor.full;
    p.life.mentor.affinity = clamp((p.life.mentor.affinity || 0) + gain, 0, max);
    return;
  }
  if (!p.life.mates || typeof p.life.mates !== "object") p.life.mates = {};
  const max = cfg?.practice?.mates?.affinityMax ?? CONFIG.practice.mates.affinityMax;
  p.life.mates[mateId] = clamp((p.life.mates[mateId] || 0) + gain, 0, max);
}

/**
 * 球団のお誘いに返事をする（行動は消費しない・G.rng 非消費）
 * @param {object} decision { attend: boolean, showId?: "talent"|"match"|"talk" }
 */
export function answerTeamEvent(G, decision = {}, cfg = CONFIG) {
  if (!G || !G.L) throw new Error("ゲーム状態がありません");
  const p = G.L.players?.[G.heroId];
  if (!p || !p.life) throw new Error("選手データがありません");
  const te = ensureTeamEvents(p);
  const inv = te.pending;
  if (!inv) throw new Error("返事待ちの球団イベントがありません");

  const def = eventDef(inv.id, cfg);
  if (!def) throw new Error(`未知のイベント: ${inv.id}`);

  te.pending = null;
  const attend = Boolean(decision.attend);
  const rng = Rng.fromSeed(
    `${G.seed || "te"}-teamEvent-res-${G.L.year}-${inv.week}-${inv.id}-${attend ? (decision.showId || "yes") : "no"}`
  );

  // ---- 断る ----
  if (!attend) {
    te.declines = (te.declines || 0) + 1;
    const ds = cfg.teamEvents?.declineStreak || CONFIG.teamEvents.declineStreak;
    const penalized = te.declines >= (ds.threshold ?? 2);
    const notes = [];
    const news = [];

    if (penalized) {
      const fansBefore = p.life.fans || 0;
      if (ds.fans) addFans(p, ds.fans, cfg);
      const fansDiff = (p.life.fans || 0) - fansBefore;
      if (ds.image) addImage(p, ds.image, cfg);
      if (ds.trust) p.life.trust = clamp((p.life.trust || 0) + ds.trust, 0, 100);
      notes.push(`断り続けたことで球団内の印象が少し下がった（ファン ${fansDiff}・イメージ ${ds.image}・信頼 ${ds.trust}）`);
      news.push({
        type: "teamEvent",
        eventId: inv.id,
        attended: false,
        text: `${inv.title}の誘いを断った（続けて断り、球団やファンの印象が少し下がった）`,
      });
    } else {
      notes.push("今回は休むことにした（特別な変化はなし）");
      news.push({
        type: "teamEvent",
        eventId: inv.id,
        attended: false,
        text: `${inv.title}の誘いは今回は見送った`,
      });
    }

    return {
      id: inv.id,
      title: inv.title,
      attended: false,
      declinedStreak: te.declines,
      penalized,
      message: notes.join("\n"),
      notes,
      news,
      issue: null,
      album: null,
    };
  }

  // ---- 出る ----
  te.declines = 0;
  te.counts[inv.id] = (te.counts[inv.id] || 0) + 1;

  const notes = [];
  const news = [];
  let great = false;
  let show = null;
  let prospect = null;
  let gourmetCleared = null;
  let gourmetAllCleared = false;
  let dialogue = null;
  let issue = null;
  let album = null;

  const fatigueGain = def.fatigue || 0;
  if (fatigueGain) {
    p.life.fatigue = clamp((p.life.fatigue || 0) + fatigueGain, 0, 100);
  }

  const fansBefore = p.life.fans || 0;
  const fanMilestones = [];

  if (inv.id === "fanDay") {
    const shows = inv.shows || cfg.teamEvents?.fanDayShows || CONFIG.teamEvents.fanDayShows;
    show = shows.find((s) => s.id === decision.showId) || shows.find((s) => s.id === "talk") || shows[0];
    great = rng.chance(def.greatChance ?? 0.3);
    const fansAdd = great ? def.greatFans : def.fans;
    const imgAdd = great ? def.greatImage : def.image;
    const affAdd = great ? def.greatMateAffinity : def.mateAffinity;

    fanMilestones.push(...addFans(p, fansAdd, cfg));
    addImage(p, imgAdd, cfg);
    if (def.motivation) {
      p.life.motivation = clamp((p.life.motivation || 0) + def.motivation, cfg.motivation.min, cfg.motivation.max);
    }
    for (const m of inv.mates || []) {
      raiseMateAffinity(p, m.id, affAdd, cfg);
    }
    const nm = familyName(p.name);
    const mateText = (inv.mates || []).length
      ? `${(inv.mates || []).map((m) => m.name).join("・")}との仲も深まった（親密度+${affAdd}）`
      : "ファンと笑顔でふれあった";

    if (great) {
      notes.push(`「${show.name}」が大ウケ！ 会場中が大喝采に包まれた`);
      album = addAlbum(p, {
        year: inv.year,
        age: p.age,
        week: inv.week,
        kind: "fanDayGreat",
        title: `${nm}、ファン感謝デーで大喝采！`,
        text: `「${show.name}」が大成功。満員のスタンドと一体になってオフのひとときを楽しんだ。`,
      }, cfg);
    } else {
      notes.push(`「${show.name}」でファンを喜ばせた`);
    }
    notes.push(mateText);

    issue = teamEventIssue(G, {
      kind: "fanDay",
      show,
      great,
      mates: inv.mates || [],
      week: inv.week,
    }, cfg);

    news.push({
      type: "teamEvent",
      eventId: "fanDay",
      attended: true,
      great,
      text: `${inv.title}（${show.name}）に参加${great ? "し、大好評だった" : "した"}！`,
    });
  } else if (inv.id === "autograph") {
    fanMilestones.push(...addFans(p, def.fans, cfg));
    if (def.image) addImage(p, def.image, cfg);
    notes.push("ひとりひとりにサインを手渡し、応援の声を力に変えた");
    news.push({
      type: "teamEvent",
      eventId: "autograph",
      attended: true,
      text: `${inv.title}に参加し、ファンと交流した`,
    });
  } else if (inv.id === "youthClinic") {
    if (def.image) addImage(p, def.image, cfg);
    if (def.fans) fanMilestones.push(...addFans(p, def.fans, cfg));
    const gained = def.exp ? addExp(p, def.exp, 1, cfg) : {};
    const expStr = gained.mnt ? `心+${Math.round(gained.mnt)}` : "";
    notes.push(`子どもたちと白球を追いかけ、野球の楽しさを伝えた${expStr ? `（${expStr}）` : ""}`);

    if (rng.chance(def.prospectChance ?? 0.35)) {
      const gender = rng.chance(0.5) ? "male" : "female";
      const childName = randomName(rng, gender);
      const posPool = [...(cfg.positions || CONFIG.positions), "投手"];
      const childPos = rng.pick(posPool);
      const delay = cfg.teamEvents?.prospectDraftDelay || [4, 7];
      const draftYear = inv.year + rng.int(delay[0], delay[1]);
      prospect = { name: childName, pos: childPos, metYear: inv.year, draftYear, reported: false };
      te.prospects.push(prospect);
      const maxKeep = cfg.teamEvents?.prospectMaxKeep ?? 10;
      if (te.prospects.length > maxKeep) {
        const repIdx = te.prospects.findIndex((x) => x.reported);
        te.prospects.splice(repIdx >= 0 ? repIdx : 0, 1);
      }
      notes.push(`ひときわ目を輝かせる少年少女「${childName}」（${childPos}志望）と約束を交わした`);
    }
    news.push({
      type: "teamEvent",
      eventId: "youthClinic",
      attended: true,
      text: prospect
        ? `${inv.title}で子どもたちに指導し、光る素質を持つ「${prospect.name}」と知り合った`
        : `${inv.title}で地元の子どもたちに野球を教えた`,
    });
  } else if (inv.id === "hospitalVisit") {
    if (def.image) addImage(p, def.image, cfg);
    if (def.fans) fanMilestones.push(...addFans(p, def.fans, cfg));
    if (inv.hasDonation && def.donateSynergy) {
      addImage(p, def.donateSynergy.image || 0, cfg);
      if (def.donateSynergy.fans) fanMilestones.push(...addFans(p, def.donateSynergy.fans, cfg));
      if (def.donateSynergy.motivation) {
        p.life.motivation = clamp((p.life.motivation || 0) + def.donateSynergy.motivation, cfg.motivation.min, cfg.motivation.max);
      }
      notes.push("今年の寄付とあわせて道具や絵本を手渡し、たくさんの笑顔に出会えた");
    } else {
      notes.push("病室や施設をまわり、サイン入りグッズと元気を届けた");
    }
    news.push({
      type: "teamEvent",
      eventId: "hospitalVisit",
      attended: true,
      hasDonation: !!inv.hasDonation,
      text: inv.hasDonation
        ? `${inv.title}に参加し、寄付の贈り物も直接届けた`
        : `${inv.title}に参加し、温かい交流の時間を過ごした`,
    });
  } else if (inv.id === "anniversary") {
    if (def.fans) fanMilestones.push(...addFans(p, def.fans, cfg));
    if (def.image) addImage(p, def.image, cfg);
    if (def.motivation) {
      p.life.motivation = clamp((p.life.motivation || 0) + def.motivation, cfg.motivation.min, cfg.motivation.max);
    }
    te.anniversaryActive = {
      year: inv.year,
      years: inv.annivYears || teamAnniversaryYears(p.teamId, inv.year, cfg),
      teamId: p.teamId,
      used: false,
    };
    notes.push(`記念ユニフォームに袖を通し、創設${te.anniversaryActive.years}周年の特別試合へ臨むことになった`);
    news.push({
      type: "teamEvent",
      eventId: "anniversary",
      attended: true,
      text: `来週の公式戦は${inv.title}！ 注目の一戦に全力で挑む`,
    });
  } else if (inv.id === "firstPitch") {
    if (def.fans) fanMilestones.push(...addFans(p, def.fans, cfg));
    if (def.image) addImage(p, def.image, cfg);
    if (def.motivation) {
      p.life.motivation = clamp((p.life.motivation || 0) + def.motivation, cfg.motivation.min, cfg.motivation.max);
    }
    const guest = inv.guest || { name: "駒井 はるか", title: "俳優", lines: {} };
    const roleKey = inv.heroRole === "catcher" ? "catcher" : "batter";
    const lines = guest.lines?.[roleKey] || [
      "今日は始球式にお招きいただき嬉しいです！ 思い切っていきます！",
      "球場がすごく盛り上がりましたね！ 応援しています！",
    ];
    const heroReply = roleKey === "catcher"
      ? "「思い切り投げてください、しっかり受け止めます！」"
      : "「フルスイングで雰囲気を盛り上げますよ！」";
    dialogue = [
      { speaker: `${guest.title}・${guest.name}`, text: lines[0] },
      { speaker: p.name, text: heroReply },
      { speaker: `${guest.title}・${guest.name}`, text: lines[1] || lines[0] },
    ];
    notes.push(`${guest.title}・${guest.name}さんとの始球式でスタンドが大きく沸いた`);
    news.push({
      type: "teamEvent",
      eventId: "firstPitch",
      attended: true,
      text: `始球式で${guest.title}・${guest.name}さんの${roleKey === "catcher" ? "捕手役" : "打席役"}を務めた`,
    });
  } else if (inv.id === "localFestival") {
    ensureOuting(p);
    if (def.fans) fanMilestones.push(...addFans(p, def.fans, cfg));
    if (def.image) addImage(p, def.image, cfg);

    let shards = def.townShards ?? 1;
    const gourmet = inv.gourmet;
    if (gourmet && !p.life.gourmetCleared.includes(gourmet.id)) {
      p.life.gourmetCleared.push(gourmet.id);
      gourmetCleared = gourmet;
      notes.push(`商店街の屋台で名物「${gourmet.name}」を満喫！（ご当地メシ制覇に追加）`);
      const prefList = cfg.outing?.prefectures || [];
      const baseIds = prefList.map((pr) => pr.gourmet?.[0]?.id).filter(Boolean);
      if (baseIds.length > 0 && baseIds.every((id) => p.life.gourmetCleared.includes(id)) && !p.life.gourmetAllAwarded) {
        p.life.gourmetAllAwarded = true;
        gourmetAllCleared = true;
        addShard(p, "town", "l", 2);
        notes.push(`全${prefList.length}エリアの定番メシを制覇！ 街のかけら（大）×2を獲得`);
      }
    } else {
      shards += def.extraTownShardsIfCleared ?? 1;
      notes.push(`${inv.prefName}の商店街の人たちと温かくふれあった`);
    }
    addShard(p, "town", "s", shards);
    notes.push(`街のかけら（小）×${shards}を手に入れた`);
    news.push({
      type: "teamEvent",
      eventId: "localFestival",
      attended: true,
      text: gourmetCleared
        ? `${inv.title}に参加し、ご当地メシ「${gourmetCleared.name}」を味わった`
        : `${inv.title}に参加し、地元の人たちと交流した`,
    });
  }

  const fansDelta = (p.life.fans || 0) - fansBefore;
  if (fansDelta > 0) notes.push(`ファン +${fansDelta.toLocaleString("ja-JP")}人`);
  if (fatigueGain > 0) notes.push(`疲労 +${fatigueGain}`);
  news.push(...fanMilestoneNews(fanMilestones));

  return {
    id: inv.id,
    title: inv.title,
    attended: true,
    great,
    show,
    prospect,
    hasDonation: !!inv.hasDonation,
    gourmetCleared,
    gourmetAllCleared,
    dialogue,
    fansDelta,
    fatigueGain,
    message: notes.join("\n"),
    notes,
    news,
    issue,
    album,
  };
}

/** おまかせ（まとめて進める）用：疲労が高くなければ「出る」、高ければ「断る」 */
export function autoAnswerTeamEvent(G, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  const inv = pendingTeamEvent(p);
  if (!inv) return null;
  const maxF = cfg.teamEvents?.autoAttendMaxFatigue ?? 65;
  const attend = (p.life.fatigue || 0) <= maxF;
  let showId = null;
  if (attend && inv.id === "fanDay") {
    const shows = inv.shows || cfg.teamEvents?.fanDayShows || CONFIG.teamEvents.fanDayShows;
    const rng = Rng.fromSeed(`${G.seed || "te"}-teamEvent-auto-${G.L.year}-${inv.week}`);
    showId = rng.pick(shows).id;
  }
  return answerTeamEvent(G, { attend, showId }, cfg);
}

/** 返事をしないまま週を越したらお誘いを流す（ペナルティなし） */
export function expireTeamEventPending(p) {
  if (!p?.life?.teamEvents?.pending) return [];
  p.life.teamEvents.pending = null;
  return [];
}

/** オフ開始時に、かつて少年野球教室で知り合った子のドラフト指名を新聞に載せる */
export function checkTeamEventProspects(G, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  if (!p || !p.life) return [];
  const te = ensureTeamEvents(p);
  const year = G.L?.year || 1;
  const news = [];
  for (const pr of te.prospects) {
    if (!pr || pr.reported || year < pr.draftYear) continue;
    pr.reported = true;
    teamEventIssue(G, { kind: "prospectDraft", prospect: pr, week: G.week }, cfg);
    news.push({
      type: "teamEvent",
      eventId: "prospectDraft",
      text: `かつて野球教室で出会った${pr.name}（${pr.pos}）がドラフトで指名された！`,
    });
  }
  return news;
}
