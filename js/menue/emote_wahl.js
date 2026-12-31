// Welche Emotes man mit ins Spiel nimmt (Auswahl im Inventar, Anzahl:
// v.emote_anzahl). Gesperrte Level-Belohnungen zählen nicht.

import { v } from '../kern/variabel.js';
import { speicher } from '../kern/speicher.js';
import { emotes } from '../zwei/emotes.js';
import { emote_frei } from './belohnungen.js';

const ABLAGE = 'emotes_wahl';

export const emote_anzahl = () => Math.max(1, Math.trunc(Number(v.emote_anzahl)) || 5);

// Namen der mitgenommenen, in der Reihenfolge der Liste. Ohne eigene Wahl (oder
// wenn davon keins mehr geht) die ersten freien
export function gewaehlte_emotes() {
  const frei = emotes.map((e) => e.name).filter(emote_frei);
  const gemerkt = speicher.lese(ABLAGE, null);
  const wahl = Array.isArray(gemerkt) ? frei.filter((n) => gemerkt.includes(n)) : [];
  return (wahl.length ? wahl : frei).slice(0, emote_anzahl());
}

// An- oder abwählen. Gibt '' zurück oder warum es nicht geht (Schlüssel für t)
export function emote_umschalten(name) {
  const namen = gewaehlte_emotes();
  const i = namen.indexOf(name);
  if (i >= 0) {
    if (namen.length === 1) return 'Mindestens ein Emote muss bleiben.';
    namen.splice(i, 1);
  } else {
    if (!emote_frei(name)) return 'Gesperrt';
    if (namen.length >= emote_anzahl()) return 'Alle Plätze sind belegt. Wähle erst eins ab.';
    namen.push(name);
  }
  speicher.schreibe(ABLAGE, namen);
  return '';
}
