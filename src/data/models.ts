import type { ModelBranch, ModelDef, ModelId, TechId, TraitId } from '../sim/types';
import { tx } from '../i18n';

const ADV: Record<ModelBranch, TechId> = {
  armor: 'mil_armor',
  air: 'mil_air',
  navy: 'mil_air',
  drones: 'mil_hypersonic',
};

type Row = [id: string, name: string, origins: string, gen: 1 | 2 | 3 | 4, traits?: TraitId[], opts?: 'adv' | 'noexport' | 'both'];

function build(branch: ModelBranch, rows: Row[]): ModelDef[] {
  return rows.map(([id, name, origins, generation, traits = [], opt]) => ({
    id,
    name,
    branch,
    generation,
    origins: origins.split('/'),
    traits,
    requires: opt === 'adv' || opt === 'both' ? ADV[branch] : null,
    exportable: !(opt === 'noexport' || opt === 'both'),
  }));
}

const armor = build('armor', [
  ['m60', 'M60', 'USA', 1],
  ['m1a2-abrams', 'M1A2 Abrams', 'USA', 3, ['armored']],
  ['m1e3', 'M1E3', 'USA', 4, ['mobile'], 'adv'],
  ['leopard-1', tx('Leopard 1'), 'DEU', 1],
  ['leopard-2a4', tx('Leopard 2A4'), 'DEU', 2],
  ['leopard-2a7', tx('Leopard 2A7'), 'DEU', 3, ['armored', 'mobile']],
  ['kf51-panther', 'KF51 Panther', 'DEU', 4, ['antiArmor'], 'adv'],
  ['t-72b3', 'T-72B3', 'RUS', 2, ['cheap']],
  ['t-90m', 'T-90M', 'RUS', 3, ['cheap']],
  ['t-14-armata', 'T-14 Armata', 'RUS', 4, ['armored'], 'adv'],
  ['m60t', 'M60T', 'TUR', 2, ['defensive']],
  ['altay', tx('Altay'), 'TUR', 3, ['armored', 'defensive']],
  ['type-96', tx('Type 96'), 'CHN', 2, ['cheap']],
  ['type-99a', tx('Type 99A'), 'CHN', 3],
  ['k2-kara-panter', tx('K2 Kara Panter'), 'KOR', 3, ['mobile']],
  ['leclerc', tx('Leclerc'), 'FRA', 3, ['mobile']],
  ['challenger-3', tx('Challenger 3'), 'GBR', 3, ['armored']],
  ['merkava-mk4', tx('Merkava Mk4'), 'ISR', 3, ['armored', 'defensive']],
  ['type-10', tx('Type 10'), 'JPN', 3, ['mobile']],
  ['arjun-mk1a', tx('Arjun Mk1A'), 'IND', 3, ['defensive']],
  ['al-khalid', tx('Al-Khalid'), 'PAK', 2],
  ['karrar', tx('Karrar'), 'IRN', 2],
  ['t-84-oplot', 'T-84 Oplot', 'UKR', 3, ['cheap']],
]);

const air = build('air', [
  ['f-5', 'F-5', 'USA', 1],
  ['f-4e', 'F-4E', 'USA', 1],
  ['f-16-b70', 'F-16 Block 70', 'USA', 2, ['mobile']],
  ['f-15ex', 'F-15EX', 'USA', 3],
  ['f-35', 'F-35', 'USA', 4, ['stealth']],
  ['f-22', 'F-22', 'USA', 4, ['stealth'], 'noexport'],
  ['mig-21', 'MiG-21', 'RUS', 1, ['cheap']],
  ['mig-29', 'MiG-29', 'RUS', 2],
  ['su-35', tx('Su-35'), 'RUS', 3, ['mobile']],
  ['su-57', tx('Su-57'), 'RUS', 4, ['stealth']],
  ['j-10c', 'J-10C', 'CHN', 3, ['cheap']],
  ['j-20', 'J-20', 'CHN', 4, ['stealth'], 'noexport'],
  ['kaan', 'KAAN', 'TUR', 4, ['stealth'], 'adv'],
  ['mirage-2000', tx('Mirage 2000'), 'FRA', 2],
  ['rafale', tx('Rafale'), 'FRA', 3, ['antiShip']],
  ['eurofighter', tx('Eurofighter'), 'DEU/GBR/ITA/ESP', 3],
  ['gripen-e', tx('Gripen E'), 'SWE', 3, ['cheap', 'mobile']],
  ['kf-21', 'KF-21', 'KOR', 3],
  ['jf-17', 'JF-17', 'PAK/CHN', 2, ['cheap']],
  ['tejas', tx('Tejas'), 'IND', 2, ['cheap']],
]);

const navy = build('navy', [
  ['arleigh-burke', tx('Arleigh Burke'), 'USA', 3, ['antiAir']],
  ['virginia', tx('Virginia sınıfı denizaltı'), 'USA', 4, ['antiShip', 'stealth']],
  ['ford', tx('Ford sınıfı uçak gemisi'), 'USA', 4, ['carrier'], 'noexport'],
  ['type-052d', tx('Type 052D'), 'CHN', 3, ['antiAir']],
  ['type-055', tx('Type 055'), 'CHN', 4, ['antiAir', 'antiShip']],
  ['fujian', tx('Fujian'), 'CHN', 4, ['carrier'], 'noexport'],
  ['kilo', tx('Kilo sınıfı denizaltı'), 'RUS', 2, ['antiShip', 'cheap']],
  ['admiral-gorshkov', tx('Admiral Gorshkov'), 'RUS', 3, ['antiShip']],
  ['ada-sinifi', tx('Ada sınıfı korvet'), 'TUR', 2, ['cheap']],
  ['istif-sinifi', tx('İstif sınıfı fırkateyn'), 'TUR', 3, ['antiShip']],
  ['tcg-anadolu', 'TCG Anadolu', 'TUR', 3, ['carrier']],
  ['meko-a200', 'MEKO A-200', 'DEU', 2],
  ['type-214', tx('Type 214 denizaltı'), 'DEU', 3, ['antiShip', 'stealth']],
  ['fremm', 'FREMM', 'FRA/ITA', 3, ['antiShip']],
  ['type-45', tx('Type 45'), 'GBR', 3, ['antiAir']],
  ['queen-elizabeth', tx('Queen Elizabeth sınıfı'), 'GBR', 4, ['carrier']],
  ['charles-de-gaulle', tx('Charles de Gaulle'), 'FRA', 4, ['carrier']],
  ['sejong-the-great', tx('Sejong the Great'), 'KOR', 3, ['antiAir']],
  ['maya-sinifi', tx('Maya sınıfı'), 'JPN', 3, ['antiAir']],
  ['kolkata', tx('Kolkata sınıfı'), 'IND', 3],
  ['saar-6', tx("Sa'ar 6"), 'ISR', 3, ['antiAir']],
]);

const drones = build('drones', [
  ['tb2', tx('Bayraktar TB2'), 'TUR', 2, ['antiArmor', 'cheap']],
  ['akinci', tx('Akıncı'), 'TUR', 3, ['antiArmor']],
  ['kizilelma', tx('Kızılelma'), 'TUR', 4, ['stealth'], 'adv'],
  ['hisar', tx('Hisar'), 'TUR', 2, ['antiAir']],
  ['siper', tx('Siper'), 'TUR', 3, ['antiAir']],
  ['mq-9-reaper', 'MQ-9 Reaper', 'USA', 3, ['antiArmor']],
  ['patriot', tx('Patriot'), 'USA', 3, ['antiAir']],
  ['orion', tx('Orion'), 'RUS', 2],
  ['pantsir', tx('Pantsir'), 'RUS', 2, ['antiAir', 'cheap']],
  ['s-400', 'S-400', 'RUS', 3, ['antiAir']],
  ['s-500', 'S-500', 'RUS', 4, ['antiAir'], 'adv'],
  ['shahed-136', tx('Shahed-136'), 'IRN', 1, ['antiArmor', 'cheap']],
  ['wing-loong-ii', tx('Wing Loong II'), 'CHN', 2, ['antiArmor', 'cheap']],
  ['hq-9', 'HQ-9', 'CHN', 3, ['antiAir', 'cheap']],
  ['hermes-900', tx('Hermes 900'), 'ISR', 3],
  ['iron-dome', tx('Iron Dome'), 'ISR', 3, ['antiAir', 'defensive']],
  ['iris-t-slm', 'IRIS-T SLM', 'DEU', 3, ['antiAir']],
  ['samp-t', 'SAMP/T', 'FRA/ITA', 3, ['antiAir']],
  ['akash', tx('Akash'), 'IND', 2, ['antiAir']],
]);

export const GENERIC_MODEL: Record<ModelBranch, ModelId> = {
  armor: 'generic-armor',
  air: 'generic-air',
  navy: 'generic-navy',
  drones: 'generic-drones',
};

const GENERIC_NAMES: Record<ModelBranch, string> = {
  armor: tx('Eski Nesil Tank'),
  air: tx('Eski Nesil Savaş Uçağı'),
  navy: tx('Karakol Gemisi'),
  drones: tx('Hafif İHA'),
};

const generics: ModelDef[] = (Object.keys(GENERIC_MODEL) as ModelBranch[]).map((branch) => ({
  id: GENERIC_MODEL[branch],
  name: GENERIC_NAMES[branch],
  branch,
  generation: 1,
  origins: [],
  traits: ['cheap'],
  requires: null,
  exportable: false,
  generic: true,
}));

export const MODELS: Record<ModelId, ModelDef> = Object.fromEntries(
  [...generics, ...armor, ...air, ...navy, ...drones].map((m) => [m.id, m]),
);
