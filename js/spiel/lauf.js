// Gemeinsames aller Lauf-Szenen (Endlos, Level, Turm): Tasten, Berührung,
// Knöpfe auf den Endbildern und die Hinweise oben rechts.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { Knoepfe } from '../kern/ui.js';
import { eingabe } from '../kern/eingabe.js';
import { roh } from '../kern/grafik.js';
import { szenen } from '../kern/szenen.js';

export class Lauf {
  constructor() {
    this.ui = new Knoepfe();
    // Schritte seit dem Ende: kurz geht noch kein Knopf (Finger liegt noch auf)
    this.endeSeit = 0;
  }

  get vorbei() { return false; }
  get steuerung() { return !this.vorbei; }
  zurueck() { szenen.zumHauptmenue(); }

  ereignis(e) {
    if (e.art === 'taste') {
      if (e.code === 'KeyE') {
        if (!e.wiederholung) this.neustart();
        return true;
      }
      if (e.code === 'Escape') {
        if (!e.wiederholung) this.zurueck();
        return true;
      }
    }
    if (!this.vorbei || this.endeSeit < 30) return false;
    // Nur ENTER und Maus/Finger: die Sprungtaste soll nichts auslösen
    if (e.art === 'taste' && (e.code === 'Space' || e.code === 'KeyW')) return true;
    return this.ui.ereignis(e);
  }

  zeichneEndKnoepfe(ctx, y, zurueckText = 'Zum Menü') {
    this.ui.beginne();
    this.ui.knopf(ctx, [v.breite / 2 - 320, y, 300, 60], 'Neustart', () => this.neustart());
    this.ui.knopf(ctx, [v.breite / 2 + 20, y, 300, 60], zurueckText, () => this.zurueck());
  }

  zeichneHinweis(ctx, text = 'E: Neustart   ESC: Pause   T: Ton') {
    if (eingabe.istTouch) return;
    roh(ctx, t(text), 16, v.farbe_hud, { topright: [v.breite - 100, 36] });
  }
}
