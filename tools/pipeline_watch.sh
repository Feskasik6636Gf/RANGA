#!/bin/sh
# Ждёт окончания этапа 1 по каждому ролику и запускает этап 2 + контактные листы.
cd /home/user/RANGA
while true; do
  left=0
  for f in videos/*; do
    v=$(basename "$f" | cut -d. -f1)
    if [ -f "analysis/frames/${v}_sheets.json" ]; then continue; fi
    left=1
    if [ -f "analysis/metrics/${v}_scenedetect.json" ]; then
      nice -n 5 python3 tools/cuts_and_candidates.py analysis/metrics "$v" >> analysis/logs/stage2.log 2>&1 && \
      nice -n 5 python3 tools/sheets.py "$f" analysis/metrics analysis/frames >> analysis/logs/sheets.log 2>&1
      echo "READY $v $(date +%H:%M)" >> analysis/logs/ready.log
    fi
  done
  [ $left = 0 ] && break
  sleep 30
done
