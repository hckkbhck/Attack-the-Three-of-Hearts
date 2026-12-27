#!/usr/bin/env bash
set -euo pipefail
src=${1:?stage 21 extracted roll-data}
d=${2:?new private directory}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*19.private "$d/"
run() {
  local t=$1
  shift
  node ai/value/launch.mjs "$d" "$t" "$t" "$@" >"$d/$t.log"
  node --import tsx ai/value/check.mjs "$d" "$t" >"$d/$t.audit"
  node --import tsx ai/response/audit.mjs "$d" "$t" >"$d/$t-replay.audit"
  python3 ai/listwise/audit.py "$d" "$t" >"$d/$t-groups.audit"
}
run fit19 explore
python3 ai/listwise/order.py "$src" "$d" fit19
python3 ai/listwise/fit.py "$d" >"$d/compact.log"
node ai/listwise/verify.mjs "$d"
run dev19 normal/rollJoint normal/rollList normal/rollPair normal/rollMulti red/D red/rollPolicy red/rollList red/rollPair red/rollMulti
run more19 explore
python3 ai/listwise/order.py "$src" "$d" more19
python3 ai/listwise/fit.py "$d" --large >"$d/large.log"
node ai/listwise/verify.mjs "$d" --large
run trial19 normal/rollJoint normal/rollPair normal/rollPairWide normal/rollSafeWide normal/rollRelayWide red/D red/rollPolicy red/rollList red/rollListWide red/rollSafeWide red/rollSoloListWide
run seal19 normal/G2 normal/rollJoint normal/netSafe normal/rollRelayWide red/D red/R red/netSafe red/rollPolicy red/rollSafeWide
python3 ai/neural/audit.py "$d" fit19 more19 dev19 trial19 seal19 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" fit19 more19 dev19 trial19 seal19 >"$d/all.audit"
python3 ai/neural/report.py "$d" dev19 trial19 seal19 >"$d/results.md"
python3 ai/listwise/outcomes.py "$d" dev19 trial19 seal19 >"$d/outcomes.md"
python3 ai/budget/summary.py "$d" dev19 trial19 seal19 >"$d/pools.md"
