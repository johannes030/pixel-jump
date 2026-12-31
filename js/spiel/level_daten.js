// Level lesen, prüfen, speichern und löschen (level_daten.py).
// Eingebaute Level liegen in inhalt/level, eigene im Speicher.
//
// Ein Level: {name, plattformen: [{typ, x, hoehe, breite, richtung?}], stufe?}
// Eine Liste liefert Einträge {id, level}; die id ist der Dateiname.

import { v } from '../kern/variabel.js';
import { speicher } from '../kern/speicher.js';
import { adresse } from '../kern/assets.js';

export const TYPEN = ['gras', 'stein', 'eis', 'beweglich', 'fallend', 'stacheln', 'start', 'ziel'];
export const STUFEN_NAMEN = ['Leicht', 'Mittel', 'Schwer', 'Extrem'];
export const MIN_BREITE = 80, MAX_BREITE = 250, MAX_HOEHE = 30000;
export const MAX_PLATTFORMEN = 1000, MAX_NAME = 20, RAND = 20;
const ABLAGE_NAME = 'level_eigene';

const zahl = (w) => {
  const n = Number(w);
  if (!Number.isFinite(n)) throw new Error('keine Zahl');
  return Math.trunc(n);
};

// Eine Plattform mit erlaubten Werten
export function plattform(typ, x, hoehe, breite, richtung = 1) {
  breite = Math.max(MIN_BREITE, Math.min(MAX_BREITE, zahl(breite)));
  const daten = {
    typ,
    x: Math.max(RAND, Math.min(v.breite - breite - RAND, zahl(x))),
    hoehe: Math.max(0, Math.min(MAX_HOEHE, zahl(hoehe))),
    breite
  };
  if (richtung === -1) daten.richtung = -1;
  return daten;
}

// Aus Text oder Objekt ein geprüftes Level, sonst null
export function laden(quelle) {
  try {
    if (typeof quelle === 'string') {
      if (quelle.length > 1000000) return null;
      quelle = JSON.parse(quelle.replace(/^﻿/, ''));
    }
    const liste = quelle.plattformen;
    if (!Array.isArray(liste) || liste.length > MAX_PLATTFORMEN) return null;
    const platten = liste.map((p) => {
      if (!TYPEN.includes(p.typ)) throw new Error('Typ');
      return plattform(p.typ, p.x, p.hoehe, p.breite, p.richtung ?? 1);
    });
    // Nur druckbare Zeichen
    const name = String(quelle.name ?? '').replace(/\p{C}/gu, '');
    if (!('name' in quelle)) return null;
    const level = { name: name.slice(0, MAX_NAME), plattformen: platten };
    if (STUFEN_NAMEN.includes(quelle.stufe)) level.stufe = quelle.stufe;
    return level;
  } catch {
    return null;
  }
}

// Spielen kann man nur mit genau einem Start und einem Ziel
export function spielbar(level) {
  if (!level) return false;
  const anzahl = (typ) => level.plattformen.filter((p) => p.typ === typ).length;
  return anzahl('start') === 1 && anzahl('ziel') === 1;
}

let fest = [];

export async function ladeEingebaute() {
  try {
    const namen = await (await fetch(adresse('inhalt/level/liste.json'), { cache: 'no-cache' })).json();
    const alle = await Promise.all(namen.map(async (id) => {
      const antwort = await fetch(adresse('inhalt/level/' + encodeURIComponent(id)), { cache: 'no-cache' });
      return { id, level: antwort.ok ? laden(await antwort.text()) : null };
    }));
    fest = alle.filter((e) => spielbar(e.level));
  } catch (fehler) {
    console.warn('Level nicht geladen:', fehler);
  }
}

export const eingebaute = () => fest;

const roheEigene = () => speicher.lese(ABLAGE_NAME, {});

export function eigene() {
  return Object.entries(roheEigene())
    .sort(([a], [b]) => a.toLowerCase().localeCompare(b.toLowerCase()))
    .map(([id, daten]) => ({ id, level: laden(daten) }));
}

// Ein Level nach id (eingebaut oder eigen), frisch; sonst null
export function finde(id) {
  const eingebaut = fest.find((e) => e.id === id);
  if (eingebaut) return eingebaut.level;
  const daten = roheEigene()[id];
  return daten ? laden(daten) : null;
}

export function sauber(name) {
  return [...String(name)].filter((z) => /[\p{L}\p{N} _-]/u.test(z)).join('')
    .trim().slice(0, MAX_NAME).trim();
}

export function id_fuer(name) {
  name = sauber(name);
  return name ? `Level_${name}.json` : null;
}

// Gibt [id, ''] zurück oder [null, Grund]. "offen" ist die gerade
// geöffnete id: nur die darf ersetzt werden.
export function speichern(name, platten, offen = null) {
  let id = id_fuer(name);
  if (id === null) return [null, 'Gib dem Level erst einen Namen!'];
  const daten = roheEigene();
  const gleich = Object.keys(daten).find((k) => k.toLowerCase() === id.toLowerCase());
  if (gleich) {
    if (!offen || gleich.toLowerCase() !== offen.toLowerCase()) {
      return [null, 'Diesen Level-Namen gibt es schon!'];
    }
    id = gleich;
  }
  daten[id] = { name: String(name).trim(), plattformen: platten };
  if (!speicher.schreibe(ABLAGE_NAME, daten)) return [null, 'Speichern fehlgeschlagen!'];
  return [id, ''];
}

// Text einer Level-Datei zu den eigenen Leveln; vergebene Namen bekommen eine Zahl
export function importieren(text) {
  const level = laden(text);
  if (level === null) return [null, 'Diese Datei ist kaputt.'];
  const grund = sauber(level.name) || 'Import';
  const vorhanden = new Set(Object.keys(roheEigene()).map((k) => k.toLowerCase()));
  let name = grund;
  for (let nummer = 2; vorhanden.has(id_fuer(name).toLowerCase()); nummer++) {
    const anhang = ` ${nummer}`;
    name = grund.slice(0, MAX_NAME - anhang.length) + anhang;
  }
  return speichern(name, level.plattformen);
}

export function loeschen(id) {
  const daten = roheEigene();
  if (!(id in daten)) return false;
  delete daten[id];
  speicher.schreibe(ABLAGE_NAME, daten);
  return true;
}
