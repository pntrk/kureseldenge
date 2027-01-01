// node teklif_say.mjs <motor> ÜLKE,ÜLKE <tohum> : bir sezonda hangi pencereler geliyor, o an ülkenin derdi neydi?
import { pathToFileURL } from 'url'; import { resolve } from 'path';
const M = await import(pathToFileURL(resolve(process.argv[2] ?? './motor/motor.mjs')).href), PARA = 9e7;
for (const ben of (process.argv[3] ?? 'TUR').split(',')) { const g = M.dunyaKur(ben, +(process.argv[4] ?? 1)), L = [], gor = new Set(); let n = 0;
  const hal = () => { const c = g.s.countries[ben]; return `h${Math.round(c.treasury / PARA)} b${Math.round(c.debt / PARA)} i${Math.round(c.stability)} sv${g.savaslar().filter((w) => w.benim).length}`; }, gun = () => 1 + Math.floor(g.s.day / 24);
  while (g.s.day < 720 && g.s.countries[ben] && n++ < 3000) { const k = g.karar(); if (k) { L.push(`${gun()} KARAR ${g.s.pendingDecision.kind} (${hal()})`); g.kararVer(0); continue; } if (g.cagri()) { L.push(`${gun()} ÇAĞRI`); g.cagriYanit('condemn'); continue; }
    const p = g.sezonPencere(); if (p) { L.push(`${gun()} ${p.tur}`); for (let i = 0; i < p.secenek.length; i++) if (!p.secenek[i].engel && g.sezonSec(i)) break; continue; }
    const D = g.diplomasi(); for (const i of D.istekler) if (!gor.has(i.id)) { gor.add(i.id); L.push(`${gun()} İSTEK ${i.tur} ${i.kim} (${hal()})`); g.istekYanit(i.id, true); } for (const t of D.teklifler) if (!gor.has(t.id)) { gor.add(t.id); L.push(`${gun()} TEKLİF ${t.tur}:${t.anlasma} ${t.kim}`); g.teklifYanit(t.id, true); }
    g.ilerle(); }
  console.log(`\n=== ${ben}: ${L.length} pencere`); console.log(L.join('\n')); }
