import re,html,subprocess,json,collections,difflib
from concurrent.futures import ThreadPoolExecutor
def get(r):
    return subprocess.run(['pdftotext','-bbox','-f',str(r[0]),'-l',str(r[1]),'/tmp/src/tr.pdf','-'],capture_output=True,text=True).stdout
with ThreadPoolExecutor(4) as ex: outs=list(ex.map(get,[(4,130),(131,265),(1100,1240),(1241,1358)]))
W=re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>')
rows={};sur=None;cur=None;ex_=None;log=[]
for part in (outs[0]+outs[1],outs[2]+outs[3]):
  sur=None;cur=None
  for pg in part.split('<page ')[1:]:
    ws=[(float(a),float(b),float(c),html.unescape(t)) for a,b,c,d,t in W.findall(pg)]
    ws=[w for w in ws if 27<w[1]<765 and not re.search('[\u0600-\u06ff\ufb50-\ufeff]',w[3])]
    lines=collections.defaultdict(list)
    for w in ws: lines[round(w[1])].append(w)
    ys=sorted(lines); 
    merged=[]
    for y in ys:
        if merged and y-merged[-1][0]<=2: merged[-1][1].extend(lines[y])
        else: merged.append([y,list(lines[y])])
    # english left edge
    c=collections.Counter()
    for y,l in merged:
        l.sort()
        for i,w in enumerate(l):
            if 150<w[0]<340 and (i==0 or w[0]-l[i-1][2]>6): c[round(w[0])]+=1
    e=c.most_common(1)[0][0] if c else None
    for y,l in merged:
        t=' '.join(w[3] for w in l)
        m=re.match(r'^(\d+)\. (?!.*\bNo\.)[A-Z].*\(',t)
        if l[0][0]<36 and m and int(m[1])<=114: sur=int(m[1]);cur=None;continue
        if sur is None or t.startswith('No.') : continue
        if l[0][0]<45 and re.fullmatch(r'\d+\.',l[0][3]) and l[0][0]>36:
            cur=(sur,int(l[0][3][:-1])); rows[cur]=[[],[]]; l=l[1:]
        if cur is None or e is None: continue
        for w in l:
            if w[0]<36: continue
            rows[cur][0 if w[0]<e-3 else 1].append(w[3])
R={f'{s}:{a}':[' '.join(x[0]),' '.join(x[1])] for (s,a),x in rows.items()}
f=json.load(open('/tmp/dl/_faha1999_al-quran-database/package/src/data/ayahs.json'))
ya=json.load(open('/tmp/dl/_faha1999_al-quran-database/package/src/data/ayah-editions/en.yusufali.json'))
dig={f"{x['surah_id']}:{x['number_in_surah']}":y['data'] for x,y in zip(f,ya)}
import bisect
d=json.load(open('/tmp/dl/_quran.ws_text/package/data/hafs.json'))
need=[f"{x['surah_id']}:{x['number_in_surah']}" for x,a in zip(f,d['ayah_starts']) if (lambda p:p<=102 or p>=521)(bisect.bisect_right(d['page_starts'],a))]
miss=[k for k in need if k not in R or not R[k][1] or not R[k][0]]
n=lambda s:re.sub('[^a-z]','',s.lower().replace('´',''))
bad=[]
for k in need:
    if k in R:
        r=difflib.SequenceMatcher(None,n(R[k][1]),n(dig[k]),autojunk=False).ratio()
        if r<.97: bad.append((round(r,2),k))
print(len(need),'missing',len(miss),miss[:40]); print('low match',len(bad)); 
for r,k in sorted(bad)[:14]: print(r,k,'\n  PDF:',R[k][1][:230],'\n  DIG:',dig[k][:230])
print(sum(n(R[k][1])==n(dig[k]) for k in need if k in R),'identical')
json.dump(R,open('/tmp/w/pdfrows.json','w'),ensure_ascii=False)
for k in ('2:5','2:255','78:1','114:6'): print(k,R.get(k))
