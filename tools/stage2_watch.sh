#!/bin/sh
# Только этап 2 (склейки/кандидаты/графики) для роликов, у которых готов этап 1. Без полных листов.
cd /home/user/RANGA
while true; do
  left=0
  for f in videos/*; do
    v=$(basename "$f" | cut -d. -f1)
    [ -f "analysis/metrics/${v}_stage2.json" ] && continue
    left=1
    if [ -f "analysis/metrics/${v}_scenedetect.json" ]; then
      nice -n 5 python3 tools/cuts_and_candidates.py analysis/metrics "$v" >> analysis/logs/stage2.log 2>&1
      echo "STAGE2 $v $(date +%H:%M)" >> analysis/logs/ready.log
    fi
  done
  [ $left = 0 ] && break
  sleep 30
done
