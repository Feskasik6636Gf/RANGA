#!/usr/bin/env python3
"""Склейка раскадровки: script.json (то, что пишет режиссёр) + words.json + cues.json → sb.json для Remotion + проверка.
  build_sb.py work/script.json --words work/words.json --cues work/cues.json --out work/sb.json
script.json = {meta:{title,accent,seed,subtitleStyle?,letterbox?,lang?}, cast:{id:CharSpec|{base:'woman',...переопределения}}, scenes:[...]}
Сцена: {id,start,end,location,camera,cast:[{char,x,depth,beats[],talk:[[s,e],...]}],props,overlays,fx,transition,grade,note,concept?}
Что делает: duration = конец озвучки + хвост; сцены сшиваются без дыр; talk-окна → beats speak:true/false (время сцены — относительное);
ключевые слова для субтитров; проверки (ошибки → exit 1, предупреждения печатаются).
"""
import argparse, json, re, sys, os
ap = argparse.ArgumentParser()
ap.add_argument('script'); ap.add_argument('--words', required=True); ap.add_argument('--cues', required=True)
ap.add_argument('--out', default='work/sb.json'); ap.add_argument('--tail', type=float, default=1.2)
a = ap.parse_args()
S = json.load(open(a.script)); words = json.load(open(a.words)); cues = json.load(open(a.cues))
here = os.path.dirname(os.path.abspath(__file__))
KNOWN_EMO = set('neutral joy excited sad angry surprise fear doubt tired irony embarrassed thinking smug disgust love determined'.split())
KNOWN_ACT = set('idle walk run sit sit_lean think surprise scared argue show point laugh shout nod shake wave shrug facepalm cheer clap cross_arms hands_hips lean_in turn_away slump cry jump bow hold_phone tremble dance sleep hide_face'.split())
KNOWN_TR = {'cut', 'fade', 'slide', 'push', 'whip', 'iris', 'wipe', 'zoom', 'flash', 'blink'}
KNOWN_OV = set('counter bigtext card chart bubble note meter stamp phone timer pointer label'.split())
errs, warns = [], []
dur = round(max(w['e'] for w in words) + a.tail, 3)
meta = dict(fps=30, width=1920, height=1080, seed=S.get('meta', {}).get('seed', 7), duration=dur)
meta.update({k: v for k, v in S.get('meta', {}).items() if k not in ('duration', 'fps', 'width', 'height')})
sc = sorted(S['scenes'], key=lambda s: s['start'])
# сшиваем: каждая сцена кончается там, где начинается следующая; первая с 0; последняя до duration
sc[0]['start'] = 0.0
for i, s in enumerate(sc):
    s['end'] = sc[i + 1]['start'] if i + 1 < len(sc) else dur
    # привязка границ к кадру 30 fps
    s['start'] = round(round(s['start'] * 30) / 30, 4); s['end'] = round(round(s['end'] * 30) / 30, 4)
for i, s in enumerate(sc[:-1]): s['end'] = sc[i + 1]['start']
# talk → beats
for s in sc:
    for c in s.get('cast', []):
        tk = c.pop('talk', None)
        if tk is None: continue
        c.pop('speaker', None)
        bt = c.setdefault('beats', [{'t': 0}])
        ev = []
        for (x, y) in tk:
            ev.append((max(0, x - s['start'] - 0.05), True)); ev.append((max(0, y - s['start'] + 0.1), False))
        # слить: speak-бит наследует остальное (липкие параметры), поэтому просто добавляем отдельные биты
        bt[:] = [b for b in bt if b.get('speak') is None] + [{'t': round(t, 3), 'speak': v} for t, v in ev]
        if not any(b['t'] <= 0.001 for b in bt): bt.insert(0, {'t': 0, 'speak': False})
        else:
            for b in bt:
                if b['t'] <= 0.001 and 'speak' not in b: b['speak'] = False
        bt.sort(key=lambda b: b['t'])
# ключевые слова: если не заданы — оставляем движку (самое длинное не-стоп-слово)
kws = S.get('keywords') or []
for w in words:
    if any(k.lower() == re.sub(r'\W', '', w['w'].lower()) for k in kws): w['kw'] = True
    w.pop('db', None)
# ---------- проверки
ids = set()
for i, s in enumerate(sc):
    if s['id'] in ids: errs.append(f"дубль id сцены {s['id']}")
    ids.add(s['id'])
    d = s['end'] - s['start']
    if d < 0.8: warns.append(f"{s['id']}: сцена {d:.2f} с (<0.8 с)")
    if d > 8: warns.append(f"{s['id']}: сцена {d:.1f} с (>8 с) — нужны события/камера/оверлеи внутри")
    tr = (s.get('transition') or {}).get('type')
    if tr and tr not in KNOWN_TR: errs.append(f"{s['id']}: неизвестный переход {tr}")
    for c in s.get('cast', []):
        if c['char'] not in S['cast']: errs.append(f"{s['id']}: персонажа {c['char']} нет в cast")
        for b in c.get('beats', []):
            if b.get('emotion') and b['emotion'] not in KNOWN_EMO: errs.append(f"{s['id']}/{c['char']}: эмоция {b['emotion']}")
            if b.get('action') and b['action'] not in KNOWN_ACT: errs.append(f"{s['id']}/{c['char']}: действие {b['action']}")
            if b['t'] > d + 0.01: warns.append(f"{s['id']}/{c['char']}: бит t={b['t']} за пределами сцены ({d:.2f})")
    for o in s.get('overlays', []):
        if o['type'] not in KNOWN_OV: errs.append(f"{s['id']}: неизвестный оверлей {o['type']}")
        if o['at'] + o['dur'] > d + 0.05: warns.append(f"{s['id']}: оверлей {o['type']} выходит за сцену")
    if not (s.get('camera') or {}).get('move'): warns.append(f"{s['id']}: нет движения камеры")
# перекрытие cues и слов
if words[0]['s'] > 1.5: warns.append(f"тишина в начале {words[0]['s']:.1f} с — первые 3 с должны удерживать: добавить событие")
sb = dict(meta=meta, cast=S['cast'], scenes=sc, words=words, cues=cues)
if S.get('concept'): sb['concept'] = S['concept']
# расширение базовых персонажей {base:..} делает движок (specOf); здесь просто проверка наличия
for k, v in S['cast'].items():
    if not isinstance(v, dict): errs.append(f'cast.{k}: не объект')
json.dump(dict(sb=sb), open(a.out, 'w'), ensure_ascii=False)
print(f'sb: {dur:.1f} с, сцен {len(sc)}, слов {len(words)}, cues {len(cues)}')
for w in warns: print('WARN', w)
for e in errs: print('ERROR', e)
sys.exit(1 if errs else 0)
