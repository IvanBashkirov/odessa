#!/bin/sh
# Add an npm dependency safely while many agents share this tree:  tools/padd.sh <pkg> [more...]   (prefix -D for dev deps)
LOCK=/tmp/odessa-pnpm.lock
i=0
while ! mkdir "$LOCK" 2>/dev/null; do i=$((i+1)); [ $i -gt 120 ] && { echo "lock timeout"; exit 1; }; sleep 1; done
trap 'rmdir "$LOCK"' EXIT
cd "$(dirname "$0")/.." && pnpm add "$@"
