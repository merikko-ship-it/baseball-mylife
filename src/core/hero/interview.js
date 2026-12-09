// ヒーローインタビュー（お立ち台）の計算と文章。DOM は使わない。
// src/core/rng.js のシード派生乱数を使い、本筋の G.rng は消費しない。
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { clamp } from "../league/player.js";
import { addFans, addImage } from "./life.js";
import { attachInterviewQuote } from "../newspaper.js";
import { addAlbum } from "./album.js";
import { familyName } from "../names.js";

export const TONE_IDS = ["humble", "hot", "funny"];
export const TONE_LABELS = {
  humble: "謙虚",
  hot: "熱血",
  funny: "お調子者",
};

/** 場面ごとの1問目（質問文＋3調子の答え）すべて本作オリジナル */
export const SCENE_TEXTS = {
  walkoff: {
    prompts: [
      "サヨナラの一打で試合を決めました！ 打席ではどんな気持ちでしたか？",
      "劇的な幕切れでした！ 最後の打席を振り返っていかがですか？",
    ],
    answers: {
      humble: [
        "みんながつないでくれたおかげで打てました！",
        "後ろに頼もしい仲間がいたので、楽に立てました！",
      ],
      hot: [
        "絶対に自分が決める、その一心で振り抜きました！",
        "みんなの気持ちが乗った一打です！ 最高です！",
      ],
      funny: [
        "早くお祝いの焼き肉が食べたくて振りました！",
        "自分が主役になる台本どおりの展開でしたね！",
      ],
    },
  },
  goAhead: {
    prompts: [
      "均衡を破る値千金の決勝打でした！ あの場面、狙いはありましたか？",
      "勝利に直結する見事な一打でした！ どんな思いで打ちましたか？",
    ],
    answers: {
      humble: [
        "チャンスを作ってくれた仲間に感謝したいです！",
        "次の打者につなぐことだけを考えて振りました！",
      ],
      hot: [
        "ここで打たなきゃ自分じゃないと、気合で打ちました！",
        "絶対に点を取ってやるという気持ちで食らいつきました！",
      ],
      funny: [
        "お腹が空いていたので、早めに決めたかったんです！",
        "相手投手の球が今日だけ止まって見えました！",
      ],
    },
  },
  homerun: {
    prompts: [
      "スタンドへ運ぶ豪快な一発でした！ 手ごたえはいかがでしたか？",
      "打った瞬間の手ごたえはどうでしたか？ 素晴らしい本塁打でした！",
    ],
    answers: {
      humble: [
        "しっかり自分のスイングを心がけた結果だと思います！",
        "コーチや仲間の支えがあって打てた一本です！",
      ],
      hot: [
        "完璧な感触でした！ 全身の力を込めました！",
        "スタンドの声援が打球を運んでくれました！",
      ],
      funny: [
        "打った瞬間、自分も拍手しそうになりました！",
        "風向きまで味方につけるのが、自分の持ち味です！",
      ],
    },
  },
  threeHits: {
    prompts: [
      "猛打賞の大活躍で打線を引っ張りました！ バッティングの調子はいかがですか？",
      "今日は何本もヒットが出ましたね！ 好調の秘密を教えてください！",
    ],
    answers: {
      humble: [
        "一打席ずつ落ち着いて向き合えたのがよかったです！",
        "まだ課題も多いので、また練習からやり直します！",
      ],
      hot: [
        "今の自分ならどんな球でも打てる気がします！",
        "相手が誰だろうと、真っ向から打ち崩します！",
      ],
      funny: [
        "バットが勝手にボールを追いかけてくれました！",
        "明日の分まで打っちゃったかもしれませんね！",
      ],
    },
  },
  firstRecord: {
    prompts: [
      "記念すべきプロ初記録を達成しました！ 今のお気持ちを聞かせてください！",
      "プロとして忘れられない一日になりましたね！ 今の率直な思いは？",
    ],
    answers: {
      humble: [
        "ここまで支えてくれた家族と仲間に届けたいです！",
        "まだ一歩目なので、浮かれずに次を見据えます！",
      ],
      hot: [
        "やっとスタートラインです！ もっと上を目指します！",
        "この喜びを力に変えて、まだまだ暴れますよ！",
      ],
      funny: [
        "記念ボールは枕元に飾って一緒に寝ようと思います！",
        "緊張しすぎて足の震えがまだ止まってません！",
      ],
    },
  },
  shutout: {
    prompts: [
      "相手打線をねじ伏せる圧巻の投球でした！ マウンドでの手ごたえは？",
      "最後まで堂々としたピッチングでした！ 今日の投球を振り返ってどうですか？",
    ],
    answers: {
      humble: [
        "キャッチャーのリードと野手の守りに助けられました！",
        "後ろの守備を信じて、一球ずつ丁寧に投げました！",
      ],
      hot: [
        "絶対に一人で投げ切るつもりでマウンドに上がりました！",
        "一球たりとも引かない気持ちで腕を振り続けました！",
      ],
      funny: [
        "ベンチに帰りたくなくて、ずっと投げてました！",
        "実はマウンドから見る景色が気持ちよすぎたんです！",
      ],
    },
  },
  pitchWin: {
    prompts: [
      "チームに勝利を呼び込む見事なピッチングでした！ 今日の調子はいかがでしたか？",
      "緊迫した場面を抑えきりましたね！ マウンドでは何を意識しましたか？",
    ],
    answers: {
      humble: [
        "打線が点を取ってくれたので、落ち着いて投げられました！",
        "キャッチャーの構えたミットめがけて投げただけです！",
      ],
      hot: [
        "気持ちで負けたら終わりだと思って腕を振りました！",
        "チームの連勝のために、全力で立ち向かいました！",
      ],
      funny: [
        "今日は球の機嫌がとてもよくて助かりました！",
        "マウンドで鼻歌を歌うくらい余裕がありましたよ！",
      ],
    },
  },
  twoWay: {
    prompts: [
      "投げては好投、打っては快音と一人二役の活躍でした！ 体力面は大丈夫ですか？",
      "マウンドでも打席でも輝きを放ちました！ 今日の試合を振り返っていかがですか？",
    ],
    answers: {
      humble: [
        "どちらも中途半端にならないよう、支えてくれる皆に感謝です！",
        "周囲のサポートのおかげで思い切りプレーできています！",
      ],
      hot: [
        "投げるのも打つのも、チームの勝利のためなら疲れません！",
        "二役とも全力でやり切るのが自分の流儀です！",
      ],
      funny: [
        "移動のぶんだけ他の選手より歩数が多いんです！",
        "ユニフォームが汚れやすくて洗濯が大変ですよ！",
      ],
    },
  },
  milestone: {
    prompts: [
      "節目の記録に到達した試合で勝利を飾りました！ 今の気持ちはいかがですか？",
      "大きな節目を迎えましたね！ 記録と勝利、両方をつかんでどうですか？",
    ],
    answers: {
      humble: [
        "長く使ってくれた首脳陣と、支えてくれた皆のおかげです！",
        "数字に恥じないプレーを、これからも続けていきます！",
      ],
      hot: [
        "ここは通過点です！ もっと大きな数字を刻み続けます！",
        "応援してくれる人のためにも、まだまだ止まりません！",
      ],
      funny: [
        "花束をもらう練習は昨日からバッチリでした！",
        "次の記録まであと少しなので、お祝い用意してくださいね！",
      ],
    },
  },
  recordBreak: {
    prompts: [
      "歴史的なリーグ記録を塗り替えました！ 達成した瞬間の気持ちはいかがですか？",
      "記録の本に名前が刻まれる大偉業です！ 今のお気持ちを聞かせてください！",
    ],
    answers: {
      humble: [
        "ここまで支えてくれた仲間とファンのみなさんに感謝したいです！",
        "数字を意識しすぎず、一戦一戦を大事にしてきた結果だと思います！",
      ],
      hot: [
        "最高の気分です！ 自分の限界はまだ先にあると信じていました！",
        "みんなの声援が背中を押してくれました！ もっと高い数字を目指します！",
      ],
      funny: [
        "記録の本に太字で書いてもらえるよう、球団にお願いしておきます！",
        "記念のボールは、誰にも触られない金庫にしまっておきますね！",
      ],
    },
  },
  anniversary: {
    prompts: [
      "球団の節目となる周年記念試合で見事な勝利を飾りました！ 特別ユニフォームでの試合はいかがでしたか？",
      "満員のスタンドが祝福する周年記念試合で躍動しました！ 今の気持ちを聞かせてください！",
    ],
    answers: {
      humble: [
        "球団の歴史を築いてこられた先輩方とファンに、勝利を届けられてホッとしています！",
        "重みのあるユニフォームを着て、チーム一丸で勝てたことが一番うれしいです！",
      ],
      hot: [
        "この記念の一戦は絶対に勝つと決めていました！ 最高の景色です！",
        "球団の新しい歴史をここからまた作っていきます！ 応援ありがとうございました！",
      ],
      funny: [
        "記念ユニフォームが似合っていたおかげで、いつもより動きが軽かったです！",
        "次の10年後もまたこのお立ち台に立てるように、まだまだ頑張りますね！",
      ],
    },
  },
};

/** 2問目：ファンや今後についての質問 */
export const Q2_PROMPTS = [
  "最後に、球場とテレビの前で応援してくれたファンへひとことお願いします！",
  "次の試合に向けて、応援してくれているファンへメッセージをお願いします！",
  "これからも熱い戦いが続きます。ファンのみなさんにひとことどうぞ！",
];

/** 2問目：共通の答え（各調子5つ以上） */
export const Q2_ANSWERS = {
  humble: [
    "応援が力になりました。明日もチーム一丸で戦います！",
    "いつも支えてくださりありがとうございます。また全力で頑張ります！",
    "ファンのみなさんの声援に恥じないよう、一戦一戦を大切にします！",
    "今日の勝ちを次につなげられるよう、しっかり準備します！",
    "みなさんの応援があってこその勝利です。本当に感謝しています！",
    "これからも謙虚に、ひとつずつ勝利を積み重ねていきます！",
  ],
  hot: [
    "優勝目指して突き進みます！ これからも熱い声援をお願いします！",
    "もっとすごいプレーで球場を沸かせます！ 応援よろしくお願いします！",
    "どんな相手にも負けません！ 全力で勝ちを取りにいきます！",
    "みなさんの声援が背中を押してくれます！ 次の試合も勝ちます！",
    "ここから連勝街道を走ります！ 一緒に頂点を見にいきましょう！",
    "魂のこもったプレーで、必ず期待に応えてみせます！",
  ],
  funny: [
    "明日も自分の活躍を見に来てください！ 損はさせませんよ！",
    "拍手が足りないと寂しいので、次は倍の声援をお願いしますね！",
    "今日みたいに勝てば、自分のトークもどんどん冴えますよ！",
    "帰りにグッズを買ってくれたら、明日も打てる気がします！",
    "みなさんの笑顔が自分のエネルギーです！ 明日も笑わせますよ！",
    "お立ち台に立つ準備はいつでもできてるので、また呼んでください！",
  ],
};

/** キャラ成立後の決めぜりふ（各キャラ3つ・完全オリジナル） */
export const SIGNATURE_ANSWERS = {
  humble: [
    "明日も一番にグラウンドへ来ます！",
    "一歩ずつ、またチームのために積み上げます！",
    "この一勝を胸に、また明日から泥くさくいきます！",
  ],
  hot: [
    "ここから一気に頂点まで駆け上がります！",
    "魂込めて、次の試合も全員で勝ちにいきます！",
    "もっと熱い試合を、この球場で必ず見せます！",
  ],
  funny: [
    "今夜はみんなでおいしいもの食べましょう！",
    "次のヒーローも自分で予約しておきますね！",
    "スタンドの笑顔、全部お持ち帰りします！",
  ],
};

const pickOne = (rng, arr) => (rng && typeof rng.pick === "function" ? rng.pick(arr) : arr[0]);

function formatSigned(n) {
  const rounded = Math.round(n * 10) / 10;
  return rounded >= 0 ? `+${rounded}` : `−${Math.abs(rounded)}`;
}

/**
 * ヒーローインタビューの記録オブジェクトを保証する（古いセーブ互換、rng 非消費）
 */
export function ensureInterview(p) {
  if (!p || !p.life) return null;
  const iv = p.life.interview;
  if (!iv || typeof iv !== "object") {
    p.life.interview = { humble: 0, hot: 0, funny: 0, count: 0 };
  } else {
    if (!Number.isFinite(iv.humble)) iv.humble = 0;
    if (!Number.isFinite(iv.hot)) iv.hot = 0;
    if (!Number.isFinite(iv.funny)) iv.funny = 0;
    if (!Number.isFinite(iv.count)) iv.count = 0;
  }
  return p.life.interview;
}

/**
 * 現在のインタビューキャラを返す（まだ成立していなければ null）
 */
export function interviewCharacter(p, cfg = CONFIG) {
  const iv = p?.life?.interview;
  if (!iv || typeof iv !== "object") return null;
  const C = cfg.interview || CONFIG.interview;
  const threshold = C.characterThreshold ?? 5;
  let bestVal = -Infinity;
  const leaders = [];
  for (const id of TONE_IDS) {
    const v = Number(iv[id]) || 0;
    if (v > bestVal) {
      bestVal = v;
      leaders.length = 0;
      leaders.push(id);
    } else if (v === bestVal) {
      leaders.push(id);
    }
  }
  if (bestVal < threshold || !leaders.length) return null;
  const bestId = iv.lastTone && leaders.includes(iv.lastTone) ? iv.lastTone : leaders[0];
  const def = C.characters?.[bestId];
  return def ? { id: def.id, name: def.name, short: def.short } : null;
}

/**
 * 1試合がヒーローインタビュー対象かを判定し、場面と基本ファン数を返す
 */
export function detectHeroScene(p, game, cfg = CONFIG) {
  if (!p || !game) return null;
  if (game.level !== "active") return null;
  if (game.kind !== "league" && game.kind !== "interleague") return null;
  const r = game.result;
  const f = game.facts;
  if (!r || !f) return null;

  const mine = r.home === p.teamId ? r.homeScore : r.awayScore;
  const theirs = r.home === p.teamId ? r.awayScore : r.homeScore;
  if (!(mine > theirs) || r.tie) return null;

  const bLine = p.role === "p" ? (game.heroSubLine || null) : game.heroLine;
  const pLine = p.role === "p" ? game.heroLine : (game.heroSubLine || null);
  const scenes = (cfg.interview || CONFIG.interview).scenes;

  let sceneKey = null;
  let textKey = null;
  let sceneLabel = "";

  if (f.perfect || f.noHitter) {
    sceneKey = "perfect";
    textKey = "shutout";
    sceneLabel = f.perfect ? "完全試合" : "ノーヒットノーラン";
  } else if (f.walkoff) {
    sceneKey = "walkoff";
    textKey = "walkoff";
    sceneLabel = f.walkoffHr ? "サヨナラ本塁打" : "サヨナラ打";
  } else if (
    p.twoWay &&
    f.pitched &&
    pLine &&
    bLine &&
    ((pLine.w > 0 && (bLine.hr > 0 || bLine.h >= 3 || f.goAhead)) ||
      ((f.shutout || f.cg || f.k10) && bLine.h >= 2))
  ) {
    sceneKey = "twoWay";
    textKey = "twoWay";
    sceneLabel = "投打の活躍";
  } else if (f.shutout || f.cg || f.k10) {
    sceneKey = "shutout";
    textKey = "shutout";
    sceneLabel = f.shutout ? "完封勝利" : f.k10 ? "二桁奪三振の快投" : "完投勝利";
  } else if (f.firstWin || f.firstSave || f.firstHr || f.firstHit) {
    sceneKey = "firstRecord";
    textKey = "firstRecord";
    sceneLabel = f.firstWin ? "プロ初勝利" : f.firstSave ? "プロ初セーブ" : f.firstHr ? "プロ初本塁打" : "プロ初安打";
  } else if (bLine && bLine.hr >= 2) {
    sceneKey = "multiHr";
    textKey = "homerun";
    sceneLabel = `${bLine.hr}本塁打`;
  } else if (bLine && bLine.h >= 3) {
    sceneKey = "threeHits";
    textKey = "threeHits";
    sceneLabel = `猛打賞（${bLine.h}安打）`;
  } else if (f.goAhead) {
    sceneKey = "goAhead";
    textKey = "goAhead";
    sceneLabel = "決勝打";
  } else if (bLine && bLine.hr >= 1) {
    sceneKey = "homerun";
    textKey = "homerun";
    sceneLabel = "本塁打";
  } else if (pLine && ((pLine.w > 0 && pLine.r <= 3) || (pLine.sv > 0 && pLine.r === 0))) {
    sceneKey = "pitchWin";
    textKey = "pitchWin";
    sceneLabel = pLine.w > 0 ? "好投で勝利" : "無失点セーブ";
  } else if (Array.isArray(f.milestones) && f.milestones.length > 0) {
    sceneKey = "milestone";
    textKey = "milestone";
    sceneLabel = String(f.milestones[0]);
  } else if (game.anniversary && ((bLine && bLine.pa > 0) || (pLine && pLine.g > 0))) {
    sceneKey = "anniversary";
    textKey = "anniversary";
    sceneLabel = `${game.anniversary.years}周年記念試合の活躍`;
  }

  if (!sceneKey) return null;
  const def = scenes[sceneKey] || { priority: 40, baseFans: 500 };
  let priority = def.priority;
  let baseFans = def.baseFans;
  if (game.anniversary) {
    if (sceneKey !== "anniversary") {
      priority += 20;
      const mul = cfg.teamEvents?.anniversary?.interviewFansMul ?? 1.5;
      baseFans = Math.round(baseFans * mul);
      sceneLabel = `${sceneLabel}（${game.anniversary.years}周年記念試合）`;
    }
  }
  return {
    sceneKey,
    textKey,
    priority,
    baseFans,
    sceneLabel,
    anniversary: game.anniversary || null,
  };
}

/**
 * 1週間の試合結果からヒーローインタビュー対象を最大1試合選び、質問と選択肢を組み立てる
 */
export function pickInterview(G, weekGames, cfg = CONFIG, opts = {}) {
  if (!G || !G.L || !Array.isArray(weekGames) || !weekGames.length) return null;
  const p = G.L.players[G.heroId];
  if (!p) return null;

  let best = null;
  for (const g of weekGames) {
    const det = detectHeroScene(p, g, cfg);
    if (!det) continue;
    if (
      !best ||
      det.priority > best.priority ||
      (det.priority === best.priority && det.baseFans >= best.baseFans)
    ) {
      best = { ...det, game: g };
    }
  }
  if (!best) return null;

  if (opts.recordBreaks && opts.recordBreaks.length > 0) {
    const recDef = (cfg.interview || CONFIG.interview).scenes?.recordBreak;
    best.sceneKey = "recordBreak";
    best.textKey = "recordBreak";
    best.sceneLabel = "記録達成";
    best.baseFans = Math.max(best.baseFans, recDef?.baseFans ?? 2500);
  }

  const rng = Rng.fromSeed(`${G.seed || "iv"}-interview-${G.L.year}-${G.week}-${best.game.day ?? best.sceneKey}`);
  const sceneText = SCENE_TEXTS[best.textKey] || SCENE_TEXTS.homerun;
  const q1Choices = TONE_IDS.map((tone) => ({
    tone,
    label: TONE_LABELS[tone],
    text: pickOne(rng, sceneText.answers[tone]),
  }));
  const q1 = {
    prompt: pickOne(rng, sceneText.prompts),
    choices: q1Choices,
  };

  const char = interviewCharacter(p, cfg);
  const q2Choices = TONE_IDS.map((tone) => ({
    tone,
    label: TONE_LABELS[tone],
    text: pickOne(rng, Q2_ANSWERS[tone]),
  }));
  if (char) {
    const sigList = SIGNATURE_ANSWERS[char.id] || SIGNATURE_ANSWERS.humble;
    q2Choices.push({
      tone: "signature",
      charTone: char.id,
      label: `★ ${char.name}`,
      text: pickOne(rng, sigList),
      isSignature: true,
    });
  }
  const q2 = {
    prompt: pickOne(rng, Q2_PROMPTS),
    choices: q2Choices,
  };

  const r = best.game.result;
  const oppId = r.home === p.teamId ? r.away : r.home;
  const oppName = cfg.teams?.[oppId]?.nickname || "";
  const mine = r.home === p.teamId ? r.homeScore : r.awayScore;
  const theirs = r.home === p.teamId ? r.awayScore : r.homeScore;

  return {
    sceneId: best.sceneKey,
    sceneLabel: best.sceneLabel,
    baseFans: best.baseFans,
    oppTeamId: oppId,
    oppName,
    score: `${mine}-${theirs}`,
    issueId: best.game.issueId ?? null,
    weeklyIssueId: null,
    anniversary: best.anniversary || null,
    character: char,
    questions: [q1, q2],
    answered: false,
    auto: false,
    result: null,
  };
}

function resolveQuestionChoice(q, sel) {
  if (!q || !Array.isArray(q.choices)) return null;
  if (typeof sel === "number") return q.choices[sel] || null;
  if (typeof sel === "string") return q.choices.find((c) => c.tone === sel) || null;
  if (sel && typeof sel === "object") return sel;
  return null;
}

/**
 * ヒーローインタビューの回答を適用し、ファン・やる気・信頼・イメージ・キャラを更新する
 */
export function answerInterview(p, choice, cfg = CONFIG) {
  const iv = ensureInterview(p);
  if (!iv) throw new Error("選手データに life がありません");
  const C = cfg.interview || CONFIG.interview;
  const charBefore = interviewCharacter(p, cfg);
  const isFunnyChar = charBefore?.id === "funny";

  let t1 = "humble";
  let t2 = "humble";
  let isSignature = false;
  let baseFans = 500;
  let quote = "";
  let interview = null;

  if (typeof choice === "string") {
    const tone = TONE_IDS.includes(choice) ? choice : "humble";
    t1 = tone;
    t2 = tone;
  } else if (choice && typeof choice === "object") {
    interview = choice.interview || null;
    baseFans = choice.baseFans ?? interview?.baseFans ?? 500;
    if ("q1" in choice || "q2" in choice) {
      const q1Obj = resolveQuestionChoice(interview?.questions?.[0], choice.q1);
      const q2Obj = resolveQuestionChoice(interview?.questions?.[1], choice.q2);
      const rawT1 = q1Obj?.tone || (TONE_IDS.includes(choice.q1) ? choice.q1 : "humble");
      t1 = TONE_IDS.includes(rawT1) ? rawT1 : "humble";
      isSignature = !!(choice.signature || q2Obj?.isSignature || q2Obj?.tone === "signature" || choice.q2 === "signature");
      const rawT2 = isSignature
        ? (q2Obj?.charTone || choice.charTone || charBefore?.id || "humble")
        : (q2Obj?.tone || (TONE_IDS.includes(choice.q2) ? choice.q2 : t1));
      t2 = TONE_IDS.includes(rawT2) ? rawT2 : t1;
      quote = choice.quote || (isSignature ? (q2Obj?.text || "") : (q1Obj?.text || q2Obj?.text || ""));
    } else {
      isSignature = !!(choice.signature || choice.isSignature || choice.tone === "signature");
      const rawTone = isSignature
        ? (choice.charTone || charBefore?.id || "humble")
        : (TONE_IDS.includes(choice.tone) ? choice.tone : "humble");
      t1 = rawTone;
      t2 = rawTone;
      quote = choice.quote || choice.text || "";
    }
  }

  const c1 = C.tones[t1] || C.tones.humble;
  const c2 = C.tones[t2] || C.tones.humble;
  const fansMul = isSignature ? (C.signatureFansMul ?? 2.0) : (c1.fansMul + c2.fansMul) / 2;
  const rawFans = Math.round(baseFans * fansMul);

  const fansBefore = p.life.fans || 0;
  const fanMilestones = addFans(p, rawFans, cfg);
  const fansDelta = p.life.fans - fansBefore;

  const motGain = (C.baseMotivation ?? 5) + Math.round((c1.motivation + c2.motivation) / 2);
  const motBefore = p.life.motivation || 0;
  p.life.motivation = clamp(motBefore + motGain, cfg.motivation.min, cfg.motivation.max);
  const motivationDelta = Math.round((p.life.motivation - motBefore) * 10) / 10;

  const trustGain = (c1.trust + c2.trust) / 2;
  const trustBefore = p.life.trust || 0;
  if (trustGain !== 0) p.life.trust = clamp(trustBefore + trustGain, 0, 100);
  const trustDelta = Math.round((p.life.trust - trustBefore) * 10) / 10;

  const img1 = t1 === "funny" && isFunnyChar ? 0 : c1.image;
  const img2 = t2 === "funny" && isFunnyChar ? 0 : c2.image;
  const imageGain = (img1 + img2) / 2;
  const imgBefore = p.life.image ?? cfg.life.image.start;
  if (imageGain !== 0) addImage(p, imageGain, cfg);
  const imageDelta = Math.round(((p.life.image ?? imgBefore) - imgBefore) * 10) / 10;

  iv.count += 1;
  iv[t1] += 0.5;
  iv[t2] += 0.5;
  iv.lastTone = t2;

  const charAfter = interviewCharacter(p, cfg);
  const charUnlocked = charAfter && (!charBefore || charBefore.id !== charAfter.id) ? charAfter : null;
  if (charUnlocked) {
    const ivYear = (choice && typeof choice === "object" ? (choice.year ?? choice.interview?.year) : null) ?? 1;
    const ivWeek = (choice && typeof choice === "object" ? (choice.week ?? choice.interview?.week) : null) ?? 0;
    addAlbum(p, {
      year: ivYear,
      age: p.age,
      week: ivWeek,
      kind: "interviewChar",
      title: `${familyName(p.name)}、「${charUnlocked.name}」の愛称が定着！`,
      text: `お立ち台での受け答えから「${charUnlocked.name}」のキャラクターがファンに親しまれるようになった。`,
    }, cfg);
  }
  if (interview?.anniversary) {
    const ivYear = (choice && typeof choice === "object" ? (choice.year ?? choice.interview?.year) : null) ?? 1;
    const ivWeek = (choice && typeof choice === "object" ? (choice.week ?? choice.interview?.week) : null) ?? 0;
    addAlbum(p, {
      year: ivYear,
      age: p.age,
      week: ivWeek,
      kind: "anniversaryHero",
      title: `${familyName(p.name)}、${interview.anniversary.years}周年記念試合のヒーローに！`,
      text: `記念ユニフォームで臨んだ球団創設${interview.anniversary.years}周年記念試合で勝利に貢献し、満員のスタンドの前でお立ち台に立った。`,
    }, cfg);
  }

  const parts = [];
  if (fansDelta !== 0 || rawFans === 0) parts.push(`ファン ${fansDelta >= 0 ? "+" : "−"}${Math.abs(fansDelta).toLocaleString("ja-JP")}`);
  if (motivationDelta !== 0) parts.push(`やる気 ${formatSigned(motivationDelta)}`);
  if (trustDelta !== 0) parts.push(`信頼 ${formatSigned(trustDelta)}`);
  if (imageDelta !== 0) parts.push(`イメージ ${formatSigned(imageDelta)}`);

  const result = {
    tone1: t1,
    tone2: t2,
    isSignature,
    quote,
    fansDelta,
    fanMilestones,
    motivationDelta,
    trustDelta,
    imageDelta,
    characterBefore: charBefore,
    characterAfter: charAfter,
    charUnlocked,
    summaryText: parts.join("・"),
  };

  if (interview) {
    interview.answered = true;
    interview.result = result;
  }
  return result;
}

/**
 * おまかせ・まとめて進める用：キャラの調子（なければ謙虚）で自動回答し、新聞に一言を載せる
 */
export function autoAnswerInterview(G, interview, cfg = CONFIG) {
  if (!G || !G.L || !interview) return null;
  const p = G.L.players[G.heroId];
  if (!p) return null;
  const char = interviewCharacter(p, cfg);
  const tone = char ? char.id : "humble";
  const q1 = interview.questions?.[0]?.choices?.find((c) => c.tone === tone) || tone;
  const q2 = interview.questions?.[1]?.choices?.find((c) => c.tone === tone) || tone;
  const res = answerInterview(p, { interview, q1, q2, year: G.L?.year ?? 1, week: G.week ?? 0 }, cfg);
  interview.auto = true;
  if (res.quote) attachInterviewQuote(G, interview, res.quote);
  return res;
}
