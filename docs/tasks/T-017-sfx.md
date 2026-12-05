# T-017 効果音（Web Audio）と設定の ON/OFF

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V2（一括実行 `docs/tasks/BATCH-visual2.md`）
- 担当：Antigravity

## やること
- `src/ui/sfx.js`：外部の音声ファイルなしで、Web Audio API で7種の音を作る（hit・double・homerun・strikeout・clash・pop・coin）。参考の `SFX` をもとに、音量は控えめ
- 最初のユーザーのタップで AudioContext を作り、それより前は鳴らさない（iPhone の制限）。タブが裏に回ったら止める
- 設定画面（`src/ui/screens/tabs.js` の設定）に「効果音 ON / OFF」を足す（`settings.sound`、初期値 ON、`src/ui/storage.js` に保存）
- 鳴らす場所：打席の結果（単打 hit・二塁打以上 double・本塁打 homerun・三振 strikeout）、スロットの当たり（金 coin・虹 coin を2回など）、ボタンや選択（pop は鳴らしすぎない。決定ボタンだけ）
- 音の種類と鳴らす場所の対応は `CONFIG` かファイルの先頭の表にまとめる

## 参考にするところ
- `docs/tasks/BATCH-visual2.md`（共通の決まりと参考の行番号）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚のテストを足す。DOM や音を使わない部分を Node で）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/ui/sfx.js`、`src/ui/storage.js`、`src/ui/app.js`、`src/ui/dom.js`、`src/ui/screens/tabs.js`、`src/ui/screens/live.js`、`src/ui/screens/week.js`、`index.html`、`tests/sfx.test.js`、`tests/all.js`、`docs/tasks/T-017-sfx.md`
- 確かめたこと：`npm test` 226件成功 / 0件失敗（`tests/sfx.test.js` に5件追加、`index.html` の `modulepreload` 最新）。変更 UI 7ファイルの `node --check` 通過。`npm run sim`（300シーズン）：打率.239 / 得点3.78 / 盗塁68 / 本塁打149 / 防御率3.47（OK、従来と同一結果）。375px：未確認
- 自分で決めたこと：`src/ui/sfx.js` の先頭に7種レシピ（`SFX_SPECS`）・打席/スロット対応表（`SFX_ATBAT_MAP`・`SFX_SLOT_MAP`・`SFX_USAGE_TABLE`）を集約し、ノイズ生成は `Math.random()` を使わず `src/core/rng.js` で決定的に生成。音量は `SFX_MASTER_GAIN = 0.55` のマスターゲインで控えめに調整。決定ボタン（`secondary`・`danger`・`no-sfx` 以外の `btn`）押下時は、直後の結果音（ヒット・本塁打・三振など）が鳴らないときだけ `pop` を鳴らして重複音を防いだ。打席結果は `1B`・`BUNT_HIT`→`hit`、`2B`・`3B`→`double`、`HR`→`homerun`、`K`→`strikeout`、スロットは `gold`→`coin` 1回、`rainbow`→`coin` 2回（遅延0.22秒）とし、`clash` は T-019 のカットイン用にレシピと表を用意した。iPhone Safari 向けに初回ユーザー操作（`pointerdown`/`touchend`/`click`/`keydown`）まで `AudioContext` を作らず、`visibilitychange`/`pagehide` で再生停止・`suspend` するようにした
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 Claude：テスト237件・sim 変わらず。375px で試合の画面を確認。問題なし
