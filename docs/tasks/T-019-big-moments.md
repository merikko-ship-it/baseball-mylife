# T-019 ホームランの揺れと白フラッシュ、にらみ合いのカットイン

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V2（一括実行 `docs/tasks/BATCH-visual2.md`）
- 担当：Antigravity

## やること
- `src/ui/fx.js`：画面の揺れ（cardShake）と白フラッシュ（whiteFlash）を出す関数。主人公の本塁打・サヨナラ・優勝が決まる打席で使う（相手の本塁打では揺らさない）
- にらみ合いのカットイン：主人公の打席（投手なら登板中の打者）が「勝負どころ」（得点圏に走者がいる7回以降、またはライバルとの対決）のとき、打席の前に左右から主人公と相手の顔（`avatarSvg`、表情 serious、漫符）がスライドインして clash の音。1〜1.5秒で自動で消え、タップで飛ばせる
- おまかせモードでは試合の途中を見せないので、週のまとめで主人公の本塁打があったときだけ小さく白フラッシュ（揺れなし）
- 設定の「演出の速さ」が fast ならカットインなし・フラッシュだけ短く。prefers-reduced-motion なら揺れとフラッシュなし

## 参考にするところ
- `docs/tasks/BATCH-visual2.md`（共通の決まりと参考の行番号）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚のテストを足す。DOM や音を使わない部分を Node で）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/ui/fx.js`、`src/ui/avatar.js`、`src/ui/screens/live.js`、`src/ui/screens/week.js`、`src/ui/app.js`、`css/style.css`、`index.html`、`tests/fx.test.js`、`tests/all.js`、`docs/tasks/T-019-big-moments.md`
- 確かめたこと：`npm test` 237件成功 / 0件失敗（`tests/fx.test.js` 7件追加、`index.html` の `modulepreload` 最新）。変更・追加 JS 6ファイルの `node --check` 通過。`npm run sim`（300シーズン）：打率.239 / 得点3.78 / 盗塁68 / 本塁打149 / 防御率3.47（OK、従来と同一結果）。375px：未確認
- 自分で決めたこと：`src/ui/avatar.js` に `expression: "serious"`（`mood: "serious"` 別名対応）を追加し、真剣な目・吊り眉・真一文字の口を描画（未指定時の既存出力は維持）。`src/ui/fx.js` に画面揺れ（`cardShake`）・白フラッシュ（`whiteFlash`）・にらみ合いカットイン（`createClashOverlay` / `dismissActiveClash`）・優勝決定判定（`isClinchGame`）・勝負どころ判定（`isBigMatchup` / `shouldShowClash`）・おまかせ週まとめ控えめフラッシュ判定（`planSummaryHrFlash`）を集約。カットイン表示時間は1350ms（自動消滅・タップ/キーで即スキップ）、左右パネル色は `CONFIG.teams[teamId]` の `color` / `ink` を使用してSVG内に球団名や参考固有文字列を含めない形にした。`settings.speed === "fast"` ではカットイン非表示・揺れなし・フラッシュ短縮（200ms / 週まとめ160ms）、`prefers-reduced-motion` では揺れ・フラッシュを無効化した。投手の `summary.perf[k].hr` は被本塁打のためおまかせフラッシュから除外した
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 Claude：375px でにらみ合いのカットイン（真剣な顔・球団色・タップで飛ばす）とホームランの演出を確認。問題なし
