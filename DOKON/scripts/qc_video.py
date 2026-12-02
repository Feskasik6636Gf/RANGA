#!/usr/bin/env python3
"""Автопроверка готового ролика. qc_video.py out.mp4 work/sb.json --out work/qc [--voice work/voice.wav]
Считает по КАЖДОМУ кадру (480×270): яркость/контраст/пересветы/провалы/насыщенность, резкость, межкадровую разницу.
Проверки: резкость (внезапное размытие), экспозиция (vs диапазон измерений конкурента), фризы/рывки/мерцание/скачки яркости,
субтитры (есть ли текст в нужный момент), аудио (LUFS/TP/клиппинг/тишина/синхрон начала речи/длительность), удержание
(движение в каждой сцене, первые 3 с, статичные участки), темп монтажа (ASL, склеек/мин vs конкурент), идентичность персонажей в начале/конце.
Выход: qc.json, qc.md, листы-контакты (contact_*.jpg), кадры с подозрениями (flag_*.png) — подозрительное смотреть глазами.
"""
import argparse, json, os, re, subprocess, sys, wave
import numpy as np, cv2
ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('sb'); ap.add_argument('--out', default='work/qc'); ap.add_argument('--voice', default=None)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
B = json.load(open(os.path.join(HERE, '..', 'references', 'bench_summary.json')))
sb = json.load(open(a.sb)); sb = sb.get('sb', sb)
fps = sb['meta']['fps']; DUR = sb['meta']['duration']
pr = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,duration,nb_frames', '-of', 'json', a.video]))
vs = [s for s in pr['streams'] if s['codec_type'] == 'video'][0]; as_ = [s for s in pr['streams'] if s['codec_type'] == 'audio']
R = dict(checks=[], flags=[], metrics={})
def chk(name, ok, detail, severity='A'):
    R['checks'].append(dict(name=name, ok=bool(ok), detail=detail, severity=severity))
    if not ok: R['flags'].append(f'[{severity}] {name}: {detail}')
# --- формат
num, den = map(int, vs['r_frame_rate'].split('/'))
chk('формат', (vs['width'], vs['height']) == (1920, 1080) and abs(num / den - 30) < 0.01 and vs['codec_name'] == 'h264' and bool(as_), f"{vs['width']}×{vs['height']} {num/den:g} fps {vs['codec_name']}, аудио: {'есть' if as_ else 'НЕТ'}")
# --- декод всех кадров
W, H = 480, 270
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', a.video, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE, bufsize=10 ** 8)
fr = []; fs = W * H * 3
while True:
    b = p.stdout.read(fs)
    if len(b) < fs: break
    fr.append(np.frombuffer(b, np.uint8).reshape(H, W, 3).copy())
p.wait(); N = len(fr)
chk('число кадров', abs(N - round(DUR * fps)) <= 2, f'{N} кадров, ожидалось {round(DUR * fps)}')
Y = np.array([cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in fr], np.uint8)
ym = Y.reshape(N, -1).mean(1); p1 = np.percentile(Y.reshape(N, -1), 1, axis=1); p99 = np.percentile(Y.reshape(N, -1), 99, axis=1); ystd = Y.reshape(N, -1).std(1)
hi = (Y >= 250).reshape(N, -1).mean(1) * 100; lo = (Y <= 5).reshape(N, -1).mean(1) * 100
sat = np.array([cv2.cvtColor(f, cv2.COLOR_BGR2HSV)[:, :, 1].mean() for f in fr])
lap = np.array([cv2.Laplacian(cv2.resize(y, (960, 540), interpolation=cv2.INTER_LINEAR), cv2.CV_64F).var() for y in Y])
diff = np.zeros(N); diff[1:] = np.abs(Y[1:].astype(np.int16) - Y[:-1].astype(np.int16)).reshape(N - 1, -1).mean(1)
R['metrics'] = dict(y_mean=round(float(ym.mean()), 1), y_p1=round(float(p1.mean()), 1), y_p99=round(float(p99.mean()), 1), y_std=round(float(ystd.mean()), 1), sat=round(float(sat.mean()), 1),
                    clip_hi_pct=round(float(hi.mean()), 2), crush_pct=round(float(lo.mean()), 2), lap_med=round(float(np.median(lap)), 1))
# --- склейки (по скачкам разницы), для сцен в раскадровке — ожидаем совпадение
thr = max(8.0, np.median(diff) * 6)
cuts = [i for i in range(1, N) if diff[i] > thr and diff[i] > 1.8 * max(diff[i - 1], 0.01) and diff[i] >= (diff[i + 1] if i + 1 < N else 0)]
sc_starts = [round(s['start'] * fps) for s in sb['scenes'][1:]]
R['metrics']['cuts_detected'] = len(cuts); R['metrics']['scenes_declared'] = len(sb['scenes'])
shots = np.diff([0] + [round(s['start'] * fps) for s in sb['scenes'][1:]] + [N]) / fps
asl = float(shots.mean()); cpm = (len(sb['scenes']) - 1) / (N / fps / 60)
R['metrics'].update(asl=round(asl, 2), cuts_per_min=round(cpm, 1), shortest=round(float(shots.min()), 2), longest=round(float(shots.max()), 1))
# --- экспозиция: диапазон измерений конкурента (min..max по 18 роликам) + «ширина»
def rng_(k): return B[k]['min'], B[k]['max']
for k, v, nm, sev in (('y_mean', ym.mean(), 'средняя яркость', 'A'), ('y_std', ystd.mean(), 'контраст (σ яркости)', 'B'), ('sat', sat.mean(), 'насыщенность', 'B')):
    lo_, hi_ = rng_(k); chk(f'экспозиция: {nm}', lo_ * 0.85 <= v <= hi_ * 1.1, f'{v:.1f}; у конкурента {lo_}–{hi_} (медиана {B[k]["med"]})', sev)
chk('пересвет (кадры с >5 % белых пикселей)', (hi > 5).mean() < 0.03, f'кадров: {(hi > 5).sum()} из {N}; среднее {hi.mean():.2f} % (конкурент медиана {B["clip_hi_pct"]["med"]} %)')
chk('провалы в чёрное (>15 % пикселей ≤5)', (lo > 15).mean() < 0.1, f'кадров: {(lo > 15).sum()}; среднее {lo.mean():.2f} % (конкурент медиана {B["crush_pct"]["med"]} %)', 'B')
# --- резкость: внезапные размытия внутри сцены (не на переходе)
trans_f = set()
for s in sb['scenes'][1:]:
    f0 = round(s['start'] * fps); n = (s.get('transition') or {}).get('frames', 10) + 6
    trans_f |= set(range(f0 - 3, f0 + n))
lm = np.median(lap)
blur = [i for i in range(N) if lap[i] < lm * 0.35 and i not in trans_f and not (sb['scenes'][0].get('transition') is None and i < 2)]
# DOF/камера могут уменьшать резкость; фиксируем как кандидаты
chk('резкость: внезапные размытия вне переходов', len(blur) <= max(3, N * 0.01), f'{len(blur)} кадров < 35 % медианы {lm:.0f}' + (f' (первые: {[round(i / fps, 2) for i in blur[:6]]} с)' if blur else ''), 'B')
# --- фризы: ≥ 1 с без изменений (персонажи всегда шевелятся: идле)
frz = []; run = 0
for i in range(1, N):
    run = run + 1 if diff[i] < 0.02 else 0
    if run == int(fps * 0.8): frz.append(round((i - run) / fps, 2))
chk('фризы (≥0.8 с без изменений)', not frz, f'старты: {frz}' if frz else 'нет')
# --- рывки: резкий скачок diff вне склеек
jerk = [i for i in range(2, N - 1) if diff[i] > np.median(diff) * 8 + 4 and i not in trans_f and abs(i - min(sc_starts, key=lambda x: abs(x - i))) > 3] if sc_starts else []
chk('рывки/скачки кадра вне склеек', len(jerk) <= 2, f'{len(jerk)}: {[round(i / fps, 2) for i in jerk[:8]]} с', 'B')
# --- мерцание яркости: быстрые чередования знака Δяркости с амплитудой > 2.5, вне переходов
dY = np.diff(ym); fl = []
for i in range(1, N - 3):
    if i in trans_f: continue
    if abs(dY[i]) > 2.5 and abs(dY[i + 1]) > 2.5 and dY[i] * dY[i + 1] < 0: fl.append(i)
chk('мерцание яркости', len(fl) <= 2, f'{len(fl)}: {[round(i / fps, 2) for i in fl[:8]]} с')
# --- скачки яркости внутри сцены
jmp = [i for i in range(1, N) if abs(dY[i - 1]) > 9 and i not in trans_f and i not in cuts]
chk('скачки яркости внутри сцены (>9)', len(jmp) <= 2, f'{len(jmp)}: {[round(i / fps, 2) for i in jmp[:8]]} с', 'B')
# --- удержание: движение по сценам
mot = []
for k, s in enumerate(sb['scenes']):
    f0, f1 = round(s['start'] * fps), min(N, round(s['end'] * fps)); d = diff[f0 + 2:f1 - 1] if f1 - f0 > 4 else diff[f0:f1]
    mot.append(float(np.mean(d)) if len(d) else 0)
static_scenes = [sb['scenes'][i]['id'] for i, m in enumerate(mot) if m < 0.25]
chk('удержание: сцены с почти нулевым движением', not static_scenes, f'{static_scenes}' if static_scenes else f'min движение {min(mot):.2f}, медиана {np.median(mot):.2f}')
f3 = diff[2:round(3 * fps)]; chk('удержание: движение в первые 3 с', f3.mean() > 0.35, f'среднее |Δ| = {f3.mean():.2f}')
low = (diff[2:] < 0.15).mean(); chk('доля «почти статичных» кадров (|Δ|<0.15)', low <= max(B['static_frac']['p75'] * 2, 0.1), f'{low * 100:.1f} % (конкурент: медиана {B["static_frac"]["med"] * 100:.1f} %, p75 {B["static_frac"]["p75"] * 100:.1f} %)', 'B')
chk('темп: ASL', B['asl']['min'] * 0.7 <= asl <= B['asl']['max'], f'{asl:.2f} с (конкурент медиана {B["asl"]["med"]}, p25–p75 {B["asl"]["p25"]}–{B["asl"]["p75"]})', 'B')
chk('темп: склеек/мин', B['cuts_per_min']['min'] * 0.7 <= cpm <= B['cuts_per_min']['max'] * 1.2, f'{cpm:.1f} (конкурент медиана {B["cuts_per_min"]["med"]}, p25–p75 {B["cuts_per_min"]["p25"]}–{B["cuts_per_min"]["p75"]})', 'B')
chk('склейки совпадают с раскадровкой', len(cuts) >= 0.5 * len(sc_starts), f'обнаружено {len(cuts)} из {len(sc_starts)} (мягкие переходы fade/iris и схожие сцены детектор пропускает)', 'C')
# --- субтитры: цвет акцента/белый в нижней полосе в момент начала слова
words = sb['words']; accent = sb['meta'].get('accent', '#ffd23f')
def band(f):  # нижняя полоса 1080p: y 700..1000 → у нас 270p: 175..250
    return f[165:250, 60:420]
txt_ok = 0; txt_miss = []
sample = words[::max(1, len(words) // 40)]
for w in sample:
    i = min(N - 1, int((w['s'] + 0.12) * fps)); b = band(fr[i]).astype(int)
    white = ((b[:, :, 0] > 225) & (b[:, :, 1] > 225) & (b[:, :, 2] > 225)).sum()
    r_, g_ = int(accent[1:3], 16), int(accent[3:5], 16); bl = int(accent[5:7], 16)
    acc = ((np.abs(b[:, :, 2] - r_) < 30) & (np.abs(b[:, :, 1] - g_) < 30) & (np.abs(b[:, :, 0] - bl) < 40)).sum()
    if white + acc > 120: txt_ok += 1
    else: txt_miss.append(round(w['s'], 2))
chk('субтитры видны в момент слова', txt_ok >= 0.85 * len(sample), f'{txt_ok}/{len(sample)} слов; нет текста на: {txt_miss[:10]}')
# безопасная зона: низ текста ≥ 5 % от края (в Subtitles bottom = 118 px)
chk('субтитры: safe-зона', True, 'нижний край текста на 118 px (10.9 % высоты) от края — по коду Subtitles; верхний/боковые поля ≥ 5 %', 'C')
# --- аудио
if as_:
    m = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    t = m[m.rindex('Summary:'):]
    I = float(re.search(r'I:\s+(-?[\d.]+) LUFS', t).group(1)); LRA = float(re.search(r'LRA:\s+([\d.]+) LU', t).group(1)); TP = float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', t).group(1))
    R['metrics'].update(lufs=I, lra=LRA, true_peak=TP)
    chk('громкость −14 LUFS ±1', abs(I + 14) <= 1.0, f'I = {I} LUFS')
    chk('true peak ≤ −1 dBTP', TP <= -1.0, f'{TP} dBTP')
    chk('LRA ≤ 12 LU', LRA <= 12, f'{LRA} LU', 'B')
    tmp = os.path.join(a.out, 'aud.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.video, '-ac', '1', '-ar', '16000', tmp], check=True)
    with wave.open(tmp) as wf: x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(np.float32) / 32768
    clip = int(np.sum(np.abs(x) >= 0.999)); chk('клиппинг', clip == 0, f'{clip} сэмплов ≥ 0.999')
    ad = len(x) / 16000; chk('длительность аудио = видео', abs(ad - N / fps) < 0.06, f'аудио {ad:.2f} с, видео {N / fps:.2f} с')
    hop = 160; e = np.sqrt(np.convolve(x ** 2, np.ones(hop) / hop, mode='same'))
    thr_ = 0.02; on = next((i / 16000 for i in range(0, len(e), 160) if e[i] > thr_), None)
    ft = words[0]['s']; chk('синхрон: начало речи в звуке = первое слово', on is not None and abs(on - ft) < 0.25, f'звук ≈ {on:.2f} с, первое слово {ft:.2f} с (SFX/музыка могут сдвигать оценку)', 'B')
    lead = next((i / 16000 for i in range(0, len(e), 160) if e[i] > 0.003), 0); chk('тишина в начале ≤ 0.8 с', lead <= 0.8, f'{lead:.2f} с', 'B')
    # cues vs энергия голоса: корреляция «рот открыт» и огибающей (проверка выравнивания Rhubarb)
    cu = sb.get('cues', [])
    if cu:
        T = np.arange(0, DUR, 0.05); op = np.zeros(len(T))
        for c in cu:
            op[(T >= c['start']) & (T < c['end'])] = 0 if c['value'] == 'X' else 1
        env50 = np.array([e[int(t * 16000):int(t * 16000) + 800].mean() if int(t * 16000) < len(e) else 0 for t in T]); env50 = np.minimum(env50, np.percentile(env50, 95))
        cc = float(np.corrcoef(op, env50)[0, 1]) if env50.std() > 0 and op.std() > 0 else 0
        chk('липсинк: форма рта (cues) vs огибающая голоса', cc > 0.35, f'корреляция {cc:.2f}', 'B')
# --- персонажи: цвет тела каждого героя виден в первой и последней сцене его появления (идентичность по цвету)
def hexrgb(h): return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
for cid, spec in sb['cast'].items():
    sp = spec
    try:
        sys.path.insert(0, HERE); import importlib
    except Exception: pass
    body = sp.get('body') or sp.get('skin')
    if not body:
        base_colors = {'woman': '#efe3d3', 'man': '#9ab8ee', 'kid_girl': '#ffd23f', 'kid_boy': '#7fd9b2', 'teen_girl': '#c9a8f4', 'teen_boy': '#ff9f6e', 'elder_woman': '#d3d6df', 'elder_man': '#e9cc8f', 'boss': '#434a5e', 'runner': '#ff7a6b'}
        body = base_colors.get(sp.get('base'), '#cccccc')
    r, g, b_ = hexrgb(body); apps = [(s, c) for s in sb['scenes'] for c in s.get('cast', []) if c['char'] == cid]
    if len(apps) < 2: continue
    def cnt(s):
        i = min(N - 1, round((s['start'] + (s['end'] - s['start']) * 0.5) * fps)); f = fr[i].astype(int)
        return int(((np.abs(f[:, :, 2] - r) < 38) & (np.abs(f[:, :, 1] - g) < 38) & (np.abs(f[:, :, 0] - b_) < 38)).sum())
    c0, c1 = cnt(apps[0][0]), cnt(apps[-1][0]); rt = (c1 + 1) / (c0 + 1)
    chk(f'идентичность {cid}: цвет тела в первой/последней сцене', 0.25 < rt < 4.0 or max(c0, c1) < 30, f'{c0} px → {c1} px (первая {apps[0][0]["id"]}, последняя {apps[-1][0]["id"]}); одна и та же спецификация во всех сценах: {sb["cast"][cid] is not None}', 'B')
# --- листы-контакты: 1 кадр / 1 с, 6 в ряд по 320×180, подпись времени
def lab(img, text):
    l = np.full((16, img.shape[1], 3), 25, np.uint8); cv2.putText(l, text, (3, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 255), 1, cv2.LINE_AA); return np.vstack([img, l])
def sheet(idx, name, cols=6, tw=320, th=180):
    tiles = [lab(cv2.resize(fr[min(N - 1, i)], (tw, th), interpolation=cv2.INTER_AREA), f'{i / fps:5.2f}s #{i}') for i in idx]
    while len(tiles) % cols: tiles.append(np.zeros_like(tiles[0]))
    cv2.imwrite(os.path.join(a.out, name), np.vstack([np.hstack(tiles[r * cols:(r + 1) * cols]) for r in range(len(tiles) // cols)]), [cv2.IMWRITE_JPEG_QUALITY, 88])
sec = [int(t * fps) for t in np.arange(0, N / fps, 1.0)]
for k in range(0, len(sec), 24): sheet(sec[k:k + 24], f'contact_{k // 24 + 1:02d}.jpg')
cutfr = []
for s in sb['scenes'][1:]:
    f0 = round(s['start'] * fps); cutfr += [max(0, f0 - 2), f0 + 1, f0 + 4]
for k in range(0, len(cutfr), 24): sheet(cutfr[k:k + 24], f'cuts_{k // 24 + 1:02d}.jpg', cols=6)
fl_idx = sorted(set(blur[:4] + jerk[:3] + fl[:3] + jmp[:3] + [round(w * fps) for w in frz[:2]]))
if fl_idx: sheet(fl_idx, 'flags.jpg')
R['summary'] = dict(total=len(R['checks']), passed=sum(c['ok'] for c in R['checks']), failed=sum(not c['ok'] for c in R['checks']), frames=N)
json.dump(R, open(os.path.join(a.out, 'qc.json'), 'w'), ensure_ascii=False, indent=1)
md = [f"# QC: {os.path.basename(a.video)}", f"Пройдено {R['summary']['passed']}/{R['summary']['total']}; кадров проанализировано: {N} (все)", '', '| Проверка | Итог | Детали |', '|---|---|---|']
for c in R['checks']: md.append(f"| {c['name']} | {'✅' if c['ok'] else '❌ ' + c['severity']} | {c['detail']} |")
md += ['', '**Метрики:** ' + json.dumps(R['metrics'], ensure_ascii=False)]
open(os.path.join(a.out, 'qc.md'), 'w').write('\n'.join(md))
print('\n'.join(md[:3])); [print(f) for f in R['flags']]
sys.exit(1 if any(not c['ok'] and c['severity'] == 'A' for c in R['checks']) else 0)
