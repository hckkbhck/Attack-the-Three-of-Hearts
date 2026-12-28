#!/usr/bin/env bash
set -euo pipefail
src=${1:?stage 45 extracted roll-data}
d=${2:?fresh destination}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*42.private "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in pilot42 fit42 cal42; do run "$tag" explore; done
python3 ai/sequence/audit.py "$d" pilot42 fit42 cal42 >"$d/branches.audit"
python3 ai/sequence/train.py "$d" >"$d/train.log"
node ai/control/verify.mjs "$d"
run dev42 normal/rollJoint red/rollPolicy normal/rollSeqOnce normal/rollSeqTwo normal/rollSeqThree normal/rollSeqReplan normal/rollSeqReplanDeep red/rollSeqOnce red/rollSeqTwo red/rollSeqThree red/rollSeqReplan red/rollSeqReplanDeep
run seal42 normal/rollJoint normal/rollSeqOnce normal/rollSeqTwo normal/rollSeqThree normal/rollSeqReplan red/rollPolicy red/rollSeqOnce red/rollSeqReplan
run confirm42 normal/rollJoint normal/rollSeqOnce normal/rollSeqReplan
python3 ai/neural/audit.py "$d" pilot42 fit42 cal42 dev42 seal42 confirm42 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev42 seal42 confirm42 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev42 seal42 confirm42 >"$d/results.md"
python3 ai/sequence/events.py "$d" dev42 seal42 confirm42 >"$d/events.audit"
python3 ai/budget/summary.py "$d" seal42 confirm42 >"$d/pools.md"
