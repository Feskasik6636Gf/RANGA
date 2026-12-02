#!/usr/bin/env python3
"""Осмотр фрагмента звука: волна L/R + спектрограмма (линейная до 16 кГц) + RMS 10 мс.
  python3 tools/audio_peek.py <video> <start_s> <dur_s> <out.png>
"""
import sys, subprocess
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy import signal

vp, st, du, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
SR = 48000
raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(max(0, st)), '-t', str(du), '-i', vp, '-vn', '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'])
x = np.frombuffer(raw, np.int16).reshape(-1, 2).astype(np.float32) / 32768
t = st + np.arange(len(x)) / SR
fig, ax = plt.subplots(3, 1, figsize=(16, 9), sharex=True)
ax[0].plot(t, x[:, 0], lw=.3, label='L'); ax[0].plot(t, x[:, 1], lw=.3, alpha=.7, label='R'); ax[0].set_ylim(-1, 1); ax[0].legend(fontsize=7); ax[0].grid(alpha=.3)
m = x.mean(1)
f, tt, S = signal.spectrogram(m, SR, nperseg=1024, noverlap=896)
ax[1].pcolormesh(st + tt, f, 10 * np.log10(S + 1e-12), shading='auto', vmin=-120, vmax=-30, cmap='magma'); ax[1].set_ylim(0, 16000); ax[1].set_ylabel('Гц')
w = SR // 100
n = len(m) // w
rms = 20 * np.log10(np.sqrt((m[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-9)
ax[2].plot(st + (np.arange(n) + .5) / 100, rms, lw=.8); ax[2].set_ylabel('RMS dBFS (10 мс)'); ax[2].grid(alpha=.3); ax[2].set_ylim(-80, 0)
ax[2].xaxis.set_major_locator(matplotlib.ticker.MaxNLocator(20))
ax[0].set_title(f'{vp}  {st:.2f}–{st + du:.2f} с')
plt.tight_layout(); plt.savefig(out, dpi=80)
print(out)
