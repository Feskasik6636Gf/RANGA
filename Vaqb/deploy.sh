#!/usr/bin/env bash
# IYA2D: развёртывание движка в рабочую папку одной командой.
#   bash "<папка скилла>/deploy.sh"            # из корня проекта/репозитория
# Делает: копирует движок, ставит зависимости, синтезирует звуки, кладёт workflow рендера, запускает самопроверку.
set -u
SK="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
W="$(pwd)"
say(){ printf '\n\033[1m== %s\033[0m\n' "$*"; }

say "1/6 Движок"
if [ -f "$W/engine/director.js" ] && [ "$(cat "$W/engine/.iya2d_version" 2>/dev/null)" = "$(cat "$SK/engine/.iya2d_version" 2>/dev/null)" ]; then
  echo "уже развёрнут (версия $(cat "$W/engine/.iya2d_version" 2>/dev/null))"
else
  mkdir -p "$W/engine" "$W/sfx" "$W/projects" "$W/renders"
  # копируем поверх (проекты и звуки не трогаем)
  cp -r "$SK/engine/." "$W/engine/"
  echo "движок скопирован (версия $(cat "$SK/engine/.iya2d_version" 2>/dev/null))"
fi
cp "$SK/templates/RULES.md" "$W/RULES.md" 2>/dev/null

say "2/6 Workflow рендера (GitHub Actions)"
mkdir -p "$W/.github/workflows"
cp -f "$SK/templates/render.yml" "$W/.github/workflows/render.yml" && echo ".github/workflows/render.yml готов"

say "3/6 .gitignore"
touch "$W/.gitignore"
for l in "node_modules/" "projects/*/build/" "__pycache__/"; do grep -qxF "$l" "$W/.gitignore" || echo "$l" >> "$W/.gitignore"; done
echo "ok"

say "4/6 Зависимости Node"
cd "$W/engine" || exit 1
if node -e "require('playwright');require('three')" 2>/dev/null; then echo "playwright и three уже есть"
else npm install --no-audit --no-fund 2>&1 | tail -2; fi
# браузер: в облаке Claude Code Chromium уже стоит (/opt/pw-browsers/chromium)
if [ ! -x /opt/pw-browsers/chromium ] && [ -z "${PW_CHROMIUM:-}" ]; then
  npx playwright install chromium 2>&1 | tail -2 || true
fi

say "5/6 Зависимости Python"
python3 -c "import numpy, PIL" 2>/dev/null || pip install -q numpy pillow 2>&1 | tail -1
if [ "${IYA2D_SKIP_WHISPER:-0}" != "1" ]; then python3 -c "import faster_whisper" 2>/dev/null || pip install -q faster-whisper 2>&1 | tail -1 || echo "faster-whisper не установился: расшифровка озвучки недоступна (нужен только для шага «тайминги»)"; else echo "faster-whisper пропущен (IYA2D_SKIP_WHISPER=1)"; fi

say "6/6 Звуки и самопроверка"
[ "$(ls "$W/sfx" 2>/dev/null | wc -l)" -ge 70 ] || python3 sfx.py ../sfx >/dev/null 2>&1
node doctor.js
rc=$?
echo
[ $rc -eq 0 ] && echo "Готово. Дальше: положи озвучку в projects/<имя>/ и работай по SKILL.md." || echo "Есть проблемы — см. подсказки выше."
exit $rc
