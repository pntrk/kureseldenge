import type { AmbitionKind, PersonalityId } from '../types';
import { tx } from '../../i18n';

export interface AmbitionSpec {
  name: string;
  secret: boolean; // oyuncu öğrenene dek gizli
  summary: string;
}

export const AMBITIONS: Record<AmbitionKind, AmbitionSpec> = {
  dominate: { name: tx('Boyun eğdirmek'), secret: true, summary: tx('Zayıf komşusunu ilhak etmek ya da uydusu yapmak istiyor.') },
  contain: { name: tx('Çevrelemek'), secret: true, summary: tx('Rakibinin komşularını yanına çekip onu yalnız bırakmak istiyor.') },
  shelter: { name: tx('Korunmak'), secret: false, summary: tx('Güçlü komşusundan çekiniyor, bir koruyucu arıyor.') },
  surpass: { name: tx('Öne geçmek'), secret: false, summary: tx('Ekonomide bir üst sıradaki ülkeyi geçmek istiyor.') },
  selfRely: { name: tx('Kendine yetmek'), secret: false, summary: tx('Arasının soğuk olduğu satıcıya bağımlılığını kırmak istiyor.') },
  circle: { name: tx('Dost çemberi'), secret: false, summary: tx('Bölgesinde yeni anlaşma ortakları arıyor.') },
};
export const AMBITION_KINDS = Object.keys(AMBITIONS) as AmbitionKind[];

/** Tutumun hedef seçimindeki ağırlığı; yazmayan 1'dir. */
export const AMBITION_BIAS: Record<PersonalityId, Partial<Record<AmbitionKind, number>>> = {
  balanced: {},
  expansionist: { dominate: 1.7, contain: 1.2, circle: 0.7 },
  pacifist: { dominate: 0, contain: 0.6, shelter: 1.2, circle: 1.6 },
  mercantile: { dominate: 0.6, surpass: 1.6, selfRely: 1.3, circle: 1.2 },
};

export const AMBITION_DAYS = 1825; // bu sürede bitmeyen hedef bırakılır
export const REST_DAYS = 120; // biten ya da bırakılan hedeften sonra hedefsiz geçen süre
export const CONTAIN_GAIN = 2; // rakibin yanına çekilecek komşu sayısı
export const CIRCLE_GAIN = 3; // bölgede bulunacak yeni ortak sayısı
export const SELF_RELY_NEED = 0.2; // soğuk satıcıdan gelen ihtiyaç buna inince yeter
export const REWARD = 4; // ulaşan ülkenin istikrar ve destek kazancı
export const GRUDGE = -8; // geçilen ya da çevrelenen ülkenin kırgınlığı
export const GRATITUDE = 15; // oyuncunun desteğiyle hedefine ulaşan ülkenin ilişkisi
export const EXPOSED_DAYS = 365; // ifşanın savaşı zorlaştırdığı süre
