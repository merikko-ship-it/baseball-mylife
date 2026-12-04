# T-009 投手の球種の選び方と継投に効く特殊能力

- 状態：確認済み
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 記号 S・T の仕組みを作り、特殊能力（`changeLook`・`longRelief`・`quickReady`・`pacing`・`stopper`）の効果を入れる
- 作戦の傾向のうち継投・球種に関わるもの（`tFinesse`・`tPower`・`tRubberFirst`・`tRubberThird`・`tMopUp`・`tCloseGame`・`tLongLeash`・`tSetupAce`・`tWinHunger`・`tCloserRole`・`tLeadRole`・`tGoDistance`・`tOneBatter`・`tSaveHunt`・`tSaveEnergy`）は、入れ口だけ作って T-010 で使う

## 参考にするところ
- `docs/tasks/BATCH-skills.md`（共通の決まり）・`docs/tasks/T-005-skills-plan.md`（案。「新しい仕組みが要るもの」の記号 A〜Z）
- `src/core/config.js` 542行目〜（skills）、`src/core/league/skills.js`、`src/core/league/game.js`

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/league/skills.js`、`src/core/league/atbat.js`、`src/core/league/lineup.js`、`src/core/league/game.js`、`tests/skills.test.js`、`docs/tasks/T-009-skills-pitching.md`
- 確かめたこと：
  - `npm test`：195件成功 / 0件失敗（記号 S・T の特殊能力5種と作戦の傾向15種の入れ口、`playGame` 完走テスト4件を追加）
  - `npm run sim`（300シーズン平均）：打率 .241・本塁打 154/球団・盗塁 67/球団・防御率 3.61・得点 3.91/試合（BATCH-skills.md の範囲内）
  - 375px：未確認（画面なしの自動実行・UI変更なし）
- 自分で決めたこと：
  - `longRelief` の「回をまたがせやすい」目安を `src/core/config.js` の `effect.battersBonus: 4` として持たせ、`relieverBattersLimit` に加算する形にした（`pacing` の `battersBonus: 2` も先発・救援の交代目安の両方に効く形）
  - `insideShareAdjust` でスイッチヒッター（`bats === "S"`）は投手の利き腕の逆側（左投手なら右打席、右投手なら左打席）として `tRubberFirst` / `tRubberThird` を計算するようにした
  - `tOneBatter` のワンポイント投入は、抑えや主人公投手（`heroRelief`・`askPull` 対象）、および走者なしの先発投手は交代させず、7回以降の左打者時のみ投入・1人投げたら交代する形にした
  - T-010 用の作戦の傾向15種の入れ口を `skills.js` に置き、`effect` キーを `tFinesse: { fastball }`、`tPower: { fastball }`、`tRubberFirst / tRubberThird: { insideVsRight, insideVsLeft }`、`tMopUp: { score }`、`tCloseGame: { score, maxDiff }`、`tLongLeash: { starterBatters }`、`tSetupAce: { score, inning }`、`tWinHunger: { inning }`、`tCloserRole: { closerBonus }`、`tLeadRole: { score }`、`tGoDistance: { fromInning }`、`tOneBatter: { fromInning, maxBatters, score, offPenalty }`、`tSaveHunt: { minLead, maxLead, noLeadFrom, midInning }`、`tSaveEnergy: { starterBatters, pitchFatigue }` に統一した
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
