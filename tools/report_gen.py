#!/usr/bin/env python3
"""Сборка отчёта analysis/reports/<vid>.md из автоматических частей (числа, таблицы) и моих ручных заметок.
Ручной файл: analysis/reports/notes/<vid>_manual.md с разделами (заголовки ровно такие):
  ## STYLE            — стиль и сильные стороны (текст)
  ## COVERAGE_EXTRA   — что именно я лично смотрел (строки списка)
  ## FINDINGS         — находки в формате ТЗ (A, затем B, затем C)
  ## MONTAGE_NOTE     — комментарий по монтажу/ритму
  ## AUDIO_NOTE       — комментарий по аудио (что проверено на слух-метриках)
  ## TECHNIQUES       — приёмы для адаптации
  ## UNVERIFIED       — что не удалось проверить / не перепроверено
  python3 tools/report_gen.py video_XX [--mode surface|full]
"""
import sys, os, re, json, csv, subprocess
import numpy as np
import pandas as pd

vid = sys.argv[1]
mode = sys.argv[sys.argv.index('--mode') + 1] if '--mode' in sys.argv else 'surface'
os.chdir('/home/user/RANGA')
names = {r['id'].rsplit('.', 1)[0]: r['original'] for r in csv.DictReader(open('analysis/00_name_map.tsv'), delimiter='\t')}
title = re.sub(r'\s*\[[A-Za-z0-9_-]{11}\]\.\w+$', '', names[vid])
probe = json.load(open(f'analysis/probe_{vid}.json'))
v = [s for s in probe['streams'] if s['codec_type'] == 'video'][0]; a = [s for s in probe['streams'] if s['codec_type'] == 'audio'][0]
st = json.load(open(f'analysis/metrics/{vid}_stage2.json'))
pace = pd.read_csv(f'analysis/metrics/{vid}_pace.csv')
cand = pd.read_csv(f'analysis/metrics/{vid}_candidates.csv')
cuts = pd.read_csv(f'analysis/metrics/{vid}_cuts.csv'); cuts = cuts[cuts.confident]
au = json.load(open(f'analysis/audio/{vid}_audio_summary.json'))
if not os.path.exists(f'analysis/audio/{vid}_sync.json'):
    subprocess.run(['python3', 'tools/sync_check.py', vid], capture_output=True)
sy = json.load(open(f'analysis/audio/{vid}_sync.json'))
words = json.load(open(f'analysis/audio/{vid}_words.json'))
a100 = pd.read_csv(f'analysis/audio/{vid}_audio_100ms.csv')
rms = np.maximum(a100.rms_L_db, a100.rms_R_db).values; vad = a100.vad.values
dur = st['duration_s']; fps = st['fps']
ov = {}
if os.path.exists(f'analysis/overview/{vid}/index.json'):
    ov = json.load(open(f'analysis/overview/{vid}/index.json'))

man = {}
mp = f'analysis/reports/notes/{vid}_manual.md'
if os.path.exists(mp):
    cur = None
    for line in open(mp):
        m = re.match(r'^## (\w+)\s*$', line)
        if m:
            cur = m.group(1); man[cur] = []
        elif cur:
            man[cur].append(line.rstrip('\n'))
M = lambda k, d='—': ('\n'.join(man.get(k, [])).strip() or d)

kinds = st['transition_kinds']
cpm = len(cuts) / (dur / 60)
ptab = '| Минута | Склеек | ASL, с | Самый длинный план, с | Движение (|v|, px@256) |\n|---|---|---|---|---|\n' + '\n'.join(
    f"| {int(r.minute):02d} | {int(r.cuts)} | {r.asl_s} | {r.longest_shot_s} | {r.motion_mean} |" for r in pace.itertuples())
ctab = '| Тип кандидата | Всего | Из них показано в обзоре |\n|---|---|---|\n'
shown = {}
for x in ov.get('anomalies', []):
    shown[x['type']] = shown.get(x['type'], 0) + 1
for k, n in cand.type.value_counts().items():
    ctab += f"| {k} | {n} | {shown.get(k, 0)} |\n"

voiced_min = max(vad.sum() * 0.1 / 60, 1e-6)
wpm = len(words) / voiced_min
pauses = sy.get('pauses_gt1s', [])
jumps = [j for j in au.get('shortterm_jumps_gt6LU_0.5s', []) if j[0] > 5]
sp_med = float(np.median(rms[vad > 0.9])) if (vad > 0.9).any() else float('nan')
nf5 = float(np.percentile(rms, 5))
audio_auto = f"""- **Громкость (измерено, ffmpeg ebur128):** I = {au.get('integrated_lufs')} LUFS, LRA {au.get('lra_lu')} LU, true peak {au.get('true_peak_dbfs')} dBTP; клиппинг (серии ≥3 сэмплов при |x|≥0.999): {au.get('clipping_runs_total')}.
- **Стерео:** корреляция L/R (медиана по активным окнам) {au.get('corr_median_active', 0):.3f}, баланс {au.get('balance_db_median_active', 0):.2f} дБ, идентичные каналы: {au.get('lr_identical')}.
- **Тишина в начале/конце:** {au.get('lead_silence_s', 0):.2f} с / {au.get('tail_silence_s', 0):.2f} с (порог −60 dBFS по окнам 100 мс).
- **Речь (whisper base.en + webrtcvad, оценка):** {len(words)} слов, доля речи по VAD {100 * au.get('speech_fraction_vad', 0):.0f} %, темп ≈ {wpm:.0f} слов/мин (по озвученному времени), пауз >1 с между словами: {len(pauses)}{(' (самая длинная ' + str(max(p[1] for p in pauses)) + ' с)') if pauses else ''}.
- **Фон между словами:** 5-й перцентиль RMS по окнам 100 мс = {nf5:.1f} dBFS при медиане речи {sp_med:.1f} dBFS (разница ≈ {sp_med - nf5:.0f} дБ). Это верхняя граница уровня фона: ниже ≈ −45 dBFS методом не различить. Отдельно музыку и SFX от голоса без стемов выделить нельзя.
- **Скачки short-term громкости >6 LU за 0.5 с (после 5 с):** {', '.join(f'{j[0]} с ({j[1]:+} LU)' for j in jumps) if jumps else 'нет'}.
- **Кандидаты щелчков:** {au.get('click_candidates_total')} (автодетектор ВЧ-транзиентов; **это кандидаты**, без проверки на слух-метриках ошибками не считаются). Сибилянты {au.get('sibilance_windows_100ms')} и плозивы {au.get('plosive_windows_100ms')} окон по 100 мс — тоже только кандидаты.
- **Склейки vs речь (sync_check):** {sy.get('cuts_in_pause_pct')} % склеек в паузах, {sy.get('cuts_inside_word_pct')} % — внутри слов, {sy.get('cuts_within_100ms_of_word_start_pct')} % — в пределах 100 мс от начала слова (медиана {sy.get('median_d_word_start_ms')} мс)."""

if mode == 'surface':
    cov_head = f"""**Режим: ПОВЕРХНОСТНЫЙ осмотр (по решению пользователя), а не полный.** Автоматика прошла по всем {st['frames']} кадрам, глазами смотрел выборку:"""
    cov = f"""- Автоанализ: все {st['frames']} кадров (метрики, оптический поток, склейки, кандидаты); {len(cand)} кандидатов, {len(cuts)} достоверных склеек.
- Обзорные листы: {ov.get('overview_sheets', 0)} листов, 1 кадр каждые 5 с ({ov.get('overview_frames', 0)} кадров из {st['frames']}) — то есть ≈{100 * ov.get('overview_frames', 0) / max(1, st['frames']):.1f} % кадров.
- Кандидаты в аномалии: показано {ov.get('anomalies_shown', 0)} из {len(cand)} (по квоте на тип: самые сильные); остальные в отчёт НЕ вошли как проверенные.
- Склейки: показано {ov.get('cuts_shown', 0)} из {len(cuts)} (все «вспышка/плавный/слабое», до 10, + 10 равномерно взятых жёстких).
{M('COVERAGE_EXTRA', '')}
- **Не делалось:** плотная сетка 1 кадр/0,5 с, просмотр каждой склейки (6+1+6 кадров), серии по 10–15 кадров везде, окна MITSU (кроме указанных выше), OCR."""
else:
    cov_head = 'Режим: полный осмотр.'
    cov = M('COVERAGE_EXTRA', '')

R = f"""# {vid} — {title}

## Сводка
- **Формат:** {int(dur // 60)}:{dur % 60:05.2f}, {v['width']}×{v['height']}, {fps:g} fps, {v['codec_name']} {v.get('pix_fmt')}, {int(probe['format']['bit_rate']) / 1e6:.2f} Мбит/с, аудио {a['codec_name']} {a['sample_rate']} Гц {a['channels']} кан.
- **Темп (измерено):** {len(cuts)} достоверных склеек, {st['shots']} планов, средняя длина плана (ASL) {st['asl_s']} с, медиана {st['median_shot_s']} с, ≈{cpm:.1f} склейки в минуту. Типы переходов по авторазметке (предварительно): {kinds}.
- **Яркость/цвет (среднее по ролику):** Y = {st['y_mean']} (из 255), насыщенность {st['sat_mean']}, Lab a*/b* = {st['lab_a']}/{st['lab_b']}.
{M('STYLE')}

## Покрытие проверки
{cov_head}
{cov}

## Находки
{M('FINDINGS', 'Подтверждённых находок нет.')}

## Монтаж и ритм
{ptab}

- Самые длинные планы: {', '.join(f"{x['start_tc']}–{x['end_tc']} ({x['dur_s']} с)" for x in st['longest_shots'])}.
{M('MONTAGE_NOTE', '')}

## Аудио
{audio_auto}
{M('AUDIO_NOTE', '')}

## Визуальные приёмы, которые можно адаптировать
{M('TECHNIQUES', '—')}

## Что не удалось проверить / не перепроверено
{M('UNVERIFIED', '—')}
- eko/qc не использовался (нет libvmaf); PaddleOCR для этого ролика не запускался; музыка/SFX отдельно от голоса не разделялись.

## Приложение: кандидаты в аномалии (авто)
Все кандидаты — **только кандидаты**; в «Находки» попали лишь те, что подтверждены просмотром кадров.

{ctab}
"""
os.makedirs('analysis/reports', exist_ok=True)
open(f'analysis/reports/{vid}.md', 'w').write(R)
print('written', vid, len(R))
