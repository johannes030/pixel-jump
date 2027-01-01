// Das Tutorial (tutorial.py): läuft beim allerersten Start und später aus den
// Einstellungen. Jeder Schritt geht erst weiter, wenn man ihn selbst gemacht
// hat. Gespeichert werden nur die Sprache und der Merker "tutorial".

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereSzene, szenenPlaene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { eingabe } from '../kern/eingabe.js';
import { einstellungen, NAMEN, AUSWAHL } from '../kern/einstellungen.js';
import { vollbildUmschalten, vollbildGeht } from '../kern/leinwand.js';
import { uhr } from '../kern/uhr.js';
import { Rect } from '../kern/rect.js';
import { Knoepfe } from '../kern/ui.js';
import { flaeche, fuelle, klotz, schreiben, STEIN, GRUEN, ROT, ORANGE, GOLD, WEISS, BLASS, SCHATTEN } from '../kern/grafik.js';
import { Spieler } from '../spiel/spieler.js';
import { Plattform } from '../spiel/plattform.js';
import { Anzeige } from '../spiel/anzeige.js';
import { Effekte } from '../spiel/effekte.js';
import { Wetter } from '../spiel/wetter.js';
import { Ballon } from '../spiel/ballon.js';
import { Himmel } from '../spiel/himmel.js';
import { Schild } from '../spiel/schild.js';
import { spielwahl } from '../spiel/spielwahl.js';
import { bestwert, speichern } from '../spiel/spielerdaten.js';
import { umbrechen, rahmen } from './gemeinsam.js';
import { neuesInventar } from './inventar.js';
import { neueEinstellungen, LAUF, SPRUNG } from './einstellungen.js';
import { kurz } from '../zwei/tasten.js';

// So lange ESC halten, um zu überspringen
const HALTEN = 90;
const PAUSE_SCHRITTE = 75;
// So viel Platz bleibt unter verkleinerten Menüs für die Texttafel
const TAFEL_PLATZ = 165;
const KEIN_BODEN = 1e9;
const CHALLENGE_ZEIT = 15;

// Übungsfelder: [x, y, Breite, Art]. Der Boden liegt bei y = 674
const FELDER = {
  laufen: [],
  springen: [[750, 564, 250, 'ziel']],
  klettern: [[300, 564, 200, 'gras'], [590, 454, 200, 'stein'], [880, 344, 220, 'ziel']],
  beweglich: [[250, 564, 200, 'gras'], [600, 454, 200, 'beweglich'], [960, 344, 220, 'ziel']],
  fallend: [[250, 564, 200, 'gras'], [560, 500, 200, 'fallend'], [820, 454, 220, 'ziel']],
  // Die Stacheln liegen tiefer: Ohne Boden landet man bei zu kurzem Sprung darin
  stacheln: [[250, 564, 250, 'stein'], [540, 660, 180, 'stacheln'], [710, 564, 250, 'ziel']],
  hoehe: [[480, 564, 220, 'gras'], [760, 454, 220, 'gras'], [480, 344, 220, 'stein'],
    [760, 234, 220, 'gras'], [480, 124, 220, 'ziel']],
  challenge: [[250, 564, 220, 'start'], [580, 454, 220, 'gras'], [900, 344, 220, 'ziel']],
  eis: [[350, 564, 600, 'eis'], [1050, 454, 220, 'ziel']],
  wind: [[250, 564, 200, 'gras'], [560, 454, 200, 'gras'], [880, 344, 240, 'ziel']],
  ballon: [[1050, 300, 250, 'ziel']],
  schilder: [],
  frei: []
};
const STARTPLATZ = { laufen: 750, ballon: 750, stacheln: 320, frei: 750 };

// Steht für den PlattformManager: Spieler und Ballon fragen ihn
class Uebungsfeld {
  constructor(vorlage) {
    this.vorlage = vorlage;
    this.plattformen = vorlage.map((p) => this.baue(p));
    this.besucht = new Set();
    this.start = null;
  }

  baue([x, y, breite, typ]) {
    const p = new Plattform(x, y, breite, v.plattform_dicke, typ, 0, { checkpoint: typ === 'ziel' });
    p.richtung = 1;
    return p;
  }

  get challenge_aktiv() { return this.start !== null; }

  restzeit() {
    return this.start === null ? null : CHALLENGE_ZEIT - (uhr.jetzt() - this.start) / 1000;
  }

  landung(p) {
    if (p.typ === 'start' && this.start === null) this.start = uhr.jetzt();
    this.besucht.add(p.typ);
  }
}

// art: welt, menue, inventar oder einstellungen. "fertig" prüft die Aufgabe
const schritt = (art, text, fertig = null, danach = '', feld = null) => ({ art, text, fertig, danach, feld });
const welt = (feld, text, fertig = null, danach = '') => schritt('welt', text, fertig, danach, feld);

function plane(tut) {
  const finger = eingabe.istTouch;
  const aufZiel = () => tut.uebung.besucht.has('ziel');
  const ueber = (typ) => () => tut.uebung.besucht.has(typ) && aufZiel();
  const beruehrt = (name) => () => tut.beruehrt.has(name);
  const reiter = (id) => () => tut.menue.id === id;
  const raus = () => tut.verlassen_;

  const s = [
    welt('frei', '', null, 'Willkommen bei Pixel Jump! Hier probierst du alles selbst aus. Nichts davon zählt für deinen Rekord.'),
    welt('laufen', finger ? 'Lege den Finger auf die linke Seite und zieh zur Seite: So läufst du. Hol beide Sterne.'
      : 'Lauf mit {laufen} zu beiden Sternen.', () => tut.sterne.size === 2),
    welt('springen', finger ? 'Tippe rechts, um zu springen. Spring auf die Plattform mit der Fahne.'
      : 'Spring mit {springen} auf die Plattform mit der Fahne.', aufZiel),
    welt('klettern', 'Klettere die Plattformen hoch bis zur Fahne.', aufZiel),
    welt('beweglich', 'Bewegliche Plattformen nehmen dich mit. Fahr mit und spring zur Fahne.', ueber('beweglich')),
    welt('fallend', 'Diese Plattform fällt, sobald du landest. Spring sofort weiter zur Fahne!', ueber('fallend')),
    welt('stacheln', 'Stacheln bedeuten sonst Game Over. Spring darüber zur Fahne. Hier darfst du es nochmal versuchen.', aufZiel),
    welt('hoehe', 'Oben links stehen Höhe, Punkte und Zeit. Klettere auf 5 m, über die goldene Rekord-Linie.',
      () => tut.anzeige.meter >= 5,
      'Höher ist besser. Dein Rekord wird gespeichert und als Linie gezeigt. Statuen markieren Meilensteine.'),
    welt('challenge', 'Challenge: Lande auf dem Start, dann läuft die Zeit. Erreiche rechtzeitig das Ziel!', aufZiel,
      'Im Spiel tauchen Challenges zufällig auf und geben Bonuspunkte.'),
    welt('eis', 'Schneesturm: Eis ist rutschig. Rutsch darüber und spring zur Fahne.', ueber('eis')),
    welt('wind', 'Wind schiebt dich in der Luft zur Seite. Klettere trotzdem zur Fahne.', aufZiel),
    welt('ballon', 'Ein Ballon kommt! Bleib in seiner Bahn und steig in den Korb.', () => tut.geflogen && aufZiel(),
      'Der Ballon trägt dich gratis ein Stück nach oben.'),
    welt('schilder', 'Im Startmenü springst du gegen Schilder. Berühre das linke (Start).', beruehrt('start'),
      'Start beginnt das Spiel. Du kannst Schilder auch antippen oder anklicken. Im Tutorial passiert dabei nichts.'),
    welt('schilder', 'Spring jetzt gegen das Menü-Schild.', beruehrt('menue')),
    schritt('menue', finger ? 'Das Menü hat Reiter. Tippe auf "Level-Modus".'
      : 'Das Menü hat Reiter. Klicke auf "Level-Modus" (oder mit WASD/Pfeile wählen und ENTER).',
    () => spielwahl.modus === 'level',
    'Oben die fertigen Level mit Bestzeit, unten deine eigenen. Gewähltes Level: Start-Schild springen. "+ Neues Level" öffnet den Level-Editor, "Datei laden" holt ein Level.'),
    schritt('menue', 'Öffne den Reiter "2 Spieler".', reiter('zwei'),
      finger ? 'Zu zweit an einer Tastatur oder über das Netz.'
        : 'Zu zweit an einer Tastatur ({p1} gegen {p2}) oder über das Netz. Dort kannst du die Tasten ändern.'),
    schritt('menue', 'Öffne den Reiter "Community Level".', reiter('community'),
      'Level von anderen: anklicken, herunterladen und unter "Spielen" starten.'),
    schritt('menue', 'Öffne den Reiter "Code".', reiter('code'),
      'Hier tippst du Codes ein. Sie schalten zum Beispiel neue Figuren frei.'),
    schritt('menue', finger ? 'Schließe das Menü mit dem X.' : 'Schließe das Menü mit ESC.', raus),
    welt('schilder', 'Spring jetzt gegen das Skins-Schild.', beruehrt('skins')),
    schritt('inventar', finger ? 'Das Inventar: Tippe eine Figur an und dann auf "Anziehen".'
      : 'Das Inventar: Wähle eine Figur mit WASD/Pfeile und zieh sie mit ENTER an.',
    () => tut.inventar.angezogen, 'Angezogen! Nach dem Tutorial trägst du wieder deine alte Figur.'),
    schritt('inventar', finger ? 'Tippe auf das Plus-Feld.' : 'Gehe auf das Plus-Feld und drücke ENTER.',
      () => tut.inventar.neu_wahl !== null,
      'Eigene Skins: "Zeichnen" öffnet den Maler, "Aus Foto" macht aus einem Foto eine Figur, "PNG laden" holt ein fertiges Bild.'),
    schritt('inventar', finger ? 'Verlasse das Inventar mit dem X (zweimal).' : 'Verlasse das Inventar mit ESC.', raus),
    welt('schilder', 'Spring jetzt gegen das Einstellungs-Schild.', beruehrt('einstellungen')),
    schritt('einstellungen', finger ? 'Ändere einen Wert mit den Pfeilen < und >.' : 'Wähle eine Zeile mit W/S und ändere sie mit A/D.',
      () => tut.einstellungen.geaendert,
      'Ton, Design, Tasten und Sprache. Ganz unten startest du dieses Tutorial erneut. Deine alten Werte kommen gleich zurück.'),
    schritt('einstellungen', finger ? 'Verlasse die Einstellungen mit dem X.' : 'Verlasse die Einstellungen mit ESC.', raus)
  ];
  if (finger) {
    s.push(welt('frei', '', null, 'In einer Runde oben rechts: Pause. Dort kannst du neu starten, den Ton abschalten und die Seiten für die Finger tauschen.'));
  } else {
    s.push(
      welt('frei', 'T schaltet den Ton aus und an. Drücke T zweimal.', () => tut.tasten_t >= 2),
      welt('frei', 'M schaltet das Vollbild um. Drücke M zweimal.', () => tut.tasten_m >= 2),
      welt('frei', 'Lauf ein Stück zur Seite und drücke E: Das startet neu.', () => tut.neu_gestartet),
      welt('frei', 'ESC bringt dich zurück ins Menü (im Lauf: Pause). Tippe ESC einmal kurz.', raus));
  }
  s.push(welt('schilder', '', null, v.tutorial_menues ? 'Geschafft, du kennst alles! Viel Spaß beim Springen.'
    : 'Geschafft! Jeden Modus erklärt dir das Spiel beim ersten Mal. Viel Spaß!'));
  // Ohne tutorial_menues (variabel.js) zeigt es nur das Spiel selbst
  if (!v.tutorial_menues) {
    const menue = ['Spring jetzt gegen das Menü-Schild.', 'Spring jetzt gegen das Skins-Schild.',
      'Spring jetzt gegen das Einstellungs-Schild.'];
    return s.filter((x) => x.art === 'welt' && !menue.includes(x.text));
  }
  // Ohne den Reiter von nebenan fällt sein Schritt weg
  return s.filter((x) => x.text !== 'Öffne den Reiter "2 Spieler".' || tut.menue.plaene.some((p) => p.id === 'zwei'));
}

class Tutorial {
  constructor() {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    // Alles merken, was am Ende wieder so sein soll wie jetzt
    this.vorher = Object.fromEntries([...NAMEN, 'skin', 'entwickler'].map((n) => [n, v[n]]));
    this.modus = spielwahl.modus;
    v.entwickler = false;

    this.effekte = new Effekte();
    this.anzeige = new Anzeige();
    this.wetter = new Wetter();
    this.ballon = new Ballon();
    this.himmel = new Himmel();
    this.schilder = {
      start: new Schild(v.start_x, v.start_y, v.start_bild),
      menue: new Schild(v.menue_x, v.menue_y, v.menue_bild, 'Menü'),
      skins: new Schild(v.inventar_x, v.inventar_y, v.inventar_bild, 'Skins'),
      einstellungen: new Schild(v.einstellungen_x, v.einstellungen_y, v.einstellungen_bild)
    };
    // Eigene Exemplare: nichts davon bleibt im Spiel hängen
    this.menue = szenenPlaene.get('menue')();
    this.menue.nurAnschauen = true;
    this.menue.schliesse = () => { this.verlassen_ = true; };
    this.inventar = neuesInventar({ nurAnschauen: true });
    this.einstellungen = neueEinstellungen({ nurAnschauen: true });
    this.blatt = flaeche(v.breite, v.hoehe);

    this.sprachwahl = true;
    // Kommt direkt nach der Sprache (nicht am Handy)
    this.steuerwahl = false;
    this.zeile = 0;
    this.sprache = v.sprache;
    this.escSeit = 0;
    this.ueberspringen_frage = false;
    this.schritte = plane(this);
    this.nummer = 0;
    this.effekte.zuruecksetzen();
    this.beginne();
  }

  // T, M und E gehören dem Tutorial
  get tippt() { return true; }
  get steuerung() { return !this.sprachwahl && !this.steuerwahl && this.aktuell.art === 'welt'; }
  get aktuell() { return this.schritte[this.nummer]; }

  stelle_zurueck() {
    Object.assign(v, this.vorher);
    v.entwickler = false;
    // Auch im Speicher: der Einstellungs-Schritt hat dort schon geschrieben
    einstellungen.speichern();
  }

  beginne() {
    const s = this.aktuell, davor = this.schritte[this.nummer - 1]?.art;
    if (s.art === 'welt') this.stelle_zurueck();
    if (s.art === 'menue' && davor !== 'menue') {
      spielwahl.modus = 'endlos';
      this.menue.betreten({ reiter: 'spielen' });
    }
    if (s.art === 'inventar' && davor !== 'inventar') this.inventar.betreten();
    if (s.art === 'einstellungen' && davor !== 'einstellungen') this.einstellungen.zeile = 0;
    this.effekte.meldung_rest = 0;
    this.inventar.neu_wahl = null;
    this.inventar.angezogen = false;
    this.einstellungen.geaendert = false;
    this.erledigt = false;
    this.pause = 0;
    this.beruehrt = new Set();
    this.sterne = new Set();
    this.verlassen_ = false;
    this.neu_gestartet = false;
    this.tasten_t = this.tasten_m = 0;
    this.hinweis = '';
    this.hinweis_rest = 0;
    eingabe.loslassen();
    if (s.art === 'welt') this.baueFeld();
  }

  baueFeld() {
    const name = this.aktuell.feld;
    this.uebung = new Uebungsfeld(FELDER[name]);
    this.boden = name === 'stacheln' ? KEIN_BODEN : v.boden_y;
    this.kamera = 0;
    this.geflogen = false;
    this.spieler = new Spieler();
    this.spieler.stelleAuf(STARTPLATZ[name] ?? 150, name === 'stacheln' ? FELDER[name][0][1] : v.boden_y);
    this.spieler.am_boden = true;
    this.spieler.sprungtaste = true;
    if (name === 'stacheln') this.spieler.stand_plattform = this.uebung.plattformen[0];
    // Schilder, die man schon berührt, lösen nicht sofort aus
    for (const s of Object.values(this.schilder)) s.beruehrt = this.spieler.rect.colliderect(s.rect);
    this.himmel.zuruecksetzen();
    this.anzeige.zuruecksetzen();
    this.ballon.zuruecksetzen();
    this.wetter.zuruecksetzen();
    this.wetter.rest = KEIN_BODEN;
    this.wetter.phase = name === 'wind' ? 2 : 0;
    this.wetter.richtung = 1;
  }

  weiter() {
    if (this.nummer + 1 >= this.schritte.length) {
      this.beenden();
      return;
    }
    this.nummer++;
    this.beginne();
  }

  // Fertig oder übersprungen: alles zurück, nur der Merker bleibt
  beenden() {
    const entwickler = this.vorher.entwickler;
    this.stelle_zurueck();
    v.entwickler = entwickler;
    spielwahl.modus = this.modus;
    bestwert.tutorial = true;
    speichern();
    this.effekte.musik_stopp();
    szenen.wechsle('endlos');
  }

  zeigeHinweis() {
    this.hinweis = 'Im Tutorial nur anschauen.';
    this.hinweis_rest = 120;
  }

  waehleSprache(sprache) {
    v.sprache = this.vorher.sprache = sprache;
    einstellungen.speichern();
    this.sprachwahl = false;
    this.steuerwahl = !eingabe.istTouch;
    this.ui.liste = [];
    this.ui.wahl = -1;
  }

  // Bleibt auch nach dem Tutorial
  waehleTaste(name, wert) {
    v[name] = this.vorher[name] = wert;
    einstellungen.speichern();
  }

  steuerungFertig() {
    this.steuerwahl = false;
    this.ui.liste = [];
    this.ui.wahl = -1;
    eingabe.loslassen();
    // Die noch gehaltene Taste soll nicht gleich springen
    this.spieler.sprungtaste = true;
  }

  steuerEreignis(e) {
    if (e.art !== 'taste') return this.ui.ereignis(e);
    const zeilen = [['tasten_laufen'], ['taste_springen'], []];
    const [name] = zeilen[this.zeile];
    const links = e.code === 'KeyA' || e.code === 'ArrowLeft';
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.zeile = (this.zeile + 2) % 3;
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.zeile = (this.zeile + 1) % 3;
    else if (name && (links || e.code === 'KeyD' || e.code === 'ArrowRight')) {
      const werte = AUSWAHL[name];
      this.waehleTaste(name, werte[(werte.indexOf(v[name]) + (links ? -1 : 1) + werte.length) % werte.length]);
    } else if (!e.wiederholung && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) this.steuerungFertig();
    return true;
  }

  // Wo liegt das verkleinerte Menü im Fenster?
  get blattKasten() {
    const h = v.hoehe - TAFEL_PLATZ;
    const b = Math.floor(v.breite * h / v.hoehe);
    return [(v.breite - b) >> 1, 0, b, h];
  }

  aufBlatt(e) {
    const [x, y, b, h] = this.blattKasten;
    return { ...e, x: (e.x - x) * v.breite / b, y: (e.y - y) * v.hoehe / h };
  }

  // Im Menü nur Reiter, Modus-Knöpfe und eingebaute Level: alles andere
  // würde Dateien ändern oder Programme öffnen
  erlaubtImMenue([x, y, b, h]) {
    return y < 76 || (this.menue.id === 'spielen' && y + h <= 390) || (x > v.breite - 100 && y < 76);
  }

  menueEreignis(e) {
    const menue = this.menue;
    if (e.art === 'taste') {
      if (e.code === 'Tab') {
        const i = menue.plaene.findIndex((p) => p.id === menue.id);
        menue.zeige(menue.plaene[(i + 1) % menue.plaene.length].id);
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        const k = menue.ui.liste[menue.ui.wahl];
        if (k && this.erlaubtImMenue(k.kasten)) menue.ui.ereignis(e);
        else this.zeigeHinweis();
      } else {
        menue.ui.ereignis(e);
      }
    } else if (e.art === 'zeiger_runter' || e.art === 'zeiger_hoch') {
      const k = [...menue.ui.liste].reverse().find(({ kasten: [x, y, b, h] }) => e.x >= x && e.x < x + b && e.y >= y && e.y < y + h);
      if (k && !this.erlaubtImMenue(k.kasten)) {
        if (e.art === 'zeiger_runter') this.zeigeHinweis();
        return;
      }
      menue.ui.ereignis(e);
    } else if (e.art === 'zeiger_bewegt') {
      menue.ui.ereignis(e);
    }
  }

  ereignis(e) {
    if (this.sprachwahl) {
      if (e.art === 'taste') {
        if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) this.sprache = this.sprache === 'de' ? 'en' : 'de';
        else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) this.waehleSprache(this.sprache);
        return true;
      }
      return this.ui.ereignis(e);
    }
    if (this.steuerwahl) return this.steuerEreignis(e);
    const art = this.aktuell.art;
    if (e.art !== 'taste') {
      // Eigene Knöpfe (Weiter, Überspringen) zuerst
      if (this.ui.ereignis(e)) return true;
      if (art === 'welt') return false;
      const b = this.aufBlatt(e);
      if (this.erledigt) return true;
      if (art === 'menue') this.menueEreignis(b);
      else if (art === 'inventar') {
        // Der X-Knopf führt hier eine Seite zurück
        const zu = b.x > v.breite - 100 && b.y < 90;
        if (zu && this.inventar.neu_wahl === null) {
          if (e.art === 'zeiger_hoch') this.verlassen_ = true;
        } else this.inventar.ereignis(b);
      } else {
        const zu = b.x > v.breite - 100 && b.y < 90;
        if (zu) {
          if (e.art === 'zeiger_hoch') this.verlassen_ = true;
        } else this.einstellungen.ereignis(b);
      }
      return true;
    }

    if (e.code === 'KeyT') {
      if (e.wiederholung) return true;
      v.ton_an = !v.ton_an;
      einstellungen.anwenden();
      this.tasten_t++;
    } else if (e.code === 'KeyM') {
      if (e.wiederholung) return true;
      if (vollbildGeht()) vollbildUmschalten();
      this.tasten_m++;
    } else if (this.erledigt && this.aktuell.danach) {
      // Leertaste nicht: sie ist oft zum Springen
      if (e.code === 'Enter' || e.code === 'NumpadEnter') this.weiter();
    } else if (this.erledigt) {
      return true;
    } else if (e.code === 'Escape') {
      if (art === 'inventar' && this.inventar.neu_wahl !== null) this.inventar.neu_wahl = null;
      else this.verlassen_ = true;
    } else if (art === 'welt') {
      if (e.code === 'KeyE' && this.aktuell.feld === 'frei') {
        this.baueFeld();
        this.neu_gestartet = true;
      }
    } else if (art === 'menue') {
      this.menueEreignis(e);
    } else if (art === 'inventar') {
      if (['KeyB', 'KeyX', 'Delete'].includes(e.code) || (this.inventar.neu_wahl !== null && ['Enter', 'Space'].includes(e.code))) this.zeigeHinweis();
      else this.inventar.ereignis(e);
    } else {
      this.einstellungen.ereignis(e);
    }
    return true;
  }

  schritt() {
    // ESC halten: überspringen
    if (eingabe.gedrueckt('Escape')) {
      if (++this.escSeit >= HALTEN) {
        this.beenden();
        return;
      }
    } else {
      this.escSeit = 0;
    }
    if (this.sprachwahl || this.steuerwahl) return;
    if (this.hinweis_rest > 0) this.hinweis_rest--;
    if (this.aktuell.art === 'welt') this.schrittWelt();
    else {
      this.effekte.aktualisieren();
      if (this.aktuell.art === 'menue') this.menue.schritt();
    }
    const s = this.aktuell;
    if (!this.erledigt) {
      if (s.fertig === null) this.erledigt = true;
      else if (s.fertig()) {
        this.erledigt = true;
        this.effekte.spiele('meilenstein');
      }
    } else if (!s.danach && ++this.pause >= PAUSE_SCHRITTE) {
      this.weiter();
    }
  }

  schrittWelt() {
    const feld = this.aktuell.feld, { spieler, uebung, effekte, ballon } = this;
    const warAmBoden = spieler.am_boden;
    let stacheln = false;
    if (ballon.traegt) {
      ballon.tragen(spieler);
      this.geflogen = true;
    } else {
      stacheln = spieler.bewegen(eingabe.tasten(), uebung.plattformen, this.boden + this.kamera,
        { anzeige: this.anzeige, manager: uebung, wind: this.wetter.wind });
    }
    if (warAmBoden && spieler.sprungkraft < 0) {
      effekte.spiele('sprung');
      effekte.staub(...spieler.rect.midbottom, 6);
    } else if (!warAmBoden && spieler.am_boden) {
      effekte.spiele('landung');
      effekte.staub(...spieler.rect.midbottom);
    }

    let versatz = 0;
    if (feld === 'hoehe') {
      versatz = Math.max(0, v.kamera_hoehe - spieler.rect.top);
      if (versatz) {
        spieler.verschieben(versatz);
        this.kamera += versatz;
      }
    }
    uebung.plattformen.forEach((p, i) => {
      p.aktualisieren(versatz, 0, 1 / 60);
      // Eine heruntergefallene Plattform kommt wieder
      if (p.typ === 'fallend' && p.rect.top > v.hoehe) uebung.plattformen[i] = uebung.baue(uebung.vorlage[i]);
    });
    if (feld === 'hoehe') {
      this.anzeige.starten();
      this.anzeige.aktualisieren(Math.max(0, v.boden_y + this.kamera - spieler.rect.bottom));
    }
    if (feld === 'laufen') {
      this.sternRects().forEach((stern, i) => {
        if (!this.sterne.has(i) && spieler.rect.colliderect(stern)) {
          this.sterne.add(i);
          effekte.sterne(...stern.center);
          effekte.spiele('meilenstein');
        }
      });
    }
    if (feld === 'schilder') {
      for (const [name, schild] of Object.entries(this.schilder)) {
        if (schild.neuBeruehrt(spieler.rect)) {
          this.beruehrt.add(name);
          effekte.sterne(...schild.rect.midtop);
        }
      }
    }
    if (feld === 'ballon') {
      // Verpasst? Dann kommt sofort der nächste
      if (!(ballon.fliegt || ballon.steigt)) ballon.naechster = 0;
      ballon.aktualisieren(versatz, 100, spieler, uebung, effekte);
    }
    if (feld === 'eis' || feld === 'wind') {
      this.wetter.aktualisieren(feld === 'eis' ? v.schnee_ab : v.wind_ab, effekte);
    }
    effekte.aktualisieren(versatz);
    this.himmel.aktualisieren(versatz, this.kamera);
    if (this.erledigt) return;

    const rest = uebung.restzeit();
    if (stacheln || spieler.rect.top > v.hoehe || (rest !== null && rest <= 0 && !uebung.besucht.has('ziel'))) {
      effekte.spiele('verpasst');
      this.baueFeld();
      this.hinweis = 'Kein Problem, gleich nochmal!';
      this.hinweis_rest = 120;
    }
  }

  sternRects() { return [250, 1250].map((x) => new Rect(x - 25, v.boden_y - 70, 50, 60)); }

  // ===== Zeichnen =====

  zeichneSprache(ctx) {
    this.himmel.zeichnen(ctx);
    const mitte = v.breite / 2;
    klotz(ctx, [mitte - 420, 190, 840, 340], STEIN, 10);
    schreiben(ctx, 'Choose your language', 26, GOLD, { center: [mitte, 260] });
    schreiben(ctx, 'Wähle deine Sprache', 20, WEISS, { center: [mitte, 310] });
    [['en', 'English', -330], ['de', 'Deutsch', 30]].forEach(([code, text, dx]) => {
      this.ui.knopf(ctx, [mitte + dx, 370, 300, 90], text, () => this.waehleSprache(code),
        { roh: true, farben: this.sprache === code && !eingabe.istTouch ? ORANGE : undefined, groesse: 26 });
    });
    if (!eingabe.istTouch) schreiben(ctx, 'A/D  +  ENTER', 16, BLASS, { center: [mitte, 495] });
  }

  zeichneSteuerung(ctx) {
    this.himmel.zeichnen(ctx);
    const mitte = v.breite / 2;
    klotz(ctx, [mitte - 500, 130, 1000, 500], STEIN, 10);
    schreiben(ctx, t('Wähle deine Steuerung'), 26, GOLD, { center: [mitte, 190] });
    [['tasten_laufen', 'Laufen', LAUF], ['taste_springen', 'Springen', SPRUNG]].forEach(([name, titel, texte], i) => {
      const y = 260 + i * 110;
      schreiben(ctx, t(titel), 20, this.zeile === i ? GOLD : WEISS, { midleft: [mitte - 450, y + 35] });
      AUSWAHL[name].forEach((wert, k) => {
        this.ui.knopf(ctx, [mitte - 210 + k * 225, y, 210, 70], texte[wert], () => {
          this.zeile = i;
          this.waehleTaste(name, wert);
        }, { farben: v[name] === wert ? ORANGE : undefined });
      });
    });
    this.ui.knopf(ctx, [mitte - 160, 485, 320, 70], 'Weiter', () => this.steuerungFertig(),
      { farben: GRUEN, gewaehlt: this.zeile === 2 });
    if (this.zeile === 2) rahmen(ctx, WEISS, [mitte - 165, 480, 330, 80], 3);
    schreiben(ctx, t('W/S wählen   A/D ändern   ENTER weiter'), 14, BLASS, { center: [mitte, 595] });
  }

  zeichneWelt(ctx) {
    const feld = this.aktuell.feld;
    this.himmel.zeichnen(ctx, feld !== 'stacheln');
    if (feld === 'schilder') for (const s of Object.values(this.schilder)) s.zeichnen(ctx);
    for (const p of this.uebung.plattformen) p.zeichnen(ctx);
    if (feld === 'laufen') {
      this.sternRects().forEach((stern, i) => {
        if (this.sterne.has(i)) return;
        const [x, y] = stern.center;
        const g = 18 + Math.round(Math.sin(uhr.jetzt() / 200) * 4);
        fuelle(ctx, GOLD, x - g, y - 4, 2 * g, 9);
        fuelle(ctx, GOLD, x - 4, y - g, 9, 2 * g);
        fuelle(ctx, WEISS, x - 4, y - 4, 9, 9);
      });
    }
    if (feld === 'hoehe') this.effekte.rekordlinie(ctx, v.boden_y + this.kamera - 500);
    this.ballon.zeichnen(ctx);
    this.spieler.zeichnen(ctx);
    this.ballon.zeichne_korb(ctx);
    this.wetter.zeichnen(ctx);
    this.effekte.zeichnen(ctx);
    if (feld === 'hoehe') this.anzeige.zeichnen(ctx, null);
    const rest = this.uebung.restzeit();
    if (rest !== null && !this.uebung.besucht.has('ziel')) {
      schreiben(ctx, `CHALLENGE: ${Math.max(0, rest).toFixed(1)} s`, 20, GOLD, { topleft: [25, 150] });
    }
  }

  zeichneTafel(ctx, oben) {
    const s = this.aktuell;
    const fertig = this.erledigt && s.danach;
    let text = t(fertig ? s.danach : s.text).replace('{p1}', () => kurz(0)).replace('{p2}', () => kurz(1));
    const laufen = v.tasten_laufen === 'ad' ? 'A & D' : t('den Pfeiltasten');
    const springen = { space: 'SPACE', w: 'W', hoch: 'Pfeil hoch' }[v.taste_springen];
    text = text.replace('{laufen}', laufen).replace('{springen}', t(springen));
    // Bei welt: links neben dem HUD Platz lassen
    const x = this.aktuell.feld === 'hoehe' || this.aktuell.feld === 'challenge' ? 330 : 150;
    const b = v.breite - x - 150;
    const zeilen = umbrechen(ctx, text, 16, b - 270).slice(0, 5);
    const h = Math.max(96, 28 + zeilen.length * 24 + 22);
    ctx.globalAlpha = 0.92;
    klotz(ctx, [x, oben, b, h], STEIN, 6);
    ctx.globalAlpha = 1;
    zeilen.forEach((zeile, i) => {
      schreiben(ctx, zeile, 16, fertig ? 'rgb(130,245,160)' : WEISS, { midleft: [x + 24, oben + 28 + i * 24] });
    });
    schreiben(ctx, `${this.nummer + 1}/${this.schritte.length}`, 10, BLASS, { bottomright: [x + b - 16, oben + h - 10] });
    if (this.hinweis_rest > 0) {
      schreiben(ctx, t(this.hinweis), 14, GOLD, { bottomright: [x + b - 80, oben + h - 8] });
    } else if (this.erledigt && !s.danach) {
      schreiben(ctx, t('Super!'), 16, GOLD, { bottomright: [x + b - 80, oben + h - 8] });
    }
    if (fertig) this.ui.knopf(ctx, [x + b - 224, oben + 16, 200, 52], 'Weiter', () => this.weiter(), { farben: GRUEN });
    const obenTafel = oben < v.hoehe / 2;
    this.ui.knopf(ctx, obenTafel ? [x + b - 224, oben + h + 8, 224, 36] : [1354, oben + 10, 142, 36],
      this.ueberspringen_frage ? 'Wirklich?' : 'Überspringen', () => {
        if (this.ueberspringen_frage) this.beenden();
        else this.ueberspringen_frage = true;
      }, { groesse: 12, farben: this.ueberspringen_frage ? ROT : undefined, stufe: 3 });
  }

  zeichnen(ctx) {
    this.ui.beginne();
    if (this.sprachwahl) {
      this.zeichneSprache(ctx);
      return;
    }
    if (this.steuerwahl) {
      this.zeichneSteuerung(ctx);
      return;
    }
    const art = this.aktuell.art;
    if (art === 'welt') {
      this.zeichneWelt(ctx);
      this.zeichneTafel(ctx, 8);
      return;
    }
    const szene = art === 'menue' ? this.menue : art === 'inventar' ? this.inventar : this.einstellungen;
    szene.zeichnen(this.blatt.getContext('2d'));
    const [x, y, b, h] = this.blattKasten;
    fuelle(ctx, SCHATTEN, 0, 0, v.breite, v.hoehe);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.blatt, x, y, b, h);
    ctx.imageSmoothingEnabled = false;
    rahmen(ctx, BLASS, [x, y, b, h], 2);
    this.zeichneTafel(ctx, h + 4);
  }
}

registriereSzene('tutorial', () => new Tutorial());
