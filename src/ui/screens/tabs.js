// 下タブの画面：成績・できごと・設定
import { h, button, card, meter, confirmDialog, alertDialog } from "../dom.js";
import { playSfx, setSfxEnabled } from "../sfx.js";
import { CONFIG, weeksPerYear } from "../../core/config.js";
import { weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import { standings, leaders, CATEGORIES } from "../../core/league/season.js";
import { addStats, blankBatting, blankPitching, batStatsOf, pitStatsOf } from "../../core/league/stats.js";
import { validateRosterPack, applyRosterPack, clearRosterPack, getActiveRoster, rosterSummary } from "../../core/roster.js";
import { saveCustomRoster, deleteCustomRoster } from "../storage.js";
import { team, teamShort, mascotName, mascotIcon, leagueName, avg, obp, ops, f3, eraText, statusName, abilityName, NEWS_ICON, titleIcon, itemIcon } from "../format.js";
import { intlPlacementLabel } from "../../core/hero/intl.js";
import { careerMilestones } from "../svgBridge.js";
import { showExport, importDialog } from "./title.js";
import { skillTable, tendencyTable } from "../skillview.js";
import { PAPER_NAME, issueList } from "../../core/newspaper.js";
import { potentialCard } from "./home.js";
import { paperArtView } from "../scene.js";
import { pitchChart } from "../pitchView.js";
import { rivalsView } from "./rivals.js";
import { statusLabel } from "../../core/hero/trust.js";
import { canHoldMeeting, meetingPeriodLabel } from "../../core/hero/meeting.js";
import { peekName, linkPlayerNames, findPlayerIdByName } from "../peek.js";
import { teamRosterView } from "./teamRoster.js";
import { heroRivals, rivalPlayer } from "../../core/hero/rivals.js";
import { interviewCharacter } from "../../core/hero/interview.js";
import { familyName } from "../../core/names.js";
import { RECORD_DEFS, RECORD_GROUPS, ensureRecords, heroChallenges, formatRecordValue } from "../../core/league/records.js";
import { achievementProgress } from "../../core/hero/achievements.js";
import { compareWithParentAtAge, formatCareerCompareLine } from "../../core/hero/legacy.js";
import { avatar } from "../avatar.js";
import { fansText } from "../../core/hero/life.js";

// ---------------------------------------------------------------- 成績

function seg(options, current, onpick, cls = "") {
  return h("div", { class: "seg" + (cls ? " " + cls : ""), role: "group" }, options.map(([id, label]) =>
    h("button", { type: "button", "aria-pressed": String(id === current), onclick: () => onpick(id) }, label)));
}

function batTable(rows) {
  const head = ["", "試合", "打率", "本", "点", "安", "盗", "OPS"];
  return h("div", { class: "table-scroll" }, h("table", { class: "table" },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map(([label, s, me]) => h("tr", { class: me ? "me" : "" },
      // 打席のない年（二軍だけの年など）は率を「—」に
      h("td", {}, label), h("td", {}, s.g || 0), h("td", {}, s.pa ? f3(avg(s)) : "—"), h("td", {}, s.hr || 0),
      h("td", {}, s.rbi || 0), h("td", {}, s.h || 0), h("td", {}, s.sb || 0), h("td", {}, s.pa ? f3(ops(s)) : "—"))))));
}

/** 投手の成績の表（第2弾 N5） */
function pitTable(rows) {
  const head = ["", "登板", "勝", "敗", "S", "H", "回", "防御率", "奪三振"];
  return h("div", { class: "table-scroll" }, h("table", { class: "table" },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map(([label, s, me]) => h("tr", { class: me ? "me" : "" },
      h("td", {}, label), h("td", {}, s.g || 0), h("td", {}, s.w || 0), h("td", {}, s.l || 0), h("td", {}, s.sv || 0), h("td", {}, s.hld || 0),
      h("td", {}, Math.floor((s.out || 0) / 3)), h("td", {}, eraText(s)), h("td", {}, s.so || 0))))));
}

/** 「首位打者2回・MVP1回」を盾・メダルアイコン付きバッジ一覧にする */
function titleBadgeList(titles, teamId) {
  const n = {};
  for (const t of titles) n[t.name] = (n[t.name] || 0) + 1;
  return h("div", { class: "title-badges" }, Object.entries(n).map(([k, v]) =>
    h("span", { class: "title-badge" }, titleIcon(k, 20, { teamId }), h("span", {}, v > 1 ? `${k}${v}回` : k))));
}

function milestoneCard(careerStats, isPitcher, teamId) {
  const list = careerMilestones(careerStats, isPitcher);
  if (!list.length) return null;
  return card(
    h("span", { class: "icon-label" }, itemIcon("milestoneBall", 20, { number: list[0].number, teamId }), h("span", {}, "節目の記録")),
    h("div", { class: "title-badges" }, list.map((m) =>
      h("span", { class: "title-badge" }, itemIcon("milestoneBall", 24, { number: m.number, teamId }), h("span", {}, m.label)))));
}

/** 自分 › 今季：今季の一軍・二軍と、一軍の通算（今季までの合計）。タイトル */
function myStats(G) {
  const p = heroOf(G);
  const out = [];
  const pit = p.role === "p";
  const cap = p.captain || p.life?.captain;
  if (cap) {
    out.push(h("div", { class: "banner small" },
      h("span", { class: "icon-label" },
        itemIcon("captain", 20, { teamId: p.teamId, ariaLabel: "キャプテン", decorative: false }),
        h("span", {}, Number.isFinite(cap) ? `キャプテン在任中（${cap}年目〜）` : "キャプテン在任中"))));
  }
  if (p.twoWay) {
    const batS = batStatsOf(p, "s") || blankBatting();
    const batFs = batStatsOf(p, "fs") || blankBatting();
    const batPs = batStatsOf(p, "ps") || blankBatting();
    const pitS = pitStatsOf(p, "s") || blankPitching();
    const pitFs = pitStatsOf(p, "fs") || blankPitching();
    const pitPs = pitStatsOf(p, "ps") || blankPitching();
    const histBat = (p.history || []).reduce((a, x) => addStats(a, pit ? (x.s2 || blankBatting()) : x.s), blankBatting());
    const histPit = (p.history || []).reduce((a, x) => addStats(a, pit ? x.s : (x.s2 || blankPitching())), blankPitching());
    const totalBat = addStats(structuredClone(histBat), batS);
    const totalPit = addStats(structuredClone(histPit), pitS);
    const whip = pitS.out ? ((pitS.h + pitS.bb) * 3 / pitS.out).toFixed(2) : "—";
    out.push(card("今季（打撃）", batTable([["一軍", batS], ["二軍", batFs], ...(batPs.pa ? [["ポストシーズン", batPs]] : []), ["一軍通算", totalBat, true]]),
      batS.pa ? h("p", { class: "muted small", style: "margin-top:8px" }, `今季の一軍　出塁率 ${f3(obp(batS))}　四球 ${batS.bb}　三振 ${batS.so}　失策 ${batS.e}`) : null));
    out.push(card("今季（投手）", pitTable([["一軍", pitS], ["二軍", pitFs], ...(pitPs.g ? [["ポストシーズン", pitPs]] : []), ["一軍通算", totalPit, true]]),
      pitS.g ? h("p", { class: "muted small", style: "margin-top:8px" }, `今季の一軍　先発 ${pitS.gs}　投球回 ${Math.floor(pitS.out / 3)}${pitS.out % 3 ? ` ${pitS.out % 3}/3` : ""}　被安打 ${pitS.h}　被本塁打 ${pitS.hr}　与四球 ${pitS.bb}　WHIP ${whip}`) : null));
    if (p.titles.length) {
      out.push(card(h("span", { class: "icon-label" }, itemIcon("award-mvp", 20, { teamId: p.teamId }), h("span", {}, "獲得タイトル")), titleBadgeList(p.titles, p.teamId)));
    }
    const twIntl = intlCareerCard(p, G.L);
    if (twIntl) out.push(twIntl);
    const msB = milestoneCard(totalBat, false, p.teamId);
    if (msB) out.push(msB);
    const msP = milestoneCard(totalPit, true, p.teamId);
    if (msP) out.push(msP);
    return out;
  }
  const career = (p.history || []).reduce((a, x) => addStats(a, x.s), pit ? blankPitching() : blankBatting());
  const total = addStats(structuredClone(career), p.s); // 今季の分も足す（年度別は年の終わりに増える）
  if (pit) {
    const s = p.s;
    const whip = s.out ? ((s.h + s.bb) * 3 / s.out).toFixed(2) : "—";
    out.push(card("今季", pitTable([["一軍", s], ["二軍", p.fs], ...(p.ps.g ? [["ポストシーズン", p.ps]] : []), ["一軍通算", total, true]]),
      s.g ? h("p", { class: "muted small", style: "margin-top:8px" }, `今季の一軍　先発 ${s.gs}　投球回 ${Math.floor(s.out / 3)}${s.out % 3 ? ` ${s.out % 3}/3` : ""}　被安打 ${s.h}　被本塁打 ${s.hr}　与四球 ${s.bb}　WHIP ${whip}`) : null));
    if (p.titles.length) {
      out.push(card(h("span", { class: "icon-label" }, itemIcon("award-mvp", 20, { teamId: p.teamId }), h("span", {}, "獲得タイトル")), titleBadgeList(p.titles, p.teamId)));
    }
    const pIntl = intlCareerCard(p, G.L);
    if (pIntl) out.push(pIntl);
    const ms = milestoneCard(total, true, p.teamId);
    if (ms) out.push(ms);
    return out;
  }
  out.push(card("今季", batTable([["一軍", p.s], ["二軍", p.fs], ...(p.ps.pa ? [["ポストシーズン", p.ps]] : []), ["一軍通算", total, true]]),
    p.s.pa ? h("p", { class: "muted small", style: "margin-top:8px" }, `今季の一軍　出塁率 ${f3(obp(p.s))}　四球 ${p.s.bb}　三振 ${p.s.so}　失策 ${p.s.e}`) : null));
  if (p.titles.length) {
    out.push(card(h("span", { class: "icon-label" }, itemIcon("award-mvp", 20, { teamId: p.teamId }), h("span", {}, "獲得タイトル")), titleBadgeList(p.titles, p.teamId)));
  }
  const fIntl = intlCareerCard(p, G.L);
  if (fIntl) out.push(fIntl);
  const ms = milestoneCard(total, false, p.teamId);
  if (ms) out.push(ms);
  return out;
}

function intlCareerCard(p, L) {
  const intl = p.life?.intl;
  const hist = Array.isArray(L?.intlHistory) ? L.intlHistory : [];
  if ((!intl || !intl.count) && !hist.length) return null;
  const jp = CONFIG.intl.japan;
  const badges = [];
  if (intl && intl.count) {
    badges.push(h("span", { class: "title-badge" }, itemIcon("intl-frame", 20, { color: jp.color, ink: jp.ink }), h("span", {}, `代表選出 ${intl.count}回`)));
    if (intl.champions) {
      badges.push(h("span", { class: "title-badge" }, itemIcon("intl-goldMedal", 22, { color: jp.color, ink: jp.ink }), h("span", {}, `世界一 ${intl.champions}回`)));
    }
  }
  const recs = intl && intl.count
    ? (intl.records || []).slice().reverse().map((r) =>
        h("div", { class: "small muted" }, `${r.year}年目：${intlPlacementLabel(r.placement)}（${r.wins}勝${r.losses}敗${r.ties ? `${r.ties}分` : ""}）${r.active ? "・活躍" : ""}`))
    : hist.slice(0, 5).map((r) =>
        h("div", { class: "small muted" }, `${r.year}年目：日本代表 ${intlPlacementLabel(r.placement)}（${r.wins}勝${r.losses}敗${r.ties ? `${r.ties}分` : ""}）`));
  return card(
    h("span", { class: "icon-label" }, itemIcon("intl-frame", 20, { color: jp.color, ink: jp.ink }), h("span", {}, "日本代表・国際大会")),
    badges.length ? h("div", { class: "title-badges" }, badges) : null,
    recs.length ? h("div", { style: badges.length ? "margin-top:6px" : "" }, recs) : null);
}

/** 自分 › 年度別：一軍の全シーズン（新しい順）。いちばん上に通算 */
function yearlyStats(G) {
  const p = heroOf(G);
  const out = [];
  const hist = (p.history || []).slice().reverse().map((x) => [`${x.year}年目`, x.s]);
  const pit = p.role === "p";
  const cap = p.captain || p.life?.captain;
  if (cap) {
    out.push(h("div", { class: "banner small" },
      h("span", { class: "icon-label" },
        itemIcon("captain", 20, { teamId: p.teamId, ariaLabel: "キャプテン", decorative: false }),
        h("span", {}, Number.isFinite(cap) ? `キャプテン在任中（${cap}年目〜）` : "キャプテン在任中"))));
  }
  if (p.twoWay || (p.history || []).some((x) => x.s2)) {
    const batRows = (p.history || []).slice().reverse().filter((x) => !pit || x.s2).map((x) => [`${x.year}年目`, pit ? x.s2 : x.s]);
    const pitRows = (p.history || []).slice().reverse().filter((x) => pit || x.s2).map((x) => [`${x.year}年目`, pit ? x.s : x.s2]);
    const careerBat = (p.history || []).reduce((a, x) => addStats(a, pit ? (x.s2 || blankBatting()) : x.s), blankBatting());
    const careerPit = (p.history || []).reduce((a, x) => addStats(a, pit ? x.s : (x.s2 || blankPitching())), blankPitching());
    out.push(card("年度別（一軍・打撃）", batRows.length ? batTable([["通算", careerBat, true], ...batRows]) : h("p", { class: "muted" }, "1年目が終わると、ここに残ります")));
    out.push(card("年度別（一軍・投手）", pitRows.length ? pitTable([["通算", careerPit, true], ...pitRows]) : h("p", { class: "muted" }, "1年目が終わると、ここに残ります")));
    return out;
  }
  const career = (p.history || []).reduce((a, x) => addStats(a, x.s), pit ? blankPitching() : blankBatting());
  out.push(card("年度別（一軍）", hist.length ? (pit ? pitTable : batTable)([["通算", career, true], ...hist]) : h("p", { class: "muted" }, "1年目が終わると、ここに残ります")));
  return out;
}

function standingsView(G, rec = "rec", onPickTeam = null) {
  const p = heroOf(G);
  return h("section", { class: "card" }, CONFIG.leagues.map((lg) => {
    const st = standings(G.L, lg.id, rec);
    return h("table", { class: "table standings" },
      h("caption", {}, leagueName(lg.id)),
      h("thead", {}, h("tr", {}, ["球団", "勝", "負", "分", "勝率", "差"].map((x) => h("th", {}, x)))),
      h("tbody", {}, st.map((x, i) => {
        const cell = h("span", { class: "team-cell" }, h("span", { class: "rank-no" }, `${i + 1}`), mascotIcon(x.teamId, 24), h("span", {}, teamShort(x.teamId)));
        return h("tr", { class: x.teamId === p.teamId ? "me" : "" },
          h("td", {}, onPickTeam
            ? h("button", { type: "button", class: "team-link", onclick: () => onPickTeam(x.teamId) }, cell)
            : cell),
          h("td", {}, x.rec.w), h("td", {}, x.rec.l), h("td", {}, x.rec.t),
          h("td", {}, f3(x.pct)), h("td", {}, i ? x.gb.toFixed(1) : "-"));
      })));
  }));
}

function leadersView(G, lgId, catId) {
  const p = heroOf(G);
  const c = CATEGORIES.find((x) => x.id === catId);
  const top = leaders(G.L, lgId, c.id, 10);
  const fmt = (v) => (["avg", "obp", "ops", "wpct"].includes(c.id) ? f3(v) : c.id === "era" ? v.toFixed(2) : v);
  const note = c.qualify === "pa" ? "（規定打席以上）" : c.qualify === "out" ? "（規定投球回以上）" : c.id === "wpct" ? "（10勝以上）" : "";
  const head = c.title
    ? h("span", { class: "icon-label" }, titleIcon(c.title, 20, { teamId: p.teamId }), h("span", {}, `${c.name}${note}`))
    : `${c.name}${note}`;
  return card(head, top.length
    ? h("table", { class: "table" }, h("tbody", {}, top.map((x, i) => h("tr", { class: x.p.id === p.id ? "me" : "" },
      h("td", {}, `${i + 1} `, peekName(x.p.id, x.p.name)), h("td", { class: "muted" }, teamShort(x.p.teamId)), h("td", {}, fmt(x.value))))))
    : h("p", { class: "muted small" }, "まだありません"));
}

function recordsView(G) {
  const p = heroOf(G);
  const recs = ensureRecords(G.L, CONFIG) || {};
  const challenges = heroChallenges(G.L, p, CONFIG);
  const chalMap = new Map(challenges.map((c) => [c.id, c]));
  const out = [];

  if (challenges.length) {
    out.push(h("div", { class: "banner small record-challenge-list" },
      h("strong", {}, "🔥 挑戦中のリーグ記録"),
      challenges.map((c) => h("div", { class: "small", style: "margin-top:2px" }, `${c.name}：現在 ${c.curText}（${c.remainText} ／ 記録 ${c.targetText}）`))));
  }

  for (const grp of RECORD_GROUPS) {
    const defs = RECORD_DEFS.filter((d) => d.group === grp.id);
    const rows = defs.map((def) => {
      const r = recs[def.id] || { value: 0, holder: "—", teamId: null, year: null };
      const isHero = r.heroId != null && r.heroId === p.id;
      const isParent = !!r.parentHolder && !isHero;
      const ch = chalMap.get(def.id);
      const cls = [isHero ? "me record-hero" : "", isParent ? "record-parent" : "", ch ? "record-challenging" : ""].filter(Boolean).join(" ");
      const pid = isHero ? p.id : (!isParent && r.holder && r.teamId != null ? findPlayerIdByName(G.L, r.holder, r.teamId) : null);
      const holderEl = isParent ? `${r.holder}（親）` : (pid ? peekName(pid, r.holder) : (r.holder || "—"));
      const tmText = r.teamId != null && CONFIG.teams[r.teamId] ? teamShort(r.teamId) : "";
      const yearText = r.year ? `${r.year}年目` : (isParent ? "親の時代" : "歴代");
      const chLabel = ch ? (isParent ? `🔥 親の記録に挑戦中 ${ch.remainText}` : `🔥 挑戦中 ${ch.remainText}`) : null;
      return h("tr", { class: cls },
        h("td", {},
          h("div", {}, def.shortName),
          chLabel ? h("div", { class: "record-ch-badge" }, chLabel) : null),
        h("td", { class: "record-val" }, formatRecordValue(def.id, r.value)),
        h("td", {},
          h("div", {}, holderEl),
          tmText ? h("div", { class: "muted small record-holder-team" }, tmText) : null),
        h("td", { class: "muted small" }, yearText));
    });
    out.push(card(grp.title,
      h("div", { class: "table-scroll" }, h("table", { class: "table records-table" },
        h("thead", {}, h("tr", {}, ["記録", "値", "持ち主", "年"].map((x) => h("th", {}, x)))),
        h("tbody", {}, rows)))));
  }
  out.push(h("p", { class: "muted small", style: "margin:0 4px" }, G.legacy
    ? "緑の行はあなたが持つ記録、黄色の行は親の記録です。現役の選手名は長押しで能力が見られます"
    : "緑の行はあなたが持つ記録です。現役の選手名は長押しで能力が見られます"));
  return out;
}

function parentCompareView(G) {
  const cmp = compareWithParentAtAge(G, CONFIG);
  if (!cmp) return [card(null, h("p", { class: "muted" }, "親の記録はありません。"))];
  const out = [];
  const legacy = G.legacy;
  const inh = legacy.inherited;
  const inhParts = [];
  if (inh?.abilities?.length) inhParts.push(`能力+${CONFIG.legacy?.abilityBonus ?? 3}（${inh.abilities.map(abilityName).join("・")}）`);
  if (inh?.skill) inhParts.push(`${inh.skill.name}${typeof inh.skill.value === "string" ? ` ${inh.skill.value}` : ""}`);
  if (inh?.gear) inhParts.push(inh.gear.label);
  if (inh?.fans > 0) inhParts.push(`ファン+${fansText(inh.fans)}`);

  const pFace = avatar({
    id: "legacy-parent",
    name: cmp.parentName,
    teamId: cmp.parentTeamId,
    age: 48,
    look: legacy.parentLook,
  }, { size: 48, wearCap: false, condition: 3 });

  out.push(card("👪 親のプロフィール",
    h("div", { class: "legacy-parent-head" },
      pFace,
      h("div", { class: "legacy-parent-meta" },
        h("div", { class: "legacy-parent-name" }, `${cmp.parentName}さん（親・${cmp.generation}世代）`),
        h("div", { class: "muted small" }, `${team(cmp.parentTeamId)}・${cmp.parentRole === "p" ? "投手" : "野手"}・プロ${legacy.parentYears || 0}年`),
        legacy.parentHonor ? h("div", { class: "small", style: "color:#7c3aed;font-weight:700" }, `「${legacy.parentHonor}」`) : null)),
    inhParts.length ? h("p", { class: "muted small", style: "margin:8px 0 0" }, `引き継ぎ：${inhParts.join(" ／ ")}`) : null));

  const isPit = heroOf(G).role === "p";
  const fmtAvg = (v) => (v == null ? "—" : f3(v));
  const fmtEra = (v) => (v == null ? "—" : v.toFixed(2));
  if (cmp.sameRole) {
    const hs = cmp.season.hero;
    const ps = cmp.season.parent;
    const hc = cmp.cumAtAge.hero;
    const pc = cmp.cumAtAge.parent;
    const seasonRows = isPit
      ? [
          ["登板", hs.g, ps ? ps.g : "—"],
          ["勝利", hs.w, ps ? ps.w : "—"],
          ["セーブ", hs.sv, ps ? ps.sv : "—"],
          ["防御率", fmtEra(hs.era), ps ? fmtEra(ps.era) : "—"],
        ]
      : [
          ["試合", hs.g, ps ? ps.g : "—"],
          ["打率", fmtAvg(hs.avg), ps ? fmtAvg(ps.avg) : "—"],
          ["安打", hs.h, ps ? ps.h : "—"],
          ["本塁打", hs.hr, ps ? ps.hr : "—"],
        ];
    out.push(card(`📊 ${cmp.age}歳シーズンの比較`,
      ps ? null : h("p", { class: "muted small", style: "margin:0 0 6px" }, `親の${cmp.age}歳時点の一軍記録はありません`),
      h("div", { class: "table-scroll" }, h("table", { class: "table legacy-compare-table" },
        h("thead", {}, h("tr", {}, h("th", {}, "項目"), h("th", {}, "自分"), h("th", {}, `${familyName(cmp.parentName)}（親）`))),
        h("tbody", {}, seasonRows.map(([lbl, hv, pv]) =>
          h("tr", {}, h("td", {}, lbl), h("td", { class: "me" }, hv), h("td", {}, pv))))))));

    const cumRows = isPit
      ? [
          ["通算勝利", hc.w, pc ? pc.w : "—"],
          ["通算セーブ", hc.sv, pc ? pc.sv : "—"],
        ]
      : [
          ["通算安打", hc.h, pc ? pc.h : "—"],
          ["通算本塁打", hc.hr, pc ? pc.hr : "—"],
        ];
    out.push(card(`📈 ${cmp.age}歳までの通算比較`,
      h("div", { class: "table-scroll" }, h("table", { class: "table legacy-compare-table" },
        h("thead", {}, h("tr", {}, h("th", {}, "項目"), h("th", {}, "自分"), h("th", {}, `${familyName(cmp.parentName)}（親）`))),
        h("tbody", {}, cumRows.map(([lbl, hv, pv]) =>
          h("tr", {}, h("td", {}, lbl), h("td", { class: "me" }, hv), h("td", {}, pv))))))));
  } else {
    out.push(card(`📊 ${cmp.age}歳時点の比較`,
      h("p", { class: "muted small", style: "margin:0" }, `親は${cmp.parentRole === "p" ? "投手" : "野手"}のため、同じ役割の年別比較はありません。下の生涯通算やリーグ記録を目標に挑もう。`)));
  }

  const careerLines = [];
  if (cmp.career.bat) {
    careerLines.push(h("div", { class: "legacy-career-block" },
      h("div", { class: "muted small" }, "打撃通算（自分）"),
      h("div", { class: "small" }, formatCareerCompareLine(cmp.career.bat.hero, "f")),
      h("div", { class: "muted small", style: "margin-top:4px" }, `打撃通算（${cmp.parentName}さん・親）`),
      h("div", { class: "small" }, formatCareerCompareLine(cmp.career.bat.parent, "f"))));
  }
  if (cmp.career.pit) {
    careerLines.push(h("div", { class: "legacy-career-block" },
      h("div", { class: "muted small" }, "投手通算（自分）"),
      h("div", { class: "small" }, formatCareerCompareLine(cmp.career.pit.hero, "p")),
      h("div", { class: "muted small", style: "margin-top:4px" }, `投手通算（${cmp.parentName}さん・親）`),
      h("div", { class: "small" }, formatCareerCompareLine(cmp.career.pit.parent, "p"))));
  }
  const pTitles = Object.entries(cmp.parentTitles || {});
  out.push(card("🏆 親の生涯通算・タイトル",
    ...careerLines,
    pTitles.length
      ? h("div", { class: "title-badges compact", style: "margin-top:8px" }, pTitles.map(([k, v]) =>
        h("span", { class: "title-badge muted small" }, titleIcon(k, 16, { teamId: cmp.parentTeamId }), h("span", {}, v > 1 ? `${k}${v}回` : k))))
      : h("p", { class: "muted small", style: "margin:6px 0 0" }, "獲得タイトルなし")));

  if (cmp.parentAlbumTitles.length) {
    out.push(h("details", { class: "card legacy-album-details" },
      h("summary", { class: "legacy-album-summary" }, `📷 ${cmp.parentName}さん（親）のアルバム（${cmp.parentAlbumTitles.length}件）`),
      h("ul", { class: "album-hall-list", style: "margin-top:8px" }, cmp.parentAlbumTitles.map((x) =>
        h("li", { class: "album-hall-row" },
          h("span", { class: "album-hall-when" }, `${x.year}年目${x.age != null ? `(${x.age}歳)` : ""}`),
          h("span", { class: "album-hall-title" }, x.title))))));
  }
  return out;
}

function peekHintBanner(app) {
  if (!app.S.settings || app.S.settings.peekHintSeen) return null;
  const bar = h("div", { class: "peek-hint" },
    h("span", {}, "💡 選手名を長押しすると、能力や成績が見られます"),
    h("button", {
      type: "button",
      class: "peek-hint-close",
      "aria-label": "案内を閉じる",
      onclick: () => {
        app.updateSettings({ peekHintSeen: true });
        bar.remove();
      },
    }, "×"));
  return bar;
}

export function statsScreen(app, params) {
  const G = app.S.G;
  const view = params.view || "me";
  const lg = params.lg ?? CONFIG.teams[heroOf(G).teamId].league;
  const cat = params.cat || (heroOf(G).role === "p" ? "era" : "avg");
  const go = (patch) => app.go("stats", { ...params, ...patch });
  const body = [seg([["me", "自分"], ["skills", "能力"], ["standings", "順位"], ["leaders", "ランク"], ["team", "球団"], ["rivals", "ライバル"], ["records", "📖 記録"]], view, (v) => go({ view: v, sub: undefined, teamId: undefined }), "seg-7")];
  const hint = peekHintBanner(app);
  if (hint) body.push(hint);
  if (view === "me") {
    const hasLegacy = !!G.legacy;
    const sub = params.sub === "years" || (hasLegacy && params.sub === "parent") ? params.sub : "season";
    const hero = heroOf(G);
    const prog = achievementProgress(hero);
    const albumCount = Array.isArray(hero?.life?.album) ? hero.life.album.length : 0;
    const meTabs = [["season", "今季"], ["years", "年度別"]];
    if (hasLegacy) meTabs.push(["parent", "👪 親との比較"]);
    body.push(seg(meTabs, sub, (v) => go({ sub: v })));
    body.push(h("div", { class: "me-entry-row" },
      h("button", {
        type: "button",
        class: "ach-entry-btn",
        onclick: () => app.go("achievements", { back: "stats", backParams: { view: "me", sub } }),
      },
      h("span", {}, `🏅 実績 ${prog.unlocked}/${prog.total}`),
      h("span", { class: "ach-entry-arrow" }, "›")),
      h("button", {
        type: "button",
        class: "ach-entry-btn album-entry-btn",
        onclick: () => app.go("album", { mode: "browse", page: 0, back: "stats", backParams: { view: "me", sub } }),
      },
      h("span", {}, `📷 アルバム ${albumCount}`),
      h("span", { class: "ach-entry-arrow" }, "›"))));
    body.push(...(sub === "parent" ? parentCompareView(G) : sub === "years" ? yearlyStats(G) : myStats(G)));
  } else if (view === "skills") {
    const p = heroOf(G);
    const m = p.life.mentor;
    const sub = params.sub === "skills" ? "skills" : "pot";
    body.push(seg([["pot", "能力"], ["skills", "特能・傾向"]], sub, (v) => go({ sub: v })));
    if (sub === "pot") {
      const ivChar = interviewCharacter(p, CONFIG);
      if (ivChar) {
        body.push(h("div", { class: "banner small" }, `🎤 キャラ：${ivChar.name}（お立ち台の決めぜりふあり）`));
      }
      if (p.role === "p" || p.twoWay) body.push(card("🌀 変化球", pitchChart(p)));
      body.push(potentialCard(p));
      const pl = p.life.practiceLog || { count: 0, great: 0, insight: 0, teach: 0 };
      body.push(card("🏋️ 練習の記録",
        h("div", { class: "practice-log-grid" },
          h("div", {}, h("span", { class: "muted small" }, "練習回数"), h("div", {}, `${pl.count || 0}回`)),
          h("div", {}, h("span", { class: "muted small" }, "大成功"), h("div", {}, `${pl.great || 0}回`)),
          h("div", {}, h("span", { class: "muted small" }, "ひらめき"), h("div", {}, `${pl.insight || 0}回`)),
          h("div", {}, h("span", { class: "muted small" }, "伝授"), h("div", {}, `${pl.teach || 0}回`)))));
      body.push(card("🎓 先輩", m
        ? [h("p", { class: "small" },
          h("span", { class: "icon-label" },
            peekName(m.id, m.name), `（得意：${abilityName(m.bestKey)}）`,
            G.L?.players?.[m.id]?.captain ? itemIcon("captain", 16, { teamId: p.teamId, ariaLabel: "キャプテン", decorative: false }) : null)),
          meter("親密度", m.affinity),
          h("p", { class: "muted small", style: "margin:6px 0 0" }, "食事・自主トレ・一緒にプレーで親密度がたまり、満タンで指導を受けられる")]
        : h("p", { class: "muted small" }, `今は、指導してくれる先輩（32歳以上の${p.role === "p" ? "投手" : "野手"}）がいない`)));
    } else {
      body.push(card("✨ 特殊能力", skillTable(p)));
      body.push(h("p", { class: "muted small", style: "margin:0 4px 8px" }, "練習を続けると、まれにひらめいて関係する特殊能力のきっかけがたまります。最大（100）に届いた能力の練習でも、ときどきたまります。仲間との練習で伝授されることもあります。"));
      body.push(card("📋 作戦の傾向", tendencyTable(p, {
        canChange: canHoldMeeting(G),
        onMeet: () => app.go("meeting", { back: "stats", backParams: { view: "skills", sub: "skills" } }),
        periodText: meetingPeriodLabel(),
      })));
    }
  }
  else if (view === "team") body.push(...teamRosterView(app, G, params));
  else if (view === "rivals") body.push(...rivalsView(app, G));
  else if (view === "records") body.push(...recordsView(G));
  else if (view === "standings") {
    const level = params.level || "rec";
    body.push(seg([["rec", "一軍"], ["farmRec", "二軍"]], level, (v) => go({ level: v })));
    body.push(standingsView(G, level, (tid) => go({ view: "team", teamId: tid, sub: level === "farmRec" ? "farm" : "lineup" })));
  } else {
    body.push(seg(CONFIG.leagues.map((l) => [l.id, l.name]), lg, (v) => go({ lg: v })));
    // 主人公の役割の部門を先に並べる
    const mine = heroOf(G).role;
    body.push(h("div", { class: "chips-scroll" }, [...CATEGORIES.filter((c) => c.role === mine), ...CATEGORIES.filter((c) => c.role !== mine)].map((c) =>
      h("button", { type: "button", class: "chip-btn", "aria-pressed": String(c.id === cat), onclick: () => go({ cat: c.id }) }, c.name))));
    body.push(leadersView(G, lg, cat));
  }
  return { title: "成績", sub: weekLabel(G.L.year, G.week), body };
}

// ---------------------------------------------------------------- 新聞（コマイスポーツ）とできごと

/** 号の日付を短く：今年なら「8月第1週」、前の年なら「2年目8月」 */
function shortDate(G, x) {
  const l = weekLabel(x.year, Math.min(x.week, weeksPerYear(CONFIG) - 1));
  const m = /^(\d+)年目 (\d+)月 第(\d+)週$/.exec(l);
  if (!m) return l;
  return x.year === G.L.year ? `${m[2]}月第${m[3]}週` : `${m[1]}年目${m[2]}月`;
}

function paperContextPlayers(G) {
  const p = heroOf(G);
  const out = [p];
  const m = p.life?.mentor && G.L?.players?.[p.life.mentor.id];
  if (m) out.push(m);
  const rv = heroRivals(G);
  if (rv?.list) {
    for (const r of rv.list) {
      const rp = rivalPlayer(G, r);
      if (rp) out.push(rp);
    }
  }
  return out;
}

function issueFront(G, x, fast = false) {
  const p = heroOf(G);
  const contextPlayers = paperContextPlayers(G);
  return [
    h("section", { class: "paper" },
      h("div", { class: "paper-mast" }, h("span", { class: "paper-name" }, PAPER_NAME), h("span", { class: "paper-date" }, `${weekLabel(x.year, Math.min(x.week, weeksPerYear(CONFIG) - 1))}${x.kind === "weekly" ? "・週末号" : ""}`)),
      // 見出しは空白で区切った語句ごとに改行する（「首位シ／トラス」のように名前の途中で切れないように）
      // いちばん長い語句が1行に収まるように、文字を小さくする（全角1文字＝1em として、紙面の幅から決める）
      (() => {
        const phrases = x.head.split(/[ 　]+/);
        const len = Math.max(...phrases.map((t) => [...t].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.6 : 1), 0)));
        return h("h2", { class: "paper-head" + (x.pr <= 3 ? " big" : ""), style: `--head-len:${len.toFixed(1)}` }, phrases.map((t) => h("span", { class: "phrase" }, linkPlayerNames(t, G, { contextPlayers }))));
      })(),
      paperArtView(x, p, { fast }),
      h("p", { class: "paper-sub" }, linkPlayerNames(x.sub, G, { contextPlayers })),
      h("div", { class: "paper-body" }, x.body.map((t) => h("p", {}, linkPlayerNames(t, G, { contextPlayers })))),
      (() => {
        const mEl = mascotIcon(p.teamId, 36, { pose: x.pr <= 2 ? "cheer" : "normal" });
        const mName = mascotName(p.teamId);
        return h("div", { class: mEl ? "paper-box has-mascot" : "paper-box" },
          h("div", { class: "paper-box-main" },
            h("strong", {}, peekName(p.id, p.name), `（${teamShort(p.teamId)}）`),
            x.box.today ? h("div", {}, `今日：${x.box.today}`) : null,
            h("div", {}, `今季：${x.box.season}`)),
          mEl ? h("div", { class: "paper-mascot" }, mEl, mName ? h("span", { class: "paper-mascot-name" }, mName) : null) : null);
      })()),
  ];
}

function issueInside(G, x) {
  const p = heroOf(G);
  const out = [];
  if (x.scores && x.scores.length) {
    out.push(card("⚾ この日の試合", h("table", { class: "table" }, h("tbody", {}, x.scores.map(([a, as, hm, hs]) =>
      h("tr", { class: a === p.teamId || hm === p.teamId ? "me" : "" }, h("td", {}, teamShort(a)), h("td", {}, as), h("td", { style: "text-align:center" }, "-"), h("td", {}, hs), h("td", {}, teamShort(hm))))))));
  }
  if (x.standings) {
    out.push(card(`🏁 ${leagueName(CONFIG.teams[p.teamId].league)}`, h("table", { class: "table standings" }, h("tbody", {}, x.standings.map(([t, w, l, tie], i) =>
      h("tr", { class: t === p.teamId ? "me" : "" }, h("td", {}, `${i + 1} ${teamShort(t)}`), h("td", {}, `${w}勝${l}敗${tie ? tie + "分" : ""}`)))))));
  }
  if (x.leaders) {
    const NAME = { avg: "打率", hr: "本塁打", rbi: "打点", era: "防御率", w: "勝利", so: "奪三振" };
    out.push(card(x.leaders[0] && x.leaders[0][0] === "era" ? "📊 投手部門" : "📊 打撃部門", h("div", { class: "leaders3" }, x.leaders.map(([cat, list]) =>
      h("div", {}, h("div", { class: "muted small" }, NAME[cat]), list.map(([name, t, v, me]) => {
        const pid = me ? p.id : findPlayerIdByName(G.L, name, t);
        const fam = familyName(name);
        return h("div", { class: me ? "small up" : "small" }, peekName(pid, fam), ` ${v}`);
      }))))));
  }
  if (!out.length) out.push(card(null, h("p", { class: "muted small" }, "この号の中面はありません（節目の号は1面だけ残しています）")));
  return out;
}

export function newsScreen(app, params) {
  const G = app.S.G;
  const view = params.view || "front";
  const list = issueList(G);
  const cur = list.find((x) => x.id === params.issue) || list[0];
  const go = (patch) => app.go("news", { ...params, ...patch });
  const body = [seg([["front", "1面"], ["inside", "中面"], ["back", "過去の号"], ["log", "できごと"]], view, (v) => go({ view: v, page: 0 }))];
  if (view === "front" || view === "inside") {
    if (!cur) body.push(card(null, h("p", { class: "muted" }, "まだ新聞は出ていません。一軍の試合に出た日と、毎週末に発行されます。")));
    else body.push(...(view === "front" ? issueFront(G, cur, app.S?.settings?.speed === "fast") : issueInside(G, cur)));
  } else if (view === "back") {
    // 7号ずつ
    const PER = 7;
    const pages = Math.max(1, Math.ceil(list.length / PER));
    const page = Math.min(params.page || 0, pages - 1);
    body.push(h("section", { class: "card compact issue-list" }, list.length
      ? list.slice(page * PER, page * PER + PER).map((x) => h("button", { type: "button", class: "issue-row" + (cur && x.id === cur.id ? " on" : ""), onclick: () => go({ view: "front", issue: x.id }) },
        h("span", { class: "muted small" }, shortDate(G, x)), h("span", { class: x.pr <= 3 ? "issue-big" : "" }, x.head)))
      : h("p", { class: "muted" }, "まだありません")));
    if (pages > 1) body.push(h("div", { class: "btn-row" },
      button("← 新しい号", () => go({ page: page - 1 }), "btn small secondary", { disabled: page === 0 }),
      button(`古い号 →（${page + 1}/${pages}）`, () => go({ page: page + 1 }), "btn small secondary", { disabled: page >= pages - 1 })));
  } else {
    const log = (G.log || []).slice().reverse();
    const PER = 8;
    const pages = Math.max(1, Math.ceil(log.length / PER));
    const page = Math.min(params.page || 0, pages - 1);
    const contextPlayers = paperContextPlayers(G);
    body.push(card(null, log.length
      ? log.slice(page * PER, page * PER + PER).map((n) => h("div", { class: "news-item" }, h("div", { class: "when" }, weekLabel(n.year, Math.min(n.week, weeksPerYear(CONFIG) - 1))), `${NEWS_ICON[n.type] || ""} `, linkPlayerNames(n.text, G, { contextPlayers })))
      : h("p", { class: "muted" }, "まだ何もありません")));
    if (pages > 1) body.push(h("div", { class: "btn-row" },
      button("← 新しい", () => go({ page: page - 1 }), "btn small secondary", { disabled: page === 0 }),
      button(`古い →（${page + 1}/${pages}）`, () => go({ page: page + 1 }), "btn small secondary", { disabled: page >= pages - 1 })));
  }
  return { title: "新聞", sub: weekLabel(G.L.year, G.week), body };
}

// ---------------------------------------------------------------- 設定

export function settingsScreen(app) {
  const G = app.S.G;
  const st = app.S.settings;
  const p = G ? heroOf(G) : null;
  const isPitcher = p && p.role === "p";
  const hasPitch = p && (p.role === "p" || p.twoWay);
  const roster = getActiveRoster();
  const sum = rosterSummary(roster);
  const fileInput = h("input", {
    type: "file",
    accept: ".json,application/json",
    hidden: true,
    onchange: async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        validateRosterPack(data);
        saveCustomRoster(data);
        applyRosterPack(data);
        const s = rosterSummary(data);
        await alertDialog(`${s.label}（${s.teams}球団・${s.players}人）を読み込みました。新しく始める選手生活から反映されます。`);
        app.refresh();
      } catch (err) {
        await alertDialog(err && err.message ? err.message : "ファイルを読み込めませんでした");
      }
    },
  });

  return {
    title: "設定",
    body: [
      card(null,
        h("div", { class: "setting-row" }, h("span", {}, "⚾ 試合のモード"),
          seg([["auto", "おまかせ"], ["live", "実況"], ["direct", "指示"]], st.gameMode, (v) => {
            app.updateSettings({ gameMode: v }); app.refresh();
          })),
        h("p", { class: "muted small", style: "margin:2px 0 6px" }, (p && p.twoWay ? {
          auto: "試合は結果だけ。1週間分をまとめて見ます",
          live: "主人公の打席と登板ごとに実況します。降板のときは「もう1イニング」を頼めます",
          direct: "打席の指示と、登板時の配球・コース・勝負の方針を決めます。ピンチは1球ずつ",
        } : isPitcher ? {
          auto: "試合は結果だけ。1週間分をまとめて見ます",
          live: "主人公が投げる打者ごとに実況します。降板のときは「もう1イニング」を頼めます",
          direct: "打者ごとに配球・コース・勝負の方針を決めます。ピンチ（得点圏に走者）は1球ずつ",
        } : {
          auto: "試合は結果だけ。1週間分をまとめて見ます",
          live: "主人公の打席ごとに、カウントの流れと結果を実況します",
          direct: "主人公の打席の前に、狙い球・コース・打ち方・作戦を指示します",
        })[st.gameMode]),
        hasPitch ? h("div", { class: "setting-row" }, h("span", {}, "⚠️ ピンチ"),
          seg([["each", "1球ずつ"], ["auto", "おまかせ"]], st.pinchAuto ? "auto" : "each", (v) => { app.updateSettings({ pinchAuto: v === "auto" }); app.refresh(); })) : null,
        h("div", { class: "setting-row" }, h("span", {}, "⏩ 演出の速さ"),
          seg([["normal", "ふつう"], ["fast", "速い"]], st.speed, (v) => { app.updateSettings({ speed: v }); app.refresh(); })),
        h("div", { class: "setting-row" }, h("span", {}, "🔊 効果音"),
          seg([["on", "ON"], ["off", "OFF"]], st.sound === false ? "off" : "on", (v) => {
            const on = v === "on";
            app.updateSettings({ sound: on });
            setSfxEnabled(on);
            if (on) playSfx("pop");
            app.refresh();
          })),
        h("div", { class: "setting-row" }, h("span", {}, "⚔️ ライバル戦"),
          seg([["on", "見せる"], ["off", "見せない"]], st.showDuels === false ? "off" : "on", (v) => { app.updateSettings({ showDuels: v === "on" }); app.refresh(); })),
        h("p", { class: "muted small", style: "margin:2px 0 0" }, "おまかせでも、週のまとめにライバルとの打席の実況を出します")),
      card("🏟️ 球団データ",
        fileInput,
        sum
          ? [
              h("p", { class: "small" }, `読み込み中：${sum.label}（${sum.teams}球団・${sum.players}人）`),
              h("p", { class: "muted small" }, "新しく始める選手生活の12球団・2リーグが入れ替わります。"),
              h("div", { class: "btn-row", style: "margin-top:8px" },
                button("別のデータを読み込む", () => fileInput.click(), "btn small secondary"),
                button("外して架空に戻す", async () => {
                  if (!(await confirmDialog("読み込んだ球団データを外して、架空の12球団に戻しますか？", "架空に戻す"))) return;
                  deleteCustomRoster();
                  clearRosterPack();
                  app.refresh();
                }, "btn small danger")),
            ]
          : [
              h("p", { class: "small" }, "現在は架空の12球団です。"),
              h("p", { class: "muted small" }, "変換した球団データ（JSON）を読み込むと、12球団・2リーグを入れ替えて遊べます。"),
              h("div", { class: "btn-row", style: "margin-top:8px" },
                button("データ読み込み", () => fileInput.click(), "btn small secondary")),
            ]),
      G ? card("💾 セーブ",
        h("p", { class: "small" }, `セーブ ${app.S.slot + 1}：`, peekName(p.id, p.name), `（${teamShort(p.teamId)}・${statusLabel(p)}）`),
        h("p", { class: "muted small" }, (st.lastExport ? `最後に書き出した日：${new Date(st.lastExport).toLocaleDateString("ja-JP")}` : "まだ書き出していません") + "。毎週の終わりに自動で保存されます"),
        h("div", { class: "btn-row" },
          button("書き出す", () => showExport(app, G).then(() => app.refresh()), "btn small secondary"),
          button("読み込む", async () => {
            const r = await importDialog(app, app.S.slot);
            if (r) { app.S.G = r.G; app.S.flow = null; app.go("home"); }
          }, "btn small secondary"))) : null,
      G ? button("タイトルにもどる", () => app.toTitle(), "btn secondary") : button("もどる", () => app.go("title"), "btn secondary"),
    ],
  };
}
