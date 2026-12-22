/** Arayüzün ortak gösterge dili: tonlar, simgeler ve rozetler. */
export type Tone = 'good' | 'mid' | 'bad';

/** Oyunun kavramları; her birinin tek simgesi vardır ve Ayarlar'daki "Göstergeler" listesinde adıyla durur. */
export type ConceptIcon =
  | 'stability'
  | 'people'
  | 'money'
  | 'supply'
  | 'capital'
  | 'credibility'
  | 'army'
  | 'tech'
  | 'relation'
  | 'threat'
  | 'exhaustion'
  | 'war'
  | 'offer'
  | 'trade'
  | 'goal';

export type IconId =
  | ConceptIcon
  | 'world'
  | 'bloc'
  | 'lock'
  | 'search'
  | 'ranking'
  | 'settings'
  | 'menu'
  | 'close'
  | 'chevron'
  | 'up'
  | 'look'
  | 'plus'
  | 'minus'
  | 'home'
  | 'pause'
  | 'news'
  | 'later';

export interface Chip {
  icon: IconId;
  text: string;
  tone: 'good' | 'bad' | 'cost' | 'plain';
}
