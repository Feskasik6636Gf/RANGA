#!/usr/bin/env python3
"""AGH VQIS / MITSU (qoe.agh.edu.pl) в исходном разрешении на окне кадров — сверка кандидатов.
  python3 tools/mitsu_window.py <video> <start_frame> <count> <out.csv>
Колонки MITSU: Blockiness, SA (spatial activity), Letterbox, Pillarbox, Blockloss, Blur, TA (temporal activity),
Blackout, Freezing, Exposure(bri), Contrast, Interlace, Noise, Slice, Flickering. Номер кадра пересчитан в индекс ролика.
4K приводится к 1920x1080.
"""
import sys, os, json, subprocess, tempfile, shutil
from fractions import Fraction

vp, st, cnt, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
s = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', vp]))['streams'][0]
fps = Fraction(s['r_frame_rate'])
W, H = (1920, 1080) if s['width'] > 1920 else (s['width'], s['height'])
d = tempfile.mkdtemp(dir='/tmp/claude-0')
fifo = os.path.join(d, 'in.yuv'); os.mkfifo(fifo)
ss = max(0.0, (st - 0.5) / float(fps))
ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', f'{ss:.6f}', '-i', vp, '-frames:v', str(cnt), '-fps_mode', 'passthrough', '-vf', f'scale={W}:{H}:flags=area',
                       '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-y', fifo], stderr=subprocess.DEVNULL)
subprocess.run(['/opt/tools/agh/mitsuLinuxMultithread', fifo, str(W), str(H), str(round(float(fps))), str(cnt)], cwd=d, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
ff.wait()
rows = open(os.path.join(d, 'metricsResultsCSV.csv')).read().splitlines()
hdr = ['frame', 'Blockiness', 'SA', 'Letterbox', 'Pillarbox', 'Blockloss', 'Blur', 'TA', 'Blackout', 'Freezing', 'Exposure', 'Contrast', 'Interlace', 'Noise', 'Slice', 'Flickering']
seen = set()
with open(out, 'w') as f:
    f.write(','.join(hdr) + '\n')
    for r in rows[1:]:
        p = r.split()
        if len(p) < 16 or p[0] in seen:
            continue
        seen.add(p[0])
        f.write(','.join([str(st + int(p[0]))] + p[1:16]) + '\n')
shutil.rmtree(d)
print(out, len(seen), 'frames')
