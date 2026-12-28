#!/usr/bin/env bash
# Run from repository root with trusted original and updated releases.
set -euo pipefail
if [[ $# -ne 2 ]]; then
  echo "usage: bash tools/compare.sh ORIGINAL UPDATED" >&2
  exit 2
fi
old=$1
new=$2
run() { python3 tools/measure.py "$@"; }
# The control windows cover PM status only. Each app trial uses a new profile.
run "$new" --seconds 15 --phases control
run "$new" --seconds 40 --phases desktop
run "$old" --seconds 40 --phases desktop
run "$new" --seconds 15 --phases control
run "$old" --seconds 40 --phases desktop
run "$new" --seconds 40 --phases desktop
run "$new" --seconds 15 --phases control
run "$new" --seconds 60 --phases recorder
run "$new" --seconds 15 --phases control

for round in {1..5}; do
  if (( round % 2 == 1 )); then run "$old" --phases collector; fi
  run "$new" --phases collector full
  if (( round % 2 == 0 )); then run "$old" --phases collector; fi
done
