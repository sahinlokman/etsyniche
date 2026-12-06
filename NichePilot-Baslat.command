#!/bin/bash
# macOS: çift tıkla. İlk seferde gerekli paketleri kurar, uygulamayı başlatır ve tarayıcıyı açar.
cd "$(dirname "$0")" || exit 1

if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js bulunamadı. İndirme sayfası açılıyor; kurduktan sonra bu dosyaya tekrar çift tıkla."
  open "https://nodejs.org/en/download"
  read -r -p "Kapatmak için Enter'a bas..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "İlk kurulum yapılıyor (1-2 dakika sürebilir)..."
  npm install --no-audit --no-fund || { read -r -p "Kurulum başarısız. Kapatmak için Enter'a bas..."; exit 1; }
fi

PORT=3000
while lsof -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT + 1)); done

echo "NichePilot başlatılıyor: http://localhost:$PORT"
echo "Kapatmak için bu pencereyi kapat."
( for _ in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PORT" && break; sleep 1; done; open "http://localhost:$PORT" ) &
npx next dev -p "$PORT"
