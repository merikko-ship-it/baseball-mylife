# T-041 経験点の表示（週のまとめ・練習ボタン・まとめて進める）と検証

- 状態：確認済み
- 計画の項目：お出かけ企画のフェーズ1（経験点制）の仕上げ。コミット 67d83e3 の続き
- 担当：Antigravity

## 背景（2026-12-07）
練習は能力を直接上げず、経験点（`p.life.exp`：str 力・agi 速・brk 変・tec 技・mnt 心）とかけら（`p.life.shards`）をためる仕組みに変わった。
ホームの「💪 能力強化」の画面で使う（`src/ui/screens/upgradeHost.js`・`src/core/hero/upgrade.js`・`upgradeApply.js`、数値は config の `expGrowth`）。
週の記録 `rep` には次が入る（`src/core/hero/week.js`）：
- `rep.exp`：その週の練習で入った経験点 `{ tec: 5, mnt: 2 }`（整数）
- `rep.gameExp`：試合に出た分の経験点（同じ形。出ていない週はない）
- `rep.shards`：練習回数の節目でもらった栄光のかけら `["s"]` など（なければ null）
- `rep.hint`：ひらめき `{ id, name, lv }`（なければ null。lv 1〜3 で習得の経験点が 20/35/50% 引き）
- `rep.equiv`：前の仕組みなら伸びた能力の量（見込み）。`rep.gains` は今は空

画面はまだ前の仕組みのまま、能力が上がったように見せている。これを直す。

## やること
1. **週のまとめ**（`src/ui/screens/week.js` 571行あたり、`const gains = Object.entries(rep.gains)` の練習カード）
   - 練習の週は「経験点 技+5 心+2」のように `rep.exp` を出す（ラベルは `CONFIG.expGrowth.labels`）。試合の分 `rep.gameExp` があれば「試合 +3」のように合計を1行で
   - `rep.shards` があれば「🔷 栄光のかけら（小）を手に入れた」、`rep.hint` があれば「💡 「名前」のひらめき（Lv2）」を1行ずつ
   - 経験点がたまっていて強化できるとき（`hasAnyUpgradeAvailable(p, heroCaps(p), CONFIG)`）は「💪 能力強化へ」ボタン（`app.go("upgrade", { back: "home" })`）
   - 前の `gainLine` による能力の伸びの表示は、`rep.gains` が空なら出さない（イベントで能力が直接上がった週の表示は今のまま）
2. **練習ボタンの見込み**（`src/ui/screens/home.js`）
   - `formatGainText`（485行）・特打の選択肢（764行あたり）は、能力の伸びではなく **入る経験点** を出す。`practiceExp(p, k, value, mul, cfg)`（week.js で export 済み）を使い、`expectedGain` と同じ引数の集め方で「技+5 心+2」の形にする。乱数を使わないこと（`expectedGain` と同じく）
     - いちばん簡単なのは、week.js に `expectedExp(G, actionId, opts)` を足し、`expectedGain` と同じ `practiceParams` から各能力の `practiceExp` を合計して返すこと（ただし `grantExp` の端数の持ち越し・`expBoostPermanent`・`childGiftBuffWeeks` の3倍は表示では無視してよい）
   - 「今の上限まで」の注意（`cappedKeys`・`betterPractice`・`.cap-note`、463〜492行・692行）は、経験点はたまり続けるので **消す**。代わりに、練習する能力が今の上限に届いているときは「上限に届いています。経験点はたまり、上限が開いたら使えます」と1行だけ
3. **まとめて進める**（`src/core/batch.js` 95行・`src/ui/screens/batch.js` 98行）
   - 期間中に入った経験点の合計（`rep.exp` と `rep.gameExp`）を出す。能力の伸びの表示は、能力が実際に変わった項目だけ（今の判定のまま）
4. **検証**：次を回して、結果を完了報告に書く
   - `npm run sim`：リーグ打率 .235〜.255・1試合の得点 3.7〜4.3・チーム盗塁 45〜75（前の結果：.239 / 3.775 / 67.7）
   - `npm run check`：主人公の経歴を最後まで回して落ちないこと（「球団の人数」の警告は前からあるので数だけ報告）
   - `npm run career`：落ちないこと。主人公の能力の伸びが極端（毎年 +20 以上など）になっていないか

## 参考にするところ
- 経験点の計算：`src/core/hero/week.js` の末尾「経験点（フェーズ1・2026-12-07）」の節
- 強化：`src/core/hero/upgradeApply.js`（`heroCaps`・`upgradeHeroAbility`・`autoSpendExp`）
- 画面：`src/ui/screens/upgrade.js`（描画）・`upgradeHost.js`（クリック）
- CSS：`css/style.css` の末尾 `.up-*`

## 守ること
- `src/ui/svg/*.js` は読まない・変えない。`src/ui/svg/API.md` と `sceneSvg.js` にはユーザーの作業中の変更があるので、触らない・コミットに入れない
- 経験点の量・費用（config の `expGrowth`）は変えない（成長の目安を合わせ済み）
- UI に「スロット」「虹」を書かない（`upgrade.js` の「虹のかけら」だけ例外。tests/fx.test.js）
- 画面を変えたら 375px 幅で収まること。`node scripts/preload.js` を実行して modulepreload を更新する

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（表示のテストを足す：週のまとめに経験点が出る・練習ボタンの見込みが経験点になる・expectedExp が乱数を消費しない）
- [x] `npm run sim` が目安の範囲
- [x] `npm run check`・`npm run career` が落ちない
- [x] 375px で、ホームの練習ボタン・週のまとめ・まとめて進めるの結果がはみ出さない

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/hero/week.js`：乱数を消費せず練習1回分の経験点見込みを返す `expectedExp(G, actionId, opts, cfg)` を追加
  - `src/core/career.js`：`expectedExp` を re-export
  - `src/core/batch.js`：`batchTotals` に期間中の `rep.exp` と `rep.gameExp` の合計 `exp` を追加
  - `src/ui/format.js`：経験点を `CONFIG.expGrowth.labels` 順に「技+5 心+2」形式で整形する `formatExpText` を追加
  - `src/ui/screens/week.js`：週のまとめの練習カードに練習経験点・試合分合計・栄光のかけら・ひらめき・強化可能なときの「💪 能力強化へ」ボタンを追加し、`rep.gains` が空のときは従来の能力伸び表示を出さないように変更
  - `src/ui/screens/home.js`：`formatGainText` と特打・特守の選択肢を `expectedExp` による経験点表示に変更。`cappedKeys`・`betterPractice`・`.cap-note` を削除し、上限到達能力の練習時のみ1行の案内を表示
  - `src/ui/screens/batch.js`：まとめて進めるの成果カードに期間中の経験点合計を表示
  - `css/style.css`：経験点・かけら・ひらめき行のスタイル（`.exp-gain-line`・`.exp-game-line`・`.exp-extra-line`）を追加
  - `tests/expDisplay.test.js`・`tests/all.js`：表示および `expectedExp`（乱数非消費）のテストを4件追加
- 確かめたこと：
  - `node scripts/preload.js` を実行（modulepreload 最新確認済み）
  - `npm test`：367 件成功 / 0 件失敗
  - `npm run sim`（300シーズン）：リーグ打率 0.240（目安 0.235〜0.255 OK）、1試合の得点 3.800（目安 3.7〜4.3 OK）、チーム盗塁 69.502（目安 45〜75 OK）
  - `npm run check`：18人 × 20年（11,849週）をエラーなしで完走。既存の「球団の人数」警告のみ 20件
  - `npm run career`（各区分40人 × 8年）：エラーなしで完走。能力平均の年あたり推移は高卒1位 54.5→68.5、高卒下位 47.8→60.8、大卒1位 65.2→77.9、社会人上位 68.2→78.1→74.1、大卒・社会人下位 59.2→72.2→71.6、育成 48.9→56.9 で極端な伸びなし
  - 375px：未確認（ヘッドレス環境のため実ブラウザでの目視確認は未実施）
- 確認したいこと：
  - なし（375px の実画面レイアウトのみ確認をお願いします）

## 確認（Claude が書く）
- 2026-12-07 Claude：差分を確認。375px（ブラウザ）で行動の選択・練習の詳細・週のまとめ・3週まとめての結果を見て、はみ出しなし（scrollWidth 375）、コンソールのエラーなし
- 練習ボタンの見込みは四捨五入、実際の付与は端数の持ち越し（grantExp）なので、1週ごとには ±1 ずれることがある（平均は合う）。このままでよい
- あわせて確認：062f65b（住まいの背景の出し分け）・417d663（消耗品の導線・守備位置の列）は問題なし。71b56cb の下書きにあった実在のテレビ局名を架空の名前に置き換えた
