#!/usr/bin/env bash
# Project root. New private destination outside the repository.
set -euo pipefail
src=${1:?stage 36 extracted roll-data}
d=${2:?fresh output folder}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*34.private "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in fit34 late34 cal34; do run "$tag" explore; done
python3 ai/pairs/audit.py "$d" >"$d/pairs.audit"
python3 ai/pairs/train.py "$d" >"$d/train.log"
node ai/control/verify.mjs "$d"
run dev34 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollKeepAll normal/rollKeepMean normal/rollKeepRisk normal/rollKeepDeep red/rollKeepAll red/rollKeepMean red/rollKeepRisk red/rollKeepDeep
run seal34 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollKeepMean red/rollKeepRisk normal/rollKeepAll red/rollKeepAll
python3 ai/neural/audit.py "$d" fit34 late34 cal34 dev34 seal34 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev34 seal34 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev34 seal34 >"$d/results.md"
python3 ai/pairs/events.py "$d" dev34 seal34 >"$d/events.audit"
python3 ai/budget/summary.py "$d" seal34 >"$d/pools.md"
