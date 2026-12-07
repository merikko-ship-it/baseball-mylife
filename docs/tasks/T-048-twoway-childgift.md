# T-048 二刀流になるきっかけ（能力と練習まで）・子どもの贈り物

- 状態：確認済み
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
- [x] `npm test` がすべて通る
- [x] `npm run sim`：.240／3.800／69.502（変わらない）
- [x] `node scripts/sim-growth.js --policy yarikomi --n 500`：数字を報告
- [x] `npm run check` が落ちない（完走・既存の球団人数警告24件のみ、T-046/T-047同様）

---

## 完了報告（Antigravity が書く）
- **変えたファイル**：
  - `src/core/config.js`：`life.family` に `childGiftWeeks: 4`・`childGiftMinAge: 1` を追加。`hero.twoWay`（秋季キャンプ第1週、2年目〜・30歳以下・平均75以上・スタメン以上、初期値40・肩/球速×0.6[30〜60]、外野手）を追加
  - `src/core/hero/family.js`：`weeklyFamily` に春季キャンプ第1週・1歳以上の子がいれば年1回 `childGiftBuffWeeks` を付与し、`childStageOf` ごとの文言でニュースを出す処理を追加
  - `src/ui/screens/home.js`：お守り適用中の「🧧 お守り（あと○週・経験点×3）」表示、二刀流時の両方の能力表示（`abilityGrid`・`potentialCard`・ポジション表示）・筋トレ名区別（野手/投手）を追加
  - `src/core/hero/abilities.js`：`heroKeys` を二刀流主人公のみ両方の能力を返すようにし（架空選手不変）、`roleAbilityAvg`・`becomeTwoWay`（野手→投手／投手→野手、球種1つ習得）を追加、`addAbility` の変化球対応を二刀流へ拡張
  - `src/core/hero/dilemmas.js`：`KINDS.twoWay`・`canOfferTwoWay` と `weeklyDilemma` での秋季キャンプ第1週確定打診を追加
  - `src/core/hero/week.js`・`src/core/hero/events.js`・`src/core/hero/mountainCamp.js`・`src/core/hero/upgradeApply.js`：二刀流の練習メニュー両対応・変化球練習・新球種覚醒・特訓・変化球上限（所持球種全lv7）に対応
  - `src/ui/screens/dilemma.js`・`src/ui/screens/tabs.js`・`src/ui/screens/week.js`：二刀流打診ダイアログ、能力タブの変化球チャート、週のまとめ・年次衰え・覚醒の二刀流表示に対応
  - `scripts/sim-growth.js`：`yarikomi` 方針の決め打ちを廃止し、25歳結婚・26歳第一子＋`weeklyFamily`・27歳 `becomeTwoWay`・30歳アンチエイジングへ更新
  - `tests/family.test.js`・`tests/twoway.test.js`・`tests/all.js`：子どもの贈り物テスト・二刀流テスト（打診条件、受諾結果、練習、能力強化、架空選手非影響、古いセーブ互換）を追加
- **確かめたこと**：
  - `node scripts/preload.js`：実行済み（`index.html` の modulepreload 最新）
  - `npm test`：395 件成功 / 0 件失敗
  - `npm run sim`：リーグ打率 `.240`・1試合の得点 `3.800`・チーム盗塁 `69.502`（変更なし）
  - `npm run growth -- --n 300`：全体最高中央 82.0（30歳）、高卒1位 早熟 84.0・普通 84.0・晩成 86.0（変更なし）
  - `node scripts/sim-growth.js --policy yarikomi --n 500`（高卒1位、T-047 比較・数値調整なし）：
    - 普通（258人）：27歳野手 **96.0**（T-047: 96.2）／30歳野手 **96.8**（T-047: 96.8）・投手 **89.4（164km/h）**（T-047: 91.6）／32歳野手 **95.8**・投手 **92.1（165km/h）**
    - 早熟（95人）：27歳野手 96.3／30歳野手 92.2・投手 68.2（151km/h）／32歳野手 91.6・投手 70.8（152km/h）
    - 晩成（131人）：27歳野手 95.0／30歳野手 97.8・投手 96.0（168km/h）／32歳野手 99.3・投手 98.8（169km/h）
    - 天才（16人）：27歳野手 100.0／30歳野手 100.0・投手 98.2（169km/h）／32歳野手 100.0・投手 100.0（170km/h）
  - `npm run check`：18人×20年（15,300週）完走・セーブ最大 141KB・エラーなし（`rivals.js` 由来の既存球団人数31人警告24件のみ、T-046/T-047同様）
  - `375px：未確認`（画面なしの自動実行のため）
- **確認したいこと**：
  1. 投手→二刀流のとき、T-048では試合の役割（`p.role === "p"`）を維持するため `p.pos` は `"投手"` のまま残し、外野の守備位置は `p.subPos = "外野手"`（`CONFIG.hero.twoWay.pitcherFieldPos`）に保持した点（T-049 の試合起用で参照しやすい形）
  2. `yarikomi` の高卒1位・普通の30歳投手が T-047 の 91.6 → 89.4（-2.2）になった点（本実装に合わせて1球種開始＋新球種習得・お守り27歳開始・アンチエイジング30歳化に揃えた結果。指示どおり数値調整は未実施）
  3. `upgradeApply.js` で、変化球の強化上限を所持球種すべて lv7 のときの `breakingRaw` までに抑えた点（1〜2球種のまま lv7 到達後に経験点を空費しないため）

## 確認（Claude が書く）
- 2026-12-08 Claude：確認済み。`heroKeys` は二刀流の主人公だけ両方を返し、信頼・年俸の計算には使われていない（呼び出し先は練習・イベント・衰え・画面だけ）。375px で、テスト用セーブを `becomeTwoWay` で二刀流にして確認：ホームの「🧧 お守り（あと3週・経験点×3）」、「遊撃手／投手」、投手の能力と球種、行動の画面の野手・投手の練習（筋トレ(野)／筋トレ(投)）がはみ出しなく出る。コンソールエラーなし
  - 確認したいこと 1（投手→二刀流は `p.subPos` に外野）・3（変化球の強化上限）はそのままでよい。2（やり込みの30歳投手 91.6→89.4）は目安（93）より少し低いが、32歳で 92.1。T-049 で試合に出れば試合の経験点も入るので、T-049 のあとに測り直す
