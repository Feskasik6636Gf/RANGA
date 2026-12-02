#!/usr/bin/env python3
"""Озвучка → пословные таймкоды + анализ речи для режиссёра.
  transcribe.py voice.(wav|mp3|m4a) --out work [--lang auto|ru|en] [--model small]
Пишет: work/voice.wav (16 кГц моно для анализа), work/words.json, work/speech.json (предложения, паузы, темп, громкость по словам).
Приоритет: WhisperX (точное выравнивание wav2vec2) → запасной faster-whisper с word_timestamps (если WhisperX/выравнивание недоступны).
"""
import argparse, json, os, re, subprocess, sys, time
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('audio'); ap.add_argument('--out', default='work'); ap.add_argument('--lang', default='auto')
ap.add_argument('--model', default=None); ap.add_argument('--engine', default='auto', choices=['auto', 'whisperx', 'faster'])
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
wav = os.path.join(a.out, 'voice.wav')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.audio, '-ar', '16000', '-ac', '1', wav], check=True)
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]).decode().strip())

def run_faster(model_name, lang):
    from faster_whisper import WhisperModel
    m = WhisperModel(model_name, device='cpu', compute_type='int8')
    segs, info = m.transcribe(wav, language=None if lang == 'auto' else lang, word_timestamps=True, vad_filter=True, beam_size=5)
    words = []
    for s in segs:
        for w in (s.words or []):
            words.append(dict(w=w.word.strip(), s=round(w.start, 3), e=round(w.end, 3)))
    return words, info.language, 'faster-whisper'

def run_wx(model_name, lang):
    os.environ.setdefault('NLTK_ALLOW_PROXIED_URLOPEN', '1')
    import whisperx
    m = whisperx.load_model(model_name, 'cpu', compute_type='int8', language=None if lang == 'auto' else lang)
    au = whisperx.load_audio(wav)
    r = m.transcribe(au, batch_size=4, language=None if lang == 'auto' else lang)
    lg = r.get('language', lang)
    am, meta = whisperx.load_align_model(lg, 'cpu')
    r2 = whisperx.align(r['segments'], am, meta, au, 'cpu')
    words = []
    for s in r2['segments']:
        for w in s.get('words', []):
            if 'start' in w:
                words.append(dict(w=w['word'].strip(), s=round(float(w['start']), 3), e=round(float(w['end']), 3)))
    return words, lg, 'whisperx(wav2vec2-align)'

model = a.model or ('small' if a.lang != 'en' else 'base.en')
t0 = time.time(); words = None; engine = None; lang = a.lang; notes = []
for eng in (['whisperx', 'faster'] if a.engine == 'auto' else [a.engine]):
    try:
        words, lang, engine = (run_wx if eng == 'whisperx' else run_faster)(model, a.lang)
        if words: break
    except Exception as e:
        notes.append(f'{eng} failed: {type(e).__name__}: {str(e)[:160]}')
        words = None
if not words:
    sys.exit('Не удалось получить слова: ' + '; '.join(notes))
# слова без таймкодов (цифры/символы) и пересечения — чиним
for i, w in enumerate(words):
    if w['e'] <= w['s']: w['e'] = round(w['s'] + 0.12, 3)
    if i + 1 < len(words) and w['e'] > words[i + 1]['s']: w['e'] = words[i + 1]['s']
json.dump(words, open(os.path.join(a.out, 'words.json'), 'w'), ensure_ascii=False, indent=1)

# --- анализ речи
import wave
with wave.open(wav) as wf:
    sr = wf.getframerate(); x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(np.float32) / 32768
hop = int(sr * 0.05)
rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2) + 1e-12) for i in range(0, len(x) - hop, hop)])
db = 20 * np.log10(rms + 1e-9)
def seg_db(s, e):
    i0, i1 = int(s / 0.05), max(int(e / 0.05), int(s / 0.05) + 1)
    return float(np.max(db[i0:i1])) if i1 <= len(db) and i0 < len(db) else -60.0
for w in words: w['db'] = round(seg_db(w['s'], w['e']), 1)
med = float(np.median([w['db'] for w in words]))
sent, cur = [], []
for i, w in enumerate(words):
    cur.append(i)
    nxt = words[i + 1] if i + 1 < len(words) else None
    if re.search(r'[.!?…]$', w['w']) or (nxt and nxt['s'] - w['e'] > 0.7) or not nxt:
        sent.append(cur); cur = []
sentences = []
for idx in sent:
    s, e = words[idx[0]]['s'], words[idx[-1]]['e']
    txt = ' '.join(words[i]['w'] for i in idx)
    loud = [words[i]['w'] for i in idx if words[i]['db'] > med + 4]
    sentences.append(dict(s=s, e=e, text=txt, words=[idx[0], idx[-1]], wpm=round(len(idx) / max(0.1, e - s) * 60), loud=loud, q=txt.strip().endswith('?'), ex=txt.strip().endswith('!')))
pauses = [dict(at=words[i]['e'], dur=round(words[i + 1]['s'] - words[i]['e'], 2)) for i in range(len(words) - 1) if words[i + 1]['s'] - words[i]['e'] > 0.35]
speech = dict(duration=round(dur, 3), language=lang, engine=engine, model=model, n_words=len(words), wpm=round(len(words) / max(1, sum(w['e'] - w['s'] for w in words)) * 60),
              median_db=round(med, 1), sentences=sentences, pauses=pauses, notes=notes, seconds=round(time.time() - t0, 1))
json.dump(speech, open(os.path.join(a.out, 'speech.json'), 'w'), ensure_ascii=False, indent=1)
print(f'OK engine={engine} lang={lang} words={len(words)} dur={dur:.1f}s sentences={len(sentences)} pauses={len(pauses)}')
