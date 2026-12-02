#!/usr/bin/env python3
"""Инструменты режиссёра (проверки ДО рендера).
  director.py check work/script.json [--speech work/speech.json]   — шаблонность, темп монтажа, первые 3 с, статичность, разнообразие
  director.py commit work/script.json --title "..."                — записать приёмы ролика в history/used_devices.json
  director.py history                                              — что уже использовано в прошлых роликах
«Отпечаток» ролика = набор приёмов: место действия, палитра, ходы камеры, переходы, оверлеи, FX, открывающий приём, метафоры (поле concept.metaphors).
Правило: новый ролик не должен повторять >40 % отпечатка любого из последних 3 роликов и не должен открываться тем же приёмом, что один из последних 2.
"""
import json, os, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); HIST = os.path.join(HERE, '..', 'history', 'used_devices.json')
BENCH = os.path.join(HERE, '..', 'references', 'bench_summary.json')

def fingerprint(S):
    f = set()
    sc = S['scenes']
    for s in sc:
        loc = s.get('location', {}); f.add('loc:' + str(loc.get('type'))); f.add('pal:' + str(loc.get('pal') or loc.get('palette')))
        cam = (s.get('camera') or {}).get('move'); f.add('cam:' + str(cam))
        tr = (s.get('transition') or {}).get('type')
        if tr: f.add('tr:' + tr)
        for o in s.get('overlays', []): f.add('ov:' + o['type'])
        for x in s.get('fx', []): f.add('fx:' + x['type'])
        for c in s.get('cast', []):
            for b in c.get('beats', []):
                if b.get('action'): f.add('act:' + b['action'])
        for p in s.get('props', []): f.add('prop:' + p['type'])
    co = S.get('concept', {})
    f.add('open:' + str(co.get('opening', 'none')))
    for m in co.get('metaphors', []): f.add('meta:' + m.strip().lower())
    f.add('mood:' + str(co.get('mood', '')))
    return sorted(f)

def load_hist():
    return json.load(open(HIST)) if os.path.exists(HIST) else []

def check(S, speech=None):
    rep = {'errors': [], 'warnings': [], 'ok': []}
    sc = sorted(S['scenes'], key=lambda s: s['start'])
    dur = sc[-1]['end'] if sc else 0
    durs = [s['end'] - s['start'] for s in sc]
    asl = sum(durs) / len(durs)
    cpm = (len(sc) - 1) / (dur / 60) if dur else 0
    bench = json.load(open(BENCH)) if os.path.exists(BENCH) else {}
    b_asl = bench.get('asl', {}); b_cpm = bench.get('cuts_per_min', {})
    rep['stats'] = dict(duration=round(dur, 1), scenes=len(sc), asl=round(asl, 2), cuts_per_min=round(cpm, 1), longest=round(max(durs), 1), shortest=round(min(durs), 2))
    # темп: в диапазоне конкурента (p25–p75 с допуском)
    lo, hi = b_asl.get('p25', 2.5) * 0.8, b_asl.get('p75', 3.55) * 1.5
    (rep['ok'] if lo <= asl <= hi else rep['warnings']).append(f'ASL {asl:.2f} с (конкурент: медиана {b_asl.get("med")} с, p25–p75 {b_asl.get("p25")}–{b_asl.get("p75")})')
    # первые 3 с: должно быть событие (склейка или оверлей/FX/действие) — у конкурента 1 склейка в 0–3 с у большинства, 0 у 6 из 18; но всегда есть движение/текст
    first = [s for s in sc if s['start'] < 3]
    ev = 0
    for s in first:
        ev += sum(1 for o in s.get('overlays', []) if s['start'] + o['at'] < 3) + sum(1 for x in s.get('fx', []) if s['start'] + (x.get('at') or 0) < 3)
        ev += sum(1 for c in s.get('cast', []) for b in c.get('beats', []) if b.get('action') not in (None, 'idle') and s['start'] + b['t'] < 3)
    ev += len(first) - 1
    (rep['ok'] if ev >= 2 else rep['errors']).append(f'первые 3 с: событий {ev} (нужно ≥ 2: переход/оверлей/действие/FX)')
    # статичность: сцена > 4 с обязана иметь ≥ 1 событие внутри
    for s in sc:
        d = s['end'] - s['start']
        inner = len(s.get('overlays', [])) + len(s.get('fx', [])) + sum(1 for c in s.get('cast', []) for b in c.get('beats', []) if b['t'] > 0.3 and b.get('action'))
        cam = (s.get('camera') or {}).get('move') not in (None, 'static')
        if d > 4 and inner < 1 and not cam: rep['errors'].append(f"{s['id']}: {d:.1f} с без событий и без движения камеры")
        elif d > 6 and inner < 2: rep['warnings'].append(f"{s['id']}: {d:.1f} с, внутри лишь {inner} событий")
    # повторы подряд
    for k in ('type',):
        seq = [s.get('location', {}).get(k) for s in sc]
        run = max((len(list(g)) for _, g in __import__('itertools').groupby(seq)), default=1)
        if run > 2: rep['warnings'].append(f'одно место {run} сцен подряд')
    cams = [(s.get('camera') or {}).get('move') for s in sc]
    c = collections.Counter(cams)
    if c and c.most_common(1)[0][1] / len(sc) > 0.45: rep['warnings'].append(f'камера «{c.most_common(1)[0][0]}» в {c.most_common(1)[0][1]}/{len(sc)} сцен — однообразно')
    trs = collections.Counter((s.get('transition') or {}).get('type', 'cut') for s in sc[1:])
    if len(trs) < 3 and len(sc) > 8: rep['warnings'].append(f'мало разных переходов: {dict(trs)}')
    # метафоры vs дословность
    co = S.get('concept', {})
    if not co: rep['errors'].append('нет блока concept (идея, настроение, открывающий приём, метафоры)')
    else:
        for k in ('idea', 'mood', 'opening', 'metaphors'):
            if k not in co: rep['errors'].append(f'concept.{k} не задан')
        if len(co.get('metaphors', [])) < max(2, len(sc) // 6): rep['warnings'].append(f'метафор {len(co.get("metaphors", []))} на {len(sc)} сцен — раскадровка слишком буквальная')
    # шаблонность относительно истории
    fp = set(fingerprint(S)); hist = load_hist()
    rep['fingerprint_size'] = len(fp)
    for i, h in enumerate(reversed(hist[-3:])):
        hf = set(h['fingerprint']); j = len(fp & hf) / max(1, len(fp | hf))
        # считаем только «содержательные» ключи (без mood/pal) для порога
        core = lambda x: {k for k in x if k.split(':')[0] in ('loc', 'cam', 'tr', 'ov', 'fx', 'prop', 'meta', 'open')}
        jc = len(core(fp) & core(hf)) / max(1, len(core(fp) | core(hf)))
        msg = f'сходство с «{h["title"]}»: {jc * 100:.0f} % (по приёмам)'
        (rep['errors'] if jc > 0.55 else rep['warnings'] if jc > 0.4 else rep['ok']).append(msg)
        if i < 2 and ('open:' + str(co.get('opening'))) in hf: rep['errors'].append(f'открытие «{co.get("opening")}» уже было в «{h["title"]}»')
        rep.setdefault('overlap', []).append(dict(title=h['title'], jaccard_core=round(jc, 2), same=sorted(core(fp) & core(hf))[:12]))
    # речь
    if speech:
        sp = json.load(open(speech)); rep['stats']['wpm'] = sp.get('wpm')
        gaps = [p for p in sp.get('pauses', []) if p['dur'] > 1.2]
        if gaps: rep['warnings'].append(f'паузы > 1.2 с: {[(round(g["at"], 1), g["dur"]) for g in gaps]} — закрыть событием/музыкой')
    return rep

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'history':
        for h in load_hist(): print(h['title'], len(h['fingerprint']), 'приёмов')
    else:
        S = json.load(open(sys.argv[2])); S = S.get('sb', S)
        if cmd == 'check':
            sp = sys.argv[sys.argv.index('--speech') + 1] if '--speech' in sys.argv else None
            r = check(S, sp); print(json.dumps(r, ensure_ascii=False, indent=1))
            sys.exit(1 if r['errors'] else 0)
        elif cmd == 'commit':
            title = sys.argv[sys.argv.index('--title') + 1]
            h = load_hist(); h.append(dict(title=title, fingerprint=fingerprint(S), concept=S.get('concept', {}))); os.makedirs(os.path.dirname(HIST), exist_ok=True)
            json.dump(h, open(HIST, 'w'), ensure_ascii=False, indent=1); print('записано, роликов в истории:', len(h))
