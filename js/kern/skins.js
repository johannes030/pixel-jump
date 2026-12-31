// Figuren (Skins). Mitgelieferte liegen in assets/bilder, eigene und
// heruntergeladene als Data-URL im Speicher. Namen wie "Spieler_Xy.png".

import { bild, ladeBildVon, merke, skaliert } from './assets.js';
import { flaeche, sichtbarerBereich } from './grafik.js';
import { speicher } from './speicher.js';
import { v } from './variabel.js';

export const STANDARD_SKIN = 'Spieler1.png';
export const MITGELIEFERT = ['Spieler1.png', 'Spieler_Weihnachtsmann.png'];
const ABLAGE_NAME = 'skins_eigene';

const eigene = new Map();
let stand = 0;

export async function ladeEigene() {
  for (const [name, url] of Object.entries(speicher.lese(ABLAGE_NAME, {}))) {
    try { eigene.set(name, await ladeBildVon(url)); } catch { /* kaputt */ }
  }
}

export const alle = () => [...new Set([...MITGELIEFERT, ...eigene.keys()])].sort();
export const eigeneNamen = () => [...eigene.keys()].sort();
export const gibtEs = (name) => eigene.has(name) || bild(name) !== undefined;
// Die Data-URL eines eigenen Skins (zum Bearbeiten), sonst null
export const urlVon = (name) => speicher.lese(ABLAGE_NAME, {})[name] ?? null;
// Das Originalbild (für den Maler), sonst undefined
export const original = (name) => eigene.get(name) ?? bild(name);

// Speichert einen Skin (Data-URL). false, wenn der Speicher voll ist
export async function speichere(name, url) {
  const neu = await ladeBildVon(url);
  const daten = speicher.lese(ABLAGE_NAME, {});
  daten[name] = url;
  eigene.set(name, neu);
  stand++;
  return speicher.schreibe(ABLAGE_NAME, daten);
}

export function loesche(name) {
  const daten = speicher.lese(ABLAGE_NAME, {});
  delete daten[name];
  speicher.schreibe(ABLAGE_NAME, daten);
  eigene.delete(name);
  stand++;
}

// {bild: 200x200-Fläche, fussRand: leerer Rand unter den Füßen}
export function figur(name = v.skin) {
  if (!gibtEs(name)) name = STANDARD_SKIN;
  return merke(`f|${name}|${stand}`, () => {
    const quelle = original(name);
    const gross = quelle ? skaliert(quelle, v.bild_breite, v.bild_hoehe)
      : flaeche(v.bild_breite, v.bild_hoehe);
    const [, y, , h] = sichtbarerBereich(gross);
    return { bild: gross, fussRand: gross.height - (y + h) };
  });
}

export const schluessel = (name) => `${name}|${stand}`;
