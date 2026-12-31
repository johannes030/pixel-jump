// Emotes zu zweit: Bilder aus emotes/ (Namen in emotes/liste.json), die
// Auswahl am Gerät und das Bild über der Figur. Die Liste wird zur Laufzeit
// gelesen, neue Bilder brauchen keine Änderung am Code.

import { adresse, ladeBildVon } from '../kern/assets.js';
import { gewaehlte_emotes } from '../menue/emote_wahl.js';
import { eingabe } from '../kern/eingabe.js';
import { klotz, fuelle, schreiben, STEIN, ORANGE, SCHATTEN, WEISS } from '../kern/grafik.js';
import { FARBEN, drin } from './daten.js';

// Schritte: so lange sieht man es, so lange geht danach keins
export const DAUER = 180, SPERRE_EMOTE = 120;
// Die Auswahl schließt sich von selbst
const OFFEN = 240;

// Feste Tasten: B = Spieler 1, Punkt = Spieler 2
export const EMOTE_TASTEN = ['KeyB', 'Period'];

// [{name, url, bild}]
export let emotes = [];
let laden = null;

// Holt die Liste neu; was schon geladen ist, bleibt
export function lade_emotes() {
  laden ??= (async () => {
    try {
      const antwort = await fetch(adresse('emotes/liste.json'), { cache: 'no-cache' });
      const namen = (await antwort.json()).emotes;
      const neu = await Promise.all(namen.filter((n) => typeof n === 'string')
        .map(async (name) => {
          const url = adresse(`emotes/${encodeURIComponent(name)}.png`);
          try {
            return emotes.find((e) => e.name === name) ?? { name, url, bild: await ladeBildVon(url) };
          } catch { return null; }
        }));
      emotes = neu.filter(Boolean);
    } catch { /* ohne Emotes geht es auch */ }
    laden = null;
  })();
  return laden;
}

// Die mitgenommenen (Auswahl und Sperren: menue/emote_wahl.js)
export const meine_emotes = () => gewaehlte_emotes()
  .map((name) => emotes.find((e) => e.name === name)).filter(Boolean);

export const emote_bild = (name) => emotes.find((e) => e.name === name)?.bild ?? null;

// Die Sprechblase mit dem Emote, Mitte auf (x, y)
export function male_emote(ctx, name, x, y, spieler) {
  const bild = emote_bild(name);
  if (!bild) return;
  klotz(ctx, [x - 44, y - 44, 88, 88], STEIN, 5);
  fuelle(ctx, FARBEN[spieler], x - 34, y + 36, 68, 4);
  fuelle(ctx, SCHATTEN, x - 6, y + 44, 12, 6);
  ctx.drawImage(bild, x - 36, y - 40, 72, 72);
}

// Auswahl und (am Handy) die kleinen Knöpfe dafür
export class EmoteWahl {
  // waehle(spieler, name)
  constructor(waehle) {
    this.waehle = waehle;
    // Wessen Auswahl offen ist, sonst null
    this.offen = null;
    this.rest = 0;
    // [{spieler, kasten}] der gerade sichtbaren Handy-Knöpfe
    this.knoepfe = [];
    // Wo die Auswahl für je einen Spieler erscheint: [Mitte, oben]
    this.orte = [[750, 700], [750, 700]];
    lade_emotes();
  }

  oeffne(spieler) {
    this.offen = this.offen === spieler ? null : spieler;
    this.rest = OFFEN;
  }

  schritt() {
    if (this.offen !== null && --this.rest <= 0) this.offen = null;
  }

  // Am Handy größer, damit man sie trifft. Was nicht in eine Zeile passt,
  // kommt darüber
  _kaesten() {
    const [mitte, oben] = this.orte[this.offen];
    const feld = eingabe.istTouch ? 112 : 72;
    const anzahl = meine_emotes().length;
    const je = Math.floor(1484 / feld), zeilen = Math.ceil(anzahl / je);
    return Array.from({ length: anzahl }, (_, i) => {
      const zeile = Math.floor(i / je);
      const breite = Math.min(je, anzahl - zeile * je) * feld;
      const links = Math.max(8, Math.min(1492 - breite, mitte - breite / 2));
      return [links + (i % je) * feld, oben - (zeilen - 1 - zeile) * (feld + 8), feld - 4, feld + 4];
    });
  }

  _nimm(nummer) {
    const spieler = this.offen;
    this.offen = null;
    this.waehle(spieler, meine_emotes()[nummer].name);
  }

  // true: das Ereignis ist verbraucht. spieler_zu(code) sagt, wem eine Taste
  // gehört (null = keinem)
  ereignis(e, spieler_zu) {
    if (e.art === 'taste') {
      const ziffer = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (this.offen !== null && ziffer && ziffer[1] <= meine_emotes().length) {
        if (!e.wiederholung) this._nimm(ziffer[1] - 1);
        return true;
      }
      if (this.offen !== null && e.code === 'Escape') {
        this.offen = null;
        return true;
      }
      const spieler = spieler_zu(e.code);
      if (spieler === null) return false;
      if (!e.wiederholung) this.oeffne(spieler);
      return true;
    }
    if (e.art !== 'zeiger_runter') return false;
    if (this.offen !== null) {
      const nummer = this._kaesten().findIndex((k) => drin(k, e.x, e.y));
      if (nummer >= 0) {
        this._nimm(nummer);
        return true;
      }
    }
    const knopf = this.knoepfe.find((k) => drin(k.kasten, e.x, e.y));
    if (!knopf) return false;
    this.oeffne(knopf.spieler);
    return true;
  }

  zeichnen(ctx) {
    for (const { spieler, kasten } of this.knoepfe) {
      const [x, y, w, h] = kasten;
      ctx.globalAlpha = this.offen === spieler ? 1 : 0.75;
      klotz(ctx, kasten, this.offen === spieler ? ORANGE : STEIN, 4);
      fuelle(ctx, FARBEN[spieler], x + 8, y + h - 9, w - 16, 4);
      const erstes = meine_emotes()[0]?.bild;
      if (erstes) ctx.drawImage(erstes, x + w / 2 - 18, y + 7, 36, 36);
      ctx.globalAlpha = 1;
    }
    if (this.offen === null) return;
    const meine = meine_emotes();
    this._kaesten().forEach((kasten, i) => {
      const [x, y, w, h] = kasten;
      klotz(ctx, kasten, STEIN, 4);
      fuelle(ctx, FARBEN[this.offen], x + 8, y + h - 9, w - 16, 4);
      // Am Handy gibt es keine Zifferntasten
      const groesse = w - (eingabe.istTouch ? 14 : 16);
      ctx.drawImage(meine[i].bild, x + (w - groesse) / 2, y + 6, groesse, groesse);
      if (!eingabe.istTouch && i < 9) schreiben(ctx, String(i + 1), 10, WEISS, { center: [x + w / 2, y + 62] });
    });
  }
}
