# T-010 作戦の傾向の枠と、監督（自動）の新しい仕組み

- 状態：確認済み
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
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/league/skills.js`、`src/core/league/player.js`、`src/core/hero/create.js`、`src/core/roster.js`、`src/core/hero/week.js`、`src/core/league/lineup.js`、`src/core/league/stats.js`、`src/core/hero/trust.js`、`src/core/league/game.js`、`tests/league.test.js`、`tests/skills.test.js`、`docs/tasks/T-010-tendencies.md`
- 確かめたこと：
  - `npm test`：201件成功 / 0件失敗（作戦の傾向32種の登録・架空付与・盗塁3種・記号 X/Y/Z・T-008/T-009 入れ口の本番 `CONFIG` 動作・実戦完走の6件を追加）
  - `npm run sim`（300シーズン平均）：打率 .239・本塁打 149/球団・盗塁 68/球団・防御率 3.47・得点 3.78/試合（すべて目安・BATCH-skills.md の範囲内）
  - 375px：未確認（画面なしの自動実行・UI変更なし）
- 自分で決めたこと：
  - `CONFIG.tendencies.exclusive` に矛盾する傾向7対を定義し、`rollNpcTendencies` で排他抽選して同時所持を防いだ。主人公作成時（`createHero`）は `p.tendencies = {}` にリセットし、ランダム付与されない形にした
  - 記号 X（`autoTactics`）のバント・エンドラン基準率と条件補正を `config.js` にまとめ、打撃の指示モード（`ctx.input` が打撃指示の打席）では自動打ち方・自動作戦を掛けない形にした
  - 記号 Y（`autoSub`）の代打・代走・守備固めの発動イニング・点差条件・最低上昇幅・発動率を `config.js` にまとめ、主人公（`p.hero`）や `force.mode === "bench"`・`spec.pinch` 対象選手は自動交代対象から外した
  - 記号 Z（`gameForm`）は架空選手の試合ごとの調子補正を標準偏差 1.6・上限 ±4.5 に `tStreaky`/`tSteady` の倍率を掛けて試合中キャッシュし、`tByFeel` は調子補正 +1.2 以上で直球 +0.08、−1.2 以下で −0.08（主人公は体調レベル補正から判定）とした
  - 自動作戦の送りバントで打席数整合を保つため `blankBatting()` に `sac` を足し、`tallyPA` に `SAC`/`BUNT_HIT` の処理を追加した
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
