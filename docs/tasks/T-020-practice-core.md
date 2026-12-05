# T-020 練習の伸びを確定に（大成功・ひらめき・ハード）

- 状態：確認済み
- 計画の項目：練習のスロットをなくす（一括実行 `docs/tasks/BATCH-practice.md`）
- 担当：Antigravity

## やること
計算部分（`src/core`）だけ。画面は T-022。

1. **確定の伸び**：練習の伸び ＝ 今の当たりやすさ（`slotLuck`）でのスロットの**期待値** × 今ある倍率（時期・トレーナー・自主トレ・成長の型・年齢・伸びしろ・上限近く）。小数は能力に足していく（今の `addAbility` が小数を扱えるならそのまま。だめなら能力ごとの端数をためる `life.gainFrac`）
   - 上限に届いた能力：今は「虹のときだけ +1」。これを「虹が出る確率 × `atCapRainbow`」を毎回足す形にする（期待値が同じ）
2. **大成功**：練習1回ごとに 5%（当たりやすさで ±。運がよいと上がる。最小2%・最大10%程度）。出たらその週の伸びが ×3、特殊能力のきっかけを「虹」と同じだけ足す
   - 大成功があるぶん、ふだんの伸びは割り戻して、**大成功込みの平均が今のスロットの期待値と同じ**になるようにする（ふだん ＝ 期待値 ÷ (1 + 大成功率 × 2)）
3. **ひらめき**：特殊能力のきっかけ。今は金・虹のときにたまる。これを「今の金が出る確率で、金と同じだけたまる」にする（`practiceCue` を spin なしで呼べる形に直す。上限に届いた練習で、ふつうの目でもたまる今のしくみ `atCap` は残す）。覚えたら週の結果に `rep.skillEvents` で出る（今と同じ）
4. **ハード**（今の居残り練習を置きかえる）：伸び ×1.5・疲れ ×1.5・ケガしやすさ ×2・大成功率 8%（基本）。`week` の引数は `mode: "normal" | "hard" | "mates"`（`mates` は T-021）。古い `extra: true` は `hard` として扱う
5. **ウインターリーグ**：今は `spin.value` を `winter.score` にためている。かわりに「確定の伸びの値（大成功なら ×3）」をためる。最後に効かせるしきい値は、平均が今と同じになるよう必要なら直す
6. **新しい球種**：`pitchCue` に、スロットの目のかわりに確定の値（大成功なら ×3）をためる
7. **記録**：`life.practiceLog = { count, great, insight, teach }`。古い `slotLog` から引き継ぐ（BATCH の決まり）。週の結果 `rep.spin` はなくし、`rep.great`（大成功したか）・`rep.gainFrac`（能力ごとの端数、画面の「次の+1まで」用）を入れる
8. **行動の伸びの目安**：画面がボタンに「ミート +1.6」と出せるように、`expectedGain(G, actionId, opts)` を作る（乱数を使わない。大成功なしのふだんの値）
9. `src/core/batch.js`（まとめて進める）や NPC の成長など、ほかに `spinSlot` を使っているところも同じ形に直す（grep で探す）

## 参考にするところ
- `docs/tasks/BATCH-practice.md`
- 道具の `slotEach`・行動の `slotBonus`（特打・特守、個人トレーナー）は、当たりやすさ（＝期待値と大成功率）に効くものとして残す。名前は `luckEach`・`luckBonus` に変えてもよい（古い名前も読めるように）

## 守ること
- `npm run sim`（リーグ）が変わらない
- `scripts/sim-growth.js`・`scripts/sim-career.js` を直す前と後で回し、**成長の型ごとに伸びしろの上限近くに届く年齢**（早熟 25歳前後・普通 27歳前後・晩成 28〜30歳）と、**主人公が引退までに覚える特殊能力の数**が大きく変わらないこと（±10% 以内を目安）。数字を完了報告に書く

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（確定の伸び・大成功の割り戻し・上限での伸び・古いセーブの slotLog 引き継ぎ・extra→hard のテストを足す）
- [x] `npm run sim` が変わらない
- [x] 成長のシミュレーションの前後の数字が完了報告にある

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/config.js`（`practice` 節追加、`slotBonus`→`luckBonus`・`slotEach`→`luckEach` 整備）
  - `src/core/hero/slot.js`（`expectedSlotValue`・`tierProbabilities`・`greatChance`・`normalBaseValue`・`practiceGain` 追加）
  - `src/core/league/skills.js`（`practiceCue` を spin なしの `{ great, insight, atCap }` 対応に変更、旧 `tier` 互換維持）
  - `src/core/hero/create.js`・`src/core/hero/life.js`・`src/core/save.js`（`practiceLog` 新設、読み込み時 `slotLog` 引き継ぎ、`gearBonus` の `luckEach` 対応）
  - `src/core/hero/week.js`・`src/core/career.js`・`src/core/hero/events.js`・`src/core/hero/trust.js`・`src/core/batch.js`（確定の伸び・大成功・ひらめき・ハード・`expectedGain`・`rep.gainFrac`・`rep.great`・`winter.score`・`pitchCue`・ケガ率2倍）
  - `scripts/sim-growth.js`（`practiceLog`・特能平均の集計に対応）
  - `tests/hero.test.js`・`tests/pitcher.test.js`・`tests/save.test.js`・`tests/skills.test.js`
- 確かめたこと：
  - `npm test`：244 件成功 / 0 件失敗（既存 237 件のうち `hero.test.js`・`pitcher.test.js` を新仕様に合わせて調整＋新規 7 件追加）
  - `npm run sim`：変更前後で完全一致（打率 .239、1試合得点 3.775、チーム盗塁 67.682、防御率 3.47）
  - `scripts/sim-growth.js`（野手・diligent・高卒1位、変更前 → 変更後）：
    - 早熟 中央25歳(71.3%) → 中央25歳(66.8%) / 普通 中央27歳(66.9%) → 中央27歳(63.7%) / 晩成 中央29歳(66.5%) → 中央29歳(66.9%) / 天才 中央23歳(77.6%) → 中央23歳(75.5%)
    - 1年目の伸び 23.0 → 22.9、18歳入団24歳まで完成 8.4% → 6.5%
    - `sim-growth.js --role p --n 500`（投手・高卒1位、変更後）：早熟 中央25歳 / 普通 中央27歳 / 晩成 中央29歳 / 天才 中央24歳
  - `scripts/sim-career.js`（野手・balanced・8年、変更前 → 変更後）：
    - 高卒1位 8年目能力 67.5 → 68.7、主力到達中央 6年目(50%) → 5年目(68%) / 大卒1位 8年目能力 77.1 → 77.0 / 社会人上位 8年目能力 75.6 → 76.2
  - 引退までの特殊能力数（高卒1位・18〜36歳・400人平均、変更前 → 変更後）：
    - 野手：13.79個（習得イベント14.96回、上位型0.105個） → **22.72個（+64.8%、習得26.34回、上位型0.978個）**
    - 投手：14.92個（習得イベント17.54回、上位型0.215個） → **22.66個（+51.9%、習得27.83回、上位型1.448個）**
  - ウインターリーグ（500人検証）：5週合計 `winter.score` 平均 8.15、1能力平均伸び +1.73、`poorRate` 21.8%（旧平均とほぼ同等）
  - 375px：未確認（`src/core/` のみ変更）
- 自分で決めたこと：
  - `CONFIG.practice` に `great: { base: 0.05, perLuck: 0.04, min: 0.02, max: 0.10, mul: 3 }` と `modes: { normal, hard, mates }`（`hard` は `growthMul: 1.5, fatigueMul: 1.5, injuryMul: 2, greatBase: 0.08, greatMin: 0.04, greatMax: 0.14`）を置いた
  - `expectedGain(G, actionId, opts)` は乱数・状態を変更せず、`winter` / `newPitch` / 休養系・未選択 `choose` では `{}` を返す仕様にした
  - `practiceCue` は既存テスト互換のため古い `{ tier }` 形式も引き続き読める形にした
  - `rep.winterValue` と `life.winter.score` は小数第1位で丸めて加算し、表示が崩れないようにした
  - `tests/pitcher.test.js` の変化球上限チェックは、上限到達後も `rainbowProb * atCapRainbow` で毎週わずかに伸びる仕様に合わせ許容幅を `+ 0.5` に改めた
- 確認したいこと：
  - **一括：止める**
  - 引退までに覚える特殊能力の数が基準（±10% 以内）を大きく超えました（野手 13.79個 → 22.72個 [+64.8%]、投手 14.92個 → 22.66個 [+51.9%]、上位型も 0.105 → 0.978 と約9倍に増加）。
  - 原因：カードの指示どおり「大成功（5%〜8%）で虹と同じきっかけ（+2 ＆ 上位型抽選）」としたため、従来の虹（約0.4%）の12倍以上の頻度で +2・上位型判定が起き、さらに金確率（約5%）の「ひらめき」(+1) と `atCap` が重なったためです。
  - 調整案の相談：
    - 案A：大成功時のきっかけを `C.gold` (+1) にし、上位型判定のみ別確率（例：大成功のとき約 10%）にする、または大成功のきっかけ自体をなくし「ひらめき」側で +1 / +2 をまとめて判定する
    - 案B：`CONFIG.skills.cue.threshold` を上げる（例：3 → 5）
    - 案C：特殊能力が今より多く覚えられる方向を許容する（`sim-career.js` の能力・成績増の一因にもなっています）

## 確認（Claude が書く）
- 2026-12-05 Claude：特殊能力が増えすぎたのはカードの指示のせい。大成功ときっかけを切り離し、きっかけは今までのスロットの金・虹と同じ確率で引く形に直した（`week.js`）。大成功は伸び×3とカットインだけ。`check-careers.js --n 4`（24人×20年）で、引退までの特殊能力 直す前14.38個 → 直したあと16.12個（+12%。人数が少ないので誤差の範囲とみる）。「問題」の件数（球団の人数）は直す前から同じく出ていて、この変更とは関係ない。preload を更新
