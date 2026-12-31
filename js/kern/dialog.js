// Alles, was der Browser selbst zeigen muss: Text eingeben (mit
// Handy-Tastatur), Datei wählen, speichern und teilen.
// Die Funktionen direkt aus einem Klick/Tastendruck (ereignis) aufrufen,
// sonst verweigert der Browser Tastatur, Datei-Fenster oder Teilen.

import { t } from './sprache.js';
import { eingabe } from './eingabe.js';

let offen = null;

export const dialogOffen = () => offen !== null;

// Ein Eingabefeld über dem Spiel. Versprechen: Text oder null (Abbruch)
export function frageText({ titel, wert = '', max = 40, filter = null, nurLesen = false } = {}) {
  offen?.fertig(null);
  eingabe.loslassen();
  return new Promise((gut) => {
    const decke = document.createElement('div');
    decke.id = 'dialog';
    const form = document.createElement('form');
    const beschriftung = document.createElement('label');
    beschriftung.textContent = titel ? t(titel) : '';
    const feld = document.createElement('input');
    feld.type = 'text';
    feld.value = wert;
    feld.maxLength = max;
    feld.readOnly = nurLesen;
    feld.autocomplete = 'off';
    feld.autocapitalize = 'off';
    feld.spellcheck = false;
    feld.enterKeyHint = 'done';
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.textContent = 'OK';
    const nein = document.createElement('button');
    nein.type = 'button';
    nein.textContent = t('Abbrechen');
    form.append(beschriftung, feld, ok, nein);
    decke.append(form);
    document.body.append(decke);

    const fertig = (ergebnis) => {
      offen = null;
      decke.remove();
      gut(ergebnis);
    };
    offen = { fertig };
    if (filter) feld.addEventListener('input', () => { feld.value = filter(feld.value); });
    form.addEventListener('submit', (e) => { e.preventDefault(); fertig(feld.value); });
    nein.addEventListener('click', () => fertig(null));
    decke.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') fertig(null);
    });
    feld.focus();
    feld.select();
  });
}

// Versprechen: {name, text} oder {name, url} (art 'url'), sonst null
export function waehleDatei(endungen = '', art = 'text', maxBytes = 2000000) {
  return new Promise((gut) => {
    const feld = document.createElement('input');
    feld.type = 'file';
    if (endungen) feld.accept = endungen;
    feld.addEventListener('change', () => {
      const datei = feld.files?.[0];
      if (!datei || datei.size > maxBytes) return gut(datei ? { name: datei.name, zuGross: true } : null);
      const leser = new FileReader();
      leser.onload = () => gut({ name: datei.name, [art]: leser.result });
      leser.onerror = () => gut(null);
      if (art === 'url') leser.readAsDataURL(datei);
      else leser.readAsText(datei);
    });
    feld.addEventListener('cancel', () => gut(null));
    feld.click();
  });
}

// Auf dem Handy über "Teilen", sonst als Download
export async function speichereDatei(name, inhalt, typ = 'application/json') {
  const blob = inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: typ });
  if (eingabe.istTouch && navigator.canShare) {
    const datei = new File([blob], name, { type: typ });
    if (navigator.canShare({ files: [datei] })) {
      try {
        await navigator.share({ files: [datei], title: name });
        return true;
      } catch (fehler) {
        if (fehler.name === 'AbortError') return false;
      }
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return true;
}

// 'geteilt', 'kopiert', 'gezeigt' oder 'abbruch'
export async function teileText(text) {
  if (eingabe.istTouch && navigator.share) {
    try {
      await navigator.share({ text });
      return 'geteilt';
    } catch (fehler) {
      if (fehler.name === 'AbortError') return 'abbruch';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'kopiert';
  } catch {
    await frageText({ titel: '', wert: text, max: 200, nurLesen: true });
    return 'gezeigt';
  }
}
