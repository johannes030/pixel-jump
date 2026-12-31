// Entwicklermodus (Codes ENT_ON / ENT_OFF): eine Tafel neben dem Spiel, in
// der man alle Werte aus variabel.js ändern kann. Nichts wird gespeichert.

import { v, STANDARD } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { szenen } from '../kern/szenen.js';

const NICHT_AENDERN = new Set(['entwickler', 'breite', 'hoehe', 'skin', 'vollbild']);
const geaendert = new Set();
let tafel = null, knopf = null;

const zeige = (wert) => (typeof wert === 'string' ? wert : JSON.stringify(wert));

// Gleiche Art und Form wie vorher?
function passt(neu, alt) {
  if (Array.isArray(alt)) return Array.isArray(neu) && neu.length === alt.length && neu.every((n, i) => passt(n, alt[i]));
  if (alt && typeof alt === 'object') {
    return neu && typeof neu === 'object' && !Array.isArray(neu) &&
      Object.keys(neu).join() === Object.keys(alt).join() && Object.keys(alt).every((k) => passt(neu[k], alt[k]));
  }
  return typeof neu === typeof alt && (typeof neu !== 'number' || Number.isFinite(neu));
}

function element(art, text, eltern) {
  const e = document.createElement(art);
  if (text) e.textContent = text;
  eltern?.append(e);
  return e;
}

function baue() {
  tafel = element('div', '', document.body);
  tafel.id = 'entwickler';
  // Tippen hier soll nicht die Figur bewegen
  for (const art of ['keydown', 'keyup']) tafel.addEventListener(art, (e) => e.stopPropagation());

  const kopf = element('header', '', tafel);
  element('b', t('Entwicklermodus'), kopf);
  element('button', '_', kopf).onclick = () => { tafel.hidden = true; };
  const suche = element('input', '', tafel);
  suche.placeholder = t('Suchen ...');
  const liste = element('div', '', tafel);
  liste.className = 'werte';
  const hinweis = element('p', t('Enter übernimmt. Manche Werte wirken erst nach einem Neustart der Runde.'), tafel);

  const fuellen = () => {
    liste.textContent = '';
    const gesucht = suche.value.toLowerCase();
    for (const name of Object.keys(v).filter((n) => !NICHT_AENDERN.has(n) && n.includes(gesucht)).sort()) {
      const zeile = element('label', '', liste);
      element('span', name, zeile);
      const feld = element('input', '', zeile);
      feld.value = zeige(v[name]);
      feld.onchange = () => {
        const alt = v[name];
        let neu = feld.value;
        try {
          if (typeof alt !== 'string') neu = JSON.parse(feld.value);
          if (!passt(neu, alt)) throw new Error('Art');
        } catch {
          hinweis.textContent = t('Das passt nicht zu diesem Wert!');
          feld.value = zeige(alt);
          return;
        }
        v[name] = neu;
        geaendert.add(name);
        hinweis.textContent = t('Geändert: {}', name);
      };
    }
  };
  suche.oninput = fuellen;

  const unten = element('footer', '', tafel);
  element('button', t('Runde neu starten'), unten).onclick = () => {
    const szene = szenen.oben;
    szene?.neustart?.();
  };
  element('button', t('Alle Werte zurück'), unten).onclick = () => {
    zurueck();
    fuellen();
  };
  fuellen();

  knopf = element('button', 'DEV', document.body);
  knopf.id = 'entwickler_knopf';
  knopf.onclick = () => { tafel.hidden = !tafel.hidden; fuellen(); };
}

function zurueck() {
  for (const name of geaendert) v[name] = structuredClone(STANDARD[name]);
  geaendert.clear();
}

export const entwickler = {
  an() {
    v.entwickler = true;
    if (!tafel) baue();
    tafel.hidden = false;
  },

  aus() {
    v.entwickler = false;
    zurueck();
    tafel?.remove();
    knopf?.remove();
    tafel = knopf = null;
  }
};
