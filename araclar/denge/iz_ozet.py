# python iz_ozet.py sonuc/iz1.txt : gün gün iz dökümünden karar, puan, sıra, emir ve savaş ölçüleri
import json, sys, collections, statistics as st
L=[json.loads(x) for f in sys.argv[1:] for x in open(f,encoding='utf-8') if x.strip()]
ort=lambda a:sum(a)/max(1,len(a))
RUTIN={'an','ar','uret','yedek','mal','istek','istekii','isteki','teklif','teklifprop:','sinir','program','ikmal','hasar','kasa'}
for tarz in dict.fromkeys(x['tarz'] for x in L):
  M=[x for x in L if x['tarz']==tarz]; print(f"\n== {tarz}: {len(M)} sezon, puan {ort([x['gunler'][-1]['puan'] for x in M]):.0f}, ortanca sıra {st.median([x['gunler'][-1]['sira'] for x in M])}")
  print('gün  puan+  kart pencere çağrı  savaşta%  baskıda%  iş türü  önemli iş%  sıra  istikrar kasa dip')
  for a in range(0,30,3):
    G=[g for x in M for g in x['gunler'] if a<g['gun']<=a+3]
    if not G: continue
    print(f"{a+1:2}-{a+3:2} {ort([sum(g['art'].values()) for g in G]):6.0f} {ort([g['kart'] for g in G]):5.2f} {ort([g['pencere'] for g in G]):5.2f} {ort([g['cagri'] for g in G]):5.2f} {100*ort([g['sav']>0 for g in G]):8.0f} {100*ort([g['hamle']>0 for g in G]):8.0f} {ort([len(g['isler']) for g in G]):8.1f} {100*ort([any(k not in RUTIN for k in g['isler']) for g in G]):9.0f} {st.median([g['sira'] for g in G]):6.0f} {ort([g['ist'] for g in G]):6.0f} {ort([g['para'] for g in G]):6.0f} {ort([g['dip'] for g in G]):4.0f}")
  D=collections.Counter()
  for x in M:
    for k,v in x['son']['dokum'].items(): D[k]+=v/len(M)
  print('puan dökümü:',' '.join(f'{k} {v:.0f}' for k,v in D.most_common()))
  bos=[sum(1 for g in x['gunler'] if g['kart']+g['pencere']+g['cagri']==0 and g['sav']==0 and g['hamle']==0) for x in M]; print('kart, pencere, çağrı, savaş ve baskı olmayan gün:',f'{ort(bos):.1f} / 30')
  print('sezon başına kart',f"{ort([sum(g['kart'] for g in x['gunler']) for x in M]):.1f}",'pencere',f"{ort([sum(g['pencere'] for g in x['gunler']) for x in M]):.1f}",'çağrı',f"{ort([sum(g['cagri'] for g in x['gunler']) for x in M]):.1f}",'savaş günü',f"{ort([sum(g['sav']>0 for g in x['gunler']) for x in M]):.1f}",'çok cepheli gün',f"{ort([sum(g['sav']>1 for g in x['gunler']) for x in M]):.1f}")
# sıralama geçişleri: 40 profil
print('\n== Sıralama geçişi (seçilebilir 40 ülke, oyuncu dahil)')
def sira(g): 
  t={p[:3]:int(p[3:]) for p in g['pr'].split()}; s=sorted(t,key=lambda k:-t[k]); return {k:i+1 for i,k in enumerate(s)}
for d in (5,10,15,20,25):
  ilk3=[];alt=[];kor=[]
  for x in L:
    G={g['gun']:g for g in x['gunler']}
    if d not in G or 30 not in G: continue
    a,b=sira(G[d]),sira(G[30]); o=[k for k in a if k in b]
    ilk3+=[b[k]<=3 for k in o if a[k]<=3]; alt+=[b[k]<=10 for k in o if a[k]>20]
    n=len(o); ma,mb=ort([a[k] for k in o]),ort([b[k] for k in o]); kor.append(sum((a[k]-ma)*(b[k]-mb) for k in o)/ (sum((a[k]-ma)**2 for k in o)*sum((b[k]-mb)**2 for k in o))**.5)
  print(f"{d}. gün: ilk 3'tekinin sezonu ilk 3 bitirme oranı %{100*ort(ilk3):.0f}, 20. sıranın altındakinin ilk 10'a girme oranı %{100*ort(alt):.0f}, sıra bağıntısı {ort(kor):.2f}")
# emirler
print('\n== Emirler (dünyadaki bütün savaş turları)')
T=[t for x in L for t in x['turlar']]; C=collections.Counter(); 
for a,d,*_ in T: C[a]+=1; C[d]+=1
top=sum(C.values()); Y={'breach':['flank','raid'],'flank':['hold','raid'],'hold':['breach','counter'],'counter':['breach','flank'],'raid':['hold','counter']}
print('tur',len(T),' pay:',' '.join(f'{k} %{100*v/top:.0f}' for k,v in C.most_common()))
for o in Y: print(f"  hep {o}: beklenen kazanç {sum((C[e]/top)*(1 if e in Y[o] else -1 if o in Y[e] else 0) for e in Y):+.2f}")
Tm=[t for t in T if t[4]]; print('oyuncu turları',len(Tm))
# savaşlar
W=[w for x in L for w in x['savaslar']]; A=[w for w in W if not w['yan']]
print('\n== Savaşlar: sezon başına',f"{len(W)/len(L):.1f}, ana {len(A)/len(L):.1f}, yan {1-len(A)/len(W):.0%}")
B=[w for w in A if w.get('bitti')]; print('ana savaş süresi (gün) ortanca',st.median([(w['bitti']-w['bas'])/24 for w in B]) if B else '-','sonuç',collections.Counter(w['netice'] for w in B))
for lo,hi in ((0,.8),(.8,1),(1,1.25),(1.25,1.6),(1.6,9)):
  Q=[w for w in B if lo<=w['pa']/max(1,w['pd'])<hi]
  if Q: print(f"  saldıran/savunan güç {lo}-{hi}: {len(Q)} savaş, cephe ortanca {st.median([w['c'] for w in Q])}, saldıran ≥35 %{100*ort([w['c']>=35 for w in Q]):.0f}, ≤-35 %{100*ort([w['c']<=-35 for w in Q]):.0f}, arada %{100*ort([abs(w['c'])<35 for w in Q]):.0f}")
Q=[w for w in B if w['enz']<=-20 and w['enk']>=0 or w['enk']>=20]; don=[w for w in B if (w['enk']>=25 and w['c']<=-10) or (w['enz']<=-25 and w['c']>=10)]; g25=[w for w in B if w['enk']>=25 or w['enz']<=-25]
print(f"  %25 öne geçilen {len(g25)} savaşın {len(don)} tanesinde üstünlük el değiştirdi")
donus=[sum(1 for a,b in zip(w['iz'],w['iz'][1:]) if (b>a)!=(w['iz'][0]>0)) for w in B if len(w['iz'])>2]; print('  yön değişen gün/savaş',f'{ort(donus):.1f}')
