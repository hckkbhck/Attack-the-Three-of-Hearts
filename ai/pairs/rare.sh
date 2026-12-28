#!/usr/bin/env bash
set -euo pipefail
src=${1:?stage 36 roll-data}
d=${2:?fresh private destination}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$d"/
if [[ -f "$src/rare34.private" ]]; then
  cp "$src/rare34.private" "$d/"
else
  node --import tsx --input-type=module -e "import {freeze} from './ai/value/deal.mjs';import {sizes} from './ai/neural/protocol.mjs';await freeze(process.argv[1],false,{rare34:sizes.rare34})" "$d"
fi
node ai/value/launch.mjs "$d" rare34 rare34 explore >"$d/rare34.log"
node --import tsx ai/value/check.mjs "$d" rare34 >"$d/rare34.audit"
node --import tsx ai/response/audit.mjs "$d" rare34 >"$d/rare34-replay.audit"
python3 ai/pairs/audit.py "$d" >"$d/rare.audit"
python3 ai/neural/audit.py "$d" rare34 >"$d/training.txt"
