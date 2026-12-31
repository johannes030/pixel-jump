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
  if (ganzerWeg && p.typ === 'beweglich') [links, rechts] = grenzen(p);
  return [links, rechts + p.breite];
}

// Wendepunkte; weite und rand setzt aufbau()
const grenzen = (p) => bewegungs_grenzen(p.x, p.breite, p.weite, p.rand);

// Nur bei gleicher Richtung und gleich langem Weg bleibt der Abstand gleich
function im_gleichschritt(a, b) {
  if (a.typ !== 'beweglich' || b.typ !== 'beweglich') return false;
  if ((a.richtung ?? 1) !== (b.richtung ?? 1)) return false;
  const [al, ar] = grenzen(a), [bl, br] = grenzen(b);
  return al - a.x === bl - b.x && ar - a.x === br - b.x;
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
  const flaecheVon = (p) => stand(p, !im_gleichschritt(quelle, p));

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

// ===== So wird ein Level wirklich gespielt =====
// Bewegliche Plattformen fahren weiter (v.weite_zufall), am Handy rückt alles
// zur Mitte, weil links und rechts die Daumen liegen. Die Level-Dateien bleiben
// unverändert. Würde dadurch etwas unerreichbar, wird hier weniger gerückt oder
// die einzelne Plattform fährt kürzer.

// Eine Plattform am Handy: die Stelle "von" kommt in die Bildmitte, faktor
// staucht den Abstand dazu (und die Breite). Am PC bleibt sie, wo sie ist.
export function umsetzen(p, { faktor, von }, touch, weite = v.weite_zufall) {
  const neu = { ...p };
  if (touch) {
    if (faktor < 1) {
      neu.breite = Math.max(p.typ === 'stacheln' ? 60 : 80, pyRound(p.breite * faktor));
    }
    neu.x = pyRound(v.breite / 2 + (p.x + p.breite / 2 - von) * faktor - neu.breite / 2);
  }
  if (p.typ === 'beweglich') {
    neu.weite = weite;
    neu.rand = touch
      ? Math.max(20, Math.min(v.rand_finger, neu.x, v.breite - neu.breite - neu.x)) : 20;
  }
  return neu;
}

function baue(platten, touch) {
  const links = Math.min(v.breite, ...platten.map((p) => p.x));
  const rechts = Math.max(links + 1, ...platten.map((p) => p.x + p.breite));
  const von = platten.length ? (links + rechts) / 2 : v.breite / 2;
  const kleinster = touch ? Math.min(1, (v.breite - 2 * v.rand_finger) / (rechts - links)) : 1;
  const faktoren = [];
  for (let f = kleinster; f < 1; f += 0.05) faktoren.push(f);
  faktoren.push(1);

  // Was man im Original erreicht, muss man weiter erreichen
  const noetig = [...pruefe(platten).keys()];
  const gut = (liste) => {
    const wege = pruefe(liste);
    return noetig.every((i) => wege.has(i));
  };
  for (const faktor of faktoren) {
    const lage = { faktor, von };
    const weit = platten.map((p) => umsetzen(p, lage, touch));
    if (gut(weit)) return { platten: weit, ...lage };
    const liste = platten.map((p) => umsetzen(p, lage, touch, v.bewegung_weite));
    if (!gut(liste)) continue;
    // Jede Plattform für sich so weit wie möglich
    platten.forEach((p, i) => {
      if (p.typ !== 'beweglich') return;
      const kurz = liste[i];
      for (const weite of [v.weite_zufall, 160, 120]) {
        liste[i] = umsetzen(p, lage, touch, weite);
        if (gut(liste)) return;
      }
      liste[i] = kurz;
    });
    return { platten: liste, ...lage };
  }
  return { platten: platten.map((p) => ({ ...p })), faktor: 1, von: v.breite / 2 };
}

const gebaut = new Map();

// {platten, faktor, von}: platten in derselben Reihenfolge wie im Level
export function aufbau(platten, touch = false) {
  const schluessel = JSON.stringify([!!touch, v.weite_zufall, v.rand_finger, v.bewegung_weite,
    v.bewegung, v.sprungkraft, v.sprungmultiplikator, platten]);
  let ergebnis = gebaut.get(schluessel);
  if (!ergebnis) {
    ergebnis = baue(platten, touch);
    if (gebaut.size >= 60) gebaut.delete(gebaut.keys().next().value);
    gebaut.set(schluessel, ergebnis);
  }
  return ergebnis;
}
