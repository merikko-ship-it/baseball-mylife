# T-033 新聞の1面に挿絵を入れる

- 状態：確認済み
- 計画の項目：テストプレイの直し（2026-12-05 ユーザーの要望）
- 担当：Antigravity

## やること
1. 新聞（`src/ui/screens/tabs.js` の新聞の紙面、`.paper-head` の大見出しの下）に、1面の挿絵を1枚入れる。横幅いっぱい・16:9、紙面になじむように薄い枠
2. 何を描くかは、その号の大見出しのできごとで決める（決め方は `src/core/newspaper.js` の号の情報に `art`（{ kind, id, variant, poseId, teamId } など）を足して、計算側で決める。DOM なし）
   - 試合（本塁打・サヨナラ・好投・節目の記録など）：主人公のポーズ（`poseSvg`：本塁打 `homerun`、打撃 `batting`、投手 `pitching`）を、球団色の背景（`allStar` か `farmField` の背景、または単色＋集中線のような簡単な背景）に重ねる。主人公が出ていない号は、主人公の球団のマスコット `cheer`
   - できごと（ケガ・結婚・キャプテン・秘境の特訓・国際大会・契約更改・スキャンダル・オールスター・引退など）：T-027 の `pickWeekScene` と同じ考え方で、そのできごとの場面（`sceneView`）
   - 優勝：マスコットと主人公
3. 過去の号（`issueList`）を開いたときも、同じ挿絵が出る（保存は `art` の小さな情報だけ。SVG の文字列は保存しない）。古い号で `art` がなければ挿絵なし
4. 紙面のすみのマスコット（T-030）とぶつからないように配置

## 参考にするところ
- `docs/tasks/BATCH-visual3.md`（SVG の使い方の決まり。`src/ui/svg/*.js` は読まない、`API.md` だけ）
- `src/ui/scene.js`（`sceneView`・`heroPose`・`pickWeekScene`）、`src/core/newspaper.js`（`gameIssue`・`weeklyIssue`・`captainIssue`・`mountainCampIssue`）

## 守ること
- 計算は変えない（`npm run sim` が変わらない）。セーブが大きくなりすぎない（1号あたり数十バイト）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（号ごとに art が決まる・古い号で art がなくても落ちない、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/newspaper.js`（`gameIssue`・`weeklyIssue`・`rivalIssue`・`captainIssue`・`mountainCampIssue` に `art` メタ情報を付与、DOM/SVG 文字列不使用）
  - `src/ui/scene.js`（`paperArtSceneOpts`・`paperArtView` を追加し、過去の号も当時の球団・表情で16:9挿絵を描画）
  - `src/ui/screens/tabs.js`（`issueFront` の `.paper-head` 直下に `paperArtView` を配置）
  - `css/style.css`（`.scene-stage.paper-art` の余白・紙面調和用の薄い枠を追加）
  - `tests/paperArt.test.js`・`tests/all.js`（新規テスト6件追加）
  - `docs/tasks/T-033-paper-art.md`（完了報告記入）
- 確かめたこと：
  - `npm test`：321 件成功 / 0 件失敗（新規 `paperArt.test.js` 6件含む）
  - `npm run sim`：300シーズン実行でベースラインと完全一致（打率 .239 / 得点 3.775 / 盗塁 67.682 / 防御率 3.47）
  - 375px：未確認（画面なし自動実行のためブラウザ実機表示は未確認）
- 自分で決めたこと：
  - `art` の形式：`{ kind, id, variant, poseId, teamId, actor, expr }` のうち必要なキーだけを残す軽量オブジェクト（1号あたり数十バイト・SVG文字列なし）とし、保存と `archiveSeason` の互換性を保った
  - 試合の号の背景：`allStar` 背景＋球団色＋`poseSvg`（`homerun` / `batting` / `pitching`）で統一し、主人公未出場時は `mascot` 背景構成、日本一は `champion` として主人公＋マスコットを重ねる構成にした
  - 過去号の再現：主人公が後日移籍・ケガしても過去の号の見た目が変わらないよう、`art.teamId` と `art.expr` を使って描画時の一時コピーに反映した
- 確認したいこと：
  - 375px 幅の新聞1面で、大見出し直下の16:9挿絵（`.scene-stage.paper-art`）の薄い枠と、紙面下部のマスコット（`.paper-mascot`）のバランスに違和感がないか
  - 試合の号の背景を `allStar` に統一した点について、より簡素な背景など別案がよいか

## 確認（Claude が書く）
- 2026-12-06 Claude：npm test・sim 一致を確認。375px で新しい号の1面の挿絵（マスコット）を確認。試合の号の背景は allStar のままでよい
