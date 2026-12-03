import sys,subprocess,numpy as np,cv2,csv
vid=sys.argv[1]; R='/home/user/RANGA'; W,H=240,135
p=subprocess.Popen(['ffmpeg','-v','error','-i',f'{R}/videos/{vid}.webm','-an','-vf',f'scale={W}:{H}:flags=area,format=gray','-f','rawvideo','-'],stdout=subprocess.PIPE,bufsize=10**8)
fs=W*H; prev=None; i=0; rec=[]
while True:
    b=p.stdout.read(fs)
    if len(b)<fs: break
    g=np.frombuffer(b,np.uint8).reshape(H,W)
    if prev is not None:
        d=np.abs(g.astype(np.int16)-prev.astype(np.int16))
        fm=0.0
        if i%3==0:
            fl=cv2.calcOpticalFlowFarneback(prev,g,None,0.5,2,9,2,5,1.1,0); fm=float(np.median(np.hypot(fl[...,0],fl[...,1])))
        rec.append((i,float(d.mean()),float(g.mean()),fm,float((d>0).mean())))
    prev=g; i+=1
a=np.array(rec); np.save(f'{R}/analysis/metrics/{vid}_native30.npy',a)
print(vid,len(a)+1)
