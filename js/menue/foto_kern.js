// Foto zu Skin: die Bildrechnung aus skin_generator.py, ohne Oberfläche.
// Alles läuft im Browser, das Foto verlässt das Gerät nicht.
//
// Ein "segmentiere(canvas)" liefert für ein quadratisches 256er-Bild sechs
// Wahrscheinlichkeits-Masken (Float32Array, je 256 x 256).

import { flaeche, fuelle } from '../kern/grafik.js';

export const HINTERGRUND = 0, HAARE = 1, KOERPERHAUT = 2, GESICHT = 3, KLEIDUNG = 4, SONSTIGES = 5;
const KLASSEN = 6, SEITE = 256;
export const RASTER = 24;
const FORM_ZEILE = 6, FORM_SPALTE = 7;
// Die Figur aus Spieler1.png als Form. H/h Haare  S/s Haut  E Auge
// T/t Oberteil  A/a Ärmel unten  M Hand  P Hose  L Bein unten  B Schuh
const FORM = [
  '...HHHHH..', '.HHHHHHHH.', 'HHHhhhhhHH', 'HHhhssshhh', 'hHhsSSSsh.', '.hsSESSE..',
  '..sSSSSS..', '..sSSSSS..', '..ttTTTt..', '.tTTTTTTt.', '.aTTTTTTa.', '.aTTTTTTa.',
  '.MPPPPPPM.', '...P..P...', '...L..L...', '...B..B...'
];

export class FotoFehler extends Error {}

// ===== Erkennen =====

// Wahrscheinlichkeit je Klasse und Bildpunkt
async function klassenWerte(segmentiere, bild) {
  const { width: b, height: h } = bild;
  const seite = Math.max(b, h);
  // Quadratisch auffüllen, damit nichts verzerrt wird
  const quadrat = flaeche(seite, seite);
  const q = quadrat.getContext('2d');
  fuelle(q, 'rgb(127,127,127)', 0, 0, seite, seite);
  const links = (seite - b) >> 1, oben = (seite - h) >> 1;
  q.drawImage(bild, links, oben);
  const klein = flaeche(SEITE, SEITE);
  const k = klein.getContext('2d');
  k.imageSmoothingEnabled = true;
  k.imageSmoothingQuality = 'high';
  k.drawImage(quadrat, 0, 0, SEITE, SEITE);

  const masken = await segmentiere(klein);
  const werte = new Float32Array(b * h * KLASSEN);
  for (let y = 0; y < h; y++) {
    const zeile = Math.floor((y + oben) * SEITE / seite) * SEITE;
    for (let x = 0; x < b; x++) {
      const i = zeile + Math.floor((x + links) * SEITE / seite);
      for (let c = 0; c < KLASSEN; c++) werte[(y * b + x) * KLASSEN + c] = masken[c][i];
    }
  }
  return werte;
}

function beste(werte) {
  const klassen = new Uint8Array(werte.length / KLASSEN);
  for (let i = 0; i < klassen.length; i++) {
    let max = 0;
    for (let c = 1; c < KLASSEN; c++) if (werte[i * KLASSEN + c] > werte[i * KLASSEN + max]) max = c;
    klassen[i] = max;
  }
  return klassen;
}

function ausschneiden(bild, x, y, b, h) {
  const c = flaeche(b, h);
  c.getContext('2d').drawImage(bild, x, y, b, h, 0, 0, b, h);
  return c;
}

// Hohe Bilder zusätzlich in Stücken ansehen: Beine werden viel genauer
async function klassenGenau(segmentiere, bild) {
  const werte = await klassenWerte(segmentiere, bild);
  const { width: b, height: h } = bild;
  if (h > b * 1.4) {
    const stueck = Math.max(Math.floor(h * 0.55), b);
    const summe = new Float32Array(werte.length);
    const anzahl = new Uint8Array(h);
    for (const oben of [0, (h - stueck) >> 1, h - stueck]) {
      const teil = await klassenWerte(segmentiere, ausschneiden(bild, 0, oben, b, stueck));
      const ab = oben * b * KLASSEN;
      for (let i = 0; i < teil.length; i++) summe[ab + i] += teil[i];
      for (let y = oben; y < oben + stueck; y++) anzahl[y]++;
    }
    for (let y = 0; y < h; y++) {
      const teiler = Math.max(anzahl[y], 1);
      for (let i = y * b * KLASSEN; i < (y + 1) * b * KLASSEN; i++) werte[i] = (werte[i] + summe[i] / teiler) / 2;
    }
  }
  return beste(werte);
}

// ===== Masken =====

const anzahlVon = (maske) => {
  let n = 0;
  for (const m of maske) n += m;
  return n;
};

// Maske am Rand um "schritte" Bildpunkte schrumpfen
function schrumpfen(maske, b, h, schritte) {
  for (let s = 0; s < schritte; s++) {
    const neu = maske.slice();
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < b; x++, i++) {
        if (neu[i] && ((y > 0 && !maske[i - b]) || (y < h - 1 && !maske[i + b]) ||
            (x > 0 && !maske[i - 1]) || (x < b - 1 && !maske[i + 1]))) neu[i] = 0;
      }
    }
    maske = neu;
  }
  return maske;
}

// Bei mehreren Leuten zählt nur die größte Fläche
export function groesstePerson(maske, b, h) {
  const schritt = Math.max(1, Math.floor(Math.max(b, h) / 200));
  const kb = Math.ceil(b / schritt), kh = Math.ceil(h / schritt);
  const klein = new Uint8Array(kb * kh);
  for (let y = 0; y < kh; y++) for (let x = 0; x < kb; x++) klein[y * kb + x] = maske[y * schritt * b + x * schritt];
  const besucht = new Uint8Array(kb * kh);
  let bestes = [];
  for (let start = 0; start < klein.length; start++) {
    if (!klein[start] || besucht[start]) continue;
    besucht[start] = 1;
    const teil = [start];
    for (let n = 0; n < teil.length; n++) {
      const i = teil[n], x = i % kb;
      for (const j of [i + kb, i - kb, x < kb - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1]) {
        if (j >= 0 && j < klein.length && klein[j] && !besucht[j]) {
          besucht[j] = 1;
          teil.push(j);
        }
      }
    }
    if (teil.length > bestes.length) bestes = teil;
  }
  const behalten = new Uint8Array(kb * kh);
  for (const i of bestes) behalten[i] = 1;
  const ergebnis = new Uint8Array(b * h);
  for (let y = 0, i = 0; y < h; y++) {
    const zeile = Math.floor(y / schritt) * kb;
    for (let x = 0; x < b; x++, i++) ergebnis[i] = maske[i] & behalten[zeile + Math.floor(x / schritt)];
  }
  return ergebnis;
}

// ===== Rechnen mit Farben =====

function median(werte) {
  const s = Float64Array.from(werte).sort();
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// wie numpy.percentile
function perzentil(werte, p) {
  const s = Float64Array.from(werte).sort();
  const stelle = (s.length - 1) * p / 100;
  const u = Math.floor(stelle), o = Math.ceil(stelle);
  return s[u] + (s[o] - s[u]) * (stelle - u);
}

export const helligkeit = (f) => 0.3 * f[0] + 0.6 * f[1] + 0.1 * f[2];
const licht = (p) => 0.3 * p[0] + 0.6 * p[1] + 0.1 * p[2];
const punkt = (d, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
const medianFarbe = (liste) => [0, 1, 2].map((c) => median(liste.map((p) => p[c])));
const abstand = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

// Wandreste und Schatten am Rand entfernen: Punkte, die viel eher wie der
// Hintergrund daneben aussehen als wie das Innere der Person
function randSaeubern(d, klassen, b, h) {
  const maske = klassen.map((k) => (k !== HINTERGRUND ? 1 : 0));
  const zelle = Math.max(16, Math.floor(Math.max(b, h) / 12));
  const tiefe = Math.max(3, Math.floor(Math.max(b, h) / 45));
  const innenMaske = schrumpfen(maske, b, h, tiefe);
  const rand = maske.map((m, i) => (m && !innenMaske[i] ? 1 : 0));
  const weg = new Uint8Array(b * h);

  for (let y = 0; y < h; y += zelle) {
    for (let x = 0; x < b; x += zelle) {
      const hier = [];
      for (let j = y; j < Math.min(h, y + zelle); j++) {
        for (let i = x; i < Math.min(b, x + zelle); i++) if (rand[j * b + i]) hier.push(j * b + i);
      }
      if (!hier.length) continue;
      const hinten = [];
      const gleiche = [[], [], [], [], [], []], innen = [[], [], [], [], [], []];
      for (let j = Math.max(0, y - zelle); j < Math.min(h, y + 2 * zelle); j++) {
        for (let i = Math.max(0, x - zelle); i < Math.min(b, x + 2 * zelle); i++) {
          const n = j * b + i, k = klassen[n];
          if (!maske[n]) hinten.push(punkt(d, n));
          else if (k === KOERPERHAUT || k === KLEIDUNG || k === SONSTIGES) {
            gleiche[k].push(punkt(d, n));
            if (!rand[n]) innen[k].push(punkt(d, n));
          }
        }
      }
      if (hinten.length < 20) continue;
      const farbeHinten = medianFarbe(hinten);
      // Haare und Gesicht bleiben, wie sie sind
      for (const k of [KOERPERHAUT, KLEIDUNG, SONSTIGES]) {
        const quelle = innen[k].length < 20 ? gleiche[k] : innen[k];
        const treffer = hier.filter((n) => klassen[n] === k);
        if (!quelle.length || !treffer.length) continue;
        const farbeInnen = medianFarbe(quelle);
        for (const n of treffer) {
          const p = punkt(d, n), ah = abstand(p, farbeHinten);
          if (ah < 60 && ah < abstand(p, farbeInnen) * 0.6) weg[n] = 1;
        }
      }
    }
  }
  return klassen.map((k, i) => (weg[i] ? HINTERGRUND : k));
}

// Sucht die Person. Gibt {daten, klassen, b, h} des Ausschnitts zurück
export async function personErkennen(segmentiere, bild) {
  const { width: b, height: h } = bild;
  const klassen = beste(await klassenWerte(segmentiere, bild));
  const maske = groesstePerson(klassen.map((k) => (k ? 1 : 0)), b, h);
  if (anzahlVon(maske) < maske.length * 0.01) throw new FotoFehler('Keine Person auf dem Foto erkannt.');

  // Zweiter Durchgang nur mit dem Ausschnitt ist viel genauer
  let l = b, o = h, r = 0, u = 0;
  for (let i = 0; i < maske.length; i++) {
    if (!maske[i]) continue;
    const x = i % b, y = (i - x) / b;
    l = Math.min(l, x);
    r = Math.max(r, x);
    o = Math.min(o, y);
    u = Math.max(u, y);
  }
  const rand = Math.floor(Math.max(u - o, r - l) * 0.08) + 2;
  const x = Math.max(0, l - rand), y = Math.max(0, o - rand);
  const ab = Math.min(b, r + rand) - x, ah = Math.min(h, u + rand) - y;
  const teil = ausschneiden(bild, x, y, ab, ah);
  const d = teil.getContext('2d').getImageData(0, 0, ab, ah).data;
  let fein = randSaeubern(d, await klassenGenau(segmentiere, teil), ab, ah);
  const person = groesstePerson(fein.map((k) => (k ? 1 : 0)), ab, ah);
  fein = fein.map((k, i) => (person[i] ? k : HINTERGRUND));
  return { daten: d, klassen: fein, b: ab, h: ah };
}

// ===== Farben lesen =====

// Die häufigste Farbe, damit Muster keinen Farbmatsch ergeben
function hauptFarbe(punkte) {
  const anzahl = new Map();
  const nummer = (p) => (p[0] >> 5) * 64 + (p[1] >> 5) * 8 + (p[2] >> 5);
  for (const p of punkte) anzahl.set(nummer(p), (anzahl.get(nummer(p)) ?? 0) + 1);
  const [haeufig] = [...anzahl].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const mitte = medianFarbe(punkte.filter((p) => nummer(p) === haeufig));
  let nah = punkte.filter((p) => abstand(p, mitte) < 60);
  if (!nah.length) nah = punkte;
  return medianFarbe(nah).map(Math.trunc);
}

// Farbe von Kleidung: Schatten in den Falten zählen nicht mit
function stoffFarbe(punkte) {
  const grenze = perzentil(punkte.map(licht), 35);
  return hauptFarbe(punkte.filter((p) => licht(p) >= grenze));
}

export const mischen = (f, faktor, plus = 0) => f.map((w) => Math.max(0, Math.min(255, Math.trunc(w * faktor + plus))));

// Schattenfarbe; bei fast Schwarz wird stattdessen aufgehellt
const schatten = (f, faktor = 0.78) => (helligkeit(f) < 40 ? mischen(f, 1, 18) : mischen(f, faktor));

// Dunkle Jeans sollen im kleinen Bild blau bleiben
function jeansAufhellen(f) {
  const [r, g, b] = f;
  if (b - r >= 12 && b > g && g >= r && helligkeit(f) < 65) {
    return mischen(f, Math.min(1.7, 65 / Math.max(1, helligkeit(f))));
  }
  return f;
}

// Oberkante und Seiten des Kopfes [Zeile, Spalte]
const KAPPE = [
  ...[2, 3, 4, 5, 6, 7, 8].map((x) => [1, x]), ...[1, 2, 3, 4, 5, 6, 7, 8].map((x) => [2, x]),
  [3, 1], [3, 2], [4, 1]
];

const nachbarn = (map, y, x) => [[y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]].some(([a, c]) => map.has(`${a},${c}`));

// Die Haarform vom Foto auf das Raster der Figur übertragen. Maßstab ist
// das Gesicht. Gibt "Zeile,Spalte" -> 'H' (dunkel) oder 'h' (hell)
function haareUebertragen(d, klassen, b, h, gesichtY, gesichtX) {
  let anzahl = 0;
  for (const k of klassen) if (k === HAARE) anzahl++;
  // Zu wenig Haar: Glatze
  if (anzahl < 0.08 * gesichtY.length) return new Map();
  const oben = perzentil(gesichtY, 2), unten = perzentil(gesichtY, 98);
  const links = perzentil(gesichtX, 2), rechts = perzentil(gesichtX, 98);
  // So viele Bildpunkte entsprechen einem Kästchen
  const hoch = Math.max(8, unten - oben) / 5, breit = Math.max(6, rechts - links) / 6;
  const mitte = (links + rechts) / 2;
  const alle = [];
  for (let i = 0; i < klassen.length; i++) if (klassen[i] === HAARE) alle.push(licht(punkt(d, i)));
  const mittel = median(alle);
  let zellen = new Map();

  for (let y = -3; y < 15; y++) {
    for (let x = -2; x < 12; x++) {
      const y1 = Math.trunc(unten + (y - 8) * hoch), x1 = Math.trunc(mitte + (x - 5) * breit);
      const haare = [];
      let flaeche_ = 0;
      for (let j = Math.max(0, y1); j < Math.min(h, Math.max(0, Math.trunc(y1 + hoch) + 1)); j++) {
        for (let i = Math.max(0, x1); i < Math.min(b, Math.max(0, Math.trunc(x1 + breit) + 1)); i++) {
          flaeche_++;
          if (klassen[j * b + i] === HAARE) haare.push(licht(punkt(d, j * b + i)));
        }
      }
      if (flaeche_ && haare.length / flaeche_ >= 0.35) zellen.set(`${y},${x}`, median(haare) > mittel ? 'h' : 'H');
    }
  }
  // Auch ganz kurze Haare bedecken den Kopf oben
  for (const [y, x] of KAPPE) if (!zellen.has(`${y},${x}`)) zellen.set(`${y},${x}`, 'H');
  // Einzelne verirrte Kästchen weglassen
  zellen = new Map([...zellen].filter(([s]) => nachbarn(zellen, ...s.split(',').map(Number))));
  // Dunkler Rand wie bei den anderen Figuren
  for (const s of zellen.keys()) {
    const [y, x] = s.split(',').map(Number);
    if ([[y - 1, x], [y, x - 1], [y, x + 1]].some(([a, c]) => !zellen.has(`${a},${c}`))) zellen.set(s, 'H');
  }
  return zellen;
}

// Langes Kleid oder Rock: unten durchgehend Stoff
function istKleid(klassen, b, h, unten, f) {
  let reihen = 0, ohne = 0;
  for (let y = Math.trunc(unten + 3.3 * f); y < Math.trunc(unten + 4.6 * f) && y < h; y++) {
    let n = 0, erste = -1, letzte = -1;
    for (let x = 0; x < b; x++) {
      if (klassen[y * b + x] !== KLEIDUNG) continue;
      n++;
      if (erste < 0) erste = x;
      letzte = x;
    }
    if (n < 0.6 * f) continue;
    reihen++;
    if (n > 0.93 * (letzte - erste + 1)) ohne++;
  }
  return reihen > f * 0.6 && ohne > 0.85 * reihen;
}

// Farben und Merkmale der Person: {farben, merkmale, hinweise}
export function farbenLesen({ daten: d, klassen, b, h }) {
  const hinweise = [];
  const gesicht = klassen.map((k) => (k === GESICHT ? 1 : 0));
  const gesichtY = [], gesichtX = [], gesichtPunkte = [];
  for (let i = 0; i < gesicht.length; i++) {
    if (!gesicht[i]) continue;
    gesichtX.push(i % b);
    gesichtY.push(Math.floor(i / b));
    gesichtPunkte.push(punkt(d, i));
  }
  if (gesichtY.length < 60) {
    throw new FotoFehler('Kein Gesicht erkannt. Bitte ein Foto nehmen, auf dem man das Gesicht gut sieht.');
  }
  const oben = perzentil(gesichtY, 2), unten = perzentil(gesichtY, 98);
  // Höhe des Gesichts als Maßstab
  const f = Math.max(8, unten - oben);
  const genug = Math.max(20, f * f * 0.06);
  const innen = schrumpfen(klassen.map((k) => (k ? 1 : 0)), b, h, Math.max(2, Math.trunc(f * 0.08)));

  const sammle = (bedingung) => {
    const liste = [];
    for (let i = 0; i < klassen.length; i++) {
      if (bedingung(klassen[i], Math.floor(i / b), i)) liste.push(punkt(d, i));
    }
    return liste;
  };
  // Klasse in einem Höhenbereich (in Gesichtshöhen ab Kinn)
  const bereich = (klasse, von, bis) => sammle((k, y, i) =>
    k === klasse && innen[i] && y >= unten + von * f && y < unten + bis * f);

  const farben = {};
  // Schatten, Augen und Bart sollen die Haut nicht dunkler machen
  const hell = gesichtPunkte.map(licht);
  const u = perzentil(hell, 50), o = perzentil(hell, 92);
  farben.haut = medianFarbe(gesichtPunkte.filter((p) => licht(p) >= u && licht(p) <= o)).map(Math.trunc);

  // Sonnenbrillen teilen ein Gesicht: erst weit auseinander zählt doppelt
  const erstes = groesstePerson(gesicht, b, h);
  const rest = gesicht.map((g, i) => (g && !erstes[i] ? 1 : 0));
  if (anzahlVon(rest) > Math.max(genug, anzahlVon(erstes) * 0.4)) {
    const schwerpunkt = (maske) => {
      let sx = 0, sy = 0, n = 0;
      maske.forEach((m, i) => { if (m) { sx += i % b; sy += Math.floor(i / b); n++; } });
      return [sx / n, sy / n];
    };
    const a = schwerpunkt(erstes), z = schwerpunkt(groesstePerson(rest, b, h));
    if (Math.hypot(a[0] - z[0], a[1] - z[1]) > 1.8 * Math.sqrt(anzahlVon(erstes))) {
      hinweise.push('Mehrere Gesichter: bitte nur eine Person aufs Foto');
    }
  }

  // Haare, sonst Mütze, sonst Glatze
  const haare = sammle((k) => k === HAARE);
  const kappe = sammle((k, y) => k === SONSTIGES && y < oben + 0.2 * f);
  if (haare.length >= genug) {
    farben.haare = hauptFarbe(haare);
  } else if (kappe.length >= genug) {
    farben.haare = hauptFarbe(kappe);
    hinweise.push('Kopfbedeckung statt Haare übernommen');
  } else {
    farben.haare = mischen(farben.haut, 0.9);
    hinweise.push('Kaum Haare gefunden');
  }

  let oberteil = bereich(KLEIDUNG, 0.2, 1.8);
  if (oberteil.length < genug) oberteil = sammle((k) => k === KLEIDUNG);
  if (oberteil.length >= genug) {
    farben.oberteil = stoffFarbe(oberteil);
  } else {
    farben.oberteil = [120, 120, 130];
    hinweise.push('Oberteil nicht sichtbar: Grau genommen');
  }
  const kurzeAermel = bereich(KOERPERHAUT, 0.7, 2.2).length > 0.15 * bereich(KLEIDUNG, 0.7, 2.2).length + genug;

  const hose = bereich(KLEIDUNG, 3.1, 4.8);
  let kurzeHose = false;
  if (hose.length >= genug) {
    farben.hose = jeansAufhellen(stoffFarbe(hose));
    kurzeHose = bereich(KOERPERHAUT, 3.6, 5.5).length > Math.max(genug, hose.length * 0.4);
  } else {
    farben.hose = [50, 55, 75];
    hinweise.push('Hose nicht sichtbar: Dunkelblau genommen');
  }

  // Schuhe nur, wenn die Person ganz im Bild ist
  let fuss = 0;
  klassen.forEach((k, i) => { if (k) fuss = Math.max(fuss, Math.floor(i / b)); });
  const schuhe = sammle((k, y) => k && y > fuss - 0.25 * f);
  if (fuss < h - 3 && fuss - unten > 5 * f && schuhe.length >= 10) {
    farben.schuhe = hauptFarbe(schuhe);
  } else {
    farben.schuhe = [25, 22, 22];
    hinweise.push('Schuhe nicht sichtbar: Schwarz genommen');
  }

  const merkmale = {
    kurzeAermel, kurzeHose,
    haare: haareUebertragen(d, klassen, b, h, gesichtY, gesichtX),
    kleid: istKleid(klassen, b, h, unten, f) && !kurzeHose && abstand(farben.oberteil, farben.hose) < 90
  };
  return { farben, merkmale, hinweise };
}

// ===== Skin bauen =====

export function skinBauen(farben, merkmale, [breite, hoehe]) {
  const { haare, haut, oberteil, hose } = farben;
  const [dunkel, hellH] = helligkeit(haare) < 40 ? [haare, mischen(haare, 1, 18)] : [mischen(haare, 0.7), haare];
  const palette = {
    H: dunkel, h: hellH, S: haut, s: schatten(haut), M: haut,
    E: helligkeit(haut) > 70 ? [38, 24, 22] : [8, 4, 4],
    T: oberteil, t: schatten(oberteil), A: oberteil,
    a: merkmale.kurzeAermel ? haut : schatten(oberteil),
    P: hose, L: merkmale.kurzeHose ? haut : hose, B: farben.schuhe
  };
  // Erst ein runder kahler Kopf, darauf kommen die Haare vom Foto
  const form = new Map();
  FORM.forEach((zeile, y) => [...zeile].forEach((z, x) => {
    if (z !== '.' && z !== 'H' && z !== 'h') form.set(`${y},${x}`, z);
  }));
  for (const [y, von, bis] of [[1, 2, 9], [2, 1, 9], [3, 1, 9], [4, 1, 9], [5, 2, 8], [6, 2, 8], [7, 2, 8]]) {
    for (let x = von; x < bis; x++) if (!form.has(`${y},${x}`)) form.set(`${y},${x}`, 'S');
  }
  if (merkmale.kleid) {
    for (const y of [12, 13, 14]) for (let x = 2; x < 8; x++) form.set(`${y},${x}`, 'P');
  }
  for (const [s, z] of merkmale.haare) {
    const [y, x] = s.split(',').map(Number);
    // Augen und untere Gesichtshälfte bleiben frei
    if (!(y >= 4 && y <= 7 && x >= 3 && x <= 7)) form.set(s, z);
  }

  const skin = flaeche(breite, hoehe);
  const ctx = skin.getContext('2d');
  for (const [s, z] of form) {
    const [y, x] = s.split(',').map(Number);
    const x1 = Math.round((FORM_SPALTE + x) * breite / RASTER), x2 = Math.round((FORM_SPALTE + x + 1) * breite / RASTER);
    const y1 = Math.round((FORM_ZEILE + y) * hoehe / RASTER), y2 = Math.round((FORM_ZEILE + y + 1) * hoehe / RASTER);
    fuelle(ctx, `rgb(${palette[z]})`, x1, y1, x2 - x1, y2 - y1);
  }
  return skin;
}
