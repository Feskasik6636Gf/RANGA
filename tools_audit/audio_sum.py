import re,numpy as np,json
R='/home/user/RANGA/analysis/metrics'; out={}
for i in range(1,6):
    v=f'video_0{i}'; L=open(f'{R}/{v}_audio.log',errors='ignore').read()
    # last ebur128 summary
    s=L[L.rfind('Summary:'):]
    g=lambda p:(re.search(p,s) or [None,None])[1]
    I=g(r'I:\s+(-?[\d.]+) LUFS'); LRA=g(r'LRA:\s+([\d.]+) LU'); TP=g(r'Peak:\s+(-?[\d.]+) dBFS')
    sil=re.findall(r'silence_start: ([\d.]+)',L); se=re.findall(r'silence_end: ([\d.]+) \| silence_duration: ([\d.]+)',L)
    def rd(f):
        return np.array([float(x) for x in re.findall(r'=(-?[\d.]+|-inf)',open(f).read().replace('-inf','-120'))])
    rms=rd(f'{R}/{v}_rms.txt'); pk=rd(f'{R}/{v}_peak.txt')
    # astats overall (first Overall block after final) 
    ov=re.findall(r'Peak level dB: (-?[\d.]+)',L); clipn=re.findall(r'Number of clipped samples?: (\d+)|Peak count: (\d+)',L)
    d=dict(I=I,LRA=LRA,TP=TP,silences=[(a,b[1]) for a,b in zip(sil,se)],rms_med=float(np.median(rms)),rms_std=float(rms.std()),
      loud_jumps=[int(k+1) for k in range(len(rms)-1) if abs(rms[k+1]-rms[k])>12 and rms[k]>-60 and rms[k+1]>-60][:40],
      quiet_secs=[int(k) for k in np.where(rms<-55)[0]][:60],hot_secs=[int(k) for k in np.where(pk>-0.3)[0]][:60],n=len(rms),
      peak_max=float(pk.max()))
    out[v]=d; print(v,'I',I,'LUFS LRA',LRA,'TP',TP,'rmsmed',round(d['rms_med'],1),'peakmax',d['peak_max'],'sil',len(d['silences']),'jumps',len(d['loud_jumps']),'hot',len(d['hot_secs']),'secs',len(rms))
json.dump(out,open(f'{R}/audio_summary.json','w'),indent=1)
