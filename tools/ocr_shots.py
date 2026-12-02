#!/usr/bin/env python3
"""OCR текста на экране (PaddleOCR PP-OCRv5 mobile, англ.): средний кадр каждого плана + кадр за 0,2 с до конца плана.
Выход: analysis/metrics/<vid>_ocr.csv (frame, tc, text, score, box)
"""
import sys, os, json, subprocess, csv
from fractions import Fraction
import numpy as np
import pandas as pd
import cv2
from paddleocr import PaddleOCR

mdir = sys.argv[1]
ocr = PaddleOCR(lang='en', use_doc_orientation_classify=False, use_doc_unwarping=False, use_textline_orientation=False,
                text_detection_model_name='PP-OCRv5_mobile_det', text_recognition_model_name='en_PP-OCRv5_mobile_rec', enable_mkldnn=False)
for vp in sys.argv[2:]:
    vid = os.path.splitext(os.path.basename(vp))[0]
    out = os.path.join(mdir, f'{vid}_ocr.csv')
    if os.path.exists(out):
        continue
    sd = json.load(open(os.path.join(mdir, f'{vid}_scenedetect.json')))
    fps_frac = Fraction(sd['fps_frac']); fps = float(fps_frac); n = int(round(fps))
    shots = pd.read_csv(os.path.join(mdir, f'{vid}_shots.csv'))
    want = set()
    for _, s in shots.iterrows():
        want.add(int((s.start_frame + s.end_frame) // 2))
        if s.frames > fps * 0.6:
            want.add(int(s.end_frame - fps * 0.2))
    W, H = 960, 540
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', vp, '-fps_mode', 'passthrough', '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE, bufsize=10 ** 7)
    rows = []
    i = 0
    while True:
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3:
            break
        if i in want:
            img = np.frombuffer(b, np.uint8).reshape(H, W, 3)
            for r in ocr.predict(img):
                for txt, sc, box in zip(r['rec_texts'], r['rec_scores'], r['rec_polys']):
                    if sc >= 0.5 and len(txt.strip()) >= 2:
                        t = float(i / fps_frac)
                        tc = f'{int(t // 60):02d}:{int(t % 60):02d}:{min(n - 1, int(round((t - int(t)) * n))):02d}'
                        bx = np.array(box).astype(int) * 2  # в координатах 1920x1080
                        rows.append([i, tc, txt, round(float(sc), 3), int(bx[:, 0].min()), int(bx[:, 1].min()), int(bx[:, 0].max()), int(bx[:, 1].max())])
        i += 1
    p.wait()
    with open(out, 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['frame', 'tc', 'text', 'score', 'x0', 'y0', 'x1', 'y1']); w.writerows(rows)
    print('DONE', vid, len(want), 'frames OCR,', len(rows), 'text lines', flush=True)
