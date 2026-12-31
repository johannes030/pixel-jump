// Töne und Musik, im Code berechnet wie in effekte.py (keine Dateien).
// Gespielt mit WebAudio: die Musik ist ein fertiger Puffer in Endlosschleife
// und kann darum nicht stottern. Ton geht erst nach der ersten Berührung.

import { v } from './variabel.js';
import { TurmZufall } from './zufall.js';

export const RATE = 22050;

// ===== Bausteine: alle liefern Listen von Werten zwischen -1 und 1 =====

const sin = Math.sin, PI2 = 2 * Math.PI;

export function ton(noten, dauer = 0.08, lautstaerke = 0.25) {
  const werte = [];
  for (const [von, bis] of noten) {
    const anzahl = Math.floor(RATE * dauer);
    let phase = 0;
    for (let i = 0; i < anzahl; i++) {
      const anteil = i / anzahl;
      phase += (von + (bis - von) * anteil) / RATE;
      werte.push((sin(PI2 * phase) > 0 ? 1 : -1) * lautstaerke * (1 - anteil));
    }
  }
  return werte;
}

export const huelle = (i, anzahl, an = 0.1, aus = 0.4) =>
  Math.min(1, i / (anzahl * an), (anzahl - i) / (anzahl * aus));

export function rauschen(dauer, weichVon, weichBis, staerke, welle = 0, an = 0.3) {
  const zufall = new TurmZufall([7]);
  const anzahl = Math.floor(RATE * dauer);
  let wert = 0;
  const werte = [];
  for (let i = 0; i < anzahl; i++) {
    const weich = weichVon + (weichBis - weichVon) * i / anzahl;
    wert += (zufall.uniform(-1, 1) - wert) * weich;
    let laut = staerke * huelle(i, anzahl, an);
    if (welle) laut *= 0.65 + 0.35 * sin(PI2 * welle * i / RATE);
    werte.push(wert * laut / Math.sqrt(weich));
  }
  return werte;
}

export function pfeife(von, bis, dauer, staerke, zittern = 0, tiefe = 0) {
  const anzahl = Math.floor(RATE * dauer);
  let phase = 0;
  const werte = [];
  for (let i = 0; i < anzahl; i++) {
    let f = von + (bis - von) * i / anzahl;
    f *= 1 + tiefe * sin(PI2 * zittern * i / RATE);
    phase += f / RATE;
    werte.push(sin(PI2 * phase) * staerke * huelle(i, anzahl));
  }
  return werte;
}

export function glocke(f, dauer, staerke = 0.25) {
  const anzahl = Math.floor(RATE * dauer);
  const werte = [];
  for (let i = 0; i < anzahl; i++) {
    werte.push((sin(PI2 * f * i / RATE) + 0.4 * sin(PI2 * f * 2.76 * i / RATE)) *
      staerke * (1 - i / anzahl) ** 3);
  }
  return werte;
}

// Mehrere Klänge übereinander: [[Startzeit in Sekunden, werte], ...]
export function mischen(...teile) {
  const laenge = Math.max(...teile.map(([s, w]) => Math.floor(RATE * s) + w.length));
  const summe = new Array(laenge).fill(0);
  for (const [start, werte] of teile) {
    const versatz = Math.floor(RATE * start);
    werte.forEach((w, i) => { summe[versatz + i] += w; });
  }
  return summe;
}

function konfettiKnall() {
  const zufall = new TurmZufall([1]);
  const anzahl = Math.floor(RATE * 0.18);
  const werte = [];
  for (let i = 0; i < anzahl; i++) {
    werte.push(zufall.uniform(-0.5, 0.5) * (1 - i / anzahl) ** 3);
  }
  const rest = new Array(Math.floor(RATE * 0.6)).fill(0);
  for (let n = 0; n < 45; n++) {
    const start = Math.floor(zufall.random() ** 1.5 * (rest.length - 300));
    const hoehe = zufall.uniform(1500, 4000);
    const staerke = 0.22 * (1 - start / rest.length);
    for (let i = 0; i < 220; i++) {
      rest[start + i] += sin(PI2 * hoehe * i / RATE) * staerke * (1 - i / 220);
    }
  }
  return werte.concat(rest);
}

function fanfare() {
  const noten = [
    [[392, 523], 0.11], [[392, 523], 0.11], [[392, 523], 0.11],
    [[523, 659, 784], 0.33], [[466, 587, 698], 0.16],
    [[523, 659, 784, 1047], 0.75]
  ];
  const werte = [];
  for (const [akkord, dauer] of noten) {
    const anzahl = Math.floor(RATE * dauer);
    for (let i = 0; i < anzahl; i++) {
      const zeit = i / RATE;
      let wert = 0;
      for (const f of akkord) {
        for (let teil = 1; teil <= 3; teil++) wert += sin(PI2 * f * teil * zeit) / teil;
      }
      let h = Math.min(1, i / (RATE * 0.012));
      h *= Math.min(1, (anzahl - i) / (anzahl * 0.3));
      werte.push(wert / akkord.length * 0.22 * h);
    }
  }
  return werte;
}

function hintergrundMusik() {
  const schritt = Math.floor(RATE * 0.2);
  const zufall = new TurmZufall([2]);
  const bass = [0, -4, 3, -2, 0, -4, 3, -2];
  const _ = null;
  const melodie = [
    [24, _, 27, 31, _, 27, 24, _], [20, _, 24, 27, _, 24, 20, _],
    [27, _, 31, 34, _, 31, 27, _], [22, _, 26, 29, _, 26, 22, 26],
    [36, 31, 27, 31, 36, _, 34, 31], [32, 27, 24, 27, 32, _, 31, 27],
    [34, 31, 27, 31, 34, _, 36, 34], [34, 31, 29, 26, 27, 26, 22, 23]
  ];
  const werte = [];
  for (let takt = 0; takt < 8; takt++) {
    for (let i = 0; i < 8; i++) {
      const fBass = 110 * 2 ** ((bass[takt] + (i % 2 ? 12 : 0)) / 12);
      const note = melodie[takt][i];
      const fMel = note === null ? null : 110 * 2 ** (note / 12);
      for (let n = 0; n < schritt; n++) {
        const anteil = n / schritt;
        let wert = (n * fBass / RATE) % 1 < 0.5 ? 0.09 : -0.09;
        wert *= 1 - anteil * 0.6;
        if (fMel !== null) {
          const hoch = (n * fMel / RATE) % 1 < 0.25;
          wert += (hoch ? 0.07 : -0.03) * (1 - anteil);
        }
        if (i % 2 === 0 && anteil < 0.3) {
          const fKick = 130 - 250 * anteil;
          wert += 0.18 * sin(PI2 * fKick * n / RATE) * (1 - anteil / 0.3);
        } else if (i % 2 === 1 && anteil < 0.12) {
          wert += zufall.uniform(-0.06, 0.06);
        }
        werte.push(wert);
      }
    }
  }
  return werte;
}

const BAUPLAENE = {
  sprung: () => ton([[150, 900]], 0.25, 0.1),
  landung: () => ton([[160, 90]], 0.06, 0.15),
  start: () => ton([[440, 440], [660, 660], [880, 880]]),
  geschafft: konfettiKnall,
  verpasst: () => ton([[300, 300], [220, 220]], 0.15),
  meilenstein: fanfare,
  rekord: () => ton([[659, 659], [880, 880], [1318, 1318]], 0.12),
  ende: () => ton([[400, 250], [250, 100], [100, 50]], 0.18),
  wind: () => mischen([0, rauschen(3, 0.03, 0.06, 0.2, 1.3)], [0, pfeife(600, 750, 3, 0.07, 1.1, 0.12)]),
  schnee: () => mischen([0, pfeife(900, 300, 1.4, 0.22, 9, 0.08)], [0, rauschen(1.4, 0.1, 0.02, 0.18)]),
  rutschen: () => rauschen(0.5, 0.6, 0.25, 0.14, 0, 0.05),
  ballon_kommt: () => ton([[392, 392], [523, 523], [392, 392], [659, 659]], 0.13, 0.15),
  einsteigen: () => mischen(...[523, 659, 784, 1047, 1319, 1568].map((f, i) => [i * 0.07, glocke(f, 0.6, 0.18)])),
  absetzen: () => mischen([0, pfeife(900, 350, 0.45, 0.25)], [0.4, pfeife(160, 80, 0.18, 0.45)]),
  karte: () => rauschen(0.09, 0.3, 0.8, 0.2, 0, 0.2)
};

// ===== Abspielen =====

const roh = new Map();      // Name -> Float32Array
const puffer = new Map();   // Name -> AudioBuffer
let ac = null;
let musikGain = null, effektGain = null, musikQuelle = null;
let musikGewuenscht = false;
let pausiert = false;

function puffern(name) {
  let p = puffer.get(name);
  if (!p && roh.has(name)) {
    const werte = roh.get(name);
    p = ac.createBuffer(1, werte.length, RATE);
    p.getChannelData(0).set(werte);
    puffer.set(name, p);
  }
  return p;
}

function spieleMusik() {
  if (!ac || musikQuelle || !musikGewuenscht) return;
  musikQuelle = ac.createBufferSource();
  musikQuelle.buffer = puffern('musik');
  musikQuelle.loop = true;
  musikQuelle.connect(musikGain);
  musikQuelle.start();
}

function laufzustand() {
  if (!ac) return;
  if (pausiert || document.hidden) ac.suspend().catch(() => {});
  else if (ac.state !== 'running') ac.resume().catch(() => {});
}

export const klang = {
  // Beim Gastgeber übers Netz: Liste, in die alle Töne geschrieben werden
  mithoeren: null,

  // Alle Töne ausrechnen (einmal beim Laden)
  vorbereiten() {
    for (const [name, bau] of Object.entries(BAUPLAENE)) {
      roh.set(name, Float32Array.from(bau(), (w) => Math.max(-1, Math.min(1, w))));
    }
    roh.set('musik', Float32Array.from(hintergrundMusik()));
    document.addEventListener('visibilitychange', laufzustand);
  },

  // Eigene Töne eines Moduls (Werte aus den Bausteinen oben)
  registriere(name, werte) {
    roh.set(name, Float32Array.from(werte, (w) => Math.max(-1, Math.min(1, w))));
    puffer.delete(name);
  },

  // Aus der ersten Berührung oder Taste heraus aufrufen
  entsperren() {
    if (!ac) {
      const Art = window.AudioContext || window.webkitAudioContext;
      if (!Art) return;
      try { ac = new Art(); } catch { return; }
      musikGain = ac.createGain();
      effektGain = ac.createGain();
      musikGain.connect(ac.destination);
      effektGain.connect(ac.destination);
      this.einstellen();
      spieleMusik();
    }
    laufzustand();
  },

  // Lautstärken aus den Einstellungen übernehmen
  einstellen() {
    if (!ac) return;
    musikGain.gain.value = v.ton_an ? v.musik_lautstaerke / 100 : 0;
    effektGain.gain.value = v.ton_an ? v.effekt_lautstaerke / 100 : 0;
  },

  spiele(name) {
    this.mithoeren?.push(name);
    if (!ac || ac.state !== 'running' || !v.ton_an) return;
    const p = puffern(name);
    if (!p) return;
    const quelle = ac.createBufferSource();
    quelle.buffer = p;
    quelle.connect(effektGain);
    quelle.start();
  },

  // Musik von vorn
  musikStart() {
    this.musikStopp();
    musikGewuenscht = true;
    spieleMusik();
  },

  musikStopp() {
    musikGewuenscht = false;
    if (musikQuelle) {
      musikQuelle.stop();
      musikQuelle.disconnect();
      musikQuelle = null;
    }
  },

  pause(an) {
    pausiert = an;
    laufzustand();
  }
};
