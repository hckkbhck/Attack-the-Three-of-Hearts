#!/usr/bin/env bash
# From repo root, supply extracted private stage 17 roll-data and a new private directory.
set -euo pipefail
src=${1:?restored roll-data}
d=${2:?new destination}
mkdir "$d"
cp "$src"/{C,G2,R,guard2-team,guard2-deep,wave2-wide,response}.json "$src"/{,small,big}{policy,value}{91,137}.json "$src"/fit12-*.samples "$src"/*15.private "$d/"
run() {
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
run fit15 explore
python3 ai/budget/fit.py "$d" >"$d/train.log"
node ai/budget/verify.mjs "$d"
run dev15 normal/rollJoint red/D red/rollPolicy normal/rollFirst normal/rollGate normal/rollMax normal/rollClone normal/rollRank normal/rollValueFast normal/rollBlend red/rollFirst red/rollGate red/rollMax red/rollClone red/rollRank red/rollValueFast red/rollBlend
run trial15 normal/rollJoint normal/rollFirst normal/rollGate normal/rollMax normal/rollSelective red/D red/rollPolicy red/rollFirst red/rollRank red/rollSolo red/rollValueFast red/rollMax
run seal15 normal/G2 normal/rollJoint normal/rollFirst normal/rollGate red/D red/rollPolicy red/rollFirst red/rollGate red/rollRank
if [[ -e "$d/confirm15.private" ]]; then run confirm15 red/D red/rollPolicy red/rollFirst red/rollGate; fi
python3 ai/neural/audit.py "$d" fit15 dev15 trial15 seal15 >"$d/all.txt"
python3 ai/neural/report.py "$d" dev15 trial15 seal15 >"$d/results.md"
python3 ai/budget/summary.py "$d" dev15 trial15 seal15 >"$d/pools.md"
if [[ -e "$d/confirm15.stats.json" ]]; then
  python3 ai/neural/audit.py "$d" confirm15 >"$d/confirm.txt"
  python3 ai/neural/report.py "$d" confirm15 >"$d/confirm15.md"
  python3 ai/budget/summary.py "$d" confirm15 >"$d/confirm-pools.md"
fi
