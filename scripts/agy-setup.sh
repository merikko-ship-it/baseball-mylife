#!/bin/bash
# ------------------------------------------------------------
# agy-setup.sh — agy-task.sh を使うための準備（1回だけ実行）
#   agy の設定（~/.gemini/antigravity-cli/settings.json）に、
#   テスト・シミュレーション・git のコミットなど、実装に必要なコマンドの許可を足す。
#   push・reset・削除など、取り返しのつかないものは拒否のまま。
# ------------------------------------------------------------
set -e
command -v jq >/dev/null 2>&1 || { echo "jq が必要です（brew install jq）"; exit 1; }
S="$HOME/.gemini/antigravity-cli/settings.json"
mkdir -p "$(dirname "$S")"
[ -s "$S" ] || echo '{}' > "$S"
cp "$S" "$S.bak-$(date +%Y%m%d-%H%M%S)"
jq '
  .permissions.allow = (((.permissions.allow // []) + [
    "command(npm test)", "command(npm run)", "command(node)",
    "command(git status)", "command(git diff)", "command(git log)", "command(git show)",
    "command(git add)", "command(git commit)",
    "command(python3 -m http.server)",
    "read_url(localhost)", "execute_url(localhost)"
  ]) | unique)
  | .permissions.deny = (((.permissions.deny // []) + [
    "command(git push)", "command(git reset)", "command(git checkout)", "command(git rebase)",
    "command(git clean)", "command(git restore)", "command(rm)", "command(sudo)"
  ]) | unique)
' "$S" > "$S.tmp" && mv "$S.tmp" "$S"
echo "agy の許可を追加しました: $S"
echo "許可: npm test / npm run / node / git status・diff・log・show・add・commit / ローカルの確認用サーバー"
echo "拒否: git push・reset・checkout・rebase・clean・restore / rm / sudo"
