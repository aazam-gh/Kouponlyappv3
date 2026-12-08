#!/bin/sh
set -eu

/init &
clam_pid=$!
python3 /opt/kouponly/scanner.py &
scanner_pid=$!

cleanup() {
  kill "$scanner_pid" "$clam_pid" 2>/dev/null || true
}
trap cleanup TERM INT EXIT
while kill -0 "$scanner_pid" 2>/dev/null && kill -0 "$clam_pid" 2>/dev/null; do
  sleep 1
done
exit 1
