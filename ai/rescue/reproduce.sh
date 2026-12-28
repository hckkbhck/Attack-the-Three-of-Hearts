#!/usr/bin/env bash
set -euo pipefail
src=${1:?stage 40 extracted roll-data}
d=${2:?fresh destination}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137,old67,old173}.json "$src"/*38.private "$src"/*34-*.samples "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in pilot38 fit38 cal38; do run "$tag" explore; done
python3 ai/rescue/audit.py "$d" pilot38,fit38,cal38 >"$d/rescue.audit"
python3 ai/rescue/train.py "$d" >"$d/train.log"
node ai/control/verify.mjs "$d"
run dev38 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollRescueOld red/rollRescueOld normal/rollRescuePolicy normal/rollRescueGuard normal/rollRescueDeep red/rollRescuePolicy red/rollRescueGuard red/rollRescueDeep red/rollRescueOpen
run seal38 normal/rollJoint red/rollPolicy normal/rollRescueDeep red/rollRescueGuard red/rollRescueOld red/rollRescueDuo red/rollRescueOpen
python3 ai/neural/audit.py "$d" pilot38 fit38 cal38 dev38 seal38 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev38 seal38 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev38 seal38 >"$d/results.md"
python3 ai/pairs/events.py "$d" dev38 seal38 >"$d/events.audit"
python3 ai/budget/summary.py "$d" seal38 >"$d/pools.md"
python3 ai/rescue/protection.py "$d" dev38 seal38 >"$d/protection.audit"
