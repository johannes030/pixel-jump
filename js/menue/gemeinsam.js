// Was mehrere Oberflächen brauchen: Level-Bilder, Karten, Zeichenhilfen.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { flaeche, fuelle, klotz, stufenecken, schreiben, textBreite, STEIN, GOLD, WEISS, SCHATTEN } from '../kern/grafik.js';
import { merke } from '../kern/assets.js';
import { Himmel } from '../spiel/himmel.js';
import { Plattform } from '../spiel/plattform.js';

export const drin = ([x, y, w, h], px, py) => px >= x && px < x + w && py >= y && py < y + h;

export const HINTERGRUND = 'rgb(35,45,85)';

export function grund(ctx, titel) {
  fuelle(ctx, HINTERGRUND, 0, 0, v.breite, v.hoehe);
  if (titel) schreiben(ctx, t(titel), 28, GOLD, { center: [v.breite / 2, 50] });
}

// Text, der in die Breite passt: erst kleiner, dann gekürzt
export function passend(ctx, text, groesse, farbe, ort, breite) {
  while (groesse > 10 && textBreite(ctx, text, groesse) > breite) groesse -= 2;
  while (text && textBreite(ctx, text, groesse) > breite) text = text.slice(0, -1);
  schreiben(ctx, text, groesse, farbe, ort);
}

// Langen Text in Zeilen umbrechen
export function umbrechen(ctx, text, groesse, breite) {
  const zeilen = [];
  for (const absatz of String(text).split('\n')) {
    let zeile = '';
    for (const wort of absatz.split(' ')) {
      const neu = zeile ? `${zeile} ${wort}` : wort;
      if (zeile && textBreite(ctx, neu, groesse) > breite) {
        zeilen.push(zeile);
        zeile = wort;
      } else {
        zeile = neu;
      }
    }
    zeilen.push(zeile);
  }
  return zeilen;
}

// Kleines Bild eines Levels: Ausschnitt rund um den Start
export function levelBild(level, b, h) {
  const platten = level?.plattformen ?? [];
  return merke(`lb|${b}|${h}|${v.mode}|${JSON.stringify(platten)}`, () => {
    let breite = Math.min(v.breite, Math.max(760, Math.round(340 * b / h)));
    const hoehe = Math.min(Math.round(breite * h / b), v.boden_y);
    const start = platten.find((p) => p.typ === 'start') ?? platten[0];
    let unten = start ? start.hoehe - 120 : 0;
    if (unten < 120) unten = -45;
    const links = start
      ? Math.max(0, Math.min(v.breite - breite, start.x + start.breite / 2 - breite / 2)) : 0;
    const kamera = Math.max(0, unten + hoehe - v.boden_y);

    const welt = flaeche(v.breite, v.hoehe);
    const w = welt.getContext('2d');
    const himmel = new Himmel();
    himmel.schmetterlinge = [];
    himmel.aktualisieren(0, kamera);
    himmel.zeichnen(w);
    for (const p of platten) {
      const y = v.boden_y - p.hoehe + kamera;
      if (y < -60 || y > v.hoehe + 60) continue;
      new Plattform(p.x, y, p.breite, v.plattform_dicke, p.typ, 0,
        { checkpoint: p.typ === 'ziel' }).zeichnen(w);
    }

    const bild = flaeche(b, h);
    const c = bild.getContext('2d');
    c.imageSmoothingEnabled = true;
    const oben = Math.max(0, v.boden_y - unten + kamera - hoehe);
    c.drawImage(welt, links, oben, breite, hoehe, 0, 0, b, h);
    if (!platten.length) schreiben(c, '?', 28, WEISS, { center: [b / 2, h / 2] });
    return bild;
  });
}

// Karte: oben ein Bild, darunter Name und Unterzeile
// zusatz: kurzer Text (höchstens drei Zeilen) zwischen Name und Unterzeile
export function karte(ctx, menue, [x, y, w, h], { bild, name, unter = '', oben = '', zusatz = '', gewaehlt, farbe = WEISS }, aktion) {
  menue.knopf([x, y, w, h], '', aktion, { gewaehlt });
  const zeilen = zusatz ? umbrechen(ctx, zusatz, 10, w - 18).slice(0, 3) : [];
  const zh = zeilen.length * 14;
  const bh = h - 68 - zh;
  fuelle(ctx, SCHATTEN, x + 9, y + 9, w - 18, bh + 6);
  if (bild) ctx.drawImage(bild, x + 12, y + 12);
  if (oben) klotzText(ctx, oben, x + w / 2, y + 30, GOLD);
  passend(ctx, name, 18, farbe, { midtop: [x + w / 2, y + h - zh - (unter ? 50 : 38)] }, w - 18);
  zeilen.forEach((zeile, i) => {
    passend(ctx, zeile, 10, WEISS, { midtop: [x + w / 2, y + h - zh - 27 + i * 14] }, w - 18);
  });
  if (unter) passend(ctx, unter, 14, gewaehlt ? WEISS : GOLD, { midtop: [x + w / 2, y + h - 24] }, w - 18);
}

// Kleines Schild ohne Übersetzung
export function klotzText(ctx, text, x, y, farbe = WEISS, groesse = 14, farben = STEIN) {
  const breite = Math.round(textBreite(ctx, text, groesse)) + 36;
  klotz(ctx, [Math.round(x - breite / 2), y - 16, breite, 32], farben, 4);
  schreiben(ctx, text, groesse, farbe, { center: [x, y] });
}

export function rahmen(ctx, farbe, [x, y, w, h], dicke = 3) {
  ctx.strokeStyle = farbe;
  ctx.lineWidth = dicke;
  ctx.strokeRect(x, y, w, h);
}

export function eingabefeld(ctx, [x, y, w, h], text, platzhalter, aktiv = false, groesse = 18) {
  stufenecken(ctx, 'rgb(120,135,160)', [x, y + 3, w, h], 5);
  stufenecken(ctx, SCHATTEN, [x, y, w, h], 5);
  if (aktiv) rahmen(ctx, GOLD, [x, y, w, h]);
  passend(ctx, text || platzhalter, groesse, text ? WEISS : 'rgb(130,135,165)',
    { center: [x + w / 2, y + h / 2 + 1] }, w - 16);
}

// Kariertes Feld mit einem Bild darin
export function karo(ctx, [x, y, w, h], bild, groesse = 20) {
  for (let j = 0; j * groesse < h; j++) {
    for (let i = 0; i * groesse < w; i++) {
      fuelle(ctx, (i + j) % 2 ? 'rgb(200,200,205)' : 'rgb(170,170,178)',
        x + i * groesse, y + j * groesse, Math.min(groesse, w - i * groesse), Math.min(groesse, h - j * groesse));
    }
  }
  if (!bild) return;
  const f = Math.min(w / bild.width, h / bild.height);
  const b = Math.round(bild.width * f), hh = Math.round(bild.height * f);
  ctx.drawImage(bild, x + ((w - b) >> 1), y + ((h - hh) >> 1), b, hh);
}
