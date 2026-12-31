import type { DunyaAnlik } from './dunya';
export interface YerelKayit { anlik: DunyaAnlik; izler: Record<number, string> }
// Dünya kaydı megabayta yaklaşır: küçük depo (localStorage) yerine cihazın veritabanında durur. Açılamazsa oyun yine çalışır, yalnız açılışta yeniden hesaplar.
const ac = () => new Promise<IDBDatabase>((c, r) => { const q = indexedDB.open('kd_cevrim', 1); q.onupgradeneeded = () => q.result.createObjectStore('dunya'); q.onsuccess = () => c(q.result); q.onerror = () => r(q.error); });
async function is<T>(kip: IDBTransactionMode, f: (d: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try { const db = await ac(); return await new Promise<T | null>((c) => { const q = f(db.transaction('dunya', kip).objectStore('dunya')); q.onsuccess = () => { c(q.result ?? null); db.close(); }; q.onerror = () => { c(null); db.close(); }; }); } catch { return null; }
}
export const anlikOku = (id: number) => is<YerelKayit>('readonly', (d) => d.get(id));
export const anlikYaz = (id: number, k: YerelKayit) => is('readwrite', (d) => d.put(k, id));
export const anlikSil = (id: number) => is('readwrite', (d) => d.delete(id));
export const depoTemizle = () => is('readwrite', (d) => d.clear());
