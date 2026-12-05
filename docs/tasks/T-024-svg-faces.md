# T-024 顔アイコンをジェネレーターに入れかえる（橋渡しのファイル）

- 状態：確認済み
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
- [x] `npm test` がすべて通る（`toSvgLook` の名前の対応・`expressionOf`・`teamArt` の既定値・同じ選手で同じ SVG・id の重複なし・SVG に日本語の球団名が入らない、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/config.js`（`CONFIG.teams` に 12球団の頭文字 `letter` を追加）
  - `src/ui/svgBridge.js`（新規：`teamArt`・`toSvgLook`・`expressionOf`・`toStaffVariant`・`toPartnerVariant`・`finalizeFaceSvg`）
  - `src/ui/avatar.js`（`avatarSvg` を `personSvg('player', ...)` に差し替え、旧手描きコードを削除。`numberOf` と `renderMangaMark` は維持）
  - `src/ui/people.js`（`personSvg` を SVG ジェネレーターに差し替え、旧手描きコードを削除）
  - `src/ui/screens/family.js`（`child` 描画時に親の `skinTone` / `hairColor` を渡すよう追加）
  - `css/style.css`（`.blink` のまばたきアニメと `prefers-reduced-motion` 無効化を追加）
  - `index.html`（`node scripts/preload.js` で `src/ui/svgBridge.js` の `modulepreload` を追加）
  - `tests/svgBridge.test.js`（新規）・`tests/all.js`・`tests/look.test.js`・`tests/people.test.js`・`tests/fx.test.js`
- 確かめたこと：
  - `npm test`：264 件成功 / 0 件失敗（`index.html` の `modulepreload` 最新チェック含む）
  - `npm run sim`：300シーズン平均 打率.239・出塁.298・長打.384・得点/試合3.78・本塁打/球団149・盗塁/球団68・防御率3.47 で変更前と完全一致
  - 大量呼び出し速度：200件の `avatarSvg` 生成が 9.29ms
  - 375px：未確認
- 自分で決めたこと：
  - 架空12球団の `letter` はオーロラーズ `A`・スタッグス `S`・ブリザーズ `B`・スカイランナーズ `S`・ハーバーシールズ `H`・フェニックス `P`・オルカズ `O`・サンダーボルツ `T`・ポートスターズ `P`・シトラス `C`・ブレイズ `B`・マンタレイズ `M` に設定
  - スタッフの既存 ID `nutrition` を API の `nutritionist` へ `toStaffVariant` で変換
  - 56px 未満や `blink: false` のときは `finalizeFaceSvg` で `.blink` クラスを除去して停止
  - 配偶者（`spouse`）は交際相手と同じシードで `partner` として呼び、年齢指定がなければ `age: 30` を渡す形に統一
  - `tests/look.test.js`・`tests/people.test.js`・`tests/fx.test.js` の旧手描き SVG 内部実装に依存していた検証を新 SVG 出力に合わせて更新
- 確認したいこと：
  - 特になし。`一括：続ける`（実機 / ブラウザでの 375px 表示確認のみ未実施）

## 確認（Claude が書く）
- 2026-12-05 Claude：375px でホームと仲間の候補の顔（球団の頭文字入りの帽子）を確認。問題なし
