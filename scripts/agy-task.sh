#!/bin/bash
# ------------------------------------------------------------
# agy-task.sh — 作業カードを Antigravity（agy）に画面なしで実装させる
#   使い方: bash scripts/agy-task.sh T-004 [モデルID]
#   Claude Code が呼ぶ前提（時間がかかるので、バックグラウンド実行で使う）
#   既定のモデル: gemini-pro-orchestrator-neon（Neon が計画・確認、軽いモデルが実装）
# 出力の先頭:
#   AGY_TASK_DONE  … 終わった（コミット・変更ファイル・最後の返事を表示）
#   AGY_TASK_ERROR … 始められなかった／失敗した（理由を表示）
# ------------------------------------------------------------
set -u
cd "$(dirname "$0")/.." || exit 0
ROOT="$(pwd)"

ID="${1:-}"
if [ -z "$ID" ]; then echo "AGY_TASK_ERROR: 使い方: bash scripts/agy-task.sh T-004 [モデルID]"; exit 0; fi
CARD="$(ls docs/tasks/"${ID}"-*.md 2>/dev/null | head -1)"
if [ -z "$CARD" ]; then echo "AGY_TASK_ERROR: 作業カードが見つかりません: docs/tasks/${ID}-*.md"; exit 0; fi
MODEL="${2:-${AGY_TASK_MODEL:-gemini-pro-orchestrator-neon}}"
TIMEOUT="${AGY_TASK_TIMEOUT:-45m}"

AGY="$(command -v agy 2>/dev/null)"
[ -z "$AGY" ] && [ -x "$HOME/.local/bin/agy" ] && AGY="$HOME/.local/bin/agy"
if [ -z "$AGY" ]; then echo "AGY_TASK_ERROR: agy (Antigravity CLI) が見つかりません"; exit 0; fi

# 作業カード以外に未コミットの変更があると、誰の変更か分からなくなるので止める
DIRTY="$(git status --porcelain | grep -v ' docs/tasks/' | grep -v '^?? docs/tasks/')"
if [ -n "$DIRTY" ]; then
  echo "AGY_TASK_ERROR: 作業カード以外に未コミットの変更があります。先にコミットしてから実行してください"
  echo "$DIRTY" | head -20
  exit 0
fi

# ログはプロジェクトの外に置く（git に入らないように）
LOGDIR="$HOME/.agy-runs/$(basename "$ROOT")"
mkdir -p "$LOGDIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
LOG="${LOGDIR}/${ID}-${STAMP}.log"
BEFORE="$(git rev-parse HEAD)"

PROMPT="${CARD} の作業をしてください。AGENTS.md と docs/tasks/README.md のルールに従うこと。
これは画面のない自動実行で、Claude Code から頼まれています。ユーザーに質問はできません。
- 迷うこと・決まっていないことは勝手に決めず、完了報告の「確認したいこと」に書き、そこまでの作業をコミットして終える
- 375px の見た目確認ができない場合は、完了報告に「375px：未確認」と書く
- 最後の返事は、変えたファイル・確かめたこと・確認したいことを、合わせて10行以内で"

START=$(date +%s)
"$AGY" -p "$PROMPT" --model "$MODEL" --print-timeout "$TIMEOUT" < /dev/null > "$LOG" 2>&1
STATUS=$?
SEC=$(( $(date +%s) - START ))
AFTER="$(git rev-parse HEAD)"

printf '%s\tagy-task\t%s\t%s\texit=%s\t%ss\t%s\n' "$(date '+%Y-%m-%d %H:%M')" "$MODEL" "$ROOT" "$STATUS" "$SEC" "$ID" >> "$HOME/.ask-gemini.log" 2>/dev/null

if grep -qiE 'quota|rate.?limit|exhausted|429' "$LOG"; then
  echo "AGY_TASK_ERROR: Antigravity の利用上限に達した可能性があります（${SEC}秒、ログ: ${LOG}）"
  tail -n 5 "$LOG"; exit 0
fi

echo "AGY_TASK_DONE ${ID}（exit ${STATUS}、model=${MODEL}、${SEC}秒、ログ: ${LOG}）"
if grep -q 'auto-denied' "$LOG"; then
  echo "※ 許可されていない操作が自動で拒否されました（下の最後の返事と、ログの auto-denied の行を確認）"
  grep 'auto-denied' "$LOG" | head -3 | cut -c1-300
fi
echo ""
echo "--- コミット"
if [ "$BEFORE" = "$AFTER" ]; then echo "（新しいコミットなし）"; else git log --oneline "${BEFORE}..${AFTER}"; echo ""; git diff --stat "$BEFORE" "$AFTER"; fi
echo ""
echo "--- カードの状態"
grep -m1 '状態' "$CARD"
echo ""
echo "--- コミットされていない変更"
git status --porcelain | head -20
echo ""
echo "--- Antigravity の最後の返事（末尾）"
tail -c 3000 "$LOG"
