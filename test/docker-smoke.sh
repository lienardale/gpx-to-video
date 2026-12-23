#!/usr/bin/env bash
# Builds the image, renders a short route with fake street images, and checks
# the three videos. Needs Docker, curl and jq.
set -euo pipefail
cd "$(dirname "$0")/.."

image=gpx-to-video:smoke
name=gpx-to-video-smoke-$$
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

docker build -q -t "$image" .
docker run -d --name "$name" -p 127.0.0.1::8787 \
  -e MAPILLARY_ACCESS_TOKEN=fake \
  -e NODE_OPTIONS="--import /app/fake-imagery.mjs" \
  -v "$PWD/test/fake-imagery.mjs:/app/fake-imagery.mjs:ro" \
  "$image" >/dev/null
url="http://$(docker port "$name" 8787/tcp | head -1)"

curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null "$url/new"

id=$(curl -sf -F "file=@test/route.gpx" -F 'settings={"sampleMeters":50,"outputFps":24}' "$url/api/jobs" | jq -r .jobId)
for _ in $(seq 90); do
  status=$(curl -sf "$url/api/jobs/$id/status")
  stage=$(jq -r .stage <<<"$status")
  [[ $stage == done || $stage == failed ]] && break
  sleep 1
done
if [[ $stage != done ]]; then
  jq . <<<"$status"
  docker logs "$name"
  exit 1
fi

jq -c '{message, imageryStats, outputs}' <<<"$status"
for variant in base x5 x10; do
  codec=$(docker exec "$name" ffprobe -v error -select_streams v:0 \
    -show_entries stream=codec_name,width,height -of csv=p=0 "/app/data/jobs/$id/$variant.mp4")
  echo "$variant: $codec"
  [[ $codec == h264,1920,1080 ]]
done
range=$(curl -s -o /dev/null -w '%{http_code}' -H 'Range: bytes=0-99' "$url/api/videos/$id/stream?variant=x5")
[[ $range == 206 ]]
echo "Rendered and streamed."
