// Gemerktes und kleine Helfer für 2 Spieler (zweispieler.py).

import { speicher } from '../kern/speicher.js';
import { freie_skins } from '../menue/skin_namen.js';
import { setzeSchrift, SCHATTEN } from '../kern/grafik.js';

// Höchstens so lang ist ein Spielername
export const MAX_NAME = 10;
export const FARBEN = ['rgb(70,170,255)', 'rgb(255,105,80)'];

// Nur Zeichen, die die Pixel-Schrift auch malen kann (auch für Fremdes)
export const name_sauber = (text) => (typeof text === 'string'
  ? [...text.slice(0, 64)].filter((z) => !/\p{C}/u.test(z) && z.codePointAt(0) < 0x2000)
    .join('').trim().slice(0, MAX_NAME)
  : '');

export function daten_laden() {
  const g = speicher.lese('zweispieler', {}) ?? {};
  const rekorde = {};
  for (const [name, wert] of Object.entries(g.rekorde ?? {})) rekorde[name] = Math.trunc(Number(wert) || 0);
  const namen = (Array.isArray(g.namen) ? g.namen : []).map(name_sauber);
  return {
    rekorde,
    skins: (Array.isArray(g.skins) ? g.skins : []).map(String),
    namen: [namen[0] ?? '', namen[1] ?? ''],
    netzname: name_sauber(g.netzname),
    netzskin: String(g.netzskin ?? '')
  };
}

export const daten_speichern = (daten) => speicher.schreibe('zweispieler', daten);

// Die Figuren, die man tragen darf (Freischaltungen wie im Inventar)
export const figuren_liste = freie_skins;

// Text mit Umriss, ohne Übersetzung: für Namen und schon übersetzte Sätze
export function klartext(ctx, text, groesse, farbe, x, y) {
  setzeSchrift(ctx, groesse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2;
  ctx.lineWidth = 4;
  ctx.strokeStyle = SCHATTEN;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = farbe;
  ctx.fillText(text, x, y);
}

export const drin = ([x, y, w, h], px, py) => px >= x && px < x + w && py >= y && py < y + h;
