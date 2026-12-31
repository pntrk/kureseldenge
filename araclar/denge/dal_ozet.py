# python dal_ozet.py <dosyalar> : dal_olc çıktısı; sınıf başına üç dalın ortalaması ve savaşın puan dökümü
import sys, json
L = [json.loads(l) for f in sys.argv[1:] for l in open(f, encoding='utf-8') if l.startswith('{')]
o = lambda A: sum(A) / max(1, len(A))
for s in ('ustun', 'denk', 'zayif', 'hepsi'):
    A = [x for x in L if s in (x['sinif'], 'hepsi')]
    if not A: continue
    print(f'\n{s}: {len(A)} çift')
    for d in 'abc':
        B = [x[d] for x in A]
        print(' ', d, ' '.join(f"{k} {o([b[k] for b in B]):7.0f}" for k in ('puan', 'genel', 'guc', 'sure', 'son', 'cephe', 'anlasma')), 'kazanan', sum(b['son'] >= 35 for b in B), 'kaybeden', sum(b['son'] <= -35 for b in B))
    print('  c, b\'den iyi:', sum(x['c']['puan'] > x['b']['puan'] for x in A), '/', len(A))
    K = {k for x in A for d in 'abc' for k in x[d]['dokum']}
    for d in 'bc':
        F = sorted(((round(o([x[d]['dokum'].get(k, 0) - x['a']['dokum'].get(k, 0) for x in A])), k) for k in K))
        print(f'  {d}−a:', ' '.join(f'{k} {v:+}' for v, k in F if abs(v) >= 8))
if '-l' in sys.argv or len(L) < 40:
    for x in L: print(x['ben'], x['tohum'], x['sinif'], x['gun'], x['H'], x['oran'], x['ort'], x['bedel'], 'yazan', x['yazan'], *(f"{d}:{x[d]['puan']}/{x[d]['son']}%/{x[d]['cephe']}" for d in 'abc'), 'ayrıldı' if x.get('ayrildi') else '', 'açılmadı' if x.get('acilmadi') else '')
