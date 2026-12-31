// Verschlüsselte Figuren (community_codes/geheim.json), Verfahren wie
// v2/system/geheim.py. Bild, Name und Spruch sind nur mit dem Code lesbar.

import * as netz from './netz_inhalt.js';

const PFAD = 'community_codes/geheim.json';
const MAX_GROESSE = 400000, MAX_RUNDEN = 1000000, MAX_EINTRAEGE = 50;

const bytes = (hex) => {
  if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2})+$/.test(hex)) throw new Error('kein Hex');
  return Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));
};
const verbinde = (...teile) => {
  const alles = new Uint8Array(teile.reduce((n, x) => n + x.length, 0));
  teile.reduce((ab, x) => (alles.set(x, ab), ab + x.length), 0);
  return alles;
};

async function entschluessle(schluessel, nonce, daten) {
  const klar = new Uint8Array(daten.length);
  for (let i = 0; i * 32 < daten.length; i++) {
    const zaehler = new Uint8Array([i >>> 24, i >>> 16, i >>> 8, i]);
    const strom = new Uint8Array(await crypto.subtle.digest('SHA-256', verbinde(schluessel, nonce, zaehler)));
    for (let k = i * 32; k < Math.min(daten.length, i * 32 + 32); k++) klar[k] = daten[k] ^ strom[k - i * 32];
  }
  return klar;
}

// Erst aus dem Netz, sonst die mitgelieferte Datei
async function hole_datei() {
  for (const hole of [() => netz.hole(netz.ROH + PFAD, MAX_GROESSE), () => netz.hole_lokal(`inhalt/${PFAD}`, MAX_GROESSE)]) {
    try {
      return new TextDecoder().decode(await hole());
    } catch { /* nächste */ }
  }
  return null;
}

// Die Figur zum Code oder null: {name, spruch_de, spruch_en, bild: Uint8Array}
export async function suche(code) {
  const inhalt = await hole_datei();
  if (inhalt === null) return null;
  try {
    const { salz, runden, eintraege } = JSON.parse(inhalt);
    if (!Number.isInteger(runden) || runden < 1 || runden > MAX_RUNDEN) return null;
    const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const alle = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salz), iterations: runden }, roh, 512));
    const pruef = await crypto.subtle.importKey('raw', alle.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    for (const e of eintraege.slice(0, MAX_EINTRAEGE)) {
      const nonce = bytes(e.nonce), daten = bytes(e.daten);
      if (!await crypto.subtle.verify('HMAC', pruef, bytes(e.summe), verbinde(nonce, daten))) continue;
      const figur = JSON.parse(new TextDecoder().decode(await entschluessle(alle.slice(0, 32), nonce, daten)));
      return {
        name: String(figur.name).slice(0, 16),
        spruch_de: String(figur.spruch_de ?? '').slice(0, 60),
        spruch_en: String(figur.spruch_en ?? '').slice(0, 60),
        bild: bytes(figur.bild)
      };
    }
  } catch (fehler) {
    console.warn(fehler);
  }
  return null;
}
