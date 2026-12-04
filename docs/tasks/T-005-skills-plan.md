# T-005 特殊能力を全部に対応させるための「名前と効果の案」をつくる（案だけ・コードは変えない）

- 状態：確認済み
- 計画の項目：plan-phase2.md N9「特殊能力を全部に対応させる」①
- 担当：Antigravity

## 背景（2026-12-05 ユーザーと決定）
- 実在データの特殊能力に「表示だけ・効果なし」を作らない。**元データに出てくる特殊能力すべてに、効果のある本作の特殊能力を用意する**
- 新しい特殊能力は本作のものとして追加し、**架空の選手も主人公も持てる・覚えられる**
- 本作にない仕組み（季節・勝ち運負け運・国際大会・コース・死球など）は、**近い効果で代わりにする**（例：春のつく能力 → 4〜5月だけ強い、国際大会 → ポストシーズンで強い）
- 球団キラーは **「特定の1球団に強い」1種類** にまとめ、相手の球団は選手ごとに持つ（実在データでは元の相手球団、架空選手ではランダム）
- 起用法・傾向（積極打法・慎重打法・代打要員・速球中心・おまかせ など）は特殊能力の一覧とは **別の枠「作戦の傾向」** にし、監督（自動）の作戦や起用に効かせる
- 名前：ゲーム本体では **オリジナルの名前**。実在データを読み込んでいる間だけ、データファイル側の対応で元の名前を表示する（その仕組みは後のカードで作る）

## やること（このカードは案を書くだけ。src/ は変えない）
1. `data/private/skills-table-draft.md`（T-004 で集計した元データの特殊能力 166 種の一覧）を読み、すべてについて案を作る
2. **公開してよい案**：`docs/tasks/T-005-skills-plan.md`（このファイルの末尾「案」に書く）。**元の特殊能力名・実在の球団名は書かない**。本作の特殊能力ごとに：
   - id（英語の短い名前）・本作の名前（日本語・オリジナル）・種類（grade / plus / minus / super / 作戦の傾向）・野手か投手か
   - 効果：既存の効果の仕組み（下の「参考」）で書けるものは effect の数字で。新しい仕組みが要るものは「どのファイルのどの計算に、どんな補正を足すか」を1〜2行で
   - 架空選手が持つ確率の目安、主人公が覚えるときの練習（practice）
   - 本作にない仕組みの代わりの効果は、何で代わりにしたかを書く
3. **元の名前との対応**：`data/private/skill-map-draft.md` に「元の名前 → 本作の id」を全166種ぶん書く（Git に入れない場所）
   - **1つの元の名前に1つの本作の id**（読み込み中に元の名前で出すため）。ただし球団キラーは全部1つの id、ランク型（A〜G）は本作の grade 型1つ
   - すでに対応がある特殊能力（T-004 で本作の id に変換済みのもの）はそのまま使う
4. 案全体の見通しを末尾にまとめる：新しく増える特殊能力の数、作戦の傾向の数、新しい仕組みが要るものの一覧（後で実装カードに分けるため、打者・走塁守備捕手・投手・作戦の傾向のグループ別に）

## 名前の決まり
- **元の特殊能力名と同じ名前・言い換えただけの名前にしない**（「○」「◎」をつける形、「〜キラー」「〜男」の形もまねしない）
- 「盗塁」「バント」「代打」「選球眼」「満塁」「サヨナラ」のような **一般的な野球の言葉** は、名前の中で使ってよい
- 既存の本作の特殊能力名（`src/core/config.js` 542行目〜 `skills.defs`）の言葉づかいに合わせる（例：勝負どころ・疲れの抜け・三振グセ・一発病・逃げ切り）。短く、意味が分かる日本語

## 効果の決まり
- 1つ1つの効果は、既存の同じ種類の特殊能力と同じくらいの小ささにする（バランスは後のカードでシミュレーションして合わせる）
- 似た効果が重なりすぎないよう、場面・条件で差をつける（例：初球だけ・終盤だけ・走者ありだけ）
- 作戦の傾向は、監督（自動）の判断（盗塁を試みる率・バント・代打・継投・配球の方針など）に効く形で書く。打席の結果を直接強くする効果は持たせない

## 参考にするところ
- `src/core/config.js` 539〜600行目：`skills.defs`（既存の特殊能力と effect の書き方）・`grades`・`npc`（架空選手の持ち方）・`cue`（主人公の覚え方）
- `src/core/league/skills.js`：`applyBatterSkills`（35行目）・`applyPitcherSkills`（62行目）・`stealAdjust`・`runningAdjust`・`errorMul` など（効果がどこで効くか）
- `src/core/league/game.js`：代打（58行目付近）・バント（275行目付近）・併殺（362行目付近）・サヨナラ（453行目付近）
- `src/core/league/atbat.js`：球種の選び方・指示モードの補正

## 守ること
- `src/`・`tests/`・`css/` は変えない。書くのは `docs/tasks/T-005-skills-plan.md` と `data/private/skill-map-draft.md` だけ
- 公開する側（docs/）に元の特殊能力名・実在の球団名・選手名を書かない
- 決められないことは「確認したいこと」に書く

## 完成の条件（確かめ方）
- [ ] `data/private/skill-map-draft.md` で、元データの166種すべてに本作の id がついている（「表示だけ」「効果なし」が1つもない）
- [ ] `docs/tasks/T-005-skills-plan.md` に元の特殊能力名・実在の球団名が入っていない（`grep` で確かめて報告）
- [ ] `git status` に `data/private/` が出てこない
- [ ] `npm test` がすべて通る（コードは変えていないことの確認）

---

## 案（Antigravity が書く）

### 方針

- 元データの166種すべてを、本作の特殊能力（既存 または 新規）か作戦の傾向に対応させた（表示だけ・効果なし：0）。元の名前との対応は `data/private/skill-map-draft.md`
- 名前はすべて本作オリジナル。効果の数字は既存の同じ種類（plus なら contact +4〜5、倍率 ×1.03〜1.15 ほど）に合わせた案で、バランスは実装カードのシミュレーションで合わせる
- 種類の `plus±` は「得も損もある」もの（元データでプラスとマイナスが両方ある型）。kind は plus として扱い、説明で損も書く案
- 「架空」は架空選手が持つ確率の目安（実在データ836名での割合をもとにした。段階型でないものは1人あたり1回の判定）。作戦の傾向は能力に関係なく、この確率で持たせる案
- 「新しい仕組み」の記号は、下の「新しい仕組みが要るもの」の一覧の記号。空欄は applyBatterSkills / applyPitcherSkills にいまある場面（得点圏・走者あり・左右・回・先頭・打者数・球種）だけで書けるもの
- 効果に出てくる名前：contact・power・pitcher は打席の補正に足す分、hitMul・hrMul・kMul・bbMul は倍率（game.js の mod と同じ）

### 打者（新規）

| id | 本作の名前 | 種類 | 野手/投手 | 効果 | 新しい仕組み | 架空 | 練習 | 代わりにしたもの |
|---|---|---|---|---|---|---|---|---|
| `walkoff` | 幕切れの一打 | plus | 野手 | 9回以降の裏、同点か1点負けの打席で contact +4・power +2 | A | 19% | contact・mental |  |
| `basesFull` | 満塁で燃える | plus | 野手 | 満塁の打席で contact +4・power +2 | A | 18% | contact・mental |  |
| `rollover` | 引っかけ癖 | minus | 野手 | 一塁に走者がいる凡打で、併殺になる確率 ×1.4 | B | 18% | contact |  |
| `moveRunner` | つなぐ打撃 | plus | 野手 | 二塁に走者がいる打席で hitMul ×1.02、凡打でも走者が進む確率 ×1.5 | B | 16% | contact | 打球方向の仕組みがないので、走者を進める打撃で代わり |
| `hotStreak` | 乗ったら止まらない | plus | 野手 | その試合ですでに安打を打っていると contact +3 | C | 15% | contact |  |
| `tieBreaker` | 均衡を破る | plus | 野手 | 6回以降、同点の打席で contact +3・power +2 | A | 15% | contact・mental |  |
| `buntSure` | 送りの確かさ | plus | 野手 | 送りバントの成功率 +0.08 | D | 13% | contact |  |
| `allOut` | 泥くさい全力 | plus | 野手 | hitMul ×1.015（内野ゴロで一塁を駆け抜ける）、ケガの確率 ×1.1 | E | 11% | speed |  |
| `crowdPlate` | ベースに寄る構え | plus± | 野手 | 内角の勝負球で bbMul ×1.3・contact −2 | F | 10% | mental | 死球がないので、内角で四球が増える形で代わり |
| `foulAway` | ファウルで逃げる | plus | 野手 | kMul ×0.96・bbMul ×1.05（三振しにくく、粘って歩く） |  | 10% | contact |  |
| `firstLook` | 初対戦の一振り | plus | 野手 | その試合で、いまの投手と初めて当たる打席で contact +2 | C | 10% | contact | 球数・カウントがないので、その投手との最初の打席で代わり |
| `pullPower` | 懐を運ぶ | plus | 野手 | 内角の勝負球で hrMul ×1.08 | F | 9% | power |  |
| `lastDitch` | 土壇場の強さ | plus | 野手 | 2アウトで負けている打席で contact +3 | A | 8% | mental |  |
| `gapHitter` | 中間を破る | plus | 野手 | 安打のうち二塁打になる割合 ×1.15 | G | 7% | contact・power |  |
| `hrChain` | 本塁打の連鎖 | plus | 野手 | その試合ですでに本塁打を打っていると hrMul ×1.15 | C | 7% | power |  |
| `insideZone` | 詰まらないバット | plus | 野手 | 内角の勝負球で contact +3 | F | 7% | contact |  |
| `fastContact` | 直球に振り遅れない | plus | 野手 | 勝負球が直球のとき contact +2.5 |  | 7% | contact |  |
| `smallPower` | 小兵の本塁打 | plus | 野手 | power 60 未満の打者だけ hrMul ×1.2（長打の才とは重ならない場面） |  | 6% | power |  |
| `swingAll` | 何でも振る | plus± | 野手 | bbMul ×0.75・kMul ×0.93（四球が減るが三振も減る） |  | 4% | contact |  |
| `liner` | 低い弾道 | plus | 野手 | hitMul ×1.015、併殺になる確率 ×0.7 | B | 4% | contact |  |
| `fastPower` | 直球を引っぱたく | plus | 野手 | 勝負球が直球のとき power +3 |  | 4% | power | 高め・低めがないので、直球（高め）で代わり |
| `homeCrowd` | 歓声が力に | plus | 野手 | 本拠地の試合で contact +1.5・power +1 | I | 3% | mental | 球宴がないので、本拠地の試合で代わり |
| `breakPower` | 沈む球をすくう | plus | 野手 | 勝負球が変化球のとき power +3 |  | 3% | power | 高め・低めがないので、変化球（低め）で代わり |
| `breakContact` | 曲がる球を待てる | plus | 野手 | 勝負球が変化球のとき contact +2.5 |  | 2% | contact |  |
| `outsideZone` | 外へ逃げる球を拾う | plus | 野手 | 外角の勝負球で contact +3 | F | 2% | contact |  |
| `lowerOrder` | 下位打線の要 | plus | 野手 | 6番以降を打つとき contact +2 | L | 2% | contact |  |
| `pinchHit` | 代打の一振り | plus | 野手 | 代打で出た打席で contact +4・power +2 | M | 2% | contact・mental |  |
| `buntMaster` | 転がしの極意 | super(buntSure) | 野手 | 送りバントの成功率 +0.15、バント安打の率 +0.04 | D | 2% | contact |  |
| `insurance` | 点差を広げる | plus | 野手 | 7回以降にリードしている打席で contact +3・power +1 | A | 1% | contact |  |
| `charge` | バント封じの前進 | plus | 野手 | 一塁か三塁を守っているとき、相手の送りバントの成功率 −0.06・バント安打の率 −0.03 | D | 1% | fielding |  |

### 走者・守備・捕手（新規）

| id | 本作の名前 | 種類 | 野手/投手 | 効果 | 新しい仕組み | 架空 | 練習 | 代わりにしたもの |
|---|---|---|---|---|---|---|---|---|
| `homeJump` | 三塁からの好スタート | plus | 野手 | 三塁走者のとき、外野への凡打でかえれる確率（犠飛）×1.3、二塁から安打で本塁を狙う確率 +0.06 | H | 5% | speed |  |
| `laserArm` | 矢のような返球 | plus | 野手 | 外野を守っているとき、相手走者が次の塁を狙う確率 −0.04、狙ったときのアウト率 +0.05 | H | 4% | arm |  |
| `plateGuard` | 体を張る捕手 | plus | 野手 | 捕手で出ているとき、本塁を狙った走者のアウト率 +0.06 | H | 3% | fielding |  |
| `glove` | 堅実な守り | plus | 野手 | 守っているとき、チームの守備（L.def）+2 | J | 3% | fielding |  |
| `pest` | 塁上のうるさ型 | plus | 野手 | 一塁走者でいるあいだ、相手投手 pitcher −1.5 | N | 2% | speed |  |
| `lowBlock` | 低めを怖がらせない | plus | 野手 | 捕手で出ているとき、三塁に走者がいる場面で自チームの投手 pitcher +1.5 | Q | 1% | fielding | 暴投・捕逸がないので、三塁走者がいるときの投手の補正で代わり |
| `framing` | 捕球の見せ方 | plus | 野手 | 捕手で出ているとき、自チームの投手 bbMul ×0.95・kMul ×1.02 | Q | 1% | fielding |  |
| `framingPlus` | 捕球の芸術 | super(framing) | 野手 | 捕手で出ているとき、自チームの投手 bbMul ×0.9・kMul ×1.04（framing と置きかわる） | Q | 1% | fielding |  |
| `rushDefense` | 守りを焦らせる | plus | 野手 | 二塁か三塁の走者でいるあいだ、相手の失策の確率 ×1.3 | N | 1% | speed |  |
| `catcherLead` | 配球の組み立て | grade | 野手 | 捕手で出ているとき、段階1つにつき自チームの投手 pitcher +0.8 | Q | 13% | fielding・mental |  |

### 野手・投手の両方（新規）

| id | 本作の名前 | 種類 | 野手/投手 | 効果 | 新しい仕組み | 架空 | 練習 | 代わりにしたもの |
|---|---|---|---|---|---|---|---|---|
| `summer` | 暑さに強い | plus | 両方 | 7〜8月の試合で 野手 contact +2・power +1／投手 pitcher +3 | K | 2% | stamina | 季節がないので、7〜8月の試合で代わり |
| `spring` | 開幕ダッシュ | plus | 両方 | 4〜5月の試合で 野手 contact +2・power +1／投手 pitcher +3 | K | 2% | mental | 季節がないので、4〜5月の試合で代わり |
| `presence` | 場の空気を変える | plus | 両方 | 野手：次の打者がこの選手のとき、いまの打者 contact +1.5（勝負を避けにくい）／投手：相手打者の得点圏の特殊能力（clutch・showman・basesFull など）の効果を半分にする | O | 1% | mental |  |
| `bigStage` | 大舞台の強さ | plus | 両方 | ポストシーズンの試合で 野手 contact +3・power +2／投手 pitcher +4 | P | 1% | mental | 国際大会がないので、ポストシーズンで代わり |
| `autumn` | 終盤戦の追い込み | plus | 両方 | 9〜10月の試合（ポストシーズンを除く）で 野手 contact +2・power +1／投手 pitcher +3 | K | 1% | mental | 季節がないので、9〜10月の試合で代わり |
| `rival` | 因縁の相手 | plus | 両方 | 相手の球団（選手ごとに p.rivalTeam）との試合で 野手 contact +2・power +1／投手 pitcher +3 | R | 12% | mental |  |

### 投手（新規）

| id | 本作の名前 | 種類 | 野手/投手 | 効果 | 新しい仕組み | 架空 | 練習 | 代わりにしたもの |
|---|---|---|---|---|---|---|---|---|
| `longPower` | 長い回も同じ球 | plus | 投手 | この試合で対戦した打者が15人以上のとき、直球の勝負球で pitcher +2 |  | 33% | stamina・velocity | 球速の変化がないので、後半の直球の補正で代わり |
| `hiddenArm` | 出どころが見えない | plus | 投手 | その打者との試合で最初の対戦なら kMul ×1.04 | C | 31% | velocity |  |
| `hanger` | 甘く入る | minus | 投手 | 勝負球が変化球のとき hrMul ×1.1 |  | 27% | control |  |
| `makeWait` | 打者を待たせる | plus | 投手 | 勝負球が変化球のとき hitMul ×0.98 |  | 20% | control |  |
| `missBarrel` | 芯を外す | plus | 投手 | 走者がいるとき hrMul ×0.88 |  | 19% | velocity |  |
| `brushBack` | 胸元の強気 | plus | 投手 | 内角の勝負球で pitcher +2 | F | 17% | control・mental |  |
| `changeLook` | 目先を変える | plus | 投手 | 前の打者への勝負球と球種が違うとき kMul ×1.04 | S | 14% | breaking |  |
| `sameSideRun` | 同じ側への食い込み | plus | 投手 | 投手と打者の左右が同じで、勝負球が直球のとき hitMul ×0.97 |  | 13% | velocity |  |
| `longRelief` | イニングの長い救援 | plus | 投手 | 救援で2イニング目に入っても pitcher +2。自動の継投で、回をまたがせやすい | T | 12% | stamina |  |
| `popUp` | 打ち上げさせる | plus± | 投手 | hitMul ×0.98・hrMul ×1.08、併殺になる確率 ×0.7 | B | 11% | velocity |  |
| `scatter` | 的を絞らせない | plus± | 投手 | bbMul ×1.12・kMul ×1.05・hitMul ×0.99 |  | 11% | control |  |
| `grounder` | 内野で仕留める | plus± | 投手 | hrMul ×0.92・hitMul ×1.01、併殺になる確率 ×1.3 | B | 11% | breaking |  |
| `runnerNerves` | 走者がいると乱れる | minus | 投手 | 走者がいるとき bbMul ×1.15 |  | 9% | mental |  |
| `quickReady` | すぐ肩ができる | plus | 投手 | 回の途中から登板したとき、その回は pitcher +3 | T | 9% | stamina |  |
| `pFielding` | 投げた後の守り | plus | 投手 | hitMul ×0.99、相手の送りバントの成功率 −0.05 | D | 9% | control |  |
| `lateMove` | 手元で動く直球 | plus | 投手 | 勝負球が直球のとき hrMul ×0.92 |  | 8% | velocity・breaking |  |
| `crossAngle` | 逆側打者への角度 | plus | 投手 | 投手と打者の左右が逆で、内角の直球のとき pitcher +3 | F | 6% | control |  |
| `getAhead` | 先手を取る投球 | plus | 投手 | bbMul ×0.92 |  | 6% | control |  |
| `meltdown` | 崩れると止まらない | minus | 投手 | その回に2点以上取られたあとは pitcher −4 | U | 5% | mental |  |
| `bigOut` | ここ一番の一球 | plus | 投手 | 2アウトで得点圏に走者がいるとき pitcher +3 | W | 5% | mental |  |
| `unshaken` | 打たれても動じない | plus± | 投手 | 失点した直後の打者に pitcher +3、それ以外の走者なしの場面で pitcher −0.5 | U | 4% | mental |  |
| `noSupport` | 援護に恵まれない | minus | 投手 | この投手が投げているあいだ、味方の打者 contact −1 | V | 4% | mental | 勝ち・負けの運がないので、味方の打撃への補正で代わり |
| `nearMiss` | あと一歩で崩れる | minus | 投手 | 先発して7回以降、まだ無失点のとき pitcher −4 | U | 4% | mental |  |
| `pacing` | 抜くところは抜く | plus± | 投手 | 走者なし pitcher −1.5、得点圏 pitcher +2、交代の目安（打者数）+2 | T | 4% | stamina |  |
| `runnersOK` | 走者を背負うと締まる | plus | 投手 | 走者がいるとき bbMul ×0.88、盗塁を試みられる率 ×0.9 |  | 3% | control |  |
| `fallBehind` | カウントを悪くする | minus | 投手 | bbMul ×1.08・hitMul ×1.01 |  | 3% | control |  |
| `stopper` | 途中からの封じ込め | plus | 投手 | 走者がいる場面で登板したとき、最初の打者に pitcher +4 | T | 2% | mental |  |
| `callSupport` | 援護を呼ぶ | plus | 投手 | この投手が投げているあいだ、味方の打者 contact +1 | V | 2% | mental | 勝ち・負けの運がないので、味方の打撃への補正で代わり |
| `lightBall` | 飛ばされやすい直球 | minus | 投手 | 勝負球が直球のとき hrMul ×1.12 |  | 1% | velocity |  |
| `noLetUp` | 大量リードでも緩まない | plus | 投手 | 4点以上リードしているとき pitcher +3 | W | 1% | mental |  |
| `fastStart` | 初回から全開 | plus | 投手 | 先発した試合の1回 pitcher +4 |  | 1% | mental |  |
| `gyro` | 浮き上がる直球 | super(rise) | 投手 | 勝負球が直球のとき kMul ×1.06・hrMul ×0.95 |  | 1% | velocity |  |

### 作戦の傾向：野手（新規）

| id | 本作の名前 | 種類 | 野手/投手 | 効果 | 新しい仕組み | 架空 | 練習 | 代わりにしたもの |
|---|---|---|---|---|---|---|---|---|
| `tFreeSwing` | 早打ち | tendency | 野手 | 自動の作戦で、この打者の打席はエンドランを選ぶ率 ×1.5・バント ×0.5。打ち方は「積極的に」の半分の補正（三振・四球がともに減る） | X | 24% | contact |  |
| `tRunHard` | 次の塁へ攻める | tendency | 野手 | 走者のとき、次の塁を狙う確率 +0.05（狙ったときのアウト率 +0.03） | H | 20% | speed |  |
| `tForward` | 前がかりの守り | tendency | 野手 | 守っているとき、チームの守備（L.def）+1・失策の確率 ×1.15 | J | 16% | fielding |  |
| `tGreenLight` | 走れの合図 | tendency | 野手 | 盗塁を試みる率 ×1.5（成功率は変えない） |  | 13% | speed |  |
| `tWaitOut` | じっくり待つ | tendency | 野手 | 打ち方は「じっくり」の半分の補正（四球が増えるが追い込まれやすい）。この打者の打席では走者が盗塁を試みる率 ×1.2 | X | 12% | mental |  |
| `tFullSwing` | フルスイング | tendency | 野手 | 自動の作戦で強振：power +3・contact −3。バントを選ぶ率 ×0.5 | X | 11% | power |  |
| `tSafeRun` | 確実な時だけ走る | tendency | 野手 | 盗塁を試みる率 ×0.6・成功率 +0.04 |  | 10% | speed |  |
| `tConnector` | つなぎ役 | tendency | 野手 | 自動の作戦で、この打者の打席はバントを選ぶ率 ×1.5 | X | 8% | contact |  |
| `tShortSwing` | 当てにいく | tendency | 野手 | 自動の作戦でミート打ち：contact +3・power −3。エンドランを選ぶ率 ×1.3 | X | 8% | contact |  |
| `tBenchBat` | ベンチの切り札 | tendency | 野手 | 自動の起用で、代打に選ばれやすい（代打の候補の評価 ×1.3）。先発に入る評価 ×0.95 | Y | 6% | mental |  |
| `tLateLegs` | 終盤の足 | tendency | 野手 | 自動の起用で、終盤の代走に選ばれやすい | Y | 5% | speed |  |
| `tLateGlove` | 終盤の守り | tendency | 野手 | 自動の起用で、終盤にリードしている試合の守備固めに選ばれやすい | Y | 3% | fielding |  |
| `tStreaky` | 波が大きい | tendency | 両方 | 調子の振れ幅 ×1.5（主人公は週の調子、架空選手は試合ごとの補正 ±） | Z | 8% | mental |  |
| `tSteady` | 波が小さい | tendency | 両方 | 調子の振れ幅 ×0.6（主人公は週の調子、架空選手は試合ごとの補正 ±） | Z | 3% | mental |  |

### 作戦の傾向：投手（新規）

| id | 本作の名前 | 種類 | 野手/投手 | 効果 | 新しい仕組み | 架空 | 練習 | 代わりにしたもの |
|---|---|---|---|---|---|---|---|---|
| `tNoShake` | サインに首を振らない | tendency | 投手 | 自チームの捕手の catcherLead・framing の効果 ×1.5（捕手に配球を任せる） | Q | 51% | mental |  |
| `tByFeel` | 出来で組み立てを変える | tendency | 投手 | その試合の出来が良いと直球の割合 +0.08、悪いと変化球の割合 +0.08 | Z | 18% | control |  |
| `tFinesse` | かわす投球 | tendency | 投手 | 直球の割合 −0.1（choosePitch の fastballShare） | S | 13% | breaking |  |
| `tPower` | 力で押す | tendency | 投手 | 直球の割合 +0.1（choosePitch の fastballShare） | S | 11% | velocity |  |
| `tRhythm` | リズムのよい投球 | tendency | 投手 | 投げているあいだ、味方の守りの失策の確率 ×0.9 | J | 8% | control |  |
| `tMopUp` | 負け試合もいとわない | tendency | 投手 | 自動の継投で、負けている場面の中継ぎに選ばれやすい | T | 7% | stamina |  |
| `tCloseGame` | 僅差の継投要員 | tendency | 投手 | 自動の継投で、2点差以内の場面の中継ぎに選ばれやすい | T | 6% | mental |  |
| `tLongLeash` | 限界まで投げる | tendency | 投手 | 先発の交代の目安（打者数）+3 | T | 4% | stamina |  |
| `tSetupAce` | 勝ちパターンの一角 | tendency | 投手 | 自動の継投で、8回にリードしている場面の中継ぎに選ばれやすい | T | 4% | mental |  |
| `tWinHunger` | 白星への執念 | tendency | 投手 | 先発で5回にリードしていれば、交代の目安を超えても5回の終わりまで続投 | T | 3% | stamina |  |
| `tCloserRole` | 最後の砦 | tendency | 投手 | 自動の起用で、抑え（L.closer）に選ばれやすい | T | 3% | mental |  |
| `tLeadRole` | リードを守る役 | tendency | 投手 | 自動の継投で、リードしている場面の中継ぎに選ばれやすい（点差は問わない） | T | 3% | control |  |
| `tRubberFirst` | プレートの一塁側 | tendency | 投手 | 勝負球のコース：右打者には外角、左打者には内角が増える（割合 ±0.1） | S | 1% | control | 投球位置の仕組みがないので、コースの配分で代わり |
| `tGoDistance` | マウンドを譲らない | tendency | 投手 | 先発でリードしていて交代の目安に届いていなければ、9回も抑えに代えずに続投 | T | 1% | stamina |  |
| `tOneBatter` | 一人だけの救援 | tendency | 投手 | 自動の継投で、終盤の左打者の打席に一人だけ登板させる | T | 1% | control |  |
| `tSaveHunt` | 締めの場面で燃える | tendency | 投手 | 抑えのとき、3点差以内なら登板させやすく、4点差以上では登板させない | T | 1% | mental |  |
| `tRubberThird` | プレートの三塁側 | tendency | 投手 | 勝負球のコース：右打者には内角、左打者には外角が増える（割合 ±0.1） | S | 1% | control | 投球位置の仕組みがないので、コースの配分で代わり |
| `tSaveEnergy` | 余力を残す | tendency | 投手 | 先発の交代の目安（打者数）−2、そのかわり登板の疲れ ×0.9 | T | 1% | stamina |  |

### 既存の特殊能力をそのまま使うもの

T-004 で対応づけ済みのものはそのまま：`clutch` `vsLefty` `stealing` `running` `throwing` `durable` `recovery` `slugger` `spray` `eye` `tough` `leadoff` `legs` `whiffs` `butter` `showman` `pPinch` `vsLeftyP` `grit` `bite`（C） `rise` `quick` `punchout` `lowZone` `closeout` `pickoff` `gopher` `wild` `slowStart` `ironArm`（30種）

### 見通し

- 新しく増える特殊能力：**78 種**（打者 30・走者守備捕手 10・両方 6・投手 32。うち grade 1・super 3）
- 新しく増える作戦の傾向：**32 種**（野手 14・投手 18。調子の2つは両方）
- 既存をそのまま使う：30 種。元データ166種 → 本作 140 種（同じ名前の野手・投手を1つにまとめ、球団キラー10種を1つにまとめたため）

#### 新しい仕組みが要るもの（実装カードに分けるため）

**打者**

- A：game.js の applyBatterSkills を呼ぶところで sit に inning・点差（lead）・outs・満塁・裏かどうか を足す（`walkoff`・`basesFull`・`tieBreaker`・`lastDitch`・`insurance`）
- B：game.js 362行目付近の併殺の判定（P.doublePlay）と凡打の進塁（P.advanceOnOut）に、打者・投手の倍率を掛ける（`rollover`・`moveRunner`・`liner`・`popUp`・`grounder`）
- C：game.js で試合中の打者ごとの記録（安打・本塁打・その投手との対戦の有無）を sit に渡す（`hotStreak`・`firstLook`・`hrChain`・`hiddenArm`）
- D：game.js 275行目付近のバントの判定（T.bunt・T.buntHit）に、打者・守備側（一塁手・三塁手・投手）の補正を足す（`buntSure`・`buntMaster`・`charge`・`pFielding`）
- E：skills.js の injuryMul に掛ける（主人公の週のケガの判定）（`allOut`）
- F：sit に勝負球のコース（pitch.loc）を足す。投手側は applyPitcherSkills にも同じく渡す（`crowdPlate`・`pullPower`・`insideZone`・`outsideZone`・`brushBack`・`crossAngle`）
- G：game.js の安打の内訳（単打・二塁打・三塁打）を決めるところに二塁打の倍率を足す（`gapHitter`）
- I：sit に本拠地の試合かどうかを足す（`homeCrowd`）
- K：season.js から試合の月（calendar の月）を game.js に渡し、sit に入れる（`summer`・`spring`・`autumn`）
- L：sit に打順（ctx.order と同じ）を足す（`lowerOrder`）
- M：sit に代打で出た打席かどうかを足す（game.js 148行目付近の代打の入れ替え）（`pinchHit`）
- O：game.js で次の打者を見る／applyBatterSkills の得点圏の補正に投手の倍率を掛ける（`presence`）
- P：season.js の playPostseason から game.js に「ポストシーズン」を渡し、sit に入れる（`bigStage`）
- R：選手に相手の球団（p.rivalTeam）を持たせ、sit に相手の球団を足す。架空選手はランダムに決める（`rival`）

**走者守備捕手**

- H：game.js の進塁の判定（runningAdjust・P.sacFly）に、走者と守っている外野手・捕手の補正を足す（`homeJump`・`laserArm`・`plateGuard`・`tRunHard`）
- J：lineup.js / game.js のチームの守備（L.def）と失策（errorMul）に、守っている選手・投げている投手の補正を足す（`glove`・`tForward`・`tRhythm`）
- N：game.js で塁上の走者の特殊能力を見て、投手の補正（mod.pitcher）や失策の確率に足す（`pest`・`rushDefense`）
- Q：applyPitcherSkills に守っている捕手（と三塁走者の有無）を渡し、捕手の特殊能力で投手の補正を足す（`lowBlock`・`framing`・`framingPlus`・`catcherLead`・`tNoShake`）

**投手**

- S：atbat.js の choosePitch（fastballShare・コースの選び方）に投手の補正を足す。前の打者への球種を覚えておく（`changeLook`・`tFinesse`・`tPower`・`tRubberFirst`・`tRubberThird`）
- T：game.js の継投（130行目付近・抑えの起用）に、投手の作戦の傾向・救援の場面（回の途中・走者あり・2イニング目）を入れる（`longRelief`・`quickReady`・`pacing`・`stopper`・`tMopUp`・`tCloseGame`・`tLongLeash`・`tSetupAce`・`tWinHunger`・`tCloserRole`・`tLeadRole`・`tGoDistance`・`tOneBatter`・`tSaveHunt`・`tSaveEnergy`）
- U：game.js で投手ごとに「この回の失点」「直前の打者の失点」「この試合の失点」を数えて sit に渡す（`meltdown`・`unshaken`・`nearMiss`）
- V：applyBatterSkills を呼ぶとき、相手（守備側）の投手ではなく自チームの投げている投手を見る（`noSupport`・`callSupport`）
- W：applyPitcherSkills の sit に点差（lead）とアウト数を足す（`bigOut`・`noLetUp`）

**作戦の傾向**

- X：game.js に「自動の作戦」（監督がバント・エンドラン・打ち方を選ぶ仕組み）を新しく作り、打者の傾向で選ぶ率を変える。いまは主人公の指示のときしか作戦がない（`tFreeSwing`・`tWaitOut`・`tFullSwing`・`tConnector`・`tShortSwing`）
- Y：season.js / lineup.js に、架空のチームの代打・代走・守備固めの自動の起用を新しく作る（いまは主人公の代打だけ）（`tBenchBat`・`tLateLegs`・`tLateGlove`）
- Z：主人公の調子（hero/week.js）の振れ幅に掛ける。架空選手は試合ごとの小さな調子の補正を新しく作る（`tStreaky`・`tSteady`・`tByFeel`）

仕組みを足さずに書けるもの（apply〜Skills に1行足すだけ）：`foulAway`・`fastContact`・`smallPower`・`swingAll`・`fastPower`・`breakPower`・`breakContact`・`longPower`・`hanger`・`makeWait`・`missBarrel`・`sameSideRun`・`scatter`・`runnerNerves`・`lateMove`・`getAhead`・`runnersOK`・`fallBehind`・`lightBall`・`fastStart`・`gyro`・`tGreenLight`・`tSafeRun`

## 完了報告（Antigravity が書く）
- 変えたファイル：`docs/tasks/T-005-skills-plan.md`（案）、`data/private/skill-map-draft.md`（元の名前→id 166種。Git に入れない）。src/・tests/・css/ は変えていない
- 確かめたこと：
  - skill-map-draft.md は166行すべてに id がある（表示だけ・効果なし：0）。案の新規 78種＋作戦の傾向 32種＋既存 30種＝140種
  - 案の部分を元の特殊能力名166種・12球団名で検索：球団名 0件。元の名前と同じ文字列は「三振」「四球」「盗塁」「併殺」だけ（説明文の一般的な野球の言葉として。名前には使っていない）
  - `git status` に data/private/ は出ない。`npm test` 172件成功 / 0件失敗
  - 375px：画面は変えていないので対象外
- 確認したいこと：
  1. 既存の名前のうち「奪三振」「打たれ強さ」「クイック」「鉄腕」は元データの名前と同じ（このカードの範囲外なので触っていない）。名前を変えるか
  2. 作戦の傾向に、打ち方の補正（`tFreeSwing`・`tWaitOut`・`tFullSwing`・`tShortSwing`。三振と四球、ミートとパワーの入れかえ）を入れた。「打席の結果を直接強くしない」に合うか（得も損もある形にはした）
  3. 作戦の傾向を主人公がどう身につけるか（案では練習のきっかけにしたが、監督との面談などで選ぶ形もありうる）
  4. プラマイ型（元データで得も損もあるもの）を本作の kind でどう持つか（案では plus として、説明に損も書く `plus±`）
  5. 金特の満塁（1名）は T-004 のとおり `showman`（得点圏の上位型）のまま。満塁だけの上位型（`basesFull` の上）を別に作るか
  6. 捕手の特殊能力（`catcherLead`・`framing` など）を主人公が捕手以外でも覚えられるか（案では捕手で出たときだけ効く）
  7. 「架空」の確率は実在データでの割合をそのまま目安にした。新しい特殊能力が増えると1人あたりの数が大きく増えるので、全体の上限か一律の縮小が要りそう

## 確認（Claude が書く）
- 2026-12-05 案を確認。名前はオリジナルで元の名前のまねになっていない。効果の大きさも既存と同じくらいで、方針どおり
- 確認したいことへの回答：1（奪三振・打たれ強さ・クイック・鉄腕）は一般的な野球の言葉なのでそのまま。2（作戦の傾向の打ち方の補正）は得と損の入れかえなのでよい。4（plus±）・5（showman のまま）・6（捕手で出たときだけ）は案のまま
- 3 → 主人公の作戦の傾向は **自分で選ぶ**（監督との面談などで、あとから変えられる）。7 → 架空選手の持つ数は **実在選手と同じくらい** にして、バランスはシミュレーションで合わせ直す（どちらも 2026-12-05 ユーザー決定）
- 状態：確認済み
