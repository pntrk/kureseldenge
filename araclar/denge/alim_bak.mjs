const M=await import('./motor/motor.mjs');const g=M.dunyaKur('TUR',1);
for(const id of ['USA','DEU','RUS','AZE','GRC']){const d=(g.ulke??g.ulkeBilgi??g.bak)(id).destek;if(!d){console.log(id,'yok',Object.keys(g).filter(k=>/dest|silah/i.test(k)));continue;}
for(const x of d.alim)console.log(id,x.tip,x.alt,'|',x.engel);for(const x of d.lisans)console.log(id,'lisans',x.ad,x.karsilik,'|',x.engel);for(const x of d.satilik)console.log(id,'tek',x.ad,x.karsilik,'|',x.engel);}
