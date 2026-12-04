#!/bin/bash
# ------------------------------------------------------------
# agy-batch.sh — 作業カードを順番に Antigravity に渡し、止まる理由がなければ次へ進む
#   使い方: bash scripts/agy-batch.sh T-006 T-007 T-008 ...
#   Claude Code がバックグラウンドで1回呼び、最後の出力だけを読む前提（使用量を抑えるため）
# 止まるとき:
#   - agy-task.sh が AGY_TASK_ERROR を出した（上限・未コミットの変更など）
#   - 新しいコミットがない／カードの状態が「完了報告あり」にならない
#   - npm test が通らない
#   - 完了報告に「一括：止める」と書かれた
# 出力の先頭: AGY_BATCH_DONE（全部終わった）／AGY_BATCH_STOP（途中で止まった）
# ------------------------------------------------------------
set -u
cd "$(dirname "$0")/.." || exit 0
export PATH="$HOME/.nvm/versions/node/v26.14.0/bin:$PATH"
mkdir -p "$HOME/.agy-runs"

SUMMARY=""
for ID in "$@"; do
  CARD="$(ls docs/tasks/"${ID}"-*.md 2>/dev/null | head -1)"
  OUT="$(bash scripts/agy-task.sh "$ID")"
  LOG="$(echo "$OUT" | grep -o 'ログ: [^）]*' | head -1)"
  STATE="$(grep -m1 '状態' "$CARD" 2>/dev/null)"
  COMMITS="$(echo "$OUT" | sed -n '/^--- コミット/,/^$/p' | grep -v '^---' | grep -v '^$' | head -3)"
  SUMMARY="${SUMMARY}
== ${ID}：${STATE}
${COMMITS}"

  stop() {
    echo "AGY_BATCH_STOP ${ID}：$1"
    echo "$SUMMARY"
    echo ""
    echo "--- ${ID} の agy-task の出力（末尾）"
    echo "$OUT" | tail -c 2500
    exit 0
  }
  echo "$OUT" | grep -q '^AGY_TASK_ERROR' && stop "agy を実行できませんでした"
  echo "$OUT" | grep -q '（新しいコミットなし）' && stop "コミットがありません"
  echo "$STATE" | grep -q '完了報告あり' || stop "カードの状態が「完了報告あり」になっていません"
  if ! npm test > "$HOME/.agy-runs/batch-test.log" 2>&1; then
    stop "npm test が通りません（$(tail -n 3 "$HOME/.agy-runs/batch-test.log" | tr '\n' ' ')）"
  fi
  if [ -n "$(git status --porcelain)" ]; then stop "コミットされていない変更が残っています"; fi
  grep -q '一括：止める' "$CARD" && stop "完了報告に「一括：止める」"
done

echo "AGY_BATCH_DONE $*"
echo "$SUMMARY"
