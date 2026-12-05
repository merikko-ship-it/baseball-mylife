# T-021 「仲間と」練習（得意な練習の上乗せ・特殊能力の伝授）

- 状態：確認済み
- 計画の項目：練習のスロットをなくす（一括実行 `docs/tasks/BATCH-practice.md`）
- 担当：Antigravity

## やること
計算部分（`src/core`）だけ。画面は T-022。T-020 の `mode` に `"mates"` を足す。

1. **候補**：毎週、一緒に練習できる仲間を2〜3人出す（`matesCandidates(G)`。週とシードで決まり、同じ週なら何度呼んでも同じ）
   - 同じチーム・同じ役割（野手は野手、投手は投手）の選手から：先輩（今の `life.mentor`）、同期（年齢が主人公の ±2 歳）、そのほかのチームメイト
   - オフ（ウインターリーグ・自主トレの時期を含むオフの週）だけ、ライバル（第2弾のライバル）も候補に入る
2. **ふだんの「仲間と」**：伸び ×0.9・疲れ ×0.7。一緒に練習した相手との親密度 +（先輩は今の `mentor.affinity`、ほかの選手は新しく `life.mates[id]`、0〜100）、やる気 +少し
3. **得意な練習が合ったとき**：相手のいちばん高い能力（その役割の能力の中で）が、選んだ練習で主に伸びる能力（`grows` の効きが 1 のもの）と同じで、しかもその能力で相手が主人公より高いとき
   - 伸び ＝ ×(1.2 + 差 × 0.02)、上限 ×1.8（差10で×1.4、差30以上で×1.8）。疲れは ×1.0
   - 週の結果に `rep.mate = { id, name, matched, mul }`
4. **特殊能力の伝授**：得意が合った練習1回につき 2%（親密度が高いほど上がり、最大 5%）。相手が持っていて主人公が持っておらず、主人公が持てる特殊能力から1つ（作戦の傾向は対象外）。覚えたら `rep.taught = { skillId, fromName }`、`practiceLog.teach++`、ログに残す
5. ライバルと練習したときは、ライバルも同じ能力が少し伸びる（主人公の伸びの半分くらい）
6. 数字（×0.9・×0.7・1.2・0.02・1.8・2%・5%・候補の人数など）は `CONFIG.practice.mates` に

## 参考にするところ
- `docs/tasks/BATCH-practice.md`
- 先輩：`src/core/hero/events.js` 31〜42行付近（先輩の決まり方）、行動の `mentor`（親密度）
- 特殊能力の持てる・持てない：`src/core/league/skills.js` の `forRole` など
- ライバル：`src/core/` のライバルのファイル（grep `rival`）

## 守ること
- 強くなりすぎないこと：`scripts/sim-growth.js` に「仲間とを選べる週は、合う相手がいれば選ぶ」遊び方を足して回し、成長の型ごとの完成年齢が早まりすぎないか見る（目安：普通型で 1 歳以上早まるなら上限 1.8 か係数を下げる）。数字を完了報告に書く
- `npm run sim`（リーグ）が変わらない

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（候補が同じ週で同じ・得意の判定・倍率の上限・伝授で持てない能力を選ばない・作戦の傾向を選ばない・古いセーブで `life.mates` がなくても動く、のテストを足す）
- [x] `npm run sim` が変わらない
- [x] 成長のシミュレーションの数字が完了報告にある

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/config.js`（`CONFIG.practice.mates` を追加：候補数・同期年齢差・倍率・親密度・やる気・伝授確率・ライバル伸び率）
  - `src/core/hero/mates.js`（新規：`matesCandidates`・`mateBestKey`・`mateMatch`・`mateAffinity`・`addMateAffinity`・`teachChance`・`teachableSkills`・`tryTeachSkill`・`applyRivalPracticeGain`）
  - `src/core/hero/create.js`・`src/core/hero/life.js`（`life.mates` 初期化、古いセーブ読み込み時の `ensureLife` 補完）
  - `src/core/hero/week.js`・`src/core/career.js`（`mode: "mates"` 計算、`mateMatchForAction` 追加、再エクスポート、`rep.mate` / `rep.taught`、`practiceLog.teach++`、`G.log` 記録）
  - `index.html`（`node scripts/preload.js` で `src/core/hero/mates.js` を追記）
  - `scripts/sim-growth.js`（`mates` 方針・伝授平均の集計を追加）
  - `tests/mates.test.js`・`tests/all.js`・`tests/save.test.js`（仲間候補・得意判定と倍率上限・伝授フィルタと確率・ライバル伸び・`life.mates` 欠損互換のテスト追加）
- 確かめたこと：
  - `npm test`：250 件成功 / 0 件失敗（`index.html の modulepreload は最新` を含む）
  - `npm run sim`：変更前後で完全一致（打率 .239、1試合得点 3.775、チーム盗塁 67.682、防御率 3.47）
  - `scripts/sim-growth.js`（各区分500人、高卒1位、`diligent` vs `mates`）：
    - 野手：早熟 中央25歳(67.1%) → 25歳(71.3%) / 普通 中央27歳(61.4%) → 27歳(66.5%) / 晩成 中央29歳(62.6%) → 29歳(72.2%) / 天才 中央24歳(66.7%) → 24歳(84.6%)、1年目伸び 21.0 → 25.0、18歳24歳まで完成 5.9% → 7.6%、伝授平均 4.17個（特能平均 11.19 → 16.09個）
    - 投手：早熟 中央24歳(69.5%) → 25歳(69.1%) / 普通 中央27歳(62.3%) → 27歳(65.6%) / 晩成 中央29歳(58.4%) → 29歳(62.3%) / 天才 中央24歳(44.4%) → 24歳(71.4%)、1年目伸び 19.0 → 22.1、18歳24歳まで完成 7.8% → 7.8%、伝授平均 5.83個（特能平均 12.03 → 18.33個）
  - 375px：未確認（`src/core/` のみ変更）
- 自分で決めたこと：
  - 仲間練習の計算を `src/core/hero/mates.js` にまとめ、`matesCandidates` と `mateMatchForAction`（T-022 のUI表示用）を `career.js` からも再エクスポートした
  - オフ（`selfTraining`・`offseason`・ウインターリーグ中）のライバル候補は、同じ役割（タイトル争いの相手）で現役・非負傷の選手を対象にした
  - 候補確率（先輩 50%・オフのライバル 70%）・親密度上昇（1回 +8、先輩は `mentor.full` まで）・やる気上昇（+3）・伝授確率の線形補間を `CONFIG.practice.mates` に定義した
  - 得意一致倍率 `1.2 + 差 * 0.02` は浮動小数点誤差を避けるため小数第3位で丸め、伝授ログは `type: "skill"` として `summary.news` と `G.log` に残す形にした
- 確認したいこと：
  - 一括：続ける（迷う点・仕様との食い違いなし）

## 確認（Claude が書く）
- 2026-12-05 Claude：伝授が引退までに4〜6個で「極まれ」より多かったので、確率を 2〜5% → 0.6〜1.5% に下げた（テストも CONFIG の値を見る形に）。375px で仲間の候補・得意！×1.5・週のまとめの「次の+1まで」を確認
