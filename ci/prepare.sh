#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"

download() {
  curl --proto '=https' --proto-redir '=https' --retry 4 --retry-all-errors --connect-timeout 30 --max-time 480 -fsSL "$1" -o "$2"
  printf '%s  %s\n' "$3" "$2" | sha256sum -c -
}

download https://github.com/tirioncode/tirion/releases/download/v0.5.0.983/tirion-x86_64-unknown-linux-musl.tar.gz tirion.tar.gz \
  1f6485f557e6669a2d766d57c0500490cc8fe2ecbd40a606ba7b7773d5b0529e
tar xzf tirion.tar.gz tirion
./tirion --version
mkdir -p tirion-home/config
if [[ "$PROVIDER" == gemini ]]; then
  cp "$GITHUB_ACTION_PATH/ci/tirion.toml" tirion-home/config/user-settings.toml
  exit 0
fi
cp "$GITHUB_ACTION_PATH/ci/runner.toml" tirion-home/config/user-settings.toml
download https://github.com/ggml-org/llama.cpp/releases/download/b13661/llama-b13661-bin-ubuntu-x64.tar.gz llama.tar.gz \
  b9a1a7881e3b65df46719c3c76287c098d87f4952d7535a01d8eb0426bfd41d3
mkdir -p llama
tar xzf llama.tar.gz --strip-components=1 -C llama
download https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf model.gguf \
  3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
