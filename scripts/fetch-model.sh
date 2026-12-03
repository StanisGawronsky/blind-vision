#!/usr/bin/env bash
# Pobiera polski model mowy Vosk (rozpoznawanie offline, gdy przeglądarka nie ma własnego,
# np. Chrome na iPhonie) z alphacephei.com i pakuje go do public/models/ jako tar.gz.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME=vosk-model-small-pl-0.22
OUT=public/models/$NAME.tar.gz
if [ -f "$OUT" ]; then
  echo "Model już jest: $OUT"
  exit 0
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fL --progress-bar -o "$tmp/model.zip" "https://alphacephei.com/vosk/models/$NAME.zip"
unzip -q "$tmp/model.zip" -d "$tmp/unpacked"
mkdir -p public/models
# Biblioteka zdejmuje pierwszy katalog z archiwum — model musi leżeć w jednym folderze.
tar -czf "$OUT" -C "$tmp/unpacked" "$NAME"
echo "Gotowe: $OUT ($(du -h "$OUT" | cut -f1))"
