/**
 * Ülke ya da ilişki tablosunun kopyası. Yüzlerce anahtarlı tablolar günde defalarca kopyalanır;
 * prototipsiz nesneye kopyalamak `{ ...tablo }` yazımından belirgin biçimde hızlıdır, içerik ve sıra aynıdır.
 */
export function copyTable<T>(table: Record<string, T>): Record<string, T> {
  return Object.assign(Object.create(null), table);
}
