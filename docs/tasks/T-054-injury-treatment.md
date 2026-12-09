# T-054 ケガの治し方を選ぶ

- 状態：確認済み
- 計画の項目：「すでに作ると決めたもの」の「ケガの治し方の選択」（docs/brainstorm/gemini-prompt.md）。中身は Claude が決めた（2026-12-10）
- 担当：Antigravity
- 前提：T-053 確認済み

## ねらい
ケガをしたとき「ただ休む」だけでなく、**優勝争い・記録への挑戦・ポジション争いの最中に、無理して早く戻るか、じっくり治すか** を迷わせる。物語が生まれる場面にする。

## 今の仕組み（変える前）
- `src/core/hero/week.js` の `injure()` が `life.injury = { id, name, weeksLeft, weeks }` を作る（重さは config `injury.severities`／投手は `injury.pitcher`。重傷は能力が下がる `loss`）
- 治療院でケア（`care`）で1週早く治る。大きなケガで海外の医師の案内（`src/core/hero/doctor.js`、T-028）
- 特殊能力「古傷」（`oldInjury`、kind minus、ケガしやすい ×1.4）がある

## 決めたこと
- **選ぶのは中程度・重傷のとき**（`weeks >= 3`）。軽傷は今のまま。ケガをした週の終わりに、選ぶ小窓（ポジション争いのできごとと同じ出し方でよい）
- **選択肢**（数値は config `injuryTreatment` に）：
  1. **じっくり治す**（いつもの）：週数そのまま。休んでいる間、毎週「心」の経験点が少し入る（`rehabExp` 心 +3 くらい）。古傷は付かない
  2. **早く戻る**（痛みをこらえて出る）：残りの週を ×0.5（切り上げ、最低1週）。戻ってから8週はケガのしやすさ ×1.8。中程度は30%、重傷は50%で特殊能力「古傷」が付く（もう持っていれば付かない）。戻った週の調子は1段下がる
  3. **手術する**（重傷だけ）：残りの週を ×1.25（切り上げ）。費用は年俸の5%（最低200万円、10万円単位）。治ったときに、このケガで下がった能力（`loss`）を戻す。古傷を持っていれば50%で消える。お金が足りなければ選べない（理由を灰色で）
- 小窓には、**今の状況を一行で添える**（あれば）：「優勝争いの最中」（首位と3ゲーム差以内・残り10週以内）／「記録に挑戦中」（T-051 の挑戦中表示）／「ポジション争い：劣勢・互角」（T-052）／「タイトル争い中」。早く戻るかどうか迷う材料にする
- 選んだ結果は、新聞（コマイスポーツ）の小さな見出しにする（例：「○○、痛みをおして早期復帰へ」「○○が手術を決断」）。文は性別に関係ない言い方に
- 海外の医師（T-028）は今のまま（手術を選んだあとは案内を出さない）
- `life.injury` に `plan: "rest"|"early"|"surgery"` と、早く戻ったときの `riskUntilWeek` を持つ。古いセーブは `plan` なし＝いつもの
- 架空の選手のケガ・試合の計算は変えない
- おまかせ（まとめて進める・`batch.js`）では「じっくり治す」を自動で選ぶ
- 実績（T-053）に1つ足す：「不屈のカムバック」（手術から復帰して、その年に一軍に戻る）

## やること
1. config `injuryTreatment`
2. `src/core/hero/injuryTreatment.js`（新規）：選べる選択肢と理由・状況の一行（`treatmentOptions(G)`）、選んだときの処理（`applyTreatment(G, plan)`）、毎週の処理（リハビリの経験点・早く戻ったあとのケガのしやすさ）
3. `week.js` のケガの処理・`injure()`・ケガのしやすさの掛け算につなぐ（手術で治ったときに `loss` を戻すため、`life.injury` に `loss` を残す）
4. 画面：選ぶ小窓（375px）。ホームのケガ表示に、選んだ治し方を小さく（「🩹 手術後のリハビリ あと5週」など）
5. 新聞の見出し・実績1つ
6. テスト：中程度・重傷でだけ選べる／早く戻ると週が半分・ケガしやすさが上がり8週で戻る／古傷が付く確率の分岐（rng を固定）／手術で `loss` が戻る・お金が引かれる・足りなければ選べない／おまかせは「じっくり」／古いセーブが読める／架空の選手の数字が変わらない

## 守ること
- `npm run sim` の .240／3.800／69.502 が変わらないこと
- `src/ui/svg/*.js` は読まない・変えない。UI に「スロット」を書かない。実在の名前・既存ゲームの言葉を使わない
- 画面を変えたら 375px で確認。`node scripts/preload.js` を実行
- シミュレーションは1つずつ順に。`npm run career` は回さない（Claude が回す）
- 終わったら完了報告を書いてコミット（push しない）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る
- [x] `npm run sim`：.240／3.800／69.502（変わらない）
- [x] `npm run check` が落ちない

---

## 完了報告（Antigravity が書く）
- **変えたファイル**：
  - 新規：`src/core/hero/injuryTreatment.js`、`src/ui/screens/injuryTreatment.js`、`tests/injuryTreatment.test.js`
  - 変更：`src/core/config.js`、`src/core/hero/week.js`、`src/core/hero/doctor.js`、`src/core/career.js`、`src/core/batch.js`、`src/core/newspaper.js`、`src/core/hero/achievements.js`、`src/core/save.js`、`src/ui/screens/home.js`、`src/ui/screens/week.js`、`src/ui/screens/doctor.js`、`css/style.css`、`index.html`、`tests/all.js`、`tests/achievements.test.js`、`docs/tasks/T-054-injury-treatment.md`
- **確かめたこと**：
  - `node scripts/preload.js` 実行済み（`index.html` の modulepreload 更新）
  - `npm test`：442 件成功 / 0 件失敗（`tests/injuryTreatment.test.js` 11件追加・`tests/achievements.test.js` の総数46へ更新・`modulepreload` チェック含む）
  - `npm run sim`：打率 `.240`／1試合の得点 `3.800`／チーム盗塁 `69.502`（不変）
  - `npm run check`：18人×20年（15,300週）完走・圧縮セーブ最大 144KB・エラー/NaNなし（T-052・T-053 と同様の既存 `rivals.js` 起因の「球団の人数 野手31/投手30」警告27件のみ）
  - 375px：未確認
- **確認したいこと**：
  - 375px の実画面レイアウト（選択小窓・状況の一行・ホームのケガ表示）に崩れがないかのご確認をお願いします。
  - ケガ発生週のまとめで治し方選択（T-054）を先に表示し、手術を選んだ場合は海外医師の案内（T-028）を消して出さない流れとしている点をご確認ください。

## 確認（Claude が書く）
- 2026-12-10 Claude：確認済み。375px で治し方の小窓（チームドクターの会話・状況の一行「ポジション争い：互角」・3つの選択肢と週数／費用）を確認。決定ボタン「この方針でいく」が2行に折れていたので「これで決める」に短くした。確認したいこと 2（ケガの週は治し方を先に出し、手術を選んだら海外の医師の案内は出さない）はそれでよい。`npm test` 442 件成功
