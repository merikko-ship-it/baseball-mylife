# T-042 フェーズ3（趣味・職人の工房・研究所）の配線

- 状態：依頼中
- 計画の項目：お出かけ企画のフェーズ3（`docs/brainstorm/plan-outing.md`）
- 担当：Antigravity

## 背景（2026-12-07）
ユーザーが Gemini と作ったフェーズ3のコードとデータが `docs/tasks/T-042/` にある。**中身は変えずに置き**、今のゲームにつなぐ部分だけを書く。
- `A-config-lifeSystems.js` → `src/core/config.js` のトップレベルに `lifeSystems` として追加（`expGrowth:` の近く）。工房「所沢スパイク工房」だけは Claude が「駿河スパイク工房」（prefId `shizuoka`）に直した。理由：埼玉には球団がなく、所沢は実在球団を連想させる
- `B-hobbyCraftLab-core.js` → `src/core/hero/hobbyCraftLab.js`（新規）
- `C-hobbyCraftLab-ui.js` → `src/ui/screens/hobbyCraftLab.js`（新規）
- `D-style.css` → `css/style.css` の末尾に追記

B〜D の中に「saitama」「所沢」があれば、A に合わせて「shizuoka」「駿河」に直す（ここだけは中身を変えてよい）。

### 添付B を読んで分かった注意（Claude、2026-12-07）
- **`./outing.js` がまだない**：B は `src/core/hero/outing.js` の `getPrefConfig(prefId, cfg)`・`getTownState(hero, prefId)` を import している。お出かけ本体はまだないので、**最小の `src/core/hero/outing.js` を新しく作る**
  - `getTownState(hero, prefId)` → `hero.life.towns?.[prefId] || { lv: 0 }` を返す（なじみ度はまだ上がらないので、今は投資でだけ支部が開く）
  - `getPrefConfig(prefId, cfg)` → `{ id, labSkills }` を返す。labSkills は下の表（新しい極意特能 `heroOnly` から、各街2つ）。表は outing.js の中に定数で置く
    | 街 | prefId | labSkills |
    |---|---|---|
    | 札幌 | hokkaido | ironSoul, iceHeart |
    | 仙台 | miyagi | hawkEye, pinpointMachine |
    | 新潟 | niigata | unyieldingBat, ironBody |
    | 東京 | tokyo | grandStar, legendWalkoff |
    | 横浜 | kanagawa | bulletLiner, doublePlayTrap |
    | 静岡 | shizuoka | sonicLegs, razorBreak |
    | 名古屋 | aichi | gapSlicer, noHomerWall |
    | 大阪 | osaka | pulledThunder, monsterHeavy |
    | 神戸 | hyogo | fastballCrusher, laserCanon |
    | 松山 | ehime | curveMaster, leftySeal |
    | 福岡 | fukuoka | hitArtist, leftyHunter |
    | 沖縄 | okinawa | fieldWizard, ironSoul |
  - 上の「やること 1」の `cityPrefId` も outing.js に置いてよい
- **乱数の渡し方が違う**：B は `rng()` と関数として呼ぶが、このゲームの Rng（`src/core/rng.js`）はオブジェクトで `rng.next()`。B を呼ぶときは必ず `() => rng.next()` を渡す（migrate では `const r = Rng.fromSeed(\`p3-${o.heroId}\`); ensurePhase3(hero, CONFIG, () => r.next())`）
- **`getCraftGearBonus` の戻り値は `{ abBonus: { contact, power, ... }, expMul }`**。やること 3・6 では `gb.abBonus.contact` のように読む
- **`advanceLabMission` が読むキーは `hits`（野手）と `so`（投手）**。やること 5 の weekStats は `{ hits: 合計h, hr: 合計hr, so: 合計so, wins: 合計w }` で作る（野手の `so` は三振なので、野手のときは so を入れない）
- **「1週消費」の行動**（`playHobby`・`gatherCraftMaterial` の活動・`enterHobbyTournament`）：週の行動にはまだ組み込まない。画面から使えるのは **1週に1回まで**（`life.p3ActWeek` に `G.week` と年を入れて判定。使ったらボタンを押せなくし「今週はもう出かけた」と出す）。道具の購入・寄付・投資・ラボの研究は回数の制限なし
- 添付C も同じ `outing.js` を import し、`getPrefConfig(prefId, cfg).name`（街の表示名：札幌・仙台…）を使う。**getPrefConfig は `{ id, name, labSkills }` を返す**こと
- **全国大会の時期**：C は `week` を 1〜52 の週として `tournamentWeeks: [40..44]` と比べるが、このゲームの `G.week` は 0 から始まり、1年は `weeksPerYear(CONFIG)` 週（約41）。ホストから渡す `week` は「その年の最後の5週が 40〜44 になる」ように直す：`week: 44 - (weeksPerYear(CONFIG) - 1 - G.week)`（`weeksPerYear` は config.js から import）。`enterHobbyTournament` 自体は時期を見ないので、画面のボタンの出し分けだけで時期を決める
- 「変化球研究（150万 / 1週・天井あり）」の「1週」は表示だけ。1週1回の制限には入れない
- `life.trophyShelf` は既存のコードでは使っていない（ぶつからない）。「万能のかけら」の文言はそのままでよい

## やること
1. **街のID**：B（`hobbyCraftLab.js`）に、街の名前から県のIDへの対応表と `cityPrefId(teamId, cfg)` を足す
   - 札幌→hokkaido・仙台→miyagi・新潟→niigata・東京→tokyo・横浜→kanagawa・静岡→shizuoka・名古屋→aichi・大阪→osaka・神戸→hyogo・松山→ehime・福岡→fukuoka・沖縄→okinawa（config の `teams[].city`）
   - `homePrefId` と `prefId`（今いる街）は、どちらも主人公の球団の city から決める。「その週にいる街」のルールはまだ決まっていないので、今は本拠地で固定
2. **セーブ互換**：`src/core/save.js` の `migrate()`、「ensureLife(o.L.players[o.heroId])」の行（50行目あたり）の直後に
   `if (o.L.players && o.L.players[o.heroId]) ensurePhase3(o.L.players[o.heroId], CONFIG, Rng.fromSeed(\`p3-${o.heroId}\`));`
   - ゲーム本体の rng（`o.rng`）は使わない。`ensurePhase3` は何度呼んでも結果が同じであること
   - 新しく始めるときも同じように呼ぶ（主人公を作って `ensureLife` を呼んでいるところ）
   - B のセーブのキーが `life.gear`（既存の特注の道具・`src/core/hero/life.js` の `gearBonus`）とぶつかっていないか確かめる。ぶつかるなら呼ぶ側で名前を変え、完了報告に書く
3. **経験点の倍率**：`src/core/hero/upgrade.js` の `addExp()`（`const v = Math.round((delta[k] || 0) * totalMul)` の行）
   - 能力の種類ごとに `getLabAnalysisMul(hero, k, cfg)` を掛ける（戻り値が「1.35」の形か「0.35」の形かを B で確かめ、倍率に直して掛ける）
   - 工房の道具の `getCraftGearBonus(hero, cfg).expMul` があれば `×(1+expMul)`
   - `addExp` は cfg を受け取らないので、`addExp(hero, delta, mul, cfg = CONFIG)` と引数を足す。B が upgrade.js を import していて循環になるなら、呼ぶ側（`src/core/hero/week.js` の `grantExp`）で倍率を掛ける
4. **週の経過**：`src/core/hero/week.js` の `finishHeroWeek()`、「if (life.childGiftBuffWeeks > 0) life.childGiftBuffWeeks--;」（324行目あたり）の直後に `tickPhase3Week(p);`
5. **試合の結果 → 研究所のミッション**：`src/core/career.js` の `finishWeek()`、「const rep = finishHeroWeek(p, rng, ws.rep, ws.gamesPlayed, cfg);」（588行目あたり）の直後に `advanceLabMission(p, weekStats, cfg);`
   - `weekStats` は `ws.perf`（`{ active, farm, ex, post, allStar, intl }`）の active＋post＋intl を合計して作る
   - 野手の行（`src/core/league/stats.js` の blankBatting）：g, pa, ab, h, d, t, hr, rbi, bb, so, sb, cs, r, e
   - 投手の行（blankPitching）：g, gs, w, l, sv, hld, out, er, r, h, bb, so, hr
   - `advanceLabMission` が読むキー名を B で確かめ、違えばここで対応させる（例：hits←h, strikeouts←so, wins←w）。野手と投手は `p.role` で分ける
6. **工房の道具の能力補正**（主人公が試合に出たときだけ。**`p.ab` には足さない**。足すと上限・強化費用・衰えが狂う）
   - `src/core/league/game.js` 297〜308行目あたり（架空選手の調子補正 `if (!bt.hero) { const batForm = formOf(bt) ... }` と `if (!c.hero && pitForm)`）の直後に足す
     - 打者：`if (bt.hero)` のとき `getCraftGearBonus(bt, CONFIG)` の contact・power・speed を `mod.contact`・`mod.power`・`mod.speed` に足す（`if (mod === NO_MOD) mod = newMod();` を忘れない）
     - 投手：`if (c.hero)` のとき (control＋velocity)/2 を `mod.pitcher` に足す
   - 守備：`src/core/league/lineup.js` の `effectiveFielding(p, pos, cfg)`（9行目）で、`p.hero` なら fielding を足す
7. **衰え・ケガ（antiAgingYear）**
   - 衰え：`week.js` の `heroYearEnd()`、「d *= lifeDeclineMul(p, cfg);」（383行目あたり）の直後に、アンチエイジングがその年に有効なら d を減らす（年の比べ方は B を見る）。`heroYearEnd` は年を受け取らないので、必要なら career.js の呼び出し元から `L.year` を渡す
   - ケガ：`finishHeroWeek()` のケガの確率（314行目あたり、`* itemInjuryMul(p, cfg)` の後ろ）に、アンチエイジングのケガ倍率を掛ける。A・B にケガ倍率がなければ衰えだけにして報告
8. **画面の導線**（`outing.js` はまだないので、ホームから入る）
   - 新規 `src/ui/screens/hobbyCraftLabHost.js`：`src/ui/screens/upgradeHost.js` と同じ作り
     - `export function phase3Screen(app, params)`。画面の状態は `app.S.p3Ui = { tab, toast }`
     - `renderPhase3Screen({ hero, prefId, homePrefId, week: G.week, year: L.year, cfg: CONFIG, tab, toast })` の HTML を div に入れ、click を1か所でまとめて受ける（`ev.target.closest('[data-p3-…]')`）
     - `data-p3-tab`・`data-p3-close`（`app.go(params.back || "home")`）・`data-p3-hobby-play`・`-hobby-buy`・`-hobby-tourney`・`-mat-act`・`-craft-make`・`-craft-rescue`・`-lab-invest`・`-lab-analysis`・`-lab-mission`・`-lab-unlock`・`-lab-break` を、B の関数にそれぞれつなぐ（値の形は C の属性を見る）
     - 乱数が要る関数（`enterHobbyTournament`・`craftOrUpgradeGear`・`execLabSpecial`）には `G.rng` を渡す
     - 実行したら結果を toast に入れ、upgradeHost.js と同じ呼び方でセーブして `app.refresh()`
   - `src/ui/app.js`：`phase3Screen` を import し、SCREENS に `phase3: phase3Screen` を登録
   - `src/ui/screens/home.js`：能力の欄の `upgrade-row`（💪 能力強化・🎒 持ち物のボタンの並び）の近くに「🎣 趣味・工房・研究所」ボタン → `app.go("phase3", { back: "home" })`。375px で1行に収まらなければ別の行にする
9. **テスト**：`tests/phase3.test.js` を足して `tests/all.js` に登録
   - `ensurePhase3` を2回呼んでも同じ
   - migrate がゲーム本体の rng を消費しない
   - `addExp` に研究所の倍率が掛かる
   - 工房の補正で `p.ab` が変わらない
   - `advanceLabMission` が `ws.perf` から作った weekStats で進む

## 参考にするところ
- 画面の作りの手本：`src/ui/screens/upgradeHost.js`・`src/ui/screens/upgrade.js`
- 経験点：`src/core/hero/upgrade.js`（`addExp`）・`src/core/hero/week.js` 末尾の「経験点（フェーズ1）」の節
- 企画：`docs/brainstorm/plan-outing.md`（読むのは趣味・工房・研究所の節だけでよい）

## 守ること
- `src/ui/svg/*.js` は読まない・変えない
- UI に「スロット」「虹」を書かない（tests/fx.test.js）。実在の企業名・ブランド名・地名を使った実在の施設名を使わない
- `expGrowth` の数値は変えない
- 画面を変えたら 375px 幅で収まること。`node scripts/preload.js` を実行して modulepreload を更新する
- `docs/tasks/T-042/` の添付ファイルは消さない

## 完成の条件（確かめ方）
- [ ] `npm test` がすべて通る（上の phase3 のテストを含む）
- [ ] `npm run sim`：リーグ打率 .235〜.255・1試合の得点 3.7〜4.3・チーム盗塁 45〜75
- [ ] `npm run growth`：成長の目安（早熟25歳前後・普通27歳前後・晩成28〜30歳で上限近く）が大きく変わらない。前後の数字を報告
- [ ] `npm run check`・`npm run career` が落ちない
- [ ] 375px で、ホームのボタンとフェーズ3の画面がはみ出さない

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
- 確かめたこと：
- 確認したいこと：

## 確認（Claude が書く）
