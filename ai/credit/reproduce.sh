#!/usr/bin/env bash
set -euo pipefail
src=${1:?stage 49 extracted roll-data}
d=${2:?fresh destination}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*46.private "$d/"
run(){
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
  node --import tsx ai/value/check.mjs "$d" "$tag" >"$d/$tag.audit"
  node --import tsx ai/response/audit.mjs "$d" "$tag" >"$d/$tag-replay.audit"
}
for tag in pilot46 fit46 cal46; do run "$tag" explore; done
python3 ai/credit/audit.py "$d" pilot46 fit46 cal46 >"$d/credit.audit"
python3 ai/credit/train.py "$d" >"$d/train.log"
node ai/control/verify.mjs "$d"
run dev46 normal/rollJoint red/rollPolicy normal/rollCreditJoint normal/rollCreditSingle normal/rollCreditRest red/rollCreditJoint red/rollCreditSingle red/rollCreditRest normal/rollCreditTeam normal/rollCreditSelf normal/rollCreditDeep red/rollCreditTeam red/rollCreditSelf red/rollCreditDeep
python3 ai/credit/events.py "$d" dev46 >"$d/dev46.events.audit"
python3 ai/neural/report.py "$d" dev46 >"$d/dev46.md"
for tag in seal46 confirm46; do run "$tag" normal/rollJoint red/rollPolicy normal/rollCreditJoint normal/rollCreditSingle normal/rollCreditRest red/rollCreditJoint red/rollCreditSingle red/rollCreditRest; python3 ai/credit/events.py "$d" "$tag" >"$d/$tag.events.audit"; python3 ai/neural/report.py "$d" "$tag" >"$d/$tag.md"; done
python3 ai/credit/finish.py "$d" dev46 seal46 confirm46 >"$d/finish.audit"
python3 ai/budget/summary.py "$d" seal46 confirm46 >"$d/pools.md"
python3 ai/neural/audit.py "$d" pilot46 fit46 cal46 dev46 seal46 confirm46 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" dev46 seal46 confirm46 >"$d/groups.audit"
node --import tsx ai/squad/replay.mjs "$d" confirm46 17 normal/rollCreditJoint >/dev/null
