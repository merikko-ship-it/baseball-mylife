# まとめて実装：SVG ジェネレーターをゲームにつなぐ（T-024〜T-025）

ユーザーが作った純SVGジェネレーター一式が `src/ui/svg/` にある（完成・検証済み）。

## いちばん大事な決まり
- **`src/ui/svg/*.js` の中身は読まない・直さない**。使い方は `src/ui/svg/API.md`（62行）だけを見る。足りないところがあれば、こちらの橋渡し（`src/ui/svgBridge.js`）で吸収する。どうしても無理なら「確認したいこと」に書いて `一括：止める`
- `svg_refs/` の古い HTML も見ない
- import は `src/ui/svg/index.js` から：`personSvg, renderAvatarSVG, generatePersonFromSeed, mascotSvg, poseSvg, sceneSvg, itemSvg`

## 共通の決まり
- 今の呼び方（`avatar(p, { size, condition, expression, mark, … })`・`avatarSvg`・`personFace(kind, opts)`・`personSvg`（`src/ui/people.js` の方）・`ACTION_ICON`）は**変えない**。中身だけ入れかえる。画面のファイルはできるだけ触らない
- 球団の色と頭文字は `teamArt(teamId)`（`{ color, ink, letter }`）から。**球団名は SVG に入れない**（実在データで入れかわるため）
- 主人公の外見は今までどおり `lookOf(p)`（`src/core/look.js`）。セーブに入る `p.look` の値の名前は変えない。ジェネレーター向けの名前への変換は `svgBridge.js` の中だけで行う
- 古いセーブを読んで、顔が出て、週を進められること
- 1枚ごとに `npm test` を全部通し、テストを足す（ジェネレーターは DOM なしで Node でも動くので、SVG 文字列を作ってテストできる）。`npm run sim` は変わらないこと
- 細かいことは自分で決めて「自分で決めたこと」に。仕様と食い違うことだけ「確認したいこと」に書いて `一括：止める`。続けてよければ `一括：続ける`
- 375px で確かめられなければ「375px：未確認」でよい（最後に Claude が見る）
