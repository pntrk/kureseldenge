import type { TradableUnit } from '../sim/diplomacy/arms';
import type { EnvoyMission, Reason, TreatyType, UltimatumDemand } from '../sim/types';
import type { Chip, IconId } from './indicators';

/** Durumu değiştiren karo komutları. */
export type StateTileCommand =
  | { kind: 'treaty' | 'cancelTreaty'; target: string; type: TreatyType }
  | { kind: 'envoy'; target: string; mission: EnvoyMission }
  | { kind: 'recallEnvoy' | 'guarantee' | 'revokeGuarantee' | 'sanction' | 'liftSanction' | 'aid' | 'techTransfer' | 'note' | 'war' | 'blockade' | 'liftBlockade'; target: string }
  | { kind: 'buyArms' | 'sellArms'; target: string; unit: TradableUnit }
  | { kind: 'inviteBloc'; target: string; blocId: string }
  | { kind: 'ultimatum'; target: string; demand: UltimatumDemand };
/** `peaceTable` ve `warRoom` yalnız pencere açar. */
export type TileCommand = StateTileCommand | { kind: 'peaceTable' | 'warRoom'; target: string };

/** Hazır, karşı taraf reddeder, engel var, zaten yapılmış, yalnız bilgi. */
export type TileState = 'ready' | 'refused' | 'locked' | 'active' | 'info';

/** Bir ülkeyle yapılabilecek tek iş. Reddedilen, kilitli ve bilgi karosuna basmak komut vermez, nedenleri açar. */
export interface Tile {
  id: string;
  icon: IconId;
  label: string;
  cost: Chip | null;
  effects: Chip[];
  state: TileState;
  note: string; // karoya sığan kısa neden ya da bilgi
  reasons: Reason[];
  hint: string; // tam cümle: ipucu ve nedenler görünümü
  command: TileCommand | null;
  confirm: boolean; // önce kazanç–kayıp özeti açılır
}
