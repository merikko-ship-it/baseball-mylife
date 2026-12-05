# T-033 新聞の1面に挿絵を入れる

- 状態：依頼中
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
- [ ] `npm test` がすべて通る（号ごとに art が決まる・古い号で art がなくても落ちない、のテストを足す）
- [ ] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：

## 確認（Claude が書く）
