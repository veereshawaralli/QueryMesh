#!/bin/bash
# Exercise the same four entry points as compose.yaml on loopback.
set -eu
pids=()
cleanup() { for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT
for id in 0 1 2; do
  PORT="808$((id+1))" SHARD="$id" python -m mesh.dev &
  pids+=($!)
done
MESH_NODES=http://127.0.0.1:8081/api/shard0,http://127.0.0.1:8082/api/shard1,http://127.0.0.1:8083/api/shard2 PORT=8080 python -m mesh.dev &
pids+=($!)
sleep 1
python ci/probe.py http://127.0.0.1:8080
node web/test/smoke.cjs
