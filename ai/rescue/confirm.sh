#!/usr/bin/env bash
set -euo pipefail
src=${1:?extracted stage 40 or 41 roll-data}
d=${2:?fresh destination}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137,old67,old173}.json "$src"/{control,deepControl}{67,173}.{json,verify} "$d/"
if [[ -f "$src/confirm38.private" ]]; then
  cp "$src/confirm38.private" "$d/"
else
  node --import tsx --input-type=module -e "import {freeze} from './ai/value/deal.mjs';import {sizes} from './ai/neural/protocol.mjs';await freeze(process.argv[1],false,{confirm38:sizes.confirm38})" "$d"
fi
node ai/control/verify.mjs "$d"
(cd "$d"; sha256sum {control,deepControl}*.json >weights.txt)
node ai/value/launch.mjs "$d" confirm38 confirm38 normal/rollJoint normal/rollRescueDeep >"$d/confirm38.log"
node --import tsx ai/value/check.mjs "$d" confirm38 >"$d/confirm38.audit"
node --import tsx ai/response/audit.mjs "$d" confirm38 >"$d/confirm38-replay.audit"
python3 ai/neural/audit.py "$d" confirm38 >"$d/all.txt"
python3 ai/listwise/audit.py "$d" confirm38 >"$d/groups.audit"
python3 ai/neural/report.py "$d" confirm38 >"$d/results.md"
python3 ai/pairs/events.py "$d" confirm38 >"$d/events.audit"
python3 ai/budget/summary.py "$d" confirm38 >"$d/pools.md"
