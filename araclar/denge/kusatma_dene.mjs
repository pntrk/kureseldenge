// Kuşatma kuralları: hazırlık süresi, gösterge eşikleri, savunma, boyun eğme, bekleme, kayıt; node araclar/denge/kusatma_dene.mjs
const M=await import(new URL(process.argv[2]??'./motor/motor.mjs',import.meta.url).href);let h=0;const say=(ok,ad,x='')=>{if(!ok){h++;console.log('HATA',ad,x);}else console.log('tamam',ad,x);};
const ort=g=>{let q=0;while(g.karar()&&q++<9)g.kararVer(0);if(g.cagri())g.cagriYanit(false);let p,k=0;while((p=g.sezonPencere())&&k++<6)g.sezonSec(p.secenek.findIndex(x=>!x.engel));};
const kos=(g,n)=>{for(let i=0;i<n;i++){ort(g);if(!g.ilerle()){ort(g);g.ilerle();}}};
const g=M.dunyaKur('TUR',5);kos(g,100);{const kilit=g.ulke('GRC').kusatma.hamle.filter(x=>!x.acik);say(kilit.length>0&&kilit.every(x=>!g.hamle(x.id,'GRC',true)),'yatırımı olmayan hamle yapılamaz',kilit.map(x=>x.id).join());}
const k0=structuredClone(g.disaAktar()),c=k0.s.countries.TUR,f=k0.s.facilities.byCountry.TUR;c.treasury=3e10;c.diplomaticCapital=100;c.techs=[...new Set([...c.techs,'cyb_shield','mil_armor','mil_air','ind_ports'])];for(const t of ['energyPlant','chipFab','heavyIndustry','armsFactory'])f.counts[t]=(f.start?.[t]??f.counts[t])+2;c.plants={energyPlant:2,chipFab:2,heavyIndustry:2,armsFactory:2};
const yeni=()=>{const x=M.dunyaYukle(structuredClone(k0));return x;};
const a=yeni();const H='GRC';for(const x of ['blockade','energy','cyber','airspace','hoard'])say(a.hamle(x,H,true)||x,'hamle '+x,a.ulke(H).kusatma.hamle.find(y=>y.id===x).engel);
say(a.ulke(H).kusatma.v===0,'hazırlıkta gösterge 0');const u0=a.ulke(H).eko.uretim;let g30=0,g60=0,gun=0;
while(!a.ulke(H).kusatma?.coktu&&gun++<340){kos(a,1);a.s.countries.TUR.treasury=3e10;const v=a.ulke(H).kusatma.v;if(!g30&&v>=30)g30=gun;if(!g60&&v>=60)g60=gun;if(a.ulke(H).savas)break;}
say(a.ulke(H).kusatma?.coktu,'köşeye sıkıştı',`30: ${g30} 60: ${g60} 100: ${gun} saat, üretim ${u0}→${a.ulke(H).eko?.uretim}`);
const kay=structuredClone(a.disaAktar());for(const t of ['vassalize','toprak','reparations']){const x=M.dunyaYukle(structuredClone(kay)),p=x.ozet().puan;say(x.kusatmaSonuc(H,t),'şart '+t,'puan +'+(x.ozet().puan-p));say(!x.s.siege.gauge[H]?.v&&!Object.values(x.s.siege.moves).some(m=>m.target===H),'kuşatma kalktı');if(t==='toprak')say(!x.hamle('energy',H,true),'on gün bekleme');}
const b=M.dunyaYukle(structuredClone(kay)),d=M.dunyaYukle(JSON.parse(JSON.stringify(kay)));kos(b,48);kos(d,48);const ayni=(x,y)=>x===y||(!!x&&!!y&&typeof x==='object'&&typeof y==='object'&&[...new Set([...Object.keys(x),...Object.keys(y)])].every(k=>ayni(x[k],y[k])));say(ayni(b.s,d.s),'kayıt aynı ilerliyor');
// savunma: hedefin santralleri enerji baskısını keser
const k1=structuredClone(k0);k1.s.countries.GRC.plants={energyPlant:3};k1.s.facilities.byCountry.GRC.start={...k1.s.facilities.byCountry.GRC.counts,energyPlant:k1.s.facilities.byCountry.GRC.counts.energyPlant-3};const e=M.dunyaYukle(k1),n=(x)=>x.ulke(H).kusatma.hamle.find(y=>y.id==='energy').katki;say(n(e)<n(yeni())*.5,'üç santral baskıyı kırar',n(yeni())+'→'+n(e));
console.log(h?h+' hata':'0 hata');
