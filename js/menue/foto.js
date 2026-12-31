// "Aus Foto": Kamera oder Bilddatei zu einem Pixel-Skin. Die Bibliothek
// (Googles MediaPipe) und das Modell werden erst hier geladen, mit fester
// Version und Prüfsumme. Das Foto wird nirgends hingeschickt.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereSzene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { frageText } from '../kern/dialog.js';
import { bild as asset } from '../kern/assets.js';
import { Knoepfe } from '../kern/ui.js';
import * as skins from '../kern/skins.js';
import { flaeche, fuelle, sichtbarerBereich, schreiben, GOLD, WEISS, BLASS, ROT, GRUEN } from '../kern/grafik.js';
import { grund, karo, eingabefeld, umbrechen } from './gemeinsam.js';
import * as namen from './skin_namen.js';
import { personErkennen, farbenLesen, skinBauen, FotoFehler } from './foto_kern.js';

const PAKET = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/';
const MODELL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/' +
  'selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
// [Adresse, SHA-256, Art]
const DATEIEN = {
  bibliothek: [PAKET + 'vision_bundle.mjs', '40f4123dfcd75cfa58add046919cc6f52fde66f009ff582997c09ba54c6ba27c', 'text/javascript'],
  lader: [PAKET + 'wasm/vision_wasm_internal.js', '4a97e2520ba506c680ecd6ba6acfb146888afa0e2746d57f205352bc6ebb82eb', 'text/javascript'],
  wasm: [PAKET + 'wasm/vision_wasm_internal.wasm', 'f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7', 'application/wasm'],
  modell: [MODELL, 'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0', 'application/octet-stream']
};

async function sha(daten) {
  const summe = await crypto.subtle.digest('SHA-256', daten);
  return [...new Uint8Array(summe)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Aus dem Zwischenspeicher oder aus dem Netz, immer geprüft
async function hole([url, summe]) {
  const lager = await globalThis.caches?.open('pixeljump-foto').catch(() => null);
  const alt = await lager?.match(url);
  if (alt) {
    const daten = await alt.arrayBuffer();
    if (await sha(daten) === summe) return daten;
  }
  const antwort = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
  const daten = await antwort.arrayBuffer();
  if (await sha(daten) !== summe) throw new Error('Prüfsumme');
  await lager?.put(url, new Response(daten.slice(0))).catch(() => {});
  return daten;
}

let segmentierer = null;

async function ladeModell() {
  if (segmentierer) return segmentierer;
  if (!globalThis.crypto?.subtle) throw new FotoFehler('Das geht nur über https.');
  const [bibliothek, lader, wasm, modell] = await Promise.all(Object.values(DATEIEN).map(hole));
  const adresse = (daten, art) => URL.createObjectURL(new Blob([daten], { type: art }));
  const { ImageSegmenter } = await import(adresse(bibliothek, 'text/javascript'));
  const aufgabe = await ImageSegmenter.createFromOptions(
    { wasmLoaderPath: adresse(lader, 'text/javascript'), wasmBinaryPath: adresse(wasm, 'application/wasm') },
    {
      baseOptions: { modelAssetBuffer: new Uint8Array(modell), delegate: 'CPU' },
      runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false
    });
  segmentierer = (canvas) => {
    const ergebnis = aufgabe.segment(canvas);
    const masken = ergebnis.confidenceMasks.map((m) => m.getAsFloat32Array().slice());
    ergebnis.close();
    return masken;
  };
  return segmentierer;
}

// Handyfotos richtig herum, verkleinert, auf Weiß
export async function fotoLaden(datei) {
  let roh;
  try {
    roh = await createImageBitmap(datei, { imageOrientation: 'from-image' });
  } catch {
    throw new FotoFehler('Das ist kein lesbares Bild. Bitte JPG, PNG, BMP oder WEBP.');
  }
  const f = Math.min(1, 1200 / Math.max(roh.width, roh.height));
  const c = flaeche(Math.max(1, Math.floor(roh.width * f)), Math.max(1, Math.floor(roh.height * f)));
  const ctx = c.getContext('2d');
  fuelle(ctx, '#ffffff', 0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(roh, 0, 0, c.width, c.height);
  roh.close();
  return c;
}

// Alles zusammen: Foto-Fläche -> {skin, hinweise}
export async function skinAusFoto(segmentiere, foto) {
  const person = await personErkennen(segmentiere, foto);
  const { farben, merkmale, hinweise } = farbenLesen(person);
  const vorlage = asset('Spieler1.png');
  return { skin: skinBauen(farben, merkmale, [vorlage.width, vorlage.height]), hinweise };
}

// Kamera (capture) oder Dateiauswahl; nur direkt aus einem Klick
function waehleFoto(kamera, fertig) {
  const feld = document.createElement('input');
  feld.type = 'file';
  feld.accept = 'image/*';
  if (kamera) feld.capture = 'user';
  feld.addEventListener('change', () => { if (feld.files?.[0]) fertig(feld.files[0]); });
  feld.click();
}

class FotoSzene {
  constructor() {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    this.foto = null;
    this.skin = null;
    this.figur = null;
    this.skinName = '';
    this.laeuft = false;
    this.ungespeichert = false;
    this.gewarnt = false;
    this.meldung = ['Wähle ein Foto, am besten von vorne und mit ganzem Körper.'];
  }

  get tippt() { return false; }

  async nimm(datei) {
    if (this.laeuft) return;
    if (datei.size > 30000000) {
      this.meldung = ['Diese Datei ist zu groß.'];
      return;
    }
    this.laeuft = true;
    this.skin = this.figur = null;
    this.ungespeichert = false;
    try {
      this.meldung = [segmentierer ? 'Erkenne Person ...' : 'Lade das Erkennungs-Modell (einmalig, 26 MB) ...'];
      this.foto = await fotoLaden(datei);
      let segmentiere;
      try {
        segmentiere = await ladeModell();
      } catch (fehler) {
        if (fehler instanceof FotoFehler) throw fehler;
        console.warn(fehler);
        throw new FotoFehler('Die Erkennung ließ sich nicht laden. Bist du online? Der Maler und "PNG laden" gehen trotzdem.');
      }
      this.meldung = ['Erkenne Person ...'];
      // Kurz warten, damit die Meldung zu sehen ist
      await new Promise((gut) => setTimeout(gut, 60));
      const { skin, hinweise } = await skinAusFoto(segmentiere, this.foto);
      this.skin = skin;
      // Ohne den leeren Rand, damit die Figur groß ist
      const [x, y, b, h] = sichtbarerBereich(skin);
      const seite = Math.trunc(Math.max(b, h) * 1.1);
      this.figur = flaeche(seite, seite);
      this.figur.getContext('2d').drawImage(skin, x, y, b, h, (seite - b) >> 1, (seite - h) >> 1, b, h);
      this.meldung = ['Fertig! Gib dem Skin unten einen Namen.', ...hinweise];
      this.ungespeichert = true;
      this.gewarnt = false;
      this.skinName = '';
    } catch (fehler) {
      console.warn(fehler);
      this.meldung = [fehler instanceof FotoFehler ? fehler.message : 'Bei der Erkennung ging etwas schief.'];
    }
    this.laeuft = false;
  }

  async tippeName() {
    const text = await frageText({
      titel: 'Name für den Skin', wert: this.skinName, max: namen.MAX_LAENGE,
      filter: (s) => [...s].filter(namen.erlaubt).join('')
    });
    if (text !== null) this.skinName = text;
  }

  async speichern() {
    if (!this.skin) return;
    const [datei, grund] = namen.pruefe(this.skinName);
    if (datei === null) {
      this.meldung = [grund];
      this.tippeName();
      return;
    }
    const gut = await skins.speichere(datei, this.skin.toDataURL('image/png'));
    namen.merke(datei);
    this.ungespeichert = false;
    this.meldung = [gut ? t('Gespeichert: {}', namen.name_von(datei)) : 'Nicht gespeichert: Der Speicher ist voll.'];
  }

  // Ungespeichertes geht erst beim zweiten Mal verloren
  beenden() {
    if (this.ungespeichert && !this.gewarnt) {
      this.gewarnt = true;
      this.meldung = ['Nicht gespeichert! Nochmal schließen = weg.'];
      return;
    }
    szenen.schliesse();
  }

  ereignis(e) {
    if (e.art === 'taste') {
      if (e.code === 'Escape') {
        this.beenden();
        return true;
      }
      if (e.code === 'KeyF') {
        waehleFoto(false, (d) => this.nimm(d));
        return true;
      }
    }
    return this.ui.ereignis(e);
  }

  zeichnen(ctx) {
    grund(ctx, 'Foto zu Skin');
    this.ui.beginne();
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => this.beenden(), { farben: ROT });
    for (const [x, titel, bild] of [[60, 'Dein Foto', this.foto], [780, 'Deine Figur', this.figur]]) {
      schreiben(ctx, t(titel), 18, GOLD, { midleft: [x, 92] });
      karo(ctx, [x, 110, 660, 460], bild);
    }
    const zeilen = this.meldung.flatMap((m) => umbrechen(ctx, t(m), 16, 1380)).slice(0, 4);
    zeilen.forEach((zeile, i) => schreiben(ctx, zeile, 16, WEISS, { midleft: [60, 596 + i * 26] }));
    if (this.laeuft) return;
    this.ui.knopf(ctx, [60, 710, 300, 60], 'Foto aufnehmen', () => waehleFoto(true, (d) => this.nimm(d)));
    this.ui.knopf(ctx, [380, 710, 300, 60], 'Foto wählen', () => waehleFoto(false, (d) => this.nimm(d)));
    if (this.skin) {
      const feld = [780, 710, 360, 60];
      eingabefeld(ctx, feld, this.skinName, t('Name für den Skin'), false, 16);
      this.ui.knopf(ctx, feld, '', () => this.tippeName(), { unsichtbar: true });
      this.ui.knopf(ctx, [1160, 710, 280, 60], 'Speichern', () => this.speichern(), { farben: GRUEN });
    }
    schreiben(ctx, t('Das Foto bleibt auf diesem Gerät.'), 12, BLASS, { bottomright: [1490, 796] });
  }
}

export const neuesFoto = () => new FotoSzene();
registriereSzene('foto', neuesFoto);
