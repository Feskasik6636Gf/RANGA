#!/usr/bin/env python3
"""Звук ролика: голос + процедурная музыка (numpy, без лицензионных рисков) + SFX по событиям раскадровки → mix.wav (−14 LUFS, TP ≤ −1.5).
  mix_audio.py work/voice_src.(wav|mp3) work/sb.json work/mix.wav [--mood calm|tense|upbeat|dark|wonder] [--music-db -22] [--seed 7]
 - голос нормализуется по громкости; музыка «приседает» под голос на 7 дБ (side-chain по огибающей, атака 80 мс, релиз 450 мс);
 - SFX: whoosh на переходах (с панорамой по направлению), pop на появлении оверлеев, ding на счётчиках, thud/boom на shake/flash, riser перед flash-стыком, тик-так для timer;
 - музыка: тональная подложка (аккордовый пад) + мягкий пульс; тональность/темп от --mood и seed; fade in 0.6 с / out 1.5 с.
"""
import argparse, json, subprocess, sys, os, wave, tempfile
import numpy as np
ap = argparse.ArgumentParser()
ap.add_argument('voice'); ap.add_argument('sb'); ap.add_argument('out')
ap.add_argument('--mood', default='calm'); ap.add_argument('--music-db', type=float, default=-23.0); ap.add_argument('--seed', type=int, default=7)
ap.add_argument('--sfx-db', type=float, default=-16.0); ap.add_argument('--no-music', action='store_true')
a = ap.parse_args()
SR = 44100
rng = np.random.default_rng(a.seed)
sb = json.load(open(a.sb)); sb = sb.get('sb', sb)
dur = sb['meta']['duration']; N = int(dur * SR)

def load(path):
    tmp = tempfile.mktemp(suffix='.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-ar', str(SR), '-ac', '1', '-sample_fmt', 's16', tmp], check=True)
    with wave.open(tmp) as wf: x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(np.float32) / 32768
    os.remove(tmp); return x
v = load(a.voice)
voice = np.zeros(N, np.float32); voice[:min(N, len(v))] = v[:N]
# голос: выровнять до RMS по активным окнам ≈ −20 dBFS
act = np.abs(voice) > 0.02
if act.any():
    g = 10 ** (-20 / 20) / (np.sqrt(np.mean(voice[act] ** 2)) + 1e-9); voice *= min(g, 6.0)
voice = np.clip(voice, -0.98, 0.98)

def env_of(x, win=0.05):
    h = int(win * SR); e = np.sqrt(np.convolve(x ** 2, np.ones(h) / h, mode='same')); return e
def fade(x, i, o):
    x = x.copy(); ni, no = int(i * SR), int(o * SR)
    if ni: x[:ni] *= np.linspace(0, 1, ni)
    if no: x[-no:] *= np.linspace(1, 0, no)
    return x
def adsr_noise(n, f0, f1, color=0.0):
    t = np.linspace(0, 1, n); n_ = rng.standard_normal(n)
    # свип-фильтр: плавающий одно-полюсный LP/BP
    out = np.zeros(n); y = 0.0
    fc = f0 + (f1 - f0) * t
    for i in range(n):
        al = 1 - np.exp(-2 * np.pi * fc[i] / SR); y += al * (n_[i] - y); out[i] = y
    return out
def sfx_whoosh(dur=0.45, up=True):
    n = int(dur * SR); w = adsr_noise(n, 300 if up else 3500, 3500 if up else 300)
    w = w * np.sin(np.linspace(0, np.pi, n)) ** 1.6; return w / (np.abs(w).max() + 1e-9) * 0.9
def sfx_pop():
    n = int(0.12 * SR); t = np.arange(n) / SR; f = 520 + 380 * np.exp(-t * 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 28) * 0.9
def sfx_ding(f=1318):
    n = int(0.7 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.01 * t)) * np.exp(-t * 6) * 0.7
def sfx_thud():
    n = int(0.5 * SR); t = np.arange(n) / SR; f = 90 * np.exp(-t * 6) + 38
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9); x += 0.25 * rng.standard_normal(n) * np.exp(-t * 40); return x * 1.1
def sfx_riser(d=0.8):
    n = int(d * SR); w = adsr_noise(n, 200, 6000); return w * np.linspace(0, 1, n) ** 2 / (np.abs(w).max() + 1e-9)
def sfx_tick():
    n = int(0.03 * SR); return rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 200) * 0.6

L = np.zeros(N, np.float32); R = np.zeros(N, np.float32)
def put(x, t, pan=0.0, gain=1.0):
    i = int(t * SR)
    if i < 0 or i >= N: return
    x = x[:N - i] * gain; l, r = np.sqrt((1 - pan) / 2 + 0.5 * 0) , 0
    pl, pr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(x)] += x * pl * 1.414 * 0.7; R[i:i + len(x)] += x * pr * 1.414 * 0.7
events = []
for s in sb['scenes']:
    tr = s.get('transition') or {}; t0 = s['start']
    if tr.get('type') in ('whip', 'slide', 'push'): put(sfx_whoosh(0.4, True), t0 - 0.12, pan=0.0 if not tr.get('dir') else -0.4 * tr['dir']); events.append(('whoosh', t0))
    if tr.get('type') == 'flash': put(sfx_riser(0.6), t0 - 0.55, gain=0.7); put(sfx_thud(), t0, gain=0.8); events.append(('flash', t0))
    if tr.get('type') in ('zoom', 'iris'): put(sfx_whoosh(0.35, False), t0 - 0.1); events.append(('zoom', t0))
    for o in s.get('overlays', []):
        t = t0 + o['at']
        if o['type'] in ('counter', 'meter'): put(sfx_ding(1318 if o.get('dir', 1) >= 0 else 784), t, gain=0.6); events.append(('ding', t))
        elif o['type'] in ('bigtext', 'card', 'stamp', 'note', 'bubble', 'label'): put(sfx_pop(), t, gain=0.7 if o['type'] != 'stamp' else 1.0); events.append(('pop', t))
        if o['type'] == 'stamp': put(sfx_thud(), t, gain=0.7)
        if o['type'] == 'timer':
            for k in range(int(o['dur'])): put(sfx_tick(), t + k, gain=0.5)
    for f in s.get('fx', []):
        t = t0 + (f.get('at') or 0)
        if f['type'] == 'shake': put(sfx_thud(), t, gain=1.0); events.append(('thud', t))
        if f['type'] == 'flash': put(sfx_thud(), t, gain=0.6)
sfx = np.stack([L, R]); pk = np.abs(sfx).max()
if pk > 0: sfx = sfx / pk * 10 ** (a.sfx_db / 20) * 1.0

# музыка
def music():
    moods = {'calm': (57, [0, 5, 3, 7], 78, 'min7'), 'tense': (50, [0, 1, 0, 6], 96, 'dim'), 'upbeat': (60, [0, 7, 9, 5], 112, 'maj'), 'dark': (45, [0, 8, 5, 10], 70, 'min'), 'wonder': (62, [0, 4, 7, 5], 84, 'maj7')}
    root, prog, bpm, kind = moods.get(a.mood, moods['calm']); root += int(rng.integers(-2, 3))
    ch = {'min7': [0, 3, 7, 10], 'dim': [0, 3, 6, 9], 'maj': [0, 4, 7, 12], 'min': [0, 3, 7, 12], 'maj7': [0, 4, 7, 11]}[kind]
    out = np.zeros((2, N), np.float32); beat = 60 / bpm; bar = beat * 4
    nb = int(dur / bar) + 2
    for b in range(nb):
        t0 = b * bar; r = root + prog[b % len(prog)]
        for k, off in enumerate(ch):
            f = 440 * 2 ** ((r + off - 69) / 12); n = int(bar * 1.15 * SR); t = np.arange(n) / SR
            tone = sum(np.sin(2 * np.pi * f * m * t + rng.uniform(0, 6.28)) / m for m in (1, 2, 3)) * 0.2
            tone *= np.minimum(1, t / 0.35) * np.exp(-np.maximum(0, t - bar * 0.7) * 3)
            i = int(t0 * SR); seg = tone[:max(0, N - i)]
            pan = -0.5 + k * 0.33; out[0, i:i + len(seg)] += seg * (1 - max(0, pan) * 0.6); out[1, i:i + len(seg)] += seg * (1 + min(0, pan) * 0.6)
        # бас
        f = 440 * 2 ** ((r - 24 - 69) / 12); n = int(bar * SR); t = np.arange(n) / SR
        bass = np.sin(2 * np.pi * f * t) * 0.35 * np.minimum(1, t / 0.1) * np.exp(-t * 0.8)
        i = int(t0 * SR); seg = bass[:max(0, N - i)]; out[0, i:i + len(seg)] += seg; out[1, i:i + len(seg)] += seg
        # пульс (мягкий тик на 8-х)
        for q in range(8):
            tt = t0 + q * beat / 2; i = int(tt * SR); nn = int(0.06 * SR)
            if i + nn < N:
                click = np.sin(2 * np.pi * (f * 4 if q % 2 == 0 else f * 6) * np.arange(nn) / SR) * np.exp(-np.arange(nn) / SR * 60) * (0.18 if q % 2 == 0 else 0.1)
                out[0, i:i + nn] += click; out[1, i:i + nn] += click
    for c in range(2): out[c] = fade(out[c], 0.6, 1.5)
    m = np.abs(out).max(); return out / (m + 1e-9)
mus = np.zeros((2, N), np.float32)
if not a.no_music:
    mus = music() * 10 ** (a.music_db / 20)
    e = env_of(voice, 0.08); e = np.minimum(1, e / 0.06)
    # атака 80 мс, релиз 450 мс
    duck = np.zeros(N); cur = 0.0; at = 1 - np.exp(-1 / (0.08 * SR)); rl = 1 - np.exp(-1 / (0.45 * SR))
    ds = e[::441]; cs = np.zeros(len(ds)); 
    for i, x in enumerate(ds):
        cur += (at if x > cur else rl * 0.4) * (x - cur) * 18 if False else ((x - cur) * (0.35 if x > cur else 0.08)); cs[i] = cur
    duck = np.interp(np.arange(N), np.arange(len(cs)) * 441, np.clip(cs, 0, 1))
    mus *= (1 - duck * (1 - 10 ** (-7 / 20)))[None, :]
mix = np.stack([voice, voice]) + sfx + mus
mix = np.tanh(mix * 0.9) / 0.9 * 0.95
tmp = tempfile.mktemp(suffix='.wav')
with wave.open(tmp, 'wb') as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((np.clip(mix.T, -1, 1) * 32767).astype(np.int16).tobytes())
# нормализация громкости: измеряем I (ebur128) → усиление → лимитер (−1.8 dBFS) → перемер, до 3 итераций
def measure(path):
    m = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = m[m.rindex('Summary:'):]
    import re
    I = float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail).group(1)); TP = float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail).group(1))
    return I, TP
gain = 0.0; cur = tmp
for it in range(4):
    I, TP = measure(cur)
    if abs(I + 14) < 0.35 and TP <= -1.4: break
    gain += (-14 - I)
    nxt = tempfile.mktemp(suffix='.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f'volume={gain}dB,alimiter=limit=0.80:attack=3:release=60:level=disabled', '-ar', '48000', '-sample_fmt', 's16', nxt], check=True)
    if cur != tmp: os.remove(cur)
    cur = nxt
I, TP = measure(cur)
os.replace(cur, a.out)
print(f'loudness: I={I} LUFS, TP={TP} dBFS (цель −14 / ≤ −1.5)')
os.remove(tmp)
json.dump(dict(events=events, mood=a.mood, music_db=a.music_db), open(os.path.splitext(a.out)[0] + '_events.json', 'w'))
print(f'OK mix → {a.out}; SFX событий: {len(events)}; mood={a.mood}')
