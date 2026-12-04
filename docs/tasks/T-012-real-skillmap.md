# T-012 実在データの変換表の入れかえと、読み込み中だけ元の名前で表示

- 状態：依頼中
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
