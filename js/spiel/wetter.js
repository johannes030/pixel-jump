// Wetter: Windböen und Schneesturm. Gezählt wird in Schritten.

import { eigen, maleEigen } from '../kern/assets.js';
import { v } from '../kern/variabel.js';
import { zufall } from '../kern/zufall.js';

const WARTEN = 0, WARNUNG = 1, WEHT = 2;

// Liegt diese Höhe in einer Schneezone?
export function ist_schnee(meter) {
  if (meter < v.schnee_ab) return false;
  return (meter - v.schnee_ab) % v.schnee_periode < v.schnee_laenge;
}

export class Wetter {
  constructor() { this.zuruecksetzen(); }

  zuruecksetzen() {
    this.phase = WARTEN;
    this.rest = zufall.randint(...v.wind_pause);
    this.richtung = 1;
    this.schnee = false;
    this.streifen = [];
    this.flocken = [];
  }

  // Seitlicher Schub in Pixeln pro Schritt (0 = windstill)
  get wind() { return this.phase === WEHT ? this.richtung * v.wind_staerke : 0; }

  aktualisieren(meter, effekte) {
    const schnee = ist_schnee(meter);
    if (schnee && !this.schnee) {
      effekte.spiele('schnee');
      effekte.melden('SCHNEESTURM!', 'rgb(200,235,255)');
    }
    this.schnee = schnee;

    if (meter >= v.wind_ab && --this.rest <= 0) {
      if (this.phase === WARTEN) {
        this.phase = WARNUNG;
        this.rest = v.wind_warnung;
        this.richtung = zufall.choice([-1, 1]);
        effekte.melden(`WIND ${this.richtung > 0 ? '>>>' : '<<<'}`, '#ffffff');
      } else if (this.phase === WARNUNG) {
        this.phase = WEHT;
        effekte.spiele('wind');
        this.rest = v.wind_dauer;
      } else {
        this.phase = WARTEN;
        this.rest = zufall.randint(...v.wind_pause);
      }
    }

    if (this.phase !== WARTEN) {
      for (let i = 0; i < (this.phase === WEHT ? 3 : 1); i++) {
        this.streifen.push([this.richtung > 0 ? 0 : v.breite, zufall.randint(0, v.hoehe)]);
      }
    }
    for (const s of this.streifen) s[0] += 22 * this.richtung;
    this.streifen = this.streifen.filter((s) => s[0] > -60 && s[0] < v.breite + 60);

    if (this.schnee) {
      for (let i = 0; i < 3; i++) {
        this.flocken.push([zufall.randint(0, v.breite), 0, zufall.uniform(2, 5)]);
      }
    }
    for (const f of this.flocken) {
      f[0] += this.wind * 2 + zufall.uniform(-1, 1);
      f[1] += f[2];
    }
    this.flocken = this.flocken.filter((f) => f[1] < v.hoehe);
  }

  zeichnen(ctx) {
    ctx.fillStyle = 'rgb(235,245,255)';
    for (const [x, y] of this.streifen) {
      if (!maleEigen(ctx, 'Wind', x, y - 4, 40, 8)) ctx.fillRect(x, y - 1, 40, 2);
    }
    ctx.fillStyle = '#ffffff';
    if (eigen('Schneeflocke')) {
      for (const [x, y, r] of this.flocken) maleEigen(ctx, 'Schneeflocke', x - r * 1.5, y - r * 1.5, r * 3, r * 3);
      return;
    }
    ctx.beginPath();
    for (const [x, y, r] of this.flocken) {
      ctx.moveTo(x + r, y);
      ctx.arc(x | 0, y | 0, r | 0, 0, 6.3);
    }
    ctx.fill();
  }
}
