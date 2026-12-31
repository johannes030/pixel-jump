// Die 2-Spieler-Partie: Figuren, Ablauf und die Basis der Spielmodi
// (zweispieler.py). Szene 'zwei'; beim Gastgeber online zusätzlich mit
// "netz" (netz_host.js). Ändert keinen Einzelspieler-Rekord.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { eingabe } from '../kern/eingabe.js';
import { szenen } from '../kern/szenen.js';
import { registriereSzene } from '../kern/registry.js';
import {
  klotz, stufenecken, schreiben, textBreite, textZeichnen, umrissText, fuelle, sichtbarerBereich,
  STEIN, ORANGE, SCHATTEN, GOLD, WEISS, BLASS
} from '../kern/grafik.js';
import { Spieler } from '../spiel/spieler.js';
import { PlattformManager } from '../spiel/plattform.js';
import { Himmel } from '../spiel/himmel.js';
import { Effekte } from '../spiel/effekte.js';
import { FARBEN, klartext, daten_laden, daten_speichern, drin } from './daten.js';
import { Finger } from './finger.js';
import { tasten, erklaer_text, netz_text } from './tasten.js';
import { HostNetz } from './netz_host.js';
import { stream } from './stream.js';

// Links, rechts, springen, ziehen (änderbar, siehe tasten.js)
const tastatur = (i) => tasten(i).map((c) => eingabe.gedrueckt(c));
export const oder = (a, b) => a.map((x, i) => x || b[i]);
// Beide Tastensätze (online hat jeder sein eigenes Gerät)
export const alle_tasten = () => oder(tastatur(0), tastatur(1));

// So viele Runden hat ein Duell. Unentschieden zählt nicht
export const RUNDEN = 3;
// So viele Schritte lang geht nach einer Runde noch kein Knopf
const SPERRE = 60;
// Schritte für "3, 2, 1" vor jeder Runde
const ANLAUF = 90;

const BESTAETIGEN = ['Enter', 'NumpadEnter', 'Space'];
const ROT = 'rgb(255,110,90)';

// Die Tasten auf dem Erklärbild einer Online-Partie. Jedes Gerät malt seine
// eigenen darüber (nicht ins gesendete Bild)
export function zeichne_netz_tasten(ctx, extra) {
  const mitte = v.breite / 2;
  const text = eingabe.istTouch ? 'Knöpfe unten:\nlaufen und springen' : netz_text();
  for (const dx of [-260, 260]) textZeichnen(ctx, text, 14, WEISS, mitte + dx, 545);
  if (extra) textZeichnen(ctx, extra, 14, GOLD, mitte, 600);
}

// Eine Figur mit eigener Farbe und Namen. Die Physik ist die von Spieler
export class Figur extends Spieler {
  constructor(nummer, skin, name = '') {
    super(skin, v.breite);
    this.nummer = nummer;
    this.name = name || `P${nummer + 1}`;
    this.farbe = FARBEN[nummer];
  }

  setze_platz(mitte, unten = null) {
    this.rect.centerx = mitte;
    if (unten !== null) this.rect.bottom = unten;
    this.x = this.rect.x;
    this.y = this.rect.y;
  }

  // Ein Schritt. true, wenn man auf Stacheln landet
  lauf([links, rechts, springen], plattformen, boden_y) {
    return this.bewegen({ links, rechts, springen }, plattformen, boden_y);
  }

  // Schiebt x (Kommazahl und rect) und bleibt im Fenster
  schiebe(weite) {
    this.x = Math.max(0, Math.min(v.breite - this.rect.width, this.x + weite));
    this.rect.x = Math.round(this.x);
  }

  zeichne_marke(ctx) {
    const x = this.rect.centerx, y = this.rect.top - 4;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 10);
    ctx.lineTo(x + 9, y - 10);
    ctx.lineTo(x, y + 2);
    ctx.closePath();
    ctx.fillStyle = this.farbe;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgb(20,20,30)';
    ctx.stroke();

    const w = Math.max(36, Math.round(textBreite(ctx, this.name, 10)) + 12);
    // Auch am Rand ganz lesbar
    const links = Math.max(2, Math.min(v.breite - 2 - w, x - w / 2));
    const oben = y - 31;
    fuelle(ctx, 'rgb(20,20,30)', links - 2, oben - 2, w + 4, 24);
    fuelle(ctx, this.farbe, links, oben, w, 20);
    schreiben(ctx, this.name, 10, WEISS, { center: [links + w / 2 + 1, oben + 11] });
  }
}

// Basis aller Spielmodi
export class Modus {
  static titel = '';
  // Zeilen auf dem Erklärbild
  static ziel = [];
  // Zusätzliche Tasten dieses Modus, als Text
  static extra = '';
  // true: gegeneinander, 3 Runden mit Punktestand
  static duell = false;
  // Schlüssel für den gemeinsamen Rekord (kooperative Modi)
  static rekord = null;
  // true: braucht die vierte Taste (ziehen)
  static ziehen = false;

  constructor(spiel) {
    this.spiel = spiel;
    this.figuren = spiel.figuren;
    this.effekte = spiel.effekte;
    // null, solange die Runde läuft, sonst [Sieger oder null, Grund].
    // Der Grund ist schon übersetzt oder ein Schlüssel für t()
    this.ergebnis = null;
  }

  schritt() {}
  zeichnen() {}
}

// Basis der Modi mit endloser Welt, in der die Kamera nach oben geht
export class KletterModus extends Modus {
  constructor(spiel) {
    super(spiel);
    this.kamera = 0;
    this.meter = 0;
    this.manager = new PlattformManager(undefined, { weite: v.weite_zufall, wechseln: true });
    // Challenges gibt es zu zweit nicht
    this.manager.naechstes_event = 1e9;
    this.manager.starten();
    this.figuren[0].setze_platz(350, v.boden_y);
    this.figuren[1].setze_platz(470, v.boden_y);
  }

  get boden() { return v.boden_y + this.kamera; }

  hoehe_von(figur) {
    return Math.trunc(Math.max(0, this.boden - figur.rect.bottom) / v.pixel_pro_meter);
  }

  // Bewegen mit Tönen und Staub; true bei Landung auf Stacheln
  bewege(figur, tasten, plattformen = this.manager.plattformen) {
    const war = figur.am_boden;
    const stacheln = figur.lauf(tasten, plattformen, this.boden);
    this.spiel.sprung_effekte(figur, war);
    return stacheln;
  }

  // Alles um "versatz" Pixel nach unten schieben, neue Reihen erzeugen
  welt_weiter(versatz) {
    this.kamera += versatz;
    if (versatz) for (const figur of this.figuren) figur.verschieben(versatz);
    this.manager.aktualisieren(versatz, this.meter, 1 / 60);
    this.spiel.himmel.aktualisieren(versatz, this.kamera);
    this.effekte.aktualisieren(versatz);
  }

  zeichne_welt(ctx) {
    this.spiel.himmel.zeichnen(ctx);
    this.manager.zeichnen(ctx);
  }
}

// Eine Partie: Erklärbild, Runden, Ergebnis
export class ZweiSpiel {
  // daten: {modus, skins: [a, b], namen: [a, b], netz (Verbindung), zurueck(meldung)}
  constructor({ modus, skins, namen = ['', ''], netz = null, zurueck = null }) {
    this.modus_klasse = modus;
    this.skins = skins;
    this.namen = namen;
    this.netz = netz ? new HostNetz(netz, this) : null;
    this.beim_ende = zurueck;
    this.effekte = new Effekte();
    this.himmel = new Himmel();
    this.finger = new Finger();
    // Gewonnene Runden je Spieler
    this.punkte = [0, 0];
    this.neue_runde();
    // 'erklaerung', 'anlauf', 'lauf' oder 'ergebnis'
    this.zustand = 'erklaerung';
    // [Kasten, Aktion] der gerade gezeichneten Knöpfe
    this.knoepfe = [];
    this.gedrueckt = null;
    this.meldung = '';
  }

  neue_runde() {
    this.himmel.zuruecksetzen();
    this.effekte.teilchen = [];
    this.effekte.meldung_rest = 0;
    this.figuren = this.skins.map((skin, i) => new Figur(i, skin, this.namen[i]));
    this.modus = new this.modus_klasse(this);
    this.zustand = 'anlauf';
    this.anlauf = ANLAUF;
    this.neuer_rekord = false;
    this.sperre = 0;
    // Gewählter Knopf im Ergebnis: 0 = nochmal/weiter, 1 = Menü
    this.wahl = 0;
  }

  // [links, rechts, springen, ziehen] einer Figur
  eingabe_von(i) {
    // Beim Streamen kommt das Handy dazu (sonst lauter false)
    if (!this.netz) return oder(oder(tastatur(i), this.finger.tasten(i)), stream.tasten(i));
    return i === 0 ? oder(alle_tasten(), this.finger.tasten(0)) : this.netz.tasten();
  }

  get pausierbar() { return this.zustand === 'anlauf' || this.zustand === 'lauf'; }
  get steuerung() { return false; }
  get pause_hinweis() { return this.netz ? '' : stream.meldung; }
  get gespielt() { return this.punkte[0] + this.punkte[1]; }
  get partie_vorbei() { return this.gespielt >= RUNDEN; }
  // Endet die Partie hier (und nicht nur eine Runde)?
  get endbild() { return !this.modus_klasse.duell || this.partie_vorbei; }

  // Nach der Runde: nächste Runde oder neue Partie
  weiter() {
    if (this.endbild) this.punkte = [0, 0];
    this.neue_runde();
  }

  // Taste E: nach der Runde weiter, sonst die Runde von vorn
  neustart() {
    if (this.zustand === 'erklaerung') this.zustand = 'anlauf';
    else if (this.zustand !== 'ergebnis') this.neue_runde();
    else if (!this.sperre) this.weiter();
  }

  zurueck(meldung = '') {
    this.beendet = true;
    this.beim_ende?.(meldung || this.vom_gast || '');
    szenen.schliesse();
  }

  verlassen() {
    this.netz?.schliessen();
    this.finger.ende();
  }

  druecke(nummer) {
    if (nummer === 1) this.zurueck();
    else this.weiter();
  }

  // Ein Knopf im Ergebnis oder Erklärbild, per Taste (auch vom Gast)
  taste(code) {
    if (this.zustand === 'erklaerung') {
      if (BESTAETIGEN.includes(code)) this.neustart();
      return;
    }
    if (this.zustand !== 'ergebnis' || this.sperre) return;
    if (BESTAETIGEN.includes(code)) this.druecke(this.wahl);
    else if (this.endbild) {
      if (['KeyA', 'KeyW', 'ArrowLeft', 'ArrowUp'].includes(code)) this.wahl = 0;
      else if (['KeyD', 'KeyS', 'ArrowRight', 'ArrowDown'].includes(code)) this.wahl = 1;
      else if (code === 'Tab') this.wahl = 1 - this.wahl;
    }
  }

  ereignis(e) {
    if (e.art === 'taste') {
      if (e.wiederholung) return false;
      if (e.code === 'Escape') this.zurueck();
      else if (e.code === 'KeyE') this.neustart();
      else this.taste(e.code);
      return true;
    }
    if (this.finger.ereignis(e)) return true;
    const treffer = () => this.knoepfe.findIndex(([kasten]) => drin(kasten, e.x, e.y));
    if (e.art === 'zeiger_bewegt') {
      const nr = treffer();
      if (e.zeiger === 'mouse' && this.zustand === 'ergebnis' && nr >= 0 && nr < 2) this.wahl = nr;
    } else if (e.art === 'zeiger_runter') {
      this.gedrueckt = e.knopf === 0 ? { nr: treffer(), id: e.id } : null;
    } else if (e.art === 'zeiger_hoch' && this.gedrueckt?.id === e.id) {
      const nr = treffer();
      // Kurz warten: wer gerade noch wild drückt, überspringt nichts
      if (nr >= 0 && nr === this.gedrueckt.nr && !this.sperre) this.knoepfe[nr][1]();
      this.gedrueckt = null;
    }
    return true;
  }

  sprung_effekte(figur, war_am_boden) {
    if (war_am_boden && figur.sprungkraft < 0) {
      this.effekte.spiele('sprung');
      this.effekte.staub(...figur.rect.midbottom, 6);
    } else if (!war_am_boden && figur.am_boden) {
      this.effekte.spiele('landung');
      this.effekte.staub(...figur.rect.midbottom);
    }
  }

  schritt() {
    const laeuft = this.zustand === 'anlauf' || this.zustand === 'lauf';
    // false: die Verbindung oder der Gast hat die Partie beendet
    if (this.netz && !this.netz.vor_schritt()) return;
    this.finger.stelle(laeuft && eingabe.istTouch,
      !this.netz, this.modus_klasse.ziehen,
      this.netz ? [] : [0, 1].filter((i) => stream.da(i)));

    if (this.zustand === 'anlauf') {
      if (--this.anlauf <= 0) this.zustand = 'lauf';
    } else if (this.zustand === 'lauf') {
      this.modus.schritt();
      if (this.modus.ergebnis !== null) this.beenden();
    } else if (this.zustand === 'ergebnis') {
      this.sperre = Math.max(0, this.sperre - 1);
      this.effekte.aktualisieren();
    }
    this.finger.schrittEnde();
    stream.schrittEnde();
    this.netz?.nach_schritt();
  }

  beenden() {
    this.zustand = 'ergebnis';
    this.sperre = SPERRE;
    this.wahl = 0;
    // Die Meldung eines Items läge sonst quer über dem Ergebnis
    this.effekte.meldung_rest = 0;
    const sieger = this.modus.ergebnis[0];

    if (this.modus_klasse.duell) {
      if (sieger !== null) this.punkte[sieger]++;
      this.effekte.spiele(sieger !== null ? 'geschafft' : 'ende');
      return;
    }
    const daten = daten_laden();
    const schluessel = this.modus_klasse.rekord;
    const alt = daten.rekorde[schluessel] ?? 0;
    // Mit Entwicklermodus zählt nichts
    if (this.modus.meter > alt && !v.entwickler) {
      daten.rekorde[schluessel] = this.modus.meter;
      daten_speichern(daten);
      this.neuer_rekord = true;
    }
    this.rekord = this.neuer_rekord ? this.modus.meter : alt;
    this.effekte.spiele(this.neuer_rekord ? 'rekord' : 'ende');
  }

  // ===== Zeichnen =====

  zeichnen(ctx) {
    this.knoepfe = [];
    this.modus.zeichnen(ctx);
    this.effekte.zeichnen(ctx);

    if (this.zustand === 'erklaerung') this.zeichne_erklaerung(ctx);
    else if (this.zustand === 'ergebnis') {
      if (!this.modus_klasse.duell) this.zeichne_zusammen(ctx);
      else if (this.partie_vorbei) this.zeichne_gesamtsieger(ctx);
      else this.zeichne_runde(ctx);
    } else {
      if (this.modus_klasse.duell) this.zeichne_kopf(ctx);
      if (this.zustand === 'anlauf') {
        umrissText(ctx, String(Math.floor((this.anlauf - 1) / 30) + 1), 36, GOLD, v.breite / 2, 190);
      }
      if (!eingabe.istTouch) {
        umrissText(ctx, this.netz ? 'E: Neustart   ESC: Pause (Gast: verlassen)   T: Ton'
          : 'E: Neustart   ESC: Pause   T: Ton', 10, WEISS, v.breite / 2, v.hoehe - 18);
      }
    }
    // Der Gast sieht das Bild ohne die Knöpfe unter den Fingern des Gastgebers
    this.netz?.bild(ctx);
    if (this.netz && this.zustand === 'erklaerung') zeichne_netz_tasten(ctx, this.modus_klasse.extra);
    this.finger.zeichnen(ctx);
  }

  // Spielstand "Name 1 : 0 Name", die Namen in ihren Farben
  punktestand(ctx, groesse, y) {
    const stand = `  ${this.punkte[0]} : ${this.punkte[1]}  `;
    const [a, b] = this.figuren;
    // Der Stand steht immer genau in der Mitte
    let x = v.breite / 2 - textBreite(ctx, stand, groesse) / 2 - textBreite(ctx, a.name, groesse);
    for (const [text, farbe] of [[a.name, a.farbe], [stand, WEISS], [b.name, b.farbe]]) {
      schreiben(ctx, text, groesse, farbe, { topleft: [x, y] });
      x += textBreite(ctx, text, groesse);
    }
  }

  // Während der Runde: oben Rundenzahl und Spielstand
  zeichne_kopf(ctx) {
    const namen = Math.max(...this.figuren.map((f) => textBreite(ctx, f.name, 14)));
    const w = Math.max(280, 2 * namen + textBreite(ctx, '  0 : 0  ', 14) + 40);
    klotz(ctx, [v.breite / 2 - w / 2, 6, w, 62], STEIN, 5);
    schreiben(ctx, t('Runde {} von {}', Math.min(this.gespielt + 1, RUNDEN), RUNDEN), 14, GOLD,
      { midtop: [v.breite / 2, 18] });
    this.punktestand(ctx, 14, 42);
  }

  tafel(ctx, w, h, oben = (v.hoehe - h) / 2) {
    fuelle(ctx, 'rgba(0,0,0,0.51)', 0, 0, v.breite, v.hoehe);
    const kasten = [(v.breite - w) / 2, oben, w, h];
    stufenecken(ctx, SCHATTEN, [kasten[0], oben + 8, w, h], 10);
    klotz(ctx, kasten, STEIN, 8);
    return kasten;
  }

  // Große Überschrift; passt sie nicht in die Tafel, wird sie kleiner
  titel(ctx, text, farbe, y) {
    klartext(ctx, text, textBreite(ctx, text, 36) > 940 ? 20 : 36, farbe, v.breite / 2, y);
  }

  // nur_selbst: der Gast kann diesen Knopf nicht drücken
  knopf(ctx, [x, y, w, h], text, aktion, gewaehlt = false, nur_selbst = false) {
    this.knoepfe.push([[x, y, w, h], aktion, nur_selbst]);
    if (gewaehlt) {
      stufenecken(ctx, SCHATTEN, [x - 8, y - 8, w + 16, h + 16], 8);
      stufenecken(ctx, WEISS, [x - 5, y - 5, w + 10, h + 10], 6);
    }
    stufenecken(ctx, SCHATTEN, [x, y + 5, w, h], 5);
    klotz(ctx, [x, y, w, h], gewaehlt ? ORANGE : STEIN);
    schreiben(ctx, text, 20, this.sperre ? BLASS : WEISS, { center: [x + w / 2, y + h / 2] });
  }

  end_knoepfe(ctx) {
    [t('Nochmal spielen'), t('Menü')].forEach((text, i) => {
      this.knopf(ctx, [v.breite / 2 + [-420, 20][i], 588, 400, 62], text, () => this.druecke(i),
        i === this.wahl && !this.sperre);
    });
  }

  figur_bild(ctx, figur, x, y) {
    // Farbiger Sockel in der Spielerfarbe unter der Figur
    stufenecken(ctx, SCHATTEN, [x - 78, y - 3, 156, 24], 4);
    stufenecken(ctx, figur.farbe, [x - 75, y, 150, 18], 4);
    const [, oben, , h] = sichtbarerBereich(figur.bild);
    ctx.drawImage(figur.bild, x - figur.bild.width / 2, y - oben - h);
  }

  // Zwischenbild nach einer Runde im Duell
  zeichne_runde(ctx) {
    const [x, y, w, h] = this.tafel(ctx, 1000, 510, 125);
    const mitte = v.breite / 2;
    const [sieger, grund] = this.modus.ergebnis;
    let kopf, farbe, stand, knopf;

    if (sieger === null) {
      kopf = t('Unentschieden!');
      farbe = WEISS;
      stand = t('Die Runde zählt nicht und wird wiederholt.');
      knopf = t('Runde {} wiederholen', this.gespielt + 1);
    } else {
      const figur = this.figuren[sieger];
      kopf = t('Runde an {}!', figur.name);
      farbe = figur.farbe;
      const rest = RUNDEN - this.gespielt;
      stand = rest === 1 ? t('Noch 1 Runde') : t('Noch {} Runden', rest);
      knopf = t('Weiter: Runde {}', this.gespielt + 1);
      klartext(ctx, t('Runde {} von {}', this.gespielt, RUNDEN), 14, GOLD, mitte, y + 30);
    }
    this.titel(ctx, kopf, farbe, y + 70);
    klartext(ctx, t(grund), 14, WEISS, mitte, y + 145);
    fuelle(ctx, SCHATTEN, x + 60, y + 190, 880, 4);
    klartext(ctx, t('Spielstand'), 14, BLASS, mitte, y + 215);
    this.punktestand(ctx, 20, y + 250);
    klartext(ctx, stand, 14, GOLD, mitte, y + 310);

    this.knopf(ctx, [mitte - 230, 492, 460, 62], knopf, () => this.druecke(0), !this.sperre);
    if (eingabe.istTouch) {
      this.knopf(ctx, [x + w - 90, y + 20, 68, 56], 'X', () => this.zurueck(), false, true);
    } else {
      klartext(ctx, t('ENTER: weiter   ESC: Menü'), 10, BLASS, mitte, y + h - 40);
    }
  }

  // Nach der letzten Runde: der Gesamtsieger
  zeichne_gesamtsieger(ctx) {
    const [x, y, w, h] = this.tafel(ctx, 1000, 640);
    const mitte = v.breite / 2;
    const figur = this.figuren[this.punkte[0] > this.punkte[1] ? 0 : 1];
    // Farbiger Rahmen: man sieht sofort, wessen Sieg es ist
    ctx.strokeStyle = figur.farbe;
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 19, y + 19, w - 38, h - 38);

    klartext(ctx, t('GESAMTSIEGER'), 20, GOLD, mitte, y + 40);
    this.titel(ctx, t('{} GEWINNT!', figur.name), figur.farbe, y + 80);
    this.figur_bild(ctx, figur, mitte, y + 315);
    this.punktestand(ctx, 20, y + 360);
    klartext(ctx, t('Letzte Runde: {}', t(this.modus.ergebnis[1])), 14, WEISS, mitte, y + 415);
    this.end_knoepfe(ctx);
    if (!eingabe.istTouch) klartext(ctx, t('Maus oder WASD/Pfeile + ENTER'), 10, BLASS, mitte, y + h - 56);
  }

  // Ende der Modi, in denen man zusammen spielt
  zeichne_zusammen(ctx) {
    const [, y, , h] = this.tafel(ctx, 1000, 640);
    const mitte = v.breite / 2;
    this.titel(ctx, t('Spiel vorbei!'), ROT, y + 40);
    klartext(ctx, t(this.modus.ergebnis[1]), 14, WEISS, mitte, y + 105);
    this.figuren.forEach((figur, i) => {
      const fx = mitte + [-180, 180][i];
      this.figur_bild(ctx, figur, fx, y + 298);
      klartext(ctx, figur.name, 20, figur.farbe, fx, y + 328);
    });
    this.titel(ctx, t('Höhe: {} m', this.modus.meter), WEISS, y + 372);
    if (this.neuer_rekord) klartext(ctx, t('NEUER REKORD!'), 20, GOLD, mitte, y + 438);
    else klartext(ctx, t('Rekord: {} m', this.rekord), 14, GOLD, mitte, y + 440);
    this.end_knoepfe(ctx);
    if (!eingabe.istTouch) klartext(ctx, t('Maus oder WASD/Pfeile + ENTER'), 10, BLASS, mitte, y + h - 56);
  }

  zeichne_erklaerung(ctx) {
    const [x, y, w] = this.tafel(ctx, 1060, 540);
    const mitte = v.breite / 2;
    const modus = this.modus_klasse;
    textZeichnen(ctx, modus.titel, 20, GOLD, mitte, y + 35);
    modus.ziel.forEach((zeile, i) => textZeichnen(ctx, zeile, 14, WEISS, mitte, y + 95 + i * 34));

    let texte = [erklaer_text(0), erklaer_text(1)];
    if (eingabe.istTouch) texte = Array(2).fill('Knöpfe unten:\nlaufen und springen');

    // Wer mit dem Handy steuert, braucht keine Tasten erklärt
    if (!this.netz) texte = texte.map((text, i) => (stream.da(i) ? 'Du steuerst\nmit dem Handy' : text));

    texte.forEach((text, i) => {
      const fx = mitte - 260 + i * 520;
      const figur = this.figuren[i];
      ctx.drawImage(figur.bild, fx - figur.bild.width / 2, y + 225);
      klartext(ctx, figur.name, 20, figur.farbe, fx, y + 225);
      // Online: siehe zeichne_netz_tasten
      if (!this.netz) textZeichnen(ctx, text, 14, WEISS, fx, y + 415);
    });
    if (modus.extra && !this.netz) {
      // Zusätzlich gibt es nur "ziehen"; am Handy ist das eine eigene Taste
      const handys = stream.da(0) && stream.da(1);
      textZeichnen(ctx, handys ? 'Auf festem Boden die Taste nach unten halten: Seil einholen' : modus.extra,
        14, GOLD, mitte, y + 470);
    }

    this.knopf(ctx, [mitte - 150, y + 290, 300, 70], t("Los geht's"), () => this.neustart(), true);
    this.knopf(ctx, [x + w - 90, y + 20, 68, 56], 'X', () => this.zurueck(), false, true);
    if (!eingabe.istTouch) textZeichnen(ctx, "ENTER: Los geht's   ESC: Menü", 14, BLASS, mitte, y + 508);
  }
}

registriereSzene('zwei', (daten) => new ZweiSpiel(daten));
