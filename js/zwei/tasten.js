// Die Tasten für zwei an einer Tastatur: je Spieler links, rechts, springen,
// ziehen (event.code). Änderbar im Reiter "2 Spieler", dazu alle Hinweistexte.

import { speicher } from '../kern/speicher.js';
import { t } from '../kern/sprache.js';

const ABLAGE = 'zweispieler_tasten';

export const STANDARD = [
  ['KeyA', 'KeyD', 'KeyW', 'KeyS'],
  ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
];

// Kürzel des Spiels und Tasten, die der Browser selbst braucht
const VERBOTEN = /^(Escape|KeyE|KeyM|KeyT|KeyP|Enter|NumpadEnter|Tab|ContextMenu|F\d+|(Meta|OS|Control|Alt).*)$/;

const NAMEN = {
  ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts', ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter',
  Space: 'SPACE', ShiftLeft: 'Shift links', ShiftRight: 'Shift rechts'
};

const gueltig = (code) => typeof code === 'string' && /^[A-Za-z0-9]{1,20}$/.test(code) && !VERBOTEN.test(code);
// Was auf der Taste steht (deutsche Tastatur: Y und Z), falls druckbar
const zeichen = (key) => (typeof key === 'string' && [...key].length === 1 && key.trim() &&
  key.codePointAt(0) < 0x2000 && !/\p{C}/u.test(key) ? key.toUpperCase() : null);

let gemerkt = null;

function lade() {
  if (gemerkt) return gemerkt;
  const g = speicher.lese(ABLAGE, {}) ?? {};
  const alle = Array.isArray(g.tasten) ? g.tasten.flat() : [];
  const gut = alle.length === 8 && alle.every(gueltig) && new Set(alle).size === 8;
  const aufschrift = new Map();
  for (const [code, key] of Object.entries(g.namen ?? {})) if (zeichen(key)) aufschrift.set(code, zeichen(key));
  gemerkt = {
    tasten: gut ? [alle.slice(0, 4), alle.slice(4)] : STANDARD.map((s) => [...s]),
    aufschrift
  };
  return gemerkt;
}

function schreibe() {
  const { tasten, aufschrift } = lade();
  speicher.schreibe(ABLAGE, { tasten, namen: Object.fromEntries(aufschrift) });
}

export const tasten = (spieler) => lade().tasten[spieler];

// Gibt null zurück oder warum es nicht geht (Schlüssel für t)
export function setze(spieler, taste, code, key) {
  if (!gueltig(code)) return 'Diese Taste ist nicht möglich.';
  const stand = lade();
  if (stand.tasten.some((reihe, s) => reihe.some((c, i) => c === code && (s !== spieler || i !== taste)))) {
    return 'Diese Taste ist schon belegt.';
  }
  stand.tasten[spieler][taste] = code;
  if (zeichen(key)) stand.aufschrift.set(code, zeichen(key));
  schreibe();
  return null;
}

export function standard() {
  gemerkt = { tasten: STANDARD.map((s) => [...s]), aufschrift: new Map() };
  schreibe();
}

// ===== Namen und Hinweistexte =====

export function name(code) {
  if (Object.hasOwn(NAMEN, code)) return t(NAMEN[code]);
  return lade().aufschrift.get(code) ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

export const taste_name = (spieler, i) => name(tasten(spieler)[i]);

// Die ersten "anzahl" Tasten sind wie ausgeliefert
const wie_standard = (spieler, satz = spieler, anzahl = 3) =>
  tasten(spieler).slice(0, anzahl).every((c, i) => c === STANDARD[satz][i]);
const alles_standard = () => wie_standard(0) && wie_standard(1);
const pfeile = (i) => wie_standard(i, 1);

export function kurz(spieler) {
  return pfeile(spieler) ? t('Pfeile') : [0, 1, 2].map((i) => taste_name(spieler, i)).join('/');
}

export const zeile_text = (spieler) => (pfeile(spieler) ? t('Pfeile laufen und springen')
  : t('{} / {} laufen, {} springen', ...[0, 1, 2].map((i) => taste_name(spieler, i))));

export const erklaer_text = (spieler) => (pfeile(spieler) ? t('Pfeile laufen\nPfeil hoch springen')
  : t('{} / {} laufen\n{} springen', ...[0, 1, 2].map((i) => taste_name(spieler, i))));

export const seil_text = () => (tasten(0)[3] === STANDARD[0][3] && tasten(1)[3] === STANDARD[1][3]
  ? t('Auf festem Boden S / Pfeil runter halten: Seil einholen')
  : t('Auf festem Boden {} / {} halten: Seil einholen', taste_name(0, 3), taste_name(1, 3)));

// Online hat jeder sein eigenes Gerät: dort gehen beide Sätze
export const netz_text = () => (alles_standard() ? t('WASD oder Pfeile\nlaufen und springen')
  : t('{} oder {}\nlaufen und springen', kurz(0), kurz(1)));

export const online_text = () => (alles_standard() ? t('Steuerung: WASD oder Pfeile')
  : t('Steuerung: {} oder {}', kurz(0), kurz(1)));
