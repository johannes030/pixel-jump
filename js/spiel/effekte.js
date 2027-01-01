// Partikel, Meldungen und Rekordlinie; die Töne kommen aus kern/ton.js.

import { maleEigen } from '../kern/assets.js';
import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { zufall } from '../kern/zufall.js';
import { klang } from '../kern/ton.js';
import { textZeichnen, roh, rgb, GOLD } from '../kern/grafik.js';

export class Effekte {
  constructor() { this.leeren(); }

  leeren() {
    this.teilchen = [];
    this.meldung = '';
    this.meldung_farbe = '#ffffff';
    this.meldung_rest = 0;
    this.wackeln_rest = 0;
  }

  // Neue Runde: Effekte löschen, Musik von vorn
  zuruecksetzen() {
    this.leeren();
    klang.musikStart();
  }

  musik_stopp() { klang.musikStopp(); }
  spiele(name) { klang.spiele(name); }

  // Text für 100 Schritte in der Mitte
  melden(text, farbe) {
    this.meldung = t(text);
    this.meldung_farbe = farbe;
    this.meldung_rest = 100;
  }

  // Teilchen: [x, y, Tempo x, Tempo y, Lebenszeit, Farbe, Schwerkraft, Stern?]
  staub(x, y, anzahl = 10, farbe = 'rgb(225,215,190)') {
    for (let i = 0; i < anzahl; i++) {
      this.teilchen.push([x + zufall.uniform(-25, 25), y, zufall.uniform(-3, 3),
        zufall.uniform(-3, -0.5), zufall.randint(15, 30), farbe, 0.2, false]);
    }
  }

  konfetti(x, y) {
    const farben = ['rgb(255,80,80)', 'rgb(80,200,255)', 'rgb(255,220,60)', 'rgb(120,240,120)'];
    for (let i = 0; i < 90; i++) {
      this.teilchen.push([x, y, zufall.uniform(-8, 8), zufall.uniform(-10, 2),
        zufall.randint(45, 90), zufall.choice(farben), 0.25, false]);
    }
  }

  sterne(x, y) {
    for (let i = 0; i < 25; i++) {
      this.teilchen.push([x, y, zufall.uniform(-5, 5), zufall.uniform(-5, 5),
        zufall.randint(30, 60), zufall.choice(['#ffffff', 'rgb(255,230,90)']), 0, true]);
    }
  }

  funken(x, y) {
    for (const farbe of [[255, 220, 60], [255, 120, 60], [90, 230, 120]]) {
      this.staub(x, y, 15, rgb(farbe));
    }
  }

  aktualisieren(versatz = 0) {
    for (const p of this.teilchen) {
      p[0] += p[2];
      p[1] += p[3] + versatz;
      p[3] += p[6];
      p[4]--;
    }
    this.teilchen = this.teilchen.filter((p) => p[4] > 0);
    if (this.meldung_rest > 0) this.meldung_rest--;
  }

  zeichnen(ctx) {
    for (const [x, y, , , leben, farbe, , stern] of this.teilchen) {
      const g = 3 + Math.floor(leben / 8);
      if (maleEigen(ctx, stern ? 'Funkelstern' : 'Funke', x - g, y - g, 2 * g, 2 * g)) continue;
      ctx.fillStyle = farbe;
      if (stern) {
        ctx.fillRect(x - g, y - 1, 2 * g, 3);
        ctx.fillRect(x - 1, y - g, 3, 2 * g);
      } else {
        ctx.fillRect(x, y, g, g);
      }
    }
    if (this.meldung_rest > 0) {
      textZeichnen(ctx, this.meldung, v.groesse_hud, this.meldung_farbe, v.breite / 2, 200);
    }
  }

  // Gestrichelte Linie auf der Höhe des Rekords
  rekordlinie(ctx, y) {
    if (!(y > -30 && y < v.hoehe)) return;
    ctx.fillStyle = GOLD;
    for (let x = 0; x < v.breite; x += 40) {
      if (!maleEigen(ctx, 'Rekordlinie', x, Math.round(y) - 2, 30, 8)) ctx.fillRect(x, Math.round(y), 22, 4);
    }
    roh(ctx, t('REKORD'), v.groesse_hud, GOLD, { bottomright: [v.breite - 20, y - 4] });
  }
}
