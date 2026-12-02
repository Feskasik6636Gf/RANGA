#!/usr/bin/env python3
"""Синхронизация монтажа с речью + оценка соотношения голос/фон.
  python3 tools/sync_check.py <vid>
Вход: analysis/metrics/<vid>_cuts.csv, analysis/audio/<vid>_words.json, <vid>_audio_100ms.csv
Выход: analysis/audio/<vid>_sync.json
- для каждой достоверной склейки: расстояние (мс) до ближайшего начала слова, до ближайшей паузы >=250 мс, попадает ли внутрь слова;
- фон (музыка/эффекты) оценивается по уровню в паузах между словами 0,25–1,5 с внутри речи (ПРИМЕРНО, без разделения источников);
- «ducking»: сравнение уровня в коротких паузах внутри речи и в длинных паузах (>1,5 с).
"""
import sys, json
import numpy as np
import pandas as pd

vid = sys.argv[1]
cuts = pd.read_csv(f'analysis/metrics/{vid}_cuts.csv')
cuts = cuts[cuts.confident & ~cuts.kind.str.startswith('уход')]
words = json.load(open(f'analysis/audio/{vid}_words.json'))
a = pd.read_csv(f'analysis/audio/{vid}_audio_100ms.csv')
ws = np.array([w[0] for w in words]); we = np.array([w[1] for w in words])
res = []
gaps = [(we[k], ws[k + 1]) for k in range(len(words) - 1) if ws[k + 1] - we[k] >= 0.25]
gs = np.array([g[0] for g in gaps]); ge = np.array([g[1] for g in gaps])
for _, c in cuts.iterrows():
    t = c.t
    d_start = float(np.min(np.abs(ws - t))) if len(ws) else None
    inside = bool(((ws < t - 0.05) & (we > t + 0.05)).any())
    in_gap = bool(((gs <= t) & (ge >= t)).any()) if len(gs) else False
    d_gap = 0.0 if in_gap else (float(np.min(np.minimum(np.abs(gs - t), np.abs(ge - t)))) if len(gs) else None)
    res.append(dict(t=round(t, 3), tc=c.tc, d_word_start_ms=round(d_start * 1000) if d_start is not None else None, inside_word=inside, in_pause=in_gap,
                    d_pause_ms=round(d_gap * 1000) if d_gap is not None else None))
r = pd.DataFrame(res)
out = dict(cuts=len(r))
if len(r):
    out.update(cuts_inside_word_pct=round(100 * r.inside_word.mean(), 1), cuts_in_pause_pct=round(100 * r.in_pause.mean(), 1),
               cuts_within_100ms_of_word_start_pct=round(100 * (r.d_word_start_ms <= 100).mean(), 1),
               median_d_word_start_ms=float(r.d_word_start_ms.median()))
# уровни
def lvl(t0, t1):
    m = (a.t >= t0) & (a.t < t1)
    v = a.lufs_M[m]
    v = v[np.isfinite(v) & (v > -70)]
    return float(np.median(v)) if len(v) else None
short_g = [lvl(s + 0.05, e - 0.05) for s, e in gaps if 0.3 <= e - s <= 1.5]
long_g = [lvl(s + 0.1, e - 0.1) for s, e in gaps if e - s > 1.5]
speech = [lvl(ws[k], we[k]) for k in range(0, len(words), 5) if we[k] - ws[k] > 0.2]
f = lambda L: round(float(np.median([x for x in L if x is not None])), 1) if any(x is not None for x in L) else None
out.update(speech_level_lufsM_median=f(speech), bg_in_short_pauses_lufsM_median=f(short_g), bg_in_long_pauses_lufsM_median=f(long_g),
           n_short_pauses=len(short_g), n_long_pauses=len(long_g))
if out['speech_level_lufsM_median'] is not None and out['bg_in_short_pauses_lufsM_median'] is not None:
    out['voice_over_bg_db_approx'] = round(out['speech_level_lufsM_median'] - out['bg_in_short_pauses_lufsM_median'], 1)
if out.get('bg_in_long_pauses_lufsM_median') is not None and out.get('bg_in_short_pauses_lufsM_median') is not None:
    out['bg_rise_in_long_pauses_db_approx'] = round(out['bg_in_long_pauses_lufsM_median'] - out['bg_in_short_pauses_lufsM_median'], 1)
# паузы > 1 с в речи
out['pauses_gt1s'] = [[round(s, 2), round(e - s, 2)] for s, e in gaps if e - s > 1.0][:200]
out['per_cut'] = res
json.dump(out, open(f'analysis/audio/{vid}_sync.json', 'w'), indent=1, ensure_ascii=False)
print(vid, {k: v for k, v in out.items() if k not in ('per_cut', 'pauses_gt1s')})
