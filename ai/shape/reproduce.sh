#!/usr/bin/env bash
# Project root. New private destination outside the repository.
set -euo pipefail
src=${1:?stage 33 extracted roll-data}
d=${2:?fresh output folder}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*31.private "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in fit31 late31 cal31; do run "$tag" explore; done
python3 ai/shape/audit.py "$d" >"$d/shape.audit"
python3 ai/shape/train.py "$d" >"$d/train.log"
node ai/control/verify.mjs "$d"
run dev31 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollShapePair normal/rollShapeRisk normal/rollShapeDeep red/rollShapePair red/rollShapeRisk red/rollShapeDeep
run seal31 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollShapeRisk red/rollShapeStopDeep
python3 ai/neural/audit.py "$d" fit31 late31 cal31 dev31 seal31 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev31 seal31 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev31 seal31 >"$d/results.md"
python3 ai/control/diagnose.py "$d" dev31 seal31 >"$d/first.md"
python3 ai/budget/summary.py "$d" seal31 >"$d/pools.md"
python3 ai/lead/exits.py "$d" dev31 seal31 >"$d/exits.audit"
