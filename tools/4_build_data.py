"""Join page regions, text, translation, tafsir headings and stories into site/data."""
import json,re,bisect,collections,difflib,os
W='/tmp/w/';D='/tmp/dl/';T='/home/user/spa5k/tafsir_api/tafsir/en-tafisr-ibn-kathir/'
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RG={int(k):v for k,v in json.load(open(W+'regions.json')).items()}
PDF=json.load(open(W+'pdfrows.json'))
h=json.load(open(D+'_quran.ws_text/package/data/hafs.json'))
f=json.load(open(D+'_faha1999_al-quran-database/package/src/data/ayahs.json'))
ya=json.load(open(D+'_faha1999_al-quran-database/package/src/data/ayah-editions/en.yusufali.json'))
keys=[f"{x['surah_id']}:{x['number_in_surah']}" for x in f]; IX={k:i for i,k in enumerate(keys)}
A=h['ayah_starts']+[len(h['words'])]; PS=h['page_starts']
page=lambda i:bisect.bisect_right(PS,A[i])
marks=collections.defaultdict(list)
for w,t in h['marks']: marks[w].append(h['mark_types'][t])
def word(w):
    s=h['words'][w]
    for m in marks[w]:
        if m['kind']=='division' or m['side']=='before': continue
        s+=m['sign']
    return s
ar=[' '.join(word(w) for w in range(A[i],A[i+1])) for i in range(6236)]
im=[h['rasm_imlai'][A[i]:A[i+1]] for i in range(6236)]
ALL=range(1,303)
# look-alikes over the whole Quran
grams=collections.defaultdict(set)
for i,w in enumerate(im):
    for j in range(len(w)-2): grams[tuple(w[j:j+3])].add(i)
def twins(i):
    w=im[i]; 
    if len(w)<4: return []
    c=collections.Counter()
    for j in range(len(w)-2):
        g=grams[tuple(w[j:j+3])]
        if len(g)<60:
            for o in g: c[o]+=1
    c.pop(i,None); r=[]
    for o,_ in c.most_common(30):
        q=difflib.SequenceMatcher(None,w,im[o],autojunk=False).ratio()
        same=w[:4]==im[o][:4]
        if im[o]!=w and len(im[o])>3 and (q>=.62 or (same and len(w)>5)): r.append((q+.3*same,o))
    return [dict(k=keys[o],p=page(o),ar=ar[o]) for q,o in sorted(r,reverse=True)[:2]]
# Ibn Kathir: headings by passage
BAD=re.compile(r"Hadith|Tafsir of|Jew|Christian|People of the (Book|Script)|View|Opinion|In the Name|Allah's (saying|statement)|recorded|narrated|said|Reason$|Ruling$|Doubt|Version|Narration|Report|And Allah Knows|Reports|slave|Slave|Mut'ah|Anal|Kufr is|Disgrace|Bedouin|This Meaning|Meaning of This|same Meaning|Polythei?s?ts? imitates",re.I)
ik={}
for s in range(1,115):
    if not any(v['k'].startswith(f'{s}:') for p in RG for v in RG[p]): continue
    d=json.load(open(f'{T}{s}.json')); d=d if isinstance(d,list) else d['ayahs']
    groups=[]
    for a,x in enumerate(d,1):
        if groups and groups[-1][2]==x['text']: groups[-1][1]=a
        else: groups.append([a,a,x['text']])
    for a,b,t in groups:
        hs=[]
        for p in t.split('\n\n'):
            p=p.strip()
            if 12<len(p)<95 and p[0].isalpha() and p[-1] not in '.,:;"\')?!' and not re.search('[\u0600-\u06ff(\\[]',p) and sum(c[0].isupper() for c in p.split())>=len(p.split())*.45 and not BAD.search(p) and p not in hs: hs.append(p)
        ik.setdefault(s,[]).append((a,b,hs))
# Reasons for revelation: which ayahs al-Wahidi gives a report for (the app opens the text online)
rev=collections.defaultdict(list)
for s in range(1,115):
    p=f'{T}../en-asbab-al-nuzul-by-al-wahidi/{s}.json'
    if not os.path.exists(p): continue
    d=json.load(open(p)); last=None
    for x in (d if isinstance(d,list) else d['ayahs']):
        t=x['text'].strip(); a=x['ayah']
        if t and t==last and rev[s][-1][1]==a-1: rev[s][-1][1]=a
        elif t: rev[s].append([a,a])
        last=t
S={}
for fn in sorted(os.listdir(ROOT+'/content')):
    if not fn.startswith('stories'): continue
    for l in open(f'{ROOT}/content/{fn}'):
        l=l.strip()
        if l.startswith('#'): n,t=l[1:].split(' ',1); cur=int(n); S[cur]=dict(t=t,b=[])
        elif l: r,t=l.split(' | ',1); S[cur]['b'].append([r,t])
# The flowing telling: one paragraph for each beat above, with the same ayah ranges.
PR={}
for fn in sorted(os.listdir(ROOT+'/content')):
    if not fn.startswith('prose'): continue
    for l in open(f'{ROOT}/content/{fn}'):
        l=l.strip()
        if l.startswith('#'): cur=int(l[1:]); PR[cur]=[]
        elif l: PR[cur].append(l.split(' | ',1))
for b in S: assert [r for r,_ in PR[b]]==[r for r,_ in S[b]['b']], f'prose and story ranges differ in batch {b}'
SN=[dict(n=s['number'],p=page(IX[f"{s['number']}:1"]),en=s['name_en'],ar=s['name_ar'],rev=s['revelation'],c=s['ayah_count']) for s in h['surahs']]
out=[];nt=nh=nr=0
for b in ALL:
    pages=[]
    for p in (2*b-1,2*b):
        vs=[]
        for v in RG[p]:
            i=IX[v['k']]; pr=PDF.get(v['k'],['',''])
            en=pr[1] or ya[i]['data']; en=ya[i]['data'] if v['k'] in('104:9','87:19') else en
            tr=re.sub(r'\s*\((End|Ruku|Sajda|Section|Juz)[^)]*\)?','',pr[0]).strip()
            tw=twins(i); nt+=bool(tw)
            vs.append(dict(k=v['k'],r=v['r'],w=v['w'],ar=ar[i],tr=tr,en=en,**({'tw':tw} if tw else {})))
        pages.append(dict(p=p,v=vs))
    a0,a1=IX[pages[0]['v'][0]['k']],IX[pages[1]['v'][-1]['k']]
    hd=[]
    for s in sorted({int(v['k'].split(':')[0]) for p in pages for v in p['v']}):
        for a,z,hs in ik.get(s,[]):
            if hs and a0<=IX[f'{s}:{a}']<=a1 : hd.append([f'{s}:{a}'+(f'-{z}' if z>a else ''),hs[:4]]); nh+=len(hs[:4])
    d=dict(b=b,t=S[b]['t'],story=S[b]['b'],prose=[x for _,x in PR[b]],pages=pages,ik=hd)
    rv=[f'{s}:{max(a,lo)}'+(f'-{min(z,hi)}' if min(z,hi)>max(a,lo) else '') for s in range(1,115) for a,z in rev[s] for lo,hi in [(max(1,a0-IX[f'{s}:1']+1),a1-IX[f'{s}:1']+1)] if a<=hi and z>=lo]
    if rv: d['rev']=rv; nr+=len(rv)
    if a0: d['prev']=dict(k=keys[a0-1],p=page(a0-1),ar=ar[a0-1])
    if a1<6235: d['next']=dict(k=keys[a1+1],p=page(a1+1),ar=ar[a1+1],en=ya[a1+1]['data'])
    json.dump(d,open(f'{ROOT}/site/data/b/{b}.json','w'),ensure_ascii=False,separators=(',',':'))
    out.append(dict(b=b,t=S[b]['t'],p=[dict(p=x['p'],f=x['v'][0]['k'],l=x['v'][-1]['k'],n=len(x['v'])) for x in pages]))
# The margin mark for juz 11 is on page 201 of this mushaf (9:93); the text data puts it one ayah later.
START={11:201}
P={}
for l in open(ROOT+'/content/piles.txt'):
    a,t,x=l.strip().split(' | '); P[a]=dict(t=t,s=x)
piles=[]
for j in range(1,31):
    lo=(j-1)*10+1; hi=j*10
    if j==30: hi=302
    m=lo+4
    hz=[dict(n=2*j-1,**P[f'H{2*j-1}'],b=list(range(lo,m+1))),dict(n=2*j,**P[f'H{2*j}'],b=list(range(m+1,hi+1)))]
    piles.append(dict(n=j,**P[f'J{j}'],start=START.get(j) or bisect.bisect_right(PS,h['juz_starts'][j-1]),h=hz))
json.dump(dict(batches=out,piles=piles,surahs=SN),open(ROOT+'/site/data/index.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),'batches; look-alikes',nt,'headings',nh,'reasons',nr, [ (p['n'],p['start']) for p in piles])
print([x[1] for x in d['ik']][:3])
