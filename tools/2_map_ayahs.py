import cv2,numpy as np,json,bisect,collections
R={int(k):v for k,v in json.load(open('/tmp/w/det.json')).items()}
d=json.load(open('/tmp/dl/_quran.ws_text/package/data/hafs.json'))
f=json.load(open('/tmp/dl/_faha1999_al-quran-database/package/src/data/ayahs.json'))
PS=d['page_starts']; keys=[(x['surah_id'],x['number_in_surah']) for x in f]
by=collections.defaultdict(list)
for k,a in zip(keys,d['ayah_starts']): by[bisect.bisect_right(PS,a)].append(k)
out={};warn=[]
for p,ms in R.items():
    ms=[m for m in ms if m[0]>.5]; im=cv2.imread('/tmp/src/pages/%03d.jpg'%p).astype(int)
    V=by[p]
    if len(ms)!=len(V): warn.append((p,'count',len(ms),len(V)))
    b,g,r=im[...,0],im[...,1],im[...,2]
    if p>2:
        bg=(b>235)&(g>228)&(r<232)&(r>205)
        cols=np.where(bg[150:900].mean(0)>.35)[0]; rows=np.where(bg[:, cols[0]:cols[-1]].mean(1)>.35)[0]
        x0,x1,y0,y1=cols[0],cols[-1],rows[0],rows[-1]
        n=15; pitch=(y1-y0)/n
    else: x0,x1,y0,y1=None,None,None,None
    out[p]=dict(box=[x0,y0,x1,y1],ms=ms,V=V)
B=np.array([v['box'] for p,v in out.items() if p>2]); 
print(warn, B.min(0),B.max(0),np.median(B,0)); 
# line offsets fit
ys=np.array([m[2] for p,v in out.items() if p>2 for m in v['ms']])
best=min(((np.abs((ys-a+pt/2)%pt-pt/2).mean(),a,pt) for a in np.arange(160,185,.5) for pt in np.arange(50,55,.05)))
print('line fit',best); 
print(collections.Counter(np.round((ys-best[1])/best[2]).astype(int).tolist()))
print(out[1]['ms'],out[2]['ms'])
json.dump({p:dict(ms=v['ms'],V=v['V']) for p,v in out.items()},open('/tmp/w/reg0.json','w'))
H={}
for p in out:
    im=cv2.imread('/tmp/src/pages/%03d.jpg'%p); hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
    v=out[p]; H[p]=[]
    if p<=2: continue
    x0,_,x1,_=v['box']
    for i in range(15):
        y=170+52.6*i
        a=hsv[int(y-16):int(y+16), x0+20:x0+100]; bb=hsv[int(y-16):int(y+16), x1-100:x1-20]
        if min((a[...,1]>90).mean(),(bb[...,1]>90).mean())>.3: H[p].append(i)
starts=collections.Counter(p for p,v in out.items() for k in v['V'] if k[1]==1)
hw=[(p,H[p],starts[p]) for p in out if p>2 and len(H[p])!=starts[p]+(14 in H[p])-(out[p]['V'][0][1]==1 and 0 not in H[p])]
print('header count mismatch (headers at foot belong to next page):',hw)
RG={}
for p,v in out.items():
    if p<=2:
        L=[411+42.6*i for i in range(7)]; pitch=42.6; cx=302 if p==1 else 450; half=[min(166,(178**2-(y-541)**2)**.5) for y in L]; xl,xr=cx-166,cx+166; hdr=[] ; skip=set() if p==1 else {0}
    else:
        L=[170+52.6*i for i in range(15)]; pitch=52.6; xl,xr=v['box'][0]+2,v['box'][2]-2; hdr=H[p]; skip=set()
        for h in hdr:
            skip|={h}
            # basmalah line follows unless foot of page
            # (At-Tawbah has none)
            if h<14 and p!=187: skip.add(h+1)
        # page that opens with basmalah whose header was at the foot of previous page
        if v['V'][0][1]==1 and 0 not in hdr: skip.add(0)
    IM=cv2.imread('/tmp/src/pages/%03d.jpg'%p)
    ln=lambda y:int(np.argmin([abs(y-t) for t in L]))
    ms=sorted([(ln(m[2]),-m[1]) for m in v['ms']])
    text=[i for i in range(len(L)) if i not in skip]
    pos=(text[0],xr); reg=[]
    for (l,nx),k in zip(ms,v['V']):
        ex=-nx-12
        if k[1]==1 and k is not v['V'][0]:
            nxt=[i for i in text if i>pos[0]]; pos=(nxt[0],xr)
        rs=[]
        for i in text:
            if i<pos[0] or i>l: continue
            a=ex if i==l else xl; b=pos[1] if i==pos[0] else xr
            if p<=2: a=max(a,cx-half[i]); b=min(b,cx+half[i])
            if b-a>14 and (cv2.cvtColor(IM,cv2.COLOR_BGR2GRAY)[int(L[i]-14):int(L[i]+14),int(a):int(b)]<110).mean()>.02: rs.append([a,L[i]-pitch/2,b-a,pitch])
        assert l>=pos[0],(p,k)
        reg.append([[round(r[0]/750*100,2),round(r[1]/1072*100,2),round(r[2]/750*100,2),round(r[3]/1072*100,2)] for r in rs]); pos=(l,ex)
        if not rs: print('empty',p,k)
    left=[i for i in text if i>pos[0]]
    if left and hdr!=[14] and 14 not in hdr: print('unused lines',p,left,hdr)
    G=cv2.cvtColor(IM,cv2.COLOR_BGR2GRAY)<120
    def first(r):  # width of the opening word(s): cut at the clearest gap in the ink
        x,y,w,h_=r[0]*7.5,r[1]*10.72,r[2]*7.5,r[3]*10.72; e=x+w
        ink=np.where(G[int(y+6):int(y+h_-6),int(x):int(e)].any(0))[0]; e0=int(x)+ink[-1] if len(ink) else e
        lo,hi=max(int(x)+4,int(e0-105)),int(e0-42)
        if hi<=lo: return round(w/7.5*.5,2)
        c=G[int(y+6):int(y+h_-6),lo:hi].sum(0).astype(float); c=np.convolve(c,np.ones(3),'same')
        return round(float(e-(lo+int(np.argmin(c+np.abs(np.arange(len(c))-len(c)*.6)*.02))))/7.5,2)
    RG[p]=[dict(k='%d:%d'%k,r=r,w=first(r[0])) for k,r in zip(v['V'],reg)]
json.dump(RG,open('/tmp/w/regions.json','w'))
def draw(p):
    im=cv2.imread('/tmp/src/pages/%03d.jpg'%p); o=im.copy(); C=[(80,80,255),(80,255,80),(255,120,60),(0,200,255),(255,0,200)]
    for i,v in enumerate(RG[p]):
        for x,y,w,h in v['r']: cv2.rectangle(o,(int(x*7.5),int(y*10.72)),(int((x+w)*7.5),int((y+h)*10.72)-2),C[i%5],-1)
    return cv2.addWeighted(o,.3,im,.7,0)
cv2.imwrite('dbg.jpg',np.vstack([np.hstack([draw(p) for p in a]) for a in ((1,2,50,76),(531,591,601,604))]))
