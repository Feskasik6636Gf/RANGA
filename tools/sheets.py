#!/usr/bin/env python3
"""Этап 4: контактные листы для осмотра глазами. Один последовательный декод ролика.
  grid/  — плотная сетка: 1 кадр каждые 0,5 с, 20 кадров на лист (5x4), 384x216
  cuts/  — каждая склейка: 6 кадров до + кадр склейки + 6 после (13 кадров в ряд, 128x72), 8 склеек на лист;
           кадр склейки в красной рамке
  cand/  — каждый кандидат в аномалию: кадры от start-3 до end+3 (до 15 кадров), 224x126, 7 в ряд
Использование: python3 tools/sheets.py <video> <metrics_dir> <out_dir>
"""
import sys, os, json, subprocess
from fractions import Fraction
import numpy as np
import pandas as pd
import cv2

vpath, mdir, odir = sys.argv[1:4]
vid = os.path.splitext(os.path.basename(vpath))[0]
sd = json.load(open(os.path.join(mdir, f'{vid}_scenedetect.json')))
fps_frac = Fraction(sd['fps_frac']); fps = float(fps_frac); fpsN = int(round(fps)); N = sd['frames']
cuts = pd.read_csv(os.path.join(mdir, f'{vid}_cuts.csv'))
cuts = cuts[cuts.confident].reset_index(drop=True)
cand = pd.read_csv(os.path.join(mdir, f'{vid}_candidates.csv'))
# массовый периодический шаблон (дубли кадров через равный шаг = каденция 24->30 и т.п.):
# в листы попадает ровная выборка 24 примеров, полный список остаётся в CSV
_d = cand[cand.type.str.startswith('дубль')]
if len(_d) > 40:
    keep = set(_d.index[np.linspace(0, len(_d) - 1, 24).round().astype(int)])
    cand = cand[~cand.type.str.startswith('дубль') | cand.index.isin(keep)].reset_index(drop=True)
    open(os.path.join(odir, f'{vid}_cand_sampling.txt'), 'w').write(f'дубль кадра посреди движения: {len(_d)} кандидатов, в листах выборка 24 (ровно по времени); полный список в metrics/{vid}_candidates.csv\n')
for d in ('grid', 'cuts', 'cand'):
    os.makedirs(os.path.join(odir, d), exist_ok=True)

def tc(i):
    t = float(i / fps_frac)
    f = min(fpsN - 1, int(round((t - int(t)) * fpsN)))
    return f'{int(t // 60):02d}:{int(t % 60):02d}:{f:02d}'

MAP = [('жёсткая', 'hard cut'), ('плавный', 'gradual/dissolve?'), ('слабое', 'weak trigger'), ('вспышка', 'flash?'), ('уход', 'fade black'),
       ('скачок яркости', 'luma jump in shot'), ('мерцание', 'flicker?'), ('скачок цвета', 'color/WB jump in shot'), ('внезапное размытие', 'sudden blur'),
       ('рывок камеры', 'camera jerk'), ('дубль кадра', 'dup frame mid-motion'), ('стоп-кадр', 'freeze >=1s'), ('план из 1', '1-2 frame shot'),
       ('пересвет', 'overexposed shot'), ('провал', 'crushed blacks shot'), ('блочность', 'blockiness'), ('полосы', 'banding'), ('шум', 'noise'),
       ('сильная смена', 'light/color change between shots'), ('короткая чернота', 'short black')]
def asc(s):
    s = str(s)
    for k, v in MAP:
        if s.startswith(k):
            return v
    return s.encode('ascii', 'ignore').decode()

def lab(img, text, color=(255, 255, 255), h=16, scale=0.4):
    l = np.full((h, img.shape[1], 3), 25, np.uint8)
    cv2.putText(l, text, (3, h - 4), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 1, cv2.LINE_AA)
    return np.vstack([img, l])

# что нужно
grid_idx = sorted(set(int(round(k * fps / 2)) for k in range(int(N / fps * 2) + 1) if int(round(k * fps / 2)) < N))
cut_win = {}
for ci, c in cuts.iterrows():
    for d in range(-6, 7):
        j = int(c.frame) + d
        if 0 <= j < N:
            cut_win.setdefault(j, []).append(ci)
cand_win = {}
cand_ranges = []
SHOT_LEVEL = ('пересвет', 'провал')
for k, c in cand.iterrows():
    a = max(0, int(c.start_frame) - 3); b = min(N - 1, int(c.end_frame) + 3)
    t = str(c.type)
    if t.startswith(SHOT_LEVEL):
        m = (int(c.start_frame) + int(c.end_frame)) // 2
        fr = [max(0, int(c.start_frame) + 1), m, max(0, int(c.end_frame) - 1)]
    elif t.startswith('сильная смена'):
        e = int(c.end_frame); fr = [j for j in range(e - 2, e + 2) if 0 <= j < N]
    elif b - a + 1 > 15:
        # длинный кандидат: начало (8 кадров) + конец (7 кадров)
        fr = list(range(a, a + 8)) + list(range(b - 6, b + 1))
    else:
        fr = list(range(a, b + 1))
    cand_ranges.append(fr)
    for j in fr:
        cand_win.setdefault(j, []).append(k)
need = set(grid_idx) | set(cut_win) | set(cand_win)

GW, GH = 384, 216
store = {}
cmd = ['ffmpeg', '-v', 'error', '-i', vpath, '-fps_mode', 'passthrough', '-vf', f'scale={GW}:{GH}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-']
p = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=10 ** 7)
fs = GW * GH * 3
i = 0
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

# grid: 20 на лист
n_grid = 0
for s in range(0, len(grid_idx), 20):
    chunk = grid_idx[s:s + 20]
    tiles = [lab(get(j), f'{tc(j)}  #{j}') for j in chunk]
    while len(tiles) % 5:
        tiles.append(np.zeros_like(tiles[0]))
    sheet = np.vstack([np.hstack(tiles[r * 5:(r + 1) * 5]) for r in range(len(tiles) // 5)])
    cv2.imwrite(os.path.join(odir, 'grid', f'{vid}_grid_{s // 20 + 1:03d}_{tc(chunk[0]).replace(":", "-")}.jpg'), sheet, [cv2.IMWRITE_JPEG_QUALITY, 88])
    n_grid += 1

# cuts: 8 склеек на лист
CW, CH = 128, 72
n_cut = 0
for s in range(0, len(cuts), 8):
    rows = []
    for ci in range(s, min(s + 8, len(cuts))):
        c = cuts.iloc[ci]; f0 = int(c.frame)
        tl = []
        for d in range(-6, 7):
            j = f0 + d
            im = cv2.resize(get(j), (CW, CH), interpolation=cv2.INTER_AREA)
            if d == 0:
                cv2.rectangle(im, (0, 0), (CW - 1, CH - 1), (0, 0, 255), 2)
            tl.append(im)
        row = np.hstack(tl)
        kind = asc(c.kind)
        rows.append(lab(row, f'cut #{ci + 1}  {c.tc}  frame {f0}  [{kind}]  ssim={c.ssim_prev}', h=16, scale=0.42))
    sheet = np.vstack(rows)
    cv2.imwrite(os.path.join(odir, 'cuts', f'{vid}_cuts_{s // 8 + 1:03d}_{cuts.iloc[s].tc.replace(":", "-")}.jpg'), sheet, [cv2.IMWRITE_JPEG_QUALITY, 90])
    n_cut += 1

# candidates: по 3 на лист, 7 кадров в ряд 224x126
AW, AH = 224, 126
n_cand = 0
blocks = []
for k, fr in enumerate(cand_ranges):
    c = cand.iloc[k]
    tl = [lab(cv2.resize(get(j), (AW, AH), interpolation=cv2.INTER_AREA), f'{tc(j)} #{j}', h=14, scale=0.36) for j in fr]
    while len(tl) % 7:
        tl.append(np.zeros_like(tl[0]))
    blk = np.vstack([np.hstack(tl[r * 7:(r + 1) * 7]) for r in range(len(tl) // 7)])
    blocks.append(lab(blk, f'cand #{k + 1} {c.start_tc}-{c.end_tc}: {asc(c.type)} | {c.value} | {asc(c.note)[:60]}', h=18, scale=0.45, color=(0, 255, 255)))
page, rows_used, first = [], 0, 0
def flush(page, first):
    global n_cand
    if not page:
        return
    w = max(b.shape[1] for b in page)
    bl = [np.hstack([b, np.zeros((b.shape[0], w - b.shape[1], 3), np.uint8)]) if b.shape[1] < w else b for b in page]
    n_cand += 1
    cv2.imwrite(os.path.join(odir, 'cand', f'{vid}_cand_{n_cand:03d}_{cand.iloc[first].start_tc.replace(":", "-")}.jpg'), np.vstack(bl), [cv2.IMWRITE_JPEG_QUALITY, 90])
for k, blk in enumerate(blocks):
    r = (blk.shape[0] - 18) // (AH + 14)
    if rows_used + r > 8:
        flush(page, first); page, rows_used, first = [], 0, k
    page.append(blk); rows_used += r
flush(page, first)
json.dump(dict(grid_sheets=n_grid, grid_frames=len(grid_idx), cut_sheets=n_cut, cuts=len(cuts), cand_sheets=n_cand, candidates=len(cand), decoded_frames=i),
          open(os.path.join(odir, f'{vid}_sheets.json'), 'w'))
print('DONE', vid, n_grid, n_cut, n_cand, 'decoded', i)
