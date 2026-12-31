// Namen der Figuren, Freischaltungen und die Liste der selbst gemachten Skins
// (skin_namen.py und der Anfang von inventar.py).

import { speicher } from '../kern/speicher.js';
import { t } from '../kern/sprache.js';
import * as skins from '../kern/skins.js';
import { bestwert } from '../spiel/spielerdaten.js';
import * as belohnungen from './belohnungen.js';

export const MAX_LAENGE = 16;
// Diese Skins gibt es erst, wenn man sie freigeschaltet hat
export const GESPERRT = ['Spieler_Weihnachtsmann.png'];
export const KARTEN = {
  'Spieler1.png': ['Der Springer', 'Einer geht noch!'],
  'Spieler_Weihnachtsmann.png': ['Weihnachtsmann', 'Ho ho hoch hinaus!']
};

export const erlaubt = (z) => /[\p{L}\p{N} _-]/u.test(z);

export function datei_fuer(name) {
  const sauber = [...String(name)].filter(erlaubt).join('').trim().slice(0, MAX_LAENGE).trim();
  return sauber ? `Spieler_${sauber}.png` : null;
}

export const name_von = (datei) => datei.replace(/^Spieler_?/, '').replace(/\.png$/i, '');

export const anzeige_name = (datei) =>
  (KARTEN[datei] ? t(KARTEN[datei][0]) : name_von(datei));

const vorhanden = (datei) =>
  skins.alle().find((n) => n.toLowerCase() === datei.toLowerCase()) ?? null;

// [Datei, ''] oder [null, Grund]. "aktuell" darf ersetzt werden
export function pruefe(name, aktuell = null) {
  const datei = datei_fuer(name);
  if (datei === null) return [null, 'Gib dem Skin erst einen Namen!'];
  if (aktuell && datei.toLowerCase() === aktuell.toLowerCase()) return [aktuell, ''];
  if (vorhanden(datei)) return [null, 'Den Namen gibt es schon!'];
  return [datei, ''];
}

// "Spieler_Max.png" -> "Max 2"
export function freier_name(datei) {
  let grund = name_von(datei);
  if (!grund || /^\d+$/.test(grund)) grund = 'Springer';
  for (let nummer = 2; ; nummer++) {
    const anhang = ` ${nummer}`;
    const name = grund.slice(0, MAX_LAENGE - anhang.length) + anhang;
    if (pruefe(name)[0]) return name;
  }
}

// Eine Datei, die es noch nicht gibt, möglichst mit diesem Namen
export function neue_datei(name) {
  return pruefe(name)[0] ?? datei_fuer(freier_name(datei_fuer(name) ?? 'Spieler_Skin.png'));
}

// ===== Selbst gemachte (die darf der Maler ersetzen) =====

export function eigene_skins() {
  const liste = speicher.lese('eigene_skins', []);
  const da = new Set(skins.eigeneNamen());
  return Array.isArray(liste) ? liste.filter((d) => da.has(d)) : [];
}

export function merke(datei) {
  const liste = eigene_skins();
  if (!liste.includes(datei)) liste.push(datei);
  speicher.schreibe('eigene_skins', liste);
}

export function loesche(datei) {
  speicher.schreibe('eigene_skins', eigene_skins().filter((d) => d !== datei));
  const code = code_skins();
  delete code[datei];
  speicher.schreibe('code_skins', code);
  const quellen = skin_quellen();
  delete quellen[datei];
  speicher.schreibe('skin_quellen', quellen);
  skins.loesche(datei);
}

// ===== Sprüche der Online-Skins =====

// Datei -> Name in community_skins (auch wenn sie hier anders heißt)
function skin_quellen() {
  const daten = speicher.lese('skin_quellen', {});
  return daten && typeof daten === 'object' && !Array.isArray(daten) ? daten : {};
}

export function merke_quelle(datei, quelle) {
  const quellen = skin_quellen();
  if (quellen[datei] !== quelle) speicher.schreibe('skin_quellen', { ...quellen, [datei]: quelle });
}

// Sprüche der verschlüsselten Figuren: stehen in keiner öffentlichen Liste
const geheim_sprueche = () => speicher.lese('geheim_sprueche', {}) ?? {};
export function merke_geheim_spruch(datei, spruch) {
  speicher.schreibe('geheim_sprueche', { ...geheim_sprueche(), [datei]: spruch });
}

// Der Spruch einer Datei hier, sonst null
export function spruch_von(datei) {
  const eigener = geheim_sprueche()[datei];
  if (typeof eigener === 'string' && eigener) return eigener;
  const quellen = skin_quellen();
  const quelle = Object.hasOwn(quellen, datei) ? quellen[datei]
    : skins.MITGELIEFERT.includes(datei) ? datei : null;
  const sprueche = speicher.lese('online_sprueche', {}) ?? {};
  const spruch = quelle !== null && Object.hasOwn(sprueche, quelle) ? sprueche[quelle] : null;
  return typeof spruch === 'string' ? spruch : null;
}

// ===== Freischaltungen =====

// Datei -> Name in community_skins: Skins, die man per Code geholt hat
export function code_skins() {
  const daten = speicher.lese('code_skins', {});
  return daten && typeof daten === 'object' && !Array.isArray(daten) ? daten : {};
}

export function merke_code_skin(datei, quelle) {
  speicher.schreibe('code_skins', { ...code_skins(), [datei]: quelle });
}

// Name in community_skins bzw. der mitgelieferte, null bei eigenen Figuren
export function quelle_von(datei) {
  return skin_quellen()[datei] ?? code_skins()[datei]
    ?? (skins.MITGELIEFERT.includes(datei) ? datei : null);
}

export function ist_frei(datei) {
  // Per Code Freigeschaltetes bleibt
  if (bestwert.skins.includes(datei)) return true;
  const quelle = quelle_von(datei);
  if (quelle !== null && belohnungen.ist_belohnung('skin', quelle)) return belohnungen.verdient('skin', quelle);
  return !(GESPERRT.includes(datei) || Object.hasOwn(code_skins(), datei));
}

// Die Figuren, die man tragen darf
export const freie_skins = () => skins.alle().filter(ist_frei);
