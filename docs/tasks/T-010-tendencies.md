# T-010 作戦の傾向の枠と、監督（自動）の新しい仕組み

- 状態：依頼中
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 作戦の傾向32種を `CONFIG.tendencies`（特殊能力とは別）に登録し、選手が `tendencies` として持てるようにする。架空の選手は T-005 の確率で持つ
- 記号 X（自動の作戦：バント・エンドラン・打ち方）、Y（架空チームの代打・代走・守備固め）、Z（調子の波）を作り、作戦の傾向の効果を全部入れる（T-008・T-009 で作った入れ口も使う）
- 主人公の指示モード・実況モードの動きは変えない（自動の作戦は、おまかせと架空チームの試合で使う）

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
