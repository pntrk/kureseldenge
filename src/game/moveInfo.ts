import { TREATY_SPECS } from '../sim/diplomacy/treaties';
import type { GameState } from '../sim/types';
import type { StateCommand } from './actionCards';
import type { IconId } from './indicators';
import type { MoveInfo } from './journal';
import { TREATY_TILES, type StateTileCommand } from './tiles';

type Face = [IconId, string];

const FACES: Record<Exclude<StateTileCommand['kind'], 'treaty' | 'cancelTreaty' | 'envoy'>, Face> = {
  recallEnvoy: ['envoy', 'Elçi geri çağrıldı'],
  guarantee: ['guarantee', 'Garanti'],
  revokeGuarantee: ['guarantee', 'Garanti kaldırıldı'],
  sanction: ['sanction', 'Yaptırım'],
  liftSanction: ['sanction', 'Yaptırım kaldırıldı'],
  aid: ['aid', 'Mali yardım'],
  lend: ['credit', 'Kredi verildi'],
  askLoan: ['credit', 'Kredi alındı'],
  venture: ['industry', 'Ortak tesis'],
  techTransfer: ['tech', 'Teknoloji transferi'],
  note: ['note', 'Nota'],
  war: ['war', 'Savaş ilanı'],
  blockade: ['blockade', 'Abluka'],
  liftBlockade: ['blockade', 'Abluka kaldırıldı'],
  probe: ['intel', 'Niyet öğrenildi'],
  expose: ['news', 'İfşa'],
  back: ['goal', 'Hedefine destek'],
  strikeSite: ['nuclear', 'Tesis baskını'],
  buyArms: ['arms', 'Silah alımı'],
  sellArms: ['arms', 'Silah satışı'],
  license: ['forge', 'Üretim lisansı'],
  inviteBloc: ['bloc', 'Blok daveti'],
  ultimatum: ['ultimatum', 'Ültimatom'],
};

/** Ülkeye yönelik komutun defterdeki adı. */
export function tileMove(c: StateTileCommand): MoveInfo {
  const { target } = c;
  if (c.kind === 'treaty' || c.kind === 'cancelTreaty') {
    const { icon } = TREATY_TILES[c.type];
    const { name } = TREATY_SPECS[c.type];
    return { key: `${c.kind}-${c.type}`, icon, label: c.kind === 'treaty' ? name : `${name} bitirildi`, target };
  }
  if (c.kind === 'envoy') return { key: `envoy-${c.mission}`, icon: c.mission === 'improve' ? 'envoy' : 'pressure', label: c.mission === 'improve' ? 'Elçi' : 'Baskı elçisi', target };
  const [icon, label] = FACES[c.kind];
  return { key: c.kind, icon, label, target };
}

/** Öneri kartındaki komutun defterdeki adı; araştırma ve niyet öğrenmek deftere yazılmaz. */
export function cardMove(state: GameState, c: StateCommand): MoveInfo | null {
  switch (c.kind) {
    case 'propose':
      return tileMove({ kind: 'treaty', target: c.id, type: 'trade' });
    case 'envoy':
      return tileMove({ kind: 'envoy', target: c.id, mission: 'improve' });
    case 'liftSanction':
      return tileMove({ kind: 'liftSanction', target: c.id });
    case 'acceptOffers': {
      const offers = state.incomingProposals.filter((p) => c.ids.includes(p.id));
      return { key: `offers-${state.day}`, icon: 'offer', label: offers.length === 1 ? 'Teklif kabul edildi' : 'Teklifler kabul edildi', ...(offers.length === 1 ? { target: offers[0].from } : {}) };
    }
    default:
      return null;
  }
}
