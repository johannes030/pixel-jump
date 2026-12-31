// Die Spielfigur: Laufen, Springen, Schwerkraft und Landen (spieler.py).

import { v } from '../kern/variabel.js';
import { Rect, pyRound } from '../kern/rect.js';
import { figur } from '../kern/skins.js';

// Die Figur hat zwei Positionen: x/y als Kommazahl für die genaue Rechnung
// und rect (ganze Zahlen) für Kollisionen
export class Spieler {
  constructor(skin = v.skin, breite = v.breite) {
    this.breite = breite;
    this.setzeSkin(skin);

    this.rect = new Rect(300, 500, v.bild_breite, v.bild_hoehe)
      .inflate(v.spieler_hitbox_breite, v.hitbox_hoehe);
    this.rect.bottom = v.boden_y;

    this.x = this.rect.x;
    this.y = this.rect.y;

    // Senkrechtes Tempo: negativ = nach oben
    this.sprungkraft = 0;
    this.am_boden = false;
    this.sprungtaste = false;
    this.stand_plattform = null;
    // Waagerechtes Tempo, wichtig zum Rutschen auf Eis
    this.tempo_x = 0;
    this.rutsch_platte = null;
    this.rutsch_richtung = 1;
  }

  // Bild wechseln, die Hitbox bleibt bei allen Skins gleich
  setzeSkin(datei) {
    this.skin = datei;
    const f = figur(datei);
    this.bild = f.bild;
    this.fuss_rand = f.fussRand;
  }

  // Mitten auf eine Plattform stellen
  stelleAuf(mitte, unten) {
    this.rect.midbottom = [mitte, unten];
    this.x = this.rect.x;
    this.y = this.rect.y;
  }

  // tasten: {links, rechts, springen}. Ein Aufruf je Schritt.
  // Gibt true zurück, wenn man auf Stacheln gelandet ist (= Game Over).
  bewegen(tasten, plattformen, bodenY, { anzeige = null, manager = null, wind = 0 } = {}) {
    let eis = this.stand_plattform;
    if (eis !== null && eis.typ !== 'eis') eis = null;

    // Neu auf dem Eis: man rutscht in Laufrichtung weiter
    if (eis !== null && eis !== this.rutsch_platte) {
      if (Math.abs(this.tempo_x) > 0.5) this.rutsch_richtung = this.tempo_x > 0 ? 1 : -1;
      else this.rutsch_richtung = eis.richtung;
    }
    this.rutsch_platte = eis;

    // Eine bewegte Plattform nimmt die Figur mit
    if (this.stand_plattform !== null) {
      const p = this.stand_plattform;
      if (plattformen.includes(p)) {
        this.x += p.bewegung_x;
        this.y += p.bewegung_y;
        this.rect.x = pyRound(this.x);
        this.rect.y = pyRound(this.y);
      }
      this.stand_plattform = null;
    }

    // Links und rechts
    const wunsch = ((tasten.rechts ? 1 : 0) - (tasten.links ? 1 : 0)) * v.bewegung;

    if (eis !== null) {
      this.tempo_x += (wunsch - this.tempo_x) * v.eis_griff +
        this.rutsch_richtung * v.eis_schub;
    } else {
      this.tempo_x = wunsch;
    }
    this.x += this.tempo_x;

    // Wind schiebt nur in der Luft
    if (!this.am_boden) this.x += wind;

    this.x = Math.max(0, Math.min(this.breite - this.rect.width, this.x));
    this.rect.x = pyRound(this.x);

    // Springen nur vom Boden und nur bei neuem Tastendruck
    if (tasten.springen && this.am_boden && !this.sprungtaste) {
      this.sprungkraft = v.sprungkraft;
      this.am_boden = false;
    }
    this.sprungtaste = !!tasten.springen;

    const vorherUnten = this.rect.bottom;

    // Schwerkraft
    this.y += this.sprungkraft;
    this.rect.y = pyRound(this.y);
    this.sprungkraft += v.sprungmultiplikator;
    this.am_boden = false;

    // Landen kann man nur, während man fällt
    if (this.sprungkraft < 0) return false;

    // Die oberste Plattform, bei gleicher Höhe die mit der größten Überdeckung
    let p = null, deckung = 0;
    for (const q of plattformen) {
      const flaeche = q.rect.top;
      if (!(this.rect.right > q.rect.left && this.rect.left < q.rect.right)) continue;
      if (!(vorherUnten <= flaeche && this.rect.bottom >= flaeche)) continue;
      const d = Math.min(this.rect.right, q.rect.right) - Math.max(this.rect.left, q.rect.left);
      if (p === null || flaeche < p.rect.top || (flaeche === p.rect.top && d > deckung)) {
        p = q;
        deckung = d;
      }
    }

    if (p !== null) {
      if (p.typ === 'stacheln' && !v.entwickler) {
        this.rect.bottom = p.rect.top;
        this.y = this.rect.y;
        return true;
      }
      this.rect.bottom = p.rect.top;
      this.y = this.rect.y;
      this.sprungkraft = 0;
      this.am_boden = true;
      this.stand_plattform = p;
      p.beruehrt();

      // Jede Plattform gibt nur einmal Punkte
      if (anzeige !== null && !p.belohnt) {
        p.belohnt = true;
        anzeige.plattform_punkte += v.punkte_pro_plattform;
      }
      manager?.landung(p, anzeige);
    } else if (vorherUnten <= bodenY && bodenY <= this.rect.bottom) {
      this.rect.bottom = bodenY;
      this.y = this.rect.y;
      this.sprungkraft = 0;
      this.am_boden = true;
    }
    return false;
  }

  // Schiebt die Figur mit, wenn die Kamera nach oben geht
  verschieben(versatz) {
    this.y += versatz;
    this.rect.y = pyRound(this.y);
  }

  // Im Entwicklermodus: nicht sterben, sondern wieder hochschleudern
  hochschleudern() {
    this.rect.bottom = v.hoehe;
    this.y = this.rect.y;
    this.sprungkraft = -30;
    this.stand_plattform = null;
  }

  // Bild so setzen, dass die Füße unten an der Hitbox stehen
  zeichnen(ctx) {
    ctx.drawImage(this.bild, this.rect.centerx - (this.bild.width >> 1),
      this.rect.bottom + this.fuss_rand - this.bild.height);
  }
}
