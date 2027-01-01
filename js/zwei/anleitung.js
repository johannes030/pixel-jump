// "So geht's": Wer einen Modus zum ersten Mal spielt, sieht eine Tafel mit
// Bildern. Zu zweit zeigt partie.js sie vor dem Erklärbild (so sehen sie auch
// Gast und Handys), allein liegt sie als eigene Szene über dem Lauf.
//
// erklaere(titel)  beim Start eines Laufs allein: zeigt die Tafel einmal

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { speicher } from '../kern/speicher.js';
import { szenen } from '../kern/szenen.js';
import { registriereSzene } from '../kern/registry.js';
import { bild, maleEigen } from '../kern/assets.js';
import { klotz, fuelle, sichtbarerBereich, textZeichnen, GOLD, WEISS, SCHATTEN, STEIN, ORANGE } from '../kern/grafik.js';
import { Plattform } from '../spiel/plattform.js';

const gesehen = () => {
  const liste = speicher.lese('anleitungen', []);
  return Array.isArray(liste) ? liste : [];
};
export const ist_neu = (titel) => titel in SEITEN && !gesehen().includes(titel);
export const merke_gesehen = (titel) => {
  if (ist_neu(titel)) speicher.schreibe('anleitungen', [...gesehen(), titel]);
};

// ===== Die Bildchen: malen(ctx, x, y, modus) um die Mitte (x, y) herum =====

const datei = (name, hoch = 60) => (ctx, x, y) => {
  const b = bild(name + '.png');
  if (!b) return;
  const breit = b.width * hoch / b.height;
  ctx.drawImage(b, x - breit / 2, y - hoch / 2, breit, hoch);
};
const nebeneinander = (...namen) => (ctx, x, y) => {
  namen.forEach((name, i) => datei(name, 44)(ctx, x + (i - (namen.length - 1) / 2) * 48, y));
};
const platte = (typ) => (ctx, x, y) => {
  new Plattform(x - 60, y - 10, 120, v.plattform_dicke, typ).zeichnen(ctx);
};
function figur(ctx, x, unten, hoch, durchsichtig = 1) {
  const b = bild('Spieler1.png');
  if (!b) return;
  const [ax, ay, w, h] = sichtbarerBereich(b);
  ctx.globalAlpha = durchsichtig;
  ctx.drawImage(b, ax, ay, w, h, x - w * hoch / h / 2, unten - hoch, w * hoch / h, hoch);
  ctx.globalAlpha = 1;
}
const figuren = (ctx, x, y) => {
  figur(ctx, x - 24, y + 30, 58);
  figur(ctx, x + 24, y + 30, 58);
};
const kopfsprung = (ctx, x, y) => {
  figur(ctx, x, y + 34, 38);
  figur(ctx, x + 6, y - 4, 38);
};
const geist = (ctx, x, y) => figur(ctx, x, y + 32, 62, 0.4);
const seil = (farbe) => (ctx, x, y) => {
  figur(ctx, x - 44, y + 26, 50);
  figur(ctx, x + 44, y + 26, 50);
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 38, y);
  ctx.quadraticCurveTo(x, y + 30, x + 38, y);
  ctx.stroke();
};
const lava = (ctx, x, y) => {
  const b = bild(v.lava_bild);
  if (b) ctx.drawImage(b, 0, 0, b.width, Math.min(b.height, 130), x - 60, y - 22, 120, 44);
  else fuelle(ctx, 'rgb(255,110,30)', x - 60, y - 22, 120, 44);
};
const blase = (ctx, x, y) => {
  figur(ctx, x, y + 22, 42);
  datei('Blase', 70)(ctx, x, y);
};
const feder = (ctx, x, y) => {
  if (maleEigen(ctx, 'Sprungfeder', x - 60, y - 10, 120, 20)) return;
  fuelle(ctx, 'rgb(60,200,90)', x - 60, y - 10, 120, 20);
  ctx.strokeStyle = WEISS;
  ctx.lineWidth = 4;
  for (const dx of [-24, 24]) {
    ctx.beginPath();
    ctx.moveTo(x + dx - 10, y + 5);
    ctx.lineTo(x + dx, y - 5);
    ctx.lineTo(x + dx + 10, y + 5);
    ctx.stroke();
  }
};
const gold = (ctx, x, y) => {
  if (!maleEigen(ctx, 'Gold', x - 60, y - 10, 120, 20)) {
    klotz(ctx, [x - 60, y - 10, 120, 20], [[245, 190, 40], [255, 232, 130], [170, 115, 10]], 5);
  }
};
const knopf = (...arten) => (ctx, x, y, modus) => {
  arten.forEach(([art, farbe], i) => {
    const gruppe = art === 'helfer' ? null : { farbe, nr: 1, an: false, rest: 0 };
    const mitte = x + (i - (arten.length - 1) / 2) * 110;
    modus.prototype.zeichne_knopf.call({ boden: y + 12, fest: () => false }, ctx,
      { art, x: mitte, h: 0, gruppe, gedrueckt: false });
  });
};
const uhr = (ctx, x, y) => textZeichnen(ctx, '3 2 1', 20, GOLD, x, y - 10);

// ===== Je Modus bis zu vier Zeilen [Bildchen, Satz] =====

const SEITEN = {
  'Am Seil': [
    [seil('rgb(240,240,240)'), 'Ihr hängt an einem Seil. Klettert zusammen!'],
    [seil('rgb(240,60,50)'), 'Wird es gelb oder rot, seid ihr zu weit weg.'],
    [figuren, 'Hängt einer, holt er links/rechts Schwung.']
  ],
  'Wettrennen': [
    [platte('gras'), 'Wer unten aus dem Bild fällt, verliert.'],
    [platte('stacheln'), 'Auch Stacheln sind das Ende.'],
    [kopfsprung, 'Spring dem anderen auf den Kopf!'],
    [nebeneinander('Item_Eis', 'Item_Verdreht', 'Item_Sprung'), 'Items: einfrieren, verdrehen, hoch springen.']
  ],
  'Lava-Flucht': [
    [lava, 'Von unten steigt Lava. Klettert davor weg!'],
    [blase, 'Wer reinfällt, schwebt als Blase.'],
    [figuren, 'Der andere berührt die Blase und befreit.']
  ],
  'Heiße Bombe': [
    [datei('Bombe'), 'Einer hat die Bombe. Damit läuft er schneller.'],
    [figuren, 'Berühre den anderen: Dann hat er sie.'],
    [uhr, 'Wer sie beim Knall hat, verliert.']
  ],
  'Bröckelboden': [
    [platte('fallend'), 'Steine bröckeln. Bleib nie lange stehen!'],
    [feder, 'Grüne Federn werfen dich hoch.'],
    [kopfsprung, 'Kopfsprung drückt den anderen runter.'],
    [lava, 'Bald fallen Meteore, dann steigt die Lava.']
  ],
  'König der Plattform': [
    [gold, 'Allein auf Gold: Punkte. Bleib: doppelt!'],
    [datei('Boxhandschuh'), 'Handschuh: Berührst du ihn, fliegt er weg.'],
    [nebeneinander('Item_Eis', 'Item_Verdreht'), 'Eis friert ihn ein, Lila verdreht ihn.'],
    [uhr, 'Am Ende zählt mehr. 30 Punkte gewinnen.']
  ],
  'Schalter und Tor': [
    [knopf(['halten', 'rgb(255,205,40)']), 'Knopf: Bleib drauf, dann sind Stufen da.'],
    [knopf(['fest', 'rgb(70,200,90)']), 'Hebel: Einmal berühren, bleibt an.'],
    [knopf(['uhr', 'rgb(175,100,240)'], ['doppel', 'rgb(255,125,35)']), 'Uhr: nur kurz. 2x: beide zusammen drauf.'],
    [knopf(['helfer', 'white']), 'Weiß holt den anderen. Beide ins Ziel!']
  ],
  'Schatten-Parkour': [
    [uhr, '3 Sekunden merken, dann ist alles unsichtbar.'],
    [lava, 'Wer in die Lava fällt, verliert.'],
    [datei('Fahne'), 'Wer zuerst im Ziel steht, gewinnt.']
  ],
  'Level-Modus': [
    [datei('Fahne'), 'Klettere bis ins Ziel. Deine Zeit zählt.'],
    [platte('stacheln'), 'Abgestürzt? Dann fängst du neu an.'],
    [geist, 'Der Geist zeigt deinen schnellsten Lauf.']
  ],
  'Turm-Duell': [
    [platte('stein'), 'Gleicher Code heißt: gleicher Turm.'],
    [datei('Fahne'), 'Kommt höher oder seid schneller oben!'],
    [geist, 'Geister zeigen die Läufe deiner Freunde.']
  ]
};

// Malt die Tafel und gibt den Kasten des Knopfs zurück
export function zeichne_anleitung(ctx, titel, modus = null) {
  const w = 1060, h = 560;
  const x = (v.breite - w) / 2, y = (v.hoehe - h) / 2;
  fuelle(ctx, 'rgba(0,0,0,0.6)', 0, 0, v.breite, v.hoehe);
  fuelle(ctx, SCHATTEN, x, y + 8, w, h);
  klotz(ctx, [x, y, w, h], STEIN, 8);
  textZeichnen(ctx, t("So geht's: {}", t(titel)), 20, GOLD, v.breite / 2, y + 34);

  SEITEN[titel].forEach(([malen, satz], i) => {
    const zeile = y + 112 + i * 94;
    fuelle(ctx, 'rgb(135,206,250)', x + 40, zeile - 42, 230, 84);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 40, zeile - 42, 230, 84);
    ctx.clip();
    malen(ctx, x + 155, zeile, modus);
    ctx.restore();
    textZeichnen(ctx, satz, 14, WEISS, x + 665, zeile - 6);
  });

  const kasten = [v.breite / 2 - 150, y + h - 86, 300, 62];
  fuelle(ctx, SCHATTEN, kasten[0], kasten[1] + 5, kasten[2], kasten[3]);
  klotz(ctx, kasten, ORANGE);
  textZeichnen(ctx, t('Verstanden!'), 20, WEISS, v.breite / 2, kasten[1] + 21);
  return kasten;
}

// ===== Allein: eine Szene über dem Lauf =====

export function erklaere(titel) {
  if (ist_neu(titel)) szenen.oeffne('anleitung', titel);
}

registriereSzene('anleitung', (titel) => {
  let kasten = [0, 0, 0, 0];
  const fertig = () => {
    merke_gesehen(titel);
    szenen.schliesse();
  };
  return {
    ohneSymbole: true,
    schritt() {},
    zeichnen(ctx) {
      kasten = zeichne_anleitung(ctx, titel);
    },
    ereignis(e) {
      if (e.art === 'taste') {
        if (!e.wiederholung && ['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) fertig();
        return true;
      }
      const [x, y, w, h] = kasten;
      if (e.art === 'zeiger_hoch' && e.x >= x && e.x < x + w && e.y >= y && e.y < y + h) fertig();
      return true;
    }
  };
});
