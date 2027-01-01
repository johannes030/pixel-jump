// Turm-Duell: aus einem Code wird immer derselbe Turm. Gemerkt werden je Code
// die besten Läufe, der eigene Geist und die Geister der Freunde
// (turm_daten.py). Geist-Dateien sind fremd und werden vollständig geprüft.
// Seit VERSION 2 (weiter fahrende Plattformen, Parcours in der Mitte) sind die
// Türme andere als in der .exe: alte Läufe und Geister zählen nicht mehr.

import { v } from '../kern/variabel.js';
import { speicher } from '../kern/speicher.js';
import { sha256, sha256Hex } from '../kern/sha256.js';
import { TurmZufall } from '../kern/zufall.js';

const DATEI = 'turm', NAME_DATEI = 'name', AUS_DATEI = 'geister_aus';
// So hieß man, bevor man sich einen Namen gegeben hat
const OHNE_NAME = ['Ich', 'Me'];
export const ENDUNG = '.pjgeist';
// Erhöhen, wenn sich die Erzeugung in plattform.js oder turm_lauf.js ändert
export const VERSION = 2;
export const MAX_CODE = 20, MAX_NAME = 12, MAX_PUNKTE = 30000, MAX_GEIST_DATEI = 1500000;
export const PLAETZE = 6, ZIEL = 100, MAX_GEISTER = 5, MAX_CODES = 30;
const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789-';

// Kennung der Welt: Läufe und Geister gelten nur für denselben Turm
const WELT_NAMEN = Object.keys(v).filter((n) => /^(plattform_|anteile_|challenge_|verzweigung_|sprung_|meilensteine|schwierigkeit_|gras_|eis_|schnee|bewegung|weite_zufall|rand_finger)/.test(n)).sort();

// Geänderte Werte (Entwicklermodus) geben eine andere Welt
export function welt() {
  return sha256Hex(VERSION + JSON.stringify(WELT_NAMEN.map((n) => v[n]))).slice(0, 12);
}

// Gibt es zu diesem Code Läufe aus einem früheren Turm?
export function veraltet(code) {
  const eintrag = alle()[code];
  return !!eintrag && !v.entwickler && eintrag.welt !== welt();
}

export const code_sauber = (text) =>
  [...String(text).toUpperCase()].filter((z) => ZEICHEN.includes(z)).join('').slice(0, MAX_CODE);

export const name_sauber = (text) =>
  [...String(text)].filter((z) => !/\p{C}/u.test(z) && z.codePointAt(0) < 0x2000)
    .join('').trim().slice(0, MAX_NAME);

export const lade_name = () => name_sauber(speicher.lese(NAME_DATEI, {}).name ?? '');
export const speichere_name = (name) => speicher.schreibe(NAME_DATEI, { name: name_sauber(name) });

export function geister_aus() {
  const liste = speicher.lese(AUS_DATEI, []);
  return new Set(Array.isArray(liste) ? liste.map(String) : []);
}

export function schalte_geist(name) {
  const aus = geister_aus();
  const n = name.toLowerCase();
  if (!aus.delete(n)) aus.add(n);
  speicher.schreibe(AUS_DATEI, [...aus].sort());
}

export const ist_zeit = (code) => String(code).startsWith('ZEIT');

export function neuer_code(zeit = false) {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
  return (zeit ? 'ZEIT' : 'TURM') + String(n).padStart(4, '0');
}

function vergleiche(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

// Kleiner ist besser. Zeit-Codes: erst wer im Ziel ist, dann die Zeit
export function rang(code, lauf) {
  if (ist_zeit(code) && lauf.meter >= ZIEL) return [0, lauf.zeit, 0];
  return [1, -lauf.meter, -lauf.punkte];
}

export const besser = (code, a, b) => vergleiche(rang(code, a), rang(code, b));

// Von jedem Spieler nur der beste Lauf, die besten zuerst
export function beste_je_spieler(code, laeufe) {
  const beste = new Map();
  for (const lauf of [...laeufe].sort((a, b) => besser(code, a, b))) {
    const n = lauf.name.toLowerCase();
    if (!beste.has(n)) beste.set(n, lauf);
  }
  return [...beste.values()];
}

export const rangliste = (code, daten) =>
  beste_je_spieler(code, daten.liste.concat(daten.fremde)).slice(0, PLAETZE);

export function wert_text(code, meter, zeit) {
  return ist_zeit(code) && meter >= ZIEL ? `${(zeit / 1000).toFixed(2)} s` : `${meter} m`;
}

const alle = () => {
  const daten = speicher.lese(DATEI, {});
  return daten && typeof daten === 'object' ? daten : {};
};

// Der Code des letzten Laufs, sonst ein neuer
export function letzter_code() {
  const codes = Object.keys(alle()).filter((c) => c && c === code_sauber(c));
  return codes.length ? codes[codes.length - 1] : neuer_code();
}

// Der Zufall eines Turms, genau wie random.Random(seed(code)) in Python
export function turm_zufall(code) {
  const s = new DataView(sha256(code).buffer);
  return new TurmZufall([s.getUint32(4), s.getUint32(0)]);
}

function ablegen(code, eintrag) {
  const daten = alle();
  delete daten[code];
  daten[code] = { ...eintrag, welt: welt() };
  // Die ältesten Codes verlieren ihre Geister; bei vollem Speicher mehr
  let schluessel = Object.keys(daten);
  for (const alt of schluessel.slice(0, -MAX_CODES)) delete daten[alt];
  schluessel = Object.keys(daten);
  while (!speicher.schreibe(DATEI, daten) && schluessel.length > 1) delete daten[schluessel.shift()];
}

// Ein geprüfter Lauf oder null: {name, meter, punkte, zeit, weg}
export function pruefe_lauf(lauf) {
  try {
    const weg = lauf.weg;
    if (!Array.isArray(weg) || !(weg.length > 0 && weg.length <= MAX_PUNKTE)) return null;
    const sauber = weg.map(([a, b, c]) => {
      const p = [a, b, c].map((w) => Math.trunc(Number(w)));
      const [zeit, x, y] = p;
      if (!(zeit >= 0 && zeit < 1e8 && x > -500 && x < 5000 && Math.abs(y) < 1e8)) throw new Error('Punkt');
      return p;
    });
    const meter = Math.trunc(Number(lauf.meter)), punkte = Math.trunc(Number(lauf.punkte));
    if (!(meter >= 0 && meter < 1e6 && punkte >= 0 && punkte < 1e9)) return null;
    return { name: name_sauber(lauf.name), meter, punkte, zeit: sauber[sauber.length - 1][0], weg: sauber };
  } catch {
    return null;
  }
}

// {liste, geist, fremde} zu einem Code
export function lade(code) {
  const eintrag = alle()[code];
  if (!eintrag || eintrag.welt !== welt()) return { liste: [], geist: null, fremde: [] };
  const liste = (eintrag.liste ?? []).map((p) => ({
    name: name_sauber(p.name), meter: Math.trunc(p.meter) || 0,
    punkte: Math.trunc(p.punkte) || 0, zeit: Math.trunc(p.zeit) || 0
  }));
  const geist = eintrag.geist ? pruefe_lauf(eintrag.geist) : null;
  const name = lade_name();
  if (name) {
    for (const lauf of geist ? liste.concat(geist) : liste) {
      if (OHNE_NAME.includes(lauf.name)) lauf.name = name;
    }
  }
  return {
    liste: beste_je_spieler(code, liste).slice(0, PLAETZE),
    geist,
    fremde: (eintrag.fremde ?? []).map(pruefe_lauf).filter(Boolean).slice(0, MAX_GEISTER)
  };
}

// Einen beendeten Lauf eintragen. Gibt den Platz zurück (1 = bester) oder 0
export function melde(code, name, meter, punkte, weg) {
  const eintrag = lade(code);
  const neu = {
    name: name_sauber(name), meter, punkte,
    zeit: weg.length ? weg[weg.length - 1][0] : 0
  };
  eintrag.liste = beste_je_spieler(code, eintrag.liste.concat(neu)).slice(0, PLAETZE);
  const platz = eintrag.liste.indexOf(neu) + 1;
  if (weg.length && (!eintrag.geist || besser(code, neu, eintrag.geist) < 0)) {
    eintrag.geist = { ...neu, weg: weg.slice(0, MAX_PUNKTE) };
  }
  ablegen(code, eintrag);
  return platz;
}

// Den Stand eines anderen Geräts zu einem Code dazunehmen (abgleich_daten.js)
export function mische(code, fremd) {
  if (!code || code !== code_sauber(code)) return;
  const eintrag = lade(code);
  const laeufe = (Array.isArray(fremd.liste) ? fremd.liste : []).slice(0, PLAETZE).map((p) => ({
    name: name_sauber(p?.name ?? ''), meter: Math.trunc(p?.meter) || 0,
    punkte: Math.trunc(p?.punkte) || 0, zeit: Math.trunc(p?.zeit) || 0
  }));
  eintrag.liste = beste_je_spieler(code, eintrag.liste.concat(laeufe)).slice(0, PLAETZE);
  const geist = fremd.geist ? pruefe_lauf(fremd.geist) : null;
  if (geist && (!eintrag.geist || besser(code, geist, eintrag.geist) < 0)) eintrag.geist = geist;
  for (const g of (Array.isArray(fremd.fremde) ? fremd.fremde : []).map(pruefe_lauf).filter(Boolean)) {
    if (!eintrag.fremde.some((h) => h.name === g.name)) eintrag.fremde.push(g);
  }
  eintrag.fremde = eintrag.fremde.slice(-MAX_GEISTER);
  ablegen(code, eintrag);
}

// Inhalt der Geist-Datei für Freunde, oder null ohne eigenen Lauf
export function exportiere(code) {
  const geist = lade(code).geist;
  return geist && JSON.stringify({ ...geist, pixeljump_geist: 1, code, welt: welt() });
}

// Die Datei eines Freundes übernehmen: [code, null] oder [null, Meldung]
export function importiere(text) {
  const ungueltig = [null, 'Das ist keine gültige Geist-Datei.'];
  if (text.length > MAX_GEIST_DATEI) return [null, 'Diese Datei ist zu groß.'];
  let daten, code, fremd;
  try {
    daten = JSON.parse(text);
    code = code_sauber(daten.code);
    fremd = pruefe_lauf(daten);
  } catch {
    return ungueltig;
  }
  if (daten.pixeljump_geist !== 1 || !code || !fremd) return ungueltig;
  if (daten.welt !== welt()) return [null, 'Der Geist stammt aus einer anderen Spielversion.'];
  const eintrag = lade(code);
  // Ein neuer Geist mit demselben Namen ersetzt den alten
  eintrag.fremde = eintrag.fremde.filter((g) => g.name !== fremd.name).concat(fremd).slice(-MAX_GEISTER);
  ablegen(code, eintrag);
  return [code, null];
}
