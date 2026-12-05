# T-040 アイテムの仕組み：大切な持ち物・消耗品・記念品の棚

- 状態：確認済み
- 計画の項目：テストプレイの直し（2026-12-06 ユーザーの要望・決定）
- 担当：Antigravity

## なぜ
大切な持ち物が「伝説の練習ノート」しかなく、お金の使い道や集める楽しみが少ない。
この先、出会いイベントの人物（T-039 の仕組み）がごほうびとして大切な持ち物を渡せるよう、土台を作る。

## やること（数値・品目はすべて `CONFIG.items` に置く）

### 1. 持ち物の保存と土台（`src/core/hero/items.js`、DOM なし）
- 保存：`p.life.items = { key: { [id]: { year, week, from } }, bag: { [id]: 個数 }, effects: [{ id, until }] }` のような小さな形
- 関数：`hasKeyItem`・`giveKeyItem`（お知らせを返す）・`removeKeyItem`・`addConsumable`・`useConsumable`・`activeEffects` など
- 出会いイベント（`src/core/hero/encounters.js`）の結果から `giveKeyItem` を呼べるようにする（人物データに `reward: { keyItem: "xxx" }` と書ける）
- **伝説の練習ノートをこの仕組みに移す**：`p.life.legendNote === true` の古いセーブは、読み込み時に `items.key.legendNote` へ移す。`hasLegendNote` などの関数名は残して中で新しい形を見る。秘境の特訓で使ったら消える動きは今のまま

### 2. 大切な持ち物（1つずつ、持っているだけで小さく効く）
品目は定義だけ足し、今ある できごとから手に入るものを入れる。効果は小さく（練習の伸びや体調まわりだけ。試合の計算は変えない）

| id | 名前 | 手に入る場面 | 効果 |
|---|---|---|---|
| legendNote | 伝説の練習ノート | 今のまま（最後の教え・ウインターリーグの大活躍） | 秘境の特訓の成功率 95%（使うとなくなる） |
| captainBand | 主将の腕章 | キャプテンに任命されたとき | 監督の信頼が下がるときの幅 ×0.8 |
| intlMedal | 代表の金メダル | 国際大会で優勝したとき | やる気が下がる速さ ×0.8 |
| championRing | 日本一のリング | ポストシーズンで優勝したとき（1つ目だけ） | 練習の伸び ×1.02 |
| rookieBall | 初ヒットのボール | 一軍で初安打（投手は初勝利か初セーブ）のとき | なし（思い出の品） |

- 出会いイベント用の品は、後のカードで人物と一緒に足す（このカードでは定義の書き方だけ決める）

### 3. 消耗品（買う・もらう → 好きな週に使う）
| id | 名前 | 値段（万円） | 効果 |
|---|---|---|---|
| drink | 栄養ドリンク | 30 | 使った週：疲労 −20 |
| protein | プロテイン | 50 | 使った週：練習の伸び ×1.2 |
| massage | マッサージ券 | 80 | 使った週：疲労 −40、体調が1段上がる確率 30% |
| charm | 必勝祈願のお守り | 100 | 使ってから4週：ケガのしやすさ ×0.7 |

- 1種類につき持てるのは5個まで。1週に使えるのは1種類1個まで
- 買う場所：お金と暮らしの画面の「持ち物」から。使う場所：行動を選ぶ画面の上に「🎒 持ち物」ボタン（使える消耗品があるときだけ）。使った週の行動の結果に効く
- もらう場面：ファンが `gift.minFans`（5000）以上のとき、週ごとに `gift.chance`（3%）で「ファンからの差し入れ」（栄養ドリンクかプロテインを1個）
- アイコン：ジェネレーターにないので、今は絵文字（🥤・🥛・💆・🧧 など）でよい。後でジェネレーターに足す

### 4. 記念品の棚（保存しない。今の記録から毎回作る）
- タイトル（`title-*`）、表彰（`award-*`）、節目の記録のボール（`milestoneBall`、数字入り）、国際大会の金メダル（`intl-goldMedal`）、社会貢献賞（`charityMedal`）を、ジェネレーターの `itemSvg` で棚に並べる。年ごとに何個とったかも小さく
- 置き場所：お金と暮らしの画面に「🏆 記念品の棚」。家の背景の上に並べる形でなくてよい（カードの中に並べる）

### 5. 画面
- お金と暮らしの「大切な持ち物」カードを「🎒 持ち物」にして、大切な持ち物（アイコン・名前、タップで説明）・消耗品（個数と「買う」）を出す
- 375px で1画面に収まるように、記念品が多いときは折りたたむ

## 参考にするところ
- `src/core/hero/mountainCamp.js`（今のノート）、`src/core/hero/encounters.js`、`src/core/hero/captain.js`、`src/core/hero/intl.js`、`src/core/hero/week.js`（練習・疲労）、`src/ui/screens/money.js`、`src/ui/screens/home.js`
- `docs/tasks/BATCH-visual3.md`（`src/ui/svg/*.js` は読まない、`API.md` だけ）

## 守ること
- 試合の計算は変えない（`npm run sim` が変わらない）
- 古いセーブ（`items` がない・`legendNote: true`）で落ちない

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る。足すテスト：ノートの移しかえ／大切な持ち物の受け取りとお知らせ／消耗品の購入・上限5個・1週1個・効果（疲労・伸び・ケガ率・期間）／差し入れ／記念品の棚が記録から作られる／出会いイベントのごほうびで大切な持ち物が渡る
- [x] `npm run sim` が変わらない
- [ ] 375px で持ち物と記念品の棚が崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/config.js`（`CONFIG.items` 追加）
  - `src/core/hero/items.js`（新規：持ち物・消耗品・差し入れ・記念品の棚）
  - `src/core/hero/life.js`、`src/core/hero/mountainCamp.js`、`src/core/encounters/oldMaster.js`（`legendNote` を `items.key.legendNote` へ移行）
  - `src/core/hero/encounters.js`（`reward.keyItem` / `effect.keyItem` 対応）
  - `src/core/hero/captain.js`、`src/core/hero/intl.js`、`src/core/hero/trust.js`、`src/core/hero/week.js`、`src/core/career.js`（大切な持ち物 4種の取得・効果、消耗品効果の適用・経過、ファンからの差し入れ）
  - `src/ui/format.js`、`src/ui/screens/money.js`、`src/ui/screens/home.js`、`css/style.css`（お金と暮らしの「🎒 持ち物」「🏆 記念品の棚」、行動画面の「🎒 持ち物」ボタンと発動中チップ）
  - `index.html`（`node scripts/preload.js` で `modulepreload` 更新）
  - `tests/items.test.js`、`tests/all.js`、`docs/tasks/T-040-items.md`
- 確かめたこと：
  - `npm test`：363 件成功 / 0 件失敗（`tests/items.test.js` 8件と `index.html` の `modulepreload` 最新チェック含む）
  - `npm run sim`：300シーズン全体の平均 打率.240・得点/試合3.80・本塁打/球団151・盗塁/球団70・防御率3.49（変更前と同一、全OK）
  - `375px：未確認`（画面のない自動実行のため実ブラウザ表示は未確認）
- 自分で決めたこと：
  - `p.life.items` に `usedWeek: { abs, ids }` を持たせ、1週1種類1個の制限を管理し `tickItemEffects` で週終了時にリセットするようにした
  - 記念品の棚は `CONFIG.items.shelf.collapseAt`（8個）以上を `<details>` で折りたたみ、4列グリッドで並べる形にした
  - 「日本一のリング」は `itemSvg` に指輪アイコンがないため絵文字 `💍` 表示とし、他4種は `itemSvg` を使う形にした
- 確認したいこと：
  - 375px 実画面で「お金と暮らし」の持ち物・記念品の棚と、「今週の行動」の持ち物シートの見た目・余白に問題がないか
  - 「日本一のリング」や消耗品4種の絵文字を今後 SVG ジェネレーターに足すタイミングがあるか

## 確認（Claude が書く）
- 2026-12-06 Claude：テスト363件・sim 一致。375px でお金と暮らしの持ち物・消耗品・記念品の棚を確認。日本一のリングはジェネレーターの ring-3 を使うようにした
