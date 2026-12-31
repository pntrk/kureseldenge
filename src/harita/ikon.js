// Merkezi taktik SVG simge kütüphanesi (20x20 ızgara, yüksek kontrastlı çift tonlu çizim).
const S = {
  // Ayarlar
  ayar: '<circle cx="10" cy="10" r="2.7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.6 2.4h2.8l.5 2.2 1.6.9 2.1-.7 1.4 2.4-1.6 1.5v1.8l1.6 1.5-1.4 2.4-2.1-.7-1.6.9-.5 2.2H8.6l-.5-2.2-1.6-.9-2.1.7L3 12l1.6-1.5V8.7L3 7.2l1.4-2.4 2.1.7 1.6-.9.5-2.2Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/>',
  hoparlor: '<path d="M3 7.6h3L10.4 4v12L6 12.4H3Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6"/><path d="M13 7.2a4 4 0 0 1 0 5.6M15.2 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  sessiz: '<path d="M3 7.6h3L10.4 4v12L6 12.4H3Z" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="1.6"/><path d="m13 7.8 4.4 4.4M17.4 7.8 13 12.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>',
  zil: '<path d="M4.2 14.4h11.6l-1.5-2.2V8.4a4.3 4.3 0 0 0-8.6 0v3.8l-1.5 2.2Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.6"/><path d="M8.2 16.9h3.6M10 4.1V2.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>',
  disket: '<path d="M3.4 3.4h10.4l2.8 2.8v10.4H3.4Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.6"/><path d="M6.6 3.6v4h6v-4M6.2 16.4v-5h7.6v5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  ekran: '<path d="M2.6 10S5.4 5.2 10 5.2 17.4 10 17.4 10 14.6 14.8 10 14.8 2.6 10 2.6 10Z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.3" fill="currentColor" fill-opacity=".4" stroke="currentColor" stroke-width="1.4"/>',
  // Ana sekmeler ve genel kavramlar
  ordu: '<path d="M10 2.2 16.8 4.8v5.1c0 4.1-2.8 6.8-6.8 8-4-1.2-6.8-3.9-6.8-8V4.8L10 2.2Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.7" stroke-linejoin="miter"/><path d="M10 5.8 12.8 9l-2.8 1.5L7.2 9 10 5.8Zm0 4.7v4" fill="currentColor" fill-opacity=".32" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/>',
  diplomasi: '<circle cx="10" cy="10" r="7.2" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.6"/><ellipse cx="10" cy="10" rx="3.5" ry="7.2" fill="none" stroke="currentColor" stroke-width="1.35"/><path d="M3.2 7.5h13.6M3.2 12.5h13.6" stroke="currentColor" stroke-width="1.25"/><circle cx="15.6" cy="4.4" r="1.7" fill="currentColor"/>',
  kaynak: '<path d="M10 2.3 17 6.2v7.6L10 17.7 3 13.8V6.2L10 2.3Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.65" stroke-linejoin="miter"/><path d="M3.3 6.4 10 10.1l6.7-3.7M10 10.1v7.4M6.6 4.4l6.7 3.7" fill="none" stroke="currentColor" stroke-width="1.45"/>',
  arastirma: '<path d="M7.4 2.8h5.2M8.4 2.8v4.7L3.9 15.1A1.4 1.4 0 0 0 5.1 17h9.8a1.4 1.4 0 0 0 1.2-1.9l-4.5-7.6V2.8" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square"/><path d="M5.7 12.2h8.6l1.4 2.7a.8.8 0 0 1-.7 1.2H5a.8.8 0 0 1-.7-1.2l1.4-2.7Z" fill="currentColor" fill-opacity=".26"/><circle cx="9.2" cy="10.2" r="1" fill="currentColor"/><circle cx="11.6" cy="8.7" r=".85" fill="currentColor"/>',
  siralama: '<path d="M3 16.8v-6.3h3.8v6.3M8.1 16.8V5.2h3.8v11.6M13.2 16.8V8.4H17v8.4" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/><path d="M2 16.8h16M10 2.2l1.1 1.7H8.9L10 2.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.3" stroke-linecap="square"/>',
  sezon: '<path d="M4.2 17.5V2.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/><path d="M4.2 3.4h11.6l-2.3 3.9 2.3 3.9H4.2Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.65" stroke-linejoin="miter"/><path d="M8.7 5.5 9.3 6.8l1.4.2-1 1 .2 1.4-1.2-.7-1.2.7.2-1.4-1-1 1.4-.2.6-1.3Z" fill="currentColor"/>',
  ulke: '<path d="M10 2.4 16.5 6v8L10 17.6 3.5 14V6L10 2.4Z" fill="currentColor" fill-opacity=".15" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.6" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.5"/>',

  // Üst şerit ve kaynaklar
  hazine: '<ellipse cx="10" cy="6" rx="5.8" ry="2.4" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6"/><path d="M4.2 6v4c0 1.3 2.6 2.4 5.8 2.4s5.8-1.1 5.8-2.4V6M4.2 10v4c0 1.3 2.6 2.4 5.8 2.4s5.8-1.1 5.8-2.4v-4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  istikrar: '<path d="M10 3v14M6.2 17h7.6M4.2 6.5h11.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/><path d="M4.2 6.5 2.4 11.2h3.6L4.2 6.5Zm11.6 0L14 11.2h3.6l-1.8-4.7Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.4" stroke-linejoin="miter"/>',
  energy: '<path d="M11.3 2.2 4.8 10.8h4.8L8.6 17.8l6.6-8.6h-4.8l.9-7Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/>',
  food: '<path d="M10 17.4V4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/><path d="M10 13.8c-3.2-.2-5-2.1-5.2-4.8 2.7.2 4.7 1.8 5.2 4.8Zm0-4.2c3.2-.2 5-2.1 5.2-4.8-2.7.2-4.7 1.8-5.2 4.8Z" fill="currentColor" fill-opacity=".26" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/>',
  industry: '<circle cx="10" cy="10" r="3" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6"/><path d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M15.3 4.7l-1.6 1.6M6.3 13.7l-1.6 1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/><circle cx="10" cy="10" r="5.6" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  chips: '<rect x="5.5" y="5.5" width="9" height="9" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.6"/><rect x="8.2" y="8.2" width="3.6" height="3.6" fill="currentColor"/><path d="M7.6 2.5v3M12.4 2.5v3M7.6 14.5v3M12.4 14.5v3M2.5 7.6h3M2.5 12.4h3M14.5 7.6h3M14.5 12.4h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',

  // Savaş, cephe, birlik ve kollar
  savas: '<path d="M4 16 15.6 4.4M12.5 4.2h3.3v3.3M16 16 4.4 4.4M7.5 4.2H4.2v3.3" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/><path d="M6.4 11.4 8.6 13.6M13.6 11.4 11.4 13.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  infantry: '<circle cx="10" cy="5.5" r="2.5" fill="currentColor" fill-opacity=".26" stroke="currentColor" stroke-width="1.5"/><path d="M5.2 16.8v-3.5l2.3-3.1h5l2.3 3.1v3.5M10 10.2v6.6" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/>',
  armor: '<path d="M4.2 11.2h11.6l1.4 2.2v2H2.8v-2l1.4-2.2Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/><path d="M6.5 11.2 7.8 7.5h4.4l1.3 3.7M12.2 8.7h5.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>',
  air: '<path d="M10 2.4 12.1 8l5.5 2.7v1.8L12 11.3l-.5 4.1 2.2 1.4v1.1L10 16.8l-3.7 1.1v-1.1l2.2-1.4-.5-4.1-5.6 1.2v-1.8L7.9 8 10 2.4Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="1.45" stroke-linejoin="miter"/>',
  navy: '<path d="M10 3.2v12.4M7.2 6.5h5.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/><circle cx="10" cy="4" r="1.4" fill="currentColor"/><path d="M4.2 11.8c.7 3.1 2.9 4.8 5.8 4.8s5.1-1.7 5.8-4.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/><path d="M3.2 12.4 4.3 11.2l1.3 1.2M16.8 12.4l-1.1-1.2-1.3 1.2" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  drones: '<path d="M10 3 13 7.6 17.5 10l-4.5 2.4L10 17l-3-4.6L2.5 10 7 7.6 10 3Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/><circle cx="10" cy="10" r="1.9" fill="currentColor"/>',
  savunma: '<path d="M10 2.5 16.5 5v5c0 3.8-2.6 6.3-6.5 7.5-3.9-1.2-6.5-3.7-6.5-7.5V5L10 2.5Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.7"/><path d="M7.2 10.2 9.2 12.2l3.8-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  karma: '<rect x="3.5" y="4.5" width="13" height="11" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.65"/><path d="M3.5 4.5 16.5 15.5M16.5 4.5 3.5 15.5" stroke="currentColor" stroke-width="1.5"/>',
  doktrin: '<path d="M4 3.2h9.8l2.2 2.2v11.4H4V3.2Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/><path d="M7 8h6M7 11.2h6M7 14h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  uretim: '<path d="M3.5 16.5V9.2l4.2 2.4V9.2l4.2 2.4V6.2h4.6v10.3H3.5Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/><path d="M13.6 6.2V3.2h2.2v3" fill="none" stroke="currentColor" stroke-width="1.5"/>',

  // Cephe emirleri
  yarma: '<path d="M13 2.6v4.200M13 13.200v4.200" stroke="currentColor" stroke-width="2.400" stroke-linecap="square"/><path d="M2.600 10h13.600M12.900 6.700 16.600 10l-3.700 3.300" fill="none" stroke="currentColor" stroke-width="1.750" stroke-linecap="square"/>',
  kusatma: '<circle cx="10" cy="10" r="2.6" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="1.5"/><path d="M4 15.5C1.8 10.5 3.8 5 8.4 3.4M16 15.5c2.2-5 .2-10.5-4.4-12.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/><path d="M4.6 12.6 4.3 16.3.9 14.8M15.4 12.6l.3 3.7 3.4-1.5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  karsi: '<path d="M2.5 6.6h9.6M9.2 3.4l3.4 3.2-3.4 3.2" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/><path d="M17.5 13.4H7.9M10.8 10.2l-3.4 3.2 3.4 3.2" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/>',
  baskin: '<path d="M2.6 9.2h9v6.4h-9Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.6"/><path d="M5.4 9.2V6.8h3.4v2.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M17.6 2.6 12.4 7.8M12.2 4.4v3.8H16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/>',
  goz: '<path d="M2 10c2.2-3.6 4.9-5.3 8-5.3s5.800 1.700 8 5.3c-2.200 3.600-4.900 5.300-8 5.300S4.200 13.600 2 10Z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.300" fill="currentColor"/>',

  // Cephe analizi & detaylar
  arazi: '<path d="M2.4 16 7.8 6.4l3.5 5.4 2.2-3.2L17.6 16H2.4Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/>',
  tedarik: '<path d="M3 6.2h14v9.6H3V6.2Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 6.2V4.2h5v2M3 10.2h14M9.2 10.2v2.2h1.6v-2.2" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  yakit: '<path d="M10 2.8c3.3 4.2 5 7 5 9.5a5 5 0 0 1-10 0c0-2.5 1.7-5.3 5-9.5Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.65"/>',
  yorgunluk: '<circle cx="10" cy="10.5" r="6.5" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.6"/><path d="M10 6.8v4l2.7 1.8M7.5 2.8h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>',
  egim: '<path d="M3 14.5 8 9.5l3.2 3.2L17 6.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/><path d="M12.8 6.8H17V11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  uyum: '<path d="M8.5 11.5 6.3 13.7a2.6 2.6 0 0 1-3.7-3.7l2.5-2.5a2.6 2.6 0 0 1 3.7 0M11.5 8.5l2.2-2.2a2.6 2.6 0 0 1 3.7 3.7l-2.5 2.5a2.6 2.6 0 0 1-3.7 0" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square"/>',

  // Diplomasi, BM, Ekonomi, Strateji, Harita
  bm: '<circle cx="10" cy="10" r="5" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.4"/><ellipse cx="10" cy="10" rx="2.3" ry="5" fill="none" stroke="currentColor" stroke-width="1.2"/><line x1="5.2" y1="10" x2="14.8" y2="10" stroke="currentColor" stroke-width="1.2"/><path d="M4.2 15.8C2.4 13.4 2.2 9.4 3.6 6.2M15.8 15.8c1.8-2.4 2-6.4.6-9.6M7.2 17.2h5.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  elci: '<path d="M3 5.2h14v9.6H3V5.2Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.6"/><path d="m3.5 5.8 6.5 5 6.5-5" fill="none" stroke="currentColor" stroke-width="1.55"/>',
  anlasma: '<path d="M4.5 2.8h8.5l2.5 2.5v11.9h-11V2.8Z" fill="currentColor" fill-opacity=".15" stroke="currentColor" stroke-width="1.6"/><path d="M7.2 8h5.6M7.2 11.2h5.6M7.2 14.2h3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  baris: '<path d="M4 13.5c2.2 2.4 6.6 2.7 10.6-1.3 1.4-1.4 2.1-3.3 2.3-5.2-2 .2-3.8.9-5.2 2.3-.7.7-1.2 1.5-1.6 2.3L7.2 9.2 4 13.5Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M3.2 16.8 9 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>',
  baski: '<path d="M10 2.6 17.5 16H2.5L10 2.6Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/><path d="M10 7.5v4M10 13.8v.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  hedef: '<circle cx="10" cy="10" r="7" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="1.4" fill="currentColor"/>',
  yildiz: '<path d="m10 2.4 2.2 4.6 5.1.7-3.7 3.6.9 5.1L10 14l-4.5 2.4.9-5.1-3.7-3.6 5.1-.7L10 2.4Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/>',
  karne: '<path d="M5.5 2.8h9v7.4c0 2.7-2 4.6-4.5 4.6s-4.5-1.9-4.5-4.6V2.8Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 5H3v2.5c0 1.4 1 2.4 2.5 2.6M14.5 5H17v2.5c0 1.4-1 2.4-2.5 2.6M10 14.8v2.6M6.8 17.4h6.4" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="square"/>',
  danisman: '<circle cx="10" cy="10" r="7" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.55"/><circle cx="10" cy="10" r="3.4" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M10 10 14.8 5.2" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/>',
  kayit: '<path d="M4 3h9.6L16.5 6v11H4V3Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.6"/><path d="M6.8 3v4.5h6V3M6.8 17v-5.2h6.4V17" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  katman: '<path d="M10 3.2 17.2 7 10 10.8 2.8 7 10 3.2Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M3.4 10.5 10 14l6.6-3.5M3.4 13.7 10 17.2l6.6-3.5" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/>',
  cyber: '<circle cx="10" cy="10" r="2.2" fill="currentColor"/><ellipse cx="10" cy="10" rx="7.5" ry="3.2" transform="rotate(-30 10 10)" fill="none" stroke="currentColor" stroke-width="1.45"/><ellipse cx="10" cy="10" rx="7.5" ry="3.2" transform="rotate(30 10 10)" fill="none" stroke="currentColor" stroke-width="1.45"/>',
  society: '<circle cx="7.4" cy="7" r="2.3" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="1.5"/><circle cx="13.4" cy="7.8" r="1.9" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.4"/><path d="M3.2 16.4c.4-2.8 2.1-4.2 4.2-4.2s3.8 1.4 4.2 4.2M11.6 16.4c.2-2 1.3-3.2 2.9-3.2 1.4 0 2.4 1 2.7 3.2" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="square"/>',
  olay: '<path d="M4 4.2h12v11.6H4V4.2Z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.55"/><path d="M6.6 7.8h6.8M6.6 10.6h6.8M6.6 13.4h4.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  // Alışverişin yönü: kutuya giren ok almak, kutudan çıkan ok satmak
  gelen: '<path d="M10 2.6v8.6M6.6 8 10 11.4 13.4 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/><path d="M3 10.6v6h14v-6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  giden: '<path d="M10 12.4V3.4M6.6 6.6 10 3.2l3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/><path d="M3 10.6v6h14v-6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  tamam: '<path d="M4 10.6 8.2 14.8 16.2 5.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>',
  boz: '<path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  // Taktik duruş ve birlik emir simgeleri
  tut: '<path d="M10 2.6 16 5v4.8c0 3.5-2.4 5.9-6 7.1-3.6-1.2-6-3.6-6-7.1V5l6-2.4Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.65"/><path d="M7 9.8h6" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',
  dengeli: '<path d="M10 3.2 16.5 10 10 16.8 3.5 10 10 3.2Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.65" stroke-linejoin="miter"/><circle cx="10" cy="10" r="2.1" fill="currentColor"/>',
  taarruz: '<path d="M3.5 14.5 9 10 3.5 5.5v9Zm7 0 6-4.5-6-4.5v9Z" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/>',
  yurt: '<path d="M3.2 9.6 10 3.6l6.8 6V16.6H3.2V9.6Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/><path d="M8 16.6v-4.2h4v4.2" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  konum: '<circle cx="10" cy="10" r="5" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.65"/><circle cx="10" cy="10" r="1.6" fill="currentColor"/><path d="M10 2.2v2.8M10 15v2.8M2.2 10H5M15 10h2.8" stroke="currentColor" stroke-width="1.65" stroke-linecap="square"/>',
  takviye: '<path d="M10 3.2v13.6M3.2 10h13.6" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"/><circle cx="10" cy="10" r="7.2" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.35"/>',
  kabine: '<path d="M3 16.5h14M4.5 16.5V9.5h11v7M3 9.5 10 3.5l7 6H3Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M7.5 16.5v-4M10 16.5v-4M12.5 16.5v-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  fuze: '<path d="M15.8 4.2c-2.6.2-5.4 1.6-7.6 3.8L6 10.2l3.8 3.8 2.2-2.2c2.2-2.2 3.6-5 3.8-7.6Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M6.4 10.6 3.5 11.2l2.3 2.3M9.4 13.6l-.6 2.9-2.3-2.3M4.2 15.8l2-2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  depo: '<path d="M3 7.5 10 3.5l7 4v9H3v-9Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M6.5 16.5v-5.5h7v5.5M6.5 13.5h7" fill="none" stroke="currentColor" stroke-width="1.45"/>',
  piyasa: '<path d="M3 16.5h14M4 13.2l3.8-4.2 3.2 2.4 5-6.2" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter"/><path d="M12.4 5.2H16v3.6" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square"/>',

  // 7 Ulusal Tesis özel çok katmanlı teknik amblemleri
  tesis_energyPlant: '<path d="M4.2 16.8h11.6M5.5 16.8l1.6-9.6h5.8l1.6 9.6" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/><path d="M10.7 3.2 7.3 9.4h2.6l-.8 4.6 3.8-6.4h-2.6l.4-4.4Z" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.35" stroke-linejoin="miter"/><path d="M3.2 6.2c1.2-.8 2.4-.8 3.6 0M13.2 6.2c1.2-.8 2.4-.8 3.6 0" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".7"/>',
  tesis_agriComplex: '<path d="M3 16.5h14M4.5 16.5v-5a5.5 5.5 0 0 1 11 0v5" fill="currentColor" fill-opacity=".15" stroke="currentColor" stroke-width="1.55"/><path d="M10 6v10.5M10 13.2c-2.4-.2-3.6-1.5-3.8-3.5 2 .2 3.3 1.4 3.8 3.5Zm0-2.6c2.4-.2 3.6-1.5 3.8-3.5-2 .2-3.3 1.4-3.8 3.5Z" fill="currentColor" fill-opacity=".32" stroke="currentColor" stroke-width="1.3"/>',
  tesis_heavyIndustry: '<path d="M2.8 16.6V9.2l4 2.4V9.2l4 2.4V5.6h6.4v11H2.8Z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M13 5.6V2.8h2.2v2.8M6 14h2.2M10.2 14h2.2M14 10h1.6M14 12.6h1.6" stroke="currentColor" stroke-width="1.45" stroke-linecap="square"/>',
  tesis_chipFab: '<rect x="5" y="5" width="10" height="10" rx="1.2" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.55"/><rect x="7.6" y="7.6" width="4.8" height="4.8" fill="currentColor" fill-opacity=".38" stroke="currentColor" stroke-width="1.25"/><circle cx="10" cy="10" r="1.1" fill="currentColor"/><path d="M7.5 2.4v2.6M10 2.4v2.6M12.5 2.4v2.6M7.5 15v2.6M10 15v2.6M12.5 15v2.6M2.4 7.5H5M2.4 10H5M2.4 12.5H5M15 7.5h2.6M15 10h2.6M15 12.5h2.6" stroke="currentColor" stroke-width="1.35" stroke-linecap="square"/>',
  tesis_armsFactory: '<path d="M3.2 16.6V8.6L10 4.4l6.8 4.2v8H3.2Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><path d="M6 13h8l1 2H5l1-2Zm1.6 0 1-2.6h2.8l1 2.6M11.4 11.4h3.6" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.35" stroke-linecap="square"/>',
  tesis_supplyDepot: '<path d="M2.8 8.2 10 3.6l7.2 4.6v8.4H2.8V8.2Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.55" stroke-linejoin="miter"/><rect x="5.4" y="10.2" width="4.2" height="6.4" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.3"/><rect x="10.6" y="12.2" width="4" height="4.4" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.3"/><path d="M12.6 8.2v2.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
  tesis_missileSilo: '<path d="M3 16.6h14M4.6 16.6v-3.2h10.8v3.2" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.55"/><path d="M10 2.6c1.6 1.6 2.4 3.8 2.4 6.2v4.6H7.6V8.8c0-2.4.8-4.6 2.4-6.2Z" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="1.5"/><path d="M7.6 11.2 5 13.4h2.6M12.4 11.2 15 13.4h-2.6M10 6.8v2.6" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="square"/>',

  // 5 Kabine Bakanlığı özel yüksek komuta armaları
  bakan_maliye: '<path d="M3.2 16.6h13.6M4.4 7.8h11.2M10 3.2l6.4 4.2H3.6L10 3.2Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/><path d="M6 16.6V8.4M10 16.6V8.4M14 16.6V8.4" stroke="currentColor" stroke-width="1.65" stroke-linecap="square"/><circle cx="10" cy="5.6" r="1" fill="currentColor"/>',
  bakan_sanayi: '<circle cx="10" cy="10" r="6.8" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.45"/><path d="M6.4 13.4 9.2 9.4l2.2 1.8 3-4.6" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/><path d="M11.6 6.6h2.8v2.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/><circle cx="6.4" cy="13.4" r="1.2" fill="currentColor"/>',
  bakan_savunma: '<path d="M10 2.4 16.8 5v5c0 4-2.8 6.5-6.8 7.8-4-1.3-6.8-3.8-6.8-7.8V5L10 2.4Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.6"/><path d="M10 5.6 13.4 7v3c0 2.2-1.4 3.6-3.4 4.4-2-.8-3.4-2.2-3.4-4.4V7L10 5.6Z" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.25"/><circle cx="10" cy="9.8" r="1.2" fill="currentColor"/>',
  bakan_harekat: '<circle cx="10" cy="10" r="6.8" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.45" stroke-dasharray="3 2"/><path d="m10 4.8 1.4 3.4 3.6.5-2.6 2.4.7 3.6-3.1-1.8-3.1 1.8.7-3.6L5 8.7l3.6-.5L10 4.8Z" fill="currentColor" fill-opacity=".32" stroke="currentColor" stroke-width="1.35" stroke-linejoin="miter"/>',
  bakan_disisleri: '<circle cx="10" cy="9.2" r="5.6" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.5"/><ellipse cx="10" cy="9.2" rx="2.6" ry="5.6" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4.6 9.2h10.8M4.2 15.8c1.8 1.2 3.8 1.6 5.8 1.6s4-.4 5.8-1.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>',
};

export const ik = (ad, cls = '') => {
  const d = S[ad];
  return d ? `<svg class="ik${cls ? ' ' + cls : ''}" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>` : '';
};

export const KOL_IK = { infantry: 'infantry', armor: 'armor', air: 'air', navy: 'navy', drones: 'drones' };
export const ROL_IK = { assault: 'armor', mixed: 'karma', defense: 'savunma', airWing: 'air', fleet: 'navy' };
export const EMIR_IK = { breach: 'yarma', flank: 'kusatma', hold: 'savunma', counter: 'karsi', raid: 'baskin' };
export const DAL_IK = { military: 'ordu', defense: 'savunma', economy: 'hazine', industry: 'industry', cyber: 'cyber', energy: 'energy', society: 'society' };
export const MAL_IK = { energy: 'energy', food: 'food', industry: 'industry', chips: 'chips' };
export const ALAN_IK = { genel: 'siralama', ekonomi: 'hazine', askeri: 'ordu', teknoloji: 'arastirma', diplomasi: 'diplomasi', istikrar: 'istikrar', iliski: 'elci' };
export const IS_IK = { cephe: 'savas', ordu: 'ordu', kaynak: 'kaynak', arastirma: 'arastirma', diplomasi: 'diplomasi', ulke: 'diplomasi', sezon: 'sezon', bolge: 'yildiz', ortakPlan: 'savas', zor: 'savas', yonetim: 'arazi' };
export const TESIS_IK = {
  energyPlant: 'tesis_energyPlant',
  agriComplex: 'tesis_agriComplex',
  heavyIndustry: 'tesis_heavyIndustry',
  chipFab: 'tesis_chipFab',
  armsFactory: 'tesis_armsFactory',
  supplyDepot: 'tesis_supplyDepot',
  missileSilo: 'tesis_missileSilo',
};
export const BAKAN_IK = {
  maliye: 'bakan_maliye',
  sanayi: 'bakan_sanayi',
  savunma: 'bakan_savunma',
  harekat: 'bakan_harekat',
  disisleri: 'bakan_disisleri',
};

