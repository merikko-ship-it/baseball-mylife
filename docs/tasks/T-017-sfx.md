# T-017 効果音（Web Audio）と設定の ON/OFF

- 状態：依頼中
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
- [ ] `npm test` がすべて通る（この枚のテストを足す。DOM や音を使わない部分を Node で）
- [ ] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：
- 一括：

## 確認（Claude が書く）
