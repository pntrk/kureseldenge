import { getRelation, hasTreaty } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { ELECTION_WIN } from '../sim/politics';
import { warsOf } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { canStartResearch } from '../sim/tech/engine';
import type { GameState } from '../sim/types';
import { victoryProgress } from '../sim/victory';

export type AdviceSeverity = 'critical' | 'warning' | 'opportunity' | 'info';
export type AdviceTab = 'economy' | 'diplomacy' | 'military' | 'tech';
export type AdviceAction = { kind: 'tab'; tab: AdviceTab } | { kind: 'country'; id: string } | { kind: 'goals' };

export interface Advice {
  id: string; // kart kimliği: aynı kimlik kümesinde kart yeniden kurulmaz
  severity: AdviceSeverity;
  title: string;
  text: string;
  action: AdviceAction;
}

const ORDER: Record<AdviceSeverity, number> = { critical: 0, warning: 1, opportunity: 2, info: 3 };
const LOSING_RATIO = 1.5;
const UNREST = 35;
const DEBT_LIMIT = 0.9;
const HOSTILE = -50;
const ELECTION_DAYS = 90;
const LOW_SUPPORT = 45;
const FRIENDLY = 40;
const VICTORY_NEAR = 0.75;

const num = (x: number) => Math.round(x).toLocaleString('tr-TR');
const ratioText = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

/** Oyuncunun durumundan, önem sırasıyla en fazla `max` öneri çıkarır (saf; durumu değiştirmez). */
export function adviseFor(state: GameState, max = 3): Advice[] {
  const player = state.playerId;
  const me = player ? state.countries[player] : undefined;
  if (!player || !me) return [];
  const out: Advice[] = [];
  const myStrength = strength(me, state.customModels);

  // Kritik: kaybedilen savaş
  const enemies = [...new Set(warsOf(state, player).map((w) => (w.attacker === player ? w.defender : w.attacker)))].filter((id) => state.countries[id]);
  if (enemies.length > 0) {
    const enemyStrength = enemies.reduce((s, id) => s + strength(state.countries[id], state.customModels), 0);
    const ratio = enemyStrength / Math.max(myStrength, 1);
    if (ratio >= LOSING_RATIO) {
      out.push({
        id: 'war-losing',
        severity: 'critical',
        title: 'Savaş aleyhine dönüyor',
        text: `Düşmanlarının toplam gücü seninkinin ${ratioText(ratio)} katı. Asker topla, müttefik ara ya da barış iste.`,
        action: { kind: 'tab', tab: 'military' },
      });
    }
  }
  // Kritik: istikrar
  if (me.stability < UNREST) {
    out.push({
      id: 'stability',
      severity: 'critical',
      title: 'İstikrar çöküyor',
      text: `İstikrar ${num(me.stability)}. Vergi ve harcama dengesini gözden geçir; uzun süre böyle kalırsa iktidar sarsılır.`,
      action: { kind: 'tab', tab: 'economy' },
    });
  }
  // Uyarı: borç
  const debtShare = me.gdp > 0 ? me.debt / me.gdp : 0;
  if (debtShare > DEBT_LIMIT || (me.treasury <= 0 && me.debt > 0)) {
    out.push({
      id: 'debt',
      severity: 'warning',
      title: debtShare > DEBT_LIMIT ? 'Borç yükü ağır' : 'Hazine boş',
      text:
        debtShare > DEBT_LIMIT
          ? `Kamu borcu GSYİH'nın %${num(debtShare * 100)}'i. Faiz yükü büyümeyi yiyor.`
          : 'Açıklar borçla kapanıyor. Harcamaları kıs ya da vergiyi artır.',
      action: { kind: 'tab', tab: 'economy' },
    });
  }
  // Uyarı: düşman ve güçlü komşu (en güçlüsü)
  let rival: { id: string; power: number; rel: number } | null = null;
  for (const n of state.neighbors[player] ?? []) {
    const c = state.countries[n];
    if (!c || enemies.includes(n)) continue;
    const rel = getRelation(state, player, n);
    const power = strength(c, state.customModels);
    if (rel <= HOSTILE && power > myStrength && (!rival || power > rival.power)) rival = { id: n, power, rel };
  }
  if (rival) {
    out.push({
      id: `threat-${rival.id}`,
      severity: 'warning',
      title: 'Tehlikeli komşu',
      text: `${state.countries[rival.id].name} sana düşman (ilişki ${num(rival.rel)}) ve senden güçlü. Sınırı tahkim et ya da ilişkiyi yumuşat.`,
      action: { kind: 'country', id: rival.id },
    });
  }
  // Uyarı: seçim
  if (me.nextElection !== null && me.nextElection >= state.day && me.nextElection - state.day <= ELECTION_DAYS && me.support < LOW_SUPPORT) {
    out.push({
      id: 'election',
      severity: 'warning',
      title: 'Seçim yaklaşıyor',
      text: `Seçime ${num(me.nextElection - state.day)} gün var, halk desteği ${num(me.support)}. Kazanmak için en az ${me.regime === 'democracy' ? ELECTION_WIN.democracy : ELECTION_WIN.hybrid} gerekiyor.`,
      action: { kind: 'tab', tab: 'economy' },
    });
  }
  // Fırsat: bekleyen teklifler
  const pending = state.incomingProposals?.length ?? 0;
  if (pending > 0) {
    out.push({
      id: 'proposals',
      severity: 'opportunity',
      title: 'Bekleyen teklifler',
      text: `${pending} diplomatik teklif yanıtını bekliyor.`,
      action: { kind: 'tab', tab: 'diplomacy' },
    });
  }
  // Fırsat: boş Ar-Ge yuvası
  if (TECH_IDS.some((t) => canStartResearch(me, t) === null)) {
    out.push({
      id: 'research',
      severity: 'opportunity',
      title: 'Boş Ar-Ge yuvası',
      text: 'Araştırma yuvan boşta. Yeni bir teknoloji başlat.',
      action: { kind: 'tab', tab: 'tech' },
    });
  }
  // Fırsat: dost ama ticaret anlaşması olmayan en büyük ekonomi
  let partner: { id: string; gdp: number; rel: number } | null = null;
  for (const id in state.countries) {
    if (id === player || enemies.includes(id)) continue;
    const rel = getRelation(state, player, id);
    if (rel < FRIENDLY || hasTreaty(state, player, id, 'trade')) continue;
    const gdp = state.countries[id].gdp;
    if (!partner || gdp > partner.gdp) partner = { id, gdp, rel };
  }
  if (partner) {
    out.push({
      id: `trade-${partner.id}`,
      severity: 'opportunity',
      title: 'Ticaret fırsatı',
      text: `${state.countries[partner.id].name} ile ilişkin iyi (${num(partner.rel)}) ama ticaret anlaşman yok.`,
      action: { kind: 'country', id: partner.id },
    });
  }
  // Bilgi: zafere yakın yol
  if (!state.victory?.achieved) {
    const near = victoryProgress(state)
      .filter((p) => p.progress >= VICTORY_NEAR && p.progress < 1)
      .sort((a, b) => b.progress - a.progress)[0];
    if (near) {
      out.push({
        id: `victory-${near.path}`,
        severity: 'info',
        title: `${near.name} yakın`,
        text: `İlerleme %${num(near.progress * 100)}. ${near.detail}`,
        action: { kind: 'goals' },
      });
    }
  }
  return out
    .map((a, i) => ({ a, i }))
    .sort((x, y) => ORDER[x.a.severity] - ORDER[y.a.severity] || x.i - y.i)
    .slice(0, max)
    .map((x) => x.a);
}
