// Beste Zeit je Level (Millisekunden) und der Weg dieses Laufs für den Geist.
// Wird ein Level umgebaut, gelten beide nicht mehr.

import { speicher } from '../kern/speicher.js';
import { sha256Hex } from '../kern/sha256.js';
import { eingabe } from '../kern/eingabe.js';
import { aufbau } from './level_physik.js';

const DATEI = 'bestzeiten', GEISTER = 'geister';

// Unter welchem Namen und für welche Bauweise eine Zeit gilt. Am Handy steht
// ein Level oft anders da (aufbau): das zählt getrennt. Ändert sich nichts,
// bleiben alte Zeiten gültig.
function platz(id, level, touch) {
  const jetzt = JSON.stringify(aufbau(level.plattformen, touch).platten);
  const anders = touch && jetzt !== JSON.stringify(aufbau(level.plattformen, false).platten);
  return { id: anders ? `${id}|mitte` : id, abdruck: sha256Hex(jetzt).slice(0, 32) };
}

function eintrag(name, ort) {
  const e = speicher.lese(name, {})[ort.id];
  return e && e.level === ort.abdruck ? e : null;
}

function merke(name, ort, werte) {
  const daten = speicher.lese(name, {});
  daten[ort.id] = { ...werte, level: ort.abdruck };
  speicher.schreibe(name, daten);
}

const zeit_in = (name, ort) => {
  const e = eintrag(name, ort);
  return e ? Math.trunc(e.zeit) : null;
};

// Ohne gemerkte Zeit muss das Level nicht erst aufgebaut werden (Menü)
const gemerkt = (name, id) => {
  const daten = speicher.lese(name, {});
  return id in daten || `${id}|mitte` in daten;
};

// Die Bestzeit oder null
export function beste(id, level, touch = eingabe.istTouch) {
  if (!gemerkt(DATEI, id)) return null;
  return zeit_in(DATEI, platz(id, level, touch));
}

// Der Weg des schnellsten aufgezeichneten Laufs: [[zeit, x, y], ...]
export function geist(id, level, touch = eingabe.istTouch) {
  if (!gemerkt(GEISTER, id)) return [];
  const weg = eintrag(GEISTER, platz(id, level, touch))?.weg;
  return Array.isArray(weg) ? weg : [];
}

// Fingerabdruck des Levels, wie es gespielt wird
export const abdruck = (id, level, touch = eingabe.istTouch) => platz(id, level, touch).abdruck;

// Der eigene Geist samt Zeit und Fingerabdruck, sonst null
export function eigener(id, level, touch) {
  if (!gemerkt(GEISTER, id)) return null;
  const ort = platz(id, level, touch);
  const e = eintrag(GEISTER, ort);
  if (!e || !Array.isArray(e.weg) || !e.weg.length) return null;
  return { abdruck: ort.abdruck, zeit: Math.trunc(e.zeit), weg: e.weg };
}

// Speichert die Zeit, wenn sie besser ist. true bei neuer Bestzeit.
export function melde(id, level, zeit, weg, touch = eingabe.istTouch) {
  const ort = platz(id, level, touch);
  const schnellster = zeit_in(GEISTER, ort);
  if (schnellster === null || zeit < schnellster) merke(GEISTER, ort, { zeit, weg });
  const alt = zeit_in(DATEI, ort);
  if (alt !== null && zeit >= alt) return false;
  merke(DATEI, ort, { zeit });
  return true;
}

// Für den Code RESET
export function loeschen() {
  for (const name of [DATEI, GEISTER, 'turm', 'level_geister_fremde']) speicher.loesche(name);
}
