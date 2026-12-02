#!/usr/bin/env python3
"""Этап 1: покадровый анализ ВСЕХ кадров ролика (реальный fps, без пропусков).

Один декод через ffmpeg (yuv420p, исходное разрешение для 1080p; 4K уменьшается до 1080p),
параллельно в том же ffmpeg-процессе: signalstats + scdet + freezedetect + blackdetect
(независимая сверка). PySceneDetect (ContentDetector + AdaptiveDetector) получает те же кадры.

Выход: analysis/metrics/<vid>_frames.csv, <vid>_scenedetect.csv, <vid>_ffmpeg_meta.txt, <vid>_ffmpeg_log.txt
"""
import sys, os, json, subprocess, time, math, csv
from fractions import Fraction
import numpy as np
import cv2
from scenedetect.detectors import ContentDetector, AdaptiveDetector
from scenedetect import FrameTimecode

cv2.setNumThreads(1)

vid_path = sys.argv[1]
out_dir = sys.argv[2]
vid = os.path.splitext(os.path.basename(vid_path))[0]
os.makedirs(out_dir, exist_ok=True)

pr = json.loads(subprocess.check_output([
    'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,r_frame_rate,avg_frame_rate', '-of', 'json', vid_path]))['streams'][0]
W0, H0 = pr['width'], pr['height']
fps_frac = Fraction(pr['r_frame_rate'])
fps = float(fps_frac)
# аналитическое разрешение: 1080p (4K приводим к 1080p)
if W0 > 1920:
    W, H = 1920, 1080
    scale_main = f'scale={W}:{H}:flags=area,'
else:
    W, H = W0, H0
    scale_main = ''

meta_file = os.path.join(out_dir, f'{vid}_ffmpeg_meta.txt')
log_file = os.path.join(out_dir, f'{vid}_ffmpeg_log.txt')
fc = (f"[0:v]{scale_main}split=2[a][b];"
      f"[a]scale=480:270:flags=area,signalstats=stat=tout+vrep+brng,scdet=threshold=8,"
      f"freezedetect=n=0.001:d=0.15,blackdetect=d=0.04:pic_th=0.95:pix_th=0.08,"
      f"metadata=mode=print:file={meta_file}[a2]")
cmd = ['ffmpeg', '-v', 'info', '-nostats', '-i', vid_path, '-filter_complex', fc,
       '-map', '[b]', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', 'pipe:1',
       '-map', '[a2]', '-f', 'null', '-']
logf = open(log_file, 'w')
proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=logf, bufsize=10**8)

fsize = W * H * 3 // 2
lw, lh = 480, 270      # цвет/яркость/насыщенность
sw, sh = 320, 180      # SSIM
fw, fh = 256, 144      # оптический поток
mw, mh = 960, 540      # резкость/шум/полосы

M709 = np.array([[255/219, 0, 1.5748*255/224], [255/219, -0.1873*255/224, -0.4681*255/224], [255/219, 1.8556*255/224, 0]], np.float32)
OFF = np.array([16, 128, 128], np.float32)
def yuv_to_rgb709(Y, U, V):
    yuv = cv2.merge([Y, U, V]).astype(np.float32) - OFF
    return np.clip(cv2.transform(yuv, M709), 0, 255)

C1, C2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
def ssim(a, b):
    a = a.astype(np.float32); b = b.astype(np.float32)
    mu_a = cv2.GaussianBlur(a, (7, 7), 1.5); mu_b = cv2.GaussianBlur(b, (7, 7), 1.5)
    saa = cv2.GaussianBlur(a * a, (7, 7), 1.5) - mu_a ** 2
    sbb = cv2.GaussianBlur(b * b, (7, 7), 1.5) - mu_b ** 2
    sab = cv2.GaussianBlur(a * b, (7, 7), 1.5) - mu_a * mu_b
    m = ((2 * mu_a * mu_b + C1) * (2 * sab + C2)) / ((mu_a ** 2 + mu_b ** 2 + C1) * (saa + sbb + C2))
    return float(m.mean())

# координатная сетка для оценки зума/вращения из потока
gy, gx = np.mgrid[0:fh, 0:fw].astype(np.float32)
gx -= fw / 2; gy -= fh / 2
r2 = (gx ** 2 + gy ** 2).mean()

def blockiness(Y):
    # отношение перепадов на границах 8x8 к перепадам внутри блоков (каждая 2-я строка/столбец)
    dh = cv2.absdiff(Y[::4, 1:], Y[::4, :-1])   # между столбцами c и c+1
    on = dh[:, 7::8].mean()
    off = (dh.sum(dtype=np.int64) - dh[:, 7::8].sum(dtype=np.int64)) / (dh.size - dh[:, 7::8].size)
    dv = cv2.absdiff(Y[1:, ::4], Y[:-1, ::4])
    onv = dv[7::8, :].mean(); offv = (dv.sum(dtype=np.int64) - dv[7::8, :].sum(dtype=np.int64)) / (dv.size - dv[7::8, :].size)
    return float((on + onv + 1e-3) / (off + offv + 1e-3))

def banding(Ym):
    # прокси полос: в гладких зонах (лок. std<2) доля пикселей на "ступеньках" (|grad| 1..3 уровня)
    # при почти нулевых градиентах вокруг -> типичная лестница 8-бит градиента
    f = Ym.astype(np.float32)
    mu = cv2.blur(f, (9, 9)); sd = np.sqrt(np.maximum(cv2.blur(f * f, (9, 9)) - mu * mu, 0))
    smooth = sd < 2.0
    Yi = Ym.astype(np.int16)
    gxm = np.abs(np.diff(Yi, axis=1))[:-1, :]
    gym = np.abs(np.diff(Yi, axis=0))[:, :-1]
    g = np.maximum(gxm, gym)
    sm = smooth[:g.shape[0], :g.shape[1]]
    n = sm.sum()
    if n < 2000:
        return 0.0, float(n) / sm.size
    step = ((g >= 1) & (g <= 3) & sm).sum()
    return float(step) / n, float(n) / sm.size

def noise_est(Ys):
    # Immerkaer (1996) оценка σ шума по лапласиану, только в гладких зонах
    f = Ys.astype(np.float32)
    k = np.array([[1, -2, 1], [-2, 4, -2], [1, -2, 1]], np.float32)
    c = cv2.filter2D(f, -1, k)
    gxs = cv2.Sobel(f, cv2.CV_32F, 1, 0); gys = cv2.Sobel(f, cv2.CV_32F, 0, 1)
    gm = np.abs(gxs) + np.abs(gys)
    thr = np.percentile(gm, 40)
    msk = gm <= thr
    if msk.sum() < 100:
        return float('nan')
    return float(math.sqrt(math.pi / 2) * np.abs(c[msk]).mean() / 6.0)

cd = ContentDetector(threshold=27.0, min_scene_len=max(2, int(round(fps * 0.1))))
ad = AdaptiveDetector(min_scene_len=max(2, int(round(fps * 0.1))))
sd_cuts = {'content': [], 'adaptive': []}

cols = ['frame', 't', 'y_mean', 'y_p1', 'y_p50', 'y_p99', 'y_std', 'sat_mean', 'r_mean', 'g_mean', 'b_mean',
        'lab_a', 'lab_b', 'wb_rb', 'clip_hi_pct', 'crush_lo_pct', 'lap_var', 'tenengrad', 'si',
        'ssim_prev', 'absdiff_prev', 'changed_pct', 'ti', 'hsv_hist_dist', 'exact_dup',
        'flow_dx', 'flow_dy', 'flow_mag', 'flow_mag_p90', 'flow_zoom', 'flow_rot', 'flow_consistency',
        'noise_sigma', 'blockiness', 'banding', 'smooth_frac', 'edge_border_l', 'edge_border_r', 'edge_border_t', 'edge_border_b']
out_csv = open(os.path.join(out_dir, f'{vid}_frames.csv'), 'w', newline='')
wr = csv.writer(out_csv); wr.writerow(cols)

prev_s = None; prev_hist = None; prev_l = None; prev_f = None
i = 0; t0 = time.time()
while True:
    buf = proc.stdout.read(fsize)
    if len(buf) < fsize:
        break
    arr = np.frombuffer(buf, np.uint8)
    Y = arr[:W * H].reshape(H, W)
    U = arr[W * H:W * H + W * H // 4].reshape(H // 2, W // 2)
    V = arr[W * H + W * H // 4:].reshape(H // 2, W // 2)
    t = float(i / fps_frac)

    Yl = cv2.resize(Y, (lw, lh), interpolation=cv2.INTER_AREA)
    Ul = cv2.resize(U, (lw, lh), interpolation=cv2.INTER_AREA)
    Vl = cv2.resize(V, (lw, lh), interpolation=cv2.INTER_AREA)
    rgb = yuv_to_rgb709(Yl, Ul, Vl)
    rgb8 = rgb.astype(np.uint8)
    bgr8 = rgb8[:, :, ::-1].copy()
    # яркость в полном диапазоне (0..255)
    yf = np.clip((Yl.astype(np.float32) - 16) * 255 / 219, 0, 255)
    hist = np.bincount(yf.astype(np.uint8).ravel(), minlength=256).cumsum()
    n = hist[-1]
    p1 = int(np.searchsorted(hist, 0.01 * n)); p50 = int(np.searchsorted(hist, 0.5 * n)); p99 = int(np.searchsorted(hist, 0.99 * n))
    hsv = cv2.cvtColor(bgr8, cv2.COLOR_BGR2HSV)
    lab = cv2.cvtColor(bgr8, cv2.COLOR_BGR2LAB)
    rm, gm_, bm = cv2.mean(rgb)[:3]
    clip_hi = float((yf >= 250).mean() * 100); crush = float((yf <= 5).mean() * 100)

    Ym = cv2.resize(Y, (mw, mh), interpolation=cv2.INTER_AREA)
    lap = cv2.Laplacian(Ym, cv2.CV_32F)
    _m, _s = cv2.meanStdDev(lap); lapv = float(_s[0, 0] ** 2)
    sx = cv2.Sobel(Yl, cv2.CV_32F, 1, 0); sy = cv2.Sobel(Yl, cv2.CV_32F, 0, 1)
    gmag = cv2.magnitude(sx, sy)
    _m, _s = cv2.meanStdDev(gmag); si = float(_s[0, 0]); ten = float(_s[0, 0] ** 2 + _m[0, 0] ** 2)  # P.910 SI (на 480x270)
    # энергия краёв у границ кадра (обрезка/рамки)
    eb = [float(gmag[:, :3].mean()), float(gmag[:, -3:].mean()), float(gmag[:3, :].mean()), float(gmag[-3:, :].mean())]

    Ys = cv2.resize(Y, (sw, sh), interpolation=cv2.INTER_AREA)
    Yf = cv2.resize(Ys, (fw, fh), interpolation=cv2.INTER_AREA)
    hh = cv2.calcHist([hsv], [0, 1, 2], None, [16, 8, 8], [0, 180, 0, 256, 0, 256]); cv2.normalize(hh, hh)
    if prev_s is not None:
        ss = ssim(prev_s, Ys)
        d = cv2.absdiff(prev_l, Yl)
        ad_ = float(d.mean()); ch = float((d > 12).mean() * 100)
        ti = float((Yl.astype(np.float32) - prev_l.astype(np.float32)).std())
        hd = float(cv2.compareHist(prev_hist, hh, cv2.HISTCMP_BHATTACHARYYA))
        dup = int(ad_ < 0.02)
        flow = cv2.calcOpticalFlowFarneback(prev_f, Yf, None, 0.5, 2, 13, 2, 5, 1.1, 0)
        fx, fy = flow[..., 0], flow[..., 1]
        mdx, mdy = float(np.median(fx)), float(np.median(fy))
        mag = np.sqrt(fx * fx + fy * fy)
        zoom = float(((gx * fx + gy * fy).mean()) / r2)
        rot = float(((gx * fy - gy * fx).mean()) / r2)
        # согласованность: доля пикселей, движущихся как медианный вектор (глоб. движение камеры)
        cons = float((np.sqrt((fx - mdx) ** 2 + (fy - mdy) ** 2) < 0.5).mean())
        fl = [mdx, mdy, float(mag.mean()), float(np.percentile(mag, 90)), zoom, rot, cons]
    else:
        ss = 1.0; ad_ = 0.0; ch = 0.0; ti = 0.0; hd = 0.0; dup = 0; fl = [0, 0, 0, 0, 0, 0, 1]
    nz = noise_est(Yf)
    bk = blockiness(Y)
    bd, smf = banding(Yl)

    row = [i, round(t, 5), round(float(yf.mean()), 3), p1, p50, p99, round(float(yf.std()), 3),
           round(float(hsv[..., 1].mean()), 3), round(rm, 2), round(gm_, 2), round(bm, 2),
           round(float(lab[..., 1].mean()) - 128, 3), round(float(lab[..., 2].mean()) - 128, 3),
           round(float((rm + 1) / (bm + 1)), 4), round(clip_hi, 4), round(crush, 4),
           round(lapv, 2), round(ten, 1), round(si, 3), round(ss, 5), round(ad_, 4), round(ch, 4), round(ti, 3), round(hd, 5), dup] + \
          [round(x, 5) for x in fl] + [round(nz, 4), round(bk, 4), round(bd, 5), round(smf, 4)] + [round(x, 3) for x in eb]
    wr.writerow(row)

    tc = FrameTimecode(i, fps=fps_frac)
    for c in cd.process_frame(tc, bgr8):
        sd_cuts['content'].append(c.frame_num)
    for c in ad.process_frame(tc, bgr8):
        sd_cuts['adaptive'].append(c.frame_num)

    prev_s, prev_l, prev_hist, prev_f = Ys, Yl, hh, Yf
    i += 1
    if i % 3000 == 0:
        print(f'{vid}: {i} frames, {i / (time.time() - t0):.1f} fps', flush=True)

for det, key in ((cd, 'content'), (ad, 'adaptive')):
    if hasattr(det, 'post_process'):
        try:
            for c in det.post_process(FrameTimecode(i, fps=fps_frac)):
                sd_cuts[key].append(c.frame_num)
        except Exception as e:
            print('post_process', key, e)
proc.wait(); logf.close(); out_csv.close()
with open(os.path.join(out_dir, f'{vid}_scenedetect.json'), 'w') as f:
    json.dump({'fps': fps, 'fps_frac': str(fps_frac), 'frames': i, 'width': W0, 'height': H0, 'cuts': sd_cuts}, f)
print(f'DONE {vid}: {i} frames in {time.time() - t0:.0f}s', flush=True)
