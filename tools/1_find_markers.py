import cv2,numpy as np,json,bisect,sys
from concurrent.futures import ProcessPoolExecutor
P='/tmp/src/pages/%03d.jpg'
im=cv2.imread(P%3)
# marker 6 centre: crop coords (956,363)/2.2 + (80,60)
c=[]
pts=[(956,363),(414,481),(156,595)]
S=(13,16)
T=np.mean([cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)[int(round(y/2.2+60))-S[1]:int(round(y/2.2+60))+S[1]+1,int(round(x/2.2+80))-S[0]:int(round(x/2.2+80))+S[0]+1].astype(np.float32) for x,y in pts],0).astype(np.uint8)
M=np.ones_like(T,np.uint8); cv2.ellipse(M,(S[0],S[1]),(8,8),0,0,360,0,-1)
def det(p):
    g=cv2.imread(P%p,0); r=cv2.matchTemplate(g,T,cv2.TM_CCORR_NORMED if 0 else cv2.TM_CCOEFF_NORMED,mask=M)
    r=np.nan_to_num(r,nan=0,posinf=0,neginf=0); out=[]
    r[:60]=0
    while True:
        _,v,_,(x,y)=cv2.minMaxLoc(r)
        if v<0.35 or len(out)>90: break
        out.append((round(float(v),3),x+S[0],y+S[1])); r[max(0,y-12):y+13,max(0,x-12):x+13]=0
    return p,out
if __name__=='__main__':
    d=json.load(open('/tmp/dl/_quran.ws_text/package/data/hafs.json'))
    f=json.load(open('/tmp/dl/_faha1999_al-quran-database/package/src/data/ayahs.json'))
    pg=[bisect.bisect_right(d['page_starts'],a) for a in d['ayah_starts']]
    from collections import Counter
    n2=Counter(pg); n1=Counter(x['page'] for x in f)
    pages=list(range(1,103))+list(range(521,605))
    with ProcessPoolExecutor() as ex: R=dict(ex.map(det,pages))
    json.dump(R,open('/tmp/w/det.json','w'))
    for p in pages:
        v=[a[0] for a in R[p]]; 
        # best threshold gap near expected
        n=n2[p]; lo=v[n-1] if len(v)>=n else 0; hi=v[n] if len(v)>n else 0
        n_=sum(x>0.62 for x in v)
        flag='' if n_==n2[p] else '  <<<'
        if n1[p]!=n2[p] or flag: print(p,'classic',n1[p],'new',n2[p],'found',n_,'gap@new',lo,hi,flag)
