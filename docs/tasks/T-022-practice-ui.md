# T-022 練習の画面（スロットの画面をなくす・カットイン・言葉の置きかえ）

- 状態：確認済み
- 計画の項目：練習のスロットをなくす（一括実行 `docs/tasks/BATCH-practice.md`）
- 担当：Antigravity

## やること
1. **スロットの画面をなくす**：`src/ui/screens/week.js` の `slotScreen` と、そこへ進む流れをなくし、行動を選んだらそのまま週のまとめへ
2. **行動を選ぶ画面**
   - 練習のボタンに伸びの目安（T-020 の `expectedGain`）：「打撃練習　ミート +1.6」
   - 練習の仕方を3つから選ぶ：通常／ハード／仲間と（今の「居残り練習」のところを置きかえる）。ハードには「疲れ・ケガ注意」と小さく出す
   - 「仲間と」を選んだら、候補（T-021 の `matesCandidates`）を顔（`avatar`）・名前・得意な能力つきで出し、1人選ぶ。今選んでいる練習と得意が合う相手には「得意！×1.6」のような印
3. **週のまとめ**
   - 「ミート 62 → 63」のように結果を出し、その下に「次の+1まで」の進み具合のバー（`rep.gainFrac`）
   - 大成功：短いカットイン「大成功！」（金色。効果音 `coin`）。ひらめき（特殊能力を覚えた）：「ひらめいた！」。伝授：「○○から伝授された！」（相手の顔つき）。T-019 のカットインのしくみ（`src/ui/fx.js`）があればそれを使う
   - 設定の「演出の速さ」が fast ならカットインは出さず、文字だけ
4. **言葉の置きかえ**（「スロット」を画面から消す）
   - 新聞の名前 `src/core/newspaper.js` の `PAPER_NAME` と `src/ui/screens/tabs.js` の「スロットスポーツ」→「コマイスポーツ」
   - 成績・記録・お金・生活・特殊能力の説明などの「スロット」「金・虹」→「大成功」「練習の成果」など（`grep -rn "スロット\|虹" src/ui` で探す。`skillview.js`・`tabs.js`・`money.js`・`life.js`・`batch.js`・`home.js`・`create.js`・`title.js` など）
   - 「スロット回数」などの記録の表示は `practiceLog`（練習回数・大成功・ひらめき・伝授）に
5. **アイコン**：新しく増えるボタン（通常／ハード／仲間と）にも絵文字のアイコンを付け、今の練習のアイコンと同じ表（`src/ui/format.js` の `ACTION_ICON`）から出す。画面のあちこちに絵文字を直接書かない（あとでジェネレーターの SVG アイコンに表ごと差し替えるため）
6. **残す演出**：競馬・競艇の結果、引退の称号リール（`src/ui/screens/retire.js`）にあるスロット風の演出はそのまま残す（言葉は「リール」などでよい）。T-017 の効果音の「スロットの当たり」の対応表（`SFX_SLOT_MAP`）は、大成功・ひらめき・伝授に付け替える

## 参考にするところ
- `docs/tasks/BATCH-practice.md`
- 顔：`src/ui/avatar.js` の `avatar(p, { size })`

## 守ること
- 計算部分は変えない（T-020・T-021 の関数を呼ぶだけ）
- 古いセーブを読んで、週を進められること

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る
- [x] `npm run sim` が変わらない
- [x] `grep -rn "スロット" src/ui` で、残す演出（競馬・競艇・引退）以外に出てこない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/ui/screens/week.js`・`src/ui/app.js`（`slotScreen` とスロット遷移を削除し、週のまとめに「ミート 62 → 63」＋「次の+1まで」バー・大成功/ひらめき/伝授カットインと結果表示を実装）
  - `src/ui/screens/home.js`（練習ボタンに `expectedGain` の目安表示、居残りチェックを通常／ハード／仲間と3択へ置換、「仲間と」候補の顔・得意能力・得意一致「得意！×1.x」選択を追加）
  - `src/ui/fx.js`・`src/ui/sfx.js`（練習カットイン `collectPracticeCutins`/`shouldShowPracticeCutin`/`renderPracticeCutinMarkup`/`createPracticeCutinOverlay` を追加、`SFX_PRACTICE_MAP` へ付け替え）
  - `src/ui/format.js`（`ACTION_ICON` に `normal`/`hard`/`mates` と投手練習アイコン・短縮名を追加）
  - `src/core/newspaper.js`・`src/core/hero/life.js`・`src/ui/skillview.js`・`src/ui/screens/tabs.js`・`src/ui/screens/money.js`・`src/ui/screens/batch.js`（新聞名「コマイスポーツ」化、「スロット」「虹」表記の置換、`practiceLog` 表示カード追加）
  - `css/style.css`（練習モード・仲間カード・伸びバー・練習記録・カットインのスタイル追加、引退リールのスタイルは維持）
  - `tests/sfx.test.js`・`tests/fx.test.js`（`SFX_PRACTICE_MAP`・カットイン判定・`PAPER_NAME`・`ACTION_ICON`・UIスロット表記除去のテスト追加/更新）
- 確かめたこと：
  - `npm test`：252 件成功 / 0 件失敗（`index.html の modulepreload は最新` を含む）
  - `npm run sim`：変更前と完全一致（打率 0.239、1試合の得点 3.775、チーム盗塁 67.682、防御率 3.47）
  - `grep -rn "スロット" src/ui`：`src/ui/screens/retire.js` のコメント2行のみ（`grep -rn "虹" src/ui` は0件）
  - 375px：未確認（画面なし自動実行のためブラウザでの実機確認は未実施）
- 自分で決めたこと：
  - `ACTION_ICON` の新アイコンは `normal: "⚾"`, `hard: "🔥"`, `mates: "🤝"` とし、未設定だった投手練習（`pitching`/`longToss`/`roadwork`/`breakingBall`/`newPitch`/`pWeights`）のアイコン・短縮名も補った
  - `SFX_SLOT_MAP` / `sfxForSlotTier` / `playSlot` は外部互換のため `SFX_PRACTICE_MAP` / `sfxForPracticeEvent` / `playPractice` へのエイリアスとして残した
  - `statsScreen` の「伸びしろ」タブに `practiceLog`（練習回数・大成功・ひらめき・伝授）の記録カードを追加した
  - 複数の練習カットイン（大成功＋ひらめき＋伝授）が同時に起きたときは、1枚ずつ順に再生しタップまたはタイマーで次へ進み、`fast` 設定時はカットインを出さず効果音のみ鳴らす形にした
- 確認したいこと：
  - 一括：続ける（375px 実画面の見た目確認は未実施）

## 確認（Claude が書く）
- 2026-12-05 Claude：375px で練習の画面（伸びの目安・練習の仕方3つ・仲間の候補）と週のまとめを確認。問題なし
