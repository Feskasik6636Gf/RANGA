import numpy as np,csv,sys,json
R='/home/user/RANGA'; out={}
for i in range(1,6):
    v=f'video_0{i}'; a=np.load(f'{R}/analysis/metrics/{v}_steps10fps.npy')  # t,step,hist
    t,s,h=a[:,0],a[:,1],a[:,2]
    med=np.median(s); thr=max(12,6*np.median(s[s>0]) if (s>0).any() else 12)
    cand=[(float(t[k]),float(s[k]),float(h[k])) for k in range(len(s)) if s[k]>thr and s[k]>2.5*max(s[max(0,k-3):k].mean() if k else 0,1e-6) and s[k]>=s[max(0,k-2):k+3].max()]
    # dissolves: sustained moderate steps
    rows=list(csv.DictReader(open(f'{R}/analysis/metrics/{v}_per_second.csv')))
    sec=np.array([[float(r[k]) for k in ('luma','contrast','sat','R','G','B','clip_hi','clip_lo','sharp','noise','d_prev','step_max','step_mean','step_min')] for r in rows])
    cols=['luma','contrast','sat','R','G','B','clip_hi','clip_lo','sharp','noise','d_prev','step_max','step_mean','step_min']
    out[v]=dict(n_sec=len(rows),n_cuts=len(cand),thr=float(thr),median_step=float(med),cuts=cand,
      luma_jumps=[(int(r['sec']),r['t']) for r,pl,l in zip(rows[1:],sec[:-1,0],sec[1:,0]) if abs(l-pl)>35],
      freeze_secs=[r['t'] for r in rows if float(r['step_max'])<0.05],
      blur=[r['t'] for r in rows if float(r['sharp'])<np.percentile(sec[:,8],2)],
      clip=[r['t'] for r in rows if float(r['clip_hi'])>0.05 or float(r['clip_lo'])>0.5],
      luma_mean=float(sec[:,0].mean()),luma_min=float(sec[:,0].min()),luma_max=float(sec[:,0].max()))
    print(v,'secs',len(rows),'cuts',len(cand),'avg shot',round(len(rows)/(len(cand)+1),2),'s | luma jumps',len(out[v]['luma_jumps']),'freeze',len(out[v]['freeze_secs']),'blur',len(out[v]['blur']),'clip',len(out[v]['clip']),'luma',round(out[v]['luma_mean'],1))
json.dump(out,open(f'{R}/analysis/metrics/candidates.json','w'),indent=1)
