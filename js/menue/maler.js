// Skin-Maler für Maus und Finger (skin_painter.py). Ein Finger malt, zwei
// Finger schieben und zoomen.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereSzene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { eingabe } from '../kern/eingabe.js';
import { frageText } from '../kern/dialog.js';
import { speicher } from '../kern/speicher.js';
import { bild as asset } from '../kern/assets.js';
import { Knoepfe } from '../kern/ui.js';
import * as skins from '../kern/skins.js';
import { flaeche, fuelle, schreiben, GOLD, WEISS, BLASS, ROT, GRUEN, ORANGE } from '../kern/grafik.js';
import { drin, rahmen, eingabefeld, klotzText, passend, karo } from './gemeinsam.js';
import * as namen from './skin_namen.js';

// Spieler1 ist auf einem Raster von 24 x 24 Kunstpixeln gemalt
const RASTER = 24;
// So weit darf man über die Figur hinaus malen
const UEBERHANG = 0.2;
const LEINWAND = [20, 84, 700, 696];
const ZELLE_MIN = 14, ZELLE_MAX = 120;
const MAX_RUECKGAENGIG = 200;
const FELD = 36, SPALTEN = 16, EIGENE_REIHEN = 3;
const PALETTE_ORT = [750, 132, SPALTEN * FELD, 8 * FELD];
const EIGENE_ORT = [750, 672, SPALTEN * FELD, EIGENE_REIHEN * FELD];
const REGLER = [750, 560, 530, 18];
const FELD_1 = [750, 484, 66, 52], FELD_2 = [862, 484, 66, 52], ERGEBNIS = [974, 484, 66, 52];

export const zuHex = (f) => '#' + f.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();

export function hexZuFarbe(text) {
  let h = String(text).trim().replace(/^#/, '');
  if (h.length === 3) h = [...h].map((z) => z + z).join('');
  return /^[0-9a-fA-F]{6}$/.test(h) ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
}

const mischen = (a, b, anteil) => a.map((x, i) => Math.floor((x * anteil + b[i] * (100 - anteil)) / 100 + 0.5));

function hsv(h, s, val) {
  const f = (n) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (val - val * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

function bauePalette() {
  const farben = [];
  for (let i = 0; i < SPALTEN; i++) farben.push(Array(3).fill(Math.round(255 * i / (SPALTEN - 1))));
  for (const code of ('FFE5CC FFCFA9 F1B48A C9977C A8724F 8D5524 5C3A21 3B2314 ' +
    '1C0000 2A1A12 5A3310 8B5A2B B5651D D9A441 F2D16B FFF0B0').split(' ')) farben.push(hexZuFarbe(code));
  for (const [s, h] of [[0.3, 1], [0.6, 1], [0.9, 1], [0.9, 0.75], [0.9, 0.5], [0.8, 0.3]]) {
    for (let i = 0; i < SPALTEN; i++) farben.push(hsv(i / SPALTEN, s, h));
  }
  return farben;
}

const PALETTE = bauePalette();

// Ein Bild auf das Kunstraster lesen (Mitte jedes Kästchens): "x,y" -> Farbe
export function leseRaster(bild, raster = RASTER) {
  const c = flaeche(bild.width, bild.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bild, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const pixel = new Map();
  for (let y = 0; y < raster; y++) {
    for (let x = 0; x < raster; x++) {
      const i = (Math.floor((y + 0.5) * c.height / raster) * c.width + Math.floor((x + 0.5) * c.width / raster)) * 4;
      if (d[i + 3] >= 128) pixel.set(`${x},${y}`, [d[i], d[i + 1], d[i + 2]]);
    }
  }
  return pixel;
}

const ort = (schluessel) => schluessel.split(',').map(Number);

// Reicht das normale Raster, oder ist das Bild feiner gezeichnet?
function passendesRaster(bild) {
  const klein = flaeche(RASTER, RASTER);
  const k = klein.getContext('2d');
  for (const [s, f] of leseRaster(bild)) fuelle(k, `rgb(${f})`, ...ort(s), 1, 1);
  const lies = (quelle) => {
    const c = flaeche(bild.width, bild.height);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(quelle, 0, 0, bild.width, bild.height);
    return ctx.getImageData(0, 0, bild.width, bild.height).data;
  };
  const a = lies(bild), b = lies(klein);
  let falsch = 0, gesamt = 0;
  for (let y = 2; y < bild.height; y += 5) {
    for (let x = 2; x < bild.width; x += 5) {
      const i = (y * bild.width + x) * 4;
      const da = a[i + 3] >= 128, db = b[i + 3] >= 128;
      if (!da && !db) continue;
      gesamt++;
      if (da !== db || Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 45) falsch++;
    }
  }
  return falsch <= gesamt * 0.03 ? RASTER : 2 * RASTER;
}

// {l, o, r, u} (r und u ausschließlich)
function grenzen(schluessel) {
  const orte = [...schluessel].map(ort);
  const xs = orte.map((p) => p[0]), ys = orte.map((p) => p[1]);
  return { l: Math.min(...xs), o: Math.min(...ys), r: Math.max(...xs) + 1, u: Math.max(...ys) + 1 };
}

// Die Füße stehen immer auf der Höhe von Spieler1, ein zu schmales Bild
// kommt in die Mitte
function ausrichten(pixel, figur) {
  const k = grenzen(pixel.keys());
  const dy = figur.u - k.u;
  const dx = k.r - k.l < figur.r - figur.l
    ? Math.floor((figur.l + figur.r) / 2) - Math.floor((k.l + k.r) / 2) : 0;
  return new Map([...pixel].map(([s, f]) => {
    const [x, y] = ort(s);
    return [`${x + dx},${y + dy}`, f];
  }));
}

const gleich = (a, b) => a.size === b.size && [...a].every(([s, f]) => String(b.get(s)) === String(f));

class Maler {
  constructor({ datei = null } = {}) {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    this.vorlage = asset('Spieler1.png');
    this.groesse = [this.vorlage.width, this.vorlage.height];
    this.raster = RASTER;
    this.basis = null;
    this.basisPixel = new Map();
    this.silhouette = leseRaster(this.vorlage);
    this.figur = grenzen(this.silhouette.keys());
    this.grundbereich = this.malbereich(this.figur);
    this.bereich = this.grundbereich;

    this.pixel = new Map();
    this.zurueck = [];
    this.vor = [];
    this.vorStrich = null;
    this.letzte = null;
    this.ungespeichert = false;
    this.schliessenFrage = false;
    this.meldung = t('Viel Spass beim Malen!');

    this.werkzeug = 'pinsel';
    this.farbe = [0, 0, 0];
    this.farbeA = null;
    this.farbeB = null;
    this.warte = null;
    this.anteil = 50;
    const gemerkt = speicher.lese('maler_palette', []);
    this.eigene = (Array.isArray(gemerkt) ? gemerkt : [])
      .filter((e) => e && hexZuFarbe(e.farbe)).map((e) => [String(e.name), hexZuFarbe(e.farbe)]);
    this.eigeneScroll = 0;
    this.entfernen = false;

    this.skinName = '';
    this.farbName = '';
    // Datei des Skins, der gerade bearbeitet wird
    this.datei = null;
    this.auswahl = null;
    this.zelle = 28;
    this.ecke = [0, 0];
    // Zeiger auf der Leinwand (für zwei Finger)
    this.finger = new Map();
    this.zug = null;
    this.einpassen();
    if (datei) this.bearbeite(datei);
  }

  // M und T nicht wegfangen, E ist hier der Radierer
  get tippt() { return true; }

  // Figur plus 20 % nach links, rechts und oben; nach unten nicht
  malbereich(f) {
    const rx = Math.floor((f.r - f.l) * UEBERHANG), ry = Math.floor((f.u - f.o) * UEBERHANG);
    return { l: Math.max(0, f.l - rx), o: Math.max(0, f.o - ry), r: Math.min(this.raster, f.r + rx), u: f.u };
  }

  imBereich(x, y) {
    const b = this.bereich;
    return x >= b.l && x < b.r && y >= b.o && y < b.u;
  }

  // ===== Ansicht =====

  einpassen() {
    const b = this.bereich;
    this.zelle = Math.max(ZELLE_MIN, Math.min(ZELLE_MAX,
      Math.floor(Math.min(LEINWAND[2] / (b.r - b.l + 1), LEINWAND[3] / (b.u - b.o + 1)))));
    this.ecke = [
      LEINWAND[2] / 2 - (b.l + b.r) / 2 * this.zelle,
      LEINWAND[3] / 2 - (b.o + b.u) / 2 * this.zelle
    ];
    this.begrenzen();
  }

  begrenzen() {
    const gesamt = this.raster * this.zelle;
    [0, 1].forEach((i) => {
      const sicht = LEINWAND[2 + i];
      this.ecke[i] = gesamt <= sicht ? (sicht - gesamt) / 2 : Math.max(sicht - gesamt, Math.min(0, this.ecke[i]));
    });
  }

  zoomen(faktor, punkt = [LEINWAND[0] + LEINWAND[2] / 2, LEINWAND[1] + LEINWAND[3] / 2]) {
    const alt = this.zelle;
    const neu = Math.max(ZELLE_MIN, Math.min(ZELLE_MAX, alt * faktor));
    if (neu === alt) return;
    [0, 1].forEach((i) => {
      const lokal = punkt[i] - LEINWAND[i];
      this.ecke[i] = lokal - (lokal - this.ecke[i]) / alt * neu;
    });
    this.zelle = neu;
    this.begrenzen();
  }

  zelleBei(x, y) {
    return [
      Math.floor((x - LEINWAND[0] - this.ecke[0]) / this.zelle),
      Math.floor((y - LEINWAND[1] - this.ecke[1]) / this.zelle)
    ];
  }

  // ===== Malen =====

  setzeFarbe(farbe) {
    this.farbe = [...farbe];
    if (this.werkzeug === 'radierer') this.werkzeug = 'pinsel';
    // Wartet ein Mischfeld, landet die Farbe auch dort
    if (this.warte === 1) {
      this.farbeA = this.farbe;
      this.warte = this.farbeB === null ? 2 : null;
    } else if (this.warte === 2) {
      this.farbeB = this.farbe;
      this.warte = this.farbeA === null ? 1 : null;
    }
  }

  get mischfarbe() {
    return this.farbeA && this.farbeB ? mischen(this.farbeA, this.farbeB, this.anteil) : null;
  }

  nimmMischung() {
    if (!this.mischfarbe) {
      this.meldung = t('Erst zwei Farben mischen!');
      return;
    }
    this.warte = null;
    this.setzeFarbe(this.mischfarbe);
    this.meldung = t('Mischfarbe {} genommen.', zuHex(this.farbe));
  }

  speicherePalette() {
    if (speicher.schreibe('maler_palette', this.eigene.map(([name, f]) => ({ name, farbe: zuHex(f) })))) return true;
    this.meldung = t('Palette konnte nicht gespeichert werden!');
    return false;
  }

  merkeFarbe() {
    const farbe = this.mischfarbe ?? this.farbe;
    const name = this.farbName.trim() || t('Farbe {}', this.eigene.length + 1);
    this.eigene.push([name, [...farbe]]);
    this.farbName = '';
    this.eigeneScroll = this.maxScroll();
    if (this.speicherePalette()) this.meldung = t('"{}" gemerkt.', name);
  }

  maxScroll() { return Math.max(0, Math.ceil(this.eigene.length / SPALTEN) - EIGENE_REIHEN); }

  male([x, y]) {
    if (!this.imBereich(x, y)) return;
    if (this.werkzeug === 'radierer') this.pixel.delete(`${x},${y}`);
    else this.pixel.set(`${x},${y}`, this.farbe);
  }

  // Ohne Lücken bei schnellem Ziehen
  strich(a, b) {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1);
    for (let i = 0; i <= n; i++) {
      this.male([Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n)]);
    }
  }

  pipette([x, y]) {
    const f = this.pixel.get(`${x},${y}`);
    if (!f) return;
    this.setzeFarbe(f);
    this.werkzeug = 'pinsel';
    this.meldung = t('Farbe {} übernommen.', zuHex(this.farbe));
  }

  beendeStrich() {
    if (this.vorStrich && !gleich(this.vorStrich, this.pixel)) {
      this.zurueck.push(this.vorStrich);
      if (this.zurueck.length > MAX_RUECKGAENGIG) this.zurueck.shift();
      this.vor = [];
      this.ungespeichert = true;
    }
    this.vorStrich = this.letzte = null;
  }

  rueckgaengig() {
    this.beendeStrich();
    if (!this.zurueck.length) return;
    this.vor.push(this.pixel);
    this.pixel = this.zurueck.pop();
    this.ungespeichert = true;
  }

  wiederholen() {
    this.beendeStrich();
    if (!this.vor.length) return;
    this.zurueck.push(this.pixel);
    this.pixel = this.vor.pop();
    this.ungespeichert = true;
  }

  // ===== Laden und speichern =====

  geaendert() {
    return [...new Set([...this.pixel.keys(), ...this.basisPixel.keys()])]
      .filter((s) => String(this.pixel.get(s)) !== String(this.basisPixel.get(s)));
  }

  // Das fertige Bild in der Größe von Spieler1.png; geöffnete Skins behalten
  // ihre Größe und alle Feinheiten, nur geänderte Kästchen werden ersetzt
  skinBild() {
    if (!this.basis) {
      const klein = flaeche(RASTER, RASTER);
      const k = klein.getContext('2d');
      for (const [s, f] of this.pixel) fuelle(k, `rgb(${f})`, ...ort(s), 1, 1);
      const gross = flaeche(...this.groesse);
      gross.getContext('2d').drawImage(klein, 0, 0, ...this.groesse);
      return gross;
    }
    const { width: b, height: h } = this.basis;
    const c = flaeche(b, h);
    const ctx = c.getContext('2d');
    ctx.drawImage(this.basis, 0, 0);
    for (const s of this.geaendert()) {
      const [x, y] = ort(s);
      const l = Math.floor(x * b / this.raster), o = Math.floor(y * h / this.raster);
      const w = Math.floor((x + 1) * b / this.raster) - l, hh = Math.floor((y + 1) * h / this.raster) - o;
      ctx.clearRect(l, o, w, hh);
      const f = this.pixel.get(s);
      if (f) fuelle(ctx, `rgb(${f})`, l, o, w, hh);
    }
    return c;
  }

  async speichern() {
    this.beendeStrich();
    if (!this.pixel.size) {
      this.meldung = t('Leeres Bild wird nicht gespeichert!');
      return;
    }
    const [datei, grund] = namen.pruefe(this.skinName, this.datei);
    if (datei === null) {
      this.meldung = t(grund);
      this.tippeName();
      return;
    }
    // Ein geöffneter Skin steht schon richtig
    if (!this.basis) {
      const neu = ausrichten(this.pixel, this.figur);
      if (!gleich(neu, this.pixel)) {
        this.zurueck.push(this.pixel);
        this.vor = [];
        this.pixel = neu;
      }
    }
    const gut = await skins.speichere(datei, this.skinBild().toDataURL('image/png'));
    namen.merke(datei);
    this.datei = datei;
    this.ungespeichert = false;
    this.meldung = gut ? t('Gespeichert: {}', namen.name_von(datei)) : t('Nicht gespeichert: Der Speicher ist voll.');
  }

  oeffneSkin(datei, bild) {
    const basis = flaeche(bild.width, bild.height);
    basis.getContext('2d').drawImage(bild, 0, 0);
    this.basis = basis;
    this.raster = passendesRaster(basis);
    this.pixel = leseRaster(basis, this.raster);
    this.basisPixel = new Map(this.pixel);
    this.zurueck = [];
    this.vor = [];
    this.silhouette = leseRaster(this.vorlage, this.raster);
    this.figur = grenzen(this.silhouette.keys());
    const f = this.raster / RASTER;
    const g = this.grundbereich;
    this.bereich = { l: g.l * f, o: g.o * f, r: g.r * f, u: g.u * f };
    // Ragt der Skin weiter hinaus, wächst der Malbereich mit
    if (this.pixel.size) {
      const k = grenzen(this.pixel.keys()), b = this.bereich;
      this.bereich = { l: Math.min(b.l, k.l), o: Math.min(b.o, k.o), r: Math.max(b.r, k.r), u: Math.max(b.u, k.u) };
    }
    this.einpassen();
    this.datei = datei;
    this.skinName = namen.name_von(datei);
    this.ungespeichert = false;
    this.meldung = t('{} geöffnet.', namen.name_von(datei));
  }

  // Aus dem Inventar: eigene Skins werden geändert, alle anderen als Kopie
  bearbeite(datei) {
    const bild = skins.original(datei);
    if (!bild) {
      this.meldung = t('Diese Datei ist kaputt.');
      return;
    }
    this.oeffneSkin(datei, bild);
    if (namen.eigene_skins().includes(datei)) return;
    this.datei = null;
    this.skinName = namen.freier_name(datei);
    this.ungespeichert = true;
    this.meldung = t('Kopie: Original bleibt. Speichern!');
  }

  zeigeAuswahl() {
    this.beendeStrich();
    const liste = namen.eigene_skins().slice(-28);
    if (liste.length) this.auswahl = liste;
    else this.meldung = t('Noch keine eigenen Skins gespeichert.');
    this.ui.liste = [];
    this.ui.wahl = -1;
  }

  beenden() {
    this.beendeStrich();
    if (this.ungespeichert && this.pixel.size && !this.schliessenFrage) {
      this.schliessenFrage = true;
      this.meldung = t('Nicht gespeichert! Nochmal schließen = weg.');
      return;
    }
    szenen.schliesse();
  }

  async tippeName() {
    const text = await frageText({
      titel: 'Name für den Skin', wert: this.skinName, max: namen.MAX_LAENGE,
      filter: (s) => [...s].filter(namen.erlaubt).join('')
    });
    if (text !== null) this.skinName = text;
  }

  async tippeHex() {
    const text = await frageText({ titel: 'Hex-Code', wert: zuHex(this.farbe), max: 7 });
    if (text === null) return;
    const farbe = hexZuFarbe(text);
    if (farbe) this.setzeFarbe(farbe);
    else this.meldung = t('Ungültiger Hex-Code!');
  }

  async tippeFarbName() {
    const text = await frageText({ titel: 'Name der Farbe', wert: this.farbName, max: 30 });
    if (text !== null) this.farbName = text;
  }

  // ===== Eingaben =====

  schiebe(x) {
    this.anteil = Math.max(0, Math.min(100, 100 - Math.round((x - REGLER[0]) / REGLER[2] * 100)));
  }

  zweiFinger() {
    const [a, b] = [...this.finger.values()];
    return { mitte: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], abstand: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 };
  }

  indexBei([x, y], px, py) { return Math.floor((py - y) / FELD) * SPALTEN + Math.floor((px - x) / FELD); }

  runter(e) {
    const { x, y } = e;
    if (drin(LEINWAND, x, y)) {
      this.finger.set(e.id, [x, y]);
      if (this.finger.size === 2) {
        // Zweiter Finger: angefangenen Strich verwerfen und schieben
        if (this.vorStrich) this.pixel = this.vorStrich;
        this.vorStrich = this.letzte = null;
        this.zug = { art: 'ansicht', ...this.zweiFinger() };
      } else if (this.finger.size === 1) {
        const zelle = this.zelleBei(x, y);
        if (e.knopf === 1) this.zug = { art: 'maus', punkt: [x, y], id: e.id };
        else if (e.knopf === 2 || this.werkzeug === 'pipette') this.pipette(zelle);
        else {
          this.schliessenFrage = false;
          this.vorStrich = new Map(this.pixel);
          this.letzte = zelle;
          this.male(zelle);
          this.zug = { art: 'malen', id: e.id };
        }
      }
      return true;
    }
    if (drin(REGLER.map((w, i) => w + [-10, -18, 20, 36][i]), x, y)) {
      this.zug = { art: 'regler', id: e.id };
      this.schiebe(x);
      return true;
    }
    if (drin(PALETTE_ORT, x, y)) {
      this.setzeFarbe(PALETTE[this.indexBei(PALETTE_ORT, x, y)]);
      return true;
    }
    if (drin(EIGENE_ORT, x, y)) {
      const i = this.indexBei(EIGENE_ORT, x, y) + this.eigeneScroll * SPALTEN;
      if (i >= this.eigene.length) return true;
      if (e.knopf === 2 || this.entfernen) {
        const [[name]] = this.eigene.splice(i, 1);
        this.eigeneScroll = Math.min(this.eigeneScroll, this.maxScroll());
        if (this.speicherePalette()) this.meldung = t('"{}" gelöscht.', name);
      } else {
        this.setzeFarbe(this.eigene[i][1]);
        this.meldung = this.eigene[i][0];
      }
      return true;
    }
    return false;
  }

  ereignis(e) {
    if (this.auswahl) {
      if (e.art === 'taste' && e.code === 'Escape') this.auswahl = null;
      else this.ui.ereignis(e);
      return true;
    }
    if (e.art === 'taste') return this.taste(e);
    if (e.art === 'rad') {
      if (drin(LEINWAND, e.x, e.y)) this.zoomen(e.dy < 0 ? 1.2 : 1 / 1.2, [e.x, e.y]);
      else if (drin(EIGENE_ORT, e.x, e.y)) {
        this.eigeneScroll = Math.max(0, Math.min(this.maxScroll(), this.eigeneScroll + Math.sign(e.dy)));
      } else if (drin(REGLER, e.x, e.y)) this.anteil = Math.max(0, Math.min(100, this.anteil - Math.sign(e.dy)));
      return true;
    }
    if (e.art === 'zeiger_runter') return this.runter(e) || this.ui.ereignis(e);
    const zug = this.zug;
    if (e.art === 'zeiger_bewegt') {
      if (this.finger.has(e.id)) this.finger.set(e.id, [e.x, e.y]);
      if (zug?.art === 'ansicht' && this.finger.size === 2) {
        const jetzt = this.zweiFinger();
        this.zoomen(jetzt.abstand / zug.abstand, jetzt.mitte);
        this.ecke[0] += jetzt.mitte[0] - zug.mitte[0];
        this.ecke[1] += jetzt.mitte[1] - zug.mitte[1];
        this.begrenzen();
        this.zug = { art: 'ansicht', ...jetzt };
      } else if (zug?.id === e.id && zug.art === 'malen' && this.vorStrich) {
        const zelle = this.zelleBei(e.x, e.y);
        if (drin(LEINWAND, e.x, e.y)) {
          this.strich(this.letzte ?? zelle, zelle);
          this.letzte = zelle;
        } else {
          this.letzte = null;
        }
      } else if (zug?.id === e.id && zug.art === 'regler') {
        this.schiebe(e.x);
      } else if (zug?.id === e.id && zug.art === 'maus') {
        this.ecke[0] += e.x - zug.punkt[0];
        this.ecke[1] += e.y - zug.punkt[1];
        zug.punkt = [e.x, e.y];
        this.begrenzen();
      } else {
        this.ui.ereignis(e);
      }
      return true;
    }
    // hoch oder abgebrochen
    const warLeinwand = this.finger.delete(e.id);
    if (zug?.art === 'ansicht') {
      if (!this.finger.size) this.zug = null;
      return true;
    }
    if (zug?.id === e.id) {
      this.beendeStrich();
      this.zug = null;
      return true;
    }
    return warLeinwand || (e.art === 'zeiger_hoch' && this.ui.ereignis(e));
  }

  taste(e) {
    const code = e.code, pfeil = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[code];
    if (code === 'Escape') {
      this.beenden();
      return true;
    }
    this.schliessenFrage = false;
    if (code === 'KeyB') this.werkzeug = 'pinsel';
    else if (code === 'KeyE' || code === 'KeyR') this.werkzeug = 'radierer';
    else if (code === 'KeyI' || code === 'KeyP') this.werkzeug = 'pipette';
    else if (code === 'KeyZ') this.rueckgaengig();
    else if (code === 'KeyY') this.wiederholen();
    else if (code === 'KeyS') this.speichern();
    else if (e.key === '+' || code === 'NumpadAdd') this.zoomen(1.25);
    else if (e.key === '-' || code === 'NumpadSubtract') this.zoomen(0.8);
    else if (code === 'Digit0' || code === 'Numpad0') this.einpassen();
    else if (pfeil) {
      this.ecke[0] += pfeil[0] * this.zelle;
      this.ecke[1] += pfeil[1] * this.zelle;
      this.begrenzen();
    } else return false;
    return true;
  }

  // ===== Zeichnen =====

  zeichneLeinwand(ctx) {
    const [lx, ly, lb, lh] = LEINWAND;
    ctx.save();
    ctx.beginPath();
    ctx.rect(lx, ly, lb, lh);
    ctx.clip();
    fuelle(ctx, 'rgb(20,22,36)', lx, ly, lb, lh);
    const g = this.zelle;
    const kante = (i, achse) => Math.round(LEINWAND[achse] + this.ecke[achse] + i * g);
    for (let y = 0; y < this.raster; y++) {
      const o = kante(y, 1), u = kante(y + 1, 1);
      if (u < ly || o > ly + lh) continue;
      for (let x = 0; x < this.raster; x++) {
        const l = kante(x, 0), r = kante(x + 1, 0);
        if (r < lx || l > lx + lb) continue;
        const schach = (x + y) % 2;
        let farbe = !this.imBereich(x, y) ? (schach ? 'rgb(58,58,70)' : 'rgb(64,64,76)')
          : this.silhouette.has(`${x},${y}`) ? (schach ? 'rgb(170,200,245)' : 'rgb(182,210,250)')
            : (schach ? 'rgb(226,226,230)' : 'rgb(240,240,244)');
        const f = !this.basis && this.pixel.get(`${x},${y}`);
        if (f) farbe = `rgb(${f})`;
        fuelle(ctx, farbe, l, o, r - l, u - o);
      }
    }
    if (this.basis) {
      // Das feine Original, darüber die geänderten Kästchen
      const bild = this.skinBild();
      ctx.drawImage(bild, kante(0, 0), kante(0, 1), this.raster * g, this.raster * g);
    }
    ctx.restore();
    rahmen(ctx, BLASS, LEINWAND, 2);
  }

  zeichne_auswahl(ctx) {
    fuelle(ctx, 'rgb(25,30,60)', 0, 0, v.breite, v.hoehe);
    schreiben(ctx, t('Skin öffnen'), 24, GOLD, { center: [750, 45] });
    this.auswahl.forEach((datei, i) => {
      const kasten = [190 + (i % 7) * 160, 90 + Math.floor(i / 7) * 160, 150, 150];
      this.ui.knopf(ctx, kasten, '', () => {
        this.auswahl = null;
        this.oeffneSkin(datei, skins.original(datei));
      });
      ctx.drawImage(skins.figur(datei).bild, kasten[0] - 5, kasten[1] - 20, 160, 160);
      passend(ctx, namen.name_von(datei), 12, WEISS, { center: [kasten[0] + 75, kasten[1] + 133] }, 140);
    });
    this.ui.knopf(ctx, [650, 730, 200, 50], 'Abbrechen', () => { this.auswahl = null; });
  }

  zeichnen(ctx) {
    this.ui.beginne();
    if (this.auswahl) {
      this.zeichne_auswahl(ctx);
      return;
    }
    fuelle(ctx, 'rgb(32,36,56)', 0, 0, v.breite, v.hoehe);
    const knopf = (kasten, text, aktion, opts = {}) => this.ui.knopf(ctx, kasten, text, aktion, { groesse: 14, stufe: 4, ...opts });
    let x = 20;
    for (const [text, breite, aktion, aktiv, roh] of [
      ['Pinsel', 112, () => { this.werkzeug = 'pinsel'; }, this.werkzeug === 'pinsel'],
      ['Radierer', 136, () => { this.werkzeug = 'radierer'; }, this.werkzeug === 'radierer'],
      ['Pipette', 126, () => { this.werkzeug = 'pipette'; }, this.werkzeug === 'pipette'],
      ['Zurück', 112, () => this.rueckgaengig()],
      ['Vor', 70, () => this.wiederholen()],
      ['-', 50, () => this.zoomen(0.8), false, true],
      ['+', 50, () => this.zoomen(1.25), false, true]
    ]) {
      knopf([x, 14, breite, 54], text, aktion, { farben: aktiv ? ORANGE : undefined, roh });
      x += breite + 8;
    }
    const nameFeld = [750, 14, 300, 54];
    eingabefeld(ctx, nameFeld, this.skinName, t('Name für den Skin'), false, 14);
    this.ui.knopf(ctx, nameFeld, '', () => this.tippeName(), { unsichtbar: true });
    knopf([1064, 14, 190, 54], 'Speichern', () => this.speichern(), { farben: GRUEN });
    knopf([1268, 14, 130, 54], 'Öffnen', () => this.zeigeAuswahl());
    knopf([1412, 14, 70, 54], 'X', () => this.beenden(), { farben: ROT });

    this.zeichneLeinwand(ctx);

    const hexFeld = [750, 80, 180, 40];
    eingabefeld(ctx, hexFeld, zuHex(this.farbe), '', false, 14);
    this.ui.knopf(ctx, hexFeld, '', () => this.tippeHex(), { unsichtbar: true });
    fuelle(ctx, `rgb(${this.farbe})`, 944, 80, 90, 40);
    rahmen(ctx, WEISS, [944, 80, 90, 40], 2);

    PALETTE.forEach((f, i) => {
      const fx = PALETTE_ORT[0] + (i % SPALTEN) * FELD, fy = PALETTE_ORT[1] + Math.floor(i / SPALTEN) * FELD;
      fuelle(ctx, `rgb(${f})`, fx + 1, fy + 1, FELD - 2, FELD - 2);
      if (String(f) === String(this.farbe)) rahmen(ctx, GOLD, [fx, fy, FELD, FELD]);
    });

    // Figur, wie sie im Spiel aussieht
    karo(ctx, [1344, 132, 140, 140], this.skinBild(), 14);

    schreiben(ctx, t('Mischen'), 14, GOLD, { midleft: [750, 452] });
    [[FELD_1, this.farbeA, 1], [FELD_2, this.farbeB, 2], [ERGEBNIS, this.mischfarbe, null]].forEach(([kasten, farbe, warte]) => {
      fuelle(ctx, farbe ? `rgb(${farbe})` : 'rgb(62,68,100)', ...kasten);
      rahmen(ctx, warte && this.warte === warte ? GOLD : BLASS, kasten, warte && this.warte === warte ? 5 : 2);
      if (!farbe) schreiben(ctx, '?', 18, BLASS, { center: [kasten[0] + 33, kasten[1] + 27] });
      this.ui.knopf(ctx, kasten, '', () => {
        if (warte) this.warte = warte;
        else this.nimmMischung();
      }, { unsichtbar: true });
    });
    schreiben(ctx, '+', 18, WEISS, { center: [839, 511] });
    schreiben(ctx, '=', 18, WEISS, { center: [951, 511] });
    knopf([1066, 484, 214, 52], 'Damit malen', () => this.nimmMischung(), { groesse: 12 });

    for (let i = 0; i < REGLER[2]; i += 10) {
      const f = this.farbeA && this.farbeB ? mischen(this.farbeA, this.farbeB, 100 - i / REGLER[2] * 100) : [90, 90, 110];
      fuelle(ctx, `rgb(${f})`, REGLER[0] + i, REGLER[1], 10, REGLER[3]);
    }
    fuelle(ctx, WEISS, REGLER[0] + (100 - this.anteil) / 100 * REGLER[2] - 5, REGLER[1] - 8, 10, REGLER[3] + 16);

    const farbFeld = [750, 602, 330, 44];
    eingabefeld(ctx, farbFeld, this.farbName, t('Name der Farbe'), false, 12);
    this.ui.knopf(ctx, farbFeld, '', () => this.tippeFarbName(), { unsichtbar: true });
    knopf([1092, 598, 180, 52], 'Behalten', () => this.merkeFarbe(), { groesse: 12 });
    knopf([1284, 598, 190, 52], 'Entfernen', () => { this.entfernen = !this.entfernen; }, { farben: this.entfernen ? ROT : undefined, groesse: 12 });

    for (let i = 0; i < EIGENE_REIHEN * SPALTEN; i++) {
      const fx = EIGENE_ORT[0] + (i % SPALTEN) * FELD, fy = EIGENE_ORT[1] + Math.floor(i / SPALTEN) * FELD;
      const e = this.eigene[i + this.eigeneScroll * SPALTEN];
      fuelle(ctx, e ? `rgb(${e[1]})` : 'rgb(62,68,100)', fx + 1, fy + 1, FELD - 2, FELD - 2);
    }
    if (this.maxScroll()) {
      knopf([1340, 672, 60, 50], '<', () => { this.eigeneScroll = Math.max(0, this.eigeneScroll - 1); }, { roh: true });
      knopf([1410, 672, 60, 50], '>', () => { this.eigeneScroll = Math.min(this.maxScroll(), this.eigeneScroll + 1); }, { roh: true });
    }
    if (this.meldung) klotzText(ctx, this.meldung, 370, 760, GOLD, 12);
    if (!eingabe.istTouch) schreiben(ctx, t('B/E/I Werkzeug  Z zurück  S speichern'), 10, BLASS, { bottomright: [1490, 796] });
  }
}

export const neuerMaler = (daten) => new Maler(daten);
registriereSzene('maler', neuerMaler);
