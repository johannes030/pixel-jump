// Level-Belohnungen: belohnungen.json ordnet Level-Dateien einen Skin oder ein
// Emote zu (geschrieben von hochladen.pyw). Bis man das Level im Browser
// geschafft hat, ist die Belohnung gesperrt. Was man sich verdient hat, steht
// im Speicher unter "belohnungen". Belohnungs-Skins fehlen bei den Online-Skins.

import { v } from '../kern/variabel.js';
import { t, registriereTexte } from '../kern/sprache.js';
import { speicher } from '../kern/speicher.js';
import { adresse, ladeBildVon, skaliert, bild as spielbild } from '../kern/assets.js';
import * as skins from '../kern/skins.js';
import { fuelle, schreiben, klotz, sichtbarerBereich, textBreite, STEIN, GOLD, WEISS, SCHATTEN } from '../kern/grafik.js';
import * as level_daten from '../spiel/level_daten.js';
import * as bestzeiten from '../spiel/bestzeiten.js';
import * as namen from './skin_namen.js';
import * as netz from './netz_inhalt.js';

registriereTexte({
  'Gesperrt': 'Locked',
  'Schaffe das Level „{}“': 'Finish the level "{}"',
  'BELOHNUNG FREIGESCHALTET!': 'REWARD UNLOCKED!',
  'Skin: {}': 'Skin: {}',
  'Emote: {}': 'Emote: {}',
  'verdient': 'earned',
  'offen': 'locked'
});

const ABLAGE = 'belohnungen';
// Nur was es wirklich gibt: {level, art, datei, titel, eingebaut, abdruck, bild, bytes}
let eintraege = [];

// Gleiche Plattformen = gleiches Level (heruntergeladene heißen hier oft anders)
const abdruck = (level) =>
  level.plattformen.map((p) => `${p.typ},${p.x},${p.hoehe},${p.breite}`).sort().join(';');

function stand() {
  const s = speicher.lese(ABLAGE, {}) ?? {};
  const liste = (w) => (Array.isArray(w) ? w : []);
  // level: geschaffte Level, dinge: Verdientes
  return { level: liste(s.level), dinge: liste(s.dinge) };
}

const passende = (art, datei) => eintraege.filter((e) => e.art === art && e.datei === datei);

export const ist_belohnung = (art, datei) => passende(art, datei).length > 0;

export function verdient(art, datei) {
  const s = stand();
  return s.dinge.includes(`${art}:${datei}`) || passende(art, datei).some((e) => s.level.includes(e.level));
}

export const gesperrt = (art, datei) => ist_belohnung(art, datei) && !verdient(art, datei);
export const emote_frei = (name) => !gesperrt('emote', name);

export const hinweis = (art, datei) =>
  t('Schaffe das Level „{}“', passende(art, datei).map((e) => t(e.titel)).join(' / '));

export const ding_name = (e) =>
  (e.art === 'emote' ? e.datei : namen.anzeige_name(e.datei));

// Gesperrte Skins für das Inventar, jeder einmal
export function gesperrte_skins() {
  const frei = new Set(namen.freie_skins().map(namen.quelle_von));
  const liste = eintraege.filter((e) => e.art === 'skin' && !frei.has(e.datei) && !verdient('skin', e.datei));
  return liste.filter((e, i) => liste.findIndex((x) => x.datei === e.datei) === i);
}

// Die Belohnung eines gespielten Levels, sonst null
export function fuer_level(id, level) {
  if (!level || !eintraege.length) return null;
  const fest = eintraege.find((e) => e.eingebaut && e.level === id);
  if (fest) return fest;
  const a = abdruck(level);
  return eintraege.find((e) => !e.eingebaut && e.abdruck === a) ?? null;
}

function merke(e) {
  const s = stand();
  if (!s.level.includes(e.level)) s.level.push(e.level);
  if (!s.dinge.includes(`${e.art}:${e.datei}`)) s.dinge.push(`${e.art}:${e.datei}`);
  speicher.schreibe(ABLAGE, s);
}

const hat_skin = (datei) => skins.alle().some((n) => namen.quelle_von(n) === datei);

// Verdiente Skins, die es hier (noch) nicht gibt, ins Inventar legen. Bei den
// Online-Skins stehen sie nicht, darum auch nach dem Löschen wieder
let holt = null;
function hole_skins() {
  holt ??= (async () => {
    for (const e of eintraege) {
      if (e.art !== 'skin' || !e.bytes || hat_skin(e.datei) || !verdient('skin', e.datei)) continue;
      try {
        const ziel = namen.neue_datei(namen.name_von(e.datei));
        await skins.speichere(ziel, netz.als_url(e.bytes));
        namen.merke_quelle(ziel, e.datei);
      } catch (fehler) {
        console.warn(fehler);   // beim nächsten Start nochmal
      }
    }
    holt = null;
  })();
  return holt;
}

// Ein Level ist geschafft. Gibt die Belohnung zurück, wenn sie neu ist
export function geschafft(id, level) {
  const e = fuer_level(id, level);
  if (!e) return null;
  const schon = verdient(e.art, e.datei);
  merke(e);
  hole_skins();
  return schon ? null : e;
}

// Für den Code RESET
export const zuruecksetzen = () => speicher.loesche(ABLAGE);

async function json(pfad, sonst) {
  try {
    const antwort = await fetch(adresse(pfad), { cache: 'no-cache' });
    return antwort.ok ? await antwort.json() : sonst;
  } catch {
    return sonst;
  }
}

async function baue(level, wert, listen) {
  const art = wert?.art, datei = wert?.datei;
  if (typeof datei !== 'string') return null;

  const eingebaut = level_daten.eingebaute().find((e) => e.id === level);
  let gebaut = eingebaut?.level;
  if (!gebaut && listen.community.includes(level)) {
    gebaut = level_daten.laden(await json(`inhalt/community_level/${encodeURIComponent(level)}`, null));
  }
  if (!level_daten.spielbar(gebaut)) return null;

  let bild, bytes = null;
  try {
    if (art === 'emote' && listen.emotes.includes(datei)) {
      bild = await ladeBildVon(adresse(`emotes/${encodeURIComponent(datei)}.png`));
    } else if (art === 'skin' && skins.MITGELIEFERT.includes(datei) && datei !== skins.STANDARD_SKIN) {
      bild = spielbild(datei);
    } else if (art === 'skin' && listen.skins.includes(datei) && netz.ist_skin_name(datei) &&
        datei !== skins.STANDARD_SKIN) {
      bytes = await netz.hole_lokal(`inhalt/community_skins/${encodeURIComponent(datei)}`, netz.MAX_SKIN);
      if (!netz.ist_skin(bytes)) return null;
      bild = await ladeBildVon(netz.als_url(bytes));
    }
    if (!bild) return null;
  } catch {
    return null;
  }
  if (art === 'skin') bild = skaliert(bild, v.bild_breite, v.bild_hoehe);
  return { level, art, datei, titel: gebaut.name, eingebaut: !!eingebaut, abdruck: abdruck(gebaut), bild, bytes };
}

// Früher heruntergeladene Skins ohne gemerkte Herkunft am Bild erkennen
function erkenne_alte() {
  for (const e of eintraege) {
    if (!e.bytes) continue;
    const url = netz.als_url(e.bytes);
    for (const n of skins.eigeneNamen()) {
      if (namen.quelle_von(n) === null && skins.urlVon(n) === url) namen.merke_quelle(n, e.datei);
    }
  }
}

// Wer ein Level schon vorher geschafft hat (Bestzeit), hat es geschafft
function alte_bestzeiten() {
  const alle = [...level_daten.eingebaute(), ...level_daten.eigene()];
  for (const e of eintraege) {
    const war = alle.some(({ id, level }) => level && fuer_level(id, level) === e &&
      (bestzeiten.beste(id, level, false) !== null || bestzeiten.beste(id, level, true) !== null));
    if (war) merke(e);
  }
}

export async function lade() {
  const roh = await json('belohnungen.json', {});
  if (!roh || typeof roh !== 'object' || !Object.keys(roh).length) {
    eintraege = [];
    return;
  }
  const [emotes, skin_liste, community] = await Promise.all([
    json('emotes/liste.json', {}), json('inhalt/community_skins/liste.json', []),
    json('inhalt/community_level/liste.json', [])]);
  const listen = { emotes: emotes?.emotes ?? [], skins: skin_liste, community };
  eintraege = (await Promise.all(Object.entries(roh).map(([level, wert]) => baue(level, wert, listen))))
    .filter(Boolean);
  erkenne_alte();
  alte_bestzeiten();
  await hole_skins();
  // Der angezogene Skin ist inzwischen eine Belohnung
  if (!namen.ist_frei(v.skin)) v.skin = skins.STANDARD_SKIN;
}

// ===== Zeichnen =====

export function schloss(ctx, x, y, g = 1) {
  fuelle(ctx, SCHATTEN, x - 9 * g, y - 13 * g, 18 * g, 16 * g);
  fuelle(ctx, GOLD, x - 7 * g, y - 11 * g, 14 * g, 12 * g);
  fuelle(ctx, SCHATTEN, x - 3 * g, y - 7 * g, 6 * g, 8 * g);
  fuelle(ctx, GOLD, x - 11 * g, y - 1 * g, 22 * g, 15 * g);
  fuelle(ctx, SCHATTEN, x - 2 * g, y + 3 * g, 4 * g, 7 * g);
}

const raender = new WeakMap();
// Das Bild ohne leeren Rand in ein Quadrat
function symbol(ctx, bild, x, y, g) {
  let r = raender.get(bild);
  if (!r) {
    const flach = bild.getContext ? bild : skaliert(bild, bild.width, bild.height);
    raender.set(bild, r = sichtbarerBereich(flach));
  }
  const [bx, by, bb, bh] = r;
  const f = g / Math.max(bb, bh, 1);
  ctx.drawImage(bild, bx, by, bb, bh, x + (g - bb * f) / 2, y + (g - bh * f) / 2, bb * f, bh * f);
}

// Streifen unten im Bild einer Level-Karte [x, y, w, h]
export function auf_karte(ctx, [x, y, w, h], id, level) {
  const e = fuer_level(id, level);
  if (!e) return;
  const unten = y + 12 + h - 68;
  const da = verdient(e.art, e.datei);
  fuelle(ctx, 'rgba(15,20,40,0.85)', x + 12, unten - 30, w - 24, 30);
  symbol(ctx, e.bild, x + 15, unten - 29, 28);
  const status = t(da ? 'verdient' : 'offen');
  const sb = textBreite(ctx, status, 10);
  schreiben(ctx, status, 10, da ? 'rgb(130,245,160)' : GOLD, { midleft: [x + w - 18 - sb, unten - 14] });
  let name = ding_name(e);
  while (name && textBreite(ctx, name, 10) > w - 76 - sb) name = name.slice(0, -1);
  schreiben(ctx, name, 10, WEISS, { midleft: [x + 48, unten - 14] });
}

// Meldung auf dem Endbild eines Levels
export function meldung(ctx, e, mitte, oben) {
  klotz(ctx, [mitte - 340, oben, 680, 100], STEIN, 6);
  symbol(ctx, e.bild, mitte - 322, oben + 12, 76);
  schreiben(ctx, t('BELOHNUNG FREIGESCHALTET!'), 18, GOLD, { center: [mitte + 40, oben + 36] });
  schreiben(ctx, t(e.art === 'emote' ? 'Emote: {}' : 'Skin: {}', ding_name(e)), 16, WEISS, { center: [mitte + 40, oben + 70] });
}
