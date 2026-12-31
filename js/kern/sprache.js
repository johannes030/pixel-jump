// Deutsch und Englisch. Im Code stehen die Texte auf Deutsch,
// t() liefert bei englischer Einstellung die Übersetzung.

import { v } from './variabel.js';
import { ENGLISCH } from './texte_en.js';

// t('HOEHE: {} m', 5): jedes {} wird der Reihe nach ersetzt
export function t(text, ...werte) {
  let ergebnis = v.sprache === 'en' && Object.hasOwn(ENGLISCH, text)
    ? ENGLISCH[text] : String(text);
  for (const wert of werte) ergebnis = ergebnis.replace('{}', () => wert);
  return ergebnis;
}

// Eigene Texte eines Moduls: { 'Deutsch': 'English' }
export function registriereTexte(texte) {
  Object.assign(ENGLISCH, texte);
}

registriereTexte({
  'Bitte drehe dein Handy quer.': 'Please turn your phone sideways.',
  'Laufen: links ziehen   Springen: rechts tippen':
    'Run: drag on the left   Jump: tap on the right',
  'Laufen: rechts ziehen   Springen: links tippen':
    'Run: drag on the right   Jump: tap on the left',
  'Seiten tauschen': 'Swap sides',
  'Laufen: {}   Springen: {}': 'Move: {}   Jump: {}',
  'Hallo, schön dass du da bist!\nSpring gegen Start und los geht\'s':
    'Hello, nice to have you here!\nJump against Start and off you go',
  'Spielen': 'Play',
  'Los!': 'Go!',
  'Laden ...': 'Loading ...',
  'OK': 'OK',
  'Abbrechen': 'Cancel',
  'Code eingeben': 'Enter code',
  'Geist gespeichert. Schick die Datei an deine Freunde.':
    'Ghost saved. Send the file to your friends.',
  'Kopiert. Füge es in den Chat ein.': 'Copied. Paste it into your chat.',
  'Speichern ging nicht.': 'Saving did not work.',
  'Nicht gespeichert: Der Speicher ist voll.': 'Not saved: storage is full.'
});
