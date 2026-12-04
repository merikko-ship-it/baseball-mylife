# T-008 併殺・バント・進塁・守備・捕手・コースに効く特殊能力

- 状態：依頼中
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 記号 B・D・E・F・G・H・J・N・Q の仕組みを作り、その特殊能力の効果を入れる（`tRunHard`・`tForward`・`tRhythm`・`tNoShake` は作戦の傾向なので、効果の入れ口だけ作って T-010 で使う）

## 参考にするところ
- `docs/tasks/BATCH-skills.md`（共通の決まり）・`docs/tasks/T-005-skills-plan.md`（案。「新しい仕組みが要るもの」の記号 A〜Z）
- `src/core/config.js` 542行目〜（skills）、`src/core/league/skills.js`、`src/core/league/game.js`

## 完成の条件（確かめ方）
- [ ] `npm test` がすべて通る（この枚の効果のテストを足す）
- [ ] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：
- 一括：

## 確認（Claude が書く）
