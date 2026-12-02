#!/bin/bash
# DOKON setup: ставит всё, что нужно скилу. Идемпотентно. Печатает итог: что подключилось, что нет и чем заменено.
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/.."; V="$ROOT/vendor"; mkdir -p "$V"; REP="$ROOT/vendor/setup_report.txt"; : > "$REP"
ok(){ echo "[OK]   $*" | tee -a "$REP"; }; no(){ echo "[FAIL] $*" | tee -a "$REP"; }; fb(){ echo "[FALLBACK] $*" | tee -a "$REP"; }
# 1. Node + Remotion
if command -v node >/dev/null; then (cd "$ROOT/engine" && { [ -d node_modules/remotion ] || npm ci --no-audit --no-fund >/dev/null 2>&1 || npm install --no-audit --no-fund >/dev/null 2>&1; }) && ok "Remotion $(cd "$ROOT/engine" && node -p "require('remotion/package.json').version") (лицензия Remotion: бесплатно для индивидуалов и небольших команд, иначе платная — https://remotion.pro/license)" || no "npm install (Remotion)"; else no "node не найден — поставьте Node 20+"; fi
# 2. Браузер для рендера
CH=${DOKON_CHROME:-$(ls /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null | head -1)}
if [ -n "$CH" ]; then ok "Chromium headless-shell: $CH"; else (cd "$ROOT/engine" && npx remotion browser ensure >/dev/null 2>&1) && ok "Chrome for Remotion скачан" || no "нет браузера для рендера (npx remotion browser ensure)"; fi
# 3. remotion-best-practices (официальные скилы Remotion; в репозитории нет LICENSE → не копируем в наш репозиторий, клонируем при установке)
if [ ! -d "$V/remotion-skills/skills" ]; then git clone --depth 1 https://github.com/remotion-dev/skills "$V/remotion-skills" >/dev/null 2>&1; fi
[ -d "$V/remotion-skills/skills/remotion-best-practices" ] && ok "remotion-best-practices → vendor/remotion-skills/skills/remotion-best-practices (читать перед правкой движка)" || fb "remotion-best-practices не клонировался; полагаемся на документацию remotion.dev"
# 4. ffmpeg
command -v ffmpeg >/dev/null && ok "ffmpeg $(ffmpeg -version | head -1 | cut -d' ' -f3)" || no "ffmpeg не найден (apt-get install ffmpeg)"
# 5. Python: faster-whisper, whisperx, numpy, opencv
python3 - <<'PY' 2>&1 | sed 's/^/       /'
import importlib
for m in ('numpy','cv2','faster_whisper','whisperx'):
    try: importlib.import_module(m); print('py ok:',m)
    except Exception as e: print('py MISSING:',m)
PY
python3 -c "import numpy,cv2" 2>/dev/null || pip install -q numpy opencv-python-headless >/dev/null 2>&1
python3 -c "import faster_whisper" 2>/dev/null || pip install -q faster-whisper >/dev/null 2>&1
python3 -c "import whisperx" 2>/dev/null || pip install -q whisperx >/dev/null 2>&1
python3 -c "import faster_whisper" 2>/dev/null && ok "faster-whisper (MIT) — запасной ASR" || no "faster-whisper"
if python3 -c "import whisperx" 2>/dev/null; then
  NLTK_ALLOW_PROXIED_URLOPEN=1 python3 -c "import nltk; nltk.download('punkt_tab', quiet=True)" >/dev/null 2>&1
  ok "WhisperX (BSD-2) — основной ASR с выравниванием по словам (если выравнивание языка не скачалось, transcribe.py сам падает на faster-whisper)"
else fb "WhisperX не установился → transcribe.py использует faster-whisper (word_timestamps)"; fi
# 6. Rhubarb Lip Sync (MIT)
if [ ! -x "$V/rhubarb/rhubarb" ]; then
  if command -v cmake >/dev/null && command -v g++ >/dev/null; then
    git clone --depth 1 https://github.com/DanielSWolf/rhubarb-lip-sync "$V/rhubarb-src" >/dev/null 2>&1 && \
    sed -i 's/^cmake_policy(SET CMP0167 OLD).*/if(POLICY CMP0167)\n  cmake_policy(SET CMP0167 OLD)\nendif()/' "$V/rhubarb-src/rhubarb/CMakeLists.txt" && \
    (mkdir -p "$V/rhubarb-src/build" && cd "$V/rhubarb-src/build" && cmake ../rhubarb -DCMAKE_BUILD_TYPE=Release >/dev/null 2>&1 && make -j"$(nproc)" rhubarb >/dev/null 2>&1) ; 
    if [ -x "$V/rhubarb-src/build/rhubarb/rhubarb" ]; then mkdir -p "$V/rhubarb"; cp "$V/rhubarb-src/build/rhubarb/rhubarb" "$V/rhubarb/"; cp -r "$V/rhubarb-src/build/rhubarb/res" "$V/rhubarb/"; fi
  fi
fi
if [ -x "$V/rhubarb/rhubarb" ]; then ok "Rhubarb Lip Sync (MIT) → vendor/rhubarb/rhubarb"; else fb "Rhubarb не собрался (нужны cmake, g++, libboost-dev) → lipsync.py использует запасной маппер «слова + огибающая громкости»"; fi
# 7. Озвучка для тестов (синтетическая): espeak-ng
command -v espeak-ng >/dev/null && ok "espeak-ng (для тестовой озвучки)" || fb "espeak-ng нет (apt-get install espeak-ng) — нужен только для тестов без своей озвучки"
# 8. Симлинк скила
PROJ="$(cd "$ROOT/.." && pwd)"; mkdir -p "$PROJ/.claude/skills"; [ -e "$PROJ/.claude/skills/DOKON" ] || ln -s ../../DOKON "$PROJ/.claude/skills/DOKON" && ok "скил подключён: .claude/skills/DOKON"
echo; echo "Отчёт: $REP"
