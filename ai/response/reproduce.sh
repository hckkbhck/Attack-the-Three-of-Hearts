#!/usr/bin/env bash
# Restore the stage 14 archive first. Never use the archived directory for output.
set -euo pipefail
src=${1:?restored roll-data directory}
d=${2:?new private destination outside the repository}
mkdir "$d"
cp "$src"/{C,G2,R,netSafe,guard2-team,guard2-deep,wave2-wide,policy91,policy137,value91,value137}.json "$src"/fit9-*.samples "$src"/*12.private "$d/"
run() {
  local tag=$1
  shift
  node ai/value/launch.mjs "$d" "$tag" "$tag" "$@" >"$d/$tag.log"
}
run source12 normal/rollJoint
run cal12 normal/rollJoint
node --import tsx ai/response/calibrate.mjs "$d" >"$d/calibrate.log"
run probe12 normal/rollJoint normal/rollWeighted red/D red/rollPolicy red/rollWeighted
run fit12 explore
for size in small big; do
  flags=()
  if [ "$size" = big ]; then flags=(--large); fi
  python3 ai/rollout/fit.py "$d" --early "${flags[@]}" >"$d/$size.log"
  node ai/rollout/verify.mjs "$d" --early "${flags[@]}"
done
run dev12 normal/rollJoint normal/rollWeighted normal/rollSmall normal/rollBig normal/rollTight red/D red/rollPolicy red/rollSmall red/rollBig red/rollTight
run seal12 normal/G2 normal/rollJoint normal/rollSmall red/D red/R red/rollPolicy red/rollTight
tags=(source12 cal12 probe12 fit12 dev12 seal12)
node --import tsx ai/value/check.mjs "$d" "${tags[@]}" >"$d/all.audit"
node --import tsx ai/response/audit.mjs "$d" "${tags[@]}" >"$d/replay.audit"
python3 ai/neural/audit.py "$d" "${tags[@]}" >"$d/all.txt"
python3 ai/neural/report.py "$d" probe12 dev12 seal12 >"$d/results.md"
