// Her kart: yazan sonuç = olan sonuç, yazan puan = alınan puan; metinde şans sözü yok. Salgında istikrar beş güne yayılır, o anda ölçülmez.
const M=await import(new URL('./motor/motor.mjs', import.meta.url).href); const T={},ALL=new Set(); let n=0,hata=0,sans=0,P=[];
for (const u of process.argv[2].split(' ')) for (const t of [3,8]) { const g=M.dunyaKur(u,t); let i=0,q=0;
 while(g.s.day<719&&q++<4000){ const k=g.karar(); if(k){ n++; const id=g.s.pendingDecision.kind; T[id]??=k; const j=(i++)%k.secenek.length; P.push(k.puanlar);
   if(/ihtimal|olabilir|gelebilir|dönüşebilir|çıkabilir|yayılabilir/.test(k.secenek.join(' '))) {sans++;console.log(k.secenek)}
   const o=g.ozet().puan,ks=k.secenek[j],w0=Object.keys(g.s.wars).length,d0=g.ozet().dokum.karar??0,s0=g.s.countries[u].stability; g.kararVer(j);
   if((g.ozet().dokum.karar??0)-d0!==k.puanlar[j]){hata++;console.log('puan',id,k.puanlar[j],g.ozet().puan-o)}
   const m=/istikrar ([+−-])(\d+)/.exec(ks.split(' sonra ')[0]); if(m&&!/yet/.test(ks)&&id!=='earthquake'&&id!=='pandemic'&&!/istikrar [^,]*, [^,]* içinde/.test(ks)){const f=g.s.countries[u].stability-s0,b=(m[1]==='+'?1:-1)*m[2]; if(Math.abs(f-b)>1.01&&s0+b<100&&s0+b>0){hata++;console.log('istikrar',id,ks,f)}}
   if(id==='border'&&!j){const s=/savaş çıkmaz/.test(ks),c=Object.keys(g.s.wars).length>w0; if(s===c){hata++;console.log('sınır',ks,c)}}
   continue;} if(g.cagri()){g.cagriYanit(g.cagri().secenek.at(-1).id);continue} if(g.pencere?.()){g.pencereSec?.(0);continue} const d=g.s.day; g.ilerle(); if(g.s.day===d){ if(!g.ozet().yasiyor)break; const p=g.sezonPencere?.(); if(p) g.sezonSec(0); else break;} } }
console.log(n,'kart',hata,'hata',sans,'şans', 'en yüksek puan ort',(P.reduce((a,x)=>a+Math.max(...x),0)/P.length).toFixed(1),'ort',(P.reduce((a,x)=>a+x.reduce((c,d)=>c+d)/x.length,0)/P.length).toFixed(1));
if(process.argv[3]) for(const k in T){console.log('\n'+T[k].ad+' | '+T[k].metin); T[k].secenek.forEach((s,i)=>console.log('  +'+T[k].puanlar[i],s))}
