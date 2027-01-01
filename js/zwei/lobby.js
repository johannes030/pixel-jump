// Die Lobby jedes Online-Spiels (2 Spieler und Live-Rennen): Hier trifft man
// sich nach dem Verbinden und nach jeder Partie. Jeder stellt an seinem Gerät
// Name, Figur, Emotes und Steuerung ein. Der Gastgeber wählt den Modus und
// startet, wenn der Gast bereit ist. Szene 'lobby'.
//
// Die Verbindung gehört der Lobby: Die Partie liegt darüber und lässt sie offen.
// Nachrichten: {a:'ich', n, name, skin, bereit, modus, turm} (beide, regelmäßig),
// {a:'start', n, turm} (Gastgeber), {a:'lobby', n} (aus der Partie zurück),
// {a:'lobby_emote', n, name} (beide).
// n zählt die Lobby-Besuche, damit nichts Altes gilt.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { eingabe } from '../kern/eingabe.js';
import { szenen } from '../kern/szenen.js';
import { registriereSzene } from '../kern/registry.js';
import { einstellungen } from '../kern/einstellungen.js';
import { frageText } from '../kern/dialog.js';
import { figur, STANDARD_SKIN } from '../kern/skins.js';
import { Knoepfe } from '../kern/ui.js';
import {
  klotz, fuelle, schildText, umrissText, schreiben, STEIN, ORANGE, GRUEN, ROT, GOLD, WEISS, BLASS
} from '../kern/grafik.js';
import { Himmel } from '../spiel/himmel.js';
import * as turm_daten from '../spiel/turm_daten.js';
import { emote_frei } from '../menue/belohnungen.js';
import { gewaehlte_emotes, emote_anzahl, emote_umschalten } from '../menue/emote_wahl.js';
import { daten_laden, daten_speichern, figuren_liste, klartext, name_sauber, FARBEN, MAX_NAME } from './daten.js';
import { MODI, MINIGAMES } from './modi.js';
import * as tasten from './tasten.js';
import {
  emotes, lade_emotes, male_emote, emote_bild, EmoteWahl, EMOTE_TASTEN, DAUER, SPERRE_EMOTE
} from './emotes.js';

const ALLE_MODI = [...MODI, ...MINIGAMES];
// So oft (in Schritten) wird der eigene Stand wiederholt
const WIEDERHOLEN = 30;
const E_REIHE = 14;

class Lobby {
  constructor({ verbindung, modus = null, skin = '', ersatz = '', name = '', zurueck = null }) {
    this.netz = verbindung;
    this.rennen = verbindung.art === 'rennen';
    this.ich = verbindung.gastgeber ? 0 : 1;
    this.beim_ende = zurueck;
    this.modus = modus ?? MODI[0];
    this.ersatz = ersatz || STANDARD_SKIN;
    this.alle = figuren_liste();
    this.skin = this.alle.includes(skin) ? skin : STANDARD_SKIN;
    // Nicht "name": so heißt bei jeder Szene der Szenenname
    this.spielername = name;
    this.bereit = false;
    this.partner = { name: verbindung.partner_name, skin: verbindung.partner_skin, bereit: false };
    this.nummer = 1;
    this.gesendet = '';
    this.takt = 0;
    this.meldung = '';
    // Die Ansicht "Steuerung" und die Taste, die gerade gewählt wird
    this.belegen = false;
    this.wartet = null;
    this.esc = -1e9;
    this.ui = new Knoepfe();
    this.himmel = new Himmel();
    // Emotes schon beim Warten: je Spieler {name, rest, sperre}
    this.blasen = [0, 1].map(() => ({ name: null, rest: 0, sperre: 0 }));
    this.wahl = new EmoteWahl((_, name) => this._zeige_emote(this.ich, name));
    const x = 200 + this.ich * 1100;
    this.wahl.orte = [[x, 425], [x, 425]];
    this.wahl.knoepfe = [{ spieler: this.ich, kasten: [x + 80, 314, 62, 54] }];
  }

  // Das eigene geht auch hinüber; nicht öfter als in der Partie
  _zeige_emote(i, name) {
    const blase = this.blasen[i];
    if (blase.sperre > 0 || !emote_bild(name)) return;
    Object.assign(blase, { name, rest: DAUER, sperre: SPERRE_EMOTE });
    if (i === this.ich) this.netz.sende({ a: 'lobby_emote', n: this.nummer, name });
  }

  get pausierbar() { return false; }
  get tippt() { return this.wartet !== null; }

  betreten() {
    lade_emotes();
    this.himmel.zuruecksetzen();
  }

  verlassen() { this.netz.schliessen(); }

  // Zurück aus einer Partie
  wieder() {
    this.nummer++;
    this.bereit = false;
    this.partner.bereit = false;
    this.gesendet = '';
    this.ui.wahl = -1;
    this.wahl.offen = null;
    for (const blase of this.blasen) blase.rest = blase.sperre = 0;
    this.himmel.zuruecksetzen();
  }

  zurueck(meldung = '') {
    this.beim_ende?.(meldung);
    szenen.schliesse();
  }

  // Erst beim zweiten Mal wird wirklich verlassen
  _verlassen() {
    if (performance.now() - this.esc < 3000) this.zurueck();
    else this.esc = performance.now();
  }

  _sende(immer = false) {
    const stand = { a: 'ich', n: this.nummer, name: this.spielername, skin: this.skin, bereit: this.bereit };
    if (this.netz.gastgeber) {
      stand.modus = this.modus.titel;
      stand.turm = this.netz.code;
    }
    const text = JSON.stringify(stand);
    if (!immer && text === this.gesendet) return;
    this.gesendet = text;
    this.netz.sende(stand);
  }

  _empfange() {
    const liste = this.netz.lesen();
    for (let i = 0; i < liste.length; i++) {
      const n = liste[i];
      if (n.a === 'ich') {
        if (typeof n.skin === 'string') this.partner.skin = n.skin.slice(0, 80);
        this.partner.name = name_sauber(n.name) || this.partner.name;
        this.partner.bereit = n.n === this.nummer && n.bereit === true;
        if (!this.netz.gastgeber) {
          this.modus = ALLE_MODI.find((m) => m.titel === n.modus) ?? this.modus;
          this.netz.code = turm_daten.code_sauber(n.turm ?? '') || this.netz.code;
        }
      } else if (n.a === 'lobby_emote') {
        if (n.n === this.nummer && typeof n.name === 'string') this._zeige_emote(1 - this.ich, n.name);
      } else if (n.a === 'start' && !this.netz.gastgeber && n.n === this.nummer) {
        // Was danach kam, gehört schon zur Partie
        this.netz.nachrichten.unshift(...liste.slice(i + 1));
        this.netz.code = turm_daten.code_sauber(n.turm ?? '') || this.netz.code;
        this._spiele();
        return;
      }
    }
  }

  _merke_partie() {
    this.netz.lobby_nr = this.nummer;
    this.netz.runde = 1;
    this.netz.partner_name = this.partner.name;
    this.netz.partner_skin = this.partner.skin;
    this.netz.mein_skin = this.skin;
    this.belegen = false;
    this.wartet = null;
  }

  // Die Partie legt sich über die Lobby
  _spiele() {
    this._merke_partie();
    const zurueck = (meldung) => { this.meldung = meldung; };
    const daten = { verbindung: this.netz, zurueck };
    if (this.rennen) szenen.oeffne('rennen', daten);
    else if (!this.netz.gastgeber) szenen.oeffne('zwei_gast', daten);
    else {
      szenen.oeffne('zwei', {
        modus: this.modus,
        // Die Figur des Gasts nur, wenn es sie hier auch gibt
        skins: [this.skin, this.alle.includes(this.partner.skin) ? this.partner.skin : this.ersatz],
        namen: [this.spielername, this.partner.name],
        netz: this.netz, zurueck
      });
    }
  }

  _starte() {
    if (!this.partner.bereit) return;
    this.netz.sende({ a: 'start', n: this.nummer, turm: this.netz.code });
    this._spiele();
  }

  schritt() {
    if (this.netz.weg) {
      this.zurueck(this.netz.weg);
      return;
    }
    this.himmel.aktualisieren(0, 0);
    this.wahl.schritt();
    for (const blase of this.blasen) {
      if (blase.rest > 0) blase.rest--;
      if (blase.sperre > 0) blase.sperre--;
    }
    this._sende(++this.takt % WIEDERHOLEN === 0);
    this._empfange();
  }

  // ===== Einstellen =====

  blaettere(richtung) {
    const i = this.alle.indexOf(this.skin) + richtung;
    this.skin = this.alle[(i + this.alle.length) % this.alle.length];
    const daten = daten_laden();
    daten.netzskin = this.skin;
    daten_speichern(daten);
  }

  async tippe_name() {
    const text = await frageText({ titel: 'Dein Name', wert: this.spielername, max: MAX_NAME });
    if (text === null || !name_sauber(text)) return;
    this.spielername = name_sauber(text);
    const daten = daten_laden();
    daten.netzname = this.spielername;
    daten_speichern(daten);
  }

  zeige_belegung(an) {
    this.belegen = an;
    this.wartet = null;
    this.meldung = '';
    this.ui.wahl = -1;
    // Wer noch an den Tasten sitzt, ist nicht bereit
    if (an) this.bereit = false;
  }

  ereignis(e) {
    if (e.art === 'taste') {
      if (this.wartet) {
        if (e.wiederholung) return true;
        if (e.code === 'Escape') {
          this.wartet = null;
          this.meldung = '';
        } else {
          const grund = tasten.setze(this.wartet[0], this.wartet[1], e.code, e.key);
          this.meldung = grund ?? '';
          if (!grund) this.wartet = null;
        }
        return true;
      }
      if (e.code === 'Escape') {
        if (e.wiederholung) return true;
        if (this.belegen) this.zeige_belegung(false);
        else this._verlassen();
        return true;
      }
    }
    if (!this.belegen &&
        this.wahl.ereignis(e, (code) => (EMOTE_TASTEN.includes(code) ? this.ich : null))) return true;
    return this.ui.ereignis(e);
  }

  // ===== Zeichnen =====

  zeichnen(ctx) {
    const mitte = v.breite / 2;
    this.ui.beginne();
    this.himmel.zeichnen(ctx);
    umrissText(ctx, this.rennen ? 'Lobby: Live-Rennen' : 'Lobby', 20, GOLD, mitte, 30);
    if (this.belegen) this.zeichne_belegung(ctx, mitte);
    else {
      this.zeichne_figur(ctx, 0);
      this.zeichne_figur(ctx, 1);
      if (this.rennen) this.zeichne_turm(ctx, mitte);
      else this.zeichne_modus(ctx, mitte);
      this.zeichne_emotes(ctx, mitte);
      this.zeichne_unten(ctx, mitte);
      this.blasen.forEach((blase, i) => {
        if (blase.rest > 0) male_emote(ctx, blase.name, 200 + i * 1100, 180, i);
      });
      this.wahl.zeichnen(ctx);
    }
    if (performance.now() - this.esc < 3000) {
      umrissText(ctx, eingabe.istTouch ? 'Nochmal tippen: Verlassen' : 'Nochmal ESC: Verlassen',
        14, ROT, mitte, 766);
    } else if (this.meldung) {
      umrissText(ctx, this.meldung, 10, GOLD, mitte, 766);
    }
  }

  // Die Karte eines Spielers: 0 = Gastgeber links, 1 = Gast rechts
  zeichne_figur(ctx, i) {
    const x = 200 + i * 1100;
    const selbst = i === this.ich;
    const wer = selbst ? this : this.partner;
    klotz(ctx, [x - 150, 70, 300, 340], STEIN, 6);
    fuelle(ctx, FARBEN[i], x - 130, 132, 260, 6);
    if (selbst) this.ui.knopf(ctx, [x - 135, 84, 270, 40], '', () => this.tippe_name());
    klartext(ctx, (selbst ? this.spielername : this.partner.name) || `P${i + 1}`, 20, FARBEN[i], x, 94);
    ctx.drawImage(figur(this.alle.includes(wer.skin) ? wer.skin : this.ersatz).bild, x - 100, 145);
    if (selbst && this.alle.length > 1) {
      this.ui.knopf(ctx, [x - 188, 210, 56, 64], '<', () => this.blaettere(-1), { farben: GRUEN });
      this.ui.knopf(ctx, [x + 132, 210, 56, 64], '>', () => this.blaettere(1), { farben: GRUEN });
    }
    // Der Gastgeber drückt Start, nur der Gast meldet sich bereit
    const status = i === 0 ? 'Gastgeber' : wer.bereit ? 'BEREIT!' : 'noch nicht bereit';
    schildText(ctx, status, 14, x, 378, i === 1 && wer.bereit ? 'rgb(130,245,160)' : WEISS);
    if (!selbst) return;
    if (eingabe.istTouch) {
      this.ui.knopf(ctx, [x - 150, 425, 300, 50], 'Seiten tauschen', () => {
        v.touch_getauscht = !v.touch_getauscht;
        einstellungen.speichern();
      });
      schildText(ctx, v.touch_getauscht ? 'Rechts laufen, links springen' : 'Links laufen, rechts springen',
        10, x, 494);
    } else {
      this.ui.knopf(ctx, [x - 150, 425, 300, 50], 'Steuerung', () => this.zeige_belegung(true));
    }
  }

  zeichne_ziel(ctx, mitte, oben) {
    this.modus.ziel.forEach((zeile, i) => schildText(ctx, zeile, 10, mitte, oben + i * 26));
  }

  zeichne_modus(ctx, mitte) {
    if (!this.netz.gastgeber) {
      schildText(ctx, 'Der Gastgeber wählt den Modus:', 14, mitte, 110);
      klotz(ctx, [mitte - 250, 140, 500, 76], ORANGE, 6);
      umrissText(ctx, this.modus.titel, 20, WEISS, mitte, 168);
      this.zeichne_ziel(ctx, mitte, 260);
      return;
    }
    ALLE_MODI.forEach((klasse, i) => {
      this.ui.knopf(ctx, [mitte - 345 + (i % 2) * 350, 74 + Math.floor(i / 2) * 48, 340, 40], klasse.titel,
        () => { this.modus = klasse; }, { gewaehlt: this.modus === klasse, groesse: 16 });
    });
    this.zeichne_ziel(ctx, mitte, 100 + Math.ceil(ALLE_MODI.length / 2) * 48);
  }

  zeichne_turm(ctx, mitte) {
    schildText(ctx, 'Beide klettern denselben Turm gleichzeitig', 14, mitte, 130);
    klotz(ctx, [mitte - 220, 170, 440, 90], ORANGE, 6);
    schreiben(ctx, this.netz.code ?? '', 40, WEISS, { center: [mitte, 218] });
    if (this.netz.gastgeber) {
      this.ui.knopf(ctx, [mitte - 160, 290, 320, 50], 'Anderer Turm', () => {
        this.netz.code = turm_daten.neuer_code(turm_daten.ist_zeit(this.netz.code ?? ''));
      });
    }
  }

  zeichne_emotes(ctx, mitte) {
    if (!emotes.length) return;
    const gewaehlt = gewaehlte_emotes();
    umrissText(ctx, t('Deine Emotes ({} von {})', gewaehlt.length, emote_anzahl()), 10, WEISS, mitte, 500);
    emotes.forEach(({ name, bild }, i) => {
      const zeile = Math.floor(i / E_REIHE);
      const anzahl = Math.min(E_REIHE, emotes.length - zeile * E_REIHE);
      const x = mitte - anzahl * 38 + (i % E_REIHE) * 76 + 4, y = 520 + zeile * 72;
      this.ui.knopf(ctx, [x, y, 68, 66], '', () => { this.meldung = emote_umschalten(name); },
        { gewaehlt: gewaehlt.includes(name) });
      ctx.globalAlpha = emote_frei(name) ? 1 : 0.25;
      ctx.drawImage(bild, x + 8, y + 7, 52, 52);
      ctx.globalAlpha = 1;
    });
  }

  zeichne_unten(ctx, mitte) {
    if (this.netz.gastgeber) {
      const bereit = this.partner.bereit;
      this.ui.knopf(ctx, [mitte - 200, 672, 400, 64], 'Start', () => this._starte(),
        { farben: bereit ? GRUEN : STEIN });
      if (!bereit) schildText(ctx, 'Warte, bis der Gast bereit ist', 10, mitte, 752, BLASS);
    } else {
      this.ui.knopf(ctx, [mitte - 200, 672, 400, 64], this.bereit ? 'Doch nicht bereit' : 'Bereit',
        () => { this.bereit = !this.bereit; }, { farben: this.bereit ? ORANGE : GRUEN });
    }
    this.ui.knopf(ctx, [30, 690, 220, 46], 'Verlassen', () => this._verlassen(), { farben: ROT });
  }

  zeichne_belegung(ctx, mitte) {
    this.ui.knopf(ctx, [30, 84, 235, 46], '< Zurück', () => this.zeige_belegung(false));
    schildText(ctx, 'Online gehen beide Tastensätze', 16, mitte, 120, GOLD);
    ['Satz 1', 'Satz 2'].forEach((titel, s) => schildText(ctx, titel, 14, mitte - 100 + s * 360, 180));
    ['Links', 'Rechts', 'Springen'].forEach((zeile, i) => {
      const y = 215 + i * 78;
      schildText(ctx, zeile, 16, mitte - 420, y + 29);
      for (let s = 0; s < 2; s++) {
        const an = this.wartet?.[0] === s && this.wartet[1] === i;
        this.ui.knopf(ctx, [mitte - 260 + s * 360, y, 320, 58], an ? t('Taste drücken ...') : tasten.taste_name(s, i),
          () => { this.wartet = [s, i]; this.meldung = ''; }, { roh: true, gewaehlt: an });
      }
    });
    this.ui.knopf(ctx, [mitte - 160, 485, 320, 50], 'Standard', () => {
      tasten.standard();
      this.wartet = null;
      this.meldung = '';
    }, { farben: GRUEN });
    schildText(ctx, 'Feld anklicken, dann Taste drücken. ESC bricht ab.', 14, mitte, 600);
  }
}

registriereSzene('lobby', (daten) => new Lobby(daten));
