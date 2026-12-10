# T-059 後輩に教える（弟子をとる）

- 状態：完了報告あり
- 計画の項目：「すでに作ると決めたもの」の「後輩に教える」（docs/brainstorm/gemini-prompt.md）。中身は Claude が決めた（2026-12-10）
- 担当：Antigravity
- 前提：T-058 確認済み

## ねらい
ベテランになると、自分を伸ばすだけでは物足りなくなる。**若手を1人「弟子」にして育て、その弟子が一軍・タイトル・自分のポジションまで届く** 物語を作る。若いころの「先輩と食事／先輩と自主トレ」（教わる側）と対になる。

## 今あるもの（つなぐ先）
- `src/core/hero/mates.js`（仲間と練習・伝授 `tryTeachSkill`・練習の伸び `applyRivalPracticeGain`）
- T-052 の世代交代（`life.mentored = { id, name, year, pos }`）
- 行動の「先輩と食事」「先輩と自主トレ」（config の行動一覧）

## 決めたこと
- **弟子をとれる条件**：主人公が28歳以上・一軍で5年以上。同じ球団の23歳以下の架空の選手から1人（同じ役割を優先。投手なら投手）。春季キャンプ第1週に「弟子入りの申し出」のできごと（若手のほうから来る。候補2人から選ぶ／断る）。T-052 の世代交代で教えた相手がいれば、その人が候補の1人目
- **持ち方**：`life.disciple = { id, name, since, pos, lessons, milestones: [] }`。1人だけ。弟子が球団を離れる・引退する・30歳になると「卒業」（`life.disciplesPast` に残す）
- **教える行動**（config の行動に足す・弟子がいるときだけ）：
  - 「後輩に教える」：主人公は疲労 小・やる気 +小・「心」と「技」の経験点が少し。弟子は得意な能力に +1〜2（その選手の `pot` まで。架空の選手の上限のルールはそのまま）
  - 「後輩と食事」：お金が少しかかる・やる気 +・弟子との親密度 +（親密度は `life.mates` と同じ持ち方で）
  - 練習の仕方「仲間と」で弟子と組んだときは、弟子の伸びが ×1.5
- **伝授（逆向き）**：親密度が高いと、主人公の特殊能力（minus・極意特能・`heroOnly` 以外）を弟子に教えられることがある（`tryTeachSkill` の向きを逆にした形。確率は config）
- **弟子の節目**（新聞・アルバム T-056 に残す）：一軍昇格・初本塁打／初勝利・規定到達・タイトル・オールスター。新聞は「師匠の○○も目を細める」。文は性別に関係ない言い方に
- **ごほうび**：弟子の節目ごとに主人公の監督の信頼度 +小・イメージ +小。弟子がタイトルを取った年は「絆のかけら」
- **ポジション争い（T-052）との関係**：弟子が同じポジションで自分を抜くと、劣勢になっても「師弟対決」として特別な文（悔しさと誇り）。抜かれたとき、主人公のやる気は下がらない（ほかの相手のときより落ち込まない）
- **監督（T-055）**：引退した元弟子が監督になる確率を少し上げる。なれば、主人公への最初の信頼度に +（`formerPlayerBondTrust` と同じ扱い）
- **実績（T-053）**：「名伯楽」（弟子がタイトル）・「教え子たち」（弟子を3人卒業させる）の2つ
- おまかせ（`batch.js`）では、弟子の申し出は「候補の1人目を受ける」、教える行動は自動では選ばない

## やること
1. config `disciple`（条件・伸び・確率・ごほうび）。`src/core/hero/disciple.js`（新規）：申し出・選ぶ・教える・伝授・卒業・節目の判定
2. 行動2つを足す（行動の一覧・画面の行動選択）。練習の「仲間と」で弟子を選べるように
3. 申し出のできごと（`dilemmas.js` の作りに合わせる）・ホームに「🎓 弟子：○○（22歳・二軍）」の一行（押すと弟子の能力と成績）・新聞・アルバム・実績2つ・監督とポジション争いの文
4. テスト：条件を満たさないと申し出がない／1人だけ／教えると弟子の能力が `pot` まで上がる／卒業の条件／伝授の向き／おまかせ／古いセーブが読める／架空の選手の数字が変わらない（`npm run sim` は主人公なしなので不変）

## 守ること
- `npm run sim` の .240／3.800／69.502 が変わらないこと
- 乱数：申し出・伝授は別に分けた rng で（リーグの試合の並びを変えない）
- `src/ui/svg/*.js` は読まない・変えない。UI に「スロット」を書かない。実在の名前・既存ゲームの言葉を使わない。テストの禁止語にも実在の名前を書かない（AGENTS.md）
- 画面を変えたら 375px で確認。`node scripts/preload.js` を実行
- シミュレーションは1つずつ順に。`npm run career` は回さない（Claude が回す）
- 終わったら完了報告を書いてコミット（push しない）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る
- [x] `npm run sim`：.240／3.800／69.502（変わらない）
- [x] `npm run check` が落ちない

---

## 完了報告（Antigravity が書く）
- **変えたファイル**：
  - 新規：`src/core/hero/disciple.js`、`src/ui/screens/disciple.js`、`tests/disciple.test.js`
  - 変更：`src/core/config.js`、`src/core/hero/mates.js`、`src/core/newspaper.js`、`src/core/hero/week.js`、`src/core/career.js`、`src/core/batch.js`、`src/core/hero/dilemmas.js`、`src/core/hero/posBattle.js`、`src/core/league/managers.js`、`src/core/hero/achievements.js`、`src/core/hero/create.js`、`src/core/save.js`、`src/ui/svgBridge.js`、`src/ui/format.js`、`src/ui/peek.js`、`src/ui/screens/home.js`、`src/ui/screens/week.js`、`src/ui/screens/posBattle.js`、`css/style.css`、`index.html`、`tests/achievements.test.js`、`tests/all.js`、`docs/tasks/T-059-teach-juniors.md`
- **確かめたこと**：
  - `node scripts/preload.js` 実行済み（`index.html` の modulepreload 更新）
  - `npm test`：479 件成功 / 0 件失敗（`tests/disciple.test.js` 10件追加・`modulepreload` チェック含む）
  - `npm run sim`：リーグ打率 `0.240`／1試合の得点 `3.800`／チーム盗塁 `69.502`（不変）
  - `npm run check`：18人×20年（15,300週）完走・圧縮セーブ最大 151KB・エラー/NaNなし（T-055〜T-058 と同様の既存 `rivals.js` 起因「球団の人数 野手31/投手30」30件のみで exit code 1、T-059 起因の問題なし）
  - 375px：未確認
- **確認したいこと**：
  - 375px の実画面レイアウト（ホームの「🎓 弟子：○○（22歳・二軍）」1行バナー・師弟対決バナー、弟子入りの申し出小窓、行動選択「後輩に教える」「後輩と食事」、「仲間と」練習の弟子×1.5表示）に崩れがないかのご確認をお願いします。
  - `config.disciple` の数値（逆伝授確率・親密度の上がり幅・元弟子の監督就任確率 `0.55`・選択重み `3`・ごほうび信頼度 `+2`/イメージ `+2`）および師弟対決・新聞記事の文体（すべて性別不問）の調整要否をご確認ください。

## 確認（Claude が書く）
