import sys,subprocess,numpy as np,cv2,csv,os
vid=sys.argv[1]; R='/home/user/RANGA'
src=f'{R}/videos/{vid}.webm'; W,H,FPS=480,270,10
os.makedirs(f'{R}/analysis/metrics',exist_ok=True); os.makedirs(f'{R}/analysis/frames/{vid}',exist_ok=True)
p=subprocess.Popen(['ffmpeg','-v','error','-i',src,'-an','-vf',f'fps={FPS},scale={W}:{H}:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE,bufsize=10**8)
fs=W*H*3; rows=[]; allsteps=[]; hist_steps=[]
cur=[]; cur_steps=[]; sec=0; prev_last=None; last=None; lasth=None
def flush(sec,fr,st,prev_last):
    m=fr[len(fr)//2]; gm=cv2.cvtColor(m,cv2.COLOR_RGB2GRAY); hsv=cv2.cvtColor(m,cv2.COLOR_RGB2HSV)
    lap=cv2.Laplacian(gm,cv2.CV_64F)
    d=float(np.mean(np.abs(fr[0].astype(np.int16)-prev_last.astype(np.int16)))) if prev_last is not None else 0.0
    r=dict(sec=sec,t=f'{sec//60:02d}:{sec%60:02d}',luma=gm.mean(),contrast=gm.std(),sat=hsv[...,1].mean(),
      R=m[...,0].mean(),G=m[...,1].mean(),B=m[...,2].mean(),clip_hi=(gm>=250).mean(),clip_lo=(gm<=5).mean(),
      sharp=lap.var(),noise=np.median(np.abs(lap)),d_prev=d,
      step_max=max(st) if st else 0,step_mean=float(np.mean(st)) if st else 0,step_min=min(st) if st else 0,n=len(fr))
    rows.append({k:(v if isinstance(v,(str,int)) else round(float(v),3)) for k,v in r.items()})
    cv2.imwrite(f'{R}/analysis/frames/{vid}/s{sec:04d}.jpg',cv2.cvtColor(cv2.resize(m,(320,180),interpolation=cv2.INTER_AREA),cv2.COLOR_RGB2BGR),[cv2.IMWRITE_JPEG_QUALITY,82])
idx=0
while True:
    b=p.stdout.read(fs)
    if len(b)<fs: break
    f=np.frombuffer(b,np.uint8).reshape(H,W,3).copy()
    if idx%FPS==0 and cur:
        flush(sec,cur,cur_steps,prev_last); prev_last=cur[-1]; sec+=1; cur=[]; cur_steps=[]
    h=cv2.calcHist([cv2.cvtColor(f,cv2.COLOR_RGB2HSV)],[0,1],None,[16,8],[0,180,0,256]); h=cv2.normalize(h,h).flatten()
    if last is not None:
        s=float(np.mean(np.abs(f.astype(np.int16)-last.astype(np.int16)))); cur_steps.append(s)
        allsteps.append((idx/FPS,s,float(cv2.compareHist(lasth.astype(np.float32),h.astype(np.float32),cv2.HISTCMP_BHATTACHARYYA))))
    cur.append(f); last=f; lasth=h; idx+=1
if cur: flush(sec,cur,cur_steps,prev_last)
with open(f'{R}/analysis/metrics/{vid}_per_second.csv','w',newline='') as fh:
    w=csv.DictWriter(fh,fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
np.save(f'{R}/analysis/metrics/{vid}_steps10fps.npy',np.array(allsteps))
print(vid,'seconds',len(rows),'frames10',idx)
