# python savas_ozet.py <iz dosyaları> : asıl savaşların süresi, bitişi, cephesi
import json,glob,sys,statistics as st,collections
W=[(w,x['ben']) for p in sys.argv[1:] for f in glob.glob(p) for l in open(f,encoding='utf-8') if l.strip() for x in [json.loads(l)] for w in x['savaslar'] if not w['yan']]
for ad,sec in [('oyuncunun',lambda w,b:b in(w['a'],w['d'])),('ötekilerin',lambda w,b:b not in(w['a'],w['d']))]:
    L=[w for w,b in W if sec(w,b)]; B=[w for w in L if w.get('bitti')]
    if len(B)<4: print(ad,len(L),len(B)); continue
    g=[(w['bitti']-w['bas'])/24 for w in B]
    print(ad,'savaş',len(L),'biten',len(B),'süre çeyrek',[round(q,1) for q in st.quantiles(g,n=4)],'cephe çeyrek',[round(q) for q in st.quantiles([abs(w['c']) for w in B],n=4)],dict(collections.Counter(w['netice'] for w in B)))
