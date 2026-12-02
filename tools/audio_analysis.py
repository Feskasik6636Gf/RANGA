#!/usr/bin/env python3
"""Этап 3: аудио. ffmpeg ebur128 (LUFS M/S/I, LRA, true peak), silencedetect, astats (весь трек),
свои метрики по окнам 100 мс (RMS L/R, баланс, корреляция фаз, доля ВЧ 4–9 кГц (сибилянты), доля НЧ <120 Гц (плозивы)),
VAD (webrtcvad), детектор щелчков (ВЧ-транзиенты 2 мс), клиппинг, тишина в начале/конце, спектрограмма, график громкости.
Выход: analysis/audio/<vid>_*.{csv,json,png,txt}
"""
import sys, os, re, json, subprocess
import numpy as np
import webrtcvad
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy import signal

vid_path, out_dir = sys.argv[1], sys.argv[2]
vid = os.path.splitext(os.path.basename(vid_path))[0]
os.makedirs(out_dir, exist_ok=True)
SR = 48000

# --- ffmpeg: ebur128 + silencedetect + astats
log = subprocess.run(['ffmpeg', '-v', 'info', '-nostats', '-i', vid_path, '-vn', '-af',
                      'ebur128=peak=true:framelog=info,silencedetect=noise=-50dB:d=0.25,astats=measure_overall=Peak_level+RMS_level+DC_offset+Flat_factor+Peak_count+Number_of_samples:measure_perchannel=Peak_level+RMS_level+DC_offset+Peak_count',
                      '-f', 'null', '-'], capture_output=True, text=True).stderr
open(os.path.join(out_dir, f'{vid}_ffmpeg_audio_log.txt'), 'w').write(log)
eb = []
for m in re.finditer(r't:\s*([\d.]+)\s+TARGET:.*?M:\s*([-\d.inf]+)\s+S:\s*([-\d.inf]+)\s+I:\s*([-\d.]+) LUFS\s+LRA:\s*([-\d.]+) LU(?:\s+FTPK:\s*([-\d.inf]+)\s+([-\d.inf]+) dBFS\s+TPK:\s*([-\d.inf]+)\s+([-\d.inf]+) dBFS)?', log):
    eb.append([float(x) if x not in (None, '') else np.nan for x in m.groups()])
eb = np.array(eb, dtype=float)
summ = {}
ms = re.search(r'Integrated loudness:\s+I:\s+([-\d.]+) LUFS.*?Loudness range:\s+LRA:\s+([-\d.]+) LU.*?LRA low:\s+([-\d.]+).*?LRA high:\s+([-\d.]+).*?True peak:\s+Peak:\s+([-\d.]+)', log, re.S)
if ms:
    summ.update(integrated_lufs=float(ms.group(1)), lra_lu=float(ms.group(2)), lra_low=float(ms.group(3)), lra_high=float(ms.group(4)), true_peak_dbfs=float(ms.group(5)))
sil = []
for m in re.finditer(r'silence_start: ([\d.]+)', log):
    sil.append([float(m.group(1)), None])
ends = [(float(a), float(b)) for a, b in re.findall(r'silence_end: ([\d.]+) \| silence_duration: ([\d.]+)', log)]
for k, (e, d) in enumerate(ends):
    if k < len(sil):
        sil[k][1] = e
summ['silences_-50dB_0.25s'] = sil

# --- декод в numpy
raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', vid_path, '-vn', '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'])
x = np.frombuffer(raw, np.int16).reshape(-1, 2).astype(np.float32) / 32768.0
dur = len(x) / SR
summ['duration_s'] = dur
L, R = x[:, 0], x[:, 1]
mono = (L + R) / 2

def db(v):
    return 20 * np.log10(np.maximum(v, 1e-9))

# клиппинг: серии >=3 сэмплов на |x|>=0.999
clips = []
for ch, s in (('L', L), ('R', R)):
    hot = np.abs(s) >= 0.999
    if hot.any():
        d = np.diff(np.concatenate([[0], hot.astype(np.int8), [0]]))
        st = np.where(d == 1)[0]; en = np.where(d == -1)[0]
        for a, b in zip(st, en):
            if b - a >= 3:
                clips.append([ch, round(a / SR, 3), int(b - a)])
summ['clipping_runs_ge3'] = clips[:500]
summ['clipping_runs_total'] = len(clips)
summ['dc_offset'] = [float(L.mean()), float(R.mean())]
summ['lr_identical'] = bool(np.allclose(L, R, atol=1e-4))

# окна 100 мс
win = SR // 10
nw = len(x) // win
Lw = L[:nw * win].reshape(nw, win); Rw = R[:nw * win].reshape(nw, win); Mw = mono[:nw * win].reshape(nw, win)
rmsL = np.sqrt((Lw ** 2).mean(1)); rmsR = np.sqrt((Rw ** 2).mean(1))
peak = np.maximum(np.abs(Lw).max(1), np.abs(Rw).max(1))
corr = ((Lw - Lw.mean(1, keepdims=True)) * (Rw - Rw.mean(1, keepdims=True))).mean(1) / (Lw.std(1) * Rw.std(1) + 1e-9)
# спектральные доли
F = np.abs(np.fft.rfft(Mw * np.hanning(win), axis=1)) ** 2
freqs = np.fft.rfftfreq(win, 1 / SR)
tot = F[:, (freqs > 60) & (freqs < 16000)].sum(1) + 1e-12
hf = F[:, (freqs >= 4000) & (freqs <= 9000)].sum(1) / tot
lf = F[:, (freqs >= 20) & (freqs < 120)].sum(1) / (F[:, (freqs >= 20) & (freqs < 16000)].sum(1) + 1e-12)
cent = (F * freqs).sum(1) / (F.sum(1) + 1e-12)
# VAD (16 кГц моно, 30 мс, агрессивность 2) -> доля речи в окне 100 мс
m16 = signal.resample_poly(mono, 1, 3)
pcm = (np.clip(m16, -1, 1) * 32767).astype(np.int16).tobytes()
vad = webrtcvad.Vad(2)
fl = 480
nv = len(m16) // fl
vflags = np.zeros(nv, np.uint8)
for k in range(nv):
    vflags[k] = vad.is_speech(pcm[k * fl * 2:(k + 1) * fl * 2], 16000)
vt = (np.arange(nv) + 0.5) * 0.03
vad_w = np.interp((np.arange(nw) + 0.5) * 0.1, vt, vflags.astype(float)) if nv else np.zeros(nw)

# щелчки: ВЧ (>6 кГц) энергия в окнах 2 мс, резкий выброс над локальной медианой
sos = signal.butter(4, 6000, 'hp', fs=SR, output='sos')
hpm = signal.sosfilt(sos, mono)
w2 = SR // 500
n2 = len(hpm) // w2
e2 = np.sqrt((hpm[:n2 * w2].reshape(n2, w2) ** 2).mean(1)) + 1e-7
med = signal.medfilt(e2, 51) + 1e-7
ratio = db(e2 / med)
cand = np.where((ratio > 22) & (e2 > 10 ** (-50 / 20)))[0]
clicks = []
last = -1
for c in cand:
    if c - last > 25:   # не чаще 50 мс
        clicks.append([round(c * 0.002, 3), round(float(ratio[c]), 1), round(float(db(e2[c])), 1)])
    last = c
summ['click_candidates'] = clicks[:2000]
summ['click_candidates_total'] = len(clicks)

# тишина в начале/конце (уровень < -60 dBFS)
lvl = db(np.maximum(rmsL, rmsR))
nz = np.where(lvl > -60)[0]
summ['lead_silence_s'] = float(nz[0] * 0.1) if len(nz) else dur
summ['tail_silence_s'] = float(dur - (nz[-1] + 1) * 0.1) if len(nz) else dur
summ['balance_db_median_active'] = float(np.median((db(rmsL) - db(rmsR))[lvl > -40])) if (lvl > -40).any() else None
summ['corr_median_active'] = float(np.median(corr[lvl > -40])) if (lvl > -40).any() else None
summ['speech_fraction_vad'] = float(vad_w.mean())

# M/S из ebur128 на сетку 100 мс
if len(eb):
    Mi = np.interp((np.arange(nw) + 1) * 0.1, eb[:, 0], eb[:, 1]); Si = np.interp((np.arange(nw) + 1) * 0.1, eb[:, 0], eb[:, 2])
else:
    Mi = Si = np.full(nw, np.nan)
import csv
with open(os.path.join(out_dir, f'{vid}_audio_100ms.csv'), 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['t', 'lufs_M', 'lufs_S', 'rms_L_db', 'rms_R_db', 'peak_db', 'bal_db', 'corr', 'hf_ratio_4_9k', 'lf_ratio_lt120', 'centroid_hz', 'vad'])
    for k in range(nw):
        w.writerow([round(k * 0.1, 1), round(Mi[k], 2), round(Si[k], 2), round(float(db(rmsL[k])), 2), round(float(db(rmsR[k])), 2), round(float(db(peak[k])), 2),
                    round(float(db(rmsL[k]) - db(rmsR[k])), 2), round(float(corr[k]), 3), round(float(hf[k]), 4), round(float(lf[k]), 4), round(float(cent[k]), 0), round(float(vad_w[k]), 2)])

# кандидаты сибилянтов/плозивов в речи
sib = np.where((hf > 0.35) & (vad_w > 0.5) & (lvl > -30))[0]
plo = np.where((lf > 0.6) & (vad_w > 0.5) & (lvl > -30))[0]
summ['sibilance_windows_100ms'] = int(len(sib)); summ['sibilance_times'] = [round(k * 0.1, 1) for k in sib[:300]]
summ['plosive_windows_100ms'] = int(len(plo)); summ['plosive_times'] = [round(k * 0.1, 1) for k in plo[:300]]
# резкие скачки short-term громкости (>6 LU за 0.5 с)
jumps = []
if len(eb):
    S = Si.copy(); S[~np.isfinite(S)] = -70
    dS = S[5:] - S[:-5]
    jj = np.where(np.abs(dS) > 6)[0]
    last = -100
    for j in jj:
        if j - last > 20:
            jumps.append([round((j + 5) * 0.1, 1), round(float(dS[j]), 1)])
        last = j
summ['shortterm_jumps_gt6LU_0.5s'] = jumps

json.dump(summ, open(os.path.join(out_dir, f'{vid}_audio_summary.json'), 'w'), indent=1)

# графики громкости (по 5 минут на строку)
seg = 300
nrows = int(np.ceil(dur / seg))
fig, axs = plt.subplots(nrows, 1, figsize=(18, 2.6 * nrows), squeeze=False)
tt = np.arange(nw) * 0.1
for r in range(nrows):
    ax = axs[r, 0]
    m = (tt >= r * seg) & (tt < (r + 1) * seg)
    ax.fill_between(tt[m], -60, -60 + 10 * vad_w[m], color='#c8e6c9', step='mid', label='VAD (речь)')
    ax.plot(tt[m], Mi[m], lw=0.5, color='#90a4ae', label='Momentary LUFS')
    ax.plot(tt[m], Si[m], lw=1.2, color='#1565c0', label='Short-term LUFS')
    ax.plot(tt[m], db(peak[m]), lw=0.4, color='#e57373', alpha=0.6, label='Peak dBFS')
    ax.axhline(-14, color='k', ls=':', lw=0.7)
    ax.set_ylim(-60, 2); ax.set_xlim(r * seg, (r + 1) * seg); ax.grid(alpha=0.3)
    ax.xaxis.set_major_locator(matplotlib.ticker.MultipleLocator(10))
    ax.tick_params(labelsize=6)
    if r == 0:
        ax.legend(loc='lower right', fontsize=7, ncol=4)
        ax.set_title(f'{vid}: громкость (I={summ.get("integrated_lufs")} LUFS, LRA={summ.get("lra_lu")} LU, TP={summ.get("true_peak_dbfs")} dBFS)')
plt.tight_layout(); plt.savefig(os.path.join(out_dir, f'{vid}_loudness.png'), dpi=90); plt.close()

subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', vid_path, '-lavfi',
                'showspectrumpic=s=4000x600:mode=combined:legend=1:fscale=log:scale=log', os.path.join(out_dir, f'{vid}_spectrogram.png')])
print('DONE', vid, json.dumps({k: summ.get(k) for k in ['integrated_lufs', 'lra_lu', 'true_peak_dbfs', 'clipping_runs_total', 'click_candidates_total', 'lead_silence_s', 'tail_silence_s']}))
