# T-011 主人公が作戦の傾向を選ぶ画面と表示

- 状態：確認済み
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 主人公が作戦の傾向を自分で選べるようにする：監督との面談（既存のイベントや契約更改の流れに合うところ）で、野手なら野手の、投手なら投手の作戦の傾向から選ぶ。あとから変えられる（変えられる時期・個数は既存の仕組みに合わせて決め、自分で決めたことに書く）
- 選手画面に「作戦の傾向」を特殊能力とは別の枠で出す。375px で崩れないこと

## 参考にするところ
- `docs/tasks/BATCH-skills.md`（共通の決まり）・`docs/tasks/T-005-skills-plan.md`（案。「新しい仕組みが要るもの」の記号 A〜Z）
- `src/core/config.js` 542行目〜（skills）、`src/core/league/skills.js`、`src/core/league/game.js`

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/hero/meeting.js`、`src/core/batch.js`、`src/core/save.js`、`src/ui/app.js`、`src/ui/format.js`、`src/ui/skillview.js`、`src/ui/screens/meeting.js`、`src/ui/screens/home.js`、`src/ui/screens/tabs.js`、`src/ui/screens/contract.js`、`css/style.css`、`index.html`、`tests/skills.test.js`、`docs/tasks/T-011-tendency-ui.md`
- 確かめたこと：
  - `npm test`：203件成功 / 0件失敗（監督との面談の時期判定・野手14種/投手20種候補・選択/変更/解除/排他/上限検証・セーブ復元と古いセーブ補完の2件を追加）
  - `npm run sim`（300シーズン平均）：打率 .239・本塁打 149/球団・盗塁 68/球団・防御率 3.47・得点 3.78/試合（すべて目安・BATCH-skills.md の範囲内）
  - 375px：未確認（画面なしの自動実行のため。折り返し・長文説明の `overflow-wrap: anywhere`・専用画面の `sticky-cta` 構成で対応）
- 自分で決めたこと：
  - 監督との面談で変更できる時期（`CONFIG.tendencies.hero.meetingPhases`）を春季キャンプ・オールスター・オフの3時期とし、毎年2月の春季キャンプ（`todoPhases: ["springCamp"]`）にホームの「やること」へ「🗣️ 監督と面談」を出し、オフは契約更改画面にも導線を置いた
  - 選べる個数は 0〜3つ（`CONFIG.tendencies.hero.max = 3`、0つ＝おまかせ／指定なし可）とし、`exclusive` の対は UI で選択時に入れ替え・`applyMeeting` でも役割・上限・排他を検証するようにした
  - 成績 › 能力の小タブ名を「特能・傾向」とし、「✨ 特殊能力」の下に別枠のカード「📋 作戦の傾向」（説明一覧と面談ボタン／変更時期案内）を出し、ホームの能力カードにも傾向選択時のみ `skillRow` の下の別行（`tendencyRow`）で青系チップを出す形にした
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
