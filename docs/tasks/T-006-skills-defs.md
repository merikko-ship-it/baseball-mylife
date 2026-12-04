# T-006 新しい特殊能力の登録と、仕組みのいらない効果

- 状態：確認済み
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
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/league/skills.js`、`src/core/league/game.js`、`src/ui/skillview.js`、`css/style.css`、`tests/skills.test.js`、`docs/tasks/T-006-skills-defs.md`
- 確かめたこと：
  - `npm test`：177件成功 / 0件失敗（新規78種登録・打者7種/投手14種の効果・架空選手の配布とsuper条件・練習での習得のテスト5件を追加）
  - `npm run sim`（300シーズン平均）：打率 .241・本塁打 151/球団・盗塁 64/球団・防御率 3.57・得点 3.88/試合（BATCH-skills.md の範囲内）
  - 375px：未確認（画面なしの自動実行のため。`.sk-list` でチップの潰れ防止と行間調整のみ実施）
- 自分で決めたこと：
  - `summer`（`role: "both"`）の練習は、野手でも覚えられるよう既存の `recovery` と合わせて `["mental", "stamina"]` にした
  - `game.js` の `sameSide` 判定は、両打ちが常に投手と逆打席になるよう `c.throws === bt.bats` とした
  - `tests/skills.test.js` の既存テスト「架空の選手の一部が特殊能力を持つ〜」は、新確率で保有率が98%超になるため上限 `0.98` を外し「80%超かつ平均2〜12個」の検証に変更した
  - 選手画面の特殊能力一覧が多数の能力でも見やすいよう、`skillview.js`（未登録cueのガード含む）と `css/style.css` に `.sk-list` スタイルを足した
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
