# T-016 人物の顔（監督・記者・交際相手・家族・スタッフ・社長・不動産屋・医師）

- 状態：依頼中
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
- [ ] `npm test` がすべて通る（この枚のテストを足す）
- [ ] `npm run sim` の結果を報告
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：
- 一括：

## 確認（Claude が書く）
