// Beste Zeit je Level (Millisekunden) und der Weg dieses Laufs für den Geist.
// Wird ein Level umgebaut, gelten beide nicht mehr.

import { speicher } from '../kern/speicher.js';
import { sha256Hex } from '../kern/sha256.js';

const DATEI = 'bestzeiten', GEISTER = 'geister';

const abdruck = (level) => sha256Hex(JSON.stringify(level.plattformen)).slice(0, 32);

function eintrag(name, id, level) {
  const e = speicher.lese(name, {})[id];
  return e && e.level === abdruck(level) ? e : null;
}

function merke(name, id, level, werte) {
  const daten = speicher.lese(name, {});
  daten[id] = { ...werte, level: abdruck(level) };
  speicher.schreibe(name, daten);
}

// Die Bestzeit oder null
export function beste(id, level, name = DATEI) {
  const e = eintrag(name, id, level);
  return e ? Math.trunc(e.zeit) : null;
}

// Der Weg des schnellsten aufgezeichneten Laufs: [[zeit, x, y], ...]
export function geist(id, level) {
  const weg = eintrag(GEISTER, id, level)?.weg;
  return Array.isArray(weg) ? weg : [];
}

// Speichert die Zeit, wenn sie besser ist. true bei neuer Bestzeit.
export function melde(id, level, zeit, weg) {
  const schnellster = beste(id, level, GEISTER);
  if (schnellster === null || zeit < schnellster) merke(GEISTER, id, level, { zeit, weg });
  const alt = beste(id, level);
  if (alt !== null && zeit >= alt) return false;
  merke(DATEI, id, level, { zeit });
  return true;
}

// Für den Code RESET
export function loeschen() {
  for (const name of [DATEI, GEISTER, 'turm']) speicher.loesche(name);
}
