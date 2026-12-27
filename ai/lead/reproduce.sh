#!/usr/bin/env bash
# Project root. New private destination outside the repository.
set -euo pipefail
src=${1:?stage 30 extracted roll-data}
d=${2:?fresh output folder}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*28.private "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in fit28 late28 cal28; do run "$tag" explore; done
python3 ai/lead/audit.py "$d" >"$d/lead.audit"
python3 ai/control/fit.py "$d" --lead >"$d/fit.log"
node ai/control/verify.mjs "$d"
run dev28 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollLeadValue normal/rollLeadRisk normal/rollLeadDeep normal/rollLeadRelay red/rollLeadValue red/rollLeadRisk red/rollLeadDeep red/rollLeadRelay
run seal28 normal/rollJoint red/rollPolicy normal/G2 red/D normal/rollLeadValue red/rollLeadRelay
python3 ai/neural/audit.py "$d" fit28 late28 cal28 dev28 seal28 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev28 seal28 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev28 seal28 >"$d/results.md"
python3 ai/control/diagnose.py "$d" dev28 seal28 >"$d/first.md"
python3 ai/budget/summary.py "$d" seal28 >"$d/pools.md"
python3 ai/lead/exits.py "$d" dev28 seal28 >"$d/exits.audit"
