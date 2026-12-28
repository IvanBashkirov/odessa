#!/bin/sh
# Typecheck and show only errors under the given path prefixes:  tools/tc.sh src/systems/roads tools/pipeline/roads
# A syntax error ANYWHERE makes tsc skip type checking, so those are always shown, whoever owns the file:
# while one is listed, "no type errors" for your paths means nothing — wait for its owner (or tell the coordinator) and run again.
cd "$(dirname "$0")/.."
OUT=$(pnpm -s exec tsc --noEmit 2>&1)
if [ $# -eq 0 ]; then echo "$OUT"; exit 0; fi
PAT=$(printf '%s|' "$@" | sed 's/|$//')
SYN=$(echo "$OUT" | grep -E "error TS1[0-9]{3}:" | grep -vE "^($PAT)")
if [ -n "$SYN" ]; then
  echo "WARNING: syntax errors in other files — tsc did NOT type-check anything, so the result below is not reliable:"
  echo "$SYN" | head -5
fi
echo "$OUT" | grep -E "^($PAT)" && exit 1
if [ -n "$SYN" ]; then echo "UNKNOWN (not type-checked) under: $*"; exit 2; fi
echo "no type errors under: $*"
