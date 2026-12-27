#!/usr/bin/env bash
# Project root. New private destination outside the repository.
set -euo pipefail
src=${1:?stage 27 extracted roll-data}
d=${2:?fresh output folder}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*25.private "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in fit25 late25 cal25; do run "$tag" explore; done
python3 ai/control/audit.py "$d" >"$d/control.audit"
python3 ai/control/fit.py "$d" >"$d/fit.log"
node ai/control/verify.mjs "$d"
run dev25 normal/rollJoint red/rollPolicy red/D normal/rollControlValue normal/rollControlRisk normal/rollControlLead normal/rollControlDeep normal/rollControlBlock normal/rollControlRelay red/rollControlValue red/rollControlRisk red/rollControlLead red/rollControlDeep red/rollControlBlock red/rollControlRelay
run seal25 normal/rollJoint normal/rollControlDeep red/D red/rollPolicy red/rollControlValue red/rollControlRisk
python3 ai/neural/audit.py "$d" fit25 late25 cal25 dev25 seal25 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev25 seal25 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev25 seal25 >"$d/results.md"
python3 ai/listwise/outcomes.py "$d" dev25 seal25 >"$d/outcomes.md"
python3 ai/budget/summary.py "$d" seal25 >"$d/pools.md"
python3 ai/control/diagnose.py "$d" dev25 seal25 >"$d/first.md"
