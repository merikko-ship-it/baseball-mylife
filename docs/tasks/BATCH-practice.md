# まとめて実装：練習のスロットをなくす（T-020〜T-023）

決めたこと（2026-12-05 ユーザー）：スロットはこのゲームの中心ではない。テンポを大事にするため、**ふだんの練習ではスロットを回さない**。めったに起きず、当たり外れで盛り上がるもの（秘境の特訓の結果・競馬・競艇・引退の称号リール）だけスロット風の演出を残す。新聞の名前は「コマイスポーツ」。

## 今のしくみ（読むところ）
- 練習の計算：`src/core/hero/week.js` 100〜135行（`spinSlot` → `abilityGain`、ウインターリーグの `winter.score`、新しい球種の `pitchCue`、`practiceCue`、`life.slotLog`、居残り練習 `extra`）
- スロット：`src/core/hero/slot.js`（`slotLuck`・`slotProbabilities`・`spinSlot`・`growthMultiplier`・`abilityGain`。98行：上限に届いたら虹のときだけ伸びる）
- 特殊能力のきっかけ：`src/core/league/skills.js` 819行〜 `practiceCue`（金・虹でたまる）
- 数値：`src/core/config.js` 120〜200行（`actions`・`extraPractice`・`slot`）。道具の `slotEach`（339行付近）
- 画面：`src/ui/screens/week.js`（`slotScreen` 88行、`beginWeek` が "slot" に進む）、`src/ui/screens/batch.js`（まとめて進める。すでに演出なし）
- バランスの確認：`scripts/sim-growth.js`・`scripts/sim-career.js`・`scripts/check-careers.js`

## 共通の決まり
- **成長の平均は今と同じに保つ**。数字は `CONFIG` の1か所に（新しく `practice` の節を作る。`slot` の節は、残す演出と互換のために必要なぶんだけ残してよい）
- 乱数は今までどおり rng（シード）だけ
- **古いセーブがそのまま動くこと**：`life.slotLog` は読み込み時に `life.practiceLog`（練習回数・大成功・ひらめき・伝授）へ引き継ぐ（spins→練習回数、gold+rainbow→大成功）。消えたフィールドがあっても落ちない
- 1枚ごとに `npm test` を全部通し、テストを足す。`npm run sim`（リーグ）は変わらないこと
- 細かいこと（名前・置き場所・文言）は自分で決めて「自分で決めたこと」に書く。仕様と食い違うことだけ「確認したいこと」に書いて `一括：止める`。続けてよければ `一括：続ける`
- 375px で見た目を確かめられなければ「375px：未確認」でよい（最後に Claude が見る）
