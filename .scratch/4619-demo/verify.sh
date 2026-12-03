#!/bin/bash
# 在干净导出里跑八条零浏览器门禁，并打印真实退出码。
# 为什么要脚本文件：这一片实测过两次「$? 被打成 0」的假绿 —— 一次是 `cmd | tail; echo $?`
# （拿到的是 tail 的），一次是 `&&` 链中途断了。函数里 `shift` 之后紧跟一条命令再取 rc 才是真值。
export PATH="/home/z/.fnm/node-versions/v24.22.3/installation/bin:$PATH"
set -u
HEAD="${1:-8e469fe}"
DIR="/var/tmp/mycar-delivery-$HEAD"
rm -rf "$DIR"
mkdir -p "$DIR"
cd /mnt/d/vibe/mycar/.tmp/v4537c-wt || exit 90
git archive "$HEAD" | tar -x -C "$DIR"
echo "EXPORT_RC=$?"
cd "$DIR" || exit 90
echo "node_modules present: $(test -d node_modules && echo YES || echo NO)"
echo ".git present: $(test -d .git && echo YES || echo NO)"

FAILED=0
run() {
  local label="$1"; shift
  "$@" > "/var/tmp/v-$label.txt" 2>&1
  local rc=$?
  echo "RC[$label]=$rc"
  tail -1 "/var/tmp/v-$label.txt"
  [ "$rc" -eq 0 ] || FAILED=$((FAILED+1))
}

run demo    node scripts/check-demo.mjs
run neg     node scripts/neg-demo.mjs
run links   node scripts/check-doc-links.mjs
run nums    node scripts/analysis/docs-numbers.mjs
run swivel  node scripts/analysis/swivel.mjs
run bed     node scripts/analysis/bed.mjs
run passage node scripts/analysis/exit-passage.mjs
run anchor  node scripts/check-pose-anchor.mjs

echo "---"
if [ "$FAILED" -eq 0 ]; then echo "ALL_EIGHT_RC0"; else echo "FAILED=$FAILED"; exit 1; fi
