// Ein Lauf im Turm-Duell: die Endlos-Welt aus einem Code, ohne Wind und
// Ballon. Gleicher Code, gleicher Turm. Eigener Rekord bleibt unberührt.
// szenen.wechsle('turm', {code})       (turm.py)

import { erklaere } from '../zwei/anleitung.js';
import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { klang } from '../kern/ton.js';
import { eingabe } from '../kern/eingabe.js';
import { speicher } from '../kern/speicher.js';
import { registriereSzene } from '../kern/registry.js';
import { fuelle, schreiben, textZeichnen, umrissText, GOLD, WEISS, BLASS } from '../kern/grafik.js';
import { Lauf } from './lauf.js';
import { Spieler } from './spieler.js';
import { PlattformManager } from './plattform.js';
import { Anzeige, zeichneZeilen } from './anzeige.js';
import { Effekte } from './effekte.js';
import { Himmel } from './himmel.js';
import { GEIST_DECKKRAFT, letzteBis } from './level_lauf.js';
import * as turm_daten from './turm_daten.js';

// Nur jedes so vielte Bild wird für den Geist gemerkt
const ABSTAND = 4;

export function eigener_name() {
  return turm_daten.lade_name() ||
    turm_daten.name_sauber(speicher.lese('zweispieler', {}).namen?.[0] ?? '') || t('Ich');
}

// Wie im Endlosspiel, nur unabhängig davon, wo bewegliche Plattformen gerade
// fahren: Neue Reihen richten sich nach der Mitte ihres Wegs
export class TurmPlattformen extends PlattformManager {
  // Auf jedem Gerät gleich, darum immer mit freiem Rand für die Daumen
  constructor(rng) {
    super(rng, { weite: v.weite_zufall, rand: v.rand_finger });
    this.reihe = 0;
  }

  neue_plattform() {
    const fahrend = this.letzte_reihe.filter((p) => p.typ === 'beweglich').map((p) => [p, p.rect.x]);
    for (const [p] of fahrend) p.rect.x = p.mitte;
    super.neue_plattform();
    for (const [p, x] of fahrend) p.rect.x = x;
    // Von Reihe zu Reihe verschieden weit: sonst könnten zwei bewegliche
    // für immer im gleichen Abstand fahren, zu weit für einen Sprung
    const weite = v.weite_zufall - 30 * (this.reihe++ % 3);
    for (const p of this.letzte_reihe) p.weite = weite;
  }
}

export class TurmLauf extends Lauf {
  constructor(code) {
    super();
    this.code = code;
    this.effekte = new Effekte();
    this.himmel = new Himmel();
    this.anzeige = new Anzeige();
  }

  betreten() {
    this.neustart();
    erklaere('Turm-Duell');
  }

  neustart() {
    this.game_over = false;
    // Der Turm hat seinen eigenen Zufall: nichts anderes bringt ihn durcheinander
    this.manager = new TurmPlattformen(turm_daten.turm_zufall(this.code));
    this.manager.aktualisieren(0, 0, 1 / 60);
    this.spieler = new Spieler();
    this.spieler.sprungtaste = true;
    this.kamera = 0;
    this.bild_nr = 0;
    this.weg = [];
    this.platz = 0;
    // Mit Entwicklermodus zählt der Lauf nicht
    this.geschummelt = false;
    this.geschafft = false;
    this.endeSeit = 0;

    const daten = turm_daten.lade(this.code);
    this.beste = turm_daten.rangliste(this.code, daten);
    const aus = turm_daten.geister_aus();
    // [{name (Beschriftung), weg}]; ohne Haken in der Rangliste kein Geist
    this.geister = [
      ...(daten.geist ? [{ name: t('Dein Bester'), lauf: daten.geist }] : []),
      ...daten.fremde.map((g) => ({ name: g.name, lauf: g }))
    ].filter((g) => !aus.has(g.lauf.name.toLowerCase()))
      .map((g) => ({ name: g.name, weg: g.lauf.weg }));

    this.anzeige.zuruecksetzen();
    this.himmel.zuruecksetzen();
    this.effekte.zuruecksetzen();
  }

  get vorbei() { return this.game_over; }
  get pausierbar() { return !this.vorbei && this.anzeige.laeuft; }

  // Die Eingabe dieses Laufs (das Live-Rennen sperrt sie im Countdown)
  tasten() { return eingabe.tasten(); }

  schritt() {
    if (this.vorbei) {
      this.endeSeit++;
      return;
    }
    this.geschummelt ||= v.entwickler;
    const { spieler, manager, anzeige, effekte } = this;
    const warAmBoden = spieler.am_boden;
    const warPlatte = spieler.rutsch_platte;
    const warChallenge = manager.challenge_aktiv;
    const vorherChallenge = anzeige.challenge_punkte;
    const vorherMeilenstein = anzeige.meilenstein_punkte;
    const tasten = this.tasten();

    // Die Zeit läuft ab dem ersten Tastendruck
    if (tasten.links || tasten.rechts || tasten.springen) anzeige.starten();

    const stacheln = spieler.bewegen(tasten, manager.plattformen, v.boden_y + this.kamera,
      { anzeige, manager });

    if (spieler.rutsch_platte !== null && spieler.rutsch_platte !== warPlatte) effekte.spiele('rutschen');
    if (warAmBoden && spieler.sprungkraft < 0) {
      effekte.spiele('sprung');
      effekte.staub(...spieler.rect.midbottom, 6);
    } else if (!warAmBoden && spieler.am_boden) {
      effekte.spiele('landung');
      effekte.staub(...spieler.rect.midbottom);
    }

    const versatz = Math.max(0, v.kamera_hoehe - spieler.rect.top);
    if (versatz) {
      spieler.verschieben(versatz);
      this.kamera += versatz;
    }
    manager.aktualisieren(versatz, anzeige.meter, 1 / 60);
    anzeige.aktualisieren(Math.max(0, v.boden_y + this.kamera - spieler.rect.bottom));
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

    // Ohne Kameraversatz merken: [Zeit, Mitte, Füße]
    if (anzeige.laeuft && this.bild_nr % ABSTAND === 0) this.weg.push(this.stelle());
    this.bild_nr++;

    if (stacheln) this.game_over = true;
    else if (turm_daten.ist_zeit(this.code) && anzeige.meter >= turm_daten.ZIEL) {
      this.geschafft = true;
      this.game_over = true;
    } else if (spieler.rect.top > v.hoehe) {
      if (v.entwickler) spieler.hochschleudern();
      else this.game_over = true;
    }

    effekte.aktualisieren(versatz);
    this.himmel.aktualisieren(versatz, this.kamera);
    if (this.vorbei) this.ende();
  }

  stelle() {
    return [this.anzeige.zeit, this.spieler.rect.centerx, this.spieler.rect.bottom - this.kamera];
  }

  ende() {
    this.anzeige.stoppen();
    this.effekte.musik_stopp();
    this.effekte.spiele(this.geschafft ? 'geschafft' : 'ende');
    if (this.geschummelt || !this.weg.length) return;
    const name = eigener_name();
    const neuerBester = turm_daten.melde(this.code, name, this.anzeige.meter,
      this.anzeige.punkte, [...this.weg, this.stelle()]);
    this.beste = turm_daten.rangliste(this.code, turm_daten.lade(this.code));
    // Hervorgehoben wird nur eine neue eigene Bestleistung
    if (neuerBester) {
      this.platz = this.beste.findIndex((p) => p.name.toLowerCase() === name.toLowerCase()) + 1;
    }
  }

  zeichneWelt(ctx) {
    this.himmel.zeichnen(ctx);
    this.manager.zeichnen(ctx);
  }

  // Eine durchsichtige Figur mit Namen; x, y sind Mitte und Füße in der Welt
  zeichneFigur(ctx, name, x, y, bild = this.spieler.bild, fussRand = this.spieler.fuss_rand) {
    const oben = y + this.kamera;
    if (!(oben > -50 && oben < v.hoehe + 100)) return;
    ctx.globalAlpha = GEIST_DECKKRAFT;
    ctx.drawImage(bild, x - (bild.width >> 1), oben + fussRand - bild.height);
    ctx.globalAlpha = 1;
    schreiben(ctx, name, 16, WEISS, { center: [x, oben - 90] });
  }

  zeichneGeister(ctx) {
    if (!this.anzeige.laeuft) return;
    const jetzt = this.anzeige.zeit;
    for (const { name, weg } of this.geister) {
      const i = letzteBis(weg, jetzt, (p) => p[0]);
      let [zeit, x, y] = weg[i];
      // Zwischen zwei gemerkten Stellen gleiten
      if (i + 1 < weg.length && weg[i + 1][0] > zeit) {
        const [z2, x2, y2] = weg[i + 1];
        const anteil = Math.max(0, Math.min(1, (jetzt - zeit) / (z2 - zeit)));
        x = Math.trunc(x + (x2 - x) * anteil);
        y = Math.trunc(y + (y2 - y) * anteil);
      }
      this.zeichneFigur(ctx, name, x, y);
    }
  }

  zeilen() {
    const zeilen = [
      'Code: ' + this.code,
      t('HOEHE: {} m', this.anzeige.meter),
      t('PUNKTE: {}', this.anzeige.punkte),
      t('ZEIT: {}', this.anzeige.zeit_formatieren())
    ];
    if (turm_daten.ist_zeit(this.code)) zeilen.push(t('ZIEL: {} m', turm_daten.ZIEL));
    const rest = this.manager.restzeit();
    if (rest !== null) zeilen.push(`CHALLENGE: ${Math.max(0, rest).toFixed(1)} s`);
    return zeilen;
  }

  zeichneSpiel(ctx) {
    this.zeichneWelt(ctx);
    this.zeichneGeister(ctx);
    this.spieler.zeichnen(ctx);
    this.effekte.zeichnen(ctx);
    zeichneZeilen(ctx, this.zeilen());
  }

  zeichneListe(ctx, oben) {
    this.beste.forEach((p, i) => {
      schreiben(ctx, `${i + 1}. ${p.name}  ${turm_daten.wert_text(this.code, p.meter, p.zeit)}`,
        25, i + 1 === this.platz ? GOLD : BLASS, { midtop: [v.breite / 2, oben + i * 40] });
    });
  }

  zeichnen(ctx) {
    if (!this.vorbei) {
      this.zeichneSpiel(ctx);
      this.zeichneHinweis(ctx);
      return;
    }
    const mitte = v.breite / 2;
    fuelle(ctx, 'rgb(20,20,20)', 0, 0, v.breite, v.hoehe);
    if (this.geschafft) umrissText(ctx, 'GESCHAFFT!', v.groesse_gameover, GOLD, mitte, 60);
    else textZeichnen(ctx, v.text_gameover, v.groesse_gameover, v.farbe_gameover, mitte, 60);
    textZeichnen(ctx, `Code: ${this.code}   ${this.anzeige.meter} m   ${this.anzeige.zeit_formatieren()}`,
      25, v.farbe_neustart, mitte, 180);
    umrissText(ctx, 'Beste Läufe mit diesem Code', 25, GOLD, mitte, 270);
    this.zeichneListe(ctx, 320);
    this.zeichneEndKnoepfe(ctx, 620);
    if (!eingabe.istTouch) textZeichnen(ctx, v.text_neustart, 16, BLASS, mitte, 720);
  }

  verlassen() { klang.musikStopp(); }
}

registriereSzene('turm', ({ code }) => new TurmLauf(code));
