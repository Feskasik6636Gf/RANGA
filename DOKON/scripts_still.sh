#!/bin/bash
# still.sh <Composition> <out.png> [props-json]  — рендер одного кадра (для model sheets / проверки)
cd "$(dirname "$0")/engine"
CH=${DOKON_CHROME:-$(ls /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null | head -1)}
npx remotion still src/index.ts "$1" "$2" --props="${3:-{\}}" ${CH:+--browser-executable=$CH --chrome-mode=headless-shell} --log=error
