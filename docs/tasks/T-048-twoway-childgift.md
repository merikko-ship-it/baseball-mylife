# T-048 二刀流になるきっかけ（能力と練習まで）・子どもの贈り物

- 状態：未着手
- 計画の項目：経験点制の仕上げ・やり込み（2026-12-08 ユーザー決定「カードにして」）
- 担当：Antigravity
- 前提：T-047 確認済み

## 決まったこと（2026-12-08）
T-047 のやり込みの目安（27歳でオールS → 30歳ごろ二刀流でほぼオールMAX）は、ゲームにまだない2つを前提に測った。これをゲームに入れる。
- **二刀流になるきっかけ**：二刀流の状態（`hero.twoWay`）と能力強化の画面の対応はあるが、ゲームの中でそうなる方法がない
- **子どもの贈り物**：経験点3倍（`life.childGiftBuffWeeks`・config `expGrowth.childGiftMul`）の効果はあるが、もらえる場面がない

このカードでは、二刀流は **能力・練習・能力強化まで**。試合での起用（打順に入りつつ先発で投げる、成績の分け方）は大きいので、次のカード（T-049）にする。このカードでは試合は今の役割（入団したときの野手か投手）のまま出る。

## やること
### A. 子どもの贈り物（小さい）
1. config `love`（`childChance` などがある所。`grep -n "childChance" src/core/config.js`）に `childGiftWeeks: 4`・`childGiftMinAge: 1` を足す
2. `src/core/hero/family.js` の `weeklyFamily`：結婚していて、1歳以上（`L.year - k.year >= childGiftMinAge`）の子どもがいれば、**毎年の春季キャンプ第1週に1回**、`life.childGiftBuffWeeks = childGiftWeeks` にし、ニュースを出す（年に1回だけ。子どもが何人いても1回。`life.childGiftYear` などで2回目を防ぐ）
   - 文言の例：「{name}から手作りのお守りをもらった！ 4週のあいだ、経験点が3倍」（子どもが小さいうちは「{name}の手形入りのお守り」など、`childStages` で言い方を変えてよい）
3. ホームの画面：効いている間は「🧧 お守り（あと○週・経験点×3）」のような一行を出す（置き場所はホームの状態の表示に合わせる）
4. テスト：春季キャンプ第1週にだけ付く／1年に1回／子どもがいなければ付かない／4週で切れる

### B. 二刀流になるきっかけ（能力・練習・能力強化まで）
1. **申し出**：秋季キャンプの第1週に、条件を満たしていれば監督から「二刀流に挑戦してみないか」と打診するイベント（受ける／断る の2択。今ある選択つきイベントの作り（`src/core/hero/dilemmas.js` など）に合わせる）
   - 条件：入団2年目以降・30歳以下・まだ二刀流でない・今の役割の能力の平均が 75 以上・監督の信頼が「スタメン」以上
   - 断っても、翌年以降また条件を満たせば打診が来る。一度受けたら戻らない
   - 数字は config（例 `hero.twoWay: { minYear: 2, maxAge: 30, minAvg: 75, minTrust: "starter" }`。信頼の段階の名前は今のコードに合わせる）
2. **受けたとき**：
   - `p.twoWay = true`。もう片方の役割の能力を作る：
     - 野手→投手：`velocity` は肩力から（例 `肩力 × 0.6`、30〜60 におさめる）、`control`・`stamina`・`breaking` は 40。球種を1つ覚える（今の `learnPitch` を使う。習得できる中から1つ）
     - 投手→野手：`contact`・`power`・`speed`・`fielding` は 40、`arm` は球速から（例 `球速 × 0.6`、30〜60）。守備位置は外野（今のポジションの持ち方に合わせる）
     - `mental` は共通なのでそのまま
   - ニュース・週のまとめに一文（「二刀流への挑戦が始まった！」など）
3. **二刀流になったあと**：
   - `heroKeys(p)`（`src/core/hero/abilities.js`）が、二刀流なら野手と投手の両方の能力を返すようにする。衰え・イベント・練習の対象がそれで両方になる。架空の選手には効かないこと
   - 練習メニュー：野手と投手の両方のメニューを選べる（`availableActions`。`scripts/sim-growth.js` の `ACTION_FOR` の対応が参考）
   - 能力強化の画面：もう二刀流に対応している（`src/ui/screens/upgrade.js` の `hero.twoWay`）。動くか確かめるだけ
   - 能力の画面（成績 › 能力）・ホームの能力の表示：両方の能力を出す
   - 試合：このカードでは今の役割のまま（T-049 で起用する）。画面のどこかに「試合での二刀流の起用は準備中」と出さなくてよい
4. **シミュレーション**（`scripts/sim-growth.js` の `--policy yarikomi`）：
   - 二刀流は、決め打ちで `p.twoWay = true` にするのをやめ、B-2 で作った関数（受けたときの処理）を 27歳で呼ぶ形にする（条件の判定は飛ばしてよい）
   - 子どもの贈り物は、決め打ちをやめ、`YARIKOMI` に「25歳で結婚・26歳で第一子」を足して A の仕組みで付くようにする
   - アンチエイジングは、ゲームと同じ 30歳から（今は 28歳からと仮定している）
   - 変えたあとの `--policy yarikomi --n 500` の数字（27歳野手・30歳野手と投手・32歳）を、T-047 の数字（普通 27歳96.2／30歳 野手96.8・投手91.6）と並べて報告。**数字の調整はしない**（ずれたら報告だけ）
5. **テスト**：条件を満たすと秋季キャンプ第1週に打診が来る／満たさないと来ない／受けると `twoWay` と相手側の能力ができる／`heroKeys` が両方を返す／架空の選手の `heroKeys` 相当は変わらない／古いセーブ（`twoWay` がない）がそのまま動く

## 参考にするところ
- 子ども：`src/core/hero/family.js`（`weeklyFamily` の「結婚したあと」）、config の `love`・`childStages`
- 経験点3倍：`src/core/hero/upgrade.js` の `addExp`（`childGiftBuffWeeks`）、`src/core/hero/week.js` 348行あたり（週ごとに減らす所）
- 二刀流：`src/ui/screens/upgrade.js` 53行あたり、config `expGrowth.keys.twoWay`、`src/core/hero/upgrade.js` 300行あたり
- 能力：`src/core/hero/abilities.js`（`heroKeys`・`learnPitch`・`learnablePitches`）、`src/core/hero/create.js`（役割ごとの作り方）
- 選択つきのイベント：`src/core/hero/dilemmas.js`

## 守ること
- 架空の選手は変えない（`npm run sim` の .240／3.800／69.502 が変わらないこと）
- 試合の計算（`src/core/league/`・`src/core/game*`）はこのカードでは変えない
- `src/ui/svg/*.js` は読まない・変えない。UI に「スロット」「虹」を書かない
- 画面を変えたら 375px で確認。`node scripts/preload.js` を実行
- シミュレーションは1つずつ順に回す。`npm run growth` は数字が変わらないことだけ見ればよいので `--n 300` で。`npm run career` は回さない（Claude が回す）
- 終わったら完了報告を書いてコミット（push しない）

## 完成の条件（確かめ方）
- [ ] `npm test` がすべて通る
- [ ] `npm run sim`：.240／3.800／69.502（変わらない）
- [ ] `node scripts/sim-growth.js --policy yarikomi --n 500`：数字を報告
- [ ] `npm run check` が落ちない

---

## 完了報告（Antigravity が書く）

## 確認（Claude が書く）
