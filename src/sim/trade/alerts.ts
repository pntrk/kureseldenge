import { zaman } from '../clock';
import { logForPlayer } from '../log';
import type { GameState, GoodId } from '../types';
import { closedOnWay, cutCause, type CutCause } from './cuts';
import { cutGrowth } from './effects';
import { needCut, shortage, stockDays } from './flow';
import { ALERT_DAYS, ALERT_NEED, GOOD_IDS, GOODS, NOTABLE_NEED, STRAIT_NAMES } from './goods';
import { dependency } from './network';
import { num, tx } from '../../i18n';

const REASONS: Record<CutCause, (name: string) => string> = {
  war: (name) => tx`${name} ile savaş yüzünden`,
  sanction: (name) => tx`${name} ile aradaki yaptırım yüzünden`,
  restriction: (name) => tx`${name} satışını kısıtladığı için`,
  strait: (name) => tx`${name} yolundaki geçit kapandığı için`,
  blockade: () => tx('abluka yüzünden'),
  route: (name) => tx`${name} yolu kapandığı için`,
};

function reasonText(state: GameState, seller: string, buyer: string, good: GoodId): string {
  const cause = cutCause(state, seller, buyer, good) ?? 'route';
  const strait = cause === 'strait' ? closedOnWay(state, seller, buyer) : null;
  return strait ? tx`${STRAIT_NAMES[strait]} kapandığı için` : REASONS[cause](state.countries[seller]?.name ?? seller);
}

const pct = (ratio: number) => tx`%${num((ratio * 100), { maximumFractionDigits: ratio < 0.0995 ? 1 : 0 })}`;

/** Uyarının günlük kaydının başı; bildirimler kaydı bununla bulur. Anahtar: `cut:<mal>:<satıcı>` ya da `stock:<mal>`. */
export function alertPrefix(key: string): string {
  const [kind, good] = key.split(':') as ['cut' | 'stock', GoodId];
  return `${GOODS[good].label} ${kind === 'cut' ? tx('kesintisi') : tx('stoğu tükendi')}: `;
}

function stockText(days: number): string {
  if (days <= 0) return tx('Stok yok.');
  return days > 999 ? tx('Stok uzun süre yeter.') : tx`Stok yaklaşık ${zaman(Math.round(days))} yeter.`;
}

function impactText(state: GameState, id: string, good: GoodId): string {
  if (good === 'food') return tx('halk desteği ve istikrar geriliyor');
  if (good === 'chips') return tx('Ar-Ge ve ileri nesil silah üretimi yavaşlıyor');
  return tx`büyüme yılda −${pct(-cutGrowth(state, id, good))}${good === 'energy' ? tx(', cephe yakıtı azalıyor') : tx(', işsizlik artıyor')}`;
}

/** Günlük ticaret adımından sonra oyuncunun yeni kesilen ya da stoku biten malları için günlük kaydı ve uyarı yazar. */
export function noteTradeAlerts(before: GameState, after: GameState): GameState {
  const id = after.playerId;
  if (!id || !after.trade || before.trade?.supply === after.trade.supply) return after;
  const was = before.trade?.supply[id];
  const now = after.trade.supply[id];
  if (!was || !now || was === now) return after;

  const { day } = after;
  const raised: Record<string, { day: number; shown: number }> = {};
  let next = after;
  const raise = (key: string, text: string) => {
    const shown = after.trade!.alerts[key]?.shown;
    raised[key] = { day, shown: shown !== undefined && day - shown <= ALERT_DAYS ? shown : day };
    next = logForPlayer(next, [id], alertPrefix(key) + text);
  };
  for (const good of GOOD_IDS) {
    const g = now[good];
    if (g === was[good] || g.cut <= 0) continue;
    const fresh = g.blocked.filter((x) => !was[good].blocked.includes(x)).sort((a, b) => g.shares[b] - g.shares[a] || (a < b ? -1 : 1));
    const need = dependency(after, id, good) * fresh.reduce((sum, x) => sum + g.shares[x], 0);
    // Küçük kesintiler ayrı günlerde birikebilir: toplam eşiği ilk aşan da uyarır
    const total = needCut(after, id, good);
    if (need > ALERT_NEED || (need > 0 && total > ALERT_NEED && needCut(before, id, good) <= ALERT_NEED)) {
      const [top] = fresh;
      const why = reasonText(after, top, id, good);
      const more = fresh.length > 1 ? tx` (${fresh.length - 1} satıcı daha)` : '';
      raise(`cut:${good}:${top}`, tx`${why}${more} ihtiyacının ${pct(need)} kadarı kesildi${total - need >= NOTABLE_NEED ? tx`; toplam kesinti ${pct(total)}` : ''}. ${stockText(stockDays(g) ?? 0)}`);
    }
    if (was[good].stock > 0 && g.stock <= 0) {
      raise(`stock:${good}`, tx`ihtiyacının ${pct(shortage(after, id, good))} kadarı karşılanamıyor; ${impactText(after, id, good)}.`);
    }
  }
  if (next === after) return after;
  return { ...next, trade: { ...next.trade!, alerts: { ...next.trade!.alerts, ...raised } } };
}
