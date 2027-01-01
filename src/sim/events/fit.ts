// Gündem sorusunun zamanı: ülkenin bugünkü hâline uymayan soru gelmez, derdine dokunan soru öne geçer. Nedeni oyuncuya yazılır.
import { getRelation } from '../diplomacy/relations';
import { bookOf } from '../finance/books';
import { warsOf } from '../military/war';
import { shortageOf } from '../trade/effects';
import type { EventKind, GameState } from '../types';
import { num, tx } from '../../i18n';

const POINT = 9e7;
const WARM = 10; // arası bundan iyi olan komşuyla sınır çatışması çıkmaz

export interface Fit { weight: number; why: string }

/** Sorunun ağırlık çarpanı (0 = şimdi sorulmaz) ve "neden şimdi". */
export function fitOf(state: GameState, id: string, kind: EventKind, other: string | null = null): Fit {
  const c = state.countries[id], yes = (weight: number, why = ''): Fit => ({ weight, why }), no = yes(0);
  if (!c) return no;
  const cash = Math.round(c.treasury / POINT), debt = Math.round(c.debt / POINT), stab = Math.round(c.stability), supp = Math.round(c.support);
  const share = c.debt / Math.max(1, c.gdp), wars = warsOf(state, id).length, calm = wars === 0 && stab >= 40;
  const cashWhy = tx`Kasanda ${num(cash)} hazine var.`, debtWhy = tx`Borcun ${num(debt)} hazine.`, stabWhy = tx`İstikrarın ${stab}.`, suppWhy = tx`Halk desteğin ${supp}.`;
  const warWhy = wars > 1 ? tx`${wars} cephede savaştasın.` : tx('Savaştasın.'), rel = other && state.countries[other] ? Math.round(getRelation(state, id, other)) : 0, relWhy = tx`İlişkiniz ${rel}.`;
  switch (kind) {
    case 'debtDeal': return yes(share >= 0.045 ? 4 : 0, `${debtWhy} ${cashWhy}`);
    case 'unity': return yes(stab < 35 ? 4 : 0, `${stabWhy} ${suppWhy}`);
    case 'crisis': return yes(share >= 0.015 && share < 0.045 ? 1.6 : 0, debtWhy);
    case 'govCrisis': return yes(stab >= 35 && (stab < 50 || supp < 45) ? 1.8 : 0, `${stabWhy} ${suppWhy}`);
    case 'protests': case 'scandal': return yes(supp < 50 ? 1.6 : 0.3, suppWhy);
    case 'factoryStrike': return yes(c.unemployment > 8 || supp < 50 ? 1.4 : 0.4, suppWhy);
    case 'officers': return yes(wars ? 2 : stab < 50 ? 1.5 : 0, wars ? warWhy : stabWhy);
    case 'warWeariness': return yes(3, `${warWhy} ${tx`Savaş yorgunluğun ${Math.round(c.warExhaustion ?? 0)}.`}`);
    case 'corridor': return yes(2, warWhy);
    case 'costOfLiving': { const b = bookOf(state, id), f = Math.round(shortageOf(state, id, 'food') * 100); return yes(2.5, f >= 12 ? tx`Gıda açığın %${f}.` : tx`Enflasyon %${Math.round(b?.inflation ?? 0)}.`); }
    case 'energyCrisis': return yes(2.5, tx`Dünya enerji fiyatı olağanın ${num(Math.round(state.energyPrice * 10) / 10)} katı.`);
    case 'border': case 'borderShow': return wars >= 2 || rel > WARM ? no : yes(1, other ? relWhy : '');
    case 'spyRing': case 'defector': return yes(stab >= 30 ? 1 : 0, other ? relWhy : '');
    case 'mediation': return yes(calm ? 1.3 : 0, tx('Sen barıştasın, onlar savaşta.'));
    case 'allyPlea': return calm && cash >= 25 ? yes(1.2, other ? needWhy(state, other) : '') : no;
    case 'worldFair': return yes(calm && stab >= 50 && cash >= 20 && share < 0.02 ? 1 : 0, `${cashWhy} ${stabWhy}`);
    case 'oreTender': case 'offshoreDrill': return yes(cash < 25 || share >= 0.02 ? 2 : 1, `${cashWhy} ${debt ? debtWhy : ''}`.trim());
    case 'armsExportBoom': return yes(1.2, tx`Dünyada ${Object.keys(state.wars).length} savaş sürüyor.`);
    case 'diplomaticSummit': case 'pipelineDeal': return yes(calm && rel > -40 ? 1.2 : 0, other ? relWhy : '');
    case 'electionPromises': return yes(1.5, suppWhy);
    case 'earthquake': case 'pandemic': return yes(stab < 25 ? 0 : 0.4);
    case 'drought': case 'refugees': return yes(stab < 25 ? 0.3 : 0.8);
    default: return yes(1);
  }
}

/** Yardım isteyen ülkenin gerçek derdi; derdi yoksa boş. */
export function needWhy(state: GameState, id: string): string {
  const c = state.countries[id];
  if (!c) return '';
  const w = warsOf(state, id)[0];
  if (w) { const e = w.attacker === id ? w.defender : w.attacker; return state.countries[e] ? tx`${state.countries[e].name} ile savaşta.` : ''; }
  if (c.stability < 40) return tx`İstikrarı ${Math.round(c.stability)}.`;
  return c.treasury < 8 * POINT ? tx`Kasasında ${Math.round(c.treasury / POINT)} hazine kaldı.` : '';
}
