# T-007 場面で効く特殊能力

- 状態：依頼中
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 記号 A・C・I・K・L・M・O・P・R・U・V・W の仕組みを作り、その特殊能力の効果を入れる（試合の計算に、回・点差・アウト・満塁・裏・その試合の成績・本拠地・月・打順・代打・ポストシーズン・相手の球団・投手ごとの失点 を渡す）
- `rival`（因縁の相手）は選手に相手の球団 `rivalTeam` を持たせる。架空選手はランダム、主人公は覚えたときに決める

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
