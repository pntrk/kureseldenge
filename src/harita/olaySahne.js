// Pencerenin konusuna uyan sahne resmi: public/sahne/*.webp (araclar/gorsel/sahne.js üretir). Yalnız görünüştür, oyunun durumuna dokunmaz.
import { tx } from '../i18n';
const ac = o => Object.fromEntries(Object.entries(o).flatMap(([r, L]) => L.split(' ').map(id => [id, r])));
/** Gündem kararları. */
export const OLAY = ac({
  protesto: 'protests unrestReturns reformMovement', grev: 'factoryStrike strikeWave', deprem: 'earthquake', kriz: 'crisis costOfLiving costOfLivingCrisis debtDeal billsArrive subsidyBill', buyume: 'boom investmentWave techGiant',
  darbe: 'coup officers', meclis: 'govCrisis unity', sandik: 'electionPromises', skandal: 'scandal scandalGrows corruptionRing', sinir: 'border borderShow smugglers', multeci: 'refugees corridor allyPlea', salgin: 'pandemic', masa: 'rapprochement diplomaticSummit mediation',
  bilim: 'tech brainDrain', petrol: 'opecCut opecRetaliation shaleBoom discovery', boru: 'pipelineDeal', platform: 'offshoreDrill', karanlik: 'energyCrisis', kuraklik: 'drought', hasat: 'goodHarvest', turizm: 'tourismBoom touristFlight', siber: 'cyberAttack', casus: 'spyRing defector',
  maden: 'mineDisaster oreTender', kutlama: 'nationalPride worldFair', cephe: 'frontRaid warWeariness', silah: 'armsExportBoom',
});
/** Ülkelerin anlaşma önerileri. */
export const TEKLIF = ac({ liman: 'trade customsUnion', boru: 'energyPact', buyume: 'investment', imza: 'peace nonAggression alliance creditLine', sinir: 'militaryAccess protect', silah: 'militaryBase', casus: 'intelSharing', bilim: 'researchPact', masa: 'blocInvite' });
/** Ülkelerin stratejik istekleri. */
export const ISTEK = ac({ silah: 'satis silah', liman: 'takas tedarik', boru: 'ortak', masa: 'yaptirim', sinir: 'koruma', multeci: 'yardim', cephe: 'ortakSaldiri', kriz: 'kredi' });
/** Sezon pencereleri: dünya krizi adından tanınır. */
export const sezonSahne = p => p.tur === 'perde' ? 'dunya' : p.tur === 'ikili' ? 'imza' : p.tur === 'koalisyon' ? 'masa' : { [tx('Boğaz krizi')]: 'bogaz', [tx('Enerji şoku')]: 'karanlik', [tx('Devlet çöküşü')]: 'isgal', [tx('Borç krizi')]: 'kriz' }[p.ad] ?? 'dunya';
export const sahneH = ad => `<img class="soru-gor" src="./sahne/${ad}.webp" alt="" width="800" height="360" draggable="false">`;
