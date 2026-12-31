// Bester Stand, gewählter und freigeschaltete Skins.

import { speicher } from '../kern/speicher.js';
import { v } from '../kern/variabel.js';
import { gibtEs, STANDARD_SKIN } from '../kern/skins.js';

export function neu() {
  return { punkte: 0, hoehe: 0, skin: STANDARD_SKIN, skins: [] };
}

export function laden() {
  const daten = neu();
  const g = speicher.lese('spielerdaten', {});
  daten.punkte = Math.trunc(Number(g.punkte) || 0);
  daten.hoehe = Number(g.hoehe) || 0;
  if (typeof g.skin === 'string') daten.skin = g.skin;
  if (Array.isArray(g.skins)) daten.skins = g.skins.map(String);
  if (g.tutorial) daten.tutorial = true;
  return daten;
}

// Das eine Objekt für das ganze Spiel: ändern, dann speichern()
export const bestwert = neu();

export function speichern() {
  speicher.schreibe('spielerdaten', bestwert);
}

// Beim Start: Stand holen und den gespeicherten Skin anziehen
export function starteSpielerdaten() {
  Object.assign(bestwert, laden());
  if (gibtEs(bestwert.skin)) v.skin = bestwert.skin;
}
