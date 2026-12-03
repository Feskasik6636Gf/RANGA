import cv2,numpy as np,os,sys
R='/home/user/RANGA'; TW,TH,C,Rw=224,126,7,6; per=C*Rw
for i in range(1,6):
    v=f'video_0{i}'; n=len(os.listdir(f'{R}/analysis/frames/{v}')); os.makedirs(f'{R}/analysis/sheets/{v}',exist_ok=True)
    for k in range(0,n,per):
        sh=np.zeros((Rw*TH,C*TW,3),np.uint8)
        for j in range(per):
            s=k+j
            if s>=n: break
            im=cv2.resize(cv2.imread(f'{R}/analysis/frames/{v}/s{s:04d}.jpg'),(TW,TH),interpolation=cv2.INTER_AREA)
            cv2.rectangle(im,(0,0),(50,14),(0,0,0),-1); cv2.putText(im,f'{s//60:02d}:{s%60:02d}',(2,11),cv2.FONT_HERSHEY_SIMPLEX,0.4,(0,255,255),1)
            r,c=divmod(j,C); sh[r*TH:(r+1)*TH,c*TW:(c+1)*TW]=im
        cv2.imwrite(f'{R}/analysis/sheets/{v}/sheet_{k//per:02d}.jpg',sh,[cv2.IMWRITE_JPEG_QUALITY,80])
    print(v,n,(n+per-1)//per,'sheets')
