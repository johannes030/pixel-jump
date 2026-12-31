// Menü-Reiter "2 Spieler": Namen und Figuren wählen, Modus wählen, an einem
// Gerät oder online spielen (zweispieler_reiter.py). Dazu der Zusatz
// "Live-Rennen" unten im Turm-Duell. Ist "Streamen" an (stream.js), zeigt der
// Reiter Raum-Code und Steuergeräte.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { szenen } from '../kern/szenen.js';
import { figur, STANDARD_SKIN } from '../kern/skins.js';
import { frageText, teileText } from '../kern/dialog.js';
import { eingabe } from '../kern/eingabe.js';
import { registriereReiter, registriereTurmErweiterung } from '../kern/registry.js';
import {
  klotz, schildText, umrissText, schreiben, fuelle, STEIN, ORANGE, GRUEN, ROT, GOLD, WEISS, BLASS
} from '../kern/grafik.js';
import { eigener_name } from '../spiel/turm_lauf.js';
import { daten_laden, daten_speichern, figuren_liste, klartext, name_sauber, FARBEN, MAX_NAME } from './daten.js';
import { MODI, MINIGAMES } from './modi.js';
import * as tasten from './tasten.js';
import { Raum, Beitritt, raum_sauber, raum_link, RAUM_LAENGE } from './netz.js';
import { stream, steuer_link } from './stream.js';
import { einstellungen } from '../kern/einstellungen.js';

const TASTEN_ZEILEN = ['Links', 'Rechts', 'Springen'];
const DATENSCHUTZ = [
  'Verbunden wird über den freien Dienst PeerJS (mit Google-STUN).',
  'Dein Mitspieler kann dabei deine IP-Adresse sehen.'
];
const DATENSCHUTZ_STREAM = [
  'Die Handys verbinden sich über freie Nachrichten-Server (EMQX, HiveMQ).',
  'Spielernamen und Tasten sind dort nicht geheim.'
];

// Raum-Code aus einem geteilten Link (?raum=ABCDE)
export const einladung = { code: '' };

// Eine fertige Verbindung wird zur Partie
function oeffne_partie(lobby, angaben, zurueck) {
  const verbindung = lobby.nimm();
  if (verbindung.art === 'rennen') szenen.oeffne('rennen', { verbindung, zurueck });
  else if (!verbindung.gastgeber) szenen.oeffne('zwei_gast', { verbindung, zurueck });
  else {
    const { modus, skins, name, ersatz, liste } = angaben;
    szenen.oeffne('zwei', {
      modus,
      // Die Figur des Gasts nur, wenn es sie hier auch gibt
      skins: [skins, liste.includes(verbindung.partner_skin) ? verbindung.partner_skin : ersatz],
      namen: [name, verbindung.partner_name],
      netz: verbindung, zurueck
    });
  }
}

async function beitreten_fragen() {
  const text = await frageText({ titel: 'Raum-Code eingeben', max: 80, wert: einladung.code });
  if (text === null) return '';
  // Auch ein ganzer Link darf hineinkopiert werden
  const code = raum_sauber(/raum=([A-Za-z0-9]+)/.exec(text)?.[1] ?? text);
  return code.length === RAUM_LAENGE ? code : null;
}

async function teile_raum(menue, code, link = raum_link) {
  const art = await teileText(link(code));
  if (art === 'kopiert') menue.meldung = t('Kopiert. Füge es in den Chat ein.');
}

class ZweiReiter {
  constructor() {
    // null = die Minigame-Auswahl ist offen
    this.modus = MODI[0];
    this.minigame = MINIGAMES[0];
    this.wahl = [null, null];
    this.netzskin = null;
    // Die Ansicht "Online spielen" und die offene Verbindung darin
    this.online = !!einladung.code;
    this.lobby = null;
    this.meldung = '';
    this.veraltet = false;
    // Die Ansicht "Tasten ändern" und das Feld, das auf eine Taste wartet
    this.belegen = false;
    this.wartet = null;
  }

  // Beim Warten sind auch T und M ganz normale Tasten (und werden abgelehnt)
  get tippt() { return this.wartet !== null; }

  get gewaehlt() { return this.modus ?? this.minigame; }

  oeffnen() {
    this.belegen = false;
    this.wartet = null;
    this.alle = figuren_liste();
    const daten = daten_laden();
    this.rekorde = daten.rekorde;
    this.namen = daten.namen;
    this.netzname = daten.netzname;
    const gemerkt = [...daten.skins, '', ''];

    for (let i = 0; i < 2; i++) {
      let wunsch = this.wahl[i] || gemerkt[i];
      if (!this.alle.includes(wunsch)) {
        // P1 wie im Einzelspieler, P2 möglichst eine andere
        const andere = this.alle.filter((s) => s !== this.wahl[0]);
        wunsch = i === 0 ? v.skin : (andere[0] ?? this.alle[0]);
        if (!this.alle.includes(wunsch)) wunsch = STANDARD_SKIN;
      }
      this.wahl[i] = wunsch;
    }
    if (!this.alle.includes(this.netzskin)) {
      this.netzskin = this.alle.includes(daten.netzskin) ? daten.netzskin : this.wahl[0];
    }
  }

  merken() {
    const daten = daten_laden();
    daten.namen = [...this.namen];
    daten.netzname = this.netzname;
    daten.skins = [...this.wahl];
    daten.netzskin = this.netzskin;
    daten_speichern(daten);
  }

  blaettere(name, richtung) {
    const nummer = this.alle.indexOf(name) + richtung;
    return this.alle[(nummer + this.alle.length) % this.alle.length];
  }

  async tippe_name(i) {
    const alt = i === 'netz' ? this.netzname : this.namen[i];
    const text = await frageText({ titel: 'Dein Name', wert: alt, max: MAX_NAME });
    if (text === null) return;
    if (i === 'netz') this.netzname = name_sauber(text);
    else this.namen[i] = name_sauber(text);
    this.merken();
  }

  los() {
    this.merken();
    this.veraltet = true;
    // Beim Streamen tragen die Handys ihre eigene Figur und ihren Namen
    const handy = [0, 1].map((i) => (stream.sitze[i]?.conn ? stream.sitze[i] : null));
    szenen.oeffne('zwei', {
      modus: this.gewaehlt,
      skins: this.wahl.map((skin, i) => (this.alle.includes(handy[i]?.skin) ? handy[i].skin : skin)),
      namen: this.namen.map((name, i) => handy[i]?.name ?? name),
      zurueck: () => {}
    });
  }

  // ===== Als Steuergerät beitreten =====

  steuern(code) {
    this.abbrechen();
    this.merken();
    // Ein Steuergerät streamt nicht selbst
    if (v.streamen) {
      v.streamen = false;
      einstellungen.speichern();
    }
    szenen.oeffne('steuer', { raum: code });
  }

  async steuern_mit_code(menue) {
    const code = await beitreten_fragen();
    if (code === null) menue.meldung = t('So ein Raum-Code hat {} Zeichen.', RAUM_LAENGE);
    else if (code) {
      menue.meldung = '';
      this.steuern(code);
    }
  }

  // ===== Online =====

  zeige_online(menue, an) {
    this.abbrechen();
    this.online = an;
    menue.meldung = '';
    menue.ui.wahl = -1;
  }

  eroeffnen(menue) {
    this.abbrechen();
    this.merken();
    menue.meldung = '';
    this.lobby = new Raum({ name: this.netzname });
  }

  beitreten(code) {
    this.abbrechen();
    this.merken();
    this.lobby = new Beitritt(code, { name: this.netzname, skin: this.netzskin });
  }

  async beitreten_mit_code(menue) {
    const code = await beitreten_fragen();
    if (code === null) menue.meldung = t('So ein Raum-Code hat {} Zeichen.', RAUM_LAENGE);
    else if (code) {
      menue.meldung = '';
      this.beitreten(code);
    }
  }

  abbrechen() {
    this.lobby?.schliessen();
    this.lobby = null;
  }

  schliessen() {
    this.wartet = null;
    this.abbrechen();
  }

  // ===== Tasten ändern =====

  zeige_belegung(menue, an) {
    this.belegen = an;
    this.wartet = null;
    menue.meldung = '';
    menue.ui.wahl = -1;
  }

  ereignis(e, menue) {
    if (!this.belegen || e.art !== 'taste') return false;
    if (this.wartet) {
      if (e.wiederholung) return true;
      if (e.code === 'Escape') {
        this.wartet = null;
        menue.meldung = '';
        return true;
      }
      const grund = tasten.setze(this.wartet[0], this.wartet[1], e.code, e.key);
      menue.meldung = grund ? t(grund) : '';
      if (!grund) this.wartet = null;
      return true;
    }
    if (e.code === 'Escape') {
      this.zeige_belegung(menue, false);
      return true;
    }
    return false;
  }

  zeichne_belegung(ctx, menue) {
    const mitte = v.breite / 2;
    menue.knopf([30, 92, 235, 46], '< Zurück', () => this.zeige_belegung(menue, false));
    schildText(ctx, 'Tasten für zwei an einer Tastatur', 16, mitte, 115, GOLD);
    for (let s = 0; s < 2; s++) {
      klartext(ctx, this.namen[s] || `P${s + 1}`, 20, FARBEN[s], mitte - 100 + s * 360, 172);
    }
    TASTEN_ZEILEN.forEach((zeile, i) => {
      const y = 215 + i * 78;
      schildText(ctx, zeile, 16, mitte - 420, y + 29);
      for (let s = 0; s < 2; s++) {
        const an = this.wartet?.[0] === s && this.wartet[1] === i;
        menue.knopf([mitte - 260 + s * 360, y, 320, 58], an ? t('Taste drücken ...') : tasten.taste_name(s, i),
          () => { this.wartet = [s, i]; menue.meldung = ''; }, { roh: true, gewaehlt: an });
      }
    });
    menue.knopf([mitte - 160, 555, 320, 50], 'Standard', () => {
      tasten.standard();
      this.wartet = null;
      menue.meldung = '';
    }, { farben: GRUEN });
    schildText(ctx, 'Feld anklicken, dann Taste drücken. ESC bricht ab.', 14, mitte, 650);
    schildText(ctx, 'Nicht möglich: ESC, E, M, T, P, B, Punkt, Enter', 10, mitte, 700, BLASS);
  }

  // In jedem Schritt, solange das Menü offen ist
  aktualisieren(menue) {
    if (this.veraltet) {
      // Zurück aus einer Partie: neue Rekorde zeigen
      this.veraltet = false;
      this.rekorde = daten_laden().rekorde;
      menue.meldung = this.meldung ? t(this.meldung) : '';
      this.meldung = '';
    }
    const lobby = this.lobby;
    if (!lobby) return;
    if (lobby.stream) {
      // Der Code gehört zu einem Stream
      einladung.code = '';
      this.online = false;
      this.steuern(lobby.code);
    } else if (lobby.fehler) {
      menue.meldung = t(lobby.fehler);
      this.abbrechen();
    } else if (lobby.verbindung) {
      this.lobby = null;
      this.veraltet = true;
      einladung.code = '';
      oeffne_partie(lobby, {
        modus: this.gewaehlt, skins: this.netzskin, ersatz: this.wahl[1], liste: this.alle,
        name: this.netzname
      }, (meldung) => { this.meldung = meldung; });
    }
  }

  // ===== Zeichnen =====

  // Eine Figur im Kasten mit Name (anklickbar) und Pfeilen
  zeichne_figur(ctx, menue, x, farbe, name, leer, skin, tippen, blaettern) {
    klotz(ctx, [x - 125, 92, 250, 262], STEIN, 6);
    fuelle(ctx, farbe, x - 110, 142, 220, 6);
    menue.knopf([x - 112, 100, 224, 36], '', tippen);
    fuelle(ctx, 'rgb(25,28,45)', x - 107, 105, 214, 26);
    schreiben(ctx, name || t(leer), 20, name ? farbe : BLASS, { center: [x, 119] });
    ctx.drawImage(figur(skin).bild, x - 100, 148);
    if (this.alle.length > 1) {
      menue.knopf([x - 186, 190, 54, 60], '<', () => blaettern(-1), { farben: GRUEN });
      menue.knopf([x + 132, 190, 54, 60], '>', () => blaettern(1), { farben: GRUEN });
    }
  }

  // Die drei Modus-Knöpfe, darunter die Minigames
  zeichne_modi(menue) {
    const mitte = v.breite / 2;
    [...MODI, null].forEach((klasse, i) => {
      menue.knopf([mitte - 490 + i * 340, 420, 300, 56], klasse?.titel ?? 'Minigames',
        () => { this.modus = klasse; }, { gewaehlt: this.modus === klasse });
    });
    if (this.modus !== null) return;
    // Drei je Zeile, jede Zeile mittig
    MINIGAMES.forEach((klasse, i) => {
      const zeile = Math.floor(i / 3);
      const anzahl = Math.min(3, MINIGAMES.length - zeile * 3);
      const x = mitte - anzahl * 180 + 10 + (i % 3) * 360;
      menue.knopf([x, 484 + zeile * 46, 340, 38], klasse.titel,
        () => { this.minigame = klasse; }, { gewaehlt: this.minigame === klasse, groesse: 16 });
    });
  }

  zeichne_ziel(ctx) {
    this.gewaehlt.ziel.forEach((zeile, i) => schildText(ctx, zeile, 10, v.breite / 2, 588 + i * 30));
  }

  zeichnen(ctx, menue) {
    if (this.belegen) return this.zeichne_belegung(ctx, menue);
    if (this.online) return this.zeichne_online(ctx, menue);
    if (v.streamen) return this.zeichne_stream(ctx, menue);
    const mitte = v.breite / 2;

    for (let i = 0; i < 2; i++) {
      const x = mitte - 300 + i * 600;
      this.zeichne_figur(ctx, menue, x, FARBEN[i], this.namen[i], `P${i + 1}`, this.wahl[i],
        () => this.tippe_name(i),
        (r) => { this.wahl[i] = this.blaettere(this.wahl[i], r); this.merken(); });
      if (!eingabe.istTouch) schildText(ctx, tasten.zeile_text(i), 10, x, 376, FARBEN[i]);
      else schildText(ctx, 'Knöpfe unten auf deiner Seite', 10, x, 376, FARBEN[i]);
    }
    umrissText(ctx, 'gegen', 10, GOLD, mitte, 190);
    umrissText(ctx, 'oder mit', 10, GOLD, mitte, 216);
    umrissText(ctx, 'Namen ändern:', 10, WEISS, mitte, 278);
    umrissText(ctx, 'oben anklicken', 10, WEISS, mitte, 302);
    if (!eingabe.istTouch) {
      menue.knopf([mitte - 100, 324, 200, 36], 'Tasten ändern', () => this.zeige_belegung(menue, true),
        { groesse: 14 });
    }

    this.zeichne_modi(menue);
    const online = () => this.zeige_online(menue, true);

    this.zeichne_ziel(ctx);
    this.zeichne_rekord(ctx);
    menue.knopf([mitte - 180, 672, 360, 50], 'Start', () => this.los(), { farben: GRUEN });
    menue.knopf([mitte + 240, 672, 340, 50], 'Online spielen', online);
    if (eingabe.istTouch) {
      menue.knopf([mitte - 580, 672, 340, 50], 'Als Steuergerät', () => this.steuern_mit_code(menue));
    }
  }

  zeichne_rekord(ctx) {
    const x = v.breite / 2 - 580;
    const rekord = this.gewaehlt.rekord && this.rekorde[this.gewaehlt.rekord];
    if (!rekord) return;
    umrissText(ctx, 'Euer Rekord:', 10, GOLD, x, 600);
    umrissText(ctx, this.gewaehlt.zeitrekord ? `${(rekord / 10).toFixed(1)} s` : `${rekord} m`,
      20, GOLD, x, 625);
  }

  // Dieses Gerät streamt: wer steuert, Raum-Code, Spielwahl
  zeichne_stream(ctx, menue) {
    const mitte = v.breite / 2;

    for (let i = 0; i < 2; i++) {
      const x = mitte - 480 + i * 960;
      const sitz = stream.sitze[i];
      const handy = sitz?.conn ? sitz : null;
      if (handy) {
        klotz(ctx, [x - 125, 92, 250, 262], STEIN, 6);
        fuelle(ctx, FARBEN[i], x - 110, 142, 220, 6);
        klartext(ctx, `P${i + 1}  ${handy.name}`, 14, FARBEN[i], x, 112);
        ctx.drawImage(figur(this.alle.includes(handy.skin) ? handy.skin : this.wahl[i]).bild, x - 100, 148);
      } else {
        this.zeichne_figur(ctx, menue, x, FARBEN[i], this.namen[i], `P${i + 1}`, this.wahl[i],
          () => this.tippe_name(i),
          (r) => { this.wahl[i] = this.blaettere(this.wahl[i], r); this.merken(); });
      }
      schildText(ctx, handy ? (handy.fort ? 'Handy im Hintergrund' : 'Handy verbunden') : 'Kein Handy',
        10, x, 376, handy && !handy.fort ? FARBEN[i] : BLASS);
    }

    if (stream.code) {
      schildText(ctx, 'Raum-Code für die Handys:', 14, mitte, 108, GOLD);
      klotz(ctx, [mitte - 190, 130, 380, 76], ORANGE, 6);
      schreiben(ctx, stream.code, 40, WEISS, { center: [mitte, 170] });
      menue.knopf([mitte - 160, 224, 320, 46], 'Link teilen',
        () => teile_raum(menue, stream.code, steuer_link), { farben: GRUEN });
      schreiben(ctx, steuer_link(stream.code), 10, WEISS, { center: [mitte, 294] });
      schildText(ctx, 'oder am Handy: 2 Spieler > Als Steuergerät', 10, mitte, 326);
    } else {
      schildText(ctx, 'Raum wird eröffnet ...', 14, mitte, 170, GOLD);
    }
    if (stream.fehler) schildText(ctx, stream.fehler, 10, mitte, 352, 'rgb(255,110,90)');
    else schildText(ctx, 'Die Handys brauchen nur Internet.', 10, mitte, 356, GOLD);

    this.zeichne_modi(menue);
    this.zeichne_ziel(ctx);
    this.zeichne_rekord(ctx);
    menue.knopf([mitte - 180, 672, 360, 50], 'Start', () => this.los(), { farben: GRUEN });
    menue.knopf([mitte + 240, 672, 340, 50], 'Streamen beenden', () => {
      v.streamen = false;
      einstellungen.speichern();
      menue.ui.wahl = -1;
    }, { farben: ROT });
    DATENSCHUTZ_STREAM.forEach((zeile, i) => umrissText(ctx, zeile, 10, BLASS, mitte, 738 + i * 18));
  }

  zeichne_online(ctx, menue) {
    const mitte = v.breite / 2;
    const lobby = this.lobby;
    menue.knopf([30, 92, 235, 46], '< Zurück', () => this.zeige_online(menue, false));
    this.zeichne_figur(ctx, menue, mitte, FARBEN[0], this.netzname, 'Dein Name', this.netzskin,
      () => this.tippe_name('netz'),
      (r) => { this.netzskin = this.blaettere(this.netzskin, r); this.merken(); });

    for (const [text, x, y, farbe] of [
      ['Eröffnen: du bist P1', -440, 200, FARBEN[0]], ['Beitreten: du bist P2', -440, 244, FARBEN[1]],
      ['Jeder spielt an seinem Gerät', 440, 200, GOLD], ['Wer eröffnet, wählt den Modus', 440, 244, WEISS],
      ['Nur ein Bildschirm? Einstellungen > Streamen', 0, 362, BLASS]
    ]) schildText(ctx, text, 10, mitte + x, y, farbe);
    schildText(ctx, eingabe.istTouch ? 'Steuerung: wischen und tippen' : tasten.online_text(),
      10, mitte, 382);

    if (lobby && !lobby.gastgeber) {
      umrissText(ctx, t('Verbinde mit Raum {} ...', lobby.code), 20, GOLD, mitte, 520);
      menue.knopf([mitte - 160, 640, 320, 50], 'Abbrechen', () => this.abbrechen(), { farben: ROT });
    } else if (lobby) {
      this.zeichne_modi(menue);
      if (lobby.code) {
        schildText(ctx, 'Dein Raum-Code:', 14, mitte - 430, 602);
        klotz(ctx, [mitte - 190, 592, 380, 76], ORANGE, 6);
        schreiben(ctx, lobby.code, 40, WEISS, { center: [mitte, 632] });
        schildText(ctx, 'Warte auf den Mitspieler ...', 10, mitte - 430, 646, GOLD);
        menue.knopf([mitte + 250, 607, 320, 50], 'Link teilen', () => teile_raum(menue, lobby.code),
          { farben: GRUEN });
      } else {
        schildText(ctx, 'Raum wird eröffnet ...', 14, mitte, 620, GOLD);
      }
      menue.knopf([mitte - 160, 682, 320, 34], 'Abbrechen', () => this.abbrechen(),
        { farben: ROT, groesse: 14 });
    } else {
      this.zeichne_modi(menue);
      this.zeichne_ziel(ctx);
      if (einladung.code) {
        menue.knopf([mitte - 290, 672, 580, 50], t('Raum {} beitreten', einladung.code),
          () => this.beitreten(einladung.code), { farben: GRUEN, roh: true });
        menue.knopf([mitte + 330, 672, 320, 50], 'Raum eröffnen', () => this.eroeffnen(menue));
      } else {
        menue.knopf([mitte - 500, 672, 320, 50], 'Raum eröffnen', () => this.eroeffnen(menue),
          { farben: GRUEN });
        menue.knopf([mitte - 160, 672, 320, 50], 'Raum beitreten', () => this.beitreten_mit_code(menue),
          { farben: GRUEN });
        menue.knopf([mitte + 180, 672, 320, 50], 'Als Steuergerät', () => this.steuern_mit_code(menue));
      }
    }
    DATENSCHUTZ.forEach((zeile, i) => umrissText(ctx, zeile, 10, BLASS, mitte, 724 + i * 18));
  }
}

registriereReiter({
  id: 'zwei', titel: '2 Spieler', reihenfolge: 20,
  erzeuge: () => new ZweiReiter()
});

// ===== Live-Rennen unten im Turm-Duell =====

const rennen = {
  lobby: null,
  meldung: '',
  veraltet: false,

  abbrechen() {
    this.lobby?.schliessen();
    this.lobby = null;
  },

  oeffnen() {},
  schliessen() { this.abbrechen(); },

  aktualisieren(menue) {
    if (this.veraltet) {
      this.veraltet = false;
      menue.meldung = this.meldung ? t(this.meldung) : '';
      this.meldung = '';
    }
    const lobby = this.lobby;
    if (!lobby) return;
    if (lobby.stream) {
      menue.meldung = t('Dieser Raum ist ein Stream für Steuergeräte.');
      this.abbrechen();
    } else if (lobby.fehler) {
      menue.meldung = t(lobby.fehler);
      this.abbrechen();
    } else if (lobby.verbindung) {
      this.lobby = null;
      this.veraltet = true;
      const daten = daten_laden();
      const liste = figuren_liste();
      oeffne_partie(lobby, {
        // Falls der Raum doch eine 2-Spieler-Partie ist
        modus: MODI[0], skins: v.skin, ersatz: v.skin, liste, name: daten.netzname
      }, (meldung) => { this.meldung = meldung; });
    }
  },

  async beitreten(menue) {
    const code = await beitreten_fragen();
    if (code === null) menue.meldung = t('So ein Raum-Code hat {} Zeichen.', RAUM_LAENGE);
    if (!code) return;
    this.abbrechen();
    menue.meldung = '';
    this.lobby = new Beitritt(code, { name: eigener_name(), skin: v.skin });
  },

  zeichnen(ctx, menue, ansicht) {
    const mitte = v.breite / 2;
    const lobby = this.lobby;
    if (!lobby) {
      schildText(ctx, 'Live-Rennen: beide klettern denselben Turm gleichzeitig', 14, mitte, 606, GOLD);
      menue.knopf([mitte - 340, 636, 320, 46], 'Rennen eröffnen', () => {
        menue.meldung = '';
        this.lobby = new Raum({ name: eigener_name(), art: 'rennen', turm: ansicht.code });
      }, { farben: GRUEN });
      menue.knopf([mitte + 20, 636, 320, 46], 'Rennen beitreten', () => this.beitreten(menue),
        { farben: GRUEN });
    } else if (!lobby.gastgeber) {
      umrissText(ctx, t('Verbinde mit Raum {} ...', lobby.code), 20, GOLD, mitte, 610);
      menue.knopf([mitte - 160, 652, 320, 46], 'Abbrechen', () => this.abbrechen(), { farben: ROT });
    } else {
      umrissText(ctx, lobby.code ? t('Raum-Code: {}   Turm: {}', lobby.code, lobby.angaben.turm)
        : t('Raum wird eröffnet ...'), 20, GOLD, mitte, 602);
      if (lobby.code) {
        menue.knopf([mitte - 340, 640, 320, 46], 'Link teilen', () => teile_raum(menue, lobby.code),
          { farben: GRUEN });
      }
      menue.knopf([mitte + 20, 640, 320, 46], 'Abbrechen', () => this.abbrechen(), { farben: ROT });
    }
    DATENSCHUTZ.forEach((zeile, i) => umrissText(ctx, zeile, 10, BLASS, mitte, 704 + i * 20));
  }
};

registriereTurmErweiterung(rennen);
