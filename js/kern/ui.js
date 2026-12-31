// Knöpfe im Spielbild. Sie werden beim Zeichnen angemeldet und gehen mit
// Maus, Finger und Tastatur (WASD/Pfeile wählen, ENTER/Leertaste drücken).
//
//   zeichnen(ctx) { this.ui.beginne(); this.ui.knopf(ctx, [x, y, w, h], 'Text', () => ...); }
//   ereignis(e)   { return this.ui.ereignis(e); }
//
// Die Aktion läuft direkt im Ereignis (wichtig für Tastatur, Teilen, Datei).

import { klotz, schreiben, textBreite, STEIN, ORANGE, WEISS } from './grafik.js';
import { t } from './sprache.js';

const RICHTUNG = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1]
};

const drin = ([x, y, w, h], px, py) => px >= x && px < x + w && py >= y && py < y + h;

export class Knoepfe {
  constructor() {
    this.liste = [];
    this.wahl = -1;
    this.unterZeiger = -1;
    this.gedrueckt = null;
  }

  // Zu Beginn jedes Zeichnens
  beginne() { this.liste = []; }

  // opts: farben, gewaehlt, groesse, stufe, roh (Text nicht übersetzen),
  // unsichtbar (nur die Fläche anmelden)
  knopf(ctx, kasten, text, aktion, opts = {}) {
    const nr = this.liste.length;
    this.liste.push({ kasten, aktion });
    const aktiv = nr === this.wahl || nr === this.unterZeiger;
    if (opts.unsichtbar) {
      if (aktiv) {
        ctx.strokeStyle = WEISS;
        ctx.lineWidth = 3;
        ctx.strokeRect(...kasten);
      }
      return;
    }
    klotz(ctx, kasten, opts.farben ?? (opts.gewaehlt ? ORANGE : STEIN), opts.stufe ?? 5, aktiv);
    if (nr === this.wahl) {
      ctx.strokeStyle = WEISS;
      ctx.lineWidth = 3;
      ctx.strokeRect(kasten[0] - 3, kasten[1] - 3, kasten[2] + 6, kasten[3] + 6);
    }
    if (!text) return;
    let beschriftung = opts.roh ? text : t(text);
    let groesse = opts.groesse ?? 20;
    // Zu lange Texte werden kleiner
    while (groesse > 9 && textBreite(ctx, beschriftung, groesse) > kasten[2] - 16) groesse -= 2;
    schreiben(ctx, beschriftung, groesse, WEISS,
      { center: [kasten[0] + kasten[2] / 2, kasten[1] + kasten[3] / 2 + 1] });
  }

  _bei(x, y) {
    for (let i = this.liste.length - 1; i >= 0; i--) {
      if (drin(this.liste[i].kasten, x, y)) return i;
    }
    return -1;
  }

  // true, wenn das Ereignis verbraucht ist
  ereignis(e) {
    if (e.art === 'zeiger_bewegt') {
      if (e.zeiger === 'mouse') {
        this.unterZeiger = this._bei(e.x, e.y);
        if (this.unterZeiger >= 0) this.wahl = -1;
      }
      return false;
    }
    if (e.art === 'zeiger_runter') {
      const nr = this._bei(e.x, e.y);
      this.gedrueckt = nr >= 0 && e.knopf === 0 ? { nr, id: e.id } : null;
      return nr >= 0;
    }
    if (e.art === 'zeiger_hoch') {
      const g = this.gedrueckt;
      if (!g || g.id !== e.id) return false;
      this.gedrueckt = null;
      const k = this.liste[g.nr];
      if (k && drin(k.kasten, e.x, e.y)) k.aktion?.();
      return true;
    }
    if (e.art !== 'taste' || !this.liste.length) return false;
    if (RICHTUNG[e.code]) {
      this._waehle(...RICHTUNG[e.code]);
      return true;
    }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') &&
        this.wahl >= 0 && this.wahl < this.liste.length && !e.wiederholung) {
      this.liste[this.wahl].aktion?.();
      return true;
    }
    return false;
  }

  // Den nächsten Knopf in dieser Richtung wählen
  _waehle(dx, dy) {
    if (this.wahl < 0 || this.wahl >= this.liste.length) {
      this.wahl = 0;
      return;
    }
    const mitte = ([x, y, w, h]) => [x + w / 2, y + h / 2];
    const [ax, ay] = mitte(this.liste[this.wahl].kasten);
    let beste = -1, wert = Infinity;
    this.liste.forEach((k, i) => {
      const [bx, by] = mitte(k.kasten);
      const vor = (bx - ax) * dx + (by - ay) * dy;
      if (i === this.wahl || vor <= 4) return;
      const quer = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
      if (vor + quer * 2.5 < wert) {
        wert = vor + quer * 2.5;
        beste = i;
      }
    });
    if (beste >= 0) this.wahl = beste;
  }
}
