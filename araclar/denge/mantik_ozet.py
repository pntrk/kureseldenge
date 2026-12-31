import glob,json,collections,sys
T=collections.defaultdict(lambda:[0,[]]);n=0;tam=0;boz=[]
F=glob.glob(sys.argv[1])
for f in F:
    L=open(f,encoding='utf-8',errors='replace').read().strip().split('\n'); n+=sum(1 for l in L if l.startswith('# ') and 'gün' in l)
    try: D=json.loads(L[-1]); tam+=1
    except Exception: boz.append((f,L[-1][:80])); continue
    for k,c,ex in D: T[k][0]+=c; T[k][1]+=ex
bek=int(sys.argv[2]) if len(sys.argv)>2 else len(F)
print('TAMAMLANAN',tam,'/',bek,'sezon',n,'| BOZUK',len(boz),boz[:3])
for k,v in sorted(T.items(),key=lambda x:-x[1][0]): print(v[0],'|',k,'|',' ;; '.join(v[1][:4])[:400])
