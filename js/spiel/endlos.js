// Die Endlos-Szene. Solange imSpiel false ist, ist sie das spielbare
// Hauptmenü: Die Menü-Schicht (registry.menueSchicht) zeichnet die Schilder
// und ruft starte(), wenn die Runde beginnen soll.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { pyRound } from '../kern/rect.js';
import { klang } from '../kern/ton.js';
import { eingabe } from '../kern/eingabe.js';
import { registry, registriereSzene } from '../kern/registry.js';
import { flaeche, fuelle, textZeichnen, GOLD, BLASS } from '../kern/grafik.js';
import { Lauf } from './lauf.js';
import { Spieler } from './spieler.js';
import { PlattformManager } from './plattform.js';
import { Anzeige } from './anzeige.js';
import { Effekte } from './effekte.js';
import { Wetter } from './wetter.js';
import { Ballon } from './ballon.js';
import { Himmel } from './himmel.js';
import { bestwert, speichern } from './spielerdaten.js';

export class Endlos extends Lauf {
  constructor() {
    super();
    this.anzeige = new Anzeige();
    this.effekte = new Effekte();
    this.wetter = new Wetter();
    this.ballon = new Ballon();
    this.himmel = new Himmel();
    this.letztesBild = flaeche(v.breite, v.hoehe);
  }

  get schicht() { return registry.menueSchicht; }
  get vorbei() { return this.game_over; }
  get steuerung() { return !this.game_over; }
  get pausierbar() { return this.imSpiel && !this.game_over; }
  get ohneSymbole() { return false; }

  betreten() { this.neustart(); }

  // Nach einem Menü darüber: vielleicht wurde der Skin gewechselt
  wieder() {
    if (this.spieler.skin !== v.skin) this.spieler.setzeSkin(v.skin);
    this.schicht?.wieder?.(this);
  }

  neustart() {
    this.imSpiel = false;
    this.game_over = false;
    this.spieler = new Spieler();
    // Eine noch gehaltene Sprungtaste zählt nicht
    this.spieler.sprungtaste = true;
    // Am Handy bleibt der Parcours in der Mitte, außen liegen die Daumen
    this.manager = new PlattformManager(undefined, {
      weite: v.weite_zufall, rand: eingabe.istTouch ? v.rand_finger : 20, wechseln: true
    });
    this.kamera = 0;
    this.anzeige.zuruecksetzen();
    this.effekte.zuruecksetzen();
    this.wetter.zuruecksetzen();
    this.ballon.zuruecksetzen();
    this.himmel.zuruecksetzen();
    this.rekord_gemeldet = false;
    this.ende_behandelt = false;
    this.neuer_rekord = false;
    this.lauf_getrickst = v.entwickler;
    this.endeSeit = 0;
    this.schicht?.neustart?.(this);
  }

  // Aus dem Menü in die Runde
  starte() {
    if (this.imSpiel) return;
    this.imSpiel = true;
  }

  ereignis(e) {
    if (!this.imSpiel) {
      // Im Menü: ESC tut nichts, alles andere darf die Schicht haben
      if (this.schicht?.ereignis?.(e, this)) return true;
      if (e.art === 'taste' && e.code === 'KeyE') {
        this.neustart();
        return true;
      }
      return false;
    }
    return super.ereignis(e);
  }

  schritt() {
    if (v.entwickler) this.lauf_getrickst = true;
    if (!this.game_over) this.spielschritt();
    else this.endschritt();
  }

  spielschritt() {
    const { spieler, manager, anzeige, effekte, ballon, wetter } = this;
    const warAmBoden = spieler.am_boden;
    const warChallenge = manager.challenge_aktiv;
    const vorherChallenge = anzeige.challenge_punkte;
    const vorherMeilenstein = anzeige.meilenstein_punkte;
    let versatz = 0;
    let stacheln = false;

    if (ballon.traegt) {
      ballon.tragen(spieler);
      if (!ballon.traegt) effekte.spiele('absetzen');
    } else {
      const warPlatte = spieler.rutsch_platte;
      stacheln = spieler.bewegen(eingabe.tasten(), this.imSpiel ? manager.plattformen : [],
        v.boden_y + this.kamera, { anzeige, manager, wind: wetter.wind });
      if (spieler.rutsch_platte !== null && spieler.rutsch_platte !== warPlatte) {
        effekte.spiele('rutschen');
      }
    }

    if (warAmBoden && spieler.sprungkraft < 0) {
      effekte.spiele('sprung');
      effekte.staub(...spieler.rect.midbottom, 6);
    } else if (!warAmBoden && spieler.am_boden) {
      effekte.spiele('landung');
      effekte.staub(...spieler.rect.midbottom);
    }

    if (!this.imSpiel) this.schicht?.schritt?.(this);
    if (stacheln) this.game_over = true;

    if (this.imSpiel && !this.game_over) {
      versatz = Math.max(0, v.kamera_hoehe - spieler.rect.top);
      if (versatz) {
        spieler.verschieben(versatz);
        this.kamera += versatz;
      }
      manager.aktualisieren(versatz, anzeige.meter, 1 / 60);
      anzeige.starten();
      anzeige.aktualisieren(Math.max(0, v.boden_y + this.kamera - spieler.rect.bottom));
      wetter.aktualisieren(anzeige.meter, effekte);
      ballon.aktualisieren(versatz, anzeige.meter, spieler, manager, effekte);
      manager.challenge_pruefen();

      if (anzeige.challenge_punkte > vorherChallenge) {
        effekte.spiele('geschafft');
        effekte.konfetti(...spieler.rect.midtop);
        effekte.melden('CHALLENGE GESCHAFFT!', 'rgb(90,230,120)');
      } else if (warChallenge && !manager.challenge_aktiv) {
        effekte.spiele('verpasst');
        effekte.melden('ZEIT ABGELAUFEN', 'rgb(255,90,90)');
      } else if (manager.challenge_aktiv && !warChallenge) {
        effekte.spiele('start');
        effekte.melden('CHALLENGE! AB ZUM ZIEL', 'rgb(255,220,60)');
      }
      if (anzeige.meilenstein_punkte > vorherMeilenstein) {
        effekte.spiele('meilenstein');
        effekte.sterne(...spieler.rect.midtop);
      }
      if (!this.rekord_gemeldet && !this.lauf_getrickst &&
          bestwert.hoehe > 0 && bestwert.hoehe < anzeige.hoehe_max) {
        this.rekord_gemeldet = true;
        effekte.spiele('rekord');
        effekte.funken(...spieler.rect.midtop);
        effekte.melden('NEUER REKORD!', GOLD);
      }

      // Game Over beim Herunterfallen
      if (spieler.rect.top > v.hoehe) {
        if (v.entwickler) spieler.hochschleudern();
        else this.game_over = true;
      }
    }

    effekte.aktualisieren(versatz);
    this.himmel.aktualisieren(versatz, this.kamera);
  }

  endschritt() {
    const { anzeige, effekte } = this;
    this.endeSeit++;
    anzeige.stoppen();
    if (this.ende_behandelt) {
      if (effekte.wackeln_rest > 0) effekte.wackeln_rest--;
      return;
    }
    // Einmal pro Runde: Rekord speichern, Wackeln starten
    this.ende_behandelt = true;
    this.neuer_rekord = !this.lauf_getrickst && anzeige.punkte > bestwert.punkte;
    if (!this.lauf_getrickst) {
      bestwert.punkte = Math.max(bestwert.punkte, anzeige.punkte);
      bestwert.hoehe = Math.max(bestwert.hoehe, anzeige.hoehe_max);
      speichern();
    }
    effekte.musik_stopp();
    effekte.spiele('ende');
    effekte.wackeln_rest = 30;
    this.zeichneWelt(this.letztesBild.getContext('2d'));
  }

  zeichneWelt(ctx) {
    const { spieler, effekte, ballon } = this;
    this.himmel.zeichnen(ctx);
    if (this.imSpiel) {
      this.manager.zeichnen(ctx);
      if (bestwert.hoehe > 0) {
        effekte.rekordlinie(ctx, v.boden_y + this.kamera - bestwert.hoehe);
      }
      ballon.zeichnen(ctx);
    } else {
      this.schicht?.zeichnen?.(ctx, this);
    }
    spieler.zeichnen(ctx);
    if (this.imSpiel) {
      ballon.zeichne_korb(ctx);
      this.wetter.zeichnen(ctx);
    }
    effekte.zeichnen(ctx);
  }

  zeichnen(ctx) {
    const mitte = v.breite / 2;
    if (!this.game_over) {
      this.zeichneWelt(ctx);
      if (this.imSpiel) {
        this.anzeige.zeichnen(ctx, this.manager.restzeit());
        this.zeichneHinweis(ctx);
      }
      if (v.entwickler) {
        textZeichnen(ctx, 'ENTWICKLERMODUS', 16, 'rgb(255,80,80)', v.breite - 170, 90);
      }
      return;
    }

    const rest = this.effekte.wackeln_rest;
    if (!this.ende_behandelt || rest > 0) {
      // Letztes Spielbild wackelt kurz und wird rot
      const staerke = rest >> 1;
      const wurf = () => pyRound(Math.random() * 2 * staerke - staerke);
      fuelle(ctx, 'rgb(120,0,0)', 0, 0, v.breite, v.hoehe);
      ctx.globalAlpha = 190 / 255;
      ctx.drawImage(this.letztesBild, wurf(), wurf());
      ctx.globalAlpha = 1;
      return;
    }

    const h = v.hoehe / 2;
    fuelle(ctx, 'rgb(20,20,20)', 0, 0, v.breite, v.hoehe);
    textZeichnen(ctx, v.text_gameover, v.groesse_gameover, v.farbe_gameover, mitte, h - 200);
    if (!eingabe.istTouch) {
      textZeichnen(ctx, v.text_neustart, v.groesse_neustart, v.farbe_neustart, mitte, h - 90);
    }
    const a = this.anzeige;
    textZeichnen(ctx, t('Punkte: {}\nHoehe: {} m\nZeit: {}', a.punkte, a.meter, a.zeit_formatieren()),
      v.groesse_neustart, v.farbe_neustart, mitte, h - 20);
    textZeichnen(ctx, this.neuer_rekord ? 'NEUER REKORD!' : 
      t('Rekord: {} Punkte, {} m', bestwert.punkte, Math.trunc(bestwert.hoehe / v.pixel_pro_meter)),
      v.groesse_neustart, GOLD, mitte, h + 120);
    this.zeichneEndKnoepfe(ctx, h + 200);
    if (!eingabe.istTouch) textZeichnen(ctx, 'ESC: Menü', 20, BLASS, mitte, h + 300);
  }

  verlassen() { klang.musikStopp(); }
}

registriereSzene('endlos', () => new Endlos());
