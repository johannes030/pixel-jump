// Welche Plattformen eines Levels kann man erreichen? Gerechnet wird Schritt
// für Schritt wie in Spieler.bewegen (level_physik.py).

import { v } from '../kern/variabel.js';
import { pyRound } from '../kern/rect.js';
import { bewegungs_grenzen } from './plattform.js';

export const LEICHT = 'leicht', SCHWER = 'schwer';
// So tief unter dem Absprung ist die Figur sicher aus dem Fenster
const MAX_FALL = 440;

export const figur = () => [v.bild_breite + v.spieler_hitbox_breite, v.bild_hoehe + v.hitbox_hoehe];

// Linker und rechter Rand der Fläche, die eine Plattform erreicht
export function bereich(p, ganzerWeg = true) {
  let links = p.x, rechts = p.x;
  if (ganzerWeg && p.typ === 'beweglich') [links, rechts] = bewegungs_grenzen(p.x, p.breite);
  return [links, rechts + p.breite];
}

// Stellen (linke Kante der Figur), an denen sie auf der Plattform steht
export function stand(p, ganzerWeg = true) {
  const breite = figur()[0];
  const [links, rechts] = bereich(p, ganzerWeg);
  return [Math.max(0, links - breite + 1), Math.min(v.breite - breite, rechts - 1)];
}

// Überlappende Abschnitte zusammenfassen
function verbinden(abschnitte) {
  const ergebnis = [];
  abschnitte.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [a, b] of abschnitte) {
    const letzter = ergebnis[ergebnis.length - 1];
    if (letzter && a <= letzter[1] + 1) letzter[1] = Math.max(b, letzter[1]);
    else ergebnis.push([a, b]);
  }
  return ergebnis;
}

function abziehen(abschnitte, von, bis) {
  const ergebnis = [];
  for (const [a, b] of abschnitte) {
    if (a < von) ergebnis.push([a, Math.min(b, von - 1)]);
    if (b > bis) ergebnis.push([Math.max(a, bis + 1), b]);
  }
  return ergebnis;
}

// Alle Plattformen, die man von platten[start] mit einem Sprung erreicht
export function nachbarn(platten, start) {
  const [breite, hoehe] = figur();
  const ganz = v.breite - breite;
  const quelle = platten[start];
  const oben = -quelle.hoehe;

  const ziele = platten
    .map((p, i) => [-p.hoehe, i, p])
    .filter(([top, i]) => i !== start && top - oben >= -250 && top - oben <= MAX_FALL)
    .sort((a, b) => a[0] - b[0]);
  const gefunden = new Set();

  // Zwei bewegliche in dieselbe Richtung behalten ihren Abstand
  const flaecheVon = (p) => stand(p, !(quelle.typ === 'beweglich' && p.typ === 'beweglich' &&
    (quelle.richtung ?? 1) === (p.richtung ?? 1)));

  // Von einer fallenden Plattform muss man eine bewegliche an beiden
  // Wendepunkten erreichen
  const pflicht = (p) => {
    if (quelle.typ !== 'fallend' || p.typ !== 'beweglich') return [flaecheVon(p)];
    const [l, r] = bereich(p);
    return [stand({ ...p, x: l }, false), stand({ ...p, x: r - p.breite }, false)];
  };

  const [links, rechts] = bereich(quelle);
  // [Stellen, Tempo beim Start, darf schon im ersten Schritt lenken]
  const versuche = [[[stand(quelle)], v.sprungkraft, true]];
  // Ohne Sprung links oder rechts von der Kante laufen
  for (const x of [links - breite, rechts]) {
    if (x >= 0 && x <= ganz) versuche.push([[[x, x]], 0, false]);
  }

  for (let [stellen, tempo, lenken] of versuche) {
    let y = oben - hoehe;
    let unten = oben;
    while (stellen.length && unten - oben <= MAX_FALL) {
      if (lenken) {
        stellen = verbinden(stellen.map(([a, b]) =>
          [Math.max(0, a - v.bewegung), Math.min(ganz, b + v.bewegung)]));
      }
      lenken = true;
      const vorher = unten;
      y += tempo;
      unten = pyRound(y) + hoehe;
      tempo += v.sprungmultiplikator;
      if (tempo < 0) continue;
      for (const [top, i, p] of ziele) {
        if (!(vorher <= top && top <= unten)) continue;
        const [a, b] = flaecheVon(p);
        if (!pflicht(p).every(([von, bis]) => stellen.some(([x, y2]) => x <= bis && y2 >= von))) continue;
        gefunden.add(i);
        // Hier landet man und fällt nicht weiter
        if (p.typ !== 'beweglich') stellen = abziehen(stellen, a, b);
      }
    }
  }
  return gefunden;
}

// Liegt der Sprung innerhalb der Grenzen des Endlosspiels?
export function ist_leicht(a, b) {
  const [al, ar] = bereich(a), [bl, br] = bereich(b);
  return b.hoehe - a.hoehe <= v.sprung_max_vertikal &&
    Math.max(0, bl - ar, al - br) <= v.sprung_max_horizontal;
}

// Map: Nummer -> LEICHT oder SCHWER. Was fehlt, ist nicht erreichbar
export function pruefe(platten) {
  const starts = platten.map((p, i) => (p.typ === 'start' ? i : -1)).filter((i) => i >= 0);
  const wege = new Map();
  const folgen = (i) => {
    if (platten[i].typ === 'stacheln' || platten[i].typ === 'ziel') return [];
    if (!wege.has(i)) wege.set(i, nachbarn(platten, i));
    return wege.get(i);
  };
  const ergebnis = new Map();
  for (const stufe of [LEICHT, SCHWER]) {
    const offen = [...starts];
    const besucht = new Set(starts);
    while (offen.length) {
      const i = offen.pop();
      if (!ergebnis.has(i)) ergebnis.set(i, stufe);
      for (const j of folgen(i)) {
        if (besucht.has(j) || platten[j].typ === 'stacheln') continue;
        if (stufe === SCHWER || ist_leicht(platten[i], platten[j])) {
          besucht.add(j);
          offen.push(j);
        }
      }
    }
  }
  return ergebnis;
}
