// 実在球団のHTML断片と生年月日JSONを本作フォーマットへ変換する純粋関数群（Node・ブラウザ両用）
import { CONFIG } from "../src/core/config.js";
import { clamp } from "../src/core/league/player.js";
import { breakingFromPitches } from "../src/core/league/pitches.js";

const GRADE_MENTAL = { A: 85, B: 75, C: 65, D: 55, E: 45, F: 35, G: 25 };
const ROLE_MAP = { 先: "sp", 中: "rp", 抑: "cl" };

function posMap(cfg) {
  return {
    捕: "捕手",
    一: "一塁手",
    二: "二塁手",
    三: "三塁手",
    遊: "遊撃手",
    外: cfg.outfieldPos || "外野手",
  };
}

/** km/h を本作の球速能力値（1〜100）へ変換する */
export function kmhToVelocity(kmh, cfg = CONFIG) {
  const K = cfg.heroPitch.kmh;
  const v = (Number(kmh) - K.base) / K.per;
  return Math.round(clamp(v, cfg.ability.min, cfg.ability.max));
}

/** 能力値マップに一律の加算補正を適用し、1〜100 の範囲に収める */
export function applyAbilityShift(ab, shift, cfg = CONFIG) {
  if (!shift || typeof shift !== "object" || Array.isArray(shift)) return ab;
  const min = cfg.ability.min;
  const max = cfg.ability.max;
  const out = {};
  for (const k of Object.keys(ab)) {
    const d = Number(shift[k]);
    out[k] = Number.isFinite(d) && d !== 0 ? Math.round(clamp(ab[k] + d, min, max)) : ab[k];
  }
  return out;
}

/** ランク文字（A〜G、全角も可）を精神の数値へ変換する */
export function gradeToMental(grade) {
  if (!grade) return 55;
  const k = String(grade).normalize("NFKC").trim().toUpperCase();
  return GRADE_MENTAL[k] ?? 55;
}

/** 生年月日（YYYY-MM-DD）から指定年の4月1日時点の満年齢を計算する */
export function ageOnAprilFirst(birth, baseYear) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || "").trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  return baseYear - y - (mo > 4 || (mo === 4 && d > 1) ? 1 : 0);
}

/** 生年月日がない選手の仮年齢を能力から決める（20〜31歳） */
export function fallbackAgeFromAbility(ab) {
  const vals = Object.values(ab);
  const avg = vals.reduce((s, x) => s + x, 0) / vals.length;
  return Math.round(clamp(19 + (avg - 35) * 0.25, 20, 31));
}

/** 投打文字列（例：右投左打）を変換する */
export function parseHand(handStr) {
  const m = /^(右|左)投(右|左|両)打$/.exec(String(handStr || "").trim());
  if (!m) return { throws: "R", bats: "R" };
  return {
    throws: m[1] === "右" ? "R" : "L",
    bats: m[2] === "右" ? "R" : m[2] === "左" ? "L" : "S",
  };
}

/** 直下の <b>...</b> 子要素を順番に取り出す */
function childrenB(html) {
  const out = [];
  let i = 0;
  while (i < html.length) {
    const start = html.indexOf("<b", i);
    if (start < 0) break;
    const ch = html[start + 2];
    if (ch !== ">" && ch !== " ") { i = start + 2; continue; }
    const gt = html.indexOf(">", start);
    if (gt < 0) break;
    let depth = 1, p = gt + 1;
    while (depth > 0 && p < html.length) {
      const nb = html.indexOf("<b", p);
      const eb = html.indexOf("</b>", p);
      if (eb < 0) break;
      if (nb >= 0 && nb < eb) {
        const c2 = html[nb + 2];
        if (c2 === ">" || c2 === " ") {
          depth++;
          p = html.indexOf(">", nb) + 1;
        } else {
          p = nb + 2;
        }
      } else {
        depth--;
        if (depth === 0) {
          out.push(html.slice(gt + 1, eb));
          i = eb + 4;
          break;
        }
        p = eb + 4;
      }
    }
    if (depth > 0) break;
  }
  return out;
}

const stripTags = (s) => String(s || "").replace(/<[^>]+>/g, "").trim();

function parseGradeSkills(block) {
  const out = [];
  const re = /<(b|i|u)(?: class="([^"]*)")?><b>([^<]+)<\/b><b>([^<]+)<\/b><\/\1>/g;
  let m;
  while ((m = re.exec(block))) {
    out.push({
      name: m[3].trim(),
      rank: m[4].trim().normalize("NFKC").toUpperCase(),
      tag: m[1],
    });
  }
  return out;
}

function parseNormalSkills(block) {
  const out = [];
  const re = /<(b|i|u)(?: class="([^"]*)")?>([^<]+)<\/\1>/g;
  let m;
  while ((m = re.exec(block))) {
    const name = m[3].trim();
    if (!name) continue;
    const kind = m[2] === "g" ? "super" : m[1] === "u" ? "minus" : "plus";
    out.push({ name, kind, tag: m[1] + (m[2] ? `.${m[2]}` : "") });
  }
  return out;
}

function parseTendencies(block) {
  const out = [];
  const re = /<(b|i|u)(?: class="([^"]*)")?>([^<]+)<\/\1>/g;
  let m;
  while ((m = re.exec(block))) {
    const name = m[3].trim();
    if (name) out.push(name);
  }
  return out;
}

function parseNumberStrict(str, label) {
  const n = Number(String(str || "").trim());
  if (!Number.isFinite(n)) throw new Error(`数値の読み取りに失敗しました（${label}: ${str}）`);
  return n;
}

/** 1球団分のHTML断片から選手データ（中間形）の配列を取り出す */
export function parseTeamHtml(html) {
  const cards = String(html || "").split("<hr>").map((s) => s.trim()).filter(Boolean);
  const players = [];
  for (const card of cards) {
    const m = card.match(/<b class="([pb]) ([^"]*)"[^>]*>([\s\S]*)<\/b>\s*$/);
    if (!m) throw new Error("選手カードの形式が不正です");
    const roleRaw = m[1], cls = m[2], inner = m[3];
    const blocks = childrenB(inner);
    const expected = roleRaw === "p" ? 9 : 5;
    if (blocks.length !== expected) {
      throw new Error(`選手カードのブロック数が不正です（期待 ${expected} / 実際 ${blocks.length}）`);
    }

    const b1 = childrenB(blocks[0]);
    const name = stripTags(b1[0]);
    const number = stripTags(b1[1]);
    const b1Info = childrenB(b1[2]);
    const hand = stripTags(b1Info[0]);

    if (roleRaw === "p") {
      const b2 = childrenB(blocks[1]);
      const velKmh = parseNumberStrict(b2[0], `${name} 球速`);
      const control = parseNumberStrict(b2[1], `${name} コントロール`);
      const stamina = parseNumberStrict(b2[2], `${name} スタミナ`);
      const pitchHtml = b2[3];
      const roleStr = stripTags(b2[4]);

      const qMap = {};
      for (const qm of cls.matchAll(/q(\d)(\d)(\d)/g)) {
        qMap[Number(qm[1])] = [Number(qm[2]), Number(qm[3])];
      }
      const mains = [...pitchHtml.matchAll(/<i>([^<]*)<\/i>/g)].map((x) => x[1].trim());
      const subs = {};
      for (const sm of pitchHtml.matchAll(/<u class="s(\d)">([^<]+)<\/u>/g)) {
        subs[Number(sm[1])] = sm[2].trim();
      }
      const rawPitches = [];
      for (let d = 1; d <= 5; d++) {
        const [lv1, lv2] = qMap[d] || [0, 0];
        if (mains[d] && lv1 > 0) rawPitches.push({ name: mains[d], lv: lv1 });
        if (subs[d] && lv2 > 0) rawPitches.push({ name: subs[d], lv: lv2 });
      }
      const secondFastball = subs[0] || null;
      const b3 = childrenB(blocks[2]);
      const trajectory = parseNumberStrict(b3[0], `${name} 弾道`);

      players.push({
        role: "p",
        name,
        number,
        hand,
        velKmh,
        control,
        stamina,
        trajectory,
        secondFastball,
        rawPitches,
        roleFirst: roleStr[0] || "",
        gradeSkills: parseGradeSkills(blocks[3]),
        normalSkills: parseNormalSkills(blocks[4]),
        tendencies: parseTendencies(blocks[5]),
      });
    } else {
      const b2 = childrenB(blocks[1]);
      const trajectory = parseNumberStrict(b2[0], `${name} 弾道`);
      const contact = parseNumberStrict(b2[1], `${name} ミート`);
      const power = parseNumberStrict(b2[2], `${name} パワー`);
      const speed = parseNumberStrict(b2[3], `${name} 走力`);
      const arm = parseNumberStrict(b2[4], `${name} 肩力`);
      const fielding = parseNumberStrict(b2[5], `${name} 守備力`);
      const posStr = stripTags(b2[8]);

      players.push({
        role: "f",
        name,
        number,
        hand,
        trajectory,
        contact,
        power,
        speed,
        arm,
        fielding,
        posFirst: posStr[0] || "",
        gradeSkills: parseGradeSkills(blocks[2]),
        normalSkills: parseNormalSkills(blocks[3]),
        tendencies: parseTendencies(blocks[4]),
      });
    }
  }
  return players;
}

function findMappedKey(gradeMap, targetId) {
  for (const [k, v] of Object.entries(gradeMap || {})) {
    if (v === targetId) return k;
  }
  return null;
}

function resolveSkillTarget(target, origName, rank, { skillIdSet, tendencyIdSet }, ctxLabel) {
  const id = typeof target === "string" ? target : target.id;
  if (!id || (!skillIdSet.has(id) && !tendencyIdSet.has(id))) {
    throw new Error(`未知の変換先 id です: ${id}（${origName} / ${ctxLabel}）`);
  }
  const value = typeof target === "object" && target.value !== undefined
    ? target.value
    : (rank !== undefined ? rank : true);
  const rivalTeam = typeof target === "object" && target.rivalTeam != null ? target.rivalTeam : null;
  return { id, value, rivalTeam, isTendency: tendencyIdSet.has(id) };
}

function mapPlayerSkills(raw, roleMap, statsBag, roleKey, idSets, ctxLabel) {
  const skills = {};
  const tendencies = {};
  let rivalTeam = null;

  const recordStat = (group, name, kind, mapped) => {
    const bucket = statsBag[roleKey][group];
    if (!bucket[name]) bucket[name] = { count: 0, kind, mapped: mapped || null };
    bucket[name].count++;
  };

  const applyResolved = (res) => {
    if (res.isTendency) {
      tendencies[res.id] = true;
    } else if (res.value !== "D") {
      skills[res.id] = res.value;
    }
    if (res.rivalTeam != null) rivalTeam = res.rivalTeam;
  };

  for (const g of raw.gradeSkills) {
    const target = roleMap.grade && roleMap.grade[g.name];
    if (!target) throw new Error(`未対応の特殊能力です: ${g.name}（${ctxLabel}）`);
    const res = resolveSkillTarget(target, g.name, g.rank, idSets, ctxLabel);
    recordStat("grade", g.name, g.tag, res.id);
    applyResolved(res);
  }

  for (const n of raw.normalSkills) {
    const target = roleMap.normal && roleMap.normal[n.name];
    if (!target) throw new Error(`未対応の特殊能力です: ${n.name}（${ctxLabel}）`);
    const res = resolveSkillTarget(target, n.name, undefined, idSets, ctxLabel);
    recordStat("normal", n.name, n.kind, typeof target === "string" ? target : `${res.id}:${res.rivalTeam ?? res.value}`);
    applyResolved(res);
  }

  for (const t of raw.tendencies) {
    const target = roleMap.tendency && roleMap.tendency[t];
    if (!target) throw new Error(`未対応の作戦の傾向です: ${t}（${ctxLabel}）`);
    const res = resolveSkillTarget(target, t, undefined, idSets, ctxLabel);
    recordStat("tendency", t, "tendency", res.id);
    applyResolved(res);
  }

  return { skills, tendencies, rivalTeam };
}

function buildDisplayNameMaps(meta, { skillIdSet, tendencyIdSet }) {
  const skillNames = {};
  const tendencyNames = {};
  const rivalTeamNames = {};

  for (const roleKey of ["f", "p"]) {
    const roleMap = (meta.skillMap && meta.skillMap[roleKey]) || {};
    for (const group of ["grade", "normal", "tendency"]) {
      for (const [origName, target] of Object.entries(roleMap[group] || {})) {
        const id = typeof target === "string" ? target : target.id;
        if (!id) continue;
        if (typeof target === "object" && target.rivalTeam != null) {
          rivalTeamNames[String(target.rivalTeam)] = origName;
          continue;
        }
        const displayName = (typeof target === "object" && target.displayName) || origName;
        if (tendencyIdSet.has(id)) {
          if (!tendencyNames[id]) tendencyNames[id] = displayName;
        } else if (skillIdSet.has(id)) {
          if (!skillNames[id]) skillNames[id] = displayName;
        }
      }
    }
  }

  if (meta.skillNames) Object.assign(skillNames, meta.skillNames);
  if (meta.tendencyNames) Object.assign(tendencyNames, meta.tendencyNames);
  if (meta.rivalTeamNames) Object.assign(rivalTeamNames, meta.rivalTeamNames);

  return { skillNames, tendencyNames, rivalTeamNames };
}

/**
 * 12球団HTML・生年月日・メタデータから、ゲームで読み込めるロスターパックを生成する
 * @param {object} o { teamHtmls: { [code]: html }, birthdates: Array, meta: object, cfg?: object }
 */
export function convertRoster({ teamHtmls, birthdates = [], meta, cfg = CONFIG }) {
  const POS_MAP = posMap(cfg);
  const baseYear = meta.baseYear || 2026;
  const knownKinds = cfg.league.pitches.kinds;
  const pitchMap = meta.pitchMap || {};
  const overrides = meta.overrides || [];
  const abilityShift = meta.abilityShift || null;
  const idSets = {
    skillIdSet: new Set(cfg.skills.defs.map((d) => d.id)),
    tendencyIdSet: new Set(((cfg.tendencies && cfg.tendencies.defs) || []).map((d) => d.id)),
  };

  const birthIndex = new Map();
  for (const b of birthdates) {
    birthIndex.set(`${b.team}:${b.number}`, b);
  }
  const overrideIndex = new Map();
  for (const ov of overrides) {
    overrideIndex.set(`${ov.team}:${ov.number}`, ov);
  }

  const fMentalKey = meta.mentalSkill?.f || findMappedKey(meta.skillMap?.f?.grade, "clutch");
  const pMentalKey = meta.mentalSkill?.p || findMappedKey(meta.skillMap?.p?.grade, "grit");

  const report = {
    abilityShift: abilityShift ? { ...abilityShift } : {},
    teamCounts: [],
    pitchSubstitutions: {},
    pitchCollisions: [],
    secondFastballs: {},
    missingBirthdates: [],
    appliedOverrides: [],
    tendencyPlayers: 0,
    rivalPlayers: 0,
    skillStats: {
      f: { grade: {}, normal: {}, tendency: {} },
      p: { grade: {}, normal: {}, tendency: {} },
    },
  };

  const players = [];
  for (const t of meta.teams) {
    const html = teamHtmls[t.code];
    if (!html) throw new Error(`球団 ${t.code} のHTMLデータがありません`);
    const rawList = parseTeamHtml(html);
    let pCnt = 0, fCnt = 0;

    for (const raw of rawList) {
      const key = `${t.code}:${raw.number}`;
      const ov = overrideIndex.get(key);
      let name = raw.name;
      let birth = birthIndex.get(key)?.birth || null;
      if (ov && (!ov.matchName || ov.matchName === raw.name)) {
        name = ov.name || name;
        birth = ov.birth || birth;
        report.appliedOverrides.push({ team: t.code, number: raw.number, from: raw.name, to: name, birth });
      }

      const hand = parseHand(raw.hand);
      const roleKey = raw.role;
      const roleMap = (meta.skillMap && meta.skillMap[roleKey]) || {};
      const { skills, tendencies, rivalTeam } = mapPlayerSkills(
        raw, roleMap, report.skillStats, roleKey, idSets, `${t.code} ${name}`
      );
      if (Object.keys(tendencies).length) report.tendencyPlayers++;
      if (rivalTeam != null) report.rivalPlayers++;

      let ab, pitches = null, pos, pitchRole = null;

      if (raw.role === "p") {
        pCnt++;
        pos = "投手";
        pitchRole = ROLE_MAP[raw.roleFirst] || "rp";
        const mentalItem = pMentalKey ? raw.gradeSkills.find((g) => g.name === pMentalKey) : null;
        const mental = gradeToMental(mentalItem?.rank);

        // 変化球の変換（同名の球種が重なった場合は変化量の大きい方を採用）
        const byName = new Map();
        for (const pt of raw.rawPitches) {
          const mapped = pitchMap[pt.name] || (knownKinds[pt.name] ? pt.name : null);
          if (!mapped || !knownKinds[mapped]) {
            throw new Error(`未対応の変化球です: ${pt.name}（${t.code} ${name}）`);
          }
          if (mapped !== pt.name) {
            const subKey = `${pt.name} → ${mapped}`;
            report.pitchSubstitutions[subKey] = (report.pitchSubstitutions[subKey] || 0) + 1;
          }
          if (byName.has(mapped)) {
            const prev = byName.get(mapped);
            const chosen = Math.max(prev, pt.lv);
            report.pitchCollisions.push({ team: t.code, name, pitch: mapped, lvs: [prev, pt.lv], chosen });
            byName.set(mapped, chosen);
          } else {
            byName.set(mapped, pt.lv);
          }
        }
        if (raw.secondFastball) {
          const sf = raw.secondFastball;
          const kept = !!knownKinds[sf];
          report.secondFastballs[sf] = { count: (report.secondFastballs[sf]?.count || 0) + 1, kept };
          if (kept && !byName.has(sf)) byName.set(sf, 1);
        }
        pitches = [...byName.entries()].map(([pName, lv]) => ({ name: pName, lv })).sort((a, b) => b.lv - a.lv);
        ab = {
          velocity: kmhToVelocity(raw.velKmh, cfg),
          control: clamp(Math.round(raw.control), cfg.ability.min, cfg.ability.max),
          stamina: clamp(Math.round(raw.stamina), cfg.ability.min, cfg.ability.max),
          breaking: breakingFromPitches(pitches, cfg),
          mental,
        };
      } else {
        fCnt++;
        pos = POS_MAP[raw.posFirst];
        if (!pos) throw new Error(`未対応の守備位置です: ${raw.posFirst}（${t.code} ${name}）`);
        const mentalItem = fMentalKey ? raw.gradeSkills.find((g) => g.name === fMentalKey) : null;
        const mental = gradeToMental(mentalItem?.rank);
        ab = {
          contact: clamp(Math.round(raw.contact), cfg.ability.min, cfg.ability.max),
          power: clamp(Math.round(raw.power), cfg.ability.min, cfg.ability.max),
          speed: clamp(Math.round(raw.speed), cfg.ability.min, cfg.ability.max),
          arm: clamp(Math.round(raw.arm), cfg.ability.min, cfg.ability.max),
          fielding: clamp(Math.round(raw.fielding), cfg.ability.min, cfg.ability.max),
          mental,
        };
      }

      ab = applyAbilityShift(ab, abilityShift, cfg);

      let age = ageOnAprilFirst(birth, baseYear);
      if (age == null) {
        age = fallbackAgeFromAbility(ab);
        report.missingBirthdates.push({ team: t.code, number: raw.number, name, assignedAge: age });
      }

      const entry = {
        teamId: t.id,
        name,
        number: raw.number,
        role: raw.role,
        pos,
        throws: hand.throws,
        bats: hand.bats,
        age,
        ab,
        trajectory: raw.trajectory,
        skills,
      };
      if (Object.keys(tendencies).length) entry.tendencies = tendencies;
      if (rivalTeam != null) entry.rivalTeam = rivalTeam;
      if (pitches) entry.pitches = pitches;
      if (pitchRole) entry.pitchRole = pitchRole;
      players.push(entry);
    }

    report.teamCounts.push({ code: t.code, id: t.id, p: pCnt, f: fCnt, total: pCnt + fCnt });
  }

  const { skillNames, tendencyNames, rivalTeamNames } = buildDisplayNameMaps(meta, idSets);

  const pack = {
    format: "yml-roster",
    version: 1,
    label: meta.label || `${baseYear}`,
    baseYear,
    leagues: meta.leagues.map((l) => ({ id: l.id, name: l.name, reading: l.reading, short: l.short })),
    teams: meta.teams.map((t) => ({
      id: t.id,
      league: t.league,
      city: t.city,
      nickname: t.nickname,
      color: t.color,
      ink: t.ink,
      ...(t.homePref ? { homePref: t.homePref } : {}),
      ...(t.farmPref ? { farmPref: t.farmPref } : {}),
    })),
    players,
  };
  if (Object.keys(skillNames).length) pack.skillNames = skillNames;
  if (Object.keys(tendencyNames).length) pack.tendencyNames = tendencyNames;
  if (Object.keys(rivalTeamNames).length) pack.rivalTeamNames = rivalTeamNames;

  return { pack, report };
}
