#!/usr/bin/env bash
# Place only the six frozen JSON files and original .private splits in a fresh directory.
set -euo pipefail
d=${1:?fresh private data directory required}
if [[ ! -e "$d/fit8.private" ]]; then
  node --import tsx --input-type=module -e "import {freeze} from './ai/value/deal.mjs';import {sizes} from './ai/neural/protocol.mjs';await freeze(process.argv[1],false,sizes)" "$d"
fi
node ai/value/launch.mjs "$d" fit8 fit8 explore
python3 ai/neural/fit.py "$d" fit8 >"$d/fit8.fit"
node --import tsx ai/neural/verify.mjs "$d/netA" "$d/netATeacher"
node ai/value/launch.mjs "$d" dev8 dev8 normal/G2 normal/netA red/D red/R red/netA
python3 ai/neural/calibrate.py "$d"
for t in tune8 test8; do
  node ai/value/launch.mjs "$d" "$t" "$t" normal/G2 normal/netSafe red/D red/R red/netSafe
done
node --max-old-space-size=2048 --import tsx ai/value/check.mjs "$d" fit8 dev8 tune8 test8
python3 ai/neural/audit.py "$d" fit8 dev8 tune8 test8
python3 ai/neural/report.py "$d" dev8 tune8 test8
