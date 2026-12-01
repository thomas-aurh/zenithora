/* Gipfel & Gasse am Handy direkt in der App öffnen. Links zu Gipfel & Gasse zeigen auf die Web-Seite
   (…/gipfel-und-gasse/#<anker>, z. B. #ort-…, #tour-…, #reise-…, #ziele-…). In der Android-App von Zenithora geht der Link
   zuerst an die App Gipfel & Gasse (gipfelundgasse://ort/… für Orte, sonst gipfelundgasse://anker/<anker>); geht Zenithora
   nicht in den Hintergrund, weil die App fehlt, öffnet nach kurzer Zeit die Web-Seite. Im Browser auf Android ein
   intent://-Link mit der Web-Seite als Ersatz. Format der Übergabe: 97-uebergabe.js. */
var GUG_PAKET = 'io.github.thomasaurh.gipfelundgasse';
var gugOeffne = window.ztOeffne || function (u) { location.href = u; };
var ANKER_ZEICHEN = /^[A-Za-z0-9%._~!*'()-]{1,8000}$/;
// Teil hinter dem Schema: ort/<lat>_<lon>~<Name> (versteht auch ältere Bauten) oder anker/<anker>
function gugAppPfad(href) {
  var i = String(href).indexOf('#'), anker = i < 0 ? '' : String(href).slice(i + 1);
  if (!ANKER_ZEICHEN.test(anker)) return null;
  return anker.indexOf('ort-') === 0 ? 'ort/' + anker.slice(4) : 'anker/' + anker;
}
function gugIntent(pfad, href) {
  return 'intent://' + pfad + '#Intent;scheme=gipfelundgasse;package=' + GUG_PAKET + ';S.browser_fallback_url=' + encodeURIComponent(href) + ';end';
}
// Öffnet einen Link zu Gipfel & Gasse: App, sonst Web-Seite. Liefert false, wenn der Browser den Link selbst öffnen soll.
function gugAppOeffnen(href, auchAmPc) {
  var pfad = gugAppPfad(href);
  if (pfad && IN_APP) {
    var weg = false, merk = function () { if (document.visibilityState === 'hidden') weg = true; };
    document.addEventListener('visibilitychange', merk);
    gugOeffne('gipfelundgasse://' + pfad);
    setTimeout(function () {
      document.removeEventListener('visibilitychange', merk);
      if (!weg && document.visibilityState === 'visible') window.open(href, '_blank');
    }, 1500);
    return true;
  }
  if (pfad && /Android/i.test(navigator.userAgent)) { gugOeffne(gugIntent(pfad, href)); return true; }
  if (auchAmPc) { window.open(href, '_blank', 'noopener'); return true; }
  return false;
}
document.addEventListener('click', function (ev) {
  var a = ev.target.closest ? ev.target.closest('a[href^="' + GUG + '"]') : null;
  if (!a || ev.defaultPrevented) return;
  if (gugAppOeffnen(a.href, false)) ev.preventDefault();
});
