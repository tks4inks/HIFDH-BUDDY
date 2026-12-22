"""Word meanings, grammar, tajwid and tafsir lines for the quiz, one file per batch in site/data/w.
Run after 4_build_data.py and 5_tajwid.mjs."""
import json,re,collections,os
D='/tmp/dl/';T='/home/user/spa5k/tafsir_api/tafsir/'
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B={int(f[:-5]):json.load(open(f'{ROOT}/site/data/b/{f}')) for f in os.listdir(ROOT+'/site/data/b')}
AYAH={v['k']:v for d in B.values() for P in d['pages'] for v in P['v']}
TJ=json.load(open('/tmp/w/tajwid.json'))
bare=lambda w:re.sub('[^\u0621-\u064a]','',re.sub('ة','ه',re.sub('ؤ','و',re.sub('[ىئ]','ي',re.sub('[ٱأإآاء]','',re.sub('[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u0888\u08c8-\u08ff]','',w))))))
# English under each word
gloss=collections.defaultdict(list)
for pg in json.load(open(D+'_kmaslesa_holy-quran-word-by-word-full-data/package/data.json')):
    for a in pg['ayahs']:
        for w in a.get('words',[]):
            if w['char_type_name']=='word': gloss[w['parentAyahVerseKey']].append(w['translation']['text'].strip())
# Grammar: Quranic Arabic Corpus
seg=collections.defaultdict(dict);roots=collections.Counter();lems=collections.Counter()
for l in open(D+'morph/mustafa0x_quran-morphology_master_quran-morphology.txt'):
    loc,form,t,ft=l.rstrip('\n').split('\t'); s,a,w,_=loc.split(':'); ft=ft.split('|')
    seg[f'{s}:{a}'].setdefault(int(w)-1,[]).append((form,t,ft))
    for x in ft:
        if x.startswith('ROOT:'): roots[x[5:]]+=1
        if x.startswith('LEM:') and 'PREF' not in ft: lems[x[4:]]+=1
KEEP={'PERF','IMPF','IMPV','PASS','ACT_PCPL','PASS_PCPL','VN','ADJ','PN','NOM','ACC','GEN','INDEF','MOOD:IND','MOOD:SUBJ','MOOD:JUS'}
NUM=re.compile(r'^([123]?[MF]?[SDP]|[MF])$')
def grammar(k,n):
    g={}
    if len(seg[k])!=n: return g
    for i,ss in seg[k].items():
        st=[s for s in ss if any(x.startswith('ROOT:') for x in s[2]) and s[1] in 'NV']
        if len(st)!=1: continue
        _,t,ft=st[0]; get=lambda p:next((x[len(p):] for x in ft if x.startswith(p)),'')
        g[i]=[get('ROOT:'),get('LEM:'),' '.join([t]+[x.replace('MOOD:','') for x in ft if x in KEEP]+[x.replace('VF:','VF') for x in ft if x.startswith('VF:')]+['#'+x for x in ft if NUM.match(x)]),roots[get('ROOT:')]]
    return g
# Rare words explained in al-Muyassar fi Gharib al-Qur'an
def gharib(k,ws):
    p=f"{T}al-muyassar-fi-al-gharib/{k.replace(':','/')}.json"
    if not os.path.exists(p): return []
    out=[];bw=[bare(w) for w in ws]
    for m in re.finditer(r'﴿([^﴾]+)﴾\s*[:：]\s*([^﴿]+)',json.load(open(p))['text']):
        # The source puts a narrow break before some small letters; join it back.
        ph=re.sub('[ \u00a0]?[\u2060\u200a-\u200f\u202f]+[ ]?','',re.sub('\u0648 \u0670\u2060?','\u0648\u0670',m[1])).split(); q=[x for x in map(bare,ph) if x]; ex=' '.join(m[2].split()).strip()
        if not q or len(q)>3 or not 3<len(ex)<150: continue
        for i in range(len(bw)-len(q)+1):
            if bw[i:i+len(q)]==q: out.append([i,i+len(q)-1,ex.rstrip('.')+'.']); break
        else:
            j=''.join(q); hit=[i for i,x in enumerate(bw) if x==j]
            if hit: out.append([hit[0],hit[0],ex.rstrip('.')+'.'])
            else: miss.append((k,m[1]))
    return out
miss=[]
# Ibn Kathir: plain sentences of explanation that clearly belong to their ayahs
STOP=set('allah that this with from they them their then will have upon those what which when your you and the for are was were his him who not but all had has into than there these does did ayah ayat means meaning said says lord people'.split())
tok=lambda s:{re.sub('(ing|ed|es|s)$','',w) for w in re.findall('[a-z]{4,}',s.lower()) if w not in STOP}
NO=re.compile(r"narrat|record|hadith|scholar|chain|sahih|reported|companion|commented|\bsaid\b|\bsays\b|\bAyahs?\b|\bAyat\b|Imam|\bIbn\b|\bAbu\b|Qatadah|Mujahid|Hasan|Tafsir|Jews?\b|Christian|Shi|opinion|view|mentioned (above|before|earlier)|statement|recit|Surah|slave|\bkill|concub|intercourse|menstru|wom[ae]n|wife|wives|beat",re.I)
def lines(txt,en):
    E=tok(en);out=[]
    for p in txt.split('\n\n')[1:]:
        p=p.strip()
        if re.search('[\u0600-\u06ff]',p) and not re.search('[a-z]{4}',p): continue
        for s in re.split(r'(?<=[.!?])\s+(?=[A-Z("])',p):
            if not 70<=len(s)<=210 or s[-1]!='.' or not s[0].isupper() or re.search(r'["“”()\[\]:;ﷺ\u0600-\u06ff]|\d',s) or NO.search(s) or re.match(r'(This|These|That|Those|He|She|It|They|Then|Therefore|So|Thus|Hence|However|But|And|Also|Similarly|Here|Moreover|Furthermore|His|Their|Some|Another|For|In this|Both|Others|First|Second|Third|Fourth|Further|Consequently|As for|All of|There|If one|Had|Indeed)\b',s): continue
            n=len(tok(s)&E)
            if n>=3 or n>=2 and n/len(tok(s))>=.25: out.append((n/len(tok(s)),s))
    r=[]
    for _,s in sorted(out,reverse=True):
        if s not in r: r.append(s)
    return r[:4]
IK={}
def ibn(s):
    if s in IK: return IK[s]
    d=json.load(open(f'{T}en-tafisr-ibn-kathir/{s}.json')); d=d if isinstance(d,list) else d['ayahs']; g=[]
    for a,x in enumerate(d,1):
        if g and g[-1][2]==x['text']: g[-1][1]=a
        else: g.append([a,a,x['text']])
    IK[s]=g; return g
os.makedirs(ROOT+'/site/data/w',exist_ok=True); C=collections.Counter()
for b,d in sorted(B.items()):
    V={}
    for P in d['pages']:
        for v in P['v']:
            k=v['k'];ws=v['ar'].split(' ');o={}
            if len(gloss[k])==len(ws): o['g']=gloss[k]
            else: print('gloss skipped',k,len(gloss[k]),len(ws))
            g=grammar(k,len(ws))
            if g: o['m']=g
            else: C['no grammar']+=1
            r=gharib(k,ws)
            if r: o['r']=r
            o['t']=TJ[k]; V[k]=o; C['words']+=len(ws); C['grammar']+=len(g); C['rare']+=len(r)
    first=d['pages'][0]['v'][0]['k'];tf=[];seen=set()
    for v in V:
        s,a=map(int,v.split(':'))
        for x,z,t in ibn(s):
            if x<=a<=z and (s,x) not in seen:
                seen.add((s,x)); on=[f'{s}:{i}' for i in range(x,z+1) if f'{s}:{i}' in AYAH]
                if on[0] not in V: continue
                l=lines(t,' '.join(AYAH[i]['en'] for i in on))
                if l: tf.append([f'{s}:{x}'+(f'-{z}' if z>x else ''),l]); C['tafsir lines']+=len(l)
    json.dump(dict(v=V,tf=tf),open(f'{ROOT}/site/data/w/{b}.json','w'),ensure_ascii=False,separators=(',',':'))
print(dict(C),'rare words not placed',len(miss),miss[:12])
