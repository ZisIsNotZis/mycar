#!/bin/bash
export PATH="/home/z/.fnm/node-versions/v24.22.3/installation/bin:$PATH"
set -u
HEAD=4583a9d
DIR=/var/tmp/mycar-delivery-$HEAD
rm -rf "$DIR"
mkdir -p "$DIR"
cd /mnt/d/vibe/mycar/.tmp/v4537c-wt || exit 90
git archive "$HEAD" | tar -x -C "$DIR"
echo "EXPORT_RC=$?"
cd "$DIR" || exit 90
echo "node_modules present: $(test -d node_modules && echo YES || echo NO)"
echo ".git present: $(test -d .git && echo YES || echo NO)"

run() {
  local label="$1"; shift
  "$@" > "/var/tmp/v-$label.txt" 2>&1
  local rc=$?
  echo "RC[$label]=$rc"
  tail -1 "/var/tmp/v-$label.txt"
}

run demo   node scripts/check-demo.mjs
run neg    node scripts/neg-demo.mjs
run links  node scripts/check-doc-links.mjs
run nums   node scripts/analysis/docs-numbers.mjs
run swivel node scripts/analysis/swivel.mjs
run bed    node scripts/analysis/bed.mjs
run passage node scripts/analysis/exit-passage.mjs
run anchor node scripts/check-pose-anchor.mjs
