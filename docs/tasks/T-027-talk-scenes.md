# T-027 会話の吹き出しと場面の挿絵（土台と、今あるできごとへの差し込み）

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V3（一括実行 `docs/tasks/BATCH-visual3.md`）
- 担当：Antigravity

## やること
1. **部品**（`src/ui/scene.js` など）
   - `sceneView({ sceneId, variant, time, teamId, people, pose })`：`sceneSvg`（16:9 の背景）の上に、人物を左・中央・右に重ねる。人物は顔（`avatar`・`personFace`）か、主人公のポーズ（`poseSvg(poseId, { look, color, ink, letter, number })`）。背景は人物を描かないので重ねる前提
   - `talk({ face, name, lines })`：顔アイコンと名前つきの吹き出し。複数の行は「次へ」で順に出す（fast なら全部いっぺん）
   - 時間帯 `time`：試合の週の夜は night、オフ・休日は day など、暦（`src/core/calendar.js`）から決める小さな関数
2. **今あるできごとに挿絵と会話をつける**（文章は今のものを吹き出しに移すだけでよい。新しい台詞は1〜2行まで）
   - 入団（作ってすぐのホーム・ドラフトのできごと）：`draft` ＋ 主人公 `draftPress`
   - 監督との面談・監督の迷うできごと：`managerRoom` ＋ 監督の顔
   - 契約更改：`officeRoom` ＋ 交渉の相手（T-029 で社長に替わる。今はいまの相手）
   - 暮らし（住まい）：寮は `dorm`、ほかは `house`（家の段階で variant があれば。なければ時間帯だけ変える）
   - 治療院・ケガ：`clinic`、ケガをした週の主人公は `down`
   - 二軍に落ちた週：`farmField`
   - 自主トレ（行き先）：南の島・海外なら `tropicalField`、ジムなら `modernGym`
   - 遊ぶ：`themePark` か `onsen`（シードで）
   - 競馬・競艇：`raceTrack`（`horse`／`boat`）
   - 野球教室：`baseballClinic`
   - CM のできごと：`cmStudio`
   - 週刊誌・スキャンダル：`tabloidCover`
   - 交際・プロポーズ・結婚：`proposal`、`chapel`（式の規模で plain／normal／gorgeous）＋ 主人公 `wedding`
   - 子ども：`nursery`
   - オールスター：`allStar`
   - 覚醒：主人公 `awaken`
   - 引退：`retireCeremony`（野手 batter／投手 pitcher）＋ 主人公 `retire`
3. 挿絵を出すのは「できごとの画面・ダイアログ・週のまとめのそのできごとの行」。同じ週に何枚も出さない（いちばん大きいできごと1枚）

## 参考にするところ
- `docs/tasks/BATCH-visual3.md`、`src/ui/svg/API.md`（3. ポーズ、4. シーン）
- できごとの画面：`src/ui/screens/`（home.js の winterDialog・campDialog、dilemma.js、meeting.js、contract.js、family.js、money.js、retire.js、week.js の週のまとめ `newsFace` 304行付近）

## 守ること
- 計算は変えない（`npm run sim` が変わらない）。画面の流れも変えない

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（`sceneView`・`talk` が文字列／要素を作れる・id の重複なし・SVG に球団名が入らない、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：`src/ui/scene.js`（新規）、`src/ui/screens/{create,home,meeting,contract,family,dilemma,money,retire,week}.js`、`css/style.css`、`index.html`、`tests/scene.test.js`（新規）、`tests/all.js`、`docs/tasks/T-027-talk-scenes.md`
- 確かめたこと：`npm test`（277件成功 / 0件失敗、modulepreload 最新・`tests/scene.test.js` 6件含む）、`npm run sim`（300シーズン：打率.239・得点/試合3.775・チーム盗塁67.682 で変更前と完全一致）、全変更画面の Node 構文・import 確認（`src/core/`・`src/ui/svg/*.js`・仕様書・計画書は無変更）
- 自分で決めたこと：`pickWeekScene` による週のまとめ挿絵1枚選出の優先順位（ケガ→出産→オールスター→二軍落ち→スキャンダル→恋愛→家族→監督/コーチ→メディア→契約更改→ウインター→行動）、`play`（`themePark`/`onsen`）と `gamble`（`horse`/`boat`）のシード決定（`G.seed`＋年・週からローカル `Rng`）、`talk` の複数行表示をページ送り式にし `fast` で一括表示、`create.js` のドラフト挿絵は球団名が出る行と同時にフェードイン、入団直後ホーム歓迎カード（`G.L.year===1 && G.week===0`）の閉じる状態は `app.S.welcomeDismissed` で保持
- 確認したいこと：375px：未確認（実機・ブラウザでの375px表示と各イベント画面のレイアウト確認をお願いします）。一括：続ける

## 確認（Claude が書く）
- 2026-12-05 Claude：375px で週のまとめの挿絵（交際相手との場面）と会話の吹き出しを確認。問題なし
