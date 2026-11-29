/* Gezeichnete Motive je Art (Berg, See, Stadt, Wellness, Erlebnis, Natur, Familie) für den Kopf der Ideenkarten,
   dazu das Logo. Farben kommen aus den Tokens, damit hell und dunkel stimmen. Kleine Verschiebung je Idee, damit
   gleiche Arten nicht gleich aussehen. */
function streuung(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h; }
var MOTIV = {
  berg: function (v) {
    return '<polygon class="m-fern" points="' + [0, 80, 50 + v % 30, 26, 110, 52, 175 + v % 20, 12, 240, 48, 300, 20 + v % 12, 360, 46, 400, 28, 400, 80].join(',') + '"/>' +
      '<polygon class="m-schnee" points="' + [175 + v % 20 - 14, 21, 175 + v % 20, 12, 175 + v % 20 + 14, 21, 175 + v % 20 + 4, 24, 175 + v % 20 - 4, 20].join(',') + '"/>' +
      '<polygon class="m-nah" points="0,80 40,56 95,70 155,42 215,68 275,47 335,66 400,52 400,80"/>';
  },
  see: function (v) {
    return '<polygon class="m-fern" points="0,52 60,24 120,46 190,' + (14 + v % 10) + ' 260,44 330,22 400,40 400,52"/>' +
      '<rect class="m-wasser" x="0" y="52" width="400" height="28"/>' +
      '<path class="m-linie" d="M30 62h50M140 70h70M260 61h60M90 75h40M300 74h50"/>' +
      '<path class="m-boot" d="M' + (210 + v % 90) + ' 58h34l-6 7h-22z"/><path class="m-linie" d="M' + (227 + v % 90) + ' 58v-14l10 12"/>';
  },
  stadt: function (v) {
    var x = v % 40;
    return '<rect class="m-fern" x="' + (20 + x) + '" y="40" width="46" height="40"/><polygon class="m-fern" points="' + (16 + x) + ',40 ' + (43 + x) + ',22 ' + (70 + x) + ',40"/>' +
      '<rect class="m-nah" x="' + (90 + x) + '" y="22" width="16" height="58"/><circle class="m-nah" cx="' + (98 + x) + '" cy="20" r="9"/><rect class="m-nah" x="' + (96 + x) + '" y="4" width="4" height="9"/>' +
      '<rect class="m-fern" x="' + (120 + x) + '" y="46" width="60" height="34"/><polygon class="m-fern" points="' + (116 + x) + ',46 ' + (150 + x) + ',30 ' + (184 + x) + ',46"/>' +
      '<rect class="m-nah" x="' + (200 + x) + '" y="34" width="22" height="46"/><polygon class="m-nah" points="' + (196 + x) + ',34 ' + (211 + x) + ',6 ' + (226 + x) + ',34"/>' +
      '<rect class="m-fern" x="' + (240 + x) + '" y="44" width="50" height="36"/><rect class="m-nah" x="' + (300 + x) + '" y="50" width="70" height="30"/>' +
      '<polygon class="m-nah" points="' + (296 + x) + ',50 ' + (335 + x) + ',34 ' + (374 + x) + ',50"/>';
  },
  wellness: function (v) {
    var x = v % 60;
    return '<rect class="m-wasser" x="0" y="54" width="400" height="26" rx="0"/>' +
      '<path class="m-dampf" d="M' + (120 + x) + ' 50c-10-10 10-16 0-26s10-14 0-22M' + (160 + x) + ' 50c-10-10 10-16 0-26s10-14 0-22M' + (200 + x) + ' 50c-10-10 10-16 0-26s10-14 0-22"/>' +
      '<path class="m-linie" d="M40 64h60M230 68h80M320 62h50"/>';
  },
  erlebnis: function (v) {
    var x = v % 80;
    return '<path class="m-fern" d="M0 80C80 52 160 46 240 58S360 70 400 62V80Z"/>' +
      '<rect class="m-nah" x="' + (150 + x) + '" y="30" width="60" height="30"/>' +
      '<rect class="m-nah" x="' + (140 + x) + '" y="18" width="18" height="42"/><rect class="m-nah" x="' + (202 + x) + '" y="22" width="16" height="38"/>' +
      '<path class="m-nah" d="M' + (140 + x) + ' 18h4v-4h4v4h3v-4h4v4h3v-4h4v4"/>' +
      '<path class="m-linie" d="M' + (149 + x) + ' 14v-12"/><polygon class="m-fahne" points="' + (149 + x) + ',2 ' + (163 + x) + ',6 ' + (149 + x) + ',10"/>';
  },
  natur: function (v) {
    var b = '';
    [30, 70, 95, 150, 260, 290, 330, 370].forEach(function (x, n) {
      var s = 0.7 + ((v >> n) % 4) * 0.12, h = 34 * s;
      b += '<polygon class="' + (n % 2 ? 'm-nah' : 'm-fern') + '" points="' + (x - 11 * s) + ',' + (72 - 2) + ' ' + x + ',' + (72 - h - 10) + ' ' + (x + 11 * s) + ',' + 70 + '"/>';
    });
    return '<path class="m-fern" d="M0 80C100 62 200 66 300 60S380 64 400 66V80Z"/>' + b;
  },
  familie: function (v) {
    return '<circle class="m-sonne" cx="' + (300 + v % 60) + '" cy="26" r="14"/>' +
      '<path class="m-fern" d="M0 80C70 44 140 50 210 62S330 46 400 56V80Z"/><path class="m-nah" d="M0 80C90 64 180 70 270 66S370 70 400 72V80Z"/>';
  }
};
function motiv(i) {
  var art = i.arten.filter(function (a) { return MOTIV[a]; })[0] || 'natur';
  return '<div class="motiv motiv-' + art + '" aria-hidden="true"><svg viewBox="0 0 400 80" preserveAspectRatio="xMidYMax slice">' + MOTIV[art](streuung(i.id)) + '</svg></div>';
}
/* Logos für Zenithora (Zenit = höchster Punkt am Himmel, dazu Panorama). LOGO ist das gewählte, die anderen bleiben
   als Entwürfe hier, damit ein Wechsel eine Zeile ist. Farben aus den Tokens (Klassen logo-*). */
function logoSvg(inhalt, titel) { return '<svg class="logo" viewBox="0 0 48 48" role="img" aria-label="' + titel + '">' + inhalt + '</svg>'; }
var LOGOS = {
  // Himmelskuppel: Bogen des Himmels über einem Bergpanorama, die Sonne genau im Zenit
  kuppel: logoSvg('<path class="logo-bogen" d="M5 38a19 19 0 0 1 38 0"/>' +
    '<path class="logo-berg" d="M7 38l8-10 5 5 6-9 7 8 3-3 5 9z"/><path class="logo-schnee" d="M24 24l2-2 2 3-2-1z"/>' +
    '<circle class="logo-sonne" cx="24" cy="19" r="4.5"/><path class="logo-linie" d="M3 38h42"/>', 'Zenithora'),
  // Sternkuppel (gewählt): Himmelsbogen wie bei der Kuppel, im Zenit ein vierzackiger Stern, darunter das Panorama
  sternkuppel: logoSvg('<path class="logo-bogen" d="M5 38a19 19 0 0 1 38 0"/>' +
    '<path class="logo-berg" d="M8 38l7.5-7 4.5 3.5 5-5 5.5 4.5 3-2 7.5 6z"/>' +
    '<path class="logo-stern" d="M24 9Q25.4 17.6 31.5 19 25.4 20.4 24 27.5 22.6 20.4 16.5 19 22.6 17.6 24 9z"/>' +
    '<path class="logo-linie" d="M3 38h42"/>', 'Zenithora'),
  // Drei Wege zum Zenit: drei Pfade, einer für jede und jeden von euch, treffen sich am höchsten Punkt
  drei: logoSvg('<path class="logo-pfad1" d="M10 44C10 30 18 20 24 9"/><path class="logo-pfad2" d="M24 44V9"/><path class="logo-pfad3" d="M38 44C38 30 30 20 24 9"/>' +
    '<circle class="logo-sonne" cx="24" cy="7" r="4.5"/>', 'Zenithora'),
  // Zenitstern über dem Horizont: Kompassstern, dessen Nordspitze in den Zenit zeigt
  stern: logoSvg('<path class="logo-sonne" d="M24 3l3.2 13.8L24 30l-3.2-13.2z"/><path class="logo-berg" d="M10 17l11 0 3-1 3 1h11l-11 2.2L24 20l-3-0.8z"/>' +
    '<circle class="logo-sonne" cx="24" cy="17" r="2.2"/><path class="logo-linie" d="M3 40h42"/><path class="logo-berg" d="M6 40l9-8 6 5 7-9 8 7 6-3 0 8z"/>', 'Zenithora'),
  // Z-Monogramm: der Querstrich des Z ist ein Bergkamm, darüber die Sonne
  monogramm: logoSvg('<path class="logo-z" d="M10 12h26L27 23l-4-4-13 17h28"/><circle class="logo-sonne" cx="38" cy="8" r="4"/>', 'Zenithora'),
  // Panorama-Fenster: rundes Fenster wie ein Aussichtsfernrohr, darin Berge, oben die Sonne
  fenster: logoSvg('<circle class="logo-rahmen" cx="24" cy="24" r="20"/><path class="logo-berg" d="M6.5 32l9-11 6 6 7-10 8 9 5-4 1.5 4.5A20 20 0 0 1 6.5 32z"/>' +
    '<circle class="logo-sonne" cx="24" cy="12" r="4"/>', 'Zenithora')
};
var LOGO = LOGOS.sternkuppel;
