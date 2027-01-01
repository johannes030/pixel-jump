// Level-Geister verschicken und laden (*.pjgeister): alle eigenen Geister in
// einer Datei, zugeordnet über den Fingerabdruck des gebauten Levels. Fremde
// Dateien werden vollständig geprüft; je Name und Level bleibt der schnellste.

import { speicher } from '../kern/speicher.js';
import { eingabe } from '../kern/eingabe.js';
import * as level_daten from './level_daten.js';
import * as bestzeiten from './bestzeiten.js';
import { geister_aus, name_sauber } from './turm_daten.js';

export const ABLAGE = 'level_geister_fremde';
export const ENDUNG = '.pjgeister';
export const MAX_DATEI = 4000000, MAX_GEISTER = 200, MAX_PUNKTE = 20000, MAX_NAME = 10;
const MAX_GEMERKT = 400, MAX_JE_LEVEL = 5;
// Nur jeder so vielte Punkt kommt in die Datei
const ABSTAND = 4;

const spieler_name = (text) => (typeof text === 'string'
  ? name_sauber(text.slice(0, 64)).slice(0, MAX_NAME).trim() : '');

function verduenne(weg) {
  const schritt = Math.max(ABSTAND, Math.ceil(weg.length / (MAX_PUNKTE - 1)));
  const kurz = weg.filter((_, i) => i % schritt === 0);
  if ((weg.length - 1) % schritt) kurz.push(weg[weg.length - 1]);
  return kurz.map((p) => p.map((w) => Math.round(w)));
}

const alle_level = () => [...level_daten.eingebaute(), ...level_daten.eigene()]
  .filter((e) => level_daten.spielbar(e.level));

// Alle eigenen Geister: [{level, levelname, zeit, weg}]
export function eigene() {
  const beste = new Map();
  for (const { id, level } of alle_level()) {
    for (const touch of [false, true]) {
      const g = bestzeiten.eigener(id, level, touch);
      if (!g || beste.get(g.abdruck)?.zeit <= g.zeit) continue;
      beste.set(g.abdruck, { level: g.abdruck, levelname: level.name, zeit: g.zeit, weg: verduenne(g.weg) });
    }
  }
  return [...beste.values()].slice(0, MAX_GEISTER);
}

// [Inhalt der Datei, Anzahl] oder [null, 0]
export function exportiere(name) {
  const geister = eigene();
  if (!geister.length) return [null, 0];
  return [JSON.stringify({ art: 'pixeljump-levelgeister', version: 1, name: spieler_name(name), geister }),
    geister.length];
}

const ganz = (w, min, max) => {
  if (typeof w !== 'number' || !Number.isFinite(w)) throw new Error('keine Zahl');
  const n = Math.round(w);
  if (n < min || n > max) throw new Error('außerhalb');
  return n;
};

function pruefe_geist(g) {
  if (typeof g.level !== 'string' || !/^[0-9a-f]{32}$/.test(g.level)) throw new Error('Level');
  if (!Array.isArray(g.weg) || !g.weg.length || g.weg.length > MAX_PUNKTE) throw new Error('Weg');
  let vorher = 0;
  const weg = g.weg.map((p) => {
    if (!Array.isArray(p) || p.length !== 3) throw new Error('Punkt');
    const zeit = ganz(p[0], vorher, 1e8);
    vorher = zeit;
    return [zeit, ganz(p[1], -500, 5000), ganz(p[2], -1e8, 1e8)];
  });
  const levelname = typeof g.levelname === 'string'
    ? g.levelname.slice(0, 64).replace(/\p{C}/gu, '').slice(0, level_daten.MAX_NAME) : '';
  return { level: g.level, levelname, zeit: ganz(g.zeit, 0, 1e8), weg };
}

// Die gemerkten Geister der Freunde: [{name, level, levelname, zeit, weg}]
export function fremde() {
  const liste = speicher.lese(ABLAGE, []);
  return Array.isArray(liste) ? liste.filter((g) => g && typeof g.name === 'string' && Array.isArray(g.weg)) : [];
}

// Neue Geister zu den gemerkten. false, wenn der Speicher voll ist
function merke(geister) {
  const schluessel = (g) => `${g.name.toLowerCase()}|${g.level}`;
  const merker = new Map(fremde().map((g) => [schluessel(g), g]));
  for (const neu of geister) {
    const alt = merker.get(schluessel(neu));
    if (alt && alt.zeit <= neu.zeit) continue;
    // Neues kommt ans Ende: bei zu vielen fällt das Älteste weg
    merker.delete(schluessel(neu));
    merker.set(schluessel(neu), neu);
  }
  return speicher.schreibe(ABLAGE, [...merker.values()].slice(-MAX_GEMERKT));
}

// Gemerkte Geister eines anderen Geräts (abgleich_daten.js), geprüft
export function uebernimm(liste) {
  merke(liste.slice(0, MAX_GEMERKT).flatMap((g) => {
    try {
      const name = spieler_name(g.name);
      return name ? [{ name, ...pruefe_geist(g) }] : [];
    } catch {
      return [];
    }
  }));
}

// Datei eines Freundes: [{name, anzahl, passend}, null] oder [null, Meldung]
export function importiere(text) {
  const ungueltig = [null, 'Das ist keine gültige Geister-Datei.'];
  if (text.length > MAX_DATEI) return [null, 'Diese Datei ist zu groß.'];
  let name, geister;
  try {
    const daten = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (daten.art !== 'pixeljump-levelgeister' || daten.version !== 1) return ungueltig;
    name = spieler_name(daten.name);
    if (!name || !Array.isArray(daten.geister) || !daten.geister.length ||
        daten.geister.length > MAX_GEISTER) return ungueltig;
    geister = daten.geister.map(pruefe_geist);
  } catch {
    return ungueltig;
  }

  if (!merke(geister.map((geist) => ({ name, ...geist })))) {
    return [null, 'Nicht gespeichert: Der Speicher ist voll.'];
  }

  const da = new Set(alle_level().flatMap(({ id, level }) =>
    [bestzeiten.abdruck(id, level, eingabe.istTouch)]));
  return [{ name, anzahl: geister.length, passend: geister.filter((g) => da.has(g.level)).length }, null];
}

// Die Geister, die in diesem Level mitlaufen (die schnellsten zuerst)
export function fuer(abdruck) {
  const aus = geister_aus();
  return fremde().filter((g) => g.level === abdruck && !aus.has(g.name.toLowerCase()))
    .sort((a, b) => a.zeit - b.zeit).slice(0, MAX_JE_LEVEL);
}

// Alle Freunde mit Geistern, die vom gewählten Level zuerst
export function namen(abdruck = null) {
  const liste = fremde().sort((a, b) =>
    (b.level === abdruck) - (a.level === abdruck) || a.name.localeCompare(b.name));
  const gesehen = new Map();
  for (const g of liste) {
    const n = g.name.toLowerCase();
    if (!gesehen.has(n)) gesehen.set(n, { name: g.name, hier: g.level === abdruck });
  }
  return [...gesehen.values()];
}
