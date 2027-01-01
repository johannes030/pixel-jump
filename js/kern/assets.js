// Bilder und Schrift laden, zuschneiden und zwischenspeichern.
// Alle Pfade sind relativ zum Ordner v3 (geht so auch auf GitHub Pages).

import { flaeche, sichtbarerBereich, SCHRIFT } from './grafik.js';

export const BASIS = new URL('../../', import.meta.url);

export const adresse = (pfad) => new URL(pfad, BASIS).href;

const BILDDATEIEN = [
  'Blase.png', 'Bombe.png', 'Boxhandschuh.png', 'Fahne.png', 'Heißluftballon.png', 'Item_Eis.png',
  'Item_Sprung.png', 'Item_Verdreht.png', 'Lava.png', 'Plattform_Beweglich.png',
  'Plattform_Eis.png', 'Plattform_Fallend.png', 'Plattform_Gras.png',
  'Plattform_Stacheln.png', 'Plattform_Start.png', 'Plattform_Stein.png',
  'Plattform_Ziel.png', 'Schild3.png', 'Schild4.png', 'Schild5.png',
  'Schild6.png', 'Schild7.png', 'Schild8.png', 'Spieler1.png',
  'Spieler_Weihnachtsmann.png', 'Wolke.png'
];

const bilder = new Map();
const zwischen = new Map();

export function ladeBildVon(url) {
  return new Promise((gut, schlecht) => {
    const bild = new Image();
    bild.onload = () => gut(bild);
    bild.onerror = () => schlecht(new Error('Bild fehlt: ' + url));
    bild.src = url;
  });
}

export async function ladeAlles(fortschritt) {
  try {
    const schrift = new FontFace(SCHRIFT,
      `url("${adresse('assets/schrift/PressStart2P-Regular.ttf')}")`);
    document.fonts.add(await schrift.load());
  } catch (fehler) {
    console.warn(fehler);
  }
  let fertig = 0;
  await Promise.all(BILDDATEIEN.map(async (name) => {
    try {
      bilder.set(name, await ladeBildVon(adresse('assets/bilder/' + encodeURIComponent(name))));
    } catch (fehler) {
      console.warn(fehler);
    }
    fortschritt?.(++fertig / BILDDATEIEN.length);
  }));
  await ladeEigene();
}

// Eigene Bilder aus assets/eigene. Heißt eines wie ein Bild aus assets/bilder,
// ersetzt es dieses; sonst ersetzt es etwas, das sonst das Spiel malt.
// Die Liste macht server.py (zu Hause) bzw. hochladen.pyw (online)
const eigene = new Map();

async function ladeEigene() {
  let liste = {};
  try {
    const antwort = await fetch(adresse('assets/eigene/liste.json'), { cache: 'no-store' });
    if (antwort.ok) liste = await antwort.json();
  } catch (fehler) {
    console.warn(fehler);
  }
  await Promise.all(Object.entries(liste).map(async ([name, stand]) => {
    try {
      const b = await ladeBildVon(adresse(`assets/eigene/${encodeURIComponent(name)}.png?s=${stand}`));
      if (BILDDATEIEN.includes(name + '.png')) bilder.set(name + '.png', b);
      else eigene.set(name, b);
    } catch (fehler) {
      console.warn(fehler);
    }
  }));
}

export const eigen = (name) => eigene.get(name);

// Malt das eigene Bild und meldet, ob es eines gibt
export function maleEigen(ctx, name, x, y, w, h, spiegeln = false) {
  const b = eigene.get(name);
  if (!b) return false;
  ctx.save();
  ctx.translate(Math.round(x + (spiegeln ? w : 0)), Math.round(y));
  if (spiegeln) ctx.scale(-1, 1);
  ctx.drawImage(b, 0, 0, w, h);
  ctx.restore();
  return true;
}

// Das rohe Bild, oder undefined, wenn die Datei fehlt
export const bild = (name) => bilder.get(name);

export function merke(schluessel, baue) {
  let wert = zwischen.get(schluessel);
  if (wert === undefined) {
    wert = baue();
    zwischen.set(schluessel, wert);
  }
  return wert;
}

export function skaliert(quelle, breite, hoehe, weich = false, [x, y, w, h] = [0, 0, quelle.width, quelle.height]) {
  const c = flaeche(breite, hoehe);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = weich;
  if (weich) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(quelle, x, y, w, h, 0, 0, breite, hoehe);
  return c;
}

export function ausschnittVon(quelle, [x, y, w, h]) {
  const c = flaeche(w, h);
  c.getContext('2d').drawImage(quelle, x, y, w, h, 0, 0, w, h);
  return c;
}

// Ausschneiden, unsichtbare Ränder weg und auf die Größe bringen
export function textur(datei, breite, hoehe, ausschnitt = null) {
  return merke(`t|${datei}|${breite}|${hoehe}|${ausschnitt}`, () => {
    let quelle = bilder.get(datei);
    if (!quelle) return flaeche(breite, hoehe);
    if (ausschnitt) quelle = ausschnittVon(quelle, ausschnitt);
    const rand = merke(`r|${datei}|${ausschnitt}`, () => sichtbarerBereich(quelle));
    return skaliert(quelle, breite, hoehe, false, rand);
  });
}
