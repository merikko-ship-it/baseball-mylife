# T-025 行動アイコン・タイトルの盾・小物をジェネレーターで出す

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f（SVG ジェネレーターの接続。一括実行 `docs/tasks/BATCH-svg.md`）
- 担当：Antigravity

## やること
1. **行動アイコン**：`src/ui/format.js` の `ACTION_ICON`（絵文字の表）を、`itemSvg('act-<行動id>', { variant: 'rounded' })` を出す形に入れかえる
   - API にある23種（act-batting・slugging・baserunning・defense・weights・pitching・longToss・roadwork・breakingBall・newPitch・mental・special・rest・play・mentorMeal・trainer・date・family・gamble・clinic・care・mentorTraining・winter）は SVG に。ないもの（T-022 で足した 通常／ハード／仲間と など）は今の絵文字のまま
   - 使っている画面が文字列として絵文字を前提にしているところ（`h("span", {}, ACTION_ICON[id])` など）は、SVG を要素として入れられるように小さな関数 `actionIcon(id, size)` を作って置きかえる。大きさは今の絵文字と同じくらい（20〜28px）
   - 投手の練習（pitching・longToss・roadwork・breakingBall・newPitch）にも今は絵文字がないところがあれば、SVG を付ける
2. **タイトルと表彰**：成績・記録・引退の画面で、タイトル・表彰の名前の横に盾・メダル（`title-*`・`award-*`）を小さく出す。ゲームのタイトル名 → itemId の対応表を作る（首位打者→title-battingAvg、本塁打王→title-homeRuns、打点王→title-rbi、最多安打→title-hits、盗塁王→title-steals、最高出塁率→title-obp、最優秀防御率→title-era、最多勝→title-wins、最多奪三振→title-strikeouts、最多セーブ→title-saves、最優秀中継ぎ→title-holds、MVP→award-mvp、新人王→award-rookie、ベストナイン→award-bestNine、ゴールデングラブにあたる表彰→award-goldenGlove、沢村賞にあたる表彰→award-bestPitcher。ゲームにないものは使わない）
3. **小物**：暮らしの画面の車（`car-domestic`・`car-luxury`・`car-supercar` を車の値段の段階で）、道具（`gear-*`、投手は pitcher 用）、節目の記録（`milestoneBall`、`number` に本数）、寄付（`charityMedal`）、キャプテン（`captain`）。今そこに絵文字があればそれを置きかえる、なければ名前の横に小さく足す
4. 色は `teamArt` の球団色を渡せるもの（台座の色など）は渡す

## 参考にするところ
- `docs/tasks/BATCH-svg.md`、`src/ui/svg/API.md` の「5. 小物・バッジ・行動アイコン」
- `src/ui/format.js`（`ACTION_ICON`・`NEWS_ICON`）、`src/ui/screens/money.js`（車・道具）、`src/ui/screens/tabs.js`（タイトル）、`src/ui/screens/retire.js`

## 守ること
- `src/ui/svg/*.js` は読まない・直さない
- 新聞の見出しやログの文章の中の絵文字（`NEWS_ICON`）は今回は変えない

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（全行動 id でアイコンが出る（SVG か絵文字）・タイトル名の対応表に漏れがない、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/ui/svgBridge.js`（`ACTION_SVG_MAP`・`TITLE_ITEM_MAP`・`titleItemId`・`carItemId`・`gearItemId`・`renderItemSvg`・`actionIconSvg`・`careerMilestones` 等を追加）
  - `src/ui/format.js`（`ACTION_ICON` を丸角 SVG 出力へ差し替え（`normal`/`hard`/`mates` は絵文字維持）、`actionIcon`・`itemIcon`・`titleIcon` を追加、`NEWS_ICON` は維持）
  - `src/ui/screens/home.js`（行動タイルを `actionIcon` に変更、選手名横に `p.captain || life.captain` 時の `captain` バッジ接続を追加）
  - `src/ui/screens/week.js`（週のまとめ見出しを `actionIcon` に、シーズン終了の受賞バナー・リーグ表彰を `titleIcon` に変更）
  - `src/ui/screens/batch.js`（週ごと一覧の行動アイコンを `actionIcon` に変更）
  - `src/ui/screens/money.js`（特注の道具・車・寄付の見出しと各行に `itemIcon` を接続）
  - `src/ui/screens/tabs.js`（獲得タイトル・リーダー部門見出しに `titleIcon`、通算の節目の記録カードに `milestoneBall` を接続）
  - `src/ui/screens/retire.js`（引退・殿堂のタイトルに `titleIcon`、節目の記録カードに `milestoneBall`、選手名横に `captain` バッジ接続を追加）
  - `css/style.css`（`.item-icon`・`.icon-label`・`.title-badges`・`.tile-icon` 等のスタイル追加）
  - `tests/svgBridge.test.js`（全行動・タイトル対応表・車・道具・節目球・寄付・キャプテン・`NEWS_ICON` 非変更のテストを追加）
- 確かめたこと：
  - `npm test`：268 件成功 / 0 件失敗（全 `CONFIG.actions` の SVG 出力と ID 非重複、`CATEGORIES` 全タイトルと賞の対応漏れなし、小物・`NEWS_ICON` 維持を確認）
  - `npm run sim`：300シーズン平均 打率.239・出塁.298・長打.384・得点/試合3.78・本塁打/球団149・盗塁/球団68・防御率3.47 で変更前と一致
  - 375px：未確認
- 自分で決めたこと：
  - 投手の筋トレ `pWeights` は `act-weights` に割り当て、行動アイコンの台座色は API 既定色（青・緑・琥珀）を保つため `teamId` を渡さない形にした
  - ゲーム内タイトルの「最多ホールド」と「最優秀中継ぎ」はどちらも `title-holds`、「最高勝率」は `title-wins`、「守備の名手賞」は `award-goldenGlove`、「最優秀投手賞」は `award-bestPitcher`、「社会貢献賞」は `charityMedal` に割り当てた
  - 車の段階は `compact`→`car-domestic`、`sedan`（または1000万以上）→`car-luxury`、`super`（または3000万以上）→`car-supercar` とした
  - 通算の節目の記録は `newspaper.js` と同じ基準（野手：安打/本塁打、投手：勝利/奪三振/セーブ）で到達済み最大値を表示する形にした
  - キャプテン（`captain`）は現状 `core` 側に付与処理が未実装のため、`p.captain || life.captain` があるときに名前の横へ出す接続のみ入れた
- 確認したいこと：
  - 特になし（実機 / ブラウザでの 375px 表示確認のみ未実施）

## 確認（Claude が書く）
- 2026-12-05 Claude：375px で行動アイコン（SVG）を確認。問題なし
