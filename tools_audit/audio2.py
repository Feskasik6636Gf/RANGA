import sys,subprocess,numpy as np,json
vid=sys.argv[1]; R='/home/user/RANGA'
x=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',f'{R}/videos/{vid}.webm','-vn','-ac','1','-ar','48000','-f','f32le','-']),np.float32)
sr=48000; n=len(x)//sr
d=np.abs(np.diff(x)); 
# clicks: huge sample jump relative to local level
blk=x[:n*sr].reshape(n,sr); rms=np.sqrt((blk**2).mean(1))+1e-9
clicks=[]
big=np.where(d>0.35)[0]
last=-10**9
for k in big:
    if k-last>sr//20:
        loc=np.sqrt((x[max(0,k-480):k+480]**2).mean())+1e-9
        if d[k]>4*loc: clicks.append(round(k/sr,2))
    last=k
# dropouts: 50ms windows below -60 dBFS
w=2400; m=len(x)//w; wr=np.sqrt((x[:m*w].reshape(m,w)**2).mean(1)); db=20*np.log10(wr+1e-9)
low=db<-60; dropouts=[round(float(i*w/sr),2) for i in range(1,m-1) if low[i] and not low[i-1]]
# sibilance: share of energy 5-10kHz per second
S=np.abs(np.fft.rfft(blk,axis=1))**2; f=np.fft.rfftfreq(sr,1/sr); hi=S[:,(f>5000)&(f<10000)].sum(1)/(S.sum(1)+1e-12)
# voice-band activity: 300-3400 share, low-band(<150) share
lo=S[:,f<150].sum(1)/(S.sum(1)+1e-12)
# spectral repeat (loop) check: correlate 1s feature vectors of long-term
r=dict(clicks=clicks[:60],n_clicks=len(clicks),dropouts=dropouts[:60],n_dropouts=len(dropouts),
 sib_p95=float(np.percentile(hi,95)),sib_med=float(np.median(hi)),sib_secs=[int(k) for k in np.where(hi>np.percentile(hi,99.5))[0]][:20],
 lowband_med=float(np.median(lo)),clip_samples=int((np.abs(x)>=0.999).sum()),dur=len(x)/sr,
 rms_db_p5=float(np.percentile(20*np.log10(rms),5)),rms_db_p50=float(np.percentile(20*np.log10(rms),50)),rms_db_p95=float(np.percentile(20*np.log10(rms),95)))
json.dump(r,open(f'{R}/analysis/metrics/{vid}_audio2.json','w'))
print(vid,r['n_clicks'],r['n_dropouts'],r['clip_samples'],round(r['sib_p95'],3),r['rms_db_p5'],r['rms_db_p95'])
