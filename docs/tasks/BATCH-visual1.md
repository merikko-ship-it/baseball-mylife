# まとめて実装：ビジュアル Phase 1「顔アイコン」（T-014〜T-016）

`scripts/agy-batch.sh` が順に1枚ずつ渡す。仕様は `docs/spec-phase2.md` の「2f ビジュアルと演出」、調査は `docs/svg-step0.md`。

## 参考（手元だけ。Git に入っていないが読める）
- `svg_refs/baseball_svg_avatar_v3.html`：人物の顔の正。`hashSeed`・`createPRNG`（580〜600行）、`generatePersonFromSeed`（608行）、`renderAvatarSVG`（699行〜）、髪色 `HAIR_COLORS`（424行）、髪型 `HAIRSTYLES`（489行）、交際相手の見本 `HEROINE_PRESETS`（513行）
- `svg_refs/baseball_svg_avatar_v2.html`：体型4種・ベテランの加齢・野球ギア・ユニ柄（617〜640行、1137〜1195行あたり）
- `svg_refs/baseball_mylife_juice_lab.html`：まばたき（CSS 32行、766行）、漫符 `renderMangaSymbolSVG`（715行）、キャプテン「C」（753行〜の renderAvatarSVG 内）
- `svg_refs/baseball_svg_hybrid_studio.html`：NPC の顔 `renderNpcInner`（850行〜。監督・記者・社長・不動産屋・看護師）

## 共通の決まり
- 参考から **SVG を作る関数だけ** を移す。Tailwind・Google Fonts・参考の画面の HTML は持ち込まない
- 参考の球団名・人物名・プリセット（花田・柴田・美咲など）・姓の候補は使わない。球団の色は `CONFIG.teams[teamId]` の `color`・`ink` だけ。**球団名を SVG に書かない**（実在データで入れかわる）
- 輪郭線は `#1e293b` に統一。clipPath・gradient などの id は呼ぶたびにユニーク（カウンター＋接頭辞）。`Math.random()` は使わない（選手 id などをシードに）
- 外見を決める計算は `src/core/look.js`（DOM なし・Node のテストで確かめる）、描画は `src/ui/` に分ける
- 数値・選べる値の一覧（髪色・髪型・体型・割合など）は `src/core/config.js` の1か所（例：`CONFIG.look`）にまとめる
- いまの `avatar(p, { size, condition })` の呼び方はそのまま動くこと（8か所の画面）
- セーブの互換：外見の欄がない古いセーブでも、選手 id から外見が決まって表示できること
- 1枚ごとに `npm test` を全部通す。`npm run sim` の数字が前と変わらないこと（変わってよいのは T-015 の女性選手の追加だけで、それでも打率・防御率はほぼ同じ）
- 375px と、40px〜96px の大きさで潰れないかは確かめられないので「375px：未確認」と書いてよい（最後に Claude が見る）

## 画面のない一括実行での判断
- 細かいこと（変数名・置き場所・選べる値の細部）は自分で決め、完了報告の「自分で決めたこと」に書く
- 仕様と食い違うこと・ゲームの方針に関わることだけ「確認したいこと」に書いて、完了報告の最後を `一括：止める` にする。続けてよければ `一括：続ける`
