# T-030 球団マスコット

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V3（一括実行 `docs/tasks/BATCH-visual3.md`）
- 担当：Antigravity

## やること
1. マスコットの名前を12球団分 `CONFIG.teams[i].mascotName` に（オリジナル。愛称とモチーフから。例：スノーウルヴズの狼なら「ウルフィ」のような短い名前。実在のマスコット名に似せない）
2. 絵は `mascotSvg({ motif: CONFIG.teams[i].mascot, color, ink, letter, pose, seed })`（`teamArt` の色）。実在データで mascot がなければ出さない
3. 出すところ：
   - ファン感謝デー（オフの週。今ファンに関わるできごとがあればそこ、なければオフの最初の週の週のまとめに小さく）：`fanDay` の挿絵 ＋ マスコット `cheer`
   - 優勝（リーグ優勝・日本一）：挿絵の右下にマスコット `cheer`
   - オールスター：`allStar` の挿絵にマスコット `wave`
   - 球団の情報（成績タブの順位表など、球団名を出しているところ）に小さく（24px）。重くなるなら順位表は省いてよい
   - 新聞の紙面のすみに、主人公の球団のマスコット（小さく）
4. 名前を出すときは SVG の外の文字で

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（12球団すべてで mascot・mascotName がある・mascot がないとき出さない、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/config.js`（12球団にオリジナルの `mascotName` を追加）
  - `src/ui/svgBridge.js`（`teamMascot`, `renderMascotSvg` を追加。`mascot` 欠損時は `null` / `""`）
  - `src/ui/format.js`（`mascotName`, `mascotIcon` を追加）
  - `src/ui/scene.js`（`sceneView` / `sceneViewHtml` のマスコット枠・右下コーナー `pos-corner-br` 対応、`pickWeekScene` のファン感謝デー・オールスター・リーグ優勝・日本一対応）
  - `src/ui/screens/week.js`（オールスター・ポストシーズン優勝・週のまとめのファン感謝デー・シーズン終了順位表と日本一にマスコット表示）
  - `src/ui/screens/tabs.js`（成績タブ順位表に24pxマスコット、新聞1面の右すみに主人公球団マスコットと名前表示）
  - `src/ui/screens/home.js`（選手カードの球団情報行に24pxマスコット表示）
  - `css/style.css`（`.is-mascot`, `.pos-corner-br`, `.team-cell`, `.team-info-line`, `.paper-mascot` 等のスタイル追加）
  - `tests/svgBridge.test.js`, `tests/scene.test.js`（12球団マスコット・欠損時非表示・挿絵配置・`pickWeekScene` のテスト追加）
- 確かめたこと：
  - `npm test`：295 件成功 / 0 件失敗
  - `npm run sim`：300シーズン平均 打率.239 / 出塁.298 / 長打.384 / 得点/試合3.78 / 防御率3.47（変更前と完全一致）
  - 375px：未確認（画面なしの自動実行のため）
- 自分で決めたこと：
  - 12球団の `mascotName` をオリジナルで命名（ウルポン／スタックン／ベアルン／モクラン／タートン／フェニッチ／オルピン／フクにゃん／ラビタン／シトりん／サンボー／マンティ）
  - 優勝・日本一の挿絵は専用背景がないため `allStar` 背景＋主人公中央＋右下コーナー枠（`pos-corner-br`）にマスコット `cheer` とし、マスコット名は SVG 外の文字で表示
  - 新聞の紙面は `.paper-box` 右すみに36pxマスコット＋名前を配置（`mascot` がないときは従来通り非表示）
- 確認したいこと：
  - なし（一括：続ける）

## 確認（Claude が書く）
- 2026-12-05 Claude：テストで確認。マスコット名はオリジナル（実在のマスコット名と重ならないことを確認）
