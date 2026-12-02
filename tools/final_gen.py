#!/usr/bin/env python3
"""Сборка analysis/FINAL.md из отчётов analysis/reports/video_XX.md + метрик."""
import re, os, json, csv, glob
os.chdir('/home/user/RANGA')
names = {r['id'].rsplit('.', 1)[0]: re.sub(r'\s*\[[A-Za-z0-9_-]{11}\]\.\w+$', '', r['original']) for r in csv.DictReader(open('analysis/00_name_map.tsv'), delimiter='\t')}
depth = {'video_07': 'полный (мой просмотр + листы агента, частично перепроверены)', 'video_02': 'заметки агента по всем листам (гипотезы) + мои проверки 11 кадров и обзора',
         'video_11': 'заметки агента по всем листам (гипотезы) + мои проверки 4 кадров'}
SEV = {'критично': 0, 'серьёзно': 1, 'средне': 2, 'мелко': 3}
F = []  # находки
for f in sorted(glob.glob('analysis/reports/video_*.md')):
    vid = os.path.basename(f)[:-3]
    s = open(f).read()
    for m in re.finditer(r'#{3,4} (\d+)\. (.+?)\n(.*?)(?=\n#{3,4} |\n## )', s, re.S):
        b = m.group(3)
        g = lambda k: (re.search(k + r'[^\n]*?: ?(.+)', b) or [None, ''])[1].strip()
        ty = g('Тип')[:1]
        if ty not in 'ABC' or not ty:
            continue
        F.append(dict(vid=vid, n=int(m.group(1)), title=m.group(2).strip(), tc=g('Таймкод'), type=ty, cat=g('Категория'), sev=g('Серьёзность').split(' ')[0].strip('(,'),
                      ev=g('Кадр-доказательство')))
rows = []
for i in range(1, 19):
    v = f'video_{i:02d}'
    st = json.load(open(f'analysis/metrics/{v}_stage2.json')); au = json.load(open(f'analysis/audio/{v}_audio_summary.json'))
    pr = json.load(open(f'analysis/probe_{v}.json')); vs = [s for s in pr['streams'] if s['codec_type'] == 'video'][0]
    ff = [x for x in F if x['vid'] == v]
    rows.append(dict(v=v, title=names[v], dur=f"{int(st['duration_s'] // 60)}:{int(st['duration_s'] % 60):02d}", fps=f"{st['fps']:.0f}", res=f"{vs['width']}×{vs['height']} {vs['codec_name']}",
                     asl=st['asl_s'], cuts=st['shots'] - 1, lufs=au['integrated_lufs'], tp=au['true_peak_dbfs'], A=sum(x['type'] == 'A' for x in ff), B=sum(x['type'] == 'B' for x in ff),
                     C=sum(x['type'] == 'C' for x in ff), ser=sum(x['sev'] == 'серьёзно' for x in ff), depth=depth.get(v, 'поверхностный')))
T = '| Ролик | Название | Длит. | fps | Формат | Склеек | ASL, с | LUFS | True peak | A | B | C | из них «серьёзно» | Глубина проверки |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
for r in rows:
    T += f"| [{r['v']}](reports/{r['v']}.md) | {r['title']} | {r['dur']} | {r['fps']} | {r['res']} | {r['cuts']} | {r['asl']} | {r['lufs']} | {r['tp']} | {r['A']} | {r['B']} | {r['C']} | {r['ser']} | {r['depth']} |\n"
tot = {k: sum(r[k] for r in rows) for k in 'ABC'}
def tbl(typ):
    xs = sorted([x for x in F if x['type'] == typ], key=lambda x: (SEV.get(x['sev'], 9), x['vid'], x['n']))
    t = '| № | Серьёзность | Ролик | Таймкод | Категория | Проблема | Подробно |\n|---|---|---|---|---|---|---|\n'
    for k, x in enumerate(xs, 1):
        t += f"| {typ}{k} | {x['sev']} | {x['vid']} | {x['tc'][:70]} | {x['cat'][:30]} | {x['title']} | [отчёт](reports/{x['vid']}.md) |\n"
    return t
sevtab = '| Тип | критично | серьёзно | средне | мелко | всего |\n|---|---|---|---|---|---|\n'
for typ in 'ABC':
    c = [sum(1 for x in F if x['type'] == typ and x['sev'] == s) for s in SEV]
    sevtab += f"| {typ} | " + ' | '.join(map(str, c)) + f" | {sum(c)} |\n"
open('/tmp/claude-0/final_parts.json', 'w').write(json.dumps(dict(table=T, A=tbl('A'), B=tbl('B'), C=tbl('C'), sev=sevtab, tot=tot, n=len(F)), ensure_ascii=False))
print(len(F), tot)
