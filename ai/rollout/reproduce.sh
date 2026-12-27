#!/usr/bin/env bash
# Run from repository root with a restored stage 11 directory and a new target.
set -euo pipefail
src=${1:?restored roll-data}
d=${2:?new private directory outside the repo}
mkdir "$d"
cp "$src"/{C,G2,R,guard2-team,guard2-deep,wave2-wide,netSafe}.json "$src"/fit8-*.samples "$src"/*9.private "$d/"
run() {
  local t=$1
  shift
  node ai/value/launch.mjs "$d" "$t" "$t" "$@" >"$d/$t.log"
}
fit() {
  python3 ai/rollout/fit.py "$d" "$@"
  node ai/rollout/verify.mjs "$d" "$@"
}
run smoke9 normal/G2 normal/roll2 normal/roll6 red/D red/roll2 red/roll6
run dev9 normal/G2 normal/roll2 normal/roll6 normal/netSafe red/D red/R red/roll2 red/roll6 red/netSafe
run fit9 explore
fit >"$d/fit.log"
run tune9 normal/G2 normal/rollValue normal/rollPolicy normal/rollJoint red/D red/R red/rollValue red/rollPolicy red/rollJoint
run more9 explore
fit --large >"$d/wide.log"
run extra9 normal/G2 normal/rollJoint normal/rollWideJoint normal/rollWideValue red/D red/R red/rollPolicy red/rollWidePolicy red/rollWideJoint
for t in alpha9 beta9; do
  run "$t" normal/G2 normal/netSafe normal/rollJoint red/D red/R red/netSafe red/rollPolicy
done
tags=(smoke9 dev9 fit9 tune9 more9 extra9 alpha9 beta9)
node --max-old-space-size=2048 --import tsx ai/value/check.mjs "$d" "${tags[@]}" >"$d/all.audit"
python3 ai/neural/audit.py "$d" "${tags[@]}" >"$d/audit.txt"
python3 ai/neural/report.py "$d" dev9 tune9 extra9 alpha9 beta9 alpha9+beta9 >"$d/results.md"
