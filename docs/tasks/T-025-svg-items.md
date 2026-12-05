# T-025 行動アイコン・タイトルの盾・小物をジェネレーターで出す

- 状態：依頼中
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
- [ ] `npm test` がすべて通る（全行動 id でアイコンが出る（SVG か絵文字）・タイトル名の対応表に漏れがない、のテストを足す）
- [ ] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：

## 確認（Claude が書く）
