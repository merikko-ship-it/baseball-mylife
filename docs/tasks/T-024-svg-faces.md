# T-024 顔アイコンをジェネレーターに入れかえる（橋渡しのファイル）

- 状態：依頼中
- 計画の項目：plan-phase2.md 2f（SVG ジェネレーターの接続。一括実行 `docs/tasks/BATCH-svg.md`）
- 担当：Antigravity

## やること
1. **`CONFIG.teams` に `letter` を足す**（架空12球団の頭文字。オーロラーズ A・スタッグス S・ブリザーズ B・スカイランナーズ S……のように愛称の英語の頭文字。重なってもよい）。実在データを読み込んだときは、データの球団に `letter` があればそれ、なければ空（頭文字なし）
2. **`src/ui/svgBridge.js`**（DOM なし）
   - `teamArt(teamId)` → `{ color, ink, letter }`（球団がなければ今の既定色 `#1f4a72` / `#ffffff`、letter は空）
   - `toSvgLook(look)`：ゲームの外見（`src/core/look.js` の形）→ API の `look` と `gender`・`skinTone`・`hairColor`。名前のずれの対応：
     - 目：`determined`→`bright`、`narrow`→`closed`、ほかは同じ名前（normal・cool・gentle・bright）
     - ヒゲ：`mustache-goatee`→`goatee`、ほかは同じ名前
     - 小物（`gear`）：`eyeblack`→`extras.eyeBlack`、`necklace`→`necklace`、`bandage`→`bandage`、`bandana`→`headband`、`bubblegum`→`bubblegum`
     - 眉（`brows`）は API にないので使わない。肌・髪色・髪型（17種）・体型・メガネは同じ名前
   - `expressionOf({ condition, injured, expression })`：`expression` の指定があればそれ。なければ ケガ→`injured`（API が v3 の mood として吸収）、体調 0・1→`sad`、2→`normal`、3・4→`smile`
3. **`src/ui/avatar.js` の `avatarSvg(p, opts)`** の中身を `personSvg('player', { seed, look, gender, skinTone, hairColor, color, ink, letter, expression, age, wearCap, bg })` に入れかえる
   - 大きさ：返ってきた SVG（viewBox 0 0 200 200）に width / height を付ける（今の `size` の扱いと同じ）
   - ユニフォームの背番号の扱いは API に `number` がないので、今の `numberOf` は残すだけでよい
   - 帽子：今の作成画面の「帽子：あり／なし」の設定があればそれを `wearCap` に
   - まばたき：API は `.blink` のクラスを付けるだけなので、`css/style.css` にまばたきのアニメを足す。今と同じく 56px 以上だけ動かす（小さいときは止める）。`prefers-reduced-motion` では止める
   - 漫符（`opts.mark`）は今の `renderMangaMark` を SVG の上に重ねる形で残す
   - 年齢でベテランらしさ（API の `age` に渡す）
4. **`src/ui/people.js` の `personSvg(kind, opts)` / `personFace`** の中身を API の `personSvg(kind, …)` に入れかえる
   - 対応：manager→`manager`、coach→`coach`、reporter→`reporter`、tabloid→`tabloid`、president→`president`、realtor→`realtor`、doctor→`doctor`、staff→`staff`（variant：nutritionist・trainer・therapist）、partner→`partner`（variant：出会い方 childhood・announcer・shop・fan・friend。今の出会い方の id との対応表を作る）、spouse→`partner`（交際相手と同じシード・同じ見た目、少し大人びるなら `age`）、child→`child`（`age` と、親の `skinTone`・`hairColor` を引き継ぐ）
   - 監督・コーチの服は球団色（`teamArt`）
   - 交際相手は女性だけ（今の決まりどおり）
5. 今の描き方（`avatar.js`・`people.js` の古い描画コード）は、入れかえが済んだら消す。`fx.js`（にらみ合い）など、`avatarSvg` を使っているところがそのまま動くこと

## 参考にするところ
- `docs/tasks/BATCH-svg.md`、`src/ui/svg/API.md`
- 呼んでいる画面：`grep -rn "avatar.js\|people.js" src/ui`（home・create・week・meeting・contract・retire・rivals・dilemma・money・family・fx）
- 外見の値：`src/core/config.js` の `look`（1004行付近）、`src/core/look.js`

## 守ること
- `src/ui/svg/*.js` は読まない・直さない
- 1画面に顔がたくさん並ぶところ（ライバル・選手の一覧）が重くならないこと

## 完成の条件（確かめ方）
- [ ] `npm test` がすべて通る（`toSvgLook` の名前の対応・`expressionOf`・`teamArt` の既定値・同じ選手で同じ SVG・id の重複なし・SVG に日本語の球団名が入らない、のテストを足す）
- [ ] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：

## 確認（Claude が書く）
