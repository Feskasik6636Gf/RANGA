#!/bin/sh
cd /home/user/RANGA
while true; do
  left=0
  for f in videos/*; do
    v=$(basename "$f" | cut -d. -f1)
    [ -f "analysis/overview/${v}/index.json" ] && continue
    left=1
    if [ -f "analysis/metrics/${v}_stage2.json" ]; then
      nice -n 5 python3 tools/overview.py "$f" analysis/metrics analysis/overview >> analysis/logs/overview.log 2>&1
      echo "OVERVIEW $v $(date +%H:%M)" >> analysis/logs/ready.log
    fi
  done
  [ $left = 0 ] && break
  sleep 30
done
