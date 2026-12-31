// Pause im laufenden Spiel: ESC/P, der Pause-Knopf oder wenn das Fenster
// nicht mehr vorne ist. Danach zählt ein Countdown von 3 herunter.
// Solange sie offen ist, bekommt die Szene keine Schritte (die Spieluhr steht).

import { v } from './variabel.js';
import { t } from './sprache.js';
import { klang } from './ton.js';
import { einstellungen } from './einstellungen.js';
import { eingabe } from './eingabe.js';
import { Knoepfe } from './ui.js';
import { flaeche, fuelle, schreiben, umrissText, GOLD, WEISS } from './grafik.js';

const COUNTDOWN = 180;   // Schritte

export const pause = {
  offen: false,
  countdown: null,
  bild: null,
  ui: new Knoepfe(),
  szene: null,
  zumMenue: null,

  oeffnen(canvas, szene, zumMenue) {
    this.offen = true;
    this.szene = szene;
    this.zumMenue = zumMenue;
    this.countdown = null;
    this.bild ??= flaeche(v.breite, v.hoehe);
    this.bild.getContext('2d').drawImage(canvas, 0, 0);
    this.ui.wahl = 0;
    this.ui.liste = [];
    klang.pause(true);
    eingabe.loslassen();
  },

  schliessen() {
    if (!this.offen) return;
    this.offen = false;
    this.countdown = null;
    klang.pause(false);
    eingabe.loslassen();
  },

  weiter() {
    this.countdown = COUNTDOWN;
  },

  // Fenster weg: auch der Countdown bricht ab
  anhalten() {
    this.countdown = null;
  },

  ereignis(e) {
    if (e.art === 'taste') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.countdown === null) this.weiter();
        else this.countdown = null;
        return;
      }
      if (e.code === 'KeyE' && this.countdown === null && this.szene.neustart &&
          this.szene.mitNeustart !== false) {
        this.schliessen();
        this.szene.neustart();
        return;
      }
    }
    if (this.countdown === null) this.ui.ereignis(e);
  },

  schritt() {
    if (this.countdown !== null && --this.countdown <= 0) this.schliessen();
  },

  zeichnen(ctx) {
    ctx.drawImage(this.bild, 0, 0);
    const mitte = v.breite / 2;
    if (this.countdown !== null) {
      umrissText(ctx, String(Math.ceil(this.countdown / 60)), 48, GOLD, mitte, v.hoehe / 2);
      return;
    }
    fuelle(ctx, 'rgba(0,0,0,0.5)', 0, 0, v.breite, v.hoehe);
    umrissText(ctx, 'PAUSE', 48, GOLD, mitte, 130);
    // Schon übersetzt, z. B. welches Steuergerät fehlt
    if (this.szene.pause_hinweis) schreiben(ctx, this.szene.pause_hinweis, 16, WEISS, { center: [mitte, 192] });

    const knoepfe = [['Weiter', () => this.weiter()]];
    if (this.szene.neustart && this.szene.mitNeustart !== false) {
      knoepfe.push(['Neustart', () => { this.schliessen(); this.szene.neustart(); }]);
    }
    knoepfe.push([v.ton_an ? 'Ton: an' : 'Ton: aus', () => {
      v.ton_an = !v.ton_an;
      einstellungen.speichern();
    }]);
    if (eingabe.istTouch) {
      knoepfe.push(['Seiten tauschen', () => {
        v.touch_getauscht = !v.touch_getauscht;
        einstellungen.speichern();
      }]);
    }
    knoepfe.push(['Zum Menü', () => { this.schliessen(); this.zumMenue(); }]);

    this.ui.beginne();
    knoepfe.forEach(([text, aktion], i) => {
      this.ui.knopf(ctx, [mitte - 210, 220 + i * 80, 420, 60], text, aktion,
        { gewaehlt: i === this.ui.wahl, stufe: 6 });
    });
    const hinweis = eingabe.istTouch
      ? (v.touch_getauscht
        ? 'Laufen: rechts ziehen   Springen: links tippen'
        : 'Laufen: links ziehen   Springen: rechts tippen')
      : 'W/S wählen   ENTER bestätigen   ESC weiter';
    umrissText(ctx, t(hinweis), 20, WEISS, mitte, 730);
  }
};
