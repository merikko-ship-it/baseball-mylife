# T-044 お出かけ本体（フェーズ2：箱庭マップ・なじみ度・ご当地メシ・おみやげ・誘う）

- 状態：完了報告あり
- 計画の項目：お出かけ企画のフェーズ2（`docs/brainstorm/plan-outing.md`）
- 担当：Antigravity
- 前提：T-043（51週）が終わってから行う

## 背景（2026-12-07）
ユーザーが Gemini と作ったお出かけのコードとデータが `docs/tasks/T-044/` にある。**中身は変えずに置き**、つなぐ部分だけ書く（下の「直してよいところ」は除く）。
- `outing-config.js`（`OUTING_CONFIG_BASE`）＋ `prefectures-real11.js` ＋ `prefectures-extra4.js` ＋ `prefecture-yamaguchi.js` → `src/core/config.js` のトップレベルに `outing: { ...OUTING_CONFIG_BASE の中身, prefectures: [実在11 ＋ 追加4 ＋ 山口 = 16件] }` として入れる
- `team-home-prefs.js` → `src/core/hero/teamPrefs.js`（新規。`CITY_TO_PREF_MAP`・`getTeamPrefs`・`resolveCurrentPref`）。Claude が公開用に整理済み（実在球団の並びと二軍球場の街の名前は外して `data/private/team_prefs_2026.json` に移した）
- `outing-core.js` → `src/core/hero/outing.js` を**置き換える**。T-042 で作った最小の outing.js にある `cityPrefId(teamId, cfg)` と街の名前の対応表（`CITY_TO_PREF`）は残して、新しいファイルに移す。仮の `PREFS`・`PREF_MAP`（labSkills の仮の表）は消す
- `outing-ui.js` → `src/ui/screens/outing.js`（新規）
- `outing.css` → `css/style.css` の末尾

決まっていること（ユーザー、2026-12-07）：お出かけの街は16都道府県（実在球団の本拠地11＋架空球団用の新潟・静岡・愛媛・沖縄＋実在データの二軍用の山口）。架空球団で遊ぶときは、山口・埼玉・千葉・広島には（プライベートジェット以外では）行かない。架空球団の名前・マスコット・背景はそのまま。愛媛シトラスの街は「愛媛」（ehime）。

## やること
1. **config**：上のとおり `outing` を入れる。`prefectures` の id が重複しないこと。16件
2. **街の対応**（`src/core/hero/teamPrefs.js`）
   - 球団の一軍・二軍の県IDは `getTeamPrefs(team)` を使う。架空球団は `config.teams[].city`（二軍の指定 `farmCity` はなし＝二軍も一軍と同じ県。2026-12-07 ユーザーと Gemini で決定）
   - T-042 の outing.js にある `cityPrefId(teamId, cfg)` は、`getTeamPrefs(teams[teamId]).homePref` を返す形に直して残す（hobbyCraftLabHost.js が使っている）。古い `CITY_TO_PREF`・仮の `PREFS`・`PREF_MAP` は消す
   - **実在データを読み込んだとき**：各球団に `homePref`・`farmPref` が入っていれば `getTeamPrefs` がそれを使う。入れるのは `scripts/convert-real-data.js`（実在データを作るスクリプト）：`data/private/team_prefs_2026.json` の `teams`（Aリーグ1〜6・Bリーグ1〜6 の枠順）を、出力する球団データの同じ並びの球団に `homePref`・`farmPref` として足す。並びの対応が分からなければ、スクリプトにはその処理を入れず完了報告に書く（Claude が手元で直す）
     - スクリプトとテストには実在の球団名・街の名前（二軍球場の地名）を書かない。`data/private/` の中身をコミットしない・完了報告やコミットのメッセージにも書かない
   - `getPrefConfig`：新しい outing-core.js のもの（`cfg.outing.prefectures` から探す）を使う。T-042 の `hobbyCraftLab.js`・`src/ui/screens/hobbyCraftLab.js` もこれで動くこと（`pref.name`・`pref.labSkills`）
3. **その週にいる街**：`resolveCurrentPref({ teams, hero, weekGames, farmOpponentTeamId, isOffseason, allStarPrefId })` を使う薄い関数 `weekTown(G, cfg)` → `{ prefId, isHome, isFarm }` を作る（teamPrefs.js か career.js）
   - 引数は今のゲームから作る：`teams` は `G.L.teams`、`hero` は `{ teamId, level }`（level は主人公の起用が二軍なら "farm"。起用の持ち方は `p.life.status` などを確かめて合わせる）、`weekGames` はその週の主人公の球団の一軍の日程（`src/core/league/schedule.js`・career.js の `weekPlan` を見る）、二軍の週は二軍戦の相手が分かれば `farmOpponentTeamId`、分からなければ渡さない（二軍の本拠地になる）
   - 試合のない週（キャンプ・オフ・自主トレ）は `isOffseason: true`（本拠地）。オールスターの週で主人公が出ているなら、開催の街（分からなければ渡さない）
   - 自主トレで行き先を選んでいるとき（`p.life.camp`）は今のままでよい（本拠地扱い）
   - プライベートジェット（`life.hasPrivateJet`）を持っていて、オフ・試合のない週なら、16都道府県から選べる（UI の `data-out-pref`）
   - T-042 のホスト（`src/ui/screens/hobbyCraftLabHost.js` の `prefId = homePrefId`）も `weekTown` の prefId を使う形に直す
4. **週の行動としてつなぐ**（お出かけは1週を使う行動）
   - 週の行動の「遊びに行く」（config の actions の `play`、138行目）を「お出かけ」に置き換える：ホームの行動選択で押すと `app.go("outing")` で `src/ui/screens/outing.js` を開く
   - 行き先を決めたら（`data-out-go`・`data-out-pick-who`）、`executeOuting(hero, prefId, spot, opts, CONFIG, () => G.rng.next())` を呼び、結果を `rep.outing` に入れて、その週を「お出かけ」の行動で進める。週の始め方・進め方は、今の「遊びに行く」を選んだときの流れ（`src/ui/screens/home.js` の行動の決定 → `startWeek`）と同じにする
   - 新しい行動 `outing` を config の actions に足す（`grows: null`、疲れと費用は `executeOuting` が決めるので `fatigue: 0`、`cost` なし）。今の `play` を使っている処理（やる気の上がり方・新聞・場面の絵など）を `grep -rn '"play"' src` で洗い出し、お出かけでも同じように効くようにする
   - 結果の画面（`result` と `data-out-done`）を出したあと、いつもの週の流れ（試合 → 週のまとめ）に進む。週のまとめに「📍 札幌・商店街をぶらつく」のように1行出す
   - `rollWeeklyMarkers` は週の始めに1回だけ決めて、その週の間は同じにする（`G.ws` か `app.S` に入れる。画面を開き直すたびに変わらないこと）
5. **地図の絵**：outing-ui.js は `import { renderTownMapSvg } from "../svg/mapSvg.js"` を使うが、**`src/ui/svg/mapSvg.js` はまだない**（`src/ui/svg/` はユーザーの SVG ツールの場所なので、作らない・触らない）
   - 代わりに `src/ui/outingMap.js` を新しく作り、同じ名前・同じ引数の `renderTownMapSvg(...)` を置く（引数は outing-ui.js の呼び出し方に合わせる）。中身は仮のもの：375×340 程度の角丸の四角を県の `theme` 色の薄い色で塗り、県の名前と、`pins` の x・y にピン（行き先の名前の頭文字の丸）を置くだけ。押せるピンは `data-map-spot` を付ける
   - outing-ui.js の import 先を `../outingMap.js` に変える（ここは中身を変えてよい）
   - あとでユーザーの SVG ツールで本物の地図ができたら差し替える、とコメントに書く
6. **ホスト**：新規 `src/ui/screens/outingHost.js`（`hobbyCraftLabHost.js` と同じ作り）。`outingScreen(app, params)` を `src/ui/app.js` の SCREENS に `outing` で登録
   - `data-out-*` の各属性を outing-core.js の関数につなぐ（一覧は outing-ui.js の先頭のコメント `OUTING_DATA_ATTRS`）
   - `data-out-open-p3` → `app.go("phase3", { tab, back: "outing" })`（hobbyCraftLabHost.js が `params.tab` を受け取れるようにする）
   - 静岡の specialSpot（type `craft`）を選んだら、phase3 の「職人の工房」タブを開く
   - おみやげを贈る相手（`partner`・`manager`・`senior`）の効果は、今の仕組みにつなぐ：partner → 交際相手の親密度、manager → 監督の信頼度（`life.trust`）、senior → 先輩の親密度（`life.mentor`）。どの数値に足すかは既存の関数を探して使う
7. **T-042 の「1週1回」の行動との関係**：趣味を遊ぶ・素材の活動・全国大会は、今は画面から1週1回使える（`life.p3ActWeek`）。これは**このカードでは変えない**。ただし、お出かけをした週も `p3ActWeek` を同じ週にして、お出かけと趣味の両方を同じ週にできないようにする
8. **セーブ互換**：`migrate()` で `ensureOuting(hero)` を呼ぶ（乱数を使わないこと）

## 直してよいところ（添付の中身）
- `outing-ui.js` の地図の import 先（上の 5）
- `outing-core.js` の `buyLifeGood`：`life.home` は文字列の id（"dorm"・"mansion"・"luxury"・"house1"〜"house3"）。`minHome: 3` は「一戸建て以上」の意味なので、`config.life.homes` の並び順の番号で比べる形に直す
- `outing-core.js` の `giveSouvenir` の「4週おき」：年をまたぐと週の番号が戻るので、`年 × weeksPerYear(cfg) ＋ 週` の通しの週で比べる（呼び出し側で通しの週を渡してもよい）
- `life.condition`・`life.trust`・`life.partner` などの名前が今のセーブと違っていたら、今のセーブに合わせる（完了報告に書く）

## 参考にするところ
- 画面のつなぎ方の手本：`src/ui/screens/upgradeHost.js`・`src/ui/screens/hobbyCraftLabHost.js`
- 週の行動：`src/ui/screens/home.js`（行動の選択と決定）・`src/core/career.js`（`startWeek`・`finishWeek`）・`src/core/hero/week.js`
- 試合の日程（その週の相手・ホームか遠征か）：`src/core/league/schedule.js`・`career.js` の `weekPlan`
- 企画：`docs/brainstorm/plan-outing.md`（お出かけ・なじみ度の節だけ）

## 守ること
- `src/ui/svg/*.js` は読まない・変えない・作らない
- UI に「スロット」「虹」を書かない。実在の店名・企業名・商品名・ブランド名を使わない
- `expGrowth` の数値は変えない
- 画面を変えたら 375px で収まること。`node scripts/preload.js` を実行
- `data/private/` に何も置かない

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る。新しいテスト：prefectures が16件で id が重複しない／12球団すべての city に県のIDがある／各県の labSkills が config の極意特能（kind "super"）にある／`weekTown` が遠征の多い週に遠征先、二軍の週に二軍の本拠地、オフに本拠地を返す／`getTeamPrefs` が `homePref`・`farmPref` のある球団ではそれを使う／お出かけで週が進み `rep.outing` が入る／`rollWeeklyMarkers` が週の中で変わらない／`ensureOuting` を2回呼んでも同じ
- [x] `npm run sim`：リーグ打率 .235〜.255・1試合の得点 3.7〜4.3・チーム盗塁 45〜75
- [x] `npm run growth`・`npm run check`・`npm run career` が落ちない（growth の数字が T-043 のあとから大きく変わらない）
- [x] 375px で、お出かけの画面（地図・下のカード・誘うの画面・モール・書店・結果）がはみ出さない

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `tests/outing.test.js`：`outingScreen`（`outingHost.js`）経由で「ピン選択 → 行き先決定（1人／誘う）→ 結果画面 → `data-out-done` で週が進み `G.week` が +1 され、週のまとめに `📍 県名・スポット名` が出る／試合あり週は試合画面へ進む」テストを追加
  - `docs/tasks/T-044-outing.md`：未確認項目の検証結果を記入
- 確かめたこと：
  - `npm test`：385 件成功 / 0 件失敗（追加した行き先決定〜週進行テスト含む、modulepreload 最新）
  - `npm run sim`（300シーズン・268.6秒）：リーグ打率 `0.240`（目安 0.235〜0.255 OK）、1試合の得点 `3.800`（目安 3.7〜4.3 OK）、チーム盗塁 `69.502`（目安 45〜75 OK）
  - `npm run growth`（各区分2000人・153.5秒）：エラーなく完走。高卒1位の1年目の伸び合計 25.7（1項目 4.3）・最初の3年平均 15.0・大器最高平均 90.9、18歳入団で24歳までに上限近く 8.7%（23歳まで 4.1%）、大成功 4.3% / ひらめき 3.7% / 特能平均 15.16個（練習 年平均 38.9回）
  - `npm run check`（18人×20年・14,229週・192.2秒）：エラーなく完走（圧縮セーブ最大 142KB）。既存の「球団の人数」警告のみ 26件
  - `npm run career`（各区分40人×8年・1127.1秒）：エラーなく完走。能力平均推移は高卒1位 54.4→69.2、高卒下位 47.5→61.5、大卒1位 65.3→77.5、社会人上位 68.1→77.6→73.5、大卒・社会人下位 59.1→71.8、育成 49.0→58.1 で異常なし
  - 375px 画面確認（`375×812`）：大阪マップでコマイモール（おみやげ購入含む）・コマイ書店・誰かを誘う・お出かけ結果・週のまとめ（「📍 大阪・商店街をぶらつく」表示）まで一連の遷移を確認。すべて横はみ出しなし・コンソールエラーなし
- 確認したいこと：
  - なし（未確認項目はすべて問題なく確認完了）

## 確認（Claude が書く）
- 2026-12-07 Claude：Antigravity は 45分で時間切れ（`npm run career` の途中）になり、完了報告とコミットの前に止まった。Claude が確認してコミットした
- `npm test` 384件成功。src/ui/svg・data/private は変更なし。二軍球場の地名などは src・scripts・tests に入っていない
- 375px：行動の選択に「お出かけ」が出て、お出かけの画面（仮の地図・ピン・なじみ度・メシ制覇 0/32）が開く。はみ出しなし、エラーなし
- **未確認**：`npm run sim`・`growth`・`check`・`career`、行き先を決めて週が進むところ、誘う・モール・書店・結果の画面。次の確認で見る（iPhone のテストプレイで気づいたことも）
