# T-015 主人公の外見を選ぶ画面と、女子プロ選手

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V1（一括実行 `docs/tasks/BATCH-visual1.md`）
- 担当：Antigravity

## やること
- 選手を作る画面（`src/ui/screens/create.js`）に「外見」を足す：性別（男性・女性）・体型・肌色・髪型・髪色・目・眉・ヒゲ（男性だけ）・メガネ・野球ギア。上に大きな顔のプレビュー（選ぶとすぐ変わる）。「おまかせ」ボタンでシードから決める
- 選んだ外見を主人公に保存（`p.look`、`p.gender`）。古いセーブは男性・シードの外見で補う（`src/core/save.js` の migrate）
- 女子プロ選手：主人公の性別「女性」を選べる。能力・成長・計算は男性と同じ。架空の選手にも女性を少し（`CONFIG.look.femaleRate` 叩き台 0.03）。名前は女性向けの名の候補を `src/core/league/names.js` に足す（実在の人物名にしない）
- 文章で主人公の性別に関わる言い方（「彼」「彼女」「男」など）を探し、中立か出し分けにする。交際相手は主人公が女性のときも女性（仕様どおり）
- 375px で、外見を選ぶ画面が長くなりすぎないよう、項目は折りたたみかタブにする

## 参考にするところ
- `docs/tasks/BATCH-visual1.md`（共通の決まりと参考の行番号）・`docs/spec-phase2.md` の「2f ビジュアルと演出」

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚のテストを足す）
- [x] `npm run sim` の結果を報告
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/ui/screens/create.js`、`css/style.css`、`src/core/hero/create.js`、`src/core/save.js`、`src/core/league/names.js`、`src/core/league/player.js`、`src/core/roster.js`、`src/core/hero/family.js`、`src/core/newspaper.js`、`src/core/hero/events.js`、`src/core/hero/rivals.js`、`src/core/hero/dilemmas.js`、`tests/look.test.js`、`docs/tasks/T-015-hero-look.md`
- 確かめたこと：`npm test` 216件成功 / 0件失敗（`look.test.js` に4件追加＋`modulepreload` チェック含む）。`npm run sim`（300シーズン）：打率.239 / 得点3.78 / 盗塁68 / 本塁打149 / 防御率3.47（OK、従来と同一結果）。375px：未確認
- 自分で決めたこと：外見選択 UI はカード上部にプレビュー（112px）・性別・おまかせ・帽子あり/なし切替を置き、詳細は4タブ（体・肌／髪／顔／小物）で切り替え、髪色は5列スウォッチ、ヒゲは男性時のみ表示にした。おまかせシードは `create-${seq}` の連番にした。架空選手の性別決定（`createPlayer`）は本筋の `rng` を消費しないよう `gender:${L.nextId}:${rng.getState().join(",")}` の別シードにして既存乱数・シミュレーションの再現性を維持した。文章は `family.js` の父親/母親・パパ/ママを性別出し分けにし、`newspaper.js`（女房役→捕手）、`events.js`・`rivals.js`（お前→君）、`dilemmas.js`（硬派→野球一筋）を中立化した。女性名候補 `FEMALE_GIVEN_NAMES` は44件追加（実在の人物名・参考のプリセット名を除外）
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 確認済み。npm test 221件通過・sim 変化なし。プレビューで 40px・96px の顔と、375px の外見を選ぶ画面（女性・髪タブ）を確認、崩れなし
