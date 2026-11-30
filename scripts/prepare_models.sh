#!/usr/bin/env bash
# Download the ONNX Model Zoo fast-neural-style models and convert each to a
# dynamic-input version the app can run at any resolution.
#
# Requires: curl, and a python with the `onnx` package (see make_dynamic.py).
#   PYTHON=/path/to/venv/bin/python ./scripts/prepare_models.sh
set -euo pipefail

cd "$(dirname "$0")/.."
PYTHON="${PYTHON:-python3}"
OUT="public/models"
BASE="https://media.githubusercontent.com/media/onnx/models/main/validated/vision/style_transfer/fast_neural_style/model"
STYLES=(candy mosaic rain-princess udnie pointilism)

mkdir -p "$OUT"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

for s in "${STYLES[@]}"; do
  echo "• $s"
  curl -fsSL "$BASE/$s-9.onnx" -o "$tmp/$s-9.onnx"
  "$PYTHON" -I scripts/make_dynamic.py "$tmp/$s-9.onnx" "$OUT/$s-dynamic.onnx"
done
echo "Done → $OUT"
