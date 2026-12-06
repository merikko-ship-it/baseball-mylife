# 野球マイライフ SVG モジュール API リファレンス（Claude Code 向け軽量仕様書）

> **Claude Code へ:** このディレクトリの `.js` 本体（合計約200KB）は実装済み・検証済みのため**中身を読む必要はありません**。この `API.md` だけを参照して `import`・組み込みを行ってください。

## 特徴（全モジュール共通）
- 純SVG文字列を返す ES modules（DOM不使用・Node.js / iPhone Safari 両対応・外部依存ゼロ）
- `baseball_svg_avatar_v3.html` の可愛い顔・髪型17種・私服8種・職業衣装6種の絵柄を完全継承
- 決定論シード（Mulberry32・`Math.random()`なし）、毎回ユニークID（固定 `id` なし）、SVG内に日本語文字なし
- 輪郭線 `#1e293b`、CSSアニメ用クラス名のみ付与（`.blink`, `.sparkle`, `.flash`, `.steam`, `.wave`, `.confetti`）

## 配置とインポート
推奨配置先: `src/ui/svg/`（`svgCore.js`, `personSvg.js`, `mascotSvg.js`, `poseSvg.js`, `sceneSvg.js`, `itemSvg.js`, `index.js` をそのままコピー）
```js
import { personSvg, renderAvatarSVG, generatePersonFromSeed, mascotSvg, poseSvg, sceneSvg, itemSvg } from './svg/index.js';
```

## 1. 人物の顔 `personSvg(kind, opts)` / 互換 `renderAvatarSVG(cfg)` (`0 0 200 200`)
- `kind`: `'player' | 'child' | 'oldMaster' | 'coach' | 'manager' | 'foreignRep' | 'partner' | 'doctor' | 'president' | 'realtor' | 'tabloid' | 'reporter' | 'staff' | 'shopOwner' | 'mob'`
- `opts`: `{ seed, expression, color, ink, letter, variant, outfitStyle, clothColor, age, gender, skinTone, hairColor, bg, wearCap, showFx, look }`
  - `expression`: `'normal' | 'smile' | 'blush' | 'serious' | 'sad' | 'angry'`（v3 `mood`: `'great'|'slump'|'injured'` も自動吸収）
  - `bg`: `true`（自動丸背景） / `false`（透過） / `'#rrggbb'`
  - `skinTone`: `'pale'|'light'|'warm'|'tanned'|'brown'|'deep'` または HEX
  - `hairColor`: `'black'|'darkBrown'|'brown'|'lightBrown'|'blonde'|'ashGray'|'silver'|'wineRed'|'pink'|'navyBlue'` または HEX
  - `look`: `{ bodyType: 'slim'|'normal'|'muscular'|'chubby', hairStyle, eyes, brows, eyewear, beard, extras }`
    - `eyes`（7種）: `'normal' | 'bright' | 'determined' | 'cool' | 'gentle' | 'closed' | 'wink'`（`'determined'`＝熱血つり目）
    - `brows`（4種）: `'normal' | 'thick' | 'fierce' | 'soft'`（`expression` の `angry`/`sad` 等はこの形をベースに変形）
    - `eyewear`（5種）: `'none' | 'round-glasses' | 'square-glasses' | 'sunglasses' | 'cap-goggles'`
    - `beard`（7種）: `'none' | 'stubble' | 'mustache' | 'goatee' | 'mustache-goatee' | 'full-beard' | 'chin'`（`'full-beard'` はもみあげ〜ほお〜あご〜口ヒゲが一続き）
    - `extras`: `{ earrings, hairRibbon, idolHeadset, eyeBlack, necklace, bandage, headband, bubblegum }`
  - `hairStyle`（全17種・後ろ髪および別レイヤー前髪（`'long-hair'` / `'afro'` / 女性8種）は縁取りを髪色と同色にして継ぎ目・浮きを解消）:
    - 女8種: `'bob' | 'long-straight' | 'ponytail' | 'twintails' | 'wavy-long' | 'bun' | 'side-tail' | 'short-bob'`
    - 男9種: `'short' | 'spiky' | 'center-part' | 'mash' | 'slick-back' | 'afro' | 'long-hair' | 'mohawk' | 'buzz'`（`buzz` は半透明フィット型、`slick-back` はおでこ出し＆毛流れボリューム型）
  - `variant`:
    - `partner`: `'childhood' | 'announcer' | 'shop' | 'fan' | 'friend'`
    - `staff`: `'nutritionist' | 'trainer' | 'therapist'`
    - `oldMaster`: `'hanten' | 'jersey'`
    - `player`: `'jersey-solid' | 'jersey-stripe' | 'jersey-raglan'` または私服ID（`wearCap: false`）
    - `mob`: `'hoodie'|'tshirt'|'polo'|'knit'|'jacket'|'cardigan'|'onepiece'|'aloha'|'suit'|'office-blazer'|'nurse'|'shop-apron'|'press'|'idol'`
  - `child`: `age` により `0-2(baby)` / `3-6(toddler)` / `7-12(elementary)` / `13-18(teen)` の4段階自動変化。`skinTone` / `hairColor` で親から継承。
- v3互換エクスポート: `renderAvatarSVG(cfg)`, `generatePersonFromSeed(seed, { mode: 'town'|'team_off'|'women', gender, overrides })`, `HEROINE_PRESETS`, `HAIR_COLORS`, `SKIN_TONES`, `OUTFIT_COLORS`, `OUTFIT_STYLES`, `HAIRSTYLES`, `EYE_STYLES`, `BROW_STYLES`, `BEARD_STYLES`

## 2. 球団マスコット `mascotSvg({ motif, color, ink, letter, pose, seed })` (`0 0 200 200`, 透過)
- `motif`（18種）: `'bird'|'deer'|'bear'|'wolf'|'lion'|'tiger'|'cat'|'dog'|'rabbit'|'fish'|'dolphin'|'crab'|'turtle'|'dragon'|'star'|'sun'|'cloud'|'fruit'`
- `pose`: `'normal' | 'cheer' | 'wave'`

## 3. 主人公ポーズ `poseSvg(poseId, { look, color, ink, letter, number, expression, outfit })` (`0 0 240 240`, 透過)
- 互換エイリアス: `renderProtagonistPose(poseId, opts)`
- `poseId`（14種）:
  - 拡張8種: `'draftPress' | 'retire' | 'captain' | 'nationalTeam' | 'awaken' | 'training' | 'wedding' | 'down'`
  - 定番6種: `'standing' | 'batting' | 'pitching' | 'homerun' | 'suit' | 'blush'`（`standing` は `outfit: 'casual'` 可）

## 4. 16:9 シーン背景 `sceneSvg(sceneId, { time, color, ink, letter, variant, seed })` (`0 0 640 360`, 不透明)
- 互換エイリアス: `renderSceneSVG(sceneId, opts)` / 人物は描かず左・中央・右の重ね位置を空ける
- `time`: `'day' | 'evening' | 'night'`
- `sceneId`（25種）と `variant`:
  - `draft`, `dorm`, `managerRoom`, `retireCeremony` (`batter`|`pitcher`), `officeRoom`, `mountainCamp` (`success`|`fail`), `intlStadium` (`group`|`final`), `intlCeremony`, `realtorShop` (`shop`|`viewing`), `house` (`apartment`|`luxury`|`house`|`mansion`|`estate` ※未指定・未知値は従来の一戸建て外観), `clinic`, `fanDay`, `farmField`, `tropicalField`, `themePark`, `onsen`, `proposal`, `chapel` (`plain`|`normal`|`gorgeous`), `tabloidCover`, `modernGym`, `nursery`, `raceTrack` (`horse`|`boat`), `cmStudio`, `baseballClinic`, `allStar`

## 5. 小物・バッジ・行動アイコン `itemSvg(itemId, { color, ink, variant, number })` (`0 0 64 64`, 透過)
- タイトル盾11種: `'title-battingAvg'|'title-homeRuns'|'title-rbi'|'title-hits'|'title-steals'|'title-obp'|'title-era'|'title-wins'|'title-strikeouts'|'title-saves'|'title-holds'`
- 表彰5種: `'award-mvp'|'award-rookie'|'award-bestNine'|'award-goldenGlove'|'award-bestPitcher'`
- 重要・記念・国際: `'captain'`, `'legendNote'`, `'intl-frame'`, `'intl-goldMedal'`, `'milestoneBall'` (`number`引数), `'charityMedal'`
- 車3種: `'car-domestic'|'car-luxury'|'car-supercar'`
- 道具6種: `'gear-bat'|'gear-glove'|'gear-spikes'|'gear-pitcherGlove'|'gear-pitcherSpikes'|'gear-undershirt'`
- 指輪・挙式: `'ring-1'|'ring-2'|'ring-3'`, `'wedding-1'|'wedding-2'|'wedding-3'`
- 行動アイコン23種（`variant`: `'rounded'|'circle'`、`color` で台座色上書き可）:
  - 練習12種（青系）: `'act-batting'|'act-slugging'|'act-baserunning'|'act-defense'|'act-weights'|'act-pitching'|'act-longToss'|'act-roadwork'|'act-breakingBall'|'act-newPitch'|'act-mental'|'act-special'`
  - 生活11種（緑系/賭け琥珀）: `'act-rest'|'act-play'|'act-mentorMeal'|'act-trainer'|'act-date'|'act-family'|'act-gamble'|'act-clinic'|'act-care'|'act-mentorTraining'|'act-winter'`
