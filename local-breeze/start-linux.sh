#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
RUNTIME_DIR="$SCRIPT_DIR/runtime"
MODELS_DIR="$SCRIPT_DIR/models"
VOICES_DIR="$ROOT_DIR/resource/breeze-voices"

RUNTIME_VER="v0.1.7"
RUNTIME_URL="https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases/download/${RUNTIME_VER}/breeze-tts-2-${RUNTIME_VER}-linux-x64-vulkan.tar.gz"
RUNTIME_TGZ="$SCRIPT_DIR/breeze-${RUNTIME_VER}-linux-x64-vulkan.tar.gz"

mkdir -p "$RUNTIME_DIR" "$MODELS_DIR"

echo "======================================================"
echo "  藍色大肥魚本機語音服務 (Breeze TTS 2 + dafeiyu.breeze)"
echo "======================================================"
echo "注意：Breeze TTS 2 模型權重僅供研究與非商業使用。"
echo

if [[ -f "$MODELS_DIR/breeze-tts-2-q8_0.gguf" ]]; then
  MODEL_FILE="breeze-tts-2-q8_0.gguf"
elif [[ -f "$MODELS_DIR/breeze-tts-2-q4_k.gguf" ]]; then
  MODEL_FILE="breeze-tts-2-q4_k.gguf"
else
  echo "請選擇要下載的 Breeze TTS 2 模型版本："
  echo "  1) Q8_0 (3.57 GB，推薦 4GB+ 顯存，音質最佳)"
  echo "  2) Q4_K (2.54 GB，適合 3-4GB 顯存或純 CPU)"
  read -r -p "請輸入 1 或 2（預設 1）：" choice
  if [[ "${choice:-1}" == "2" ]]; then
    MODEL_FILE="breeze-tts-2-q4_k.gguf"
  else
    MODEL_FILE="breeze-tts-2-q8_0.gguf"
  fi
fi

MODEL_PATH="$MODELS_DIR/$MODEL_FILE"
MODEL_URL="https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_FILE"

SERVER_BIN="$(find "$RUNTIME_DIR" -type f -name 'breeze-server' | head -n 1 || true)"
if [[ -z "$SERVER_BIN" ]]; then
  echo "[1/2] 正在下載 Breeze-TTS-2.cpp ${RUNTIME_VER} (約 72 MB)..."
  curl -L --fail --retry 3 -C - -o "$RUNTIME_TGZ" "$RUNTIME_URL"
  tar -xzf "$RUNTIME_TGZ" -C "$RUNTIME_DIR"
  rm -f "$RUNTIME_TGZ"
  SERVER_BIN="$(find "$RUNTIME_DIR" -type f -name 'breeze-server' | head -n 1)"
  chmod +x "$SERVER_BIN"
fi

if [[ ! -f "$MODEL_PATH" ]]; then
  echo "[2/2] 正在下載 $MODEL_FILE（支援斷點續傳）..."
  curl -L --fail --retry 3 -C - -o "${MODEL_PATH}.part" "$MODEL_URL"
  mv -f "${MODEL_PATH}.part" "$MODEL_PATH"
fi

echo
echo "啟動本機大肥魚語音服務：http://127.0.0.1:8080"
echo "啟動完成後請打開：https://likeakika.github.io/DeepSeek/?engine=breeze"
echo

exec "$SERVER_BIN" "$MODEL_PATH" \
  --host 127.0.0.1 \
  --port 8080 \
  --voices-dir "$VOICES_DIR" \
  --cors \
  --webui "$@"
