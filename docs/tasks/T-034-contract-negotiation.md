# T-034 契約更改：粘る・増額の作り直しと複数年契約

- 状態：確認済み
- 計画の項目：テストプレイの直し（2026-12-06 ユーザーの要望）
- 担当：Antigravity

## なぜ
今の「保留」は提示額が変わらず、意味がない。「増額を求める」は失敗すると必ず信頼が下がる。
評価に見合う年俸の目安（`c.value`）と提示額（`c.offer`）の差をもとに、粘る・求める意味を持たせる。

## やること
数値はすべて `CONFIG.contract`（`src/core/config.js` の契約更改の節）に置く。計算は `src/core/hero/contract.js`。

### 1. 保留 →「粘る」（名前も「粘る（翌週に再交渉）」に）
- 回数は今と同じ最大2回（`holdMax`）
- 提示額が目安より低いとき：翌週、球団が差の一部を詰めて出し直す。1回目は差の **40%**、2回目は **30%**（`hold.close: [0.4, 0.3]`）。10万円単位で丸め、目安は超えない。育成は `ikusei.maxSalary` が上限
- 悪い記事が出る確率：1回目 **30%**（イメージ −3・信頼 −2）、2回目 **60%**（イメージ −5・信頼 −4）（`hold.pressChance: [0.3, 0.6]`、`hold.pressImage: [-3, -5]`、`hold.pressTrust: [-2, -4]`）
- 提示額が目安の **70%未満**（`hold.lowRatio: 0.7`）なら、悪い記事の確率は半分（安すぎる提示なので世間は選手の味方）
- 提示額がすでに目安以上なら：球団は「これ以上は出せない」と言い、提示額は変わらない。悪い記事の確率は **60%**（`hold.overChance: 0.6`）。影響は上と同じ回数ごとの値
- 悪い記事が出なければ、新聞（コマイスポーツ）に「交渉は継続」の小さな記事。出たら「越年も？ 強気の交渉」のような記事（文章は本作オリジナルで）
- 乱数は rng を受け取って使う（`holdContract(G, rng, cfg)`）。画面の呼び出しも合わせる
- 戻り値に { offer, before, closed, press, over } など、画面で結果を出せる情報を入れる

### 2. 増額を求める
- 通る確率：差の比 `gap = (value − offer) ÷ value` で決める。`clamp(0.2 + gap × 1.5, 0.05, 0.9)`（`ask.base: 0.2, ask.gapMul: 1.5, ask.chanceMin: 0.05, ask.chanceMax: 0.9`）
- 提示額が目安以上なら、通る確率は **5%**（`ask.overChance: 0.05`）
- 通ったときの上がり幅：`max(offer × 5%, (value − offer) × 50%)`、目安以上のときは +5%（`ask.minExtra: 0.05, ask.gapShare: 0.5`）。10万円単位
- 失敗したとき：信頼 −5 は **50%の確率**（`ask.failTrustChance: 0.5`）。必ずは下がらない
- 1回だけ（今と同じ）。粘ったあとでも求められる
- `refreshOldOffer` の `c.raised` の扱いは、新しい上がり幅で壊れないように直す（上がった後の額を保存しておく形でよい）

### 3. 複数年契約（新規）
- サインするとき、「1年（提示額）」「2年」「3年」を選べる。2年・3年の年俸は **その年の目安の 95%・90%**（`multi: { 2: 0.95, 3: 0.9 }`）。10万円単位
- 選べる条件：育成でないこと、評価点が `multi.minScore: 30` 以上
- 契約中は、次のオフの契約更改がない（交渉画面の代わりに「複数年契約（残り◯年）」の確認だけ。年俸はそのまま。ケガや不振でも下がらず、活躍しても上がらない）。最後の年が終わったら通常の契約更改に戻る
- 保存：`p.life.multiYear = { years, left, salary, signedYear }` のような小さな形。古いセーブ（これがない）はそのまま1年契約として動く
- 引退・移籍（あれば）で契約は終わり扱い
- 新聞に「◯年契約」の記事（大型契約の演出 `bigOffer`・`megaOffer` は、年俸×年数ではなく年俸で判定のまま）

### 4. 画面（`src/ui/screens/contract.js`）
- 目安の金額と、今の提示額との差がわかるように表示（今も出ていれば、差を見やすく）
- ボタン：「サインする（1年）」「2年契約でサイン」「3年契約でサイン」（条件を満たすときだけ）、「増額を求める」、「粘る（残り◯回）」
- 粘る・求めるの結果を一言で出す（球団側の返事）。375px で1画面に収まるように

## 参考にするところ
- `src/core/hero/contract.js`（`openContract`・`refreshOldOffer`・`signContract`・`askRaise`・`holdContract`）
- `src/core/newspaper.js`（契約更改の記事）、`src/core/save.js`（古いセーブの補い方）
- `docs/spec-phase1.md` の契約更改の節（`grep -n '^#'` で探して該当節だけ）。仕様書にも変更を短く追記

## 守ること
- 契約更改以外の計算は変えない（`npm run sim` の打率・得点・盗塁が変わらない）
- 古いセーブ（`holds` だけある・`multiYear` がない）で落ちない

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る。足すテスト：粘ると差が 40%→30% 詰まる／目安以上で粘っても変わらない／悪い記事の確率が設定どおり（シード固定で回数を数える）／増額の確率と上がり幅／失敗で信頼が下がるのは約半分／複数年契約中は翌年の交渉がなく年俸が変わらない・終わると戻る／古いセーブ
- [x] `npm run sim` が変わらない
- [ ] 375px で契約更改の画面が崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`, `src/core/hero/contract.js`, `src/core/newspaper.js`, `src/core/career.js`, `src/core/hero/life.js`, `src/core/hero/retire.js`, `src/core/hero/dilemmas.js`, `src/core/save.js`, `src/ui/screens/contract.js`, `src/ui/screens/home.js`, `css/style.css`, `tests/money.test.js`, `docs/tasks/T-034-contract-negotiation.md`
- 確かめたこと：`npm test`（327件成功 / 0件失敗、粘る歩み寄り・目安以上・悪い記事確率と新聞記事・増額確率と上がり幅・信頼低下約50%・複数年契約と満了/移籍/引退・古いセーブ互換のテストを追加・実行）、`npm run sim`（300シーズン平均 打率.239 / 得点3.775 / 盗塁67.682、変更前と一致）、`src/ui/screens/contract.js` の Node import 確認
- 自分で決めたこと：複数年契約の年俸下限を `CONFIG.minSalary` とした／粘る・複数年サイン時の新聞記事は `contractIssue` を新設し、通常継続 `pr: 8`・悪い記事 `pr: 6`・複数年サイン `pr: 4` とした／画面上の球団側の返事は `c.lastReply` に直前の結果を保持して1行表示した
- 確認したいこと：375px：未確認（画面なし自動実行のため実機／ブラウザ表示未確認）／`AGENTS.md` に従い `docs/spec-phase1.md` は未編集（仕様書への追記は Claude 側でお願いします）

## 確認（Claude が書く）
- 2026-12-06 Claude：テストと sim を確認。仕様書（spec-phase1.md 年俸・契約更改）に追記した。画面はオフの契約更改で実際に遊んで確かめる
