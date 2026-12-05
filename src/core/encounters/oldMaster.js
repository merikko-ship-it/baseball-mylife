// 出会いイベント 1人目「山奥のおっさん」（T-039）：純データと会話文生成（hero/ を import しない）

const ABILITY_PITCHES = {
  velocity: "「わしは昔、160キロを投げとった。お主の球速を一段引き上げてやれるぞ。」",
  control: "「わしは現役のころ、針の穴を通す制球が自慢じゃった。お主のコントロールを鍛えてやれる。」",
  stamina: "「わしは昔、完投の山を築いた男じゃ。お主のスタミナを底上げしてやれるぞ。」",
  breaking: "「わしは昔、打者の手元で消える変化球を投げとった。お主の変化球に磨きをかけてやれる。」",
  contact: "「わしは昔、どんな球も芯でとらえる打者じゃった。お主のミートを鍛えてやれるぞ。」",
  power: "「わしは昔、場外へ何本も叩き込んだものじゃ。打球を遠くへ飛ばすコツ、つまりパワーを鍛えてやれる。」",
  speed: "「わしは昔、盗塁王を何度も獲った韋駄天じゃ。お主の走力を鍛えてやれるぞ。」",
  arm: "「わしは昔、外野から矢のような送球を投げとった。お主の肩力を鍛えてやれる。」",
  fielding: "「わしは昔、鉄壁の守りで鳴らしたものじゃ。お主の守備力を鍛えてやれるぞ。」",
  mental: "「わしは昔、大舞台ほど燃える男じゃった。お主の精神力を鍛えてやれるぞ。」",
};

const SUCCESS_LINES = [
  "「よう耐えた。さすが見どころがあるやつじゃ。来季の活躍を楽しみにしておるぞ。」",
  "「ほれ見ろ、ひと皮むけた顔をしとるわい。山を下りても気を抜くなよ。」",
  "「見事な根性じゃった。お主ならまだまだ上を目指せるぞ。」",
];

const FAIL_INJURY_LINES = [
  "「今のお主には、まだ早すぎたか…無理をさせてしまったのう。」",
  "「やりすぎたか…わしの目も曇ってきたかのう。まずは体を整えることじゃ。」",
];

const FAIL_ABILITY_LINES = [
  "「むう…少し厳しすぎたかのう。焦らず基本から立て直すのじゃ。」",
  "「今のお主には、まだ早すぎたか…一度リズムを整えて出直すがよい。」",
];

export const OLD_MASTER_ENCOUNTER = {
  id: "oldMaster",
  fixedIdentity: true,
  goodOnly: true,
  badChance: 0,
  repeatable: true,
  name: "山奥のおっさん",
  meetName: "謎のおっさん",
  roleLabel: "山奥のおっさん",
  face: { kind: "oldMaster", seed: "mountain-master", variant: "hanten" },
  meetPhases: (cfg) => cfg.mountainCamp?.meetPhases || ["exhibition", "seasonFirst", "interleague", "allStar", "seasonSecond"],
  meetChance: (cfg) => cfg.mountainCamp?.meetChance ?? 0.0181,
  chatChance: (cfg) => cfg.mountainCamp?.chatChance ?? 0.11,
  maxChats: (cfg) => cfg.mountainCamp?.maxChats ?? 2,
  offerPhases: ["offseason"],
  offerHandler: "mountainCamp",
  onExpireMeet: "default",
  bannerText: (stage) => stage === "meet"
    ? "練習帰りに、見知らぬおっさんから声をかけられた"
    : "以前出会った謎のおっさんが、グラウンドの近くで待っていた",
  todoLabel: (stage, short) => (stage === "meet"
    ? (short ? "👴 出会い" : "👴 謎のおっさん")
    : (short ? "👴 おっさん" : "👴 山奥のおっさん")),
  newsText: (stage) => (stage === "meet"
    ? "練習帰りに変わったおっさんと出会った"
    : "山奥のおっさんと再び顔を合わせた"),
  stages: {
    meet: {
      scene: { sceneId: "farmField", time: "evening" },
      lines: [
        { side: "note", text: "ランニングを終えて練習場から引き揚げようとした夕暮れ、見知らぬおっさんが声をかけてきた。" },
        { side: "npc", expression: "normal", text: "「ほう、いい足腰しとるな。毎日の走り込みが体に染みとる証拠じゃ。」" },
        { side: "npc", expression: "smile", text: "「わしか？ ただの野球好きの隠居よ。お主、なかなか筋がよさそうじゃな。」" },
      ],
      choices: [
        {
          id: "polite",
          label: "礼儀正しく挨拶する",
          right: "見込み +2",
          sub: "「ありがとうございます！ 毎日欠かさず走っています」",
          regardDelta: 2,
          speech: "「ありがとうございます！ 毎日欠かさず走り込んでいます。」",
          reply: [
            { side: "npc", expression: "smile", text: "「おう、礼儀もきちんとしとるな。そういう若いやつは応援したくなるわい。」" },
            { side: "npc", expression: "normal", text: "「また顔を見に来るかもしれん。そのときは相手をしてくれや。」" },
          ],
          newsText: "練習帰りに謎のおっさんと出会い、礼儀正しく挨拶を交わした",
        },
        {
          id: "blunt",
          label: "そっけなく返す",
          right: "見込み +0",
          sub: "「どうも…これからケアがあるので失礼します」",
          regardDelta: 0,
          speech: "「どうも。これから体のケアがあるので、これで失礼します。」",
          reply: [
            { side: "npc", expression: "normal", text: "「おっと、つれないのう。まあ、体を大事にするのは悪いことではない。」" },
            { side: "npc", expression: "smile", text: "「気が向いたらまた声をかけるわい。精進しろよ。」" },
          ],
          newsText: "練習帰りに変わったおっさんに声をかけられた",
        },
      ],
    },
    chats: [
      {
        scene: { sceneId: "farmField", time: "evening" },
        lines: [
          { side: "note", text: "練習場の外れでストレッチをしていると、あのときのおっさんがひょっこり現れた。" },
          { side: "npc", expression: "normal", text: "「お主、見どころがあるな。この前の動きも、なかなか悪くなかったぞ。」" },
          { side: "npc", expression: "smile", text: "「ただ、あと一歩踏み込めるはずじゃ。自分では気づいとらんかもしれんがな。」" },
        ],
        choices: [
          {
            id: "listen",
            label: "熱心に耳を傾ける",
            right: "見込み +2",
            sub: "「ぜひ詳しく教えてください！」",
            regardDelta: 2,
            speech: "「本当ですか？ 気づいていない点があれば、ぜひ教えてください。」",
            reply: [
              { side: "npc", expression: "smile", text: "「ふむ、素直でよい。その姿勢があれば、まだいくらでも伸びるぞ。」" },
            ],
            newsText: "山奥のおっさんと話し込み、動きのヒントをもらった",
          },
          {
            id: "nod",
            label: "軽く受け流す",
            right: "見込み +0",
            sub: "「はあ、まあ自分なりに考えてやっていますので」",
            regardDelta: 0,
            speech: "「はあ…自分なりに考えてやっていますので、大丈夫です。」",
            reply: [
              { side: "npc", expression: "normal", text: "「ほほう、自分の型を持っとるか。それもまた一興じゃな。」" },
            ],
            newsText: "山奥のおっさんと短い言葉を交わした",
          },
        ],
      },
      {
        scene: { sceneId: "baseballClinic", time: "day" },
        lines: [
          { side: "note", text: "球場の近くを歩いていると、おっさんがにやりと笑いながら近づいてきた。" },
          { side: "npc", expression: "smile", text: "「お主の試合、こっそり見させてもらったぞ。泥くさく食らいつく目が気に入ったわい。」" },
          { side: "npc", expression: "normal", text: "「オフになったら、面白いところへ連れていってやってもよいぞ。その気があればの話じゃがな。」" },
        ],
        choices: [
          {
            id: "eager",
            label: "「ぜひ連れていってください！」",
            right: "見込み +2",
            sub: "オフの特訓に前向きな返事をする",
            regardDelta: 2,
            speech: "「ぜひ連れていってください！ 強くなれるならどこへでも行きます。」",
            reply: [
              { side: "npc", expression: "smile", text: "「よし、決まりじゃな。オフになったら迎えに行くから覚悟しておけよ！」" },
            ],
            newsText: "山奥のおっさんから、オフの誘いをほのめかされた",
          },
          {
            id: "cautious",
            label: "「そのときになってみないと…」",
            right: "見込み +0",
            sub: "オフの予定を見てから考える",
            regardDelta: 0,
            speech: "「ありがとうございます。ただ、オフの予定を見てから考えさせてください。」",
            reply: [
              { side: "npc", expression: "normal", text: "「慎重なやつじゃのう。まあ、オフになればわしの本気もわかるじゃろう。」" },
            ],
            newsText: "山奥のおっさんとオフの話をして別れた",
          },
        ],
      },
    ],
  },
};

/** 誘いの時点で決まっている特訓内容を、おっさんのセリフにする */
export function describeOldMasterPlan(plan) {
  if (!plan) {
    return "「この山奥で己の限界に挑めば、眠っとる力が一気に目を覚ますぞ。」";
  }
  if (plan.reward === "ability") {
    return ABILITY_PITCHES[plan.key] || `「お主の${plan.name || "力"}をもう一段鍛えてやれるぞ。」`;
  }
  if (plan.reward === "skill") {
    if (plan.isSuper) {
      return `「わしが現役時代に編み出した、誰にも教えたことのない極意じゃ。やり抜けば『${plan.skillLabel}』が身につくぞ。」`;
    }
    return `「わしが培ってきた実戦のコツを授けてやる。今回は『${plan.skillLabel}』の感覚を叩き込むぞ。」`;
  }
  return "「お主の体はもう仕上がりつつあるな。この山で心を研ぎ澄まし、闘志をもう一段引き上げてやろう。」";
}

/** 秘境の特訓の誘い（ついてこい → 山奥へ → 正体と中身 → お主、やるか？）の吹き出し列 */
export function buildOldMasterOfferLines(p, offer, cfg) {
  const M = cfg.mountainCamp || {};
  const st = p?.life?.encounters?.oldMaster;
  const firstMeetYear = st && offer && st.metYear === offer.year;
  const hasNote = Boolean(p?.life?.legendNote);
  const regard = Math.max(0, st?.regard || 0);
  const bonus = Math.min(M.regardMaxBonus ?? 0.06, regard * (M.regardBonusPerPoint ?? 0.01));
  const basePct = Math.round(((M.baseSuccessChance ?? 0.3) + bonus) * 100);
  const notePct = Math.round((M.noteSuccessChance ?? 0.95) * 100);

  const callText = firstMeetYear
    ? "「おう、オフになったな。約束どおり迎えに来たぞ。少しばかり、わしについてこい。」"
    : "「また冬が来たのう。お主、今年もわしについてこい。」";

  const lines = [
    {
      side: "npc",
      expression: "smile",
      scene: { sceneId: "farmField", time: "day" },
      text: callText,
    },
    {
      side: "note",
      scene: { sceneId: "mountainCamp", variant: "success", time: "day" },
      text: "おっさんに連れられ、人里離れた山奥の空き地へたどり着いた。",
    },
    {
      side: "npc",
      expression: "normal",
      text: describeOldMasterPlan(offer?.plan),
    },
  ];

  if (hasNote) {
    lines.push({
      side: "npc",
      expression: "smile",
      text: `「おお、それは伝説の練習ノートではないか！ ノートを使えば成功の見込みは${notePct}%じゃ（使うとなくなる）。」`,
    });
  } else {
    const bonusTxt = bonus > 0 ? `（お主とは気が合うからのう、見込み +${Math.round(bonus * 100)}% じゃ）` : "";
    lines.push({
      side: "npc",
      expression: "serious",
      text: `「成功の見込みは${basePct}%${bonusTxt}。失敗すればケガやスランプの危険もあるが…どうじゃ、お主、やるか？」`,
    });
  }
  return lines;
}

/** 特訓の結果に応じたおっさんのひと言を返す */
export function pickOldMasterResultLine(res, rng) {
  const pick = (arr) => (rng && typeof rng.pick === "function" ? rng.pick(arr) : arr[0]);
  if (!res || !res.accepted) {
    return "「そうか。気が変わったら、また山に来い。」";
  }
  if (res.success) return pick(SUCCESS_LINES);
  if (res.penalty === "injury") return pick(FAIL_INJURY_LINES);
  return pick(FAIL_ABILITY_LINES);
}
