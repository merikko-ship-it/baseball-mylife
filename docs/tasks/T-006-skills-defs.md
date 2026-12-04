# T-006 新しい特殊能力の登録と、仕組みのいらない効果

- 状態：依頼中
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- T-005 の新しい特殊能力78種（作戦の傾向は除く）を `CONFIG.skills.defs` に全部登録する（名前・種類・野手/投手・説明・練習・効果の数字・架空の確率）
- 効果は、T-005 の「仕組みを足さずに書けるもの」（`tGreenLight`・`tSafeRun` を除く21種）だけ入れる。残りは登録だけ（効果は T-007〜T-009）
- 架空の選手の持たせ方（`rollNpcSkills`）を、T-005 の「架空」の確率で持つ形にする。super は元の特殊能力を持っている選手だけ
- 主人公が練習で覚えられるようにする（`practiceCue` の対象に入る）。選手画面の特殊能力一覧が増えても崩れないこと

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
