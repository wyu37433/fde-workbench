#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then
  echo "请先安装 Node.js 24，然后重新打开。"
  exit 1
fi
if [ ! -f .env ]; then cp .env.example .env; fi
if [ ! -x node_modules/.bin/next ]; then npm ci; fi
url="http://127.0.0.1:3217"
if curl --silent --fail --max-time 2 "$url/api/health" | grep -q 'llmConfigured'; then
  open "$url/"
  exit 0
fi
echo "本地工作台 $url/   停止服务请按 Control+C"
(
  for attempt in {1..60}; do
    if curl --silent --fail --max-time 4 "$url/api/health" | grep -q 'llmConfigured'; then
      open "$url/"
      exit 0
    fi
    sleep 1
  done
) &
exec npm run dev -- -p 3217
