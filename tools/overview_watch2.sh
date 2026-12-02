#!/bin/sh
cd /home/user/RANGA
for n in 18 16 15 14 13 12 11 10 09 08 06 05 04 03 01; do
  v=video_$n
  [ -f "analysis/overview/${v}/index.json" ] && continue
  f=$(ls videos/${v}.* | head -1)
  while [ ! -f "analysis/metrics/${v}_stage2.json" ]; do sleep 20; done
  [ -f "analysis/overview/${v}/index.json" ] && continue
  nice -n 5 python3 tools/overview.py "$f" analysis/metrics analysis/overview >> analysis/logs/overview2.log 2>&1
  echo "OVERVIEW2 $v $(date +%H:%M)" >> analysis/logs/ready.log
done
