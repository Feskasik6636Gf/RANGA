#!/bin/bash
# render.sh <sb.json> <mix.wav> <out.mp4> [--range a-b] — рендер Remotion (1080p30, h264 crf 18) + мукс звука (aac 192k, stereo 48k)
set -e
SB=$(readlink -f "$1"); AUD=$(readlink -f "$2"); OUT=$(readlink -f -m "$3"); shift 3
HERE="$(cd "$(dirname "$0")" && pwd)"; ENG="$HERE/../engine"
CH=${DOKON_CHROME:-$(ls /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null | head -1)}
CONC=${DOKON_CONCURRENCY:-$(( $(nproc) > 4 ? 4 : $(nproc) ))}
TMPV="${OUT%.mp4}_silent.mp4"
cd "$ENG"
npx remotion render src/index.ts Video "$TMPV" --props="$SB" --codec=h264 --crf=18 --pixel-format=yuv420p --concurrency=$CONC \
  ${CH:+--browser-executable=$CH --chrome-mode=headless-shell} --log=error --image-format=jpeg --jpeg-quality=95 "$@"
if [ -n "$AUD" ] && [ -f "$AUD" ]; then
  ffmpeg -v error -y -i "$TMPV" -i "$AUD" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$OUT"
  rm -f "$TMPV"
else mv "$TMPV" "$OUT"; fi
echo "RENDERED $OUT"
