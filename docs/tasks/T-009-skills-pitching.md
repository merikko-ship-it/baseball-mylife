# T-009 投手の球種の選び方と継投に効く特殊能力

- 状態：依頼中
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 記号 S・T の仕組みを作り、特殊能力（`changeLook`・`longRelief`・`quickReady`・`pacing`・`stopper`）の効果を入れる
- 作戦の傾向のうち継投・球種に関わるもの（`tFinesse`・`tPower`・`tRubberFirst`・`tRubberThird`・`tMopUp`・`tCloseGame`・`tLongLeash`・`tSetupAce`・`tWinHunger`・`tCloserRole`・`tLeadRole`・`tGoDistance`・`tOneBatter`・`tSaveHunt`・`tSaveEnergy`）は、入れ口だけ作って T-010 で使う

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
