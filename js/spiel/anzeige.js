// Höhe, Punkte und Stoppuhr, oben links angezeigt.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { uhr } from '../kern/uhr.js';
import { schreiben } from '../kern/grafik.js';

const zwei = (n) => String(n).padStart(2, '0');

export function zeit_text(zeit) {
  return `${zwei(Math.floor(zeit / 60000))}:${zwei(Math.floor(zeit / 1000) % 60)}.` +
    zwei(Math.floor((zeit % 1000) / 10));
}

// Zeilen untereinander mit Schatten, oben links
export function zeichneZeilen(ctx, zeilen) {
  zeilen.forEach((text, i) => {
    schreiben(ctx, text, v.groesse_hud, v.farbe_hud,
      { topleft: [v.hud_x, v.hud_y + i * (v.groesse_hud + v.hud_abstand)] });
  });
}

export class Anzeige {
  constructor() { this.zuruecksetzen(); }

  zuruecksetzen() {
    this.hoehe_max = 0;
    this.plattform_punkte = 0;
    this.meilenstein_punkte = 0;
    this.challenge_punkte = 0;
    this.zeit = 0;
    this.startzeit = 0;
    this.laeuft = false;
  }

  get meter() { return Math.trunc(this.hoehe_max / v.pixel_pro_meter); }

  get punkte() {
    return this.meter * v.punkte_pro_meter + this.plattform_punkte +
      this.meilenstein_punkte + this.challenge_punkte;
  }

  starten() {
    if (this.laeuft) return;
    this.startzeit = uhr.jetzt();
    this.laeuft = true;
  }

  // Die Höhe sinkt nie
  aktualisieren(hoehe) {
    this.hoehe_max = Math.max(this.hoehe_max, hoehe);
    if (this.laeuft) this.zeit = uhr.jetzt() - this.startzeit;
  }

  stoppen() {
    if (!this.laeuft) return;
    this.zeit = uhr.jetzt() - this.startzeit;
    this.laeuft = false;
  }

  zeit_formatieren() { return zeit_text(this.zeit); }

  zeichnen(ctx, restzeit = null) {
    const zeilen = [
      t('HOEHE: {} m', this.meter),
      t('PUNKTE: {}', this.punkte),
      t('ZEIT: {}', this.zeit_formatieren())
    ];
    if (restzeit !== null) zeilen.push(`CHALLENGE: ${Math.max(0, restzeit).toFixed(1)} s`);
    zeichneZeilen(ctx, zeilen);
  }
}
