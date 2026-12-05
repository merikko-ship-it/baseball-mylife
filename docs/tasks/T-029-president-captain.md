# T-029 球団社長（契約更改の相手）とキャプテン

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V3（一括実行 `docs/tasks/BATCH-visual3.md`）
- 担当：Antigravity

## やること
1. **球団社長**：各球団に1人。名前と顔は球団 id から決める（`personFace('president', { seed })`。実在データを読み込んでも架空の人物）。契約更改の交渉の相手として、顔・名前・会話・`officeRoom` の挿絵で出す。大きな契約（複数年・高額）とポスティングの申し出のときも社長が出る。名前は保存しなくてよい（毎回 id から）
2. **キャプテン**（`spec-phase2.md` 2f の叩き台）
   - 各球団に1人。開幕前（春季キャンプの週）に、一軍の 27歳以上で、総合力と（主人公なら）監督の信頼度が高い選手から決める。前の年のキャプテンが条件を満たせば続ける
   - 主人公は、信頼度が高く（叩き台 80以上）27歳以上なら、春季キャンプで指名されることがある（叩き台 50%）。受けるか断るかを選ぶ（監督の顔・`managerRoom`）
   - 主人公がキャプテンの間：信頼度とファンの上がり方 ×1.1、チームが5連敗以上するとやる気が下がりやすい（−3 など）。打席の補正はつけない
   - 選手画面・顔の横に「C」のバッジ（`itemSvg('captain')`。T-025 で `p.captain || life.captain` を見るところまで作ってある）。保存は `p.captain = 年` など
   - 数字は `CONFIG.captain` に
3. キャプテンになった・外れたことは新聞の見出し・ログに

## 守ること
- `npm run sim` の数字が大きく変わらないこと（架空選手のキャプテンは見た目だけで、計算には効かせない）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（各球団にキャプテン1人・条件・主人公の指名と断る・効果・古いセーブ、のテストを足す）
- [x] `npm run sim` が大きく変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/hero/president.js`（新規）、`src/core/hero/captain.js`（新規）、`src/core/league/season.js`、`src/core/hero/trust.js`、`src/core/hero/life.js`、`src/core/hero/dilemmas.js`、`src/core/newspaper.js`、`src/core/career.js`、`src/core/batch.js`、`src/core/save.js`、`src/ui/screens/captain.js`（新規）、`src/ui/screens/contract.js`、`src/ui/screens/week.js`、`src/ui/screens/home.js`、`src/ui/screens/batch.js`、`src/ui/screens/dilemma.js`、`src/ui/screens/rivals.js`、`src/ui/screens/tabs.js`、`src/ui/scene.js`、`src/ui/format.js`、`index.html`、`tests/captain.test.js`（新規）、`tests/all.js`、`docs/tasks/T-029-president-captain.md`
- 確かめたこと：`npm test`（292件成功 / 0件失敗、`tests/captain.test.js` 7件と `index.html` の `modulepreload` 最新チェック、変更UIファイルの Node import 確認含む）、`npm run sim`（300シーズン：打率.239・得点/試合3.775・チーム盗塁67.682 で変更前と完全一致）。`src/ui/svg/*.js`・`CLAUDE.md`・仕様書・計画書は無変更
- 自分で決めたこと：
  - `presidentOf(teamId)` は `Rng.fromSeed(\`president-name-${id}\`)` で姓名と `seed: \`president-${id}\`` を決定論的に生成（セーブ非保存・実在ロスター読込時も架空人物）。`CONFIG.contract` に `bigOffer: 10000`・`megaOffer: 30000` を置き、契約更改（大型契約バッジ・結果ダイアログ含む）・ポスティング申し出・トレード打診の社長表示を統一した
  - `CONFIG.captain`（`minAge: 27`, `heroMinTrust: 80`, `heroKeepMinTrust: 65`, `heroOfferChance: 0.5`, `offerWeekInPhase: 0`, `trustMul: 1.1`, `fansMul: 1.1`, `loseStreakThreshold: 5`, `loseStreakMotivation: -3`）を新設。NPC選出は一軍27歳以上の総合力順で決定論（`G.rng` 不使用）、主人公打診は派生乱数で判定
  - 主人公の信頼度・ファン増加の `×1.1` はプラス増加時のみ適用し、公式戦中の5連敗以上でやる気 −3 を付与。就任・退任は `captainIssue` と `weeklyIssue` でコマイスポーツおよび `G.log` に残し、未回答打診は週越しで期限切れにした
- 確認したいこと：375px：未確認（実機・ブラウザでの契約更改・ポスティング・キャプテン打診ダイアログと C バッジの375px表示確認をお願いします）。一括：続ける

## 確認（Claude が書く）
- 2026-12-05 Claude：テストで確認（375px の画面は Phase 3 の報告のあとテストプレイで見る）
