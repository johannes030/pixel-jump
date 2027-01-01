// Spielstand für ein anderes Gerät einpacken und den fremden dazumischen.
// Gemischt wird nur "dazu": Nichts wird gelöscht oder schlechter. Alles
// Empfangene ist fremd und wird geprüft. Einstellungen, Tasten und die gerade
// getragene Figur bleiben je Gerät.

import { speicher } from '../kern/speicher.js';
import * as skins from '../kern/skins.js';
import { bestwert, speichern } from '../spiel/spielerdaten.js';
import * as level_daten from '../spiel/level_daten.js';
import * as turm_daten from '../spiel/turm_daten.js';
import * as level_geister from '../spiel/level_geister.js';
import { daten_laden, daten_speichern } from '../zwei/daten.js';
import * as namen from './skin_namen.js';

const MAX_BILD = 1500000, MAX_WEG = 20000;

const objekt = (w) => (w && typeof w === 'object' && !Array.isArray(w) ? w : {});
const liste = (w) => (Array.isArray(w) ? w : []);
const paare = (w) => Object.entries(objekt(w)).filter(([k]) => k !== '__proto__');
const texte = (w) => liste(w).filter((x) => typeof x === 'string' && x.length < 200);
const vereint = (a, b) => [...new Set([...a, ...b])];
const zahl = (w) => (Number.isFinite(Number(w)) && Number(w) > 0 ? Number(w) : 0);

const lese = (name, sonst = {}) => speicher.lese(name, sonst) ?? sonst;

export function packe() {
  const turm = {};
  for (const code of Object.keys(objekt(lese('turm')))) turm[code] = turm_daten.lade(code);
  return {
    pixeljump_abgleich: 1,
    welt: turm_daten.welt(),
    spieler: bestwert,
    skins: lese('skins_eigene'),
    eigene_skins: lese('eigene_skins', []),
    code_skins: lese('code_skins'),
    skin_quellen: lese('skin_quellen'),
    geheim_sprueche: lese('geheim_sprueche'),
    level: lese('level_eigene'),
    bestzeiten: lese('bestzeiten'),
    geister: lese('geister'),
    freunde: level_geister.fremde(),
    turm,
    turm_name: turm_daten.lade_name(),
    belohnungen: lese('belohnungen'),
    zweispieler: daten_laden(),
    emotes: lese('emotes_wahl', null),
    anleitungen: lese('anleitungen', [])
  };
}

// Skins dazulegen. Gibt Map fremder Name -> Name hier und die Anzahl neuer
async function mische_skins(daten) {
  const ziele = new Map();
  let neu = 0;
  for (const [datei, url] of paare(daten.skins)) {
    if (typeof url !== 'string' || url.length > MAX_BILD ||
        !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) continue;
    // Dasselbe Bild gibt es schon (auch unter anderem Namen)
    const schon = Object.entries(lese('skins_eigene')).find(([, u]) => u === url)?.[0];
    if (schon) { ziele.set(datei, schon); continue; }
    const ziel = namen.neue_datei(namen.name_von(datei));
    try {
      await skins.speichere(ziel, url);
    } catch { continue; }
    ziele.set(datei, ziel);
    neu++;
  }

  const eigene = texte(lese('eigene_skins', []));
  speicher.schreibe('eigene_skins',
    vereint(eigene, texte(daten.eigene_skins).filter((d) => ziele.has(d)).map((d) => ziele.get(d))));
  for (const name of ['code_skins', 'skin_quellen', 'geheim_sprueche']) {
    const hier = objekt(lese(name));
    for (const [datei, wert] of paare(daten[name])) {
      const ziel = ziele.get(datei) ?? (skins.MITGELIEFERT.includes(datei) ? datei : null);
      if (ziel && typeof wert === 'string' && wert.length < 200 && !Object.hasOwn(hier, ziel)) hier[ziel] = wert;
    }
    speicher.schreibe(name, hier);
  }
  return { ziele, neu };
}

// Eigene Level dazulegen. Gibt Map fremde id -> id hier und die Anzahl neuer
function mische_level(daten) {
  const ids = new Map();
  let neu = 0;
  const bau = (level) => JSON.stringify(level.plattformen);
  for (const [id, roh] of paare(daten.level)) {
    const level = level_daten.laden(roh);
    if (!level) continue;
    const gleich = level_daten.eigene().find((e) => e.level && bau(e.level) === bau(level));
    if (gleich) { ids.set(id, gleich.id); continue; }
    const [hier] = level_daten.importieren(JSON.stringify(level));
    if (hier) { ids.set(id, hier); neu++; }
  }
  return { ids, neu };
}

const weg_gut = (weg) => Array.isArray(weg) && weg.length <= MAX_WEG &&
  weg.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));

// Bestzeiten und eigene Geister: die schnellere gewinnt
function mische_zeiten(name, fremd, ids, mit_weg) {
  const hier = objekt(lese(name));
  let neu = 0;
  for (const [schluessel, e] of paare(fremd)) {
    const [id, mitte] = schluessel.split('|');
    const ziel = (ids.get(id) ?? id) + (mitte === 'mitte' ? '|mitte' : '');
    if (!e || !Number.isFinite(e.zeit) || e.zeit < 0 || typeof e.level !== 'string' ||
        !/^[0-9a-f]{32}$/.test(e.level) || (mit_weg && !weg_gut(e.weg))) continue;
    const alt = Object.hasOwn(hier, ziel) ? hier[ziel] : null;
    // Anderer Aufbau: das Level wurde geändert, dann bleibt das eigene
    if (alt && (alt.level !== e.level || alt.zeit <= e.zeit)) continue;
    hier[ziel] = mit_weg ? { zeit: e.zeit, level: e.level, weg: e.weg } : { zeit: e.zeit, level: e.level };
    neu++;
  }
  speicher.schreibe(name, hier);
  return neu;
}

// Mischt den fremden Stand dazu. Gibt zurück, was neu war, oder null
export async function mische(daten) {
  if (daten?.pixeljump_abgleich !== 1) return null;

  const { ziele, neu: neue_skins } = await mische_skins(daten);
  const { ids, neu: neue_level } = mische_level(daten);
  const zeiten = mische_zeiten('bestzeiten', daten.bestzeiten, ids, false);
  mische_zeiten('geister', daten.geister, ids, true);
  level_geister.uebernimm(liste(daten.freunde));
  if (daten.welt === turm_daten.welt()) {
    for (const [code, eintrag] of paare(daten.turm)) turm_daten.mische(code, objekt(eintrag));
  }
  if (!turm_daten.lade_name() && typeof daten.turm_name === 'string') turm_daten.speichere_name(daten.turm_name);

  const s = objekt(daten.spieler);
  const rekord = zahl(s.punkte) > bestwert.punkte || zahl(s.hoehe) > bestwert.hoehe;
  bestwert.punkte = Math.max(bestwert.punkte, Math.trunc(zahl(s.punkte)));
  bestwert.hoehe = Math.max(bestwert.hoehe, zahl(s.hoehe));
  bestwert.skins = vereint(bestwert.skins, texte(s.skins)
    .map((d) => ziele.get(d) ?? (skins.MITGELIEFERT.includes(d) ? d : null)).filter(Boolean));
  if (s.tutorial) bestwert.tutorial = true;
  speichern();

  const b = objekt(lese('belohnungen')), fremd_b = objekt(daten.belohnungen);
  speicher.schreibe('belohnungen', {
    level: vereint(texte(b.level), texte(fremd_b.level)),
    dinge: vereint(texte(b.dinge), texte(fremd_b.dinge))
  });

  const zwei = daten_laden(), fremd_z = objekt(daten.zweispieler);
  for (const [name, wert] of paare(fremd_z.rekorde)) {
    const w = Math.trunc(zahl(wert)), alt = zwei.rekorde[name] ?? 0;
    // "tor_..." sind Zeiten: kürzer ist besser
    if (w && (!alt || (name.startsWith('tor_') ? w < alt : w > alt))) zwei.rekorde[name] = w;
  }
  zwei.namen = zwei.namen.map((n, i) => n || String(liste(fremd_z.namen)[i] ?? ''));
  daten_speichern(zwei);

  if (!lese('emotes_wahl', null) && Array.isArray(daten.emotes)) speicher.schreibe('emotes_wahl', texte(daten.emotes));
  speicher.schreibe('anleitungen', vereint(texte(lese('anleitungen', [])), texte(daten.anleitungen)));

  return { skins: neue_skins, level: neue_level, zeiten, rekord };
}
