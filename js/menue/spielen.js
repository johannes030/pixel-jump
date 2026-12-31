// Reiter "Spielen": Endlos, Level (eingebaute und eigene) oder Turm-Duell.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereReiter } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { einstellungen } from '../kern/einstellungen.js';
import { waehleDatei, speichereDatei } from '../kern/dialog.js';
import { speicher } from '../kern/speicher.js';
import { schildText, GOLD, BLASS, WEISS, GRUEN, ROT } from '../kern/grafik.js';
import { zeit_text } from '../spiel/anzeige.js';
import { spielwahl } from '../spiel/spielwahl.js';
import { TurmAnsicht } from '../spiel/turm_ansicht.js';
import * as level_daten from '../spiel/level_daten.js';
import * as bestzeiten from '../spiel/bestzeiten.js';
import { karte, levelBild, klotzText } from './gemeinsam.js';

const PRO_SEITE = 5;
const STUFEN = [[3, 'Leicht'], [7, 'Mittel'], [10, 'Schwer'], [16, 'Extrem']];

class SpielenReiter {
  constructor(menue) {
    this.menue = menue;
    this.turm = new TurmAnsicht();
    this.seite = 0;
    this.seite_eingebaut = 0;
    this.frage = null;
    this.veraltet = false;
    this.eingebaute = [];
    this.eigene = [];
    this.zeiten = {};
  }

  oeffnen() {
    this.turm.oeffnen(this.menue);
    this.lies();
    const dateien = [...this.eingebaute, ...this.eigene]
      .filter((e) => level_daten.spielbar(e.level)).map((e) => e.id);
    if (!dateien.includes(spielwahl.levelId)) spielwahl.levelId = dateien[0] ?? null;
    const nr = this.eingebaute.findIndex((e) => e.id === spielwahl.levelId);
    if (nr >= 0) this.seite_eingebaut = Math.floor(nr / PRO_SEITE);
  }

  lies() {
    this.eingebaute = level_daten.eingebaute();
    this.eigene = level_daten.eigene();
    this.frage = null;
    this.zeiten = {};
    for (const { id, level } of [...this.eingebaute, ...this.eigene]) {
      if (level) this.zeiten[id] = bestzeiten.beste(id, level);
    }
  }

  schliessen() { this.turm.schliessen(); }

  aktualisieren() {
    this.turm.aktualisieren(this.menue);
    // Nach dem Editor die Liste neu lesen
    if (this.veraltet) {
      this.veraltet = false;
      this.lies();
    }
  }

  waehle_modus(modus) {
    spielwahl.modus = modus;
    this.menue.meldung = '';
  }

  waehle(id, level) {
    this.frage = null;
    if (level_daten.spielbar(level)) {
      spielwahl.levelId = id;
      this.menue.meldung = '';
    } else {
      this.menue.meldung = t(level === null ? 'Diese Datei ist kaputt.' : 'Dem Level fehlt Start oder Ziel.');
    }
  }

  // Erst beim zweiten Mal wird wirklich gelöscht
  loeschen(id) {
    if (this.frage !== id) {
      this.frage = id;
      return;
    }
    const gut = level_daten.loeschen(id);
    if (spielwahl.levelId === id) spielwahl.levelId = null;
    this.oeffnen();
    this.menue.meldung = gut ? '' : t('Löschen ging nicht.');
  }

  async importieren() {
    const datei = await waehleDatei('.json,application/json', 'text', 1000000);
    if (!datei) return;
    const [id, grund] = datei.zuGross ? [null, 'Diese Datei ist zu groß.'] : level_daten.importieren(datei.text);
    if (id === null) {
      this.menue.meldung = t(grund);
      return;
    }
    this.oeffnen();
    this.waehle(id, level_daten.finde(id));
    this.seite = Math.max(0, Math.floor(this.eigene.findIndex((e) => e.id === id) / PRO_SEITE));
  }

  // Das Level als .json, wie es auch die .exe liest
  exportieren(id) {
    const roh = speicher.lese('level_eigene', {})[id];
    if (roh) speichereDatei(id, JSON.stringify(roh));
  }

  editor(id = null) {
    this.veraltet = true;
    szenen.oeffne('editor', { id });
  }

  ereignis(e) {
    if (e.art !== 'taste' || spielwahl.modus !== 'level' || this.menue.nurAnschauen) return false;
    if (e.code !== 'KeyX' && e.code !== 'Delete') return false;
    const nr = this.eigene.findIndex((x) => x.id === spielwahl.levelId);
    if (nr < 0) this.menue.meldung = t('Dieses Level kann man nicht löschen.');
    else if (Math.floor(nr / PRO_SEITE) === this.seite) this.loeschen(spielwahl.levelId);
    return true;
  }

  zeichnen(ctx) {
    const menue = this.menue, mitte = v.breite / 2;
    [['endlos', 'Endlos-Modus'], ['level', 'Level-Modus'], ['turm', 'Turm-Duell']].forEach(([modus, text], i) => {
      menue.knopf([mitte - 465 + i * 320, 92, 290, 52], text, () => this.waehle_modus(modus),
        { gewaehlt: spielwahl.modus === modus });
    });

    if (spielwahl.modus === 'turm') {
      this.turm.zeichnen(ctx, menue);
    } else if (spielwahl.modus === 'endlos') {
      schildText(ctx, 'Das Start-Schild startet das Endlosspiel.', 16, mitte, 220);
      if (menue.nurAnschauen) return;
      menue.knopf([mitte - 160, 300, 320, 70], 'Los!', () => spielwahl.starte(), { farben: GRUEN });
      menue.knopf([mitte - 160, 420, 320, 52], v.sprache === 'en' ? 'Deutsch' : 'English', () => {
        v.sprache = v.sprache === 'en' ? 'de' : 'en';
        einstellungen.speichern();
      }, { roh: true });
    } else {
      this.zeichneLevel(ctx);
    }
  }

  levelKarte(ctx, kasten, id, level, name, unter, blass) {
    const zeit = this.zeiten[id];
    karte(ctx, this.menue, kasten, {
      bild: levelBild(level, kasten[2] - 24, kasten[3] - 68),
      name, unter,
      oben: zeit != null ? zeit_text(zeit) : '',
      gewaehlt: spielwahl.levelId === id,
      farbe: blass ? BLASS : WEISS
    }, () => this.waehle(id, level));
  }

  zeichneLevel(ctx) {
    const menue = this.menue, mitte = v.breite / 2;
    const seiten = Math.max(1, Math.ceil(this.eingebaute.length / PRO_SEITE));
    this.seite_eingebaut = ((this.seite_eingebaut % seiten) + seiten) % seiten;
    const start = this.seite_eingebaut * PRO_SEITE;
    const sichtbar = this.eingebaute.slice(start, start + PRO_SEITE);

    klotzText(ctx, t('Level') + (seiten > 1 ? `  ${this.seite_eingebaut + 1}/${seiten}` : ''), mitte, 170, GOLD);
    if (!sichtbar.length) schildText(ctx, 'Die Level konnten nicht geladen werden.', 14, mitte, 290);
    let x = mitte - (sichtbar.length * 262 - 12) / 2;
    sichtbar.forEach(({ id, level }, i) => {
      const nummer = start + i + 1;
      const stufe = level.stufe ?? STUFEN.find(([bis]) => nummer <= bis)?.[1] ?? 'Extrem';
      this.levelKarte(ctx, [x + i * 262, 192, 250, 190], id, level, t(level.name), `${nummer} - ${t(stufe)}`);
    });
    if (seiten > 1) {
      for (const [zeichen, links, richtung] of [['<', 30, -1], ['>', v.breite - 90, 1]]) {
        menue.knopf([links, 250, 60, 70], zeichen, () => { this.seite_eingebaut += richtung; }, { farben: GRUEN });
      }
    }

    klotzText(ctx, t('Eigene Level'), mitte, 406, GOLD);
    const eSeiten = Math.max(1, Math.ceil(this.eigene.length / PRO_SEITE));
    this.seite = ((this.seite % eSeiten) + eSeiten) % eSeiten;
    const eigene = this.eigene.slice(this.seite * PRO_SEITE, (this.seite + 1) * PRO_SEITE);
    if (!eigene.length) schildText(ctx, 'Noch keine eigenen Level.', 14, mitte, 510);
    x = mitte - eigene.length * 120 + 10;
    eigene.forEach(({ id, level }, nr) => {
      const links = x + nr * 240;
      const name = level ? level.name : t('{} (kaputt)', id.replace(/\.json$/, ''));
      this.levelKarte(ctx, [links, 428, 220, 140], id, level, name, '', !level_daten.spielbar(level));
      if (menue.nurAnschauen) return;
      menue.knopf([links, 576, 220, 38], 'Bearbeiten', () => this.editor(id), { groesse: 16 });
      const fragt = this.frage === id;
      menue.knopf([links, 622, 108, 38], fragt ? 'Wirklich?' : 'Löschen', () => this.loeschen(id),
        { farben: fragt ? ROT : undefined, groesse: 14 });
      menue.knopf([links + 112, 622, 108, 38], 'Export', () => this.exportieren(id), { groesse: 14 });
    });

    if (menue.nurAnschauen) return;
    menue.knopf([mitte - 500, 680, 320, 50], 'Datei laden ...', () => this.importieren(), { farben: GRUEN });
    menue.knopf([mitte - 160, 680, 320, 50], '+ Neues Level', () => this.editor(), { farben: GRUEN });
    if (level_daten.spielbar(level_daten.finde(spielwahl.levelId))) {
      menue.knopf([mitte + 180, 680, 220, 50], 'Los!', () => spielwahl.starte(), { farben: GRUEN });
    }
    if (eSeiten > 1) {
      menue.knopf([mitte + 420, 680, 180, 50], `${this.seite + 1}/${eSeiten} >`, () => {
        this.seite++;
        this.frage = null;
      }, { roh: true });
    }
  }
}

registriereReiter({
  id: 'spielen', titel: 'Spielen', reihenfolge: 10,
  erzeuge: (menue) => new SpielenReiter(menue)
});
