// Einstellungen laden, speichern und anwenden. Gespeichert wird nur, was vom
// Standard abweicht. Das Menü dazu kommt von der Oberfläche (js/menue).

import { v, STANDARD } from './variabel.js';
import { speicher } from './speicher.js';
import { klang } from './ton.js';

export const NAMEN = [
  'musik_lautstaerke', 'effekt_lautstaerke', 'ton_an', 'mode',
  'tasten_laufen', 'taste_springen', 'sprache', 'touch_getauscht', 'streamen'
];

export const AUSWAHL = {
  mode: ['light', 'dark'],
  tasten_laufen: ['ad', 'pfeile'],
  taste_springen: ['space', 'w', 'hoch'],
  sprache: ['en', 'de']
};

export const einstellungen = {
  laden() {
    const daten = speicher.lese('einstellungen', {});
    for (const name of NAMEN) {
      if (Object.hasOwn(daten, name) && typeof daten[name] === typeof STANDARD[name] &&
          (!AUSWAHL[name] || AUSWAHL[name].includes(daten[name]))) {
        v[name] = daten[name];
      }
    }
    this.anwenden();
  },

  speichern() {
    const geaendert = {};
    for (const name of NAMEN) {
      if (v[name] !== STANDARD[name]) geaendert[name] = v[name];
    }
    speicher.schreibe('einstellungen', geaendert);
    this.anwenden();
  },

  anwenden() {
    klang.einstellen();
    document.documentElement.lang = v.sprache;
    dispatchEvent(new Event('pj-einstellungen'));
  },

  zuruecksetzen() {
    for (const name of NAMEN) v[name] = STANDARD[name];
    this.speichern();
  }
};
