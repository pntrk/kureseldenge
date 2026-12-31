import type { Dunya } from './dunya';
/** Dünyanın parmak izi: iki cihaz aynı dünyada mı? Metinler (dile bağlı) girmez, sayılar beş hanede yuvarlanır. */
export function dunyaOzeti(d: Dunya): string {
  const y = (n: number) => (Number.isFinite(n) ? Number(n).toPrecision(5) : '?'), s = d.s;
  const P = [String(s.day), ...d.puanlar().map((p) => `${p.ulke}:${p.puan}`), ...Object.keys(s.countries).sort().map((id) => { const c = s.countries[id]; return `${id}:${y(c.gdp)}:${y(c.troops)}:${y(c.stability)}`; }), ...Object.keys(s.wars).sort().map((k) => `${k}:${y(s.wars[k].control)}`)].join('|');
  let a = 2166136261, b = 5381;
  for (let i = 0; i < P.length; i++) { const c = P.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const parca = async (x: ReadableStream<Uint8Array>) => new Uint8Array(await new Response(x).arrayBuffer());
export async function paketle(x: unknown): Promise<string> {
  const u = await parca(new Blob([JSON.stringify(x)]).stream().pipeThrough(new CompressionStream('gzip')));
  let m = ''; for (let i = 0; i < u.length; i += 8192) m += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(m);
}
export async function paketAc<T>(x: string): Promise<T> {
  const u = Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) as T;
}
