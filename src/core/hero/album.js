// 思い出のアルバム（T-056）：記録・上限管理・最大24枚選択・旧セーブ補完・殿堂要約（DOM不使用・乱数不使用）
import { CONFIG } from "../config.js";
import { familyName } from "../names.js";
import { addStats, blankBatting, blankPitching } from "../league/stats.js";

const ONCE_KINDS = new Set([
  "draft",
  "firstActive",
  "firstHit",
  "firstWin",
  "firstHr",
  "firstTitle",
  "twoWay",
]);

/** p.life.album を配列として保証する */
export function ensureAlbum(p) {
  if (!p?.life) return null;
  if (!Array.isArray(p.life.album)) p.life.album = [];
  return p.life.album;
}

/** 通算節目ラベルに応じた重みを返す */
export function milestoneWeight(label, cfg = CONFIG) {
  const base = cfg?.album?.weights?.milestone ?? 86;
  const s = String(label || "");
  if (/2000安打|2500安打|3000安打|500本塁打|600本塁打|700本塁打|800本塁打|200勝|250セーブ|300セーブ/.test(s)) {
    return base + 8;
  }
  if (/1000安打|1500安打|200本塁打|300本塁打|400本塁打|100勝|150勝|1000奪三振|1500奪三振|2000奪三振|200セーブ/.test(s)) {
    return base + 4;
  }
  return base;
}

function defaultWeightFor(kind, cfg = CONFIG) {
  return cfg?.album?.weights?.[kind] ?? 60;
}

function trimAlbum(list, cfg = CONFIG) {
  const max = cfg?.album?.maxEntries ?? 80;
  const keepTop = cfg?.album?.keepTopCount ?? 5;
  while (list.length > max) {
    const protectedIdx = new Set();
    const ranked = [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e) continue;
      if (e.kind === "draft") protectedIdx.add(i);
      else ranked.push({ i, weight: Number(e.weight) || 0, year: Number(e.year) || 0, week: Number(e.week) || 0 });
    }
    ranked.sort((a, b) => (b.weight - a.weight) || (b.year - a.year) || (b.week - a.week) || (a.i - b.i));
    for (let k = 0; k < Math.min(keepTop, ranked.length); k++) {
      protectedIdx.add(ranked[k].i);
    }

    let dropIdx = -1;
    let dropScore = null;
    for (let i = 0; i < list.length; i++) {
      if (protectedIdx.has(i)) continue;
      const e = list[i] || {};
      const cand = { weight: Number(e.weight) || 0, year: Number(e.year) || 0, week: Number(e.week) || 0, i };
      if (
        !dropScore ||
        cand.weight < dropScore.weight ||
        (cand.weight === dropScore.weight && (
          cand.year < dropScore.year ||
          (cand.year === dropScore.year && (cand.week < dropScore.week || (cand.week === dropScore.week && cand.i < dropScore.i)))
        ))
      ) {
        dropIdx = i;
        dropScore = cand;
      }
    }
    if (dropIdx < 0) dropIdx = list.length - 1;
    list.splice(dropIdx, 1);
  }
}

/**
 * 思い出の1件を追加する。上限超過時は weight が小さく古いものから消す（入団と上位は残す）
 * @returns {object|null} 追加されたエントリ、または重複等でスキップ時 null
 */
export function addAlbum(p, entry, cfg = CONFIG) {
  if (!p?.life || !entry || !entry.kind) return null;
  const list = ensureAlbum(p);
  const kind = String(entry.kind);
  const year = Number.isFinite(entry.year) ? entry.year : 1;
  const age = Number.isFinite(entry.age) ? entry.age : (p.age ?? 18);
  const week = Number.isFinite(entry.week) ? entry.week : 0;
  const title = String(entry.title || "").trim();
  const text = String(entry.text || "").trim();
  if (!title) return null;

  if (ONCE_KINDS.has(kind) && list.some((x) => x && x.kind === kind)) {
    return null;
  }
  if (kind === "childCharm") {
    if (list.some((x) => x && x.kind === kind && x.title === title && x.text === text)) return null;
  } else if (list.some((x) => x && x.year === year && x.kind === kind && x.title === title)) {
    return null;
  }

  const weight = Number.isFinite(entry.weight) ? entry.weight : defaultWeightFor(kind, cfg);
  const item = {
    year,
    age,
    week,
    kind,
    title,
    text,
    ...(entry.scene ? { scene: entry.scene } : {}),
    weight,
  };
  list.push(item);
  trimAlbum(list, cfg);
  return item;
}

/**
 * 記録されたアルバムから、同じ年が偏らないよう最大 n 枚を選んで年の順に並べる
 */
export function pickAlbumPages(pOrList, n = CONFIG.album?.maxPages ?? 24, cfg = CONFIG) {
  const raw = Array.isArray(pOrList) ? pOrList : (pOrList?.life?.album || []);
  const limit = Math.max(1, Number(n) || (cfg?.album?.maxPages ?? 24));
  const items = raw.filter(Boolean).map((e, idx) => ({ e, idx }));
  if (items.length <= limit) {
    return items
      .slice()
      .sort((a, b) => (a.e.year - b.e.year) || ((a.e.week || 0) - (b.e.week || 0)) || (a.idx - b.idx))
      .map((x) => x.e);
  }

  const penalty = cfg?.album?.yearPenalty ?? 12;
  const byYear = new Map();
  for (const item of items) {
    const y = item.e.year ?? 0;
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(item);
  }

  const scored = [];
  for (const group of byYear.values()) {
    group.sort((a, b) => ((b.e.weight || 0) - (a.e.weight || 0)) || ((a.e.week || 0) - (b.e.week || 0)) || (a.idx - b.idx));
    group.forEach((item, rankInYear) => {
      const baseW = Number(item.e.weight) || 0;
      const isDraft = item.e.kind === "draft";
      const eff = isDraft ? 100000 + baseW : baseW - rankInYear * penalty;
      scored.push({ ...item, eff, baseW });
    });
  }

  scored.sort((a, b) => (b.eff - a.eff) || (b.baseW - a.baseW) || ((a.e.year || 0) - (b.e.year || 0)) || ((a.e.week || 0) - (b.e.week || 0)) || (a.idx - b.idx));
  const picked = scored.slice(0, limit);
  picked.sort((a, b) => ((a.e.year || 0) - (b.e.year || 0)) || ((a.e.week || 0) - (b.e.week || 0)) || (a.idx - b.idx));
  return picked.map((x) => x.e);
}

/**
 * アルバム1件から sceneView 用の背景指定を返す（合うものがなければ null）
 */
export function sceneForAlbumEntry(entry, cfg = CONFIG) {
  if (!entry) return null;
  if (typeof entry.scene === "string" && entry.scene) {
    const [id, variant] = entry.scene.split(":");
    const base = cfg?.album?.scenes?.[entry.kind];
    const time = base?.time || (id === "allStar" || id === "intlStadium" ? "night" : "day");
    return variant ? { id, variant, time } : { id, time };
  }
  if (entry.scene && typeof entry.scene === "object" && entry.scene.id) {
    return entry.scene;
  }
  return cfg?.album?.scenes?.[entry.kind] ?? null;
}

function ageAtYear(p, year) {
  const joined = Number.isFinite(p?.joinedYear) ? p.joinedYear : 1;
  const startAge = Number.isFinite(p?.startAge) ? p.startAge : (p?.age ?? 18);
  return Math.max(18, startAge + (year - joined));
}

function teamNickname(teamId, cfg = CONFIG) {
  return cfg?.teams?.[teamId]?.nickname || "球団";
}

function homeSceneVariantLocal(homeId) {
  const map = { mansion: "apartment", luxury: "luxury", house1: "house", house2: "mansion", house3: "estate" };
  return map[homeId];
}

/**
 * 古いセーブの補完：年が分かる記録だけからアルバムを数件作る（年不明は入れない・乱数非消費）
 */
export function backfillAlbum(G, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  if (!p?.life) return [];
  p.life.album = [];
  const L = G.L;
  const nm = familyName(p.name || "主人公");
  const joined = Number.isFinite(p.joinedYear) ? p.joinedYear : 1;
  const startAge = Number.isFinite(p.startAge) ? p.startAge : ageAtYear(p, joined);

  // 1. 入団
  const dcName = cfg?.draftClasses?.find((d) => d.id === p.draftClass)?.name || "ドラフト";
  addAlbum(p, {
    year: joined,
    age: startAge,
    week: 0,
    kind: "draft",
    title: `${nm}、${teamNickname(p.teamId, cfg)}に入団！`,
    text: `${dcName}でプロ入り。背番号${p.number ?? ""}とともに歩み始めた。`,
  }, cfg);

  // 2. タイトル・MVP（年が分かるものだけ）
  const titles = (p.titles || []).filter((t) => t && Number.isFinite(t.year)).slice().sort((a, b) => a.year - b.year);
  const firstNonMvp = titles.find((t) => t.name && t.name !== "MVP");
  if (firstNonMvp) {
    addAlbum(p, {
      year: firstNonMvp.year,
      age: ageAtYear(p, firstNonMvp.year),
      week: 40,
      kind: "firstTitle",
      title: `${nm}、初のタイトル「${firstNonMvp.name}」`,
      text: `${firstNonMvp.year}年目の活躍で${firstNonMvp.name}に輝いた。`,
    }, cfg);
  }
  for (const t of titles) {
    if (t.name === "MVP") {
      addAlbum(p, {
        year: t.year,
        age: ageAtYear(p, t.year),
        week: 40,
        kind: "mvp",
        title: `${nm}、リーグMVP！`,
        text: `${t.year}年目、リーグ最高の栄誉を手にし、名実ともに球界の中心となった。`,
      }, cfg);
    }
  }

  // 3. 日本一（記念リングに年があるとき）
  const ringYear = p.life?.items?.key?.championRing?.year;
  if (Number.isFinite(ringYear)) {
    addAlbum(p, {
      year: ringYear,
      age: ageAtYear(p, ringYear),
      week: 41,
      kind: "japanChamp",
      title: `${teamNickname(p.teamId, cfg)}、日本一！`,
      text: `${ringYear}年目の頂上決戦を制し、仲間と喜びを分かち合った。`,
    }, cfg);
  }

  // 4. 国際大会優勝
  for (const rec of p.life?.intl?.records || []) {
    if (rec && rec.placement === "champion" && Number.isFinite(rec.year)) {
      addAlbum(p, {
        year: rec.year,
        age: ageAtYear(p, rec.year),
        week: 8,
        kind: "intlChamp",
        title: `${nm}、日本代表で世界一！`,
        text: `${rec.year}年目の国際大会で頂点に立ち、金メダルを胸に刻んだ。`,
      }, cfg);
    }
  }

  // 5. リーグ記録更新
  for (const b of p.life?.records?.brokenHistory || []) {
    if (b && Number.isFinite(b.year)) {
      addAlbum(p, {
        year: b.year,
        age: ageAtYear(p, b.year),
        week: 35,
        kind: "recordBreak",
        title: `${nm}、${b.name}のリーグ記録を更新！`,
        text: `${b.year}年目に歴史を塗りかえる一ページを刻んだ。`,
      }, cfg);
    }
  }

  // 6. 年度別成績から分かる通算の節目（今の節目のボールと同じ区切り）
  const pit = p.role === "p";
  const batDefs = cfg?.items?.shelf?.milestones?.f || [
    { key: "h", label: "安打", list: [500, 1000, 1500, 2000, 2500, 3000] },
    { key: "hr", label: "本塁打", list: [100, 200, 300, 400, 500, 600, 700, 800] },
  ];
  const pitDefs = cfg?.items?.shelf?.milestones?.p || [
    { key: "w", label: "勝", list: [50, 100, 150, 200] },
    { key: "so", label: "奪三振", list: [500, 1000, 1500, 2000, 2500, 3000] },
    { key: "sv", label: "セーブ", list: [100, 200, 250, 300] },
  ];
  let cumBat = blankBatting();
  let cumPit = blankPitching();
  const histSorted = (p.history || []).filter((h) => h && Number.isFinite(h.year)).slice().sort((a, b) => a.year - b.year);
  for (const h of histSorted) {
    const batLine = pit ? h.s2 : h.s;
    const pitLine = pit ? h.s : h.s2;
    const age = Number.isFinite(h.age) ? h.age : ageAtYear(p, h.year);
    if (batLine) {
      const nextBat = addStats(structuredClone(cumBat), batLine);
      for (const def of batDefs) {
        const before = cumBat[def.key] || 0;
        const after = nextBat[def.key] || 0;
        for (const m of def.list) {
          if (before < m && after >= m) {
            const label = `通算${m}${def.label}`;
            addAlbum(p, {
              year: h.year,
              age,
              week: 36,
              kind: "milestone",
              title: `${nm}、${label}を達成！`,
              text: `${h.year}年目に${label}の大きな節目に到達した。`,
              weight: milestoneWeight(label, cfg),
            }, cfg);
          }
        }
      }
      cumBat = nextBat;
    }
    if (pitLine) {
      const nextPit = addStats(structuredClone(cumPit), pitLine);
      for (const def of pitDefs) {
        const before = cumPit[def.key] || 0;
        const after = nextPit[def.key] || 0;
        for (const m of def.list) {
          if (before < m && after >= m) {
            const label = `通算${m}${def.label}`;
            addAlbum(p, {
              year: h.year,
              age,
              week: 36,
              kind: "milestone",
              title: `${nm}、${label}を達成！`,
              text: `${h.year}年目に${label}の大きな節目に到達した。`,
              weight: milestoneWeight(label, cfg),
            }, cfg);
          }
        }
      }
      cumPit = nextPit;
    }
  }

  // 7. 結婚（spouse.year があるとき）
  const sp = p.life.spouse;
  if (sp && Number.isFinite(sp.year)) {
    addAlbum(p, {
      year: sp.year,
      age: ageAtYear(p, sp.year),
      week: 44,
      kind: "married",
      title: `${nm}、${sp.name}さんと結婚！`,
      text: `${sp.year}年目に人生の伴侶と新しい家庭を築いた。`,
    }, cfg);
  }

  // 8. 子どもの誕生（c.year があるとき）
  (p.life.children || []).forEach((c, idx) => {
    if (c && Number.isFinite(c.year)) {
      const ord = ["第一子", "第二子", "第三子"][idx] || "子ども";
      addAlbum(p, {
        year: c.year,
        age: ageAtYear(p, c.year),
        week: 45,
        kind: "childBirth",
        title: `${ord}・${c.name}が誕生！`,
        text: `${c.year}年目、新しい家族が増えて親としての決意を新たにした。`,
      }, cfg);
    }
  });

  // 9. 世代交代（mentored.year があるとき）
  const ment = p.life.mentored;
  if (ment && Number.isFinite(ment.year)) {
    addAlbum(p, {
      year: ment.year,
      age: ageAtYear(p, ment.year),
      week: 25,
      kind: "generation",
      title: `${nm}、若手・${ment.name}に技を託す`,
      text: `${ment.year}年目、次の世代へ経験をつないだ。`,
    }, cfg);
  }

  // 10. 手術復帰（surgeryReturnYear があるとき）
  if (Number.isFinite(p.life.surgeryReturnYear)) {
    const sy = p.life.surgeryReturnYear;
    addAlbum(p, {
      year: sy,
      age: ageAtYear(p, sy),
      week: 24,
      kind: "injuryReturn",
      title: `${nm}、手術を乗り越えて復帰！`,
      text: `${sy}年目、長いリハビリをやり抜き再びグラウンドへ戻った。`,
    }, cfg);
  }

  // もし現在一軍で出場中で一軍初出場の記録がなく年が特定できる（1年目など）なら無理に入れない（年が分からないものは入れない方針を守る）
  if (L && Number.isFinite(p.life.homeBoughtYear) && homeSceneVariantLocal(p.life.home)) {
    addAlbum(p, {
      year: p.life.homeBoughtYear,
      age: ageAtYear(p, p.life.homeBoughtYear),
      week: 44,
      kind: "buyHome",
      title: `${nm}、マイホームを購入！`,
      text: "プロとして手に入れた大切な拠点。",
      scene: `house:${homeSceneVariantLocal(p.life.home)}`,
    }, cfg);
  }

  return p.life.album;
}

/** 殿堂入り用：最大24件の見出しだけ（文字だけ・軽量）を作る */
export function buildHallAlbum(p, cfg = CONFIG) {
  const max = cfg?.album?.hallMax ?? 24;
  return pickAlbumPages(p, max, cfg).map((e) => ({
    year: e.year,
    age: e.age,
    kind: e.kind,
    title: String(e.title || "").slice(0, 48),
  }));
}

/** 引退アルバム最後の1枚に出す、家族・監督・ファンからのひと言（性別不問の表現） */
export function retireAlbumMessages(G, cfg = CONFIG) {
  const L = G?.L;
  const p = L?.players?.[G?.heroId];
  const r = G?.retirement;
  const life = p?.life || {};
  const nm = familyName(p?.name || r?.name || "選手");
  const years = r?.years ?? (p?.history || []).length ?? 1;
  const titleCount = Object.values(r?.titles || {}).reduce((a, b) => a + b, 0);

  let familyMsg;
  if (life.spouse) {
    const kids = life.children || [];
    if (kids.length) {
      familyMsg = `${life.spouse.name}と${kids.map((k) => k.name).join("・")}「長いあいだ本当にありがとう。おうちでゆっくり休んでね！」`;
    } else {
      familyMsg = `${life.spouse.name}「どんなときも前を向く姿、ずっと誇らしかったよ。おつかれさま！」`;
    }
  } else if (life.partner && life.partner.stage !== "met") {
    familyMsg = `${life.partner.name}「グラウンドで輝く姿を見られて幸せでした。本当におつかれさま！」`;
  } else {
    familyMsg = `家族「プロで${years}年、よく頑張り抜いたね。これからもずっと一番の応援団だよ」`;
  }

  const mgr = L?.managers?.[r?.teamId ?? p?.teamId];
  const mgrLabel = mgr?.name ? `${familyName(mgr.name)}監督` : "監督";
  let managerMsg;
  if (titleCount >= 3 || (r?.titles?.MVP || 0) >= 1) {
    managerMsg = `${mgrLabel}「${nm}の存在がチームを何度も救ってくれた。球界の誇りだ。胸を張って次の舞台へ進め」`;
  } else if (years >= 10) {
    managerMsg = `${mgrLabel}「${years}年間、どんな立場でも手を抜かない姿勢が若手の道しるべだった。本当にありがとう」`;
  } else {
    managerMsg = `${mgrLabel}「最後まで自分の野球を貫き通したな。ここでの日々を糧に、また新しい道で輝いてくれ」`;
  }

  const fans = life.fans || 0;
  let fanMsg;
  if (fans >= 500000) {
    fanMsg = `ファン「スタンドが揺れる歓声を一生忘れません！ ${nm}選手を応援できて最高でした！」`;
  } else if (fans >= 100000) {
    fanMsg = `ファン「熱いプレーに何度も勇気をもらいました！ 本当にありがとうございました！」`;
  } else {
    fanMsg = `ファン「全力でプレーする姿が大好きでした！ 次の人生も応援しています！」`;
  }

  return {
    family: familyMsg,
    manager: managerMsg,
    fans: fanMsg,
  };
}
