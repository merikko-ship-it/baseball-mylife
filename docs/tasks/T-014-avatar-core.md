# T-014 外見の計算と、選手の顔アイコンの入れかえ

- 状態：依頼中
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
- [ ] `npm test` がすべて通る（この枚のテストを足す）
- [ ] `npm run sim` の結果を報告
- [ ] 画面を変えたら 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 自分で決めたこと：
- 確認したいこと：
- 一括：

## 確認（Claude が書く）
