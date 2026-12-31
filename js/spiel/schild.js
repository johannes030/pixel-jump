// Die Schilder im Menü. Ein Schild wird durch Berühren mit der Figur ausgelöst.

import { v } from '../kern/variabel.js';
import { Rect } from '../kern/rect.js';
import { bild, merke, skaliert } from '../kern/assets.js';
import { schreiben, fuelle, WEISS } from '../kern/grafik.js';
import { t } from '../kern/sprache.js';

export class Schild {
  // datei null oder fehlend: Platzhalter mit Text
  constructor(x, y, datei, text = '') {
    this.datei = datei;
    this.text = text;
    this.rect = new Rect(x, y, v.bild_breite, v.bild_hoehe)
      .inflate(v.hitbox_breite, v.hitbox_hoehe);
    this.sichtbar = true;
    this.beruehrt = false;
  }

  // true nur beim Beginn einer Berührung
  neuBeruehrt(spielerRect) {
    const jetzt = spielerRect.colliderect(this.rect);
    const neu = jetzt && !this.beruehrt;
    this.beruehrt = jetzt;
    return neu && this.sichtbar;
  }

  zeichnen(ctx) {
    if (!this.sichtbar) return;
    const [mx, my] = this.rect.center;
    const quelle = this.datei && bild(this.datei);
    if (quelle) {
      const b = merke(`schild|${this.datei}`, () => skaliert(quelle, v.bild_breite, v.bild_hoehe));
      ctx.drawImage(b, mx - (b.width >> 1), my - (b.height >> 1));
    } else {
      fuelle(ctx, WEISS, mx - 70, my - 70, 140, 140);
      fuelle(ctx, 'rgb(90,90,110)', mx - 66, my - 66, 132, 132);
      schreiben(ctx, t(this.text), 20, WEISS, { center: [mx, my] });
    }
  }
}
