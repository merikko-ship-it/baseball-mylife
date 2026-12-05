# T-014 外見の計算と、選手の顔アイコンの入れかえ

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V1（一括実行 `docs/tasks/BATCH-visual1.md`）
- 担当：Antigravity

## やること
- `src/core/look.js`：`lookFromSeed(seed, { gender, age, role })` → 外見の値（体型4種・肌色6色・髪型・髪色10色・目・眉・ヒゲ・メガネ・野球ギア）。選手に `look` があればそれを使い、なければ選手 id から決める `lookOf(p)`
- `src/ui/avatar.js` を v3 ベースの描き方に入れかえる（viewBox 0 0 200 200、表示サイズは今と同じ）。帽子・ユニは球団の color、背番号は ink。体調（condition 0〜4）→ 表情、年齢 → 加齢（32歳以上でベテランの見た目）
- まばたき（CSS のクラス。56px 以上だけ）と漫符（`opts.mark`：怒り・汗・ハート・ひらめき・青ざめ・キラキラ）、キャプテンの「C」（`opts.captain`。見た目だけ。キャプテンの仕組みは V3）
- 覚醒の画面（week.js 430行）でキラキラ、ケガのとき汗など、今ある場面に漫符を出す
- テスト：同じ id で同じ外見・id の重複なし・全パターンで NaN や undefined が SVG に出ない・古いセーブの選手で表示できる

## 参考にするところ
- `docs/tasks/BATCH-visual1.md`（共通の決まりと参考の行番号）・`docs/spec-phase2.md` の「2f ビジュアルと演出」

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚のテストを足す）
- [x] `npm run sim` の結果を報告
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/core/config.js`、`src/core/look.js`（新規）、`src/ui/avatar.js`、`css/style.css`、`src/ui/screens/week.js`、`src/ui/screens/home.js`、`src/ui/screens/rivals.js`、`index.html`（modulepreload 更新）、`tests/look.test.js`（新規）、`tests/all.js`
- 確かめたこと：`npm test` 212件成功 / 0件失敗（`look.test.js` 7件＋`modulepreload` チェック含む）。`npm run sim`（300シーズン）：打率.239 / 得点3.78 / 盗塁68 / 本塁打149 / 防御率3.47（OK）。375px：未確認（40〜96pxでの表示崩れも未確認）
- 自分で決めたこと：`CONFIG.look` に体型・肌色・髪色・髪型・目・眉・ヒゲ・メガネ・ギアの重みと `rookieAge: 21` / `veteranAge: 32` / `blinkMinSize: 56` を集約。帽子のエンブレムは球団名文字を入れず `t.ink` / `t.color` の円形エンブレムにした。ユニフォーム胸の V ネックトリム線の下縦線を省いて背番号を見やすくし、キャプテン「C」は右胸に配置。まばたきは `condition === 4`（閉じ笑い目）および `narrow` 系の目では付けないようにした。`summaryScreen`（昇格/降格バナー）・`homeScreen`（ケガ/絶不調/絶好調）・`actionsScreen`（ケガ/絶不調）・`rivalsView`（ケガ）にも漫符を接続
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 確認済み。npm test 221件通過・sim 変化なし。プレビューで 40px・96px の顔と、375px の外見を選ぶ画面（女性・髪タブ）を確認、崩れなし
