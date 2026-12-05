# T-031 秘境の特訓と「伝説の練習ノート」

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V3（一括実行 `docs/tasks/BATCH-visual3.md`）
- 担当：Antigravity

## やること（`spec-phase2.md` 2f「秘境の特訓」）
1. **起きる**：オフの週に、年に1回まで、確率（叩き台 1年あたり 25%）で、山奥で暮らす謎の元名選手（`personFace('oldMaster', { variant: 'hanten' })`）が現れ、地獄の特訓に誘う。受けるか断るかを選ぶ（`mountainCamp` の挿絵と会話）
2. **博打**：
   - 成功率 30%（伝説の練習ノートを持っていれば 95%。使うとなくなる。持っていれば使うかどうか選べる）
   - 成功：能力のどれか1つ（主人公の役割の能力から、伸びしろが残っているもの優先）が +8〜15（伸びしろの上限は超えてよいが、能力の最大値は超えない）、または特殊能力を1つ覚える（上位型・金特級も候補。叩き台 能力 60%／特殊能力 40%）
   - 失敗：ケガ（3〜6週）か、能力のどれかが −3〜5（叩き台 半々）
   - 挿絵は `mountainCamp` の `success`／`fail`
   - **結果の見せ方だけスロット風のリールを残す**（ふだんの練習でなくした演出を、ここだけ使う。2026-12-05 の決定。リールは2〜3秒、タップで止まる。fast なら結果だけ）
3. **伝説の練習ノート**（`itemSvg('legendNote')`）：持てるのは1冊まで。手に入るのは「先輩の最後の教え」（先輩の引退・指導のできごと）と「ウインターリーグで大活躍」（今の大活躍の判定）のとき。暮らし・持ち物のところに表示
4. 数字は `CONFIG.mountainCamp` に。ログ・新聞の見出しにも

## 守ること
- 既存のゲームの「博士の手術」に似せない：医者・手術・薬は出さない。特訓の場面と元名選手の会話で見せる
- 成長のバランス：`scripts/sim-growth.js` で、特訓を毎回受ける遊び方で完成年齢が大きく早まらないこと（目安：普通型で1歳以上早まるなら確率か上がり幅を下げる）。数字を完了報告に

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（年1回まで・成功率・ノートで95%と消費・成功と失敗の中身・能力の最大値を超えない・古いセーブ、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（確かめられなければ「375px：未確認」）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - 新規：`src/core/hero/mountainCamp.js`、`src/ui/screens/mountainCamp.js`、`tests/mountainCamp.test.js`
  - 更新：`src/core/config.js`、`src/core/look.js`、`src/core/hero/life.js`、`src/core/hero/events.js`、`src/core/newspaper.js`、`src/core/career.js`、`src/core/batch.js`、`src/ui/people.js`、`src/ui/format.js`、`src/ui/scene.js`、`src/ui/screens/home.js`、`src/ui/screens/week.js`、`src/ui/screens/batch.js`、`src/ui/screens/money.js`、`css/style.css`、`index.html`、`scripts/sim-growth.js`、`tests/all.js`、`docs/tasks/T-031-mountain-camp.md`
- 確かめたこと：
  - `npm test`：304件成功 / 0件失敗（`mountainCamp.test.js` 9テスト追加、`index.html` の `modulepreload` 最新化を含む）
  - `npm run sim`（300シーズン）：打率 .239・出塁 .298・長打 .384・得点/試合 3.78・本塁打/球団 149・盗塁/球団 68・防御率 3.47（変更前と完全一致）
  - `scripts/sim-growth.js`（野手・diligent・各区分2000人、通常 vs `--mountain-camp` 毎回受け）：普通型の「上限近く」到達中央年齢は全6区分で0歳差（高卒1位 27→27歳〔64.6%→73.5%〕、高卒下位 27→27歳〔68.5%→80.2%〕、大卒1位 26→26歳〔63.3%→70.4%〕、社会人上位 26→26歳〔55.0%→58.1%〕、大卒・社会人下位 26→26歳〔57.9%→59.7%〕、育成 26→26歳〔62.7%→69.4%〕／18歳入団24歳まで上限近く 6.7%→8.5%、特訓平均 3.86回/選手生活・成功率 29.7%）
  - 375px：未確認（画面なし自動実行のため）
- 自分で決めたこと：
  - オフ3週のうち年越し直前の最終週を除く2週で判定し、2週合計で年25%になる週確率（`1 - Math.pow(0.75, 0.5)` ≒ 13.4%/週）で算出。ケガ中・ウインターリーグ中は発生しない
  - ウインターリーグ「大活躍」での「伝説の練習ノート」入手しきい値を `CONFIG.mountainCamp.winterGreatScore = 11`（手ごたえ平均8.15に対して上位目安）に設定
  - 特殊能力成功時の上位型（金特級）優先割合を `superSkillChance = 0.35` に設定
  - 結果リールの回転時間は `2.4秒`（`reelDurationMs: 2400`）、リール窓・停止ボタンのタップで即停止、`fast`・`prefers-reduced-motion` では回転せず結果のみ表示
  - `CONFIG.look.people.kinds` と `src/core/look.js`・`src/ui/people.js` に `oldMaster`（`variant: "hanten" | "jersey"`）を追加
- 確認したいこと：
  - なし（一括：続ける）

## 確認（Claude が書く）
- 2026-12-05 Claude：375px で誘いのダイアログ（山の挿絵・元名選手の吹き出し・成功30%の表示）を確認。問題なし
