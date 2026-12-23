import { COUNTRY_ALIASES } from '../data/countryAliases';
import { normalizeSearch } from './format';

/** Ülke aramaya uyuyor mu: adının herhangi bir yeri ya da başka bir adındaki sözcüğün başı. Boş arama herkese uyar. */
export function countryMatches(c: { id: string; name: string }, query: string): boolean {
  const q = normalizeSearch(query.trim());
  if (!q || normalizeSearch(c.name).includes(q)) return true;
  return (COUNTRY_ALIASES[c.id] ?? []).some((alias) => ` ${normalizeSearch(alias)}`.includes(` ${q}`));
}
