// Level-Editor für Maus und Finger (level_editor.py).

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereSzene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { eingabe } from '../kern/eingabe.js';
import { Rect } from '../kern/rect.js';
import { frageText, waehleDatei, speichereDatei } from '../kern/dialog.js';
import { speicher } from '../kern/speicher.js';
import { Knoepfe } from '../kern/ui.js';
import { fuelle, schreiben, GOLD, WEISS, ROT, ORANGE } from '../kern/grafik.js';
import { Plattform, STACHEL_HOEHE } from '../spiel/plattform.js';
import * as level_daten from '../spiel/level_daten.js';
import * as physik from '../spiel/level_physik.js';
import { rahmen, eingabefeld, passend, klotzText } from './gemeinsam.js';

const OBEN = 112, UNTEN = 40;
const RASTER_X = 20, RASTER_Y = 25;
const MAX_RUECKGAENGIG = 200;
const NAMEN = {
  gras: 'Gras', stein: 'Stein', eis: 'Eis', beweglich: 'Fährt', fallend: 'Fällt',
  stacheln: 'Stacheln', start: 'Start', ziel: 'Ziel'
};
const LEISTE = 'rgb(25,30,60)';

const kopie = (platten) => platten.map((p) => ({ ...p }));
const stand = (name, platten) => JSON.stringify([name, platten]);

class Editor {
  constructor({ id = null } = {}) {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    this.typ = 'gras';
    this.breite = 160;
    this.raster = true;
    this.loeschModus = false;
    this.meldung = '';
    this.frage = null;
    this.auswahl = null;
    this.auswahl_seite = 0;
    this.ziehen = null;
    this.druck = null;
    this.zeiger = null;
    this.neu();
    if (id) this.oeffnen(id);
  }

  // T heißt hier "Testen" und nicht "Ton"
  get tippt() { return true; }
  get pausierbar() { return false; }

  betreten() {
    this.warnung = (e) => { if (this.geaendert) e.preventDefault(); };
    addEventListener('beforeunload', this.warnung);
  }

  verlassen() { removeEventListener('beforeunload', this.warnung); }

  // Zurück vom Testen
  wieder() {
    this.druck = this.ziehen = null;
    this.ui.liste = [];
  }

  // ===== Laden und speichern =====

  neu() {
    this.id = null;
    this.levelName = '';
    this.platten = [level_daten.plattform('start', 300, 125, 200)];
    this.fertigGeladen();
  }

  fertigGeladen() {
    this.gespeichert = stand(this.levelName, this.platten);
    this.verlauf = [];
    this.ziehen = this.druck = null;
    const start = this.platten.find((p) => p.typ === 'start');
    this.kamera = start ? Math.max(0, 600 - (v.boden_y - start.hoehe)) : 0;
    this.pruefen();
  }

  get geaendert() { return stand(this.levelName, this.platten) !== this.gespeichert; }

  oeffnen(id) {
    const level = level_daten.finde(id);
    if (!level) {
      this.meldung = 'Diese Datei ist kaputt.';
      return;
    }
    // Eingebaute werden als Kopie geöffnet
    const eigen = level_daten.eigene().some((e) => e.id === id);
    this.id = eigen ? id : null;
    this.levelName = level.name;
    this.platten = level.plattformen;
    this.meldung = '';
    this.fertigGeladen();
  }

  speichern() {
    const vorher = this.id;
    const [id, grund] = level_daten.speichern(this.levelName, this.platten, this.id);
    if (id === null) {
      this.meldung = grund;
      if (!level_daten.sauber(this.levelName)) this.nameTippen();
      return false;
    }
    this.id = id;
    this.levelName = this.levelName.trim();
    this.gespeichert = stand(this.levelName, this.platten);
    this.meldung = vorher && vorher !== id ? 'Als neues Level gespeichert, das alte bleibt.' : 'Gespeichert.';
    return true;
  }

  async nameTippen() {
    const text = await frageText({
      titel: 'Hier Namen eingeben', wert: this.levelName, max: level_daten.MAX_NAME,
      filter: (s) => s.replace(/[^\p{L}\p{N} _-]/gu, '')
    });
    if (text !== null) {
      this.levelName = text;
      this.meldung = '';
    }
  }

  fragen(text, antworten) {
    this.frage = { text, antworten };
    this.ui.liste = [];
    this.ui.wahl = antworten.length - 1;
  }

  // Vor Neu, Öffnen und Schließen: nichts Ungespeichertes verlieren
  sicher(weiter) {
    if (!this.geaendert) {
      weiter();
      return;
    }
    this.meldung = '';
    this.fragen(t('Änderungen speichern?'), [
      ['Speichern', () => { if (this.speichern()) weiter(); }],
      ['Verwerfen', weiter],
      ['Abbrechen', () => {}]
    ]);
  }

  listeZeigen() {
    this.auswahl = level_daten.eigene();
    this.auswahl_seite = 0;
    this.ui.liste = [];
    this.ui.wahl = 0;
  }

  loeschenFragen(id) {
    this.fragen(t('{} wirklich löschen?', id.replace(/\.json$/, '')), [
      ['Löschen', () => {
        if (!level_daten.loeschen(id)) {
          this.meldung = 'Löschen ging nicht.';
        } else if (id === this.id) {
          // Das offene Level bleibt im Editor, ist aber ungespeichert
          this.id = null;
          this.gespeichert = '';
        }
        this.listeZeigen();
      }],
      ['Abbrechen', () => {}]
    ]);
  }

  async importieren() {
    const datei = await waehleDatei('.json,application/json', 'text', 1000000);
    if (!datei) return;
    const [id, grund] = datei.zuGross ? [null, 'Diese Datei ist zu groß.'] : level_daten.importieren(datei.text);
    if (id === null) this.meldung = grund;
    else this.sicher(() => this.oeffnen(id));
  }

  // Als .json wie in der .exe
  exportieren() {
    const name = level_daten.sauber(this.levelName) || 'Level';
    const gespeichert = this.id && speicher.lese('level_eigene', {})[this.id];
    const daten = this.geaendert || !gespeichert ? { name: this.levelName.trim() || name, plattformen: this.platten } : gespeichert;
    speichereDatei(level_daten.id_fuer(name), JSON.stringify(daten));
  }

  // ===== Bauen =====

  merken(alt = kopie(this.platten)) {
    this.verlauf.push(alt);
    if (this.verlauf.length > MAX_RUECKGAENGIG) this.verlauf.shift();
  }

  rueckgaengig() {
    if (!this.verlauf.length) return;
    this.platten = this.verlauf.pop();
    this.ziehen = null;
    this.pruefen();
  }

  pruefen() {
    // Geprüft wird das Level so, wie es gespielt wird
    this.gebaut = physik.aufbau(this.platten, eingabe.istTouch);
    this.wege = physik.pruefe(this.gebaut.platten);
    this.geist = null;
  }

  bildY(hoehe) { return v.boden_y - hoehe + this.kamera; }

  rechteck(p) { return new Rect(p.x, this.bildY(p.hoehe), p.breite, v.plattform_dicke); }

  treffer(x, y) {
    for (let i = this.platten.length - 1; i >= 0; i--) {
      const r = this.rechteck(this.platten[i]);
      const oben = this.platten[i].typ === 'stacheln' ? STACHEL_HOEHE : 0;
      // Für den Finger etwas großzügiger
      const rand = eingabe.istTouch ? 14 : 0;
      if (x >= r.left - rand && x < r.right + rand && y >= r.top - oben - rand && y < r.bottom + rand) return i;
    }
    return null;
  }

  anStelle(typ, x, y, breite) {
    let hoehe = v.boden_y + this.kamera - y;
    if (this.raster) {
      x = Math.round(x / RASTER_X) * RASTER_X;
      hoehe = Math.round(hoehe / RASTER_Y) * RASTER_Y;
    }
    return level_daten.plattform(typ, x, hoehe, breite);
  }

  neueAn(x, y) {
    return this.anStelle(this.typ, x - this.breite / 2, y - (v.plattform_dicke >> 1), this.breite);
  }

  // Start und Ziel gibt es nur einmal: der alte zählt nicht mit
  ersetzt(neu, p) { return p.typ === neu.typ && (neu.typ === 'start' || neu.typ === 'ziel'); }

  ueberlappt(neu, ohne = null) {
    const r = this.rechteck(neu);
    return this.platten.some((p, i) => i !== ohne && !this.ersetzt(neu, p) && r.colliderect(this.rechteck(p)));
  }

  setzen(x, y) {
    const neu = this.neueAn(x, y);
    if (this.ueberlappt(neu)) {
      this.meldung = 'Da ist schon eine Plattform.';
      return;
    }
    if (this.platten.length >= level_daten.MAX_PLATTFORMEN) return;
    this.merken();
    this.platten = [...this.platten.filter((p) => !this.ersetzt(neu, p)), neu];
    this.meldung = '';
    this.pruefen();
  }

  entfernen(x, y) {
    const i = this.treffer(x, y);
    if (i === null) return;
    this.merken();
    this.platten.splice(i, 1);
    this.pruefen();
  }

  scrollen(weite) {
    this.kamera = Math.max(0, Math.min(level_daten.MAX_HOEHE, this.kamera + weite));
    this.geist = null;
  }

  breiteAendern(richtung) {
    this.breite = Math.max(level_daten.MIN_BREITE, Math.min(level_daten.MAX_BREITE, this.breite + richtung * 20));
    this.geist = null;
  }

  testen() {
    const level = { name: this.levelName || t('Testlauf'), plattformen: kopie(this.platten) };
    if (!level_daten.spielbar(level)) {
      this.meldung = 'Zum Testen braucht es Start und Ziel.';
      return;
    }
    szenen.oeffne('level', { level, zurueck: () => szenen.schliesse(), hinweis: 'ESC: zurück zum Editor' });
  }

  beenden() { this.sicher(() => szenen.schliesse()); }

  // ===== Ereignisse =====

  ereignis(e) {
    if (this.frage || this.auswahl) {
      if (e.art === 'taste' && e.code === 'Escape') {
        if (this.frage) this.frage = null;
        else this.auswahl = null;
        return true;
      }
      return this.ui.ereignis(e);
    }
    if (e.art === 'taste') return this.taste(e);
    if (e.art === 'rad') {
      if (eingabe.gedrueckt('ShiftLeft') || eingabe.gedrueckt('ShiftRight')) this.breiteAendern(-Math.sign(e.dy));
      else this.scrollen(-Math.sign(e.dy) * 100);
      return true;
    }
    if (e.zeiger === 'mouse') this.zeiger = [e.x, e.y];

    if (e.art === 'zeiger_runter') {
      if (this.ziehen || this.druck) return true;
      if (e.y < OBEN) return this.ui.ereignis(e);
      if (e.y >= v.hoehe - UNTEN) return true;
      if (e.knopf === 2 || (e.knopf === 0 && this.loeschModus)) {
        this.entfernen(e.x, e.y);
        return true;
      }
      if (e.knopf !== 0) return true;
      const i = this.treffer(e.x, e.y);
      if (i === null) {
        this.druck = { id: e.id, x: e.x, y: e.y, kamera: this.kamera, rollt: false };
      } else {
        const r = this.rechteck(this.platten[i]);
        this.ziehen = { id: e.id, i, dx: e.x - r.x, dy: e.y - r.y, vorher: kopie(this.platten) };
      }
      return true;
    }
    if (e.art === 'zeiger_bewegt') {
      const z = this.ziehen, d = this.druck;
      if (z?.id === e.id) {
        const p = this.platten[z.i];
        const neu = this.anStelle(p.typ, e.x - z.dx, e.y - z.dy, p.breite);
        if (p.richtung) neu.richtung = p.richtung;
        if (!this.ueberlappt(neu, z.i)) this.platten[z.i] = neu;
      } else if (d?.id === e.id) {
        // Auf freier Fläche ziehen schiebt die Ansicht
        if (Math.abs(e.y - d.y) > 16 || Math.abs(e.x - d.x) > 24) d.rollt = true;
        if (d.rollt) this.scrollen(d.kamera + (e.y - d.y) - this.kamera);
      } else {
        this.ui.ereignis(e);
      }
      return true;
    }
    // hoch oder abgebrochen
    const z = this.ziehen, d = this.druck;
    if (z?.id === e.id) {
      this.ziehen = null;
      if (e.art === 'zeiger_abbruch') {
        this.platten = z.vorher;
      } else if (JSON.stringify(z.vorher) !== JSON.stringify(this.platten)) {
        this.merken(z.vorher);
        this.pruefen();
      }
      return true;
    }
    if (d?.id === e.id) {
      this.druck = null;
      if (e.art === 'zeiger_hoch' && !d.rollt) this.setzen(e.x, e.y);
      return true;
    }
    return e.art === 'zeiger_hoch' ? this.ui.ereignis(e) : false;
  }

  taste(e) {
    // Während des Ziehens wird nichts anderes geändert
    if (this.ziehen) return true;
    const code = e.code;
    const ziffer = /^(Digit|Numpad)([1-8])$/.exec(code);
    if (ziffer) this.typ = level_daten.TYPEN[ziffer[2] - 1];
    else if (code === 'KeyG') this.raster = !this.raster;
    else if (code === 'KeyT') this.testen();
    else if (code === 'KeyA' || code === 'ArrowLeft') this.breiteAendern(-1);
    else if (code === 'KeyD' || code === 'ArrowRight') this.breiteAendern(1);
    else if (code === 'PageUp') this.scrollen(400);
    else if (code === 'PageDown') this.scrollen(-400);
    else if (code === 'Home') this.kamera = 0;
    else if (code === 'KeyZ' || code === 'KeyY') this.rueckgaengig();
    else if (code === 'KeyP') this.speichern();
    else if (code === 'KeyX' || code === 'Delete') {
      if (this.zeiger && this.zeiger[1] >= OBEN && this.zeiger[1] < v.hoehe - UNTEN) this.entfernen(...this.zeiger);
    } else if (code === 'Escape') this.beenden();
    else return false;
    this.geist = null;
    return true;
  }

  schritt() {
    if (this.frage || this.auswahl || this.ziehen) return;
    const hoch = eingabe.gedrueckt('KeyW') || eingabe.gedrueckt('ArrowUp');
    const runter = eingabe.gedrueckt('KeyS') || eingabe.gedrueckt('ArrowDown');
    if (hoch !== runter) this.scrollen(hoch ? 12 : -12);
  }

  // ===== Zeichnen =====

  zeichnePlattform(ctx, p, durchsichtig = false) {
    const r = this.rechteck(p);
    const bild = new Plattform(r.x, r.y, r.w, r.h, p.typ, 0, { checkpoint: p.typ === 'ziel' });
    if (durchsichtig) ctx.globalAlpha = 0.5;
    bild.zeichnen(ctx);
    ctx.globalAlpha = 1;
  }

  zeichneWelt(ctx) {
    fuelle(ctx, 'rgb(70,110,165)', 0, 0, v.breite, v.hoehe);
    const erste = Math.max(0, Math.floor((this.kamera - v.hoehe + v.boden_y) / 100));
    for (let meter = erste; meter < erste + 11; meter++) {
      const y = this.bildY(meter * v.pixel_pro_meter);
      fuelle(ctx, 'rgb(95,135,190)', 0, y, v.breite, 1);
      schreiben(ctx, `${meter} m`, 10, WEISS, { topleft: [6, y - 14] });
    }
    this.platten.forEach((p, i) => {
      const r = this.rechteck(p);
      if (r.y < -100 || r.y > v.hoehe + 50) return;
      if (p.typ === 'beweglich') {
        const [links, rechts] = physik.bereich({ ...p, weite: this.gebaut.platten[i]?.weite });
        fuelle(ctx, WEISS, links, r.center[1], rechts - links, 2);
      }
      this.zeichnePlattform(ctx, p);
      if (p.typ === 'start' || p.typ === 'ziel') schreiben(ctx, t(NAMEN[p.typ]), 10, GOLD, { midtop: [r.centerx, r.bottom + 6] });
      if (p.typ === 'stacheln' || this.ziehen) return;
      const stufe = this.wege.get(i);
      if (stufe === undefined) {
        rahmen(ctx, 'rgb(255,60,60)', [r.x - 4, r.y - 4, r.w + 8, r.h + 8], 4);
        fuelle(ctx, 'rgb(255,60,60)', r.right - 11, r.top - 11, 22, 22);
        schreiben(ctx, 'x', 12, WEISS, { center: [r.right, r.top] });
      } else if (stufe === physik.SCHWER) {
        rahmen(ctx, 'rgb(255,200,0)', [r.x - 4, r.y - 4, r.w + 8, r.h + 8]);
      }
    });
  }

  // Vorschau unter der Maus: rot, wenn man dort nicht hinkäme
  zeichneGeist(ctx) {
    const pos = this.zeiger;
    if (eingabe.istTouch || !pos || this.loeschModus || this.ziehen || this.druck?.rollt ||
        pos[1] < OBEN || pos[1] >= v.hoehe - UNTEN || this.treffer(...pos) !== null) return;
    const neu = this.neueAn(...pos);
    if (this.ueberlappt(neu)) return;
    const schluessel = JSON.stringify(neu);
    if (this.geist?.schluessel !== schluessel) {
      let gut = neu.typ === 'stacheln' || neu.typ === 'start';
      if (!gut) {
        const platten = [...this.gebaut.platten,
          physik.umsetzen(neu, this.gebaut, eingabe.istTouch)];
        gut = [...this.wege.keys()].some((i) => {
          const d = this.platten[i].hoehe - neu.hoehe;
          return this.platten[i].typ !== 'ziel' && d >= -250 && d <= 440 &&
            physik.nachbarn(platten, i).has(platten.length - 1);
        });
      }
      this.geist = { schluessel, gut };
    }
    this.zeichnePlattform(ctx, neu, true);
    const r = this.rechteck(neu);
    rahmen(ctx, this.geist.gut ? 'rgb(90,230,120)' : 'rgb(255,60,60)', [r.x - 4, r.y - 4, r.w + 8, r.h + 8], 2);
  }

  zeichneLeisten(ctx) {
    fuelle(ctx, LEISTE, 0, 0, v.breite, OBEN);
    fuelle(ctx, LEISTE, 0, v.hoehe - UNTEN, v.breite, UNTEN);
    const knopf = (kasten, text, aktion, opts = {}) => this.ui.knopf(ctx, kasten, text, aktion, { groesse: 14, stufe: 3, ...opts });

    level_daten.TYPEN.forEach((typ, i) => {
      knopf([10 + i * 134, 8, 128, 46], `${i + 1} ${t(NAMEN[typ])}`, () => { this.typ = typ; this.loeschModus = false; this.geist = null; },
        { roh: true, farben: this.typ === typ && !this.loeschModus ? ORANGE : undefined });
    });
    knopf([1090, 8, 56, 46], '-', () => this.breiteAendern(-1));
    schreiben(ctx, t('Breite {}', this.breite), 12, WEISS, { center: [1215, 31] });
    knopf([1284, 8, 56, 46], '+', () => this.breiteAendern(1));
    knopf([1350, 8, 140, 46], this.raster ? 'Raster an' : 'Raster aus', () => { this.raster = !this.raster; }, { groesse: 12 });

    [
      ['Neu', () => this.sicher(() => { this.neu(); this.meldung = ''; })],
      ['Öffnen', () => this.sicher(() => this.listeZeigen())],
      ['Speichern', () => this.speichern()],
      ['Zurück', () => this.rueckgaengig()],
      ['Testen (T)', () => this.testen()],
      ['Löschen', () => { this.loeschModus = !this.loeschModus; this.geist = null; }, this.loeschModus ? ROT : undefined],
      ['Import', () => this.importieren()],
      ['Export', () => this.exportieren()],
      ['Schließen', () => this.beenden()]
    ].forEach(([text, aktion, farben], i) => knopf([10 + i * 114, 60, 108, 46], text, aktion, { farben, groesse: 12 }));

    const feld = [1040, 62, 340, 42];
    eingabefeld(ctx, feld, this.levelName, t('Hier Namen eingeben'), false, 14);
    this.ui.knopf(ctx, feld, '', () => this.nameTippen(), { unsichtbar: true });
    if (this.geaendert) {
      schreiben(ctx, '●', 20, 'rgb(255,200,0)', { center: [1420, 83] });
    }

    const ziel = this.platten.findIndex((p) => p.typ === 'ziel');
    let warnung = 'Ziel erreichbar.', farbe = 'rgb(90,230,120)';
    if (!this.platten.some((p) => p.typ === 'start')) [warnung, farbe] = ['Noch kein Start gesetzt.', 'rgb(255,200,0)'];
    else if (ziel < 0) [warnung, farbe] = ['Noch kein Ziel gesetzt.', 'rgb(255,200,0)'];
    else if (!this.wege.has(ziel)) [warnung, farbe] = ['ZIEL NICHT ERREICHBAR!', 'rgb(255,60,60)'];
    else if (this.wege.get(ziel) === physik.SCHWER) [warnung, farbe] = ['Ziel erreichbar, aber schwer.', 'rgb(255,200,0)'];
    const unten = v.hoehe - UNTEN + 20;
    schreiben(ctx, t(warnung), 12, farbe, { midleft: [10, unten] });
    passend(ctx, t(eingabe.istTouch
      ? 'Tippen: setzen   Ziehen: schieben / Ansicht rollen   Rot: unerreichbar'
      : 'Klick: setzen/ziehen  Rechts/X: löschen  Rad/W/S: rollen  A/D: Breite  P: speichern  Z: zurück'),
    10, 'rgb(150,160,200)', { midleft: [430, unten] }, 1060);

    if (this.meldung) klotzText(ctx, t(this.meldung), v.breite / 2, v.hoehe - UNTEN - 26, GOLD);
  }

  zeichneAuswahl(ctx) {
    fuelle(ctx, LEISTE, 350, 90, 800, 660);
    rahmen(ctx, WEISS, [350, 90, 800, 660], 4);
    schreiben(ctx, t('Level öffnen'), 16, GOLD, { center: [750, 126] });
    const seiten = Math.max(1, Math.ceil(this.auswahl.length / 8));
    this.auswahl_seite %= seiten;
    if (!this.auswahl.length) schreiben(ctx, t('Noch keine Level gespeichert.'), 12, WEISS, { center: [750, 300] });
    this.auswahl.slice(this.auswahl_seite * 8, this.auswahl_seite * 8 + 8).forEach(({ id, level }, nr) => {
      const y = 160 + nr * 62;
      const name = level ? level.name : t('{} (kaputt)', id.replace(/\.json$/, ''));
      this.ui.knopf(ctx, [380, y, 580, 50], name, () => {
        this.auswahl = null;
        this.oeffnen(id);
      }, { roh: true, groesse: 14 });
      this.ui.knopf(ctx, [975, y, 145, 50], 'Löschen', () => this.loeschenFragen(id), { groesse: 14 });
    });
    if (seiten > 1) {
      this.ui.knopf(ctx, [470, 680, 200, 45], t('Seite {}', `${this.auswahl_seite + 1}/${seiten}`), () => { this.auswahl_seite++; }, { roh: true, groesse: 14 });
    }
    this.ui.knopf(ctx, [830, 680, 200, 45], 'Abbrechen', () => { this.auswahl = null; }, { groesse: 14 });
  }

  zeichneFrage(ctx) {
    const { text, antworten } = this.frage;
    // Nur die Antworten sind anklickbar
    this.ui.beginne();
    fuelle(ctx, LEISTE, 370, 290, 760, 220);
    rahmen(ctx, GOLD, [370, 290, 760, 220], 4);
    passend(ctx, text, 16, WEISS, { center: [750, 345] }, 720);
    let x = 750 - antworten.length * 115 + 10;
    for (const [beschriftung, aktion] of antworten) {
      this.ui.knopf(ctx, [x, 420, 210, 55], beschriftung, () => { this.frage = null; aktion(); }, { groesse: 16 });
      x += 230;
    }
  }

  zeichnen(ctx) {
    this.ui.beginne();
    this.zeichneWelt(ctx);
    if (!this.frage && !this.auswahl) this.zeichneGeist(ctx);
    this.zeichneLeisten(ctx);
    if (this.auswahl) {
      this.ui.beginne();
      this.zeichneAuswahl(ctx);
    }
    if (this.frage) this.zeichneFrage(ctx);
  }
}

registriereSzene('editor', (daten) => new Editor(daten));
