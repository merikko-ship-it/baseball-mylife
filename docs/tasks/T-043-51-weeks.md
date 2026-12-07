# T-043 1年を51週にする（オフを広げる）

- 状態：確認済み
- 計画の項目：お出かけ企画の土台（2026-12-07 ユーザー決定：「マイライフだからオフもいろいろやることがある。充実させたい」）
- 担当：Antigravity
- 前提：T-042 が終わってから行う

## 決まったこと（2026-12-07）
1年を **41週 → 51週** にする。シーズン中（オープン戦〜ポストシーズン）は変えず、増やす10週はすべてオフ側に入れる。

| 時期（config の calendar） | 今 → 新 | months（各週の月） |
|---|---|---|
| selfTraining 自主トレ | 2 → **4** | [1, 1, 1, 1] |
| springCamp〜postseason | 変えない | 変えない |
| fallCamp 秋季キャンプ | 2 → **3** | [10, 10, 10] |
| offseason オフ | 3 → **10** | [11, 11, 11, 11, 11, 12, 12, 12, 12, 12] |

増えたオフの週は、生活（お出かけ・趣味・交際・家族など）が得になる時間にしたい。オフの新しいイベント（表彰式・ファン感謝デー・年末年始など）は別のカードで作る。このカードでは暦を広げ、壊れるところを直すだけ。

## やること
1. **暦**：`src/core/config.js` の `calendar`（106行目あたり）を上の表のとおりにする。fallCamp と offseason に `months` を足す（`weekInfo` は `ph.months[w]` を読む。`src/core/calendar.js` 5行目）
   - 1〜12月がそれぞれ1回ずつ、続いた週として出てくること（月の変わり目で給料・家賃が出るため。`src/core/career.js` の `payMonth`）
2. **成長の速さを合わせ直す**：練習できる週が増えるので、そのままだと早く伸びすぎる
   - offseason の `growth` を 1.0 → **0.5** にする（オフは伸びにくく、生活の行動が得になるように）。selfTraining 1.0・fallCamp 1.3 はそのまま
   - `npm run growth` で、上限近くに届く年齢が **早熟25歳前後・普通27歳前後・晩成28〜30歳** になること。ずれたら `expGrowth.practiceExpScale` だけで合わせる（ほかの経験点の数値は変えない）。変える前と後の数字を完了報告に書く
3. **週の番号を決め打ちしているところを直す**（selfTraining が2週増えるので、シーズン中の週の番号も全部 +2 ずれる）
   - `src/core/newspaper.js` 214・226・240行目（`sum.week >= 35` / `=== 35`）、330〜346行目（`sum.week >= 9 && sum.week <= 33`・`< 9`）を、週の番号ではなく `weekInfo(week).phase.id` で判定する形に直す（35 はポストシーズン明け、9 は開幕、33 は公式戦の終わりのはず。意味を確かめて置き換える）
   - `src/core/career.js` 666行目 `week: 40` を `weeksPerYear(cfg) - 1` に
   - ほかにも `grep -rnE "week\s*(===|>=|<=|<|>)\s*[0-9]+" src` と、数字の週を持つ設定（`week: 数字`・`weeks: [数字]` のうち暦の週を指すもの）を洗い出し、暦の週を指しているものは phase.id か `weeksPerYear` を使う形に直す。ケガの週数など「長さ」は直さない
   - テストの中の週の番号の決め打ちも同じく直す
4. **セーブ互換**：`src/core/save.js` の `migrate()` で、古い暦（41週）のセーブを新しい暦に読み替える
   - 古い暦の時期の並びと週数を save.js に定数で持ち（`OLD_CALENDAR_41 = [["selfTraining",2],["springCamp",4],...,["offseason",3]]`）、古い週の番号 → （時期, 時期の中の何週目）→ 新しい週の番号、に変える関数を作る
   - 読み替えたかどうかの印を持つ（例 `o.cal = 51`）。印があるセーブは読み替えない（何度読み込んでも同じ）
   - `G.week`（セーブの `week`）のほか、セーブの中に暦の週の番号を持っている項目（`G.log[].week`、`life` の中の「〜週まで」を表す項目、T-042 の `life.p3ActWeek` など）を `grep` で洗い出して同じ関数で読み替える。読み替えなかった項目があれば、理由を完了報告に書く
   - 週の途中のセーブ（`ws` がある状態）は保存されない作りのはず。確かめて、もしあれば完了報告に書く
5. **画面の確認**：まとめて進めるの「時期の終わり（n週）」、週の表示（「12月 第3週」など）、新聞が、新しい暦で正しく出ること

## 参考にするところ
- 暦：`src/core/config.js` 106〜117行目（calendar）、`weeksPerYear`（1461行目）、`src/core/calendar.js`（weekInfo・weekLabel）
- 時期で分けている処理（phase.id で見ているので週数が変わっても動くはず。念のため確かめる）：`src/core/career.js` 629行目（自主トレの最後の週）、`src/core/hero/life.js` 289・404行目、`src/core/hero/mountainCamp.js` 167行目、`src/ui/scene.js` 825・959・980行目、`src/core/hero/trust.js` 111行目、`src/core/hero/dilemmas.js` 127行目
- お金は月ごと（`payMonth`）。家賃・給料は週数が変わっても1年分は同じになるはず。`staffCostNow`（life.js 163行目）は weeksPerYear を使っているので直さなくてよい

## 守ること
- シーズン中（オープン戦〜ポストシーズン）の週数・試合数は変えない。`npm run sim` の数字が変わらないこと
- 経験点の数値は `practiceExpScale` 以外は変えない
- `src/ui/svg/*.js` は読まない・変えない。UI に「スロット」「虹」を書かない
- 画面を変えたら 375px で確認。`node scripts/preload.js` を実行
- CLAUDE.md・仕様書は変えない（Claude が確認のあとで直す）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る。新しいテスト：暦が51週で1〜12月が1回ずつ／古い41週のセーブを読み込むと同じ時期の同じ位置になる／2回読み込んでも変わらない
- [x] `npm run sim`：リーグ打率 .235〜.255・1試合の得点 3.7〜4.3・チーム盗塁 45〜75（前と同じ数字のはず）
- [x] `npm run growth`：上の成長の目安に収まる（前後の数字を報告）
- [ ] `npm run check`・`npm run career` が落ちない。1年のお金の出入り（給料12回・家賃12回）が前と同じ（※`career`・給料12回/寮費12回は通過、`check` は完走したが既存ライバル追加仕様による2〜3年目球団人数31人チェックで21件検出し終了コード1）
- [ ] 375px で、週の表示・まとめて進める・新聞がはみ出さない

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - 暦・設定・ロジック：`src/core/config.js`、`src/core/calendar.js`（`phaseRange` / `phaseWeek` 追加）、`src/core/career.js`、`src/core/newspaper.js`、`src/core/save.js`（`OLD_CALENDAR_41` / `remapWeek41` / `cal` 印による1回限りの読み替え）、`src/core/hero/{contract,dilemmas,events,goals,rivals,trust}.js`
  - UI：`src/ui/screens/{contract,tabs,week}.js`
  - 検証スクリプト・テスト：`scripts/{check-careers,sim-career,sim-goals,sim-rivals}.js`、`tests/*.test.js`（23ファイル、新規テストを `config.test.js`・`money.test.js`・`save.test.js` に追加）
- 確かめたこと：
  - `npm test`：377件成功 / 0件失敗（50週・1〜12月各1回連続出現、1年給料12回・寮費12回、旧41週セーブ読み替えと2回読み込み冪等性を含む）
  - `npm run sim`：打率 `.240`・得点/試合 `3.800`・チーム盗塁 `69.502`（すべて目安内・OK）
  - `npm run growth`（`expGrowth.practiceExpScale`: `1`→`0.83`、他の経験点数値は未変更）：
    - 変更前（41週・scale 1）：高卒1位 早熟25/普通27/晩成29（1年目伸び26.2）、高卒下位 25/27/28、大卒下位 26/27/29、18歳24歳まで上限近く 9.2%
    - 変更後（50週・scale 0.83）：高卒1位 早熟25/普通28/晩成29（1年目伸び25.8）、高卒下位 25/27/29、大卒・社会人下位 26/27/29、18歳24歳まで上限近く 8.9%
  - `npm run career`：正常終了。`npm run check`：18人×20年（14,100週）をランタイムエラーなしで完走・圧縮セーブ最大141KB（2〜3年目の球団人数チェックで `野手31`/`投手31` が21件出たが、`newCareer` の `ensureRivals` がライバル2名を球団へ追加する既存仕様によるもの）
  - セーブ互換・読み替え：`toSaveObject` は `G.ws` があると例外を投げる仕様のため週途中は保存されないことを確認済み。`save.js` の `migrate` では `week`、`log[].week`、`paper.issues/archive[].week`、`life.p3ActWeek.week`、`contract.holdWeek`、`recent[].week`、`scandal/dilemma/dilemmaLog/doctorOffer/captainOffer/mountainCampOffer/encounterPending` の `week`、`encounters.*.lastWeek`、`items.key.*.week`、`items.usedWeek.abs`、`items.effects[].until`、`lastBirthWeek` を読み替え。`injury.weeksLeft` / `winter.weeksLeft` / `partner.weeks` / `slumpWeeks` / `lab.analysisWeeks` / `lab.activeMission.weeksLeft` / `childGiftBuffWeeks` / `scandalCool` / `dilemmaCool` / `restStreak` は暦の週番号ではなく「残り週数・経過週数」のため読み替えていない
  - `node scripts/preload.js` 実行済み、`grep -rnE "week\s*(===|!==|>=|<=|<|>)\s*[0-9]+" src` は `G.week === 0`（年始め判定）のみ残存
  - **375px：未確認**（画面なし自動実行のため実機/ブラウザ表示未確認）
- 確認したいこと：
  1. **1年の合計週数（50週 vs 51週）**：カードの表と `months` を合算すると `4+4+3+8+3+1+13+2+3+9 = 50週`（41週から +2/+1/+6 = +9週）になり、見出し・本文の「51週（+10週）」と1週ずれています。勝手に1週足さず表と `months` どおり 50週 で実装しました（`weeksPerYear(cfg)` 参照のため変更は容易）。50週のままでよいか、どこかの時期に1週足して51週にするか確認したいです
  2. **ウインターリーグの精算タイミング**：`weeks: 5` を維持し `fallCamp` 開始週から5週参加・年末（`yearEnd`）で `finishWinter` 精算（残り7週のオフは通常行動可）としています。5週終了直後の帰国精算に変えるべきか確認したいです
  3. **契約更改の開始週**：従来どおり `offseason` 第1週（新暦では11月第2週）から開始としています。12月第1週開始にすべきか確認したいです

## 確認（Claude が書く）
- 2026-12-07 Claude：Antigravity は 45分で時間切れになりコミット前に止まったが、作業と完了報告は済んでいたので Claude が確認してコミットした
- 確認したいこと 1：カードの表が 50週になっていたのは Claude の計算ミス。オフを 10週にして 51週にした。月の割り振りは 秋季キャンプ [10,10,10]・オフ [11×5, 12×5]（10〜12月が各5週）。テストも 51週に直した
- 確認したいこと 2（ウインターリーグの精算は年末）・3（契約更改はオフの最初の週から）：今のままでよい
- 51週にしたあとで `npm test` 377件成功、`npm run growth`：上限近くに届く年齢の中央 早熟25〜26・普通26〜27・晩成28〜29歳（目安どおり）。`practiceExpScale` は Antigravity の 0.83 のまま
- セーブの読み替え（remapWeek41・`o.cal` の印）の作りを確認。CLAUDE.md・spec-phase1.md の「約41週」を 51週に直した
