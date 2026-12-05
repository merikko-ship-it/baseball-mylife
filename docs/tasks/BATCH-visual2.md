# まとめて実装：ビジュアル Phase 2「試合の演出と効果音」（T-017〜T-019）

仕様は `docs/spec-phase2.md` の「2f ビジュアルと演出」。Phase 1（顔）は `src/ui/avatar.js`・`src/ui/people.js` にある。

## 参考（手元だけ。Git に入っていないが読める）
- `svg_refs/baseball_mylife_juice_lab.html`
  - 効果音 `SFX`（576行〜。hit / double / homerun / strikeout / clash / pop / coin。Web Audio API）
  - ミニ球場 `renderMiniFieldSVG`（905行〜。観客ドット・ナイター照明・ビジョン・芝の縞・守備とランナー・打球の軌道）
  - 揺れと白フラッシュ（CSS 85〜99行の cardShake・whiteFlash、1126〜1150行）
  - にらみ合いのカットイン `triggerClash`（1166行〜、CSS 102〜115行の slideFromLeft / slideFromRight）
- 試合の画面：`src/ui/screens/live.js`（`advance` 76行〜で打席の結果 `paResult` が来る。`diamond` 16行・`scoreboard` 32行）

## 共通の決まり
- **計算と演出を分ける**：試合の計算（`src/core/league/game.js` など）は変えない。演出は打席の結果（ev の種類・走者・点）を受け取って描くだけ。将来アクションの試合を足しても差し替えられるように、演出側は `src/ui/sfx.js`・`src/ui/fieldMini.js`・`src/ui/fx.js` に閉じる
- 参考の球団名・人物・`Math.random()` は持ち込まない。色は `CONFIG.teams[teamId]` の color / ink、**球団名を SVG に書かない**。乱数は試合や打席の番号からのシード
- 輪郭線 `#1e293b`、id はユニーク、外部ライブラリなし
- 設定の「演出の速さ」（`settings.speed`：normal / fast）が fast なら、アニメーションは短く・カットインは出さない。端末の「視差効果を減らす」（prefers-reduced-motion）なら揺れとフラッシュを出さない
- 効果音は iPhone の Safari で、最初のタップのあとに AudioContext を作る（自動再生の制限のため）。設定で ON/OFF、初期値は ON
- 1枚ごとに `npm test` を全部通す。`npm run sim` の数字は変わらないこと（計算に触らないため）
- 375px で見た目を確かめられなければ「375px：未確認」でよい（最後に Claude が見る）

## 画面のない一括実行での判断
- 細かいこと（置き場所・名前・音の高さ・アニメの長さ）は自分で決め、「自分で決めたこと」に書く
- 仕様と食い違うことだけ「確認したいこと」に書いて `一括：止める`。続けてよければ `一括：続ける`
