#!/usr/bin/env python3
"""Озвучка → формы рта (A–H, X) по времени.
  lipsync.py work/voice.wav --words work/words.json --out work/cues.json [--lang en]
1) Rhubarb Lip Sync (vendor/rhubarb/rhubarb или $DOKON_RHUBARB или PATH): лучше всего для английского; для других языков — --recognizer phonetic.
2) Запасной вариант (если Rhubarb не собран): собственный маппер «слова + огибающая громкости» — гласные по буквам слова, закрытый рот в паузах.
"""
import argparse, json, os, shutil, subprocess, sys
import numpy as np
ap = argparse.ArgumentParser()
ap.add_argument('wav'); ap.add_argument('--words'); ap.add_argument('--out', default='work/cues.json'); ap.add_argument('--lang', default='auto')
ap.add_argument('--engine', default='auto', choices=['auto', 'rhubarb', 'fallback'])
a = ap.parse_args()
here = os.path.dirname(os.path.abspath(__file__))
cands = [os.environ.get('DOKON_RHUBARB'), os.path.join(here, '..', 'vendor', 'rhubarb', 'rhubarb'), shutil.which('rhubarb'), '/tmp/rhubarb-src/build/rhubarb/rhubarb']
rh = next((c for c in cands if c and os.path.exists(c)), None)

def via_rhubarb():
    cmd = [rh, '-f', 'json', '--machineReadable', '-q', a.wav]
    if a.lang not in ('en', 'auto'): cmd += ['--recognizer', 'phonetic']
    out = subprocess.run(cmd, capture_output=True, text=True)
    j = json.loads(out.stdout[out.stdout.index('{'):])
    return [dict(start=c['start'], end=c['end'], value=c['value']) for c in j['mouthCues']], 'rhubarb'

def fallback():
    import wave
    with wave.open(a.wav) as wf:
        sr = wf.getframerate(); x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(np.float32) / 32768
    hop = int(sr * 0.04)
    env = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    env = env / (np.percentile(env, 95) + 1e-9)
    words = json.load(open(a.words)) if a.words else []
    V = {'a': 'D', 'я': 'D', 'а': 'D', 'e': 'C', 'э': 'C', 'е': 'C', 'i': 'B', 'и': 'B', 'ы': 'B', 'o': 'E', 'о': 'E', 'u': 'F', 'у': 'F', 'ю': 'F', 'ё': 'E', 'y': 'B'}
    cues = []
    def add(s, e, v):
        if e - s < 0.02: return
        if cues and cues[-1]['value'] == v and abs(cues[-1]['end'] - s) < 1e-3: cues[-1]['end'] = round(e, 3)
        else: cues.append(dict(start=round(s, 3), end=round(e, 3), value=v))
    t = 0.0
    for w in words:
        if w['s'] > t: add(t, w['s'], 'X')
        letters = [c for c in w['w'].lower() if c.isalpha()]
        vs = [V[c] for c in letters if c in V] or ['C']
        # губные согласные в начале → A, f/v → G
        first = letters[0] if letters else ''
        step = (w['e'] - w['s']) / (len(vs) + 1)
        tt = w['s']
        if first in 'mbpмбп': add(tt, tt + step * 0.6, 'A'); tt += step * 0.6
        elif first in 'fvфв': add(tt, tt + step * 0.6, 'G'); tt += step * 0.6
        for k, v in enumerate(vs):
            i0 = min(len(env) - 1, int((tt) / 0.04)); amp = env[i0]
            vv = v if amp > 0.45 else ('C' if amp > 0.2 else 'B')
            add(tt, min(w['e'], tt + step * 1.0), vv); tt += step
        add(tt, w['e'], 'B' if env[min(len(env) - 1, int(w['e'] / 0.04))] > 0.2 else 'X')
        t = w['e']
    add(t, len(x) / sr, 'X')
    return cues, 'fallback(words+envelope)'

try:
    if a.engine != 'fallback' and rh:
        cues, eng = via_rhubarb()
    else:
        cues, eng = fallback()
except Exception as e:
    print('rhubarb failed:', e, file=sys.stderr)
    cues, eng = fallback()
os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
json.dump(cues, open(a.out, 'w'))
print(f'OK engine={eng} cues={len(cues)}')
