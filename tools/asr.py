#!/usr/bin/env python3
"""Этап 3 (речь): faster-whisper base.en, слова с таймкодами.
Выход: analysis/audio/<vid>_words.json, <vid>_transcript.txt, <vid>_speech_rate.csv
"""
import sys, os, json, subprocess
import numpy as np
from faster_whisper import WhisperModel

out_dir = sys.argv[1]
model = WhisperModel('base.en', device='cpu', compute_type='int8', cpu_threads=2)
for vp in sys.argv[2:]:
    vid = os.path.splitext(os.path.basename(vp))[0]
    if os.path.exists(os.path.join(out_dir, f'{vid}_words.json')):
        continue
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', vp, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'])
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
    segs, info = model.transcribe(audio, language='en', word_timestamps=True, vad_filter=False, beam_size=1, condition_on_previous_text=False)
    words, lines = [], []
    for s in segs:
        lines.append(f'[{int(s.start // 60):02d}:{s.start % 60:05.2f} - {int(s.end // 60):02d}:{s.end % 60:05.2f}] {s.text.strip()}')
        for w in (s.words or []):
            words.append([round(w.start, 2), round(w.end, 2), w.word.strip(), round(w.probability, 3)])
    json.dump(words, open(os.path.join(out_dir, f'{vid}_words.json'), 'w'))
    open(os.path.join(out_dir, f'{vid}_transcript.txt'), 'w').write('\n'.join(lines) + '\n')
    dur = info.duration
    with open(os.path.join(out_dir, f'{vid}_speech_rate.csv'), 'w') as f:
        f.write('minute,words,wpm_active,pauses_gt1s\n')
        for m in range(int(dur // 60) + 1):
            ww = [w for w in words if m * 60 <= w[0] < (m + 1) * 60]
            act = sum(w[1] - w[0] for w in ww)
            gaps = [ww[k + 1][0] - ww[k][1] for k in range(len(ww) - 1)]
            f.write(f'{m},{len(ww)},{(len(ww) / (60 if m < dur // 60 else max(1, dur - m * 60)) * 60):.0f},{sum(1 for g in gaps if g > 1.0)}\n')
    print('DONE', vid, len(words), 'words', flush=True)
