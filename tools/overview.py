#!/usr/bin/env python3
"""ПОВЕРХНОСТНЫЙ осмотр ролика (облегчённый вариант этапа 4). Один последовательный декод.
Делает в analysis/overview/<vid>/:
  ov_NN.jpg   — обзорные листы: 1 кадр каждые 5 с (8x6 = 48 кадров на лист, 240x135)
  anom_NN.jpg — самые сильные кандидаты в аномалии каждого типа (до 32 шт.), полоса из 7 кадров каждая
  cuts_NN.jpg — выборка склеек: все «вспышка/плавный/слабое» (до 10) + 10 равномерно выбранных жёстких, по 13 кадров (-6..+6)
  index.json  — что именно показано (таймкоды, типы)
Использование: python3 tools/overview.py <video> <metrics_dir> <out_dir>
"""
import sys, os, json, subprocess
from fractions import Fraction
import numpy as np
import pandas as pd
import cv2

vpath, mdir, odir = sys.argv[1:4]
vid = os.path.splitext(os.path.basename(vpath))[0]
od = os.path.join(odir, vid); os.makedirs(od, exist_ok=True)
sd = json.load(open(os.path.join(mdir, f'{vid}_scenedetect.json')))
fps_frac = Fraction(sd['fps_frac']); fps = float(fps_frac); fpsN = int(round(fps)); N = sd['frames']
cuts = pd.read_csv(os.path.join(mdir, f'{vid}_cuts.csv')); cuts = cuts[cuts.confident].reset_index(drop=True)
cand = pd.read_csv(os.path.join(mdir, f'{vid}_candidates.csv'))

def tc(i):
    t = float(i / fps_frac); f = min(fpsN - 1, int(round((t - int(t)) * fpsN)))
    return f'{int(t // 60):02d}:{int(t % 60):02d}:{f:02d}'

MAP = [('жёсткая', 'hard cut'), ('плавный', 'gradual?'), ('слабое', 'weak?'), ('вспышка', 'flash?'), ('уход', 'fade black'),
       ('скачок яркости', 'luma jump'), ('мерцание', 'flicker?'), ('скачок цвета', 'color jump'), ('внезапное размытие', 'sudden blur'),
       ('рывок камеры', 'cam jerk'), ('дубль кадра', 'dup frame'), ('стоп-кадр', 'freeze'), ('план из 1', '1-2f shot'),
       ('пересвет', 'overexposed'), ('провал', 'crushed'), ('блочность', 'blockiness'), ('полосы', 'banding'), ('шум', 'noise'),
       ('сильная смена', 'light/color change'), ('короткая чернота', 'short black')]
def asc(s):
    s = str(s)
    for k, v in MAP:
        if s.startswith(k):
            return v
    return s.encode('ascii', 'ignore').decode()

def lab(img, text, h=16, scale=0.4, color=(255, 255, 255)):
    l = np.full((h, img.shape[1], 3), 25, np.uint8)
    cv2.putText(l, text, (3, h - 4), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 1, cv2.LINE_AA)
    return np.vstack([img, l])

# --- выбор
ov_idx = [int(round(k * 5 * fps)) for k in range(int(N / fps / 5) + 1) if int(round(k * 5 * fps)) < N]
QUOTA = [('скачок яркости', 6, lambda d: -d.value.abs()), ('внезапное размытие', 4, lambda d: d.value), ('рывок камеры', 4, lambda d: -d.value),
         ('мерцание', 4, lambda d: -d.value), ('стоп-кадр', 4, lambda d: -d.value), ('блочность', 2, lambda d: -d.value),
         ('полосы', 2, lambda d: -d.value), ('шум', 2, lambda d: -d.value), ('пересвет', 3, lambda d: -d.value), ('провал', 3, lambda d: -d.value),
         ('скачок цвета', 3, lambda d: -d.value), ('план из 1', 5, lambda d: d.start_frame), ('сильная смена', 4, lambda d: -d.value)]
sel = []
for key, q, srt in QUOTA:
    d = cand[cand.type.str.startswith(key)]
    if len(d):
        d = d.assign(_k=srt(d)).sort_values('_k')
        sel += [r for _, r in d.head(q).iterrows()]
sel = sorted(sel, key=lambda r: r.start_frame)[:40]
sel_ranges = []
for r in sel:
    a = max(0, int(r.start_frame) - 3); b = min(N - 1, int(r.end_frame) + 3)
    if str(r.type).startswith(('пересвет', 'провал')):
        fr = [int(r.start_frame) + 1, (int(r.start_frame) + int(r.end_frame)) // 2, int(r.end_frame) - 1]
    elif b - a + 1 > 7:
        fr = list(np.linspace(a, b, 7).round().astype(int))
    else:
        fr = list(range(a, b + 1))
    sel_ranges.append([min(max(0, j), N - 1) for j in fr])
sp = cuts[~cuts.kind.str.startswith('жёсткая') & ~cuts.kind.str.startswith('уход')].head(10)
hard = cuts[cuts.kind.str.startswith('жёсткая')]
hs = hard.iloc[np.linspace(0, len(hard) - 1, min(10, len(hard))).round().astype(int)] if len(hard) else hard
cut_sel = pd.concat([sp, hs]).drop_duplicates('frame').sort_values('frame')
need = set(ov_idx)
for fr in sel_ranges:
    need |= set(fr)
for f0 in cut_sel.frame:
    need |= {min(max(0, int(f0) + d), N - 1) for d in range(-6, 7)}

GW, GH = 240, 135
store = {}
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', vpath, '-fps_mode', 'passthrough', '-vf', f'scale={GW}:{GH}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
                     stdout=subprocess.PIPE, bufsize=10 ** 7)
fs = GW * GH * 3; i = 0
while True:
    b = p.stdout.read(fs)
    if len(b) < fs:
        break
    if i in need:
        store[i] = np.frombuffer(b, np.uint8).reshape(GH, GW, 3).copy()
    i += 1
p.wait()
blank = np.zeros((GH, GW, 3), np.uint8)
get = lambda j: store.get(j, blank)

# --- обзор: 8x6
n_ov = 0
for s in range(0, len(ov_idx), 48):
    ch = ov_idx[s:s + 48]
    tl = [lab(get(j), tc(j), h=14, scale=0.38) for j in ch]
    while len(tl) % 8:
        tl.append(np.zeros_like(tl[0]))
    cv2.imwrite(os.path.join(od, f'ov_{s // 48 + 1:02d}.jpg'), np.vstack([np.hstack(tl[r * 8:(r + 1) * 8]) for r in range(len(tl) // 8)]), [cv2.IMWRITE_JPEG_QUALITY, 86])
    n_ov += 1

# --- аномалии: полоса из 7 кадров, до 8 строк на лист
rows = []
for r, fr in zip(sel, sel_ranges):
    tl = [lab(cv2.resize(get(j), (200, 113), interpolation=cv2.INTER_AREA), f'{tc(j)}', h=13, scale=0.36) for j in fr]
    while len(tl) < 7:
        tl.append(np.zeros_like(tl[0]))
    row = np.hstack(tl)
    rows.append(lab(row, f'{asc(r.type)} | {r.value} | {r.start_tc}-{r.end_tc} | {asc(r.note)[:50]}', h=16, scale=0.42, color=(0, 255, 255)))
n_an = 0
for s in range(0, len(rows), 8):
    cv2.imwrite(os.path.join(od, f'anom_{s // 8 + 1:02d}.jpg'), np.vstack(rows[s:s + 8]), [cv2.IMWRITE_JPEG_QUALITY, 88]); n_an += 1

# --- склейки
crow = []
for _, c in cut_sel.iterrows():
    f0 = int(c.frame)
    tl = []
    for d in range(-6, 7):
        im = cv2.resize(get(min(max(0, f0 + d), N - 1)), (128, 72), interpolation=cv2.INTER_AREA)
        if d == 0:
            cv2.rectangle(im, (0, 0), (127, 71), (0, 0, 255), 2)
        tl.append(im)
    crow.append(lab(np.hstack(tl), f'{asc(c.kind)}  {c.tc}  ssim={c.ssim_prev}', h=16, scale=0.42))
n_cu = 0
for s in range(0, len(crow), 10):
    cv2.imwrite(os.path.join(od, f'cuts_{s // 10 + 1:02d}.jpg'), np.vstack(crow[s:s + 10]), [cv2.IMWRITE_JPEG_QUALITY, 88]); n_cu += 1

json.dump(dict(video=vid, overview_sheets=n_ov, overview_frames=len(ov_idx), anomaly_sheets=n_an, anomalies_shown=len(sel),
               cut_sheets=n_cu, cuts_shown=len(cut_sel), cuts_total=len(cuts), candidates_total=len(cand), frames=i,
               anomalies=[dict(type=r.type, tc=f'{r.start_tc}-{r.end_tc}', value=float(r.value)) for r in sel]),
          open(os.path.join(od, 'index.json'), 'w'), ensure_ascii=False)
print('DONE', vid, 'ov', n_ov, 'anom', n_an, '(', len(sel), ')', 'cuts', n_cu, '(', len(cut_sel), ')')
