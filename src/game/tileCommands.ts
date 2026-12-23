import { AMBITIONS } from '../sim/ambition/catalog';
import { backAmbition, exposeAmbition, learnAmbition } from '../sim/ambition/player';
import { evaluateInviteToBloc, evaluateTechTransfer, evaluateUltimatum, guaranteeIndependence, inviteToBloc, recallEnvoy, requestTechTransfer, revokeGuarantee, sendDiplomaticNote, sendEnvoy, sendUltimatum } from '../sim/diplomacy/actions';
import { ARMS_PACKAGES, buyArms, buyLicense, evaluateArmsBuy, evaluateArmsExport, evaluateLicense, exportArms, type TradableUnit } from '../sim/diplomacy/arms';
import { cancelTreaty, evaluateProposal, imposeSanction, liftSanction, proposeTreaty, sendAid, TREATY_SPECS, type ProposalResult } from '../sim/diplomacy/treaties';
import { canDeclareWar, declareWar } from '../sim/military/war';
import { askLoan, lend, openVenture } from '../sim/finance/moves';
import { strikeBlock, strikeSite } from '../sim/nuclear/program';
import { blockadeBlock, setBlockade } from '../sim/trade/straits';
import { modelDef } from '../sim/military/models';
import type { GameState, ModelId } from '../sim/types';
import { lockReason } from './shortReason';
import { aidAmount, type StateTileCommand } from './tiles';

export interface CommandResult {
  state: GameState;
  ok: boolean;
  message: string;
}

/** Karonun işini yapar. Yapılamıyor ya da karşı taraf reddedecekse durum aynı nesne kalır: sermaye boşa harcanmaz. */
export function runTile(state: GameState, c: StateTileCommand): CommandResult {
  const me = state.playerId;
  const { target } = c;
  const refuse = (message: string): CommandResult => ({ state, ok: false, message });
  if (!me || !state.countries[me] || !state.countries[target]) return refuse('Ülke yok');
  const name = state.countries[target].name;
  /** Kurala uymayan komutta simülasyon durumu olduğu gibi döndürür. */
  const done = (next: GameState, message: string): CommandResult => (next === state ? refuse('Şimdi yapılamaz') : { state: next, ok: true, message });
  const judged = (ev: ProposalResult, run: () => GameState, message: string): CommandResult => {
    if (ev.accepted) return done(run(), message);
    return refuse(ev.blocked || ev.reasons.every((r) => r.amount === 0) ? lockReason(ev) : `${name} kabul etmez`);
  };

  const arms = (x: { unit: TradableUnit; model?: ModelId }) => {
    const def = x.model ? modelDef(x.model, state.customModels) : undefined;
    return def && !def.generic ? `${ARMS_PACKAGES[x.unit].count} ${def.name}` : ARMS_PACKAGES[x.unit].label;
  };

  switch (c.kind) {
    case 'treaty':
      return judged(evaluateProposal(state, me, target, c.type), () => proposeTreaty(state, me, target, c.type).state, `${name} ile ${TREATY_SPECS[c.type].name} imzalandı`);
    case 'cancelTreaty':
      return done(cancelTreaty(state, me, target, c.type), `${name} ile ${TREATY_SPECS[c.type].name} bitti`);
    case 'envoy': {
      const sent = sendEnvoy(state, me, target, c.mission);
      return sent.ok ? done(sent.state, `${sent.message}: ${name}`) : refuse(sent.message);
    }
    case 'recallEnvoy':
      return done(recallEnvoy(state, me, target), `Elçi geri çağrıldı: ${name}`);
    case 'guarantee':
      return done(guaranteeIndependence(state, me, target), `${name} garanti altında`);
    case 'revokeGuarantee':
      return done(revokeGuarantee(state, me, target), `${name} garantisi kaldırıldı`);
    case 'sanction':
      return done(imposeSanction(state, me, target), `${name} yaptırım altında`);
    case 'liftSanction':
      return done(liftSanction(state, me, target), `${name} yaptırımı kaldırıldı`);
    case 'aid':
      return done(sendAid(state, me, target, aidAmount(state)), `${name} ülkesine yardım gönderildi`);
    case 'lend':
      return done(lend(state, target), `${name} ülkesine kredi verildi`);
    case 'askLoan':
      return done(askLoan(state, target), `${name} kredi verdi`);
    case 'venture':
      return done(openVenture(state, target), `${name} ile ortak tesis kuruldu`);
    case 'techTransfer': {
      const ev = evaluateTechTransfer(state, me, target);
      return judged(ev, () => requestTechTransfer(state, me, target).state, `Teknoloji alındı: ${ev.techName}`);
    }
    case 'note': {
      const sent = sendDiplomaticNote(state, me, target);
      return sent.ok ? done(sent.state, sent.message) : refuse(sent.message);
    }
    case 'war': {
      const block = canDeclareWar(state, me, target);
      return block ? refuse(block) : done(declareWar(state, me, target), `${name} ülkesine savaş ilan edildi`);
    }
    case 'blockade': {
      const block = blockadeBlock(state, me, target);
      return block ? refuse(block) : done(setBlockade(state, me, target, true), `${name} kıyıları abluka altında`);
    }
    case 'liftBlockade':
      return done(setBlockade(state, me, target, false), `${name} ablukası kaldırıldı`);
    case 'probe': {
      const learned = learnAmbition(state, target);
      const a = learned.ambitions?.active[target];
      return done(learned, a ? `${name} ülkesinin niyeti: ${AMBITIONS[a.kind].name}${a.target ? ` (${state.countries[a.target].name})` : ''}` : '');
    }
    case 'expose':
      return done(exposeAmbition(state, target), `${name} ülkesinin gizli niyeti ifşa edildi`);
    case 'back':
      return done(backAmbition(state, target), `${name} hedefinde destekleniyor`);
    case 'strikeSite': {
      const block = strikeBlock(state, me, target);
      return block ? refuse(block) : done(strikeSite(state, me, target), `${name} nükleer tesisi vuruldu`);
    }
    case 'buyArms':
      return judged(evaluateArmsBuy(state, me, target, c.unit, c.model), () => buyArms(state, me, target, c.unit, c.model).state, `Alındı: ${arms(c)}`);
    case 'sellArms':
      return judged(evaluateArmsExport(state, me, target, c.unit, c.model), () => exportArms(state, me, target, c.unit, c.model).state, `Satıldı: ${arms(c)}`);
    case 'license':
      return judged(evaluateLicense(state, me, target, c.model), () => buyLicense(state, me, target, c.model).state, `${modelDef(c.model, state.customModels)?.name} üretim lisansı alındı`);
    case 'inviteBloc':
      return judged(evaluateInviteToBloc(state, me, target, c.blocId), () => inviteToBloc(state, me, target, c.blocId).state, `${name} bloğa katıldı`);
    case 'ultimatum':
      return judged(evaluateUltimatum(state, me, target, c.demand), () => sendUltimatum(state, me, target, c.demand).state, `${name} ültimatoma boyun eğdi`);
  }
}
