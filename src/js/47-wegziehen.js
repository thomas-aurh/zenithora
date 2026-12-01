/* Info-Feld der Karte (nach dem Antippen einer Nadel) nach unten wegziehen wie ein Blatt am Handy. Ziehen über
   Knöpfe und Links startet nicht; zur Seite oder nach oben ziehen bricht ab. Weit genug oder schnell genug: zu. */
var ZUG = null;
function zugFeld(t) { return t && t.closest ? t.closest('.karte-info-feld') : null; }
document.addEventListener('pointerdown', function (ev) {
  var f = zugFeld(ev.target);
  if (!f || f.hidden || ev.button > 0 || ev.target.closest('a, button, select, input, textarea')) return;
  ZUG = { f: f, x: ev.clientX, y: ev.clientY, id: ev.pointerId, t: Date.now(), dy: 0, an: false };
});
document.addEventListener('pointermove', function (ev) {
  if (!ZUG || ev.pointerId !== ZUG.id) return;
  var dy = ev.clientY - ZUG.y, dx = ev.clientX - ZUG.x;
  if (!ZUG.an) {
    if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) { ZUG = null; return; }
    ZUG.an = true; ZUG.t = Date.now(); ZUG.f.classList.add('zieht');
    try { ZUG.f.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  ZUG.dy = Math.max(0, dy);
  ZUG.f.style.transform = 'translateY(' + ZUG.dy + 'px)';
  ZUG.f.style.opacity = String(Math.max(0.35, 1 - ZUG.dy / 320));
});
function zugEnde(ev) {
  if (!ZUG || ev.pointerId !== ZUG.id) return;
  var z = ZUG; ZUG = null;
  if (!z.an) return;
  z.f.classList.remove('zieht');
  z.f.style.transform = ''; z.f.style.opacity = '';
  var schnell = z.dy / Math.max(1, Date.now() - z.t) > 0.6;
  if (ev.type === 'pointerup' && (z.dy > Math.min(90, z.f.offsetHeight * 0.45) || (schnell && z.dy > 30))) karteInfoSchliessen();
}
document.addEventListener('pointerup', zugEnde);
document.addEventListener('pointercancel', zugEnde);
