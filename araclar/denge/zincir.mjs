// node zincir.mjs <ülke> <tohum> <adım>: savaşanlarda hazırlık, parça eksiği, yardım; teknoloji alımı
const M=await import('./motor/motor.mjs');const [,,ben,t,n]=process.argv;const g=M.dunyaKur(ben,+t);
const kap=()=>{let n=0;while(n++<30){if(g.karar())g.kararVer(1);else if(g.cagri())g.cagriYanit('condemn');else if(g.sezonPencere()){const p=g.sezonPencere();g.sezonSec(p.secenek.map((x,i)=>[x,i]).filter(([x])=>!x.engel).at(-1)[1]);}else break;}};
let gun=0,yar=0,haz=[];const tek=new Set();
for(let i=0;i<+n;i++){kap();g.ilerle();const s=g.s;for(const k in s.cooldowns)if(k.startsWith('tech:'))tek.add(k+s.cooldowns[k]);if(i%24)continue;for(const k in s.wars){const w=s.wars[k];if(w.allyOf)continue;for(const [id,sd] of [[w.attacker,'a'],[w.defender,'d']]){const c=s.countries[id];if(!c)continue;gun++;yar+=Object.values(w.aid?.[sd]??{}).filter(u=>u>s.day).length;const r=Object.values(c.readiness??{});haz.push(r.length?Math.min(...r):1);}}}
haz.sort((a,b)=>a-b);const q=p=>haz[Math.floor(p*haz.length)]?.toFixed(2);console.log(ben,'ülke-gün',gun,'hazırlık %5,10,25,50',q(.05),q(.1),q(.25),q(.5),'yardımcı ort',(yar/gun).toFixed(2),'teknoloji alımı',tek.size);
