// Envanter hattı: bir birliğin siparişten emekliliğe yolu. Ekranda yazan her sayı burada, motorun kendi kurallarıyla hesaplanır.
import { tx } from '../i18n';
import { retire, retireBlock, retireCount, scrapOf } from '../sim/military/armyBudget';
import { CLASS_NAMES, classesOf, classShare } from '../sim/military/arsenal';
import { graduate } from '../sim/military/elite';
import { strength } from '../sim/military/forces';
import { groupsOf } from '../sim/military/groups';
import { addToInventory, modelDef } from '../sim/military/models';
import { bestProducible, PART_NAMES } from '../sim/military/parts';
import { crewRoom } from '../sim/military/recruit';
import { crewed, crewLimit, manpowerTotal, vehiclesOf } from '../sim/military/units';
import { modernizeBlock, modernizeCost, MODERNIZE_DAYS, modernizeTechs, plainCount, readinessOf, readyTarget, REPAIR_DAYS, repairBlock, repairCost } from '../sim/military/upkeep';
import { UNIT_TYPES, type Country, type GameState, type ModelBranch, type UnitType } from '../sim/types';

interface Arac { temel: number; para: (n: number) => number; gider: (c: Country, y: Country) => number }
export const EMEKLI_ORAN = [10, 50, 100] as const;

export function hatGorunum(s: GameState, ben: string, { temel, para, gider }: Arac) {
  const c = s.countries[ben], cm = s.customModels, guc = (y: Country) => (strength(y, cm) / temel) * 100, g0 = guc(c), ek = (y: Country) => Math.round(guc(y) - g0);
  const yuzde = (bas: number, son: number) => Math.round(Math.max(0, Math.min(1, (s.day - bas) / Math.max(1, son - bas))) * 100);
  const siparis = s.recruitment.filter((r) => r.countryId === ben).map((r) => {
    const d = r.modelId ? modelDef(r.modelId, cm) : undefined, f = { ...c.forces, [r.unitType]: (c.forces[r.unitType] ?? 0) + r.count };
    const sonra = r.elite ? graduate(c, r.elite, r.count) : d ? addToInventory(c, d.id, r.count, cm) : { ...c, forces: f, troops: manpowerTotal(f) };
    return { kol: r.unitType, sinif: r.cls ?? classesOf(r.unitType)[0], ad: r.elite ? (r.elite === 'commando' ? tx('Komando') : tx('Özel kuvvet')) : r.cls ? CLASS_NAMES[r.cls] : d?.name ?? CLASS_NAMES[classesOf(r.unitType)[0]], model: d && !d.generic ? d.name : '', nesil: d?.generation ?? 0, adet: Math.round(r.count), kalan: Math.max(0, Math.ceil(r.arrives - s.day)), yuzde: yuzde(r.startedDay ?? s.day, r.arrives), guc: Math.max(0, ek(sonra)), ithal: r.source === 'import', egitim: !!r.elite, bekler: r.waiting ? PART_NAMES[r.waiting] : '' };
  }).sort((a, b) => a.kalan - b.kalan || b.adet - a.adet);
  const program = (c.programs ?? []).map((p) => ({ kol: p.branch as UnitType, ad: p.name, nesil: p.generation, guclendirme: p.kind === 'upgrade', yuzde: Math.round((p.progress / p.totalDays) * 100), kalan: Math.ceil(p.totalDays - p.progress), gunluk: para(p.dailyCost * 24), durdu: c.treasury < p.dailyCost }));
  const ordular = groupsOf(s, ben), kol = UNIT_TYPES.filter((u) => c.forces[u] >= 1).map((u) => { const ordu = Math.min(c.forces[u], ordular.reduce((n, g) => n + (g.forces[u] ?? 0), 0)); return { id: u, toplam: Math.round(c.forces[u]), ordu: Math.round(ordu), yedek: Math.round(c.forces[u]) - Math.round(ordu) }; });
  const emekli = (esya: string, adet: (n: number) => number) => EMEKLI_ORAN.map((oran) => { const n = retireCount(c, esya, oran / 100), y = retireBlock(s, ben, esya) ? null : retire(s, ben, esya, oran / 100).countries[ben]; return { oran, adet: Math.round(adet(n)), hurda: para(scrapOf(s, ben, esya, n)), guc: y ? Math.min(0, ek(y)) : 0, gider: y ? gider(c, y) : 0 }; });
  const model = Object.keys(c.inventory).filter((m) => c.inventory[m] >= 1 && modelDef(m, cm)).map((m) => {
    const d = modelDef(m, cm)!, adet = c.inventory[m], is = c.modernizing?.find((j) => j.model === m), on = c.repairing?.find((j) => j.model === m), yeni = Math.min(adet, c.modernized?.[m] ?? 0), duz = Math.max(0, adet - yeni), h = readyTarget(s, ben, m), uretilen = bestProducible(s, ben, d.branch as ModelBranch), ust = uretilen ? modelDef(uretilen, cm) : undefined, suren = is ? Math.min(duz, is.count) : 0;
    const hazir = readinessOf(c, m), eski = !!ust && ust.id !== m && ust.generation > d.generation + (yeni >= adet ? 0.5 : 0);
    return {
      id: m, ad: d.name, kol: d.branch as UnitType, sinif: classesOf(d.branch).slice().sort((a, b) => classShare(c, b) - classShare(c, a))[0], nesil: d.generation, adet: Math.round(adet), yeni: Math.round(yeni), suren: Math.round(suren), surenKalan: is ? Math.max(0, Math.ceil(is.until - s.day)) : 0, surenYuzde: is ? yuzde(is.until - MODERNIZE_DAYS, is.until) : 0, duz: Math.round(duz - suren),
      hazir: Math.round(hazir * 100), hedef: Math.round(h.target * 100), satici: h.seller ? s.countries[h.seller]?.name ?? '' : '', parca: h.part ? PART_NAMES[h.part] : '', kisik: !!h.lean,
      onarim: { kalan: on ? Math.max(0, Math.ceil(on.until - s.day)) : 0, yuzde: on ? yuzde(on.until - REPAIR_DAYS, on.until) : 0, bedel: para(repairCost(s, ben, m)), gun: REPAIR_DAYS, engel: repairBlock(s, ben, m) ?? '', guc: Math.max(0, ek({ ...c, readiness: { ...c.readiness, [m]: 1 } })) },
      yenile: { adet: Math.round(plainCount(c, m)), bedel: para(modernizeCost(s, ben, m)), gun: MODERNIZE_DAYS, engel: modernizeBlock(s, ben, m) ?? '', tek: modernizeTechs(s, ben, m)[0] ?? '', guc: Math.max(0, ek({ ...c, modernized: { ...c.modernized, [m]: adet } })) },
      emekli: emekli(m, (n) => n), emekliEngel: retireBlock(s, ben, m) ?? '', eski, yerine: eski ? ust!.name : '', uretilen: uretilen === m,
    };
  }).sort((a, b) => UNIT_TYPES.indexOf(a.kol) - UNIT_TYPES.indexOf(b.kol) || b.nesil - a.nesil || b.adet - a.adet);
  // Üretime açılmış ama henüz hiç alınmamış yeni model
  const hazirModel = UNIT_TYPES.filter((u) => u !== 'infantry' && (u !== 'navy' || c.coastal)).flatMap((u) => { const id = bestProducible(s, ben, u as ModelBranch), d = id ? modelDef(id, cm) : undefined; return d && !d.generic && (c.inventory[d.id] ?? 0) < 1 && !s.recruitment.some((r) => r.countryId === ben && r.modelId === d.id) ? [{ kol: u, ad: d.name, nesil: d.generation }] : []; });
  // Mürettebat: araçların toplamı piyadenin onda birini geçemez
  const arac = Math.round(vehiclesOf(c.forces)), sinir = Math.floor(crewLimit(c.forces)), yoldaArac = Math.round(s.recruitment.reduce((n, r) => (r.countryId === ben && r.unitType !== 'infantry' ? n + r.count : n), 0));
  const murettebat = { arac, sinir, yolda: yoldaArac, bos: crewRoom(s, ben), issiz: Math.round(arac * (1 - crewed(c.forces))) };
  return { siparis, murettebat, program, kol, model, hazirModel, piyade: { adet: Math.round(c.forces.infantry), emekli: emekli('infantry', (n) => n), engel: retireBlock(s, ben, 'infantry') ?? '' }, savas: Object.values(s.wars).some((w) => w.attacker === ben || w.defender === ben) };
}
export type Hat = ReturnType<typeof hatGorunum>;
