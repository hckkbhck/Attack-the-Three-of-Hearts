#!/usr/bin/env bash
set -euo pipefail
src=${1:?stage 23 roll-data}
d=${2:?new private directory}
rank=${3:?stage 21 roll-data for separation checks}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/*22.private "$src"/*19-*.samples "$d/"
python3 ai/relative/splits.py "$rank" "$d" >"$d/split.audit"
python3 ai/relative/fit.py "$d" >"$d/delta.log"
node ai/relative/verify.mjs "$d"
node ai/value/launch.mjs "$d" dev22 dev22 normal/rollJoint normal/rollDelta normal/rollDeltaLoose normal/rollDeltaWin normal/rollDeltaTeam red/D red/rollPolicy red/rollDelta red/rollDeltaLoose red/rollDeltaWin red/rollDeltaTeam >"$d/dev22.log"
node ai/value/launch.mjs "$d" seal22 seal22 normal/rollJoint normal/rollDeltaTeam red/D red/rollPolicy red/rollDeltaLoose >"$d/seal22.log"
node --import tsx ai/value/check.mjs "$d" dev22 seal22 >"$d/all.audit"
node --import tsx ai/response/audit.mjs "$d" dev22 seal22 >"$d/replay.audit"
python3 ai/listwise/audit.py "$d" dev22 seal22 >"$d/groups.audit"
python3 ai/neural/report.py "$d" dev22 seal22 >"$d/results.md"
python3 ai/listwise/outcomes.py "$d" dev22 seal22 >"$d/outcomes.md"
if [[ -f "$d/rep22.private" ]]; then
  node ai/value/launch.mjs "$d" rep22 rep22 red/rollPolicy red/rollDeltaLoose >"$d/rep22.log"
  node --import tsx ai/value/check.mjs "$d" rep22 >"$d/rep22.audit"
  node --import tsx ai/response/audit.mjs "$d" rep22 >"$d/rep22-replay.audit"
  python3 ai/listwise/audit.py "$d" rep22 >"$d/rep22-groups.audit"
  python3 ai/neural/report.py "$d" rep22 >"$d/rep22.md"
fi
