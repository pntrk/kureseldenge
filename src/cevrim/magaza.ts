/** Mağazanın listesi. Bedeller sunucuda da yazılıdır ve asıl olan oradakidir; `sql_dene` ikisinin aynı olduğunu denetler. */
export const DESTEK_BEDEL = 100, HAK_EN_COK = 2;
export const PAKETLER = [{ sku: 'jeton_500', jeton: 500 }, { sku: 'jeton_1200', jeton: 1200 }, { sku: 'jeton_2600', jeton: 2600 }, { sku: 'jeton_6500', jeton: 6500 }] as const;
export type GorunumTur = 'cerceve' | 'unvan';
export const GORUNUM: readonly { id: string; tur: GorunumTur; bedel: number }[] = [
  { id: 'c_celik', tur: 'cerceve', bedel: 200 }, { id: 'c_defne', tur: 'cerceve', bedel: 400 }, { id: 'c_pusula', tur: 'cerceve', bedel: 600 }, { id: 'c_kale', tur: 'cerceve', bedel: 900 },
  { id: 'u_diplomat', tur: 'unvan', bedel: 200 }, { id: 'u_stratejist', tur: 'unvan', bedel: 300 }, { id: 'u_sanayici', tur: 'unvan', bedel: 300 }, { id: 'u_muzaffer', tur: 'unvan', bedel: 500 }, { id: 'u_baskomutan', tur: 'unvan', bedel: 700 },
];
/** Oyuncunun sunucudaki kasası. `magaza`: jeton satışı açık mı. */
export interface Kasa { jeton: number; hak: number; cerceve: string | null; unvan: string | null; sahip: string[]; magaza: boolean }
/** Ödeyen ile ödemeyenin farkını kuran sınır: günde bir ücretsiz hak, sezon gününde bir kez jetonla destek. */
export const destekDurum = (k: Kasa | null, sonGun: number, gun: number): 'hak' | 'jeton' | 'az' | 'dolu' => (!k ? 'az' : k.hak > 0 ? 'hak' : sonGun >= gun ? 'dolu' : k.jeton < DESTEK_BEDEL ? 'az' : 'jeton');
