#!/usr/bin/env python3
"""Этапы 1–2 (пост-обработка): склейки/переходы, ритм, кандидаты в аномалии, графики.
Вход: analysis/metrics/<vid>_frames.csv, _scenedetect.json, _ffmpeg_meta.txt, _ffmpeg_log.txt
Выход: <vid>_cuts.csv, <vid>_shots.csv, <vid>_candidates.csv, <vid>_pace.csv, <vid>_stage2.json, plots/*.png
ВАЖНО: всё, что здесь помечено, — только КАНДИДАТЫ; решение принимается после просмотра кадров.
"""
import sys, os, re, json
from fractions import Fraction
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

mdir = sys.argv[1]
vid = sys.argv[2]
P = lambda s: os.path.join(mdir, f'{vid}_{s}')
df = pd.read_csv(P('frames.csv'))
sd = json.load(open(P('scenedetect.json')))
fps_frac = Fraction(sd['fps_frac']); fps = float(fps_frac)
fpsN = int(round(fps))
N = len(df)

def tc(i):
    t = float(i / fps_frac)
    m = int(t // 60); s = int(t % 60)
    f = int(round((t - int(t)) * fpsN))
    if f >= fpsN:
        f = fpsN - 1
    return f'{m:02d}:{s:02d}:{f:02d}'

# --- ffmpeg meta (signalstats + scdet) по кадрам
scd = np.zeros(N); ydif = np.zeros(N); brng = np.zeros(N); tout = np.zeros(N); vrep = np.zeros(N)
fi = -1
with open(P('ffmpeg_meta.txt')) as f:
    for line in f:
        if line.startswith('frame:'):
            fi = int(line.split()[0].split(':')[1])
        elif fi >= 0 and fi < N:
            if 'lavfi.scd.score=' in line:
                scd[fi] = float(line.split('=')[1])
            elif 'signalstats.YDIF=' in line:
                ydif[fi] = float(line.split('=')[1])
            elif 'signalstats.BRNG=' in line:
                brng[fi] = float(line.split('=')[1])
            elif 'signalstats.TOUT=' in line:
                tout[fi] = float(line.split('=')[1])
            elif 'signalstats.VREP=' in line:
                vrep[fi] = float(line.split('=')[1])
df['scd_score'] = scd; df['ff_ydif'] = ydif; df['ff_brng'] = brng; df['ff_tout'] = tout; df['ff_vrep'] = vrep
log = open(P('ffmpeg_log.txt')).read()
freezes = [(float(a), float(b)) for a, b in re.findall(r'freeze_start: ([\d.]+).*?freeze_end: ([\d.]+)', log, re.S)]
blacks = [(float(a), float(b)) for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', log)]

ss = df.ssim_prev.values; hd = df.hsv_hist_dist.values; ad = df.absdiff_prev.values; ch = df.changed_pct.values
y = df.y_mean.values

# --- склейки: объединение источников
src = {}
def add(i, s):
    src.setdefault(int(i), set()).add(s)
for c in sd['cuts']['content']: add(c, 'pyscenedetect_content')
for c in sd['cuts']['adaptive']: add(c, 'pyscenedetect_adaptive')
for i in np.where(scd > 12)[0]: add(i, 'ffmpeg_scdet')
own = np.where(((ss < 0.55) & (hd > 0.25)) | ((ss < 0.4) & (ch > 40)))[0]
for i in own: add(i, 'own_ssim_hist')
# кластеризация в пределах 2 кадров
keys = sorted(src)
clusters = []
for k in keys:
    if clusters and k - clusters[-1][-1] <= 2:
        clusters[-1].append(k)
    else:
        clusters.append([k])
events = []
for cl in clusters:
    srcs = set().union(*[src[k] for k in cl])
    # кадр события = кадр с наибольшим изменением
    j = max(cl, key=lambda k: (1 - ss[k]) + hd[k])
    # характер перехода: оценка "постепенности" по окну +-8 кадров
    a, b = max(1, j - 8), min(N - 1, j + 8)
    win = 1 - ss[a:b + 1]
    peak = 1 - ss[j]
    elevated = int(((win > 0.08) & (win < peak * 0.9)).sum())
    strong_src = len(srcs)
    kind = 'жёсткая склейка'
    if peak < 0.45 and elevated >= 4:
        kind = 'плавный переход (наплыв/вытеснение) — уточнить глазами'
    elif peak < 0.3 and strong_src <= 1:
        kind = 'слабое срабатывание (движение/анимация?) — уточнить глазами'
    # вспышка: яркость рядом резко выше медианы
    loc = y[max(0, j - 10):j + 10]
    if (y[j:j + 4].max() - np.median(loc)) > 45:
        kind = 'вспышка/засветка на переходе — уточнить глазами'
    events.append(dict(frame=j, tc=tc(j), t=round(float(j / fps_frac), 3), kind=kind, sources='+'.join(sorted(srcs)),
                       n_sources=strong_src, ssim_prev=round(float(ss[j]), 3), hist_dist=round(float(hd[j]), 3),
                       scdet=round(float(scd[j]), 1), absdiff=round(float(ad[j]), 2), elevated_frames=elevated))
# fade через чёрный
for a, b in blacks:
    fa = int(round(a * fps)); fb = int(round(b * fps))
    events.append(dict(frame=fa, tc=tc(fa), t=round(a, 3), kind=f'уход/выход в чёрный ({b - a:.2f} с)', sources='ffmpeg_blackdetect', n_sources=1,
                       ssim_prev=round(float(ss[min(fa, N - 1)]), 3), hist_dist=round(float(hd[min(fa, N - 1)]), 3), scdet=0, absdiff=0, elevated_frames=0))
cuts = pd.DataFrame(events).sort_values('frame').reset_index(drop=True)
# достоверная склейка: >=2 источника, или 1 источник с сильным изменением
cuts['confident'] = (cuts.n_sources >= 2) | (cuts.ssim_prev < 0.5)
cuts.to_csv(P('cuts.csv'), index=False)

# --- планы (по достоверным склейкам)
cf = sorted(set([0] + cuts[cuts.confident & ~cuts.kind.str.startswith('уход')].frame.tolist() + [N]))
shots = []
for a, b in zip(cf[:-1], cf[1:]):
    if b - a <= 0:
        continue
    seg = df.iloc[a:b]
    shots.append(dict(shot=len(shots) + 1, start_frame=a, end_frame=b - 1, start_tc=tc(a), end_tc=tc(b - 1), dur_s=round((b - a) / fps, 3), frames=b - a,
                      y_mean=round(seg.y_mean.mean(), 1), sat=round(seg.sat_mean.mean(), 1), lab_a=round(seg.lab_a.mean(), 2), lab_b=round(seg.lab_b.mean(), 2),
                      lap_med=round(seg.lap_var.median(), 1), flow_mag_mean=round(seg.flow_mag.mean(), 3), dup_frac=round(seg.exact_dup.mean(), 3),
                      clip_hi=round(seg.clip_hi_pct.mean(), 2), crush=round(seg.crush_lo_pct.mean(), 2)))
shots = pd.DataFrame(shots)
shots.to_csv(P('shots.csv'), index=False)

# --- темп по минутам
dur = N / fps
pace = []
for m in range(int(np.ceil(dur / 60))):
    c = cuts[(cuts.confident) & (cuts.t >= m * 60) & (cuts.t < (m + 1) * 60)]
    sm = shots[(shots.start_frame / fps >= m * 60) & (shots.start_frame / fps < (m + 1) * 60)]
    pace.append(dict(minute=m, cuts=len(c), asl_s=round(sm.dur_s.mean(), 2) if len(sm) else None,
                     longest_shot_s=round(sm.dur_s.max(), 2) if len(sm) else None,
                     motion_mean=round(df.flow_mag[int(m * 60 * fps):int((m + 1) * 60 * fps)].mean(), 3),
                     static_frac=round(df.exact_dup[int(m * 60 * fps):int((m + 1) * 60 * fps)].mean(), 3)))
pace = pd.DataFrame(pace); pace.to_csv(P('pace.csv'), index=False)

# --- кандидаты в аномалии
cutset = set()
for f in cuts[cuts.confident].frame:
    for d in range(-2, 3):
        cutset.add(int(f) + d)
cand = []
def C(i0, i1, typ, val, note=''):
    cand.append(dict(start_frame=int(i0), end_frame=int(i1), start_tc=tc(i0), end_tc=tc(i1), type=typ, value=val, note=note))
dy = np.diff(y, prepend=y[0])
mdx = df.flow_dx.values; mdy = df.flow_dy.values; cons = df.flow_consistency.values; fmag = df.flow_mag.values
# 1. скачок яркости внутри плана (не склейка)
for i in np.where(np.abs(dy) > 10)[0]:
    if i not in cutset:
        C(i - 1, i, 'скачок яркости внутри плана', round(float(dy[i]), 1), f'ssim={ss[i]:.3f}, flow={fmag[i]:.2f}')
# 2. мерцание: >=3 смены знака dy с амплитудой >2.5 за 12 кадров
sgn = np.sign(dy) * (np.abs(dy) > 2.5)
i = 1
while i < N - 12:
    w = sgn[i:i + 12]; nz = w[w != 0]
    flips = int((np.diff(nz) != 0).sum()) if len(nz) > 1 else 0
    if flips >= 4 and not any(k in cutset for k in range(i, i + 12)):
        C(i, i + 11, 'мерцание яркости (кандидат)', flips, f'амплитуда до {np.abs(dy[i:i + 12]).max():.1f}')
        i += 12
    else:
        i += 1
# 3. скачок цвета (lab a/b) внутри плана
da = np.abs(np.diff(df.lab_a.values, prepend=df.lab_a.values[0])); db_ = np.abs(np.diff(df.lab_b.values, prepend=df.lab_b.values[0]))
for i in np.where((da > 4) | (db_ > 4))[0]:
    if i not in cutset:
        C(i - 1, i, 'скачок цвета/баланса белого внутри плана', round(float(max(da[i], db_[i])), 2), f'Δa={da[i]:.2f}, Δb={db_[i]:.2f}')
# 4. внезапное размытие: резкость < 35% от медианы плана, коротко (<=12 кадров), без быстрого движения
lap = df.lap_var.values
for _, s in shots.iterrows():
    a, b = int(s.start_frame), int(s.end_frame) + 1
    if b - a < 8:
        continue
    med = np.median(lap[a:b])
    low = (lap[a:b] < 0.35 * med) & (fmag[a:b] < 2.0)
    if low.any():
        idx = np.where(low)[0] + a
        runs = np.split(idx, np.where(np.diff(idx) > 1)[0] + 1)
        for r in runs:
            if len(r) <= 12 and r[0] - a > 2 and b - r[-1] > 2:
                C(r[0], r[-1], 'внезапное размытие внутри плана', round(float(lap[r].min() / med), 2), f'медиана резкости плана {med:.0f}')
# 5. рывок камеры: резкое изменение глобального вектора при согласованном движении
jx = np.abs(np.diff(mdx, prepend=0)); jy = np.abs(np.diff(mdy, prepend=0))
jerk = np.sqrt(jx ** 2 + jy ** 2)
for i in np.where((jerk > 2.5) & (cons > 0.5))[0]:
    if i not in cutset and i > 2:
        C(i - 1, i, 'рывок камеры (смена скорости/направления)', round(float(jerk[i]), 2), f'v_prev=({mdx[i - 1]:.2f},{mdy[i - 1]:.2f}) v=({mdx[i]:.2f},{mdy[i]:.2f}) px@256')
# 6. дубль кадра посреди движения (дёрганье/пропуск кадра): кадр = предыдущему, а соседи движутся
dup = df.exact_dup.values
for i in range(2, N - 2):
    if dup[i] and not dup[i - 1] and not dup[i + 1] and fmag[i - 1] > 0.3 and fmag[i + 1] > 0.3 and i not in cutset:
        C(i - 1, i + 1, 'дубль кадра посреди движения (рывок/пропуск)', 1, f'flow до {fmag[i - 1]:.2f}, после {fmag[i + 1]:.2f}')
# 7. замороженные участки (freezedetect) — длительность
for a, b in freezes:
    if b - a >= 1.0:
        C(int(a * fps), int(b * fps), 'стоп-кадр/фриз (>=1 с, ffmpeg freezedetect)', round(b - a, 2), 'проверить: намеренная пауза или зависание')
# 8. одно-/двухкадровые планы (вспышка, мусорный кадр)
for _, s in shots.iterrows():
    if s.frames <= 2 and s.start_frame > 0:
        C(s.start_frame, s.end_frame, 'план из 1–2 кадров (вспышка/мусорный кадр?)', int(s.frames), '')
# 9. экспозиция на уровне планов
for _, s in shots.iterrows():
    if s.clip_hi > 6:
        C(s.start_frame, s.end_frame, 'пересвет: >6% пикселей >=250', s.clip_hi, f'y={s.y_mean}')
    if s.crush > 15:
        C(s.start_frame, s.end_frame, 'провал в чёрный: >15% пикселей <=5', s.crush, f'y={s.y_mean}')
# 10. сжатие: блочность/полосы/шум — устойчиво высокие участки (>=0.5 с)
def runs_over(x, thr, minlen):
    m = x > thr
    idx = np.where(m)[0]
    if not len(idx):
        return []
    rr = np.split(idx, np.where(np.diff(idx) > 1)[0] + 1)
    return [r for r in rr if len(r) >= minlen]
bk = df.blockiness.values; bthr = max(1.35, np.percentile(bk, 99.5))
for r in runs_over(bk, bthr, int(fps * 0.3)):
    C(r[0], r[-1], 'блочность выше нормы ролика', round(float(bk[r].max()), 3), f'порог {bthr:.3f}')
bd = df.banding.values; bdthr = max(0.25, np.percentile(bd, 99.5))
for r in runs_over(bd * (df.smooth_frac.values > 0.2), bdthr, int(fps * 0.5)):
    C(r[0], r[-1], 'полосы в градиентах (banding) — кандидат', round(float(bd[r].max()), 3), f'порог {bdthr:.3f}, доля гладких зон {df.smooth_frac.values[r].mean():.2f}')
nzv = df.noise_sigma.values; nthr = np.nanpercentile(nzv, 99.5)
for r in runs_over(np.nan_to_num(nzv), max(nthr, 2.5), int(fps * 0.5)):
    C(r[0], r[-1], 'шум выше нормы ролика', round(float(np.nanmax(nzv[r])), 2), f'порог {max(nthr, 2.5):.2f}')
# 11. скачок света/цвета между соседними планами (для проверки на стыковку)
for k in range(1, len(shots)):
    p, q = shots.iloc[k - 1], shots.iloc[k]
    dE = np.sqrt((p.lab_a - q.lab_a) ** 2 + (p.lab_b - q.lab_b) ** 2)
    dY = abs(p.y_mean - q.y_mean)
    if dY > 45 or dE > 12:
        C(q.start_frame - 1, q.start_frame, 'сильная смена света/цвета между соседними планами', round(float(max(dY, dE)), 1), f'ΔY={dY:.0f}, Δab={dE:.1f}')
# 12. чёрные кадры вне начала/конца
for a, b in blacks:
    if 0.5 < a < dur - 1.0 and b - a < 0.2:
        C(int(a * fps), int(b * fps), 'короткая чернота внутри ролика', round(b - a, 3), '')

cand = pd.DataFrame(cand).sort_values('start_frame').reset_index(drop=True) if cand else pd.DataFrame(columns=['start_frame', 'end_frame', 'start_tc', 'end_tc', 'type', 'value', 'note'])
cand.to_csv(P('candidates.csv'), index=False)

# --- сводка
st = dict(vid=vid, fps=fps, frames=N, duration_s=round(dur, 2),
          cuts_confident=int(cuts.confident.sum()), cuts_all_events=len(cuts),
          transition_kinds=cuts[cuts.confident].kind.value_counts().to_dict(),
          shots=len(shots), asl_s=round(float(shots.dur_s.mean()), 2), median_shot_s=round(float(shots.dur_s.median()), 2),
          longest_shots=shots.sort_values('dur_s', ascending=False).head(5)[['start_tc', 'end_tc', 'dur_s']].to_dict('records'),
          exact_dup_frac=round(float(df.exact_dup.mean()), 3),
          y_mean=round(float(df.y_mean.mean()), 1), sat_mean=round(float(df.sat_mean.mean()), 1),
          lab_a=round(float(df.lab_a.mean()), 2), lab_b=round(float(df.lab_b.mean()), 2),
          blockiness_median=round(float(np.median(bk)), 3), noise_median=round(float(np.nanmedian(nzv)), 2),
          candidates_by_type=cand.type.value_counts().to_dict() if len(cand) else {},
          freezes_ge1s=[(round(a, 2), round(b, 2)) for a, b in freezes if b - a >= 1.0], blacks=[(round(a, 2), round(b, 2)) for a, b in blacks])
json.dump(st, open(P('stage2.json'), 'w'), indent=1, ensure_ascii=False)

# --- графики (по 5 минут на лист)
pdir = os.path.join(mdir, 'plots'); os.makedirs(pdir, exist_ok=True)
t = df.t.values
seg = 300
cutt = cuts[cuts.confident].t.values
for r in range(int(np.ceil(dur / seg))):
    m = (t >= r * seg) & (t < (r + 1) * seg)
    if not m.any():
        continue
    fig, axs = plt.subplots(7, 1, figsize=(22, 16), sharex=True)
    tt = t[m]
    axs[0].plot(tt, df.y_mean[m], lw=.7, label='Y mean'); axs[0].plot(tt, df.y_p1[m], lw=.4, label='p1'); axs[0].plot(tt, df.y_p99[m], lw=.4, label='p99'); axs[0].set_ylabel('яркость')
    axs[1].plot(tt, df.sat_mean[m], lw=.7, color='m', label='насыщенность'); axs[1].set_ylabel('sat')
    axs[2].plot(tt, df.lab_a[m], lw=.7, color='r', label='Lab a*'); axs[2].plot(tt, df.lab_b[m], lw=.7, color='y', label='Lab b*'); axs[2].set_ylabel('баланс')
    axs[3].semilogy(tt, df.lap_var[m] + 1, lw=.6, color='k', label='Laplacian var'); axs[3].set_ylabel('резкость')
    axs[4].plot(tt, df.ssim_prev[m], lw=.6, color='g', label='SSIM prev'); axs[4].set_ylim(0, 1.02); axs[4].set_ylabel('SSIM')
    axs[5].plot(tt, df.flow_dx[m], lw=.6, label='dx'); axs[5].plot(tt, df.flow_dy[m], lw=.6, label='dy'); axs[5].plot(tt, df.flow_mag[m], lw=.4, color='gray', label='|v|'); axs[5].plot(tt, df.flow_zoom[m] * 100, lw=.5, label='zoom×100'); axs[5].set_ylabel('камера')
    axs[6].plot(tt, df.blockiness[m], lw=.5, label='blockiness'); axs[6].plot(tt, df.banding[m] * 4, lw=.5, label='banding×4'); axs[6].plot(tt, df.noise_sigma[m] / 2, lw=.5, label='noise/2'); axs[6].set_ylabel('сжатие')
    for ax in axs:
        for c in cutt[(cutt >= r * seg) & (cutt < (r + 1) * seg)]:
            ax.axvline(c, color='red', lw=.25, alpha=.5)
        ax.legend(loc='upper right', fontsize=7, ncol=4); ax.grid(alpha=.25)
    axs[-1].xaxis.set_major_locator(matplotlib.ticker.MultipleLocator(10))
    axs[0].set_title(f'{vid}: метрики по кадрам, {r * 5}-{(r + 1) * 5} мин (красные линии — склейки)')
    plt.tight_layout(); plt.savefig(os.path.join(pdir, f'{vid}_metrics_{r * 5:02d}-{(r + 1) * 5:02d}min.png'), dpi=70); plt.close()
print('DONE', vid, json.dumps({k: st[k] for k in ['cuts_confident', 'shots', 'asl_s']}, ensure_ascii=False), 'candidates:', len(cand))
