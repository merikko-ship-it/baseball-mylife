# T-008 併殺・バント・進塁・守備・捕手・コースに効く特殊能力

- 状態：確認済み
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 記号 B・D・E・F・G・H・J・N・Q の仕組みを作り、その特殊能力の効果を入れる（`tRunHard`・`tForward`・`tRhythm`・`tNoShake` は作戦の傾向なので、効果の入れ口だけ作って T-010 で使う）

## 参考にするところ
- `docs/tasks/BATCH-skills.md`（共通の決まり）・`docs/tasks/T-005-skills-plan.md`（案。「新しい仕組みが要るもの」の記号 A〜Z）
- `src/core/config.js` 542行目〜（skills）、`src/core/league/skills.js`、`src/core/league/game.js`

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/league/skills.js`、`src/core/league/lineup.js`、`src/core/league/game.js`、`tests/skills.test.js`、`docs/tasks/T-008-skills-field.md`
- 確かめたこと：
  - `npm test`：191件成功 / 0件失敗（記号 B・D・E・F・G・H・J・N・Q の27種と作戦の傾向4種の入れ口・`playGame` 完走テスト7件を追加）
  - `npm run sim`（300シーズン平均）：打率 .242・本塁打 154/球団・盗塁 67/球団・防御率 3.63・得点 3.94/試合（BATCH-skills.md の範囲内）
  - 375px：未確認（画面なしの自動実行・UI変更なし）
- 自分で決めたこと：
  - `buntMaster` は `buntSure` の上位型のため、両方を持つ場合は `buntMaster` だけ効く（置きかわる）形にした
  - `charge`（一・三塁）・`laserArm`（外野）・`rushDefense`（二・三塁走者）は該当する選手が1人以上いれば1回分適用し、重複加算しない形にした
  - 進塁死（`extraBaseOutRate`）の基準率は 0 とし、`laserArm`・`plateGuard`（本塁突入時のみ）・`tRunHard` 入れ口の合計確率で判定する形にした
  - `crossAngle` は左右情報が渡らない単独テスト等で誤発火しないよう、`sameSide` または `c.throws`・`sit.lefty` が揃っているときだけ逆左右判定を行うようにした
  - T-010 用の作戦の傾向の入れ口（`hasTendency`・`tendencyDef`）を `skills.js` に置き、`effect` キーを `tRunHard: { extraBase, outRate }`・`tForward: { def, errorMul }`・`tRhythm: { errorMul }`・`tNoShake: { catcherMul }` に統一した（`tNoShake` は `catcherLead` と `framing`/`framingPlus` の1からの差分に倍率を掛ける）
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
