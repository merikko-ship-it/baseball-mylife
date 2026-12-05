# T-016 人物の顔（監督・記者・交際相手・家族・スタッフ・社長・不動産屋・医師）

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V1（一括実行 `docs/tasks/BATCH-visual1.md`）
- 担当：Antigravity

## やること
- `src/ui/people.js`：v3 の `generatePersonFromSeed` と hybrid の `renderNpcInner` を移し、`personFace(kind, { seed, expression, size, teamId })` で顔を出す。kind：manager（監督。球団 id をシードに球団ごとに別人）・coach・reporter（スポーツ紙）・tabloid（週刊誌）・president（球団社長。球団ごとに別人）・realtor・doctor（最先端クリニックの医師。白衣は清潔に、マッドサイエンティスト風にしない）・staff（栄養士・トレーナー・治療師）・partner（交際相手。出会い方5種で服を変える。女性）・spouse（配偶者。交際相手と同じ見た目を引き継ぐ）・child（年齢で4段階）
- 新しい SVG が届くまで、参考にない人物（コーチ・週刊誌の記者・スタッフ・子どもなど）は v3 のモブ生成の服違いで仮に作る（あとで差し替えやすい形に）
- 顔を出す画面：監督との面談（`meeting.js`）・家族（`family.js`）・暮らしとお金（`money.js`。スタッフ）・迷うできごと（`dilemma.js`。話し手）・契約更改（`contract.js`。相手として社長）・週のできごとで記者やコーチが話すところ
- テスト：kind ごとに表示できる・同じシードで同じ顔・id の重複なし

## 参考にするところ
- `docs/tasks/BATCH-visual1.md`（共通の決まりと参考の行番号）・`docs/spec-phase2.md` の「2f ビジュアルと演出」

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚のテストを足す）
- [x] `npm run sim` の結果を報告
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/look.js`、`src/ui/people.js`、`src/ui/screens/meeting.js`、`src/ui/screens/family.js`、`src/ui/screens/money.js`、`src/ui/screens/dilemma.js`、`src/ui/screens/contract.js`、`src/ui/screens/week.js`、`css/style.css`、`index.html`、`tests/people.test.js`、`tests/all.js`、`docs/tasks/T-016-people.md`
- 確かめたこと：`npm test` 221件成功 / 0件失敗（`people.test.js` に5件追加＋`index.html` の `modulepreload` 最新）。変更 UI 7ファイルの `node --check` 通過。`npm run sim`（300シーズン）：打率.239 / 得点3.78 / 盗塁68 / 本塁打149 / 防御率3.47（OK、従来と同一結果）。375px：未確認
- 自分で決めたこと：`CONFIG.look.people` に11種・6表情・背景色・出会い方5種の服装・スタッフ3種・子ども4段階（0-2/3-6/7-12/13+）を集約し、`src/core/look.js` の `generatePersonFromSeed` でシード決定、`src/ui/people.js` の `RENDERERS` テーブルで差し替えやすい形で描画する構成にした。`manager`/`president`/`coach` は `teamId` シード（SVG 内に球団名・頭文字は書かず色のみ反映）、`spouse` は `partner` と同じシードを引き継ぎネックレスと落ち着いた背景を付与。`doctor` は清潔な白衣＋聴診器＋水色背景としマッドサイエンティスト要素を除外。`money.js` の住まい欄に不動産屋の案内行も添え、`family.js` の既存 `familyLines` を残しつつ顔つき表示用の `familyView` を追加した
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 確認済み。npm test 221件通過・sim 変化なし。プレビューで 40px・96px の顔と、375px の外見を選ぶ画面（女性・髪タブ）を確認、崩れなし
