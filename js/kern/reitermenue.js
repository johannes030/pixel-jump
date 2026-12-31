// Die Menü-Szene 'menue' mit Reitern. Reiter melden sich mit
// registriereReiter() an. szenen.oeffne('menue', {reiter: id})

import { v } from './variabel.js';
import { reiter, registriereSzene } from './registry.js';
import { szenen } from './szenen.js';
import { Knoepfe } from './ui.js';
import { fuelle, umrissText, ROT, STEIN } from './grafik.js';

let zuletzt = null;

class ReiterMenue {
  constructor() {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    this.meldung = '';
    this.plaene = [...reiter.values()].sort((a, b) => a.reihenfolge - b.reihenfolge);
    this.reiter = new Map();
    this.id = null;
    this.ctx = null;
  }

  betreten(daten) {
    this.zeige(daten?.reiter ?? zuletzt ?? this.plaene[0]?.id);
  }

  get aktiv() { return this.reiter.get(this.id); }
  get tippt() { return !!this.aktiv?.tippt; }

  zeige(id) {
    const plan = reiter.get(id) ?? this.plaene[0];
    if (!plan) return;
    this.aktiv?.schliessen?.();
    zuletzt = this.id = plan.id;
    if (!this.reiter.has(plan.id)) this.reiter.set(plan.id, plan.erzeuge(this));
    this.meldung = '';
    this.ui.liste = [];
    this.ui.wahl = -1;
    this.aktiv.oeffnen?.(this);
  }

  schliesse() { szenen.schliesse(); }
  verlassen() { this.aktiv?.schliessen?.(); }

  // Für Reiter: ein Knopf [x, y, w, h]
  knopf(kasten, text, aktion, opts) {
    this.ui.knopf(this.ctx, kasten, text, aktion, opts);
  }

  schritt() { this.aktiv?.aktualisieren?.(this); }

  zeichnen(ctx) {
    this.ctx = ctx;
    fuelle(ctx, 'rgb(35,45,85)', 0, 0, v.breite, v.hoehe);
    this.ui.beginne();

    const breite = Math.min(280, Math.floor(1380 / Math.max(1, this.plaene.length)) - 10);
    this.plaene.forEach((plan, i) => {
      this.knopf([20 + i * (breite + 10), 16, breite, 52], plan.titel, () => this.zeige(plan.id),
        { gewaehlt: plan.id === this.id });
    });
    this.knopf([v.breite - 80, 16, 60, 52], 'X', () => this.schliesse(), { farben: ROT });
    fuelle(ctx, `rgb(${STEIN[2]})`, 0, 76, v.breite, 4);

    this.aktiv?.zeichnen(ctx, this);

    if (this.meldung) umrissText(ctx, this.meldung, 16, 'rgb(255,225,120)', v.breite / 2, 772);
  }

  ereignis(e) {
    if (this.aktiv?.ereignis?.(e, this)) return true;
    if (e.art === 'taste' && e.code === 'Tab' && this.plaene.length) {
      const i = this.plaene.findIndex((p) => p.id === this.id);
      this.zeige(this.plaene[(i + 1) % this.plaene.length].id);
      return true;
    }
    if (e.art === 'taste' && e.code === 'Escape') {
      this.schliesse();
      return true;
    }
    return this.ui.ereignis(e);
  }
}

registriereSzene('menue', () => new ReiterMenue());
