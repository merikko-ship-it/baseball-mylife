# T-028 不動産屋と、最先端クリニックの医師

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V3（一括実行 `docs/tasks/BATCH-visual3.md`）
- 担当：Antigravity

## やること
1. **不動産屋**（仕組みは今のまま。見せ方だけ）：暮らしの画面で住まいを替えるとき、不動産屋の顔（`personFace('realtor')`）と会話、`realtorShop`（店）の挿絵。物件を選ぶところは `realtorShop` の `viewing`（内見）。物件ごとの短い紹介文（1行）を CONFIG に
2. **最先端クリニックの医師**（新しい仕組み。`spec-phase2.md` 2f）
   - 大きなケガ（治るまで `CONFIG` のしきい値、叩き台 8週以上）をしたとき、確率（叩き台 40%）で、海外の最先端クリニックの医師が「高額で、早く治るかもしれない新しい治療」を勧めてくる。1回のケガで1回まで
   - 費用：叩き台 年俸の 10%（最低 500万円）。お金が足りなければ受けられない（断るだけ）
   - 受けると：成功（叩き台 60%）なら残りの週が半分（切り上げ）。失敗ならふつうどおり（お金だけかかる）。能力を上げる手術はしない
   - 顔は `personFace('doctor')`、場面は `clinic`。見た目と文章は清潔なクリニックの医師（マッドサイエンティスト風・怪しい博士風にしない）
   - ログ・週のまとめに結果を出す。数字は `CONFIG.doctor` に
3. 計算は `src/core/hero/`（新しいファイル可）、画面は今のケガのダイアログの流れに足す

## 守ること
- 既存のゲームの「博士の手術」に似せない（手術・薬・能力アップの見せ方をしない）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（医師が出る条件・費用・成功で週が半分・失敗で変わらない・1回のケガで1回まで・古いセーブ、のテストを足す）
- [x] `npm run sim` が変わらない（主人公だけの仕組みのため）
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/hero/doctor.js`（新規）、`src/core/career.js`、`src/core/hero/dilemmas.js`、`src/core/batch.js`、`src/core/save.js`、`src/ui/screens/money.js`、`src/ui/screens/doctor.js`（新規）、`src/ui/screens/week.js`、`src/ui/screens/home.js`、`src/ui/screens/batch.js`、`src/ui/format.js`、`css/style.css`、`index.html`、`tests/doctor.test.js`（新規）、`tests/all.js`、`docs/tasks/T-028-realtor-doctor.md`
- 確かめたこと：`npm test`（285件成功 / 0件失敗、`tests/doctor.test.js` 8件と `index.html` の `modulepreload` 最新チェック含む）、`npm run sim`（300シーズン：打率.239・得点/試合3.775・チーム盗塁67.682 で変更前と完全一致）、UI全変更ファイルの Node import 確認（`src/ui/svg/*.js`・`CLAUDE.md`・仕様書・計画書は無変更）
- 自分で決めたこと：
  - `CONFIG.life.homes` 6物件に1行の紹介文 `intro` を追加し、`CONFIG.doctor`（`minWeeks: 8`, `offerChance: 0.4`, `costRate: 0.1`, `minCost: 500`, `costUnit: 10`, `successChance: 0.6`）を配置
  - 不動産屋の案内は `money.js` の住まいカードから `openRealtorDialog` を開く形にし、開いた直後は `realtorShop`（`shop`）、物件タップで `viewing`（内見）と紹介文・費用の吹き出しへ切替、実行時は `moveHome` を呼んで新居の挿絵＋笑顔の吹き出しで完了通知
  - 医師の案内は本筋の `G.rng` をずらさないよう `G.seed`＋年・週・ケガ回数からの派生乱数で判定し、ホームの「やること」と週のまとめ／まとめて進めるの帯・`G.log` に出し、未回答のまま週を越すと期限切れで見送り・同じケガでは再出現しないようにした
  - 医師の見た目・文章は `personFace('doctor')` と `clinic` 背景で清潔な海外最先端クリニック医師として表現し、手術・薬・能力アップの表現を使わないようにした
- 確認したいこと：375px：未確認（実機・ブラウザでの不動産屋ダイアログと医師ダイアログの375px表示確認をお願いします）。一括：続ける

## 確認（Claude が書く）
- 2026-12-05 Claude：375px で不動産屋のダイアログ（店の挿絵・吹き出し・物件の紹介文）を確認。問題なし。医師はテストで確認
