# T-007 場面で効く特殊能力

- 状態：確認済み
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- 記号 A・C・I・K・L・M・O・P・R・U・V・W の仕組みを作り、その特殊能力の効果を入れる（試合の計算に、回・点差・アウト・満塁・裏・その試合の成績・本拠地・月・打順・代打・ポストシーズン・相手の球団・投手ごとの失点 を渡す）
- `rival`（因縁の相手）は選手に相手の球団 `rivalTeam` を持たせる。架空選手はランダム、主人公は覚えたときに決める

## 参考にするところ
- `docs/tasks/BATCH-skills.md`（共通の決まり）・`docs/tasks/T-005-skills-plan.md`（案。「新しい仕組みが要るもの」の記号 A〜Z）
- `src/core/config.js` 542行目〜（skills）、`src/core/league/skills.js`、`src/core/league/game.js`

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/calendar.js`、`src/core/league/skills.js`、`src/core/league/game.js`、`src/core/league/player.js`、`src/core/league/season.js`、`src/core/career.js`、`src/core/hero/events.js`、`src/core/roster.js`、`src/core/save.js`、`tests/skills.test.js`、`docs/tasks/T-007-skills-situation.md`
- 確かめたこと：
  - `npm test`：184件成功 / 0件失敗（T-007 の記号 A・C・I・K・L・M・O・P・R・U・V・W 25種と `playGame`・セーブ互換のテスト7件を追加）
  - `npm run sim`（300シーズン平均）：打率 .242・本塁打 155/球団・盗塁 67/球団・防御率 3.64・得点 3.95/試合（BATCH-skills.md の範囲内）
  - 375px：未確認（画面なしの自動実行・UI変更なし）
- 自分で決めたこと：
  - `CONFIG.skills.defs` の `walkoff`（`minLead: -1, maxLead: 0`）・`lastDitch`（`outs: 2`）・`bigOut`（`outs: 2`）にしきい値を追加した
  - `pickRivalTeam` は自球団以外かつ同じリーグの球団から優先して選ぶようにした（該当がない場合のみ他球団から選ぶ）
  - `presence`（O）の投手側効果は正の得点圏能力（`clutch` がプラスのとき・`showman`・`basesFull`）にのみ `rispMul` を掛け、マイナス効果（`timid`・`clutch` がマイナスのとき）は弱めないようにした
  - `unshaken`（U）は「失点直後の打者」を「走者なし」より優先し、走者なし判定は `sit.runners === false` のときだけ効くようにした
  - `pinchHit`（M）は代打で出場した最初の打席のみ有効にし、その打席前の盗塁死で攻撃が終わった場合は次の打席へ持ち越すようにした
  - `skillList` で `rival` の説明文に相手球団名（`○○との試合で力を発揮する`）を差し込む形にした
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
