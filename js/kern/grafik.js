// Zeichnen: Flächen, Text in der Pixel-Schrift und Blöcke wie auf den Schildern.

import { v } from './variabel.js';
import { t } from './sprache.js';

export const SCHRIFT = 'PS2P';

// Blockfarben: [Fläche, helle Kante, dunkle Kante]
export const STEIN = [[74, 85, 104], [135, 150, 172], [45, 55, 72]];
export const ORANGE = [[236, 150, 14], [255, 218, 70], [180, 100, 12]];
export const GRUEN = [[26, 156, 74], [100, 225, 135], [18, 106, 54]];
export const ROT = [[200, 38, 40], [240, 90, 90], [140, 25, 30]];

export const WEISS = '#ffffff';
export const GOLD = 'rgb(255,215,0)';
export const BLASS = 'rgb(170,180,210)';
export const SCHATTEN = 'rgb(25,28,45)';

export const rgb = (f, a = 1) => (a === 1
  ? `rgb(${f[0]},${f[1]},${f[2]})` : `rgba(${f[0]},${f[1]},${f[2]},${a})`);

export function mischen(a, b, anteil) {
  anteil = Math.max(0, Math.min(1, anteil));
  return a.map((x, i) => Math.trunc(x + (b[i] - x) * anteil));
}

export function flaeche(breite, hoehe) {
  const c = document.createElement('canvas');
  c.width = breite;
  c.height = hoehe;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return c;
}

export function fuelle(ctx, farbe, x, y, w, h) {
  ctx.fillStyle = farbe;
  ctx.fillRect(x, y, w, h);
}

// Bereich mit Deckkraft ab min, als [x, y, w, h]
export function sichtbarerBereich(bild, min = 20) {
  const c = flaeche(bild.width, bild.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bild, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let l = c.width, o = c.height, r = -1, u = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3] >= min) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < o) o = y;
        u = y;
      }
    }
  }
  return r < 0 ? [0, 0, bild.width, bild.height] : [l, o, r - l + 1, u - o + 1];
}

// ===== Text =====

export function setzeSchrift(ctx, groesse) {
  ctx.font = `${groesse}px ${SCHRIFT}, monospace`;
}

export function textBreite(ctx, text, groesse) {
  setzeSchrift(ctx, groesse);
  return ctx.measureText(text).width;
}

// ort: { center | midtop | topleft | topright | bottomright | midleft: [x, y] }
function punkt(ctx, ort) {
  const art = Object.keys(ort)[0];
  const [x, y] = ort[art];
  ctx.textAlign = art.endsWith('right') ? 'right'
    : art.endsWith('left') ? 'left' : 'center';
  ctx.textBaseline = art.startsWith('top') || art === 'midtop' ? 'top'
    : art.startsWith('bottom') ? 'bottom' : 'middle';
  return [Math.round(x), Math.round(y)];
}

// Text ohne Übersetzung und ohne Schatten
export function roh(ctx, text, groesse, farbe, ort) {
  setzeSchrift(ctx, groesse);
  ctx.fillStyle = farbe;
  const [x, y] = punkt(ctx, ort);
  ctx.fillText(text, x, y);
}

// Text mit Schatten (ohne Übersetzung, z. B. für Namen)
export function schreiben(ctx, text, groesse, farbe, ort) {
  setzeSchrift(ctx, groesse);
  const [x, y] = punkt(ctx, ort);
  ctx.fillStyle = SCHATTEN;
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = farbe;
  ctx.fillText(text, x, y);
}

// Übersetzt, mit dunklem Umriss: lesbar direkt auf Himmel und Erde
export function umrissText(ctx, text, groesse, farbe, x, y) {
  text = t(text);
  setzeSchrift(ctx, groesse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2;
  ctx.lineWidth = 4;
  ctx.strokeStyle = SCHATTEN;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = farbe;
  ctx.fillText(text, x, y);
}

// Übersetzt und mittig; "\n" beginnt eine neue Zeile
export function textZeichnen(ctx, text, groesse, farbe, x, y) {
  setzeSchrift(ctx, groesse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = farbe;
  for (const zeile of t(text).split('\n')) {
    ctx.fillText(zeile, x, y);
    y += groesse + v.zeilenabstand;
  }
}

// ===== Blöcke =====

export function stufenecken(ctx, farbe, [x, y, w, h], s) {
  ctx.fillStyle = farbe;
  ctx.fillRect(x + s, y, w - 2 * s, h);
  ctx.fillRect(x, y + s, w, h - 2 * s);
}

export function klotz(ctx, kasten, farben, stufe = 5, heller = false) {
  const [flaech, hell, dunkel] = farben.map((f) => (heller
    ? f.map((c) => Math.min(255, c + 22)) : f));
  const [x, y, w, h] = kasten;
  stufenecken(ctx, rgb(dunkel.map((c) => c >> 1)), kasten, stufe);
  const ix = x + stufe, iy = y + stufe, iw = w - 2 * stufe, ih = h - 2 * stufe;
  fuelle(ctx, rgb(dunkel), ix, iy, iw, ih);
  fuelle(ctx, rgb(hell), ix, iy, iw - stufe, ih - stufe);
  fuelle(ctx, rgb(flaech), ix + stufe, iy + stufe, iw - 2 * stufe, ih - 2 * stufe);
}

// Ein kleines Schild mit Text, so breit wie der Text
export function schildText(ctx, text, groesse, x, y, farbe = WEISS, farben = STEIN) {
  text = t(text);
  const breite = Math.round(textBreite(ctx, text, groesse)) + 44;
  klotz(ctx, [Math.round(x - breite / 2), y - 18, breite, 36], farben, 4);
  schreiben(ctx, text, groesse, farbe, { center: [x, y] });
}
