/** Birleşmiş Milletler: Güvenlik Konseyi'nin Ocak 2025 üyeleri ve seçim grupları. */
export const PERMANENT: readonly string[] = ['USA', 'RUS', 'CHN', 'FRA', 'GBR'];

/** Seçilmiş üyeler ve görevlerinin son yılbaşı günü (365 = 1 Ocak 2026). */
export const ELECTED_2025: Record<string, number> = { DZA: 365, GUY: 365, KOR: 365, SLE: 365, SVN: 365, DNK: 730, GRC: 730, PAK: 730, PAN: 730, SOM: 730 };

/** Oyundaki ülkelerden BM üyesi olmayanlar. */
export const NON_MEMBERS: ReadonlySet<string> = new Set(['XKX', 'PSE']);

export type UnGroup = 'africa' | 'asia' | 'east' | 'latin' | 'west';

/** Asya-Pasifik grubu öbür listelerde olmayanlardır. */
const GROUPS: Record<Exclude<UnGroup, 'asia'>, string> = {
  africa:
    'DZA AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COG COD CIV DJI EGY GNQ ERI SWZ ETH GAB GMB GHA GIN GNB KEN LSO LBR LBY MDG MWI MLI MRT MUS MAR MOZ NAM NER NGA RWA STP SEN SYC SLE SOM ZAF SSD SDN TGO TUN UGA TZA ZMB ZWE',
  east: 'ALB ARM AZE BLR BIH BGR HRV CZE EST GEO HUN LVA LTU MNE MKD POL MDA ROU RUS SRB SVK SVN UKR',
  latin: 'ATG ARG BHS BRB BLZ BOL BRA CHL COL CRI CUB DMA DOM ECU SLV GRD GTM GUY HTI HND JAM MEX NIC PAN PRY PER KNA LCA VCT SUR TTO URY VEN',
  west: 'AND AUS AUT BEL CAN DNK FIN FRA DEU GRC ISL IRL ISR ITA LIE LUX MLT MCO NLD NZL NOR PRT SMR ESP SWE CHE TUR GBR USA',
};

const GROUP_OF = new Map(Object.entries(GROUPS).flatMap(([group, ids]) => ids.split(' ').map((id) => [id, group as UnGroup] as const)));

export const groupOf = (id: string): UnGroup => GROUP_OF.get(id) ?? 'asia';
