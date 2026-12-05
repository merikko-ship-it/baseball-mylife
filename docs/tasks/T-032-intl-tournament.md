# T-032 日本代表と国際大会

- 状態：確認済み
- 計画の項目：plan-phase2.md 2f V3（一括実行 `docs/tasks/BATCH-visual3.md`）
- 担当：Antigravity

## やること（`spec-phase2.md` 2f「日本代表と国際大会」）
1. **いつ**：4年に1度、開幕前（3月、オープン戦の時期の1週）。ゲームを始めた年から数えて（叩き台）2年目の3月が最初、以後4年ごと。`CONFIG.intl` に
2. **代表選び**：前の年の成績・タイトル・能力から28人（投手13・野手15くらい）。外国人選手は選ばない（選手に国籍の情報がなければ、架空選手の名前の出し方などから判断できる範囲で。判断できなければ全員を対象にしてよい）。主人公も選ばれることがある。選ばれたら知らせ（`intlCeremony` の挿絵）
3. **大会**：予選リーグ（3試合）→ 準決勝 → 決勝。相手は架空の国の代表（国名・チーム名はオリジナル。実在の国名・代表の愛称を使わない。能力は叩き台でリーグの平均＋α）。試合はふつうの試合と同じ計算を使い、主人公が選ばれていれば打席・登板をおまかせ／実況で見られる（指示は無理に対応しなくてよい）。選ばれていなければ結果だけ
4. **効果**：選ばれる・活躍・優勝で、ファン・年俸の査定・やる気が上がる（数字は CONFIG）。特殊能力「大舞台の強さ」（ある場合）は国際大会でも効く
5. **見た目**：`intlStadium`（予選 group／決勝 final）、優勝なら `itemSvg('intl-goldMedal')`、代表選出の記念は `intl-frame`。主人公のポーズ `nationalTeam`。代表のユニは架空のデザイン（ジェネレーターに任せる）
6. 記録（代表に選ばれた回数・大会の結果）を成績・引退の画面に。新聞の見出しにも

## 守ること
- 大会の試合はリーグの成績（打率・タイトルなど）に入れない。`npm run sim` の数字が変わらないこと（主人公がいないシミュレーションでは大会を飛ばすか、結果だけで成績に入れない）
- その週の行動（練習など）は今までどおり選べる（大会は試合の代わりに入る）

## 完成の条件（確かめ方）
- [x] `npm test` がすべて通る（4年ごと・28人・外国人を選ばない（判断できる場合）・大会の流れ・成績に入らない・古いセーブ、のテストを足す）
- [x] `npm run sim` が変わらない
- [ ] 375px で崩れない（375px：未確認）

---

## 完了報告（Antigravity が書く）
- 変えたファイル：
  - `src/core/config.js`（`CONFIG.intl.activeThreshold` 追加・WIP分含む `CONFIG.intl` 設定）
  - `src/core/hero/intl.js`（新規：4年ごと開催判定・外国人除外・28人選出・架空対戦国生成・予選3戦〜準決勝〜決勝の進行・報酬と記録）
  - `src/core/career.js`（大会週の試合進行・実況対応・`perf.intl` 分離・大会締め）
  - `src/core/hero/life.js`・`src/core/save.js`・`src/core/league/season.js`（`p.life.intl` / `L.intlHistory` 初期化と旧セーブ互換）
  - `src/core/hero/contract.js`・`src/core/hero/retire.js`・`src/core/newspaper.js`・`src/core/batch.js`（年俸査定・引退記録・新聞見出し・まとめて進める停止）
  - `src/ui/svgBridge.js`・`src/ui/format.js`・`src/ui/fx.js`・`src/ui/scene.js`（日本/架空国色・`intlCeremony` / `intlStadium` / `nationalTeam` 挿絵）
  - `src/ui/screens/home.js`・`src/ui/screens/live.js`・`src/ui/screens/week.js`・`src/ui/screens/tabs.js`・`src/ui/screens/retire.js`（選出案内・メンバー確認・実況・結果・`intl-frame` / `intl-goldMedal`・成績/引退画面）
  - `tests/intl.test.js`・`tests/all.js`・`index.html`（テスト11件追加・modulepreload 更新）
- 確かめたこと：
  - `npm test`：315 件成功 / 0 件失敗（`intl.test.js` 11件および `modulepreload` 最新チェックを含む）
  - `npm run sim`：300シーズン実行でベースラインと完全一致（打率 .239 / 得点 3.775 / 盗塁 67.682 / 防御率 3.47）
  - 375px：未確認（画面なし実行のためブラウザ実機表示は未確認）
- 自分で決めたこと：
  - 外国人選手判定：明示フラグ（`foreign: true` / `nationality !== "JP"`）に加え、主人公以外で名前に漢字・ひらがなが含まれずカタカナ・英字のみなら外国人として除外する方式にした
  - 国際大会の試合進行：`live.js` では実況モードで打席・登板を見られるようにし、指示モード設定時も国際大会中は安全に実況として進行するようにした（カードどおり指示は非対応）
  - 決勝トーナメントの引き分け時：延長15回（`knockoutMaxInnings`）でも同点の場合は安打数（同数なら抽選）で1点追加のタイブレーク決着とした
- 確認したいこと：
  - 375px 幅でのホーム（選出カード・28人一覧ダイアログ）・実況・結果・成績・引退画面の表示崩れがないか
  - 活躍判定のしきい値（`CONFIG.intl.activeThreshold`）、対戦国の強さ（`levelBonus`）、報酬数値の体感バランス

## 確認（Claude が書く）
- 2026-12-06 Claude：npm test 315件・sim 一致を確認。対戦国はすべて架空。外国人の判定（カタカナ名）は実在データ読み込み時に要確認。375px の国際大会画面は次の大会年のテストプレイで確認する
