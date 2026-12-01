/* Gipfel & Gasse am Handy direkt in der App öffnen. Links zu Gipfel & Gasse zeigen auf die Web-Seite
   (…/gipfel-und-gasse/#ort-<lat>_<lon>~<Name>). In der Android-App von Zenithora geht der Link zuerst an
   gipfelundgasse://ort/… (Intent-Filter der App Gipfel & Gasse); geht Zenithora nicht in den Hintergrund, weil die App
   fehlt, öffnet nach kurzer Zeit die Web-Seite. Im Browser auf Android ein intent://-Link mit der Web-Seite als Ersatz. */
var GUG_PAKET = 'io.github.thomasaurh.gipfelundgasse';
var gugOeffne = window.ztOeffne || function (u) { location.href = u; };
function gugAppTeil(href) { var i = String(href).indexOf('#ort-'); return i < 0 ? null : String(href).slice(i + 5); }
function gugIntent(teil, href) {
  return 'intent://ort/' + teil + '#Intent;scheme=gipfelundgasse;package=' + GUG_PAKET + ';S.browser_fallback_url=' + encodeURIComponent(href) + ';end';
}
document.addEventListener('click', function (ev) {
  var a = ev.target.closest ? ev.target.closest('a[href^="' + GUG + '"]') : null;
  if (!a || ev.defaultPrevented) return;
  var teil = gugAppTeil(a.href);
  if (!teil) return;
  if (IN_APP) {
    ev.preventDefault();
    var weg = false, merk = function () { if (document.visibilityState === 'hidden') weg = true; };
    document.addEventListener('visibilitychange', merk);
    gugOeffne('gipfelundgasse://ort/' + teil);
    setTimeout(function () {
      document.removeEventListener('visibilitychange', merk);
      if (!weg && document.visibilityState === 'visible') window.open(a.href, '_blank');
    }, 1500);
  } else if (/Android/i.test(navigator.userAgent)) {
    ev.preventDefault();
    gugOeffne(gugIntent(teil, a.href));
  }
});
