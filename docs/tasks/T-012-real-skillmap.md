# T-012 実在データの変換表の入れかえと、読み込み中だけ元の名前で表示

- 状態：確認済み
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」（一括実行 `docs/tasks/BATCH-skills.md`）
- 担当：Antigravity

## やること
- `data/private/skill-map-draft.md` の対応で、変換（`scripts/convert-lib.js` と `data/private/meta_2026.json`）を入れかえ、「表示だけ・効果なし」（`extraSkills`）をなくす。作戦の傾向は `tendencies` に、球団キラーは `rival` ＋ 相手の球団に
- 読み込むデータファイルに「本作の id → 表示する名前」の対応を入れ、読み込んでいる間だけ特殊能力・作戦の傾向を元の名前で表示する（外すとオリジナルの名前に戻る）。元の名前は `data/private/` の中だけ
- 変換し直して `data/private/real_2026_1_40.json` を作り直し、5シーズン回した打率・本塁打・防御率・盗塁を報告（この枚では補正はしない）

## 参考にするところ
- `docs/tasks/BATCH-skills.md`（共通の決まり）・`docs/tasks/T-005-skills-plan.md`（案。「新しい仕組みが要るもの」の記号 A〜Z）
- `src/core/config.js` 542行目〜（skills）、`src/core/league/skills.js`、`src/core/league/game.js`

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚の効果のテストを足す）
- [x] `npm run sim` の結果を報告（BATCH-skills.md の範囲内）
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`scripts/convert-lib.js`、`scripts/convert-real-data.js`、`src/core/roster.js`、`src/core/league/skills.js`、`src/core/hero/events.js`、`tests/realdata.test.js`、`docs/tasks/T-012-real-skillmap.md`（個人用 Git 対象外：`data/private/meta_2026.json`、`data/private/real_2026_1_40.json`）
- 確かめたこと：
  - `node scripts/convert-real-data.js`：836名（投手433/野手403）をエラーなく変換、`extraSkills` 0人、作戦の傾向持ち 726人、因縁の相手持ち 48人（すべて `rivalTeam` 付き）、表示名マップ（特殊能力108種・作戦の傾向32種・球団別12球団）を確認
  - `npm test`：204件成功 / 0件失敗（`extraSkills` 廃止、`tendencies`・`rivalTeam` 変換、未対応エラー、適用中のみパック名表示・解除後オリジナル復帰、旧形式互換・不正マップ検証のテストを更新・追加）
  - `npm run sim`（架空リーグ300シーズン平均）：打率 .239・本塁打 149/球団・盗塁 68/球団・防御率 3.47・得点 3.78/試合（すべて目安・BATCH-skills.md の範囲内）
  - `node scripts/sim-league.js --roster data/private/real_2026_1_40.json --seasons 5`（実在データ5シーズン平均）：打率 .199・本塁打 120/球団・防御率 2.60・盗塁 114/球団・得点 2.88/試合（この枚では補正なし）
  - 375px：未確認（画面なしの自動実行・UIレイアウト変更なし）
- 自分で決めたこと：
  - ロスターパックのトップレベルに `skillNames`・`tendencyNames`・`rivalTeamNames` を持たせ、`applyRosterPack` 中は `CONFIG.skills.defs` / `CONFIG.tendencies.defs` の `name` を上書きして `CONFIG.skills.rivalTeamNames` を設定し、`clearRosterPack` で初期名へ戻す方式にした（名前を持たない旧形式パックも互換維持）
  - `skillDisplayName` を追加し、`rival` は `rivalTeamNames[p.rivalTeam]` があればその球団別の名前で表示し、`practiceCue` や先輩の指導の文面でも重複した「（対…）」を付けないようにした
  - 球団別対策は未出現の球団も含め12球団すべてを `meta_2026.json` の変換表に登録した
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 一括実行のあとにまとめて確認。自分で決めたことは方針どおり。npm test 204件通過、架空リーグ sim は打率 .239・防御率 3.47 で範囲内、公開側に実名なし。375px は iPhone でまとめて確認する
