import numpy as np,json,csv
R='/home/user/RANGA/analysis/metrics'; out={}; tl=[]
for i in range(1,6):
    v=f'video_0{i}'; a=np.load(f'{R}/{v}_native30.npy'); idx,st,lum,fl,chg=a.T
    n=len(a)
    dup=(chg<0.002)  # essentially identical to previous frame
    # duplicate runs inside non-static content: runs of >=3 identical frames
    runs=[];k=0
    while k<n:
        if dup[k]:
            j=k
            while j+1<n and dup[j+1]: j+=1
            runs.append((k,j-k+1)); k=j+1
        else: k+=1
    longdup=[(round(s/30,2),l) for s,l in runs if l>=15]   # >=0.5s frozen
    # cuts at native fps
    med=np.median(st[st>0.05]) if (st>0.05).any() else 1
    base=np.array([np.median(st[max(0,k-8):k+9]) for k in range(n)])
    cuts=[k for k in range(1,n-1) if st[k]>max(8,5*base[k]+3) and st[k]>=st[k-1] and st[k]>=st[k+1]]
    # classify
    typ=[]
    for k in cuts:
        w0=lum[max(0,k-4)];w1=lum[min(n-1,k+4)]
        # flash: luma spike >60 above both sides within 6 frames
        seg=lum[max(0,k-6):k+7]
        if seg.max()-max(lum[max(0,k-8)],lum[min(n-1,k+8)])>40: t='вспышка'
        elif lum[k:k+4].mean()<12 or lum[max(0,k-3):k].mean()<12: t='через чёрный'
        else: t='жёсткая склейка'
        typ.append((round((k+1)/30,2),t,round(float(st[k]),1)))
    # dissolves: runs of >=6 frames with st between 2*base and 8 and lum monotone
    diss=[];k=0
    while k<n-8:
        w=st[k:k+10]
        if (w>2.5).all() and (w<9).all() and abs(lum[k+9]-lum[k])>0 and base[k]<1.5:
            diss.append(round(k/30,2)); k+=20
        else: k+=1
    # flicker: luma sign-alternating deltas without cut
    dl=np.diff(lum); fli=[round((k+1)/30,2) for k in range(1,len(dl)-2) if abs(dl[k])>4 and abs(dl[k+1])>4 and dl[k]*dl[k+1]<0 and abs(dl[k]+dl[k+1])<1.5 and st[k+1]<6]
    # jerk: flow magnitude per sec (every 3rd frame has flow): spikes
    fs=np.array([[x for x in fl[s*30:(s+1)*30] if x>0] for s in range(n//30)],dtype=object)
    fm=np.array([np.mean(x) if len(x) else 0 for x in fs]); fmax=np.array([np.max(x) if len(x) else 0 for x in fs])
    jerk=[int(s) for s in range(len(fm)) if fmax[s]>max(4,6*np.median(fm[fm>0]))][:40]
    # per-frame anomalies appended
    out[v]=dict(frames=n+1,dup_frames=int(dup.sum()),dup_pct=round(float(dup.mean())*100,2),frozen_ge_0_5s=longdup,native_cuts=len(cuts),cut_types={t:sum(1 for x in typ if x[1]==t) for t in set(x[1] for x in typ)},
        dissolve_candidates=len(diss),flicker=len(fli),flicker_t=fli[:15],jerk_secs=jerk,flow_med=round(float(np.median(fm[fm>0])),2))
    for t,ty,s in typ: tl.append((v,t,ty,s))
    with open(f'{R}/{v}_anomalies.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow(['t_sec','kind','value'])
        for t,ty,s in typ: w.writerow([t,'cut:'+ty,s])
        for d in diss: w.writerow([d,'dissolve_candidate',''])
        for d in fli: w.writerow([d,'flicker',''])
        for s,l in longdup: w.writerow([s,'frozen_run_frames',l])
        for s in jerk: w.writerow([s,'motion_spike_sec',round(float(fmax[s]),1)])
    print(v,{k:out[v][k] for k in('dup_pct','native_cuts','cut_types','dissolve_candidates','flicker','frozen_ge_0_5s','jerk_secs')})
json.dump(out,open(f'{R}/native_summary.json','w'),ensure_ascii=False,indent=1)
