# T-018 ミニ球場と打球の軌道

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V2（一括実行 `docs/tasks/BATCH-visual2.md`）
- 担当：Antigravity

## やること
- `src/ui/fieldMini.js`：参考の `renderMiniFieldSVG` をもとに、ミニ球場の SVG（芝の縞・内野・観客のドット・ナイターの照明・外野のビジョン）。ビジョンや旗には球団名を書かず、色だけ球団の color / ink（本拠地の球団）
- 守備の9人（守備側の球団色の点）と、塁上の走者を描く。走者は打席の結果のあとの状態から
- 打席の結果ごとに打球の軌道をアニメーション（単打・二塁打・三塁打・本塁打・ゴロアウト・フライアウト・三振・四球）。方向は結果と打席の番号のシードで決める
- 実況・指示の試合画面（`live.js`）で、いまの走者のひし形（`diamond`）の代わりか上にミニ球場を出す。375px で高さは画面の3分の1以内
- 時間帯：ナイター（照明あり）を基本に、デーゲームの扱いがあれば昼の空にする（なければナイターだけでよい）

## 参考にするところ
- `docs/tasks/BATCH-visual2.md`（共通の決まりと参考の行番号）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（この枚のテストを足す。DOM や音を使わない部分を Node で）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/ui/fieldMini.js`、`src/ui/screens/live.js`、`css/style.css`、`index.html`、`tests/fieldMini.test.js`、`tests/all.js`、`docs/tasks/T-018-field-mini.md`
- 確かめたこと：`npm test` 230件成功 / 0件失敗（`tests/fieldMini.test.js` 4件追加、`index.html` の `modulepreload` 最新確認済み）。`node --check src/ui/fieldMini.js src/ui/screens/live.js tests/fieldMini.test.js` 通過。`npm run sim`（300シーズン）：打率.239 / 得点3.78 / 盗塁68 / 本塁打149 / 防御率3.47（変更なし）。375px：未確認
- 自分で決めたこと：ビジョンやペナント旗には球団名・都市名・略称を入れず本拠地色（`color`/`ink`）とLEDスコア数字のみを描画。守備9人は守備側球団色、走者は打席結果後（3アウト時は消去）の塁上に攻撃側球団色で表示。`OUT` のゴロ/フライ判定は実況テキスト（`lines`）の語句で振り分け、不明時は `Rng.fromSeed` で決定的に選択。8種の打球軌道・方向も `Rng.fromSeed` で打席番号とシードから決定し、`live.js` のスコアボードにあった `diamond` をミニ球場に置き換えて375px幅で `max-height: min(30dvh, 200px)` に制限。`settings.speed === "fast"` でアニメ時間を短縮し、`prefers-reduced-motion` でアニメを停止。時間帯は現状デー/ナイター区分がゲーム内にないためナイターを基本とし、`timeOfDay: "day"` で昼空に切り替えられる引数を用意
- 確認したいこと：なし
- 一括：続ける

## 確認（Claude が書く）
- 2026-12-05 Claude：375px で確認。2点を直した ①結果のバッジ（`anim-badge-pop`・`anim-burst`）が CSS の transform で SVG の translate を上書きし、左上に出ていた → 外側の `<g transform>` で包む形に ②打球の方向が実況の文章と食い違う（「センターへ」なのにレフト線）→ `sideOf` で実況の最後の行から方向を読み、合う軌道から選ぶ
