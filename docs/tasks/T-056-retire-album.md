# T-056 思い出のアルバム（引退のときにめくる）

- 状態：確認済み
- 計画の項目：「すでに作ると決めたもの」の「引退時のアルバム」（docs/brainstorm/gemini-prompt.md）。中身は Claude が決めた（2026-12-10）
- 担当：Antigravity
- 前提：T-055 確認済み

## ねらい
長い選手人生の「あの場面」を自動で書き留め、**引退のときに1枚ずつめくって振り返る**。T-050〜T-055 で増えた物語（インタビュー・記録・ポジション争い・ケガ・監督）をまとめて味わう場所にする。

## 決めたこと
- **書き留める**：`life.album = [{ year, age, week, kind, title, text, scene?, weight }]`。できごとが起きた時点で1件足す（あとから作り直さない）
- **書き留める場面**（kind。どれも今あるできごとにつなぐだけ。`weight` は大きいほど大事）：
  - 入団（ドラフト）・一軍初出場・初安打／初勝利・初本塁打・初タイトル・MVP・日本一・国際大会の優勝
  - 記録を塗りかえた（T-051）・通算の節目（1000安打・200本塁打・100勝など。今の節目のボールと同じ区切り）・ノーヒットノーラン
  - ポジション争いに勝った・世代交代（T-052）・ヒーローインタビューのキャラが定着（T-050）
  - 重傷からの復帰（手術・早く戻る、T-054）・新しい監督（T-055）
  - 結婚・子どもの誕生・子どものお守り（T-048）・二刀流になった（T-048）・家を買った・覚醒・山ごもりの成功
  - 実績（T-053）のうち隠し実績を取ったとき
- **上限**：1つのセーブで最大80件。あふれたら `weight` の小さい古いものから消す（入団と、そのときの一番大きいもの数件は残す）
- **引退のとき**：今の引退画面の前に「📷 アルバムをめくる」（飛ばせる）。1枚＝1場面で、`年目・年齢`、見出し（コマイスポーツの見出し風）、ひと言、挿絵（`src/ui/svg/API.md` のシーン背景 `sceneSvg` から kind に合うものを選ぶ。合うものがなければ球団の色のカード）。左右のボタン（とスワイプ）でめくる。最後の1枚は「これまでの数字」（通算成績の要約）と、家族・監督・ファンからのひと言
- **選ぶのは最大24枚**：全部ではなく、`weight` の高い順に、同じ年が偏らないよう選んで、年の順に並べる
- **いつでも見られる**：成績「自分」の「🏅 実績」の横に「📷 アルバム」ボタン（現役中はそれまでの分）。殿堂（hall）に入った選手も、アルバムの見出しだけ（最大24件・文字だけ）を残して見られるように（`storage.js` の hall の大きさに注意。1人あたり数KBまで）
- 文は性別に関係ない言い方に。実在の名前・既存ゲームの言葉は使わない
- 古いセーブ：`life.album` がなければ、今の記録（タイトル・節目・結婚など、分かるものだけ）から数件だけ作る（年が分からないものは入れない）

## やること
1. `src/core/hero/album.js`（新規）：`addAlbum(p, entry, cfg)`・上限の処理・`pickAlbumPages(p, n)`・古いセーブの補完。config `album`（上限・weight の表・挿絵の対応）
2. 上の場面のできごとにつなぐ（ニュースや実績を出しているところで `addAlbum` を呼ぶ）
3. 画面：アルバム（めくる・375px）、引退の流れに入れる、成績「自分」のボタン、殿堂で見る
4. テスト：場面が書き留められる／上限で古いものが消える（入団は残る）／24枚の選び方（年が偏らない）／古いセーブの補完／hall の大きさ／架空の選手の数字が変わらない

## 守ること
- `npm run sim` の .240／3.800／69.502 が変わらないこと（書き留めるだけで乱数を使わない）
- セーブの大きさ：`npm run check` の圧縮セーブ最大が今（148KB）から +10KB 以内
- `src/ui/svg/*.js` は読まない・変えない（`src/ui/svg/API.md` だけ見る）。UI に「スロット」を書かない
- 画面を変えたら 375px で確認。`node scripts/preload.js` を実行
- シミュレーションは1つずつ順に。`npm run career` は回さない（Claude が回す）
- 終わったら完了報告を書いてコミット（push しない）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る
- [x] `npm run sim`：.240／3.800／69.502（変わらない）
- [x] `npm run check` が落ちない・圧縮セーブ最大 158KB 以内

---

## 完了報告（Antigravity が書く）
- **変えたファイル**：
  - 新規：`src/core/hero/album.js`、`src/ui/screens/album.js`、`tests/album.test.js`
  - 変更：`src/core/config.js`、`src/core/hero/create.js`、`src/core/career.js`、`src/core/hero/intl.js`、`src/core/league/records.js`、`src/core/hero/posBattle.js`、`src/core/hero/interview.js`、`src/core/hero/injuryTreatment.js`、`src/core/league/managers.js`、`src/core/hero/family.js`、`src/core/hero/dilemmas.js`、`src/core/hero/life.js`、`src/core/hero/events.js`、`src/core/hero/mountainCamp.js`、`src/core/hero/achievements.js`、`src/core/save.js`、`src/ui/app.js`、`src/ui/screens/interview.js`、`src/ui/screens/money.js`、`src/ui/screens/week.js`、`src/ui/screens/retire.js`、`src/ui/screens/tabs.js`、`css/style.css`、`index.html`、`tests/all.js`、`docs/tasks/T-056-retire-album.md`
- **確かめたこと**：
  - `node scripts/preload.js` 実行済み（`index.html` の modulepreload 更新）
  - `npm test`：455 件成功 / 0 件失敗（`tests/album.test.js` 7件追加・`modulepreload` チェック含む）
  - `npm run sim`：打率 `.240`／1試合の得点 `3.800`／チーム盗塁 `69.502`（不変）
  - `npm run check`：18人×20年（15,300週）完走・圧縮セーブ最大 150KB（148KB から +2KB、158KB 以内）・エラー/NaNなし（既存の `rivals.js` 起因「球団の人数 野手31/投手30」警告30件のみ）
  - 375px：未確認（CSS で 375px 幅のレイアウト対応済み）
- **確認したいこと**：
  - 375px の実画面レイアウト（成績「自分」の実績＋アルバム横並びボタン、めくる画面の挿絵・球団色カード・スワイプ操作、最終ページ「これまでの数字」＋3つのひと言、殿堂からの見出し一覧）に崩れがないかのご確認をお願いします。
  - 古いセーブの補完では年が確定している記録のみ生成し、年不明のもの（`life.home` のみ残る豪邸購入など）は除外しています。

## 確認（Claude が書く）
- 2026-12-10 Claude：確認済み。375px で、アルバムのめくる画面（年目・年齢・見出し・挿絵または球団色カード・ひと言・前後のボタン・スワイプの案内）を確認。古いセーブでは入団の1枚だけ補完される（年が分かるものだけ、で良い）。「前の1枚」と「次の1枚」でボタンの高さ・文字の大きさ・上の余白がそろっていなかったので CSS で直した（高さ52px・15px）。`npm test` 455 件成功
