// Der Heißluftballon: fliegt selten vorbei. Wer ihn erwischt, wird zu einer
// sicheren Plattform weiter oben getragen.

import { v } from '../kern/variabel.js';
import { Rect, pyRound } from '../kern/rect.js';
import { zufall } from '../kern/zufall.js';
import { bild, merke, skaliert } from '../kern/assets.js';
import { flaeche, sichtbarerBereich } from '../kern/grafik.js';

// Ohne Datei wird ein Platzhalter gemalt
function ladeBallon() {
  return merke('ballon', () => {
    const quelle = bild(v.ballon_bild);
    if (quelle) {
      const rand = sichtbarerBereich(quelle);
      const breite = pyRound(rand[2] * v.ballon_hoehe / rand[3]);
      return skaliert(quelle, breite, v.ballon_hoehe, true, rand);
    }
    const c = flaeche(90, v.ballon_hoehe);
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(230,70,70)';
    ctx.beginPath();
    ctx.ellipse(45, 47, 45, 47, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgb(150,100,50)';
    ctx.fillRect(30, 106, 30, 22);
    return c;
  });
}

export class Ballon {
  constructor() {
    this.bild = ladeBallon();
    this.rect = new Rect(0, 0, this.bild.width, this.bild.height);
    this.zuruecksetzen();
  }

  zuruecksetzen() {
    this.fliegt = false;
    this.ziel = null;
    this.steigt = false;
    this.richtung = 1;
    this.x = 0;
    this.y = 0;
    this.naechster = v.ballon_ab + zufall.randint(0, 20);
  }

  // Trägt der Ballon gerade die Figur?
  get traegt() { return this.ziel !== null; }

  pausieren(meter) {
    this.fliegt = false;
    this.ziel = null;
    this.steigt = false;
    this.naechster = meter + zufall.randint(...v.ballon_pause);
  }

  // Höchste sichere Plattform in Reichweite. An Start, Ziel und
  // Meilenstein fliegt er nicht vorbei.
  suche_ziel(spieler, plattformen) {
    const darueber = plattformen
      .filter((p) => p.rect.top < spieler.rect.top - 100)
      .sort((a, b) => b.rect.top - a.rect.top);
    let ziel = null;
    for (const p of darueber) {
      if (spieler.rect.bottom - p.rect.top > v.ballon_weite) break;
      if (!['stacheln', 'fallend', 'eis'].includes(p.typ)) ziel = p;
      if (p.typ === 'start' || p.typ === 'ziel' || p.meilenstein) break;
    }
    return ziel;
  }

  aktualisieren(versatz, meter, spieler, manager, effekte) {
    if (this.traegt) return;

    if (this.steigt) {
      this.rect.y += pyRound(versatz) - v.ballon_abflug;
      if (this.rect.bottom < 0) this.pausieren(meter);
      return;
    }

    if (!this.fliegt) {
      // Während einer Challenge kommt kein Ballon
      if (meter >= this.naechster && !manager.challenge_aktiv) {
        this.fliegt = true;
        this.richtung = zufall.choice([-1, 1]);
        const halb = this.rect.width / 2;
        this.x = this.richtung > 0 ? -halb : v.breite + halb;
        // y ist die Unterkante: Korb auf Höhe der Figur
        this.y = spieler.rect.bottom - 30;
        this.rect.midbottom = [pyRound(this.x), pyRound(this.y)];
        effekte.spiele('ballon_kommt');
        effekte.melden('EIN BALLON!', 'rgb(255,160,90)');
      }
      return;
    }

    this.x += v.ballon_tempo * this.richtung;
    this.y += versatz;
    this.rect.midbottom = [pyRound(this.x), pyRound(this.y + Math.sin(this.x / 60) * 10)];

    // Einsteigen geht nur am Korb
    if (this.korb().inflate(30, 60).colliderect(spieler.rect)) {
      const ziel = this.suche_ziel(spieler, manager.plattformen);
      if (ziel !== null) {
        this.ziel = ziel;
        this.einsteigen(spieler);
        effekte.spiele('einsteigen');
        effekte.melden('GRATIS-FAHRT!', 'rgb(255,220,60)');
      }
    } else if (this.x < -this.rect.width || this.x > v.breite + this.rect.width ||
        this.rect.top > v.hoehe) {
      this.pausieren(meter);
    }
  }

  einsteigen(spieler) {
    this.rect.midbottom = [spieler.rect.centerx, spieler.rect.bottom + 8];
  }

  // Der untere Teil des Bildes
  korb() {
    const oben = pyRound(this.rect.height * v.ballon_korb_ab);
    const breite = this.rect.width >> 1;
    return new Rect(this.rect.centerx - (breite >> 1), this.rect.top + oben,
      breite, this.rect.height - oben);
  }

  // Ersetzt die Bewegung der Figur, solange sie mitfliegt
  tragen(spieler) {
    const dx = this.ziel.rect.centerx - spieler.rect.centerx;
    const dy = this.ziel.rect.top - 30 - spieler.rect.bottom;
    const abstand = Math.hypot(dx, dy);
    const anteil = abstand ? Math.min(1, v.ballon_zug / abstand) : 1;

    spieler.x += dx * anteil;
    spieler.y += dy * anteil;
    spieler.rect.x = pyRound(spieler.x);
    spieler.rect.y = pyRound(spieler.y);
    spieler.sprungkraft = 0;
    spieler.am_boden = false;
    spieler.stand_plattform = null;
    this.einsteigen(spieler);

    // Über dem Ziel absetzen
    if (abstand <= v.ballon_zug + 6) {
      this.ziel = null;
      this.steigt = true;
    }
  }

  zeichnen(ctx) {
    if (this.fliegt) ctx.drawImage(this.bild, this.rect.x, this.rect.y);
  }

  // Vorderseite des Korbs über die Figur malen: sie sitzt drin
  zeichne_korb(ctx) {
    if (!this.traegt) return;
    const k = this.korb();
    ctx.drawImage(this.bild, k.x - this.rect.x, k.y - this.rect.y, k.w, k.h, k.x, k.y, k.w, k.h);
  }
}
