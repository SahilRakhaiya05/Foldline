#!/usr/bin/env bash
set -euo pipefail
args=()
start_model() {
  local runtime="$RUNNER_TEMP/llama"
  LD_LIBRARY_PATH="$runtime" "$runtime/llama-server" \
    --model "$RUNNER_TEMP/model.gguf" --alias qwen3-4b-instruct \
    --host 127.0.0.1 --port 9931 --ctx-size 16384 --parallel 1 \
    --threads "$(nproc)" --threads-batch "$(nproc)" --temp 0 --seed 42 \
    > "$RUNNER_TEMP/model.log" 2>&1 &
  model_pid=$!
  trap 'kill "$model_pid" 2>/dev/null || true' EXIT
  for attempt in {1..60}; do
    if curl -fs http://127.0.0.1:9931/health > /dev/null; then
      echo "Tirion provider ready on runner (Qwen3 4B Instruct)"
      return
    fi
    kill -0 "$model_pid" 2>/dev/null || break
    sleep 2
  done
  tail -n 12 "$RUNNER_TEMP/model.log"
  exit 1
}
[[ "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" == "$GITHUB_SHA" ]]
if [[ "$MODE" == repair ]]; then
  [[ "$GITHUB_REF" == "refs/heads/$(jq -r .repository.default_branch "$GITHUB_EVENT_PATH")" ]]
  : "${SONAR_PROJECT:?Set the FOLDLINE_SONAR_PROJECT repository variable}"
  if [[ -z "$FOLDLINE_MODEL_KEY" ]]; then
    export TIRION_OFFLINE=1
    start_model
  fi
  args+=(--repair --sonar "$SONAR_PROJECT")
fi
node bin/inspect.mjs "$GITHUB_WORKSPACE" --ci "${args[@]}"
