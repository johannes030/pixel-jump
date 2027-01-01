// Ein gebautes Level spielen: nur die gebauten Plattformen, kein Boden, kein
// Wetter, kein Ballon, kein Höhen-Rekord. Gemerkt wird nur die Bestzeit je
// Level samt Weg für den Geist (level_spiel.py).
//
// szenen.oeffne/wechsle('level', {id})                 ein gespeichertes Level
// szenen.oeffne('level', {level, zurueck, hinweis})    Testen im Editor:
//                                  ohne Ton und Bestzeit, zurueck() beendet

import { erklaere } from '../zwei/anleitung.js';
import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { klang } from '../kern/ton.js';
import { eingabe } from '../kern/eingabe.js';
import { registriereSzene } from '../kern/registry.js';
import { textZeichnen, fuelle, schreiben, GOLD, WEISS, BLASS } from '../kern/grafik.js';
import { Lauf } from './lauf.js';
import { Spieler } from './spieler.js';
import { Plattform } from './plattform.js';
import { Anzeige, zeit_text, zeichneZeilen } from './anzeige.js';
import { Effekte } from './effekte.js';
import { Himmel } from './himmel.js';
import * as level_daten from './level_daten.js';
import * as bestzeiten from './bestzeiten.js';
import * as level_geister from './level_geister.js';
import { aufbau } from './level_physik.js';
import * as belohnungen from '../menue/belohnungen.js';

// Kein Boden: wer herunterfällt, ist raus
const KEIN_BODEN = 1e9;
// Dort erscheint der Start, wenn er weit oben liegt
const START_BILD_Y = 550;
export const GEIST_DECKKRAFT = 100 / 255;

// Letzte Stelle in einer aufsteigenden Liste, die <= wert ist
export function letzteBis(liste, wert, schluessel = (x) => x) {
  let a = 0, b = liste.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (schluessel(liste[m]) <= wert) a = m + 1;
    else b = m;
  }
  return Math.max(0, a - 1);
}

// Steht für den PlattformManager: Spieler.bewegen meldet hier Landungen
class LevelPlattformen {
  constructor(platten, kamera) {
    this.geschafft = false;
    this.start = null;
    this.plattformen = platten.map((d) => {
      const p = new Plattform(d.x, v.boden_y - d.hoehe + kamera, d.breite,
        v.plattform_dicke, d.typ, 0,
        { checkpoint: d.typ === 'ziel', weite: d.weite, rand: d.rand });
      // Feste Richtung: jeder Versuch läuft gleich ab
      p.richtung = d.richtung ?? 1;
      if (d.typ === 'start') this.start = p;
      return p;
    });
  }

  landung(p) {
    if (p.typ === 'ziel') this.geschafft = true;
  }
}

export class LevelLauf extends Lauf {
  constructor({ id = null, level = null, zurueck = null, hinweis = null } = {}) {
    super();
    this.id = level ? null : id;
    this.level = level ?? level_daten.finde(id);
    this.beenden = zurueck;
    this.hinweis = hinweis;
    this.effekte = this.id === null ? null : new Effekte();
    this.himmel = new Himmel();
    this.anzeige = new Anzeige();
    this.neustart();
  }

  betreten() {
    // Nicht beim Testen im Editor
    if (this.id !== null) erklaere('Level-Modus');
  }

  neustart() {
    this.game_over = false;
    // Bis zum nächsten Neustart fest (ein Laptop kann mitten drin zum Touch-Gerät werden)
    this.touch = eingabe.istTouch;
    this.bestzeit = this.id ? bestzeiten.beste(this.id, this.level, this.touch) : null;
    this.neue_bestzeit = false;
    // Gerade verdient (belohnungen.js)
    this.belohnung = null;
    this.geist = this.id ? bestzeiten.geist(this.id, this.level, this.touch) : [];
    // Die Geister der Freunde (ohne die im Menü abgeschalteten)
    this.freunde = this.id
      ? level_geister.fuer(bestzeiten.abdruck(this.id, this.level, this.touch)) : [];
    this.weg = [];
    // Zeiten mit Entwicklermodus zählen nicht
    this.geschummelt = false;
    this.endeSeit = 0;

    const start = this.level.plattformen.find((p) => p.typ === 'start');
    this.kamera = Math.max(0, START_BILD_Y - (v.boden_y - start.hoehe));
    this.welt = new LevelPlattformen(aufbau(this.level.plattformen, this.touch).platten, this.kamera);

    this.spieler = new Spieler();
    this.spieler.stelleAuf(this.welt.start.rect.centerx, this.welt.start.rect.top);
    this.spieler.stand_plattform = this.welt.start;
    this.spieler.am_boden = true;
    this.spieler.sprungtaste = true;

    this.anzeige.zuruecksetzen();
    this.himmel.zuruecksetzen();
    this.effekte?.zuruecksetzen();
  }

  get vorbei() { return this.game_over || this.welt.geschafft; }
  get pausierbar() { return !this.vorbei && this.anzeige.laeuft; }
  zurueck() { (this.beenden ?? (() => super.zurueck()))(); }
  spiele(name) { this.effekte?.spiele(name); }

  schritt() {
    if (this.vorbei) {
      this.endeSeit++;
      return;
    }
    this.geschummelt ||= v.entwickler;
    const { spieler, anzeige } = this;
    const warAmBoden = spieler.am_boden;
    const warPlatte = spieler.rutsch_platte;
    const tasten = eingabe.tasten();

    // Die Zeit läuft ab dem ersten Tastendruck
    if (tasten.links || tasten.rechts || tasten.springen) anzeige.starten();

    if (spieler.bewegen(tasten, this.welt.plattformen, KEIN_BODEN,
      { manager: this.welt, anzeige })) this.game_over = true;

    if (spieler.rutsch_platte !== null && spieler.rutsch_platte !== warPlatte) this.spiele('rutschen');
    if (warAmBoden && spieler.sprungkraft < 0) this.spiele('sprung');
    else if (!warAmBoden && spieler.am_boden) this.spiele('landung');

    const versatz = Math.max(0, v.kamera_hoehe - spieler.rect.top);
    if (versatz) {
      spieler.verschieben(versatz);
      this.kamera += versatz;
    }
    for (const p of this.welt.plattformen) p.aktualisieren(versatz, 0, 1 / 60);
    anzeige.aktualisieren(0);

    // Ohne Kameraversatz merken: [Zeit, Mitte, Füße]
    if (anzeige.laeuft) {
      this.weg.push([anzeige.zeit, spieler.rect.centerx, spieler.rect.bottom - this.kamera]);
    }

    if (spieler.rect.top > v.hoehe && !this.welt.geschafft) {
      if (v.entwickler) spieler.hochschleudern();
      else this.game_over = true;
    }

    this.effekte?.aktualisieren(versatz);
    this.himmel.aktualisieren(versatz, this.kamera);

    if (!this.vorbei) return;
    anzeige.stoppen();
    this.effekte?.musik_stopp();
    if (this.welt.geschafft && this.id && !this.geschummelt &&
        bestzeiten.melde(this.id, this.level, anzeige.zeit, this.weg, this.touch)) {
      this.bestzeit = anzeige.zeit;
      this.neue_bestzeit = true;
    }
    if (this.welt.geschafft && this.id && !this.geschummelt) {
      this.belohnung = belohnungen.geschafft(this.id, this.level);
    }
    this.spiele(this.welt.geschafft ? 'geschafft' : 'ende');
  }

  zeichnen(ctx) {
    if (this.vorbei) {
      this.zeichneEnde(ctx);
      return;
    }
    this.himmel.zeichnen(ctx, false);
    for (const p of this.welt.plattformen) {
      if (p.rect.bottom > -100 && p.rect.top < v.hoehe + 50) p.zeichnen(ctx);
    }
    this.zeichneGeist(ctx);
    this.zeichneFreunde(ctx);
    this.spieler.zeichnen(ctx);
    this.effekte?.zeichnen(ctx);

    const zeilen = [t(this.level.name), t('ZEIT: {}', this.anzeige.zeit_formatieren())];
    if (this.bestzeit !== null) zeilen.push(t('BESTZEIT: {}', zeit_text(this.bestzeit)));
    zeichneZeilen(ctx, zeilen);
    this.zeichneHinweis(ctx, this.hinweis ?? 'E: Neustart   ESC: Pause   T: Ton');
  }

  // Durchsichtige Figur an der Stelle, wo der beste Lauf jetzt war
  zeichneGeist(ctx) {
    if (!this.geist.length || !this.anzeige.laeuft) return;
    const [, x, y] = this.geist[letzteBis(this.geist, this.anzeige.zeit, (p) => p[0])];
    const { bild, fuss_rand } = this.spieler;
    ctx.globalAlpha = GEIST_DECKKRAFT;
    ctx.drawImage(bild, x - (bild.width >> 1), y + this.kamera + fuss_rand - bild.height);
    ctx.globalAlpha = 1;
  }

  // Die Freunde durchsichtig mit Namen. Ihr Weg ist ausgedünnt: dazwischen gleiten
  zeichneFreunde(ctx) {
    if (!this.anzeige.laeuft) return;
    const jetzt = this.anzeige.zeit;
    const { bild, fuss_rand } = this.spieler;
    for (const { name, weg } of this.freunde) {
      const i = letzteBis(weg, jetzt, (p) => p[0]);
      let [zeit, x, y] = weg[i];
      if (i + 1 < weg.length && weg[i + 1][0] > zeit) {
        const [z2, x2, y2] = weg[i + 1];
        const anteil = Math.max(0, Math.min(1, (jetzt - zeit) / (z2 - zeit)));
        x = Math.trunc(x + (x2 - x) * anteil);
        y = Math.trunc(y + (y2 - y) * anteil);
      }
      const oben = y + this.kamera;
      if (!(oben > -50 && oben < v.hoehe + 100)) continue;
      ctx.globalAlpha = GEIST_DECKKRAFT;
      ctx.drawImage(bild, x - (bild.width >> 1), oben + fuss_rand - bild.height);
      ctx.globalAlpha = 1;
      schreiben(ctx, name, 16, WEISS, { center: [x, oben - 138] });
    }
  }

  zeichneEnde(ctx) {
    const mitte = v.breite / 2, h = v.hoehe / 2;
    const geschafft = this.welt.geschafft;
    fuelle(ctx, geschafft ? 'rgb(20,60,35)' : 'rgb(20,20,20)', 0, 0, v.breite, v.hoehe);
    textZeichnen(ctx, geschafft ? 'GESCHAFFT!' : v.text_gameover, v.groesse_gameover,
      geschafft ? GOLD : v.farbe_gameover, mitte, h - 180);
    textZeichnen(ctx, this.level.name, 25, v.farbe_neustart, mitte, h - 70);
    textZeichnen(ctx, t('ZEIT: {}', this.anzeige.zeit_formatieren()), 25, v.farbe_neustart, mitte, h - 20);
    if (this.neue_bestzeit) {
      textZeichnen(ctx, 'NEUE BESTZEIT!', 25, GOLD, mitte, h + 30);
    } else if (this.bestzeit !== null) {
      textZeichnen(ctx, t('BESTZEIT: {}', zeit_text(this.bestzeit)), 25, BLASS, mitte, h + 30);
    }
    if (this.belohnung) belohnungen.meldung(ctx, this.belohnung, mitte, 60);
    if (!eingabe.istTouch) textZeichnen(ctx, v.text_neustart, 25, v.farbe_neustart, mitte, h + 90);
    this.zeichneEndKnoepfe(ctx, h + 160, this.beenden ? 'Zurück' : 'Zum Menü');
  }

  verlassen() {
    if (this.effekte) klang.musikStopp();
  }
}

registriereSzene('level', (daten) => new LevelLauf(daten));
