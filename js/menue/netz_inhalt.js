// Holt Inhalte aus dem öffentlichen GitHub-Repository (nur lesen, ohne Konto),
// wie online_level.py. Alles ist fremd: nur https, nur erwartete Adressen,
// begrenzte Größe. Klappt das nicht, gilt der mitgelieferte Ordner inhalt/.

import { adresse } from '../kern/assets.js';
import { speicher } from '../kern/speicher.js';
import * as code_liste from './code_liste.js';
import { name_von, datei_fuer } from './skin_namen.js';

const REPO = 'johannes030/pixel-jump';
export const ROH = `https://raw.githubusercontent.com/${REPO}/main/`;
const HOSTS = { 'api.github.com': `/repos/${REPO}/`, 'raw.githubusercontent.com': `/${REPO}/` };
export const MAX_LEVEL_DATEI = 200000, MAX_SKIN = 500000, MAX_KANTE = 2048;
const MAX_LISTE = 2000000, MAX_ANZAHL = 40, GUELTIG = 600000, NACH_FEHLER = 60000;

export function erlaubte_adresse(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && Object.hasOwn(HOSTS, u.host) &&
      !u.username && u.pathname.startsWith(HOSTS[u.host]);
  } catch {
    return false;
  }
}

async function lese_begrenzt(antwort, grenze) {
  const leser = antwort.body.getReader();
  const teile = [];
  let menge = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    menge += value.length;
    if (menge > grenze) {
      leser.cancel();
      throw new Error('zu groß');
    }
    teile.push(value);
  }
  const alles = new Uint8Array(menge);
  let stelle = 0;
  for (const teil of teile) {
    alles.set(teil, stelle);
    stelle += teil.length;
  }
  return alles;
}

class HttpFehler extends Error {
  constructor(antwort) {
    super(`HTTP ${antwort.status}`);
    this.status = antwort.status;
    this.gebremst = antwort.status === 429 ||
      (antwort.status === 403 && antwort.headers.get('X-RateLimit-Remaining') === '0');
  }
}

export async function hole(url, grenze) {
  if (!erlaubte_adresse(url)) throw new Error('fremde Adresse');
  const antwort = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    signal: AbortSignal.timeout(8000)
  });
  if (!antwort.ok) throw new HttpFehler(antwort);
  return lese_begrenzt(antwort, grenze);
}

export async function hole_lokal(pfad, grenze) {
  const antwort = await fetch(adresse(pfad), { cache: 'no-cache' });
  if (!antwort.ok) throw new Error('fehlt');
  return lese_begrenzt(antwort, grenze);
}

const text = (bytes) => new TextDecoder('utf-8').decode(bytes);

const merker = new Map();

// {dateien: [{name, kennung, bytes}], fehler: [Text, Wert] | null}
export async function hole_ordner(ordner, endung, grenze) {
  const alt = merker.get(ordner);
  if (alt && performance.now() < alt.bis) return alt.wert;

  let wert, gueltig = GUELTIG;
  try {
    const eintraege = JSON.parse(text(await hole(
      `https://api.github.com/repos/${REPO}/contents/${ordner}`, MAX_LISTE)));
    const passend = eintraege.filter((e) => e.type === 'file' &&
      String(e.name).toLowerCase().endsWith(endung) && Number.isInteger(e.size) && e.size <= grenze)
      .slice(0, MAX_ANZAHL);
    const dateien = [];
    let verpasst = 0;
    for (const e of passend) {
      try {
        dateien.push({ name: String(e.name), kennung: String(e.sha), bytes: await hole(e.download_url, grenze) });
      } catch {
        if (++verpasst >= 3) break;
      }
    }
    wert = { dateien, fehler: verpasst ? ['Nicht alles konnte geladen werden.', ''] : null };
    if (verpasst) gueltig = NACH_FEHLER;
  } catch (fehler) {
    gueltig = NACH_FEHLER;
    let meldung = ['Keine Verbindung zu GitHub. Mitgelieferte Auswahl.', ''];
    if (fehler.status === 404) meldung = null;
    else if (fehler.gebremst) meldung = ['Zu viele Anfragen an GitHub. Mitgelieferte Auswahl.', ''];
    else if (fehler.status) meldung = ['GitHub meldet einen Fehler ({}).', fehler.status];
    wert = { dateien: await lokale(ordner, grenze), fehler: meldung };
  }
  merker.set(ordner, { wert, bis: performance.now() + gueltig });
  return wert;
}

async function lokale(ordner, grenze) {
  try {
    const namen = JSON.parse(text(await hole_lokal(`inhalt/${ordner}/liste.json`, MAX_LISTE)));
    const dateien = [];
    for (const name of namen.slice(0, MAX_ANZAHL)) {
      if (typeof name !== 'string' || name.includes('/') || name.includes('\\')) continue;
      try {
        const bytes = await hole_lokal(`inhalt/${ordner}/${encodeURIComponent(name)}`, grenze);
        dateien.push({ name, kennung: `lokal:${name}`, bytes });
      } catch { /* fehlt */ }
    }
    return dateien;
  } catch {
    return [];
  }
}

export const vergiss = (ordner) => merker.delete(ordner);

// Nur PNG mit vernünftiger Größe, gelesen aus dem Dateikopf
export function ist_skin(b) {
  if (b.length < 24 || b.length > MAX_SKIN) return false;
  if (![137, 80, 78, 71, 13, 10, 26, 10].every((w, i) => b[i] === w)) return false;
  const sicht = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const breite = sicht.getUint32(16), hoehe = sicht.getUint32(20);
  return breite >= 8 && breite <= MAX_KANTE && hoehe >= 8 && hoehe <= MAX_KANTE;
}

export function als_url(bytes) {
  let roh = '';
  for (let i = 0; i < bytes.length; i += 32768) roh += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return 'data:image/png;base64,' + btoa(roh);
}

// Nur mitgelieferte und saubere Namen "Spieler_<Name>.png"
export const ist_skin_name = (datei) => datei_fuer(name_von(datei)) === datei;

export const skin_url = (datei) => ROH + 'community_skins/' + encodeURIComponent(datei);

export const MAX_SPRUCH = 60;
const MAX_SPRUECHE_DATEI = 20000;

// {"Spieler_X.png": "Spruch"}: nur saubere Namen und kurze Texte
export function lese_sprueche(inhalt) {
  const daten = JSON.parse(inhalt.replace(/^\uFEFF/, ''));
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) throw new Error('keine Liste');
  return Object.fromEntries(Object.entries(daten)
    .filter(([datei, spruch]) => ist_skin_name(datei) && typeof spruch === 'string')
    .map(([datei, spruch]) => [datei, [...spruch.replace(/\p{C}/gu, ' ').trim()].slice(0, MAX_SPRUCH).join('')])
    .filter(([, spruch]) => spruch));
}

// Die frischen Sprüche, sonst die gemerkten, sonst die mitgelieferten
export async function hole_sprueche() {
  const gemerkt = () => speicher.lese('online_sprueche', null);
  for (const quelle of [
    async () => lese_sprueche(text(await hole(ROH + 'community_skins/sprueche.json', MAX_SPRUECHE_DATEI))),
    gemerkt,
    async () => lese_sprueche(text(await hole_lokal('inhalt/community_skins/sprueche.json', MAX_SPRUECHE_DATEI)))
  ]) {
    try {
      const sprueche = await quelle();
      if (sprueche) {
        speicher.schreibe('online_sprueche', sprueche);
        return sprueche;
      }
    } catch { /* fehlt: nächste */ }
  }
  return {};
}

// Die frische Code-Liste, sonst die gemerkte, sonst die mitgelieferte.
// {liste | null, online}
export async function hole_code_liste() {
  try {
    const inhalt = text(await hole(ROH + 'community_codes/codes.json', code_liste.MAX_GROESSE));
    const liste = code_liste.lese(inhalt);
    speicher.schreibe('online_codes', inhalt);
    return { liste, online: true };
  } catch (fehler) {
    // Keine Datei heißt: es gibt noch keine Codes
    if (fehler.status === 404) return { liste: code_liste.leer(), online: true };
  }
  for (const quelle of [
    () => speicher.lese('online_codes', null),
    async () => text(await hole_lokal('inhalt/community_codes/codes.json', code_liste.MAX_GROESSE))
  ]) {
    try {
      const inhalt = await quelle();
      if (inhalt) return { liste: code_liste.lese(inhalt), online: false };
    } catch { /* nächste */ }
  }
  return { liste: null, online: false };
}
