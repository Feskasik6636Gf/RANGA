# usage: mont.sh video t_start t_end name  -> 3 frames (start, mid, end) 640x360 side by side
v=$1; a=$2; b=$3; n=$4; m=$(python3 -c "print(($a+$b)/2)"); R=/home/user/RANGA
for t in $a $m $b; do ffmpeg -v error -y -ss $t -i $R/videos/$v.webm -frames:v 1 -vf scale=640:360 /tmp/m_$t.png; done
ffmpeg -v error -y -i /tmp/m_$a.png -i /tmp/m_$m.png -i /tmp/m_$b.png -filter_complex hstack=3 $R/analysis/evidence/verify/${v}_$n.png; rm /tmp/m_*.png
