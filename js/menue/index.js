// EINSTIEG der Oberfläche: Schilder, Reiter, Einstellungen, Inventar, Codes,
// Online-Level/-Skins, Editor, Maler, Foto-Generator, Tutorial und
// Entwicklermodus. Jede Datei meldet sich selbst an (siehe ARCHITEKTUR.md).

import { adresse } from '../kern/assets.js';
import { szenen } from '../kern/szenen.js';
import { bestwert } from '../spiel/spielerdaten.js';
import './texte.js';
import './schilder.js';
import './spielen.js';
import './einstellungen.js';
import './abgleich.js';
import './inventar.js';
import './codes.js';
import './online.js';
import './editor.js';
import './maler.js';
import './foto.js';
import './tutorial.js';
import * as belohnungen from './belohnungen.js';

const stil = document.createElement('link');
stil.rel = 'stylesheet';
stil.href = adresse('js/menue/stil.css');
document.head.append(stil);

export async function starte() {
  // main.js ruft das auf, nachdem alle Module angemeldet sind
  await belohnungen.lade();
  if (!bestwert.tutorial) szenen.wechsle('tutorial');
}
