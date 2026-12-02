import sys,json,pandas as pd,numpy as np
v=sys.argv[1]
s=json.load(open(f'analysis/metrics/{v}_stage2.json'));print({k:s[k] for k in ['frames','fps','duration_s','shots','asl_s','median_shot_s','transition_kinds','y_mean','sat_mean']})
print(pd.read_csv(f'analysis/metrics/{v}_candidates.csv').type.value_counts().to_dict())
a=json.load(open(f'analysis/audio/{v}_audio_summary.json'));print('LUFS',a['integrated_lufs'],'LRA',a['lra_lu'],'TP',a['true_peak_dbfs'],'lead',a['lead_silence_s'],'tail',round(a['tail_silence_s'],2),'corr',round(a['corr_median_active'],3))
d=pd.read_csv(f'analysis/metrics/{v}_frames.csv');print('dups',round(100*(d.absdiff_prev<0.02).mean(),1),'%')
f=int(round(s['fps']));dup=(d.absdiff_prev<0.02).values.astype(int);n=len(d)//f;w=dup[:n*f].reshape(n,f).sum(1);print('dup/sec hist',np.histogram(w,bins=np.linspace(0,f,7))[0])
