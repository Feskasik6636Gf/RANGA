#!/usr/bin/env python3
"""Помощник для осмотра кадров (этап 4).

  python3 tools/frames.py png   <video> <frame|mm:ss:ff> <out.png> [--full]
      один кадр в PNG (по умолчанию 960x540; --full = исходное разрешение)
  python3 tools/frames.py strip <video> <start frame|mm:ss:ff> <count> <out.jpg> [--cols 5] [--w 384]
      серия подряд идущих кадров (10–15) в один лист с таймкодами
  python3 tools/frames.py crop  <video> <frame|mm:ss:ff> <x> <y> <w> <h> <out.png>
      фрагмент кадра в исходном разрешении (x,y,w,h в пикселях 1920x1080), увеличен x2
Номер кадра = индекс кадра в покадровом CSV (analysis/metrics/<vid>_frames.csv).
"""
import sys, json, subprocess
from fractions import Fraction
import numpy as np
import cv2


def probe(path):
    s = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                                            'stream=width,height,r_frame_rate', '-of', 'json', path]))['streams'][0]
    return s['width'], s['height'], Fraction(s['r_frame_rate'])


def parse_idx(x, fps):
    if ':' in str(x):
        m, s, f = [int(v) for v in x.split(':')]
        return int(round((m * 60 + s) * float(fps))) + f if float(fps).is_integer() else int(round((m * 60 + s + f / round(float(fps))) * float(fps)))
    return int(x)


def tc(i, fps):
    t = float(i / fps); n = int(round(float(fps)))
    f = min(n - 1, int(round((t - int(t)) * n)))
    return f'{int(t // 60):02d}:{int(t % 60):02d}:{f:02d}'


def grab(path, idx, count, w, h):
    W0, H0, fps = probe(path)
    ss = max(0.0, (idx - 0.5) / float(fps))
    cmd = ['ffmpeg', '-v', 'error', '-ss', f'{ss:.6f}', '-i', path, '-frames:v', str(count), '-fps_mode', 'passthrough',
           '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-']
    raw = subprocess.check_output(cmd)
    n = len(raw) // (w * h * 3)
    return [np.frombuffer(raw[k * w * h * 3:(k + 1) * w * h * 3], np.uint8).reshape(h, w, 3) for k in range(n)], fps


def label(img, text):
    lab = np.full((18, img.shape[1], 3), 20, np.uint8)
    cv2.putText(lab, text, (4, 13), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
    return np.vstack([img, lab])


def main():
    a = sys.argv[1:]
    cmd, path = a[0], a[1]
    W0, H0, fps = probe(path)
    if cmd == 'png':
        idx = parse_idx(a[2], fps)
        full = '--full' in a
        w, h = (W0, H0) if full else (960, 540)
        fr, _ = grab(path, idx, 1, w, h)
        cv2.imwrite(a[3], fr[0]); print(a[3], 'frame', idx, tc(idx, fps))
    elif cmd == 'strip':
        idx = parse_idx(a[2], fps); cnt = int(a[3]); out = a[4]
        cols = int(a[a.index('--cols') + 1]) if '--cols' in a else 5
        w = int(a[a.index('--w') + 1]) if '--w' in a else 384
        h = int(round(w * 9 / 16 / 2) * 2)
        frs, _ = grab(path, idx, cnt, w, h)
        tiles = [label(f, f'#{idx + k}  {tc(idx + k, fps)}') for k, f in enumerate(frs)]
        while len(tiles) % cols:
            tiles.append(np.zeros_like(tiles[0]))
        rows = [np.hstack(tiles[r * cols:(r + 1) * cols]) for r in range(len(tiles) // cols)]
        cv2.imwrite(out, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 92]); print(out, len(frs), 'frames from', tc(idx, fps))
    elif cmd == 'crop':
        idx = parse_idx(a[2], fps); x, y, w, h = map(int, a[3:7]); out = a[7]
        fr, _ = grab(path, idx, 1, 1920, 1080)
        c = fr[0][y:y + h, x:x + w]
        c = cv2.resize(c, (c.shape[1] * 2, c.shape[0] * 2), interpolation=cv2.INTER_NEAREST)
        cv2.imwrite(out, c); print(out, 'frame', idx, tc(idx, fps))


if __name__ == '__main__':
    main()
