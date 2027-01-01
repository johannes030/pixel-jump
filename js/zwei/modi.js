// Die Spielmodi zu zweit (zweispieler_modi.py). Ein neues Minigame ist eine
// Klasse von Modus (partie.js), die unten in MINIGAMES eingetragen wird.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { uhr } from '../kern/uhr.js';
import { zufall } from '../kern/zufall.js';
import { Rect } from '../kern/rect.js';
import { bild, merke, skaliert, eigen, maleEigen } from '../kern/assets.js';
import { flaeche, fuelle, klotz, umrissText, sichtbarerBereich, GOLD, WEISS, SCHATTEN } from '../kern/grafik.js';
import { Plattform } from '../spiel/plattform.js';
import { Modus, KletterModus } from './partie.js';
import { baue_turm, UHR_DAUER } from './turm_bau.js';
import { FARBEN, klartext, daten_laden } from './daten.js';

// Zufällige Zahl der Sekunden in Schritten
const bilder = (von, bis) => zufall.randint(Math.trunc(von * v.fps), Math.trunc(bis * v.fps));

function kreis(ctx, farbe, x, y, r) {
  ctx.fillStyle = farbe;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, 7);
  ctx.fill();
}

function linie(ctx, farbe, dicke, punkte) {
  ctx.strokeStyle = farbe;
  ctx.lineWidth = dicke;
  ctx.beginPath();
  punkte.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

const hoehe_text = (ctx, meter, best) => umrissText(ctx,
  t('Höhe: {} m   Rekord: {} m', meter, Math.max(meter, best)), 14, GOLD, v.breite / 2, 25);

// ==========================================
// AM SEIL (zusammen, endlos)
// ==========================================

// Bis hier locker, ab RISS reißt es
const LAENGE = 220, RISS = 430, GELB = 260, ROT_AB = 340;

export class Seil extends KletterModus {
  static titel = 'Am Seil';
  static ziel = [
    'Ihr seid mit einem Seil verbunden. Klettert zusammen!',
    'Reißt das Seil, habt ihr verloren. Weiß, gelb, rot!',
    'Wer hängt, holt mit links/rechts Schwung.'
  ];
  static rekord = 'seil';

  constructor(spiel) {
    super(spiel);
    for (const figur of this.figuren) {
      Object.assign(figur, { haengt: false, zug_x: 0, vx: 0 });
    }
    this.bestwert = daten_laden().rekorde.seil ?? 0;
  }

  abstand() {
    const [a, b] = this.figuren;
    return Math.hypot(a.rect.centerx - b.rect.centerx, a.rect.centery - b.rect.centery);
  }

  verlieren(grund) { this.ergebnis = [null, grund]; }

  schritt() {
    const eingaben = this.figuren.map((f) => this.spiel.eingabe_von(f.nummer));

    this.figuren.forEach((figur, i) => {
      const partner = this.figuren[1 - i];
      let stacheln;
      if (figur.haengt) {
        stacheln = this.pendeln(figur, partner, eingaben[i]);
      } else {
        stacheln = this.bewege(figur, eingaben[i]);
        figur.schiebe(figur.zug_x);
        figur.zug_x = figur.am_boden ? 0 : figur.zug_x * 0.9;
      }
      if (stacheln) this.verlieren('In die Stacheln gesprungen!');
    });

    this.spannen();

    const [oben, unten] = [...this.figuren].sort((a, b) => a.rect.top - b.rect.top);
    this.meter = Math.max(this.meter, this.hoehe_von(oben));

    // Die Kamera folgt dem Oberen, lässt den Unteren aber im Bild
    this.welt_weiter(Math.max(0, Math.min(v.kamera_hoehe - oben.rect.top,
      v.hoehe - 20 - unten.rect.bottom)));

    if (this.abstand() > RISS) {
      this.effekte.spiele('verpasst');
      this.verlieren('Das Seil ist gerissen!');
    } else if (oben.rect.top > v.hoehe || unten.rect.top > v.hoehe + 200) {
      this.verlieren('Abgestürzt!');
    }
  }

  // Seilzug: wer in der Luft ist, wird zum anderen gezogen
  spannen() {
    for (const figur of this.figuren) {
      const partner = this.figuren[1 - figur.nummer];
      // Fängt der Partner den Fall auf, hängt man am Seil
      if (!figur.haengt && !figur.am_boden && partner.am_boden && this.abstand() > LAENGE &&
          figur.sprungkraft >= 0 && figur.rect.centery > partner.rect.centery + 60) {
        figur.haengt = true;
        figur.vx = figur.tempo_x + figur.zug_x;
        figur.zug_x = 0;
      }
    }

    const dehnung = this.abstand() - LAENGE;
    if (dehnung <= 0 || this.figuren.some((f) => f.haengt)) return;

    for (const figur of this.figuren) {
      const partner = this.figuren[1 - figur.nummer];
      const weite = this.abstand() || 1;
      const ux = (partner.rect.centerx - figur.rect.centerx) / weite;
      const uy = (partner.rect.centery - figur.rect.centery) / weite;
      if (!figur.am_boden) {
        figur.zug_x += ux * dehnung * 0.006;
        figur.sprungkraft += uy * dehnung * 0.006;
      } else if (partner.am_boden) {
        // Beide am Boden: sie ziehen sich gegenseitig
        figur.schiebe(ux * dehnung * 0.02);
      }
    }
  }

  // Schwingen am Seil, der Partner steht fest
  pendeln(figur, partner, tasten) {
    // Steht der Partner nicht mehr, fällt man normal weiter
    if (!partner.am_boden) {
      figur.haengt = false;
      figur.zug_x = figur.vx;
      return false;
    }

    figur.vx += (tasten[1] - tasten[0]) * 0.35;
    figur.vx *= 0.992;
    figur.sprungkraft = (figur.sprungkraft + v.sprungmultiplikator) * 0.995;

    const vorher_unten = figur.rect.bottom;
    figur.schiebe(figur.vx);
    if (figur.x === 0 || figur.x === v.breite - figur.rect.width) figur.vx = 0;

    figur.y += figur.sprungkraft;
    figur.rect.y = Math.round(figur.y);

    // Das Seil federt zurück und bremst die Bewegung nach außen
    const dx = figur.rect.centerx - partner.rect.centerx;
    const dy = figur.rect.centery - partner.rect.centery;
    const weite = Math.hypot(dx, dy);
    if (weite > LAENGE) {
      const nx = dx / weite, ny = dy / weite;
      const aussen = figur.vx * nx + figur.sprungkraft * ny;
      const zurueck = (weite - LAENGE) * 0.03 + Math.max(0, aussen) * 0.12;
      figur.vx -= nx * zurueck;
      figur.sprungkraft -= ny * zurueck;
    }

    // Auf einer Plattform (oder dem Boden) gelandet?
    if (figur.sprungkraft >= 0) {
      for (const p of this.manager.plattformen) {
        if (figur.rect.right > p.rect.left && figur.rect.left < p.rect.right &&
            vorher_unten <= p.rect.top && p.rect.top <= figur.rect.bottom) {
          this.aufsetzen(figur, p.rect.top);
          figur.stand_plattform = p;
          p.beruehrt();
          return p.typ === 'stacheln' && !v.entwickler;
        }
      }
      if (vorher_unten <= this.boden && this.boden <= figur.rect.bottom) this.aufsetzen(figur, this.boden);
    }
    return false;
  }

  aufsetzen(figur, unten) {
    figur.rect.bottom = unten;
    figur.y = figur.rect.y;
    figur.sprungkraft = 0;
    figur.am_boden = true;
    figur.haengt = false;
    figur.tempo_x = 0;
    this.effekte.spiele('landung');
  }

  zeichnen(ctx) {
    this.zeichne_welt(ctx);
    const [a, b] = this.figuren;
    const weite = this.abstand();
    const farbe = weite > ROT_AB ? 'rgb(255,60,50)' : weite > GELB ? 'rgb(255,220,50)' : WEISS;

    // Ein lockeres Seil hängt durch
    const durchhang = Math.max(0, LAENGE - weite) * 0.4;
    const punkte = [];
    for (let i = 0; i < 17; i++) {
      const f = i / 16;
      punkte.push([
        a.rect.centerx + (b.rect.centerx - a.rect.centerx) * f,
        a.rect.centery + (b.rect.centery - a.rect.centery) * f + 30 + durchhang * 4 * f * (1 - f)
      ]);
    }
    for (const figur of this.figuren) figur.zeichnen(ctx);
    if (eigen('Seilglied')) {
      for (let i = 1; i < punkte.length; i++) {
        const [x1, y1] = punkte[i - 1], [x2, y2] = punkte[i];
        const anzahl = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 10));
        for (let k = 0; k < anzahl; k++) {
          maleEigen(ctx, 'Seilglied', x1 + (x2 - x1) * k / anzahl - 7, y1 + (y2 - y1) * k / anzahl - 7, 14, 14);
        }
      }
    } else {
      linie(ctx, 'rgb(40,25,15)', 8, punkte);
      linie(ctx, farbe, 4, punkte);
    }
    for (const figur of this.figuren) figur.zeichne_marke(ctx);
    hoehe_text(ctx, this.meter, this.bestwert);
  }
}

// Kopfsprung: Wer dem anderen auf den Kopf springt, drückt ihn nach unten
function kopfsprung_start(modus) {
  modus.kopfsprung_pause = 0;
  for (const figur of modus.figuren) {
    // Nach einem Kopfsprung fällt man durch diese Plattform
    Object.assign(figur, { durchfall: null, durchfall_rest: 0, benommen: 0 });
  }
}

function kopfsprung(modus, vorher_unten) {
  modus.kopfsprung_pause = Math.max(0, modus.kopfsprung_pause - 1);

  for (const oben of modus.figuren) {
    const unten = modus.figuren[1 - oben.nummer];
    if (modus.kopfsprung_pause === 0 && oben.sprungkraft > 1 &&
        oben.rect.right > unten.rect.left + 10 && oben.rect.left < unten.rect.right - 10 &&
        // Vorher darüber, jetzt im Kopf des anderen
        vorher_unten[oben.nummer] <= unten.rect.top + 20 &&
        unten.rect.top <= oben.rect.bottom && oben.rect.bottom <= unten.rect.centery) {
      unten.durchfall = unten.stand_plattform;
      unten.durchfall_rest = 30;
      unten.stand_plattform = null;
      unten.am_boden = false;
      unten.sprungkraft = 9;
      unten.benommen = 30;
      oben.sprungkraft = -11;
      modus.kopfsprung_pause = 30;
      modus.effekte.spiele('einsteigen');
      modus.effekte.sterne(...unten.rect.midtop);
      return;
    }
  }
}

// ==========================================
// WETTRENNEN (gegeneinander, endlos)
// ==========================================

// Art: [Farbe, Dauer in Schritten (sprung: Anzahl hoher Sprünge), Meldung]
const ITEMS = {
  frost: ['rgb(150,220,255)', 60, '{} friert {} ein!'],
  tausch: ['rgb(200,120,255)', 300, '{} verdreht {} die Steuerung!'],
  sprung: ['rgb(120,230,110)', 3, '{} springt höher!']
};
const ITEM_NAMEN = { frost: 'EIS', tausch: 'VERTAUSCHT', sprung: 'HOCH' };

// Dunkler Kreis dahinter, damit man das Item vor dem Himmel sieht
const item_bild = (art) => merke('zwei-item-' + art, () => {
  const c = flaeche(52, 52);
  const ctx = c.getContext('2d');
  kreis(ctx, 'rgba(35,55,110,0.75)', 26, 26, 26);
  const quelle = bild(v.item_bilder[art]);
  if (quelle) ctx.drawImage(skaliert(quelle, 46, 46, true), 3, 3);
  return c;
});

export class Wettrennen extends KletterModus {
  static titel = 'Wettrennen';
  static ziel = [
    'Wer unten rausfällt oder in Stacheln landet, verliert.',
    'Kopfsprung drückt den anderen runter. Items helfen!',
    'Ihr spielt 3 Runden. Wer mehr gewinnt, siegt.'
  ];
  static duell = true;

  constructor(spiel) {
    super(spiel);
    for (const figur of this.figuren) figur.effekte_rest = { frost: 0, tausch: 0, sprung: 0 };
    // Liste aus [Art, Plattform]
    this.items = [];
    this.naechstes_item = bilder(2, 4);
    kopfsprung_start(this);
  }

  schritt() {
    // Je Figur: warum sie raus ist, sonst null
    const raus = [null, null];
    const vorher_unten = this.figuren.map((f) => f.rect.bottom);

    for (const figur of this.figuren) {
      let [links, rechts, sprung] = this.spiel.eingabe_von(figur.nummer);
      const rest = figur.effekte_rest;

      if (rest.tausch) [links, rechts] = [rechts, links];
      if (rest.frost) {
        links = rechts = sprung = false;
        figur.tempo_x = 0;
      }
      if (figur.benommen) sprung = false;

      let platten = this.manager.plattformen;
      if (figur.durchfall_rest) platten = platten.filter((p) => p !== figur.durchfall);

      const war = figur.am_boden;
      if (this.bewege(figur, [links, rechts, sprung], platten)) {
        raus[figur.nummer] = '{} ist in den Stacheln gelandet.';
      }
      // Hohe Sprünge zählen nach Anzahl, nicht nach Zeit
      if (rest.sprung && war && figur.sprungkraft < 0) {
        figur.sprungkraft *= 1.3;
        rest.sprung--;
      }

      for (const art of ['frost', 'tausch']) rest[art] = Math.max(0, rest[art] - 1);
      figur.durchfall_rest = Math.max(0, figur.durchfall_rest - 1);
      figur.benommen = Math.max(0, figur.benommen - 1);
    }

    kopfsprung(this, vorher_unten);

    const [a, b] = this.figuren;
    const oben = b.rect.top < a.rect.top ? b : a;
    this.meter = Math.max(this.meter, this.hoehe_von(oben));
    this.welt_weiter(Math.max(0, v.kamera_hoehe - oben.rect.top));
    this.items_bewegen();

    for (const figur of this.figuren) {
      if (figur.rect.top > v.hoehe) raus[figur.nummer] = '{} ist unten rausgefallen.';
    }

    if (raus[0] && raus[1]) this.ergebnis = [null, 'Beide sind gleichzeitig rausgeflogen.'];
    else if (raus[0] || raus[1]) {
      const verlierer = raus[0] ? 0 : 1;
      this.ergebnis = [1 - verlierer, t(raus[verlierer], this.figuren[verlierer].name)];
    }
  }

  items_bewegen() {
    // Verschwundene Plattformen nehmen ihr Item mit
    this.items = this.items.filter(([, p]) =>
      this.manager.plattformen.includes(p) && p.rect.top < v.hoehe);
    this.naechstes_item--;

    if (this.naechstes_item <= 0 && this.items.length < 2) {
      const belegt = this.items.map(([, p]) => p);
      const frei = this.manager.plattformen.filter((p) =>
        ['gras', 'stein', 'beweglich', 'eis'].includes(p.typ) &&
        p.rect.top > 60 && p.rect.top < 420 && !p.meilenstein && !belegt.includes(p));
      if (frei.length) {
        this.items.push([zufall.choice(Object.keys(ITEMS)), zufall.choice(frei)]);
        this.naechstes_item = bilder(3, 6);
      }
    }

    this.items = this.items.filter(([art, platte]) => {
      const kasten = this.item_rect(platte);
      const figur = this.figuren.find((f) => f.rect.colliderect(kasten));
      if (figur) this.nimm(figur, art);
      return !figur;
    });
  }

  nimm(figur, art) {
    const gegner = this.figuren[1 - figur.nummer];
    const [farbe, dauer, meldung] = ITEMS[art];
    (art === 'sprung' ? figur : gegner).effekte_rest[art] = dauer;
    this.effekte.spiele('karte');
    this.effekte.staub(...figur.rect.center, 20, farbe);
    this.effekte.melden(t(meldung, figur.name, gegner.name), farbe);
  }

  item_rect(platte) {
    return new Rect(platte.rect.centerx - 18, platte.rect.top - 44, 36, 36);
  }

  zeichnen(ctx) {
    this.zeichne_welt(ctx);
    for (const [art, platte] of this.items) {
      const [x, y] = this.item_rect(platte).center;
      ctx.drawImage(item_bild(art), x - 26, y - 26 + Math.round(Math.sin(uhr.jetzt() / 200) * 3));
    }
    for (const figur of this.figuren) {
      figur.zeichnen(ctx);
      if (figur.effekte_rest.frost) {
        const { x, y, w, h } = figur.rect;
        fuelle(ctx, 'rgba(150,220,255,0.47)', x, y, w, h);
        ctx.strokeStyle = WEISS;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);
      }
      figur.zeichne_marke(ctx);
    }
    // Laufende Effekte mit Restzeit, P1 links und P2 rechts
    for (const figur of this.figuren) {
      const x = figur.nummer === 0 ? 160 : v.breite - 160;
      // Rechts oben liegen Pause- und Vollbild-Knopf
      let y = figur.nummer === 0 ? 25 : 90;
      klartext(ctx, figur.name, 20, figur.farbe, x, y);
      for (const [art, rest] of Object.entries(figur.effekte_rest)) {
        if (!rest) continue;
        y += 32;
        umrissText(ctx, `${t(ITEM_NAMEN[art])} ${art === 'sprung' ? rest : Math.ceil(rest / v.fps)}`, 14, ITEMS[art][0], x, y);
      }
    }
  }
}

function male_lava(ctx, lava_y) {
  const oben = Math.round(lava_y);
  if (oben >= v.hoehe) {
    // Noch nicht zu sehen: am unteren Rand glühen
    fuelle(ctx, 'rgb(255,110,30)', 0, v.hoehe - 5, v.breite, 5);
    return;
  }
  const zeit = uhr.jetzt() / 260;
  const quelle = bild(v.lava_bild);
  // 14 px im Bild über "oben" liegt die Welle im Mittel richtig
  const y = oben - 14 + Math.round(Math.sin(zeit) * 4);
  if (quelle) {
    // Nebeneinander gelegt, fließt zur Seite und wogt
    const { width, height } = quelle;
    const schub = Math.floor(uhr.jetzt() / 25) % width;
    for (let x = -schub; x < v.breite; x += width) ctx.drawImage(quelle, x, y);
    // Steht die Lava sehr hoch, geht es unten dunkel weiter
    if (y + height < v.hoehe) {
      const farbe = merke('zwei-lava-unten', () => {
        const c = flaeche(1, 1);
        const k = c.getContext('2d');
        k.drawImage(quelle, 0, height - 1, 1, 1, 0, 0, 1, 1);
        const [r, g, b] = k.getImageData(0, 0, 1, 1).data;
        return `rgb(${r},${g},${b})`;
      });
      fuelle(ctx, farbe, 0, y + height, v.breite, v.hoehe - y - height);
    }
  } else {
    fuelle(ctx, 'rgba(225,65,15,0.88)', 0, oben, v.breite, v.hoehe - oben);
  }
  // Aufsteigende Funken
  for (let i = 0; i < 14; i++) {
    kreis(ctx, 'rgb(255,190,40)', (i * 233 + 60) % v.breite, y + 70 + (i * 67) % 130,
      Math.trunc(2 + 4 * Math.sin(zeit + i)));
  }
}

// ==========================================
// LAVA-FLUCHT (zusammen)
// ==========================================

// Tempo in Pixeln pro Schritt: am Anfang, am Ende, Schritte bis dahin
const TEMPO = [0.45, 1.6], ANSTIEG = 150 * 60;
// So lange kann eine neue Blase noch nicht geholt werden
const BLASE_SPERRE = 90;

export class Lava extends KletterModus {
  static titel = 'Lava-Flucht';
  static ziel = [
    'Von unten steigt Lava, immer schneller.',
    'Wer reinfällt, wird zur Blase.',
    'Blase berühren befreit. Beide Blase = verloren.'
  ];
  static rekord = 'lava';

  constructor(spiel) {
    super(spiel);
    // Höhe der Lava über dem Boden in Pixeln
    this.lava = -250;
    this.bildzahl = 0;
    for (const figur of this.figuren) Object.assign(figur, { blase: null, blase_alter: 0, schutz: 0 });
    this.bestwert = daten_laden().rekorde.lava ?? 0;
  }

  get lava_y() { return this.boden - this.lava; }

  schritt() {
    this.bildzahl++;
    this.lava += TEMPO[0] + (TEMPO[1] - TEMPO[0]) * Math.min(1, this.bildzahl / ANSTIEG);
    // Wer schnell klettert, hängt sie nie ganz ab
    this.lava = Math.max(this.lava, this.boden - v.hoehe - 220);

    for (const figur of this.figuren) {
      if (figur.blase !== null) continue;
      figur.schutz = Math.max(0, figur.schutz - 1);
      const stacheln = this.bewege(figur, this.spiel.eingabe_von(figur.nummer));
      if (!figur.schutz && !v.entwickler &&
          (stacheln || figur.rect.bottom > this.lava_y + 10 || figur.rect.top > v.hoehe)) {
        this.zur_blase(figur);
      }
    }

    const lebende = this.figuren.filter((f) => f.blase === null);
    if (!lebende.length) {
      this.ergebnis = [null, 'Beide sind in der Lava gelandet!'];
      return;
    }

    const oben = lebende.reduce((a, b) => (b.rect.top < a.rect.top ? b : a));
    this.meter = Math.max(this.meter, this.hoehe_von(oben));
    const versatz = Math.max(0, v.kamera_hoehe - oben.rect.top);
    this.welt_weiter(versatz);

    for (const figur of this.figuren) {
      if (figur.blase !== null) this.blase_bewegen(figur, lebende[0], versatz);
    }
  }

  zur_blase(figur) {
    figur.blase = {
      x: figur.rect.centerx,
      y: Math.min(figur.rect.centery, this.lava_y - 60, v.hoehe - 60)
    };
    figur.blase_alter = 0;
    figur.stand_plattform = null;
    this.effekte.spiele('verpasst');
    this.effekte.staub(...figur.rect.midbottom, 20, 'rgb(255,140,40)');
  }

  emote_ort(figur) {
    return figur.blase ? [figur.blase.x, figur.blase.y - 40] : [figur.rect.centerx, figur.rect.top];
  }

  blase_rect(figur) {
    return new Rect(Math.round(figur.blase.x) - 38, Math.round(figur.blase.y) - 38, 76, 76);
  }

  // Die Blase schwebt zum Lebenden und wartet kurz vor ihm
  blase_bewegen(figur, retter, versatz) {
    const b = figur.blase;
    figur.blase_alter++;
    b.y += versatz;
    const dx = retter.rect.centerx - b.x, dy = retter.rect.centery - b.y;
    const weite = Math.hypot(dx, dy);
    if (weite > 130) {
      const schritt = Math.max(2.5, weite * 0.02) / weite;
      b.x += dx * schritt;
      b.y += dy * schritt;
    }
    // Immer im Bild und über der Lava
    b.x = Math.max(40, Math.min(v.breite - 40, b.x));
    b.y = Math.max(40, Math.min(b.y, this.lava_y - 45, v.hoehe - 40));

    if (figur.blase_alter > BLASE_SPERRE && retter.rect.colliderect(this.blase_rect(figur))) {
      // Zurück an der Stelle des Retters, mit einem kleinen Hüpfer
      figur.blase = null;
      figur.setze_platz(retter.rect.centerx, retter.rect.bottom);
      figur.sprungkraft = -9;
      figur.am_boden = false;
      figur.tempo_x = 0;
      figur.schutz = 60;
      this.effekte.spiele('einsteigen');
      this.effekte.sterne(...figur.rect.center);
    }
  }

  zeichnen(ctx) {
    this.zeichne_welt(ctx);
    for (const figur of this.figuren) {
      if (figur.blase !== null) continue;
      figur.zeichnen(ctx);
      figur.zeichne_marke(ctx);
    }
    male_lava(ctx, this.lava_y);
    for (const figur of this.figuren) if (figur.blase !== null) this.zeichne_blase(ctx, figur);
    hoehe_text(ctx, this.meter, this.bestwert);
  }

  zeichne_blase(ctx, figur) {
    const kasten = this.blase_rect(figur);
    const [mx, my] = kasten.center;
    const [x, y, w, h] = merke('zwei-bereich-' + figur.skin, () => sichtbarerBereich(figur.bild));
    const breite = Math.max(1, Math.floor(w * 48 / h));
    ctx.drawImage(figur.bild, x, y, w, h, mx - breite / 2, my - 24, breite, 48);

    // Leicht in der Spielerfarbe getönt; blass, solange man sie nicht holen kann
    ctx.globalAlpha = 0.24;
    kreis(ctx, figur.farbe, mx, my, 35);
    ctx.globalAlpha = figur.blase_alter > BLASE_SPERRE ? 1 : 0.4;
    const quelle = bild(v.blase_bild);
    if (quelle) ctx.drawImage(quelle, kasten.x, kasten.y, 76, 76);
    ctx.globalAlpha = 1;
    klartext(ctx, figur.name, 10, WEISS, mx, kasten.top - 16);
  }
}

// ==========================================
// HEISSE BOMBE (gegeneinander, ein Bildschirm)
// ==========================================

// [x, y, Breite, Typ]: Stufen von etwa 115 Pixeln über dem Boden
const ARENA = [
  [130, 560, 250, 'gras'], [625, 560, 250, 'beweglich'], [1120, 560, 250, 'gras'],
  [390, 445, 220, 'stein'], [890, 445, 220, 'stein'],
  [90, 330, 220, 'gras'], [640, 330, 220, 'gras'], [1190, 330, 220, 'gras'],
  [370, 215, 220, 'stein'], [910, 215, 220, 'stein']
];
// Nach der Übergabe kurz nichts zurückgeben, der Neue ist kurz starr
const UEBERGABE = 60, STARR = 30;

// Die Kugel liegt mit ihrer Mitte auf (x, y)
function male_bombe(ctx, x, y, eilig) {
  const quelle = bild(v.bombe_bild);
  if (!quelle) {
    kreis(ctx, eilig ? 'rgb(200,30,30)' : 'rgb(25,25,35)', x, y, 20);
    return;
  }
  const hoehe = 72, breite = Math.floor(quelle.width * hoehe / quelle.height);
  const fertig = merke('zwei-bombe-' + eilig, () => {
    const c = skaliert(quelle, breite, hoehe, true);
    // Rote Fassung zum Blinken kurz vor dem Knall
    if (eilig) {
      const k = c.getContext('2d');
      k.globalCompositeOperation = 'source-atop';
      k.fillStyle = 'rgba(255,0,0,0.55)';
      k.fillRect(0, 0, breite, hoehe);
    }
    return c;
  });
  const links = x - Math.round(breite * 0.45), oben = y - Math.round(hoehe * 0.69);
  ctx.drawImage(fertig, links, oben);
  // Die Zündschnur funkelt
  kreis(ctx, zufall.choice(['rgb(255,255,210)', 'rgb(255,210,60)']),
    links + Math.round(breite * 0.77), oben + Math.round(hoehe * 0.16), zufall.randint(2, 4));
}

export class Bombe extends Modus {
  static titel = 'Heiße Bombe';
  static ziel = [
    'Einer trägt die Bombe. Berühren gibt sie weiter!',
    'Wer sie beim Knall hat (dann läuft man schneller), verliert.',
    'Ihr spielt 3 Runden. Wer mehr gewinnt, siegt.'
  ];
  static duell = true;

  constructor(spiel) {
    super(spiel);
    this.platten = ARENA.map(([x, y, breite, typ]) => new Plattform(x, y, breite, v.plattform_dicke, typ));
    this.figuren[0].setze_platz(250, v.boden_y);
    this.figuren[1].setze_platz(v.breite - 250, v.boden_y);
    this.traeger = zufall.randint(0, 1);
    this.zeit = bilder(12, 18);
    this.sperre = 0;
    this.starr = 0;
    this.knall = null;
  }

  schritt() {
    for (const p of this.platten) p.aktualisieren(0, 0, 1 / 60);

    for (const figur of this.figuren) {
      let tasten = this.spiel.eingabe_von(figur.nummer);
      const traegt = figur.nummer === this.traeger;
      if (traegt && this.starr) tasten = [false, false, false];
      const war = figur.am_boden;
      figur.lauf(tasten, this.platten, v.boden_y);
      if (traegt) figur.schiebe(figur.tempo_x * 0.2);
      this.spiel.sprung_effekte(figur, war);
    }

    this.sperre = Math.max(0, this.sperre - 1);
    this.starr = Math.max(0, this.starr - 1);
    const [a, b] = this.figuren.map((f) => f.rect.inflate(-10, -20));

    if (!this.sperre && a.colliderect(b)) {
      this.traeger = 1 - this.traeger;
      this.sperre = UEBERGABE;
      this.starr = STARR;
      this.effekte.spiele('karte');
      this.effekte.funken(...this.figuren[this.traeger].rect.midtop);
    }

    this.zeit--;
    // In den letzten Sekunden piept es
    if (this.zeit > 0 && this.zeit <= 5 * v.fps && this.zeit % v.fps === 0) this.effekte.spiele('start');

    this.spiel.himmel.aktualisieren(0, 0);
    this.effekte.aktualisieren();

    if (this.zeit <= 0) {
      const figur = this.figuren[this.traeger];
      this.knall = figur.rect.center;
      this.effekte.spiele('geschafft');
      this.effekte.konfetti(...this.knall);
      this.ergebnis = [1 - this.traeger, t('Die Bombe ist bei {} explodiert!', figur.name)];
    }
  }

  zeichnen(ctx) {
    this.spiel.himmel.zeichnen(ctx);
    for (const p of this.platten) p.zeichnen(ctx);
    for (const figur of this.figuren) {
      figur.zeichnen(ctx);
      figur.zeichne_marke(ctx);
    }
    if (this.knall !== null) {
      for (const [r, farbe] of [[90, 'rgb(255,90,30)'], [60, 'rgb(255,170,40)'], [32, 'rgb(255,240,160)']]) {
        kreis(ctx, farbe, ...this.knall, r);
      }
      return;
    }
    const figur = this.figuren[this.traeger];
    const x = figur.rect.centerx, y = figur.rect.top - 62;
    const sekunden = Math.floor(this.zeit / v.fps) + 1;
    male_bombe(ctx, x, y, sekunden <= 5 && Math.floor(this.zeit / 8) % 2 === 1);
    umrissText(ctx, String(sekunden), 14, WEISS, x + 2, y - 6);
    umrissText(ctx, String(sekunden), 36, FARBEN[this.traeger], v.breite / 2, 88);
  }
}

// ==========================================
// BRÖCKELBODEN (gegeneinander, ein Bildschirm)
// ==========================================

// Oberkanten der Ebenen, dazwischen kommt man mit einem Sprung nach oben
const EBENEN = [220, 350, 480, 610];
const BROCKEN = 130, FUGE = 30;
// Beim ersten Betreten wird Stein sofort zur Fall-Plattform. Wer darauf länger
// als FRIST Schritte stehen bleibt, mit dem fällt sie; wer vorher weggeht, kann
// sie noch einmal benutzen. Dann fällt sie nach HALTBAR Schritten
const FRIST = 45, HALTBAR = 32;
const GLUT = 735;
// Grüne Federn werfen so hoch (Pixel), TNT zündet die Nachbarn nach so vielen Schritten
const FEDER_HOEHE = 290, TNT_LUNTE = 22;
// In Schritten: ab wann Meteore fallen, wie lange sie warnen, ab wann die Lava steigt
const METEORE_AB = 8 * 60, METEOR_WARNUNG = 70, LAVA_AB = 22 * 60;
const LAVA_TEMPO = 0.4, METEOR_TEMPO = 16;

export class Broeckel extends Modus {
  static titel = 'Bröckelboden';
  static ziel = [
    'Stein hält nur kurz! Grün wirft dich hoch.',
    'Meteore fallen, dann steigt die Lava. Kopfsprung!',
    'Ihr spielt 3 Runden. Wer mehr gewinnt, siegt.'
  ];
  static duell = true;

  constructor(spiel) {
    super(spiel);
    // rest: null = heil, sonst Schritte bis zum Einsturz
    this.brocken = [];
    EBENEN.forEach((y, ebene) => {
      // Jede zweite Ebene ist versetzt
      const anzahl = ebene % 2 ? 8 : 9;
      const links = (v.breite - anzahl * (BROCKEN + FUGE) + FUGE) / 2;
      for (let i = 0; i < anzahl; i++) {
        const platte = new Plattform(links + i * (BROCKEN + FUGE), y, BROCKEN, v.plattform_dicke, 'stein');
        this.brocken.push({ platte, rest: null, muerbe: false, belegt: 0, verlassen: false, art: null, ebene, nr: i });
      }
    });
    this.verteile_besondere();
    this.schritte = 0;
    this.glut = GLUT;
    this.meteor = null;
    this.naechster_meteor = METEORE_AB;
    // [Text, Schritte]
    this.ansage = null;
    this.truemmer = [];
    // Herunterfallende Plattformen, nur noch zum Ansehen
    this.stuerzend = [];
    this.figuren[0].setze_platz(430, EBENEN[0]);
    this.figuren[1].setze_platz(v.breite - 430, EBENEN[0]);
    kopfsprung_start(this);
  }

  // Jede Runde anders, aber für beide Seiten gleich (gespiegelt)
  verteile_besondere() {
    EBENEN.forEach((y, ebene) => {
      const reihe = this.brocken.filter((b) => b.ebene === ebene);
      // Auf der obersten Ebene starten die Figuren: dort nichts Besonderes
      if (ebene === 0) return;
      const halb = Math.ceil(reihe.length / 2);
      const feder = zufall.randint(0, halb - 1);
      const tnt = (feder + zufall.randint(1, halb - 1)) % halb;
      const besondere = [[feder, 'feder']];
      if (v.broeckel_tnt) besondere.push([tnt, 'tnt']);
      for (const [i, art] of besondere) {
        reihe[i].art = art;
        reihe[reihe.length - 1 - i].art = art;
      }
    });
  }

  anzuenden(b, lunte) {
    b.rest = b.rest === null ? lunte : Math.min(b.rest, lunte);
  }

  zerbrich(b) {
    const { x, y, w } = b.platte.rect;
    if (b.art === null) this.stuerzend.push({ platte: b.platte, tempo: 0 });
    else for (let i = 0; i < 5; i++) {
      this.truemmer.push({ x: x + i * w / 5, y, tempo: zufall.uniform(0, 2), dreh: zufall.uniform(-1.5, 1.5) });
    }
    this.effekte.staub(x + w / 2, y + 10, 10, 'rgb(150,140,130)');
    if (b.art !== 'tnt') return;
    this.effekte.spiele('verpasst');
    this.effekte.funken(x + w / 2, y);
    this.effekte.staub(x + w / 2, y, 30, 'rgb(255,140,40)');
    for (const n of this.brocken) {
      if (n !== b && n.ebene === b.ebene && Math.abs(n.nr - b.nr) === 1) {
        // Die Explosion reißt sie sofort ganz weg
        this.muerbe_machen(n);
        this.anzuenden(n, TNT_LUNTE);
      }
    }
  }

  // Zweite Stufe: sieht aus wie eine Fall-Plattform
  muerbe_machen(b) {
    b.muerbe = true;
    b.rest = null;
    if (b.art !== null) return;
    b.platte.typ = 'fallend';
    b.platte._bild = null;
  }

  meteore() {
    if (!this.meteor) {
      if (this.schritte < this.naechster_meteor || !this.brocken.length) return;
      const ziel = this.brocken[zufall.randint(0, this.brocken.length - 1)];
      const { x, y, w } = ziel.platte.rect;
      this.meteor = { x: x + w / 2, ziel_y: y, ziel, warnung: METEOR_WARNUNG, y: -40 };
      return;
    }
    const m = this.meteor;
    if (m.warnung > 0) {
      m.warnung--;
      return;
    }
    m.y += METEOR_TEMPO;
    const stein = new Rect(Math.round(m.x) - 22, Math.round(m.y) - 22, 44, 44);
    for (const figur of this.figuren) {
      if (!figur.benommen && stein.colliderect(figur.rect)) {
        figur.durchfall = figur.stand_plattform;
        figur.durchfall_rest = 30;
        figur.stand_plattform = null;
        figur.am_boden = false;
        figur.sprungkraft = 9;
        figur.benommen = 30;
        this.effekte.sterne(...figur.rect.midtop);
      }
    }
    if (m.y < m.ziel_y) return;
    // Eingeschlagen. Die Plattform kann inzwischen schon weg sein
    if (this.brocken.includes(m.ziel)) {
      this.zerbrich(m.ziel);
      this.brocken = this.brocken.filter((b) => b !== m.ziel);
    }
    this.effekte.spiele('landung');
    this.meteor = null;
    // Sie kommen immer schneller
    this.naechster_meteor = this.schritte + Math.max(15, 120 - Math.floor((this.schritte - METEORE_AB) / 12));
  }

  schritt() {
    this.schritte++;
    if (this.schritte === METEORE_AB) this.ansage = ['METEORE!', 120];
    if (this.schritte === LAVA_AB) this.ansage = ['DIE LAVA STEIGT!', 150];
    if (this.ansage && --this.ansage[1] <= 0) this.ansage = null;
    if (this.schritte > LAVA_AB) this.glut = Math.max(0, this.glut - LAVA_TEMPO);

    const platten = this.brocken.map((b) => b.platte);
    const vorher_unten = this.figuren.map((f) => f.rect.bottom);
    for (const figur of this.figuren) {
      let [links, rechts, sprung] = this.spiel.eingabe_von(figur.nummer);
      if (figur.benommen) sprung = false;
      const meine = figur.durchfall_rest ? platten.filter((p) => p !== figur.durchfall) : platten;
      const war = figur.am_boden;
      // Kein Boden: darunter ist nur die Lava
      figur.lauf([links, rechts, sprung], meine, 1e9);
      this.spiel.sprung_effekte(figur, war);
      figur.durchfall_rest = Math.max(0, figur.durchfall_rest - 1);
      figur.benommen = Math.max(0, figur.benommen - 1);
    }
    kopfsprung(this, vorher_unten);

    for (const b of this.brocken) {
      if (b.art !== null) continue;
      const besetzt = this.figuren.some((f) => f.stand_plattform === b.platte);
      if (!besetzt) {
        if (b.muerbe) b.verlassen = true;
        continue;
      }
      if (!b.muerbe) {
        this.muerbe_machen(b);
        this.effekte.staub(...b.platte.rect.midtop, 10, 'rgb(230,140,60)');
      }
      // Zweiter Besuch, oder zu lange stehen geblieben
      if (b.verlassen || ++b.belegt >= FRIST) this.anzuenden(b, b.rest === null ? HALTBAR : b.rest);
    }
    for (const figur of this.figuren) {
      const b = this.brocken.find((q) => q.platte === figur.stand_plattform);
      if (!b || b.art === null) continue;
      this.anzuenden(b, b.rest === null ? HALTBAR : b.rest);
      if (b.art === 'feder') {
        figur.sprungkraft = -Math.sqrt(2 * v.sprungmultiplikator * FEDER_HOEHE);
        figur.stand_plattform = null;
        figur.am_boden = false;
        this.effekte.spiele('einsteigen');
        this.effekte.funken(...figur.rect.midbottom);
      }
    }
    this.meteore();
    // Erst sammeln, dann entfernen: TNT zündet dabei seine Nachbarn
    const kaputt = this.brocken.filter((b) => b.rest !== null && --b.rest <= 0);
    for (const b of kaputt) this.zerbrich(b);
    this.brocken = this.brocken.filter((b) => !kaputt.includes(b));
    for (const teil of this.truemmer) {
      teil.tempo += 0.5;
      teil.y += teil.tempo;
      teil.x += teil.dreh;
    }
    this.truemmer = this.truemmer.filter((teil) => teil.y < v.hoehe);
    for (const teil of this.stuerzend) {
      teil.tempo += 0.5;
      teil.platte.rect.y += Math.round(teil.tempo);
    }
    this.stuerzend = this.stuerzend.filter((teil) => teil.platte.rect.y < v.hoehe);

    this.spiel.himmel.aktualisieren(0, 0);
    this.effekte.aktualisieren();

    const raus = this.figuren.filter((f) => f.rect.bottom >= this.glut + 10);
    if (v.entwickler) {
      for (const figur of raus) figur.hochschleudern();
    } else if (raus.length) {
      this.effekte.spiele('verpasst');
      for (const figur of raus) this.effekte.staub(...figur.rect.midbottom, 20, 'rgb(255,140,40)');
      this.ergebnis = raus.length > 1 ? [null, 'Beide sind gleichzeitig in die Lava gefallen.']
        : [1 - raus[0].nummer, t('{} ist in die Lava gefallen.', raus[0].name)];
    }
  }

  zeichnen(ctx) {
    this.spiel.himmel.zeichnen(ctx, false);
    for (const { platte, rest, art, muerbe } of this.brocken) {
      if (rest === null) {
        platte.zeichnen(ctx);
        male_besonders(ctx, platte.rect, art);
        continue;
      }
      // Warnung: wackeln; Federn und TNT werden dazu rot und rissig
      const alter = 1 - rest / HALTBAR;
      const wackeln = Math.round(Math.sin(rest * 2.1) * (1 + alter * 4));
      const { x, y, w, h } = platte.rect;
      ctx.save();
      ctx.translate(wackeln, Math.round(alter * 5));
      platte.zeichnen(ctx);
      male_besonders(ctx, platte.rect, art);
      if (art !== null) {
        fuelle(ctx, `rgba(255,50,20,${(0.25 + alter * 0.5).toFixed(2)})`, x, y, w, h);
        linie(ctx, SCHATTEN, 3, [[x + w * 0.3, y], [x + w * 0.38, y + h * 0.55], [x + w * 0.3, y + h]]);
        if (alter > 0.5) {
          linie(ctx, SCHATTEN, 3, [[x + w * 0.72, y], [x + w * 0.62, y + h * 0.45], [x + w * 0.7, y + h]]);
        }
      }
      ctx.restore();
    }
    for (const { platte } of this.stuerzend) platte.zeichnen(ctx);
    for (const teil of this.truemmer) {
      if (!maleEigen(ctx, 'Truemmer', teil.x, teil.y, 14, 10)) fuelle(ctx, 'rgb(120,112,105)', teil.x, teil.y, 14, 10);
    }
    for (const figur of this.figuren) {
      figur.zeichnen(ctx);
      figur.zeichne_marke(ctx);
    }
    male_lava(ctx, this.glut);
    const m = this.meteor;
    if (m && m.warnung > 0) {
      // Dahin schlägt er gleich ein
      if (Math.floor(m.warnung / 8) % 2 === 0) {
        linie(ctx, 'rgb(255,50,30)', 5, [[m.x - 30, m.ziel_y - 6], [m.x + 30, m.ziel_y - 6]]);
        umrissText(ctx, '!', 36, 'rgb(255,80,50)', m.x, m.ziel_y - 34);
      }
    } else if (m && !maleEigen(ctx, 'Meteor', m.x - 26, m.y - 48, 52, 70)) {
      kreis(ctx, 'rgb(255,170,40)', m.x, m.y - 26, 16);
      kreis(ctx, 'rgb(255,100,30)', m.x, m.y - 12, 22);
      kreis(ctx, 'rgb(90,60,50)', m.x, m.y, 20);
    }
    if (this.ansage) umrissText(ctx, t(this.ansage[0]), 36, GOLD, v.breite / 2, 90);
  }
}

// Federn und TNT muss man auf einen Blick erkennen
function male_besonders(ctx, { x, y, w, h }, art) {
  if (art === 'feder' && maleEigen(ctx, 'Sprungfeder', x, y, w, h)) return;
  if (art === 'tnt' && maleEigen(ctx, 'TNT', x, y, w, h)) return;
  if (art === 'feder') {
    fuelle(ctx, 'rgb(60,200,90)', x, y, w, h);
    for (const dx of [w * 0.3, w * 0.7]) {
      linie(ctx, WEISS, 4, [[x + dx - 10, y + h - 5], [x + dx, y + 5], [x + dx + 10, y + h - 5]]);
    }
  } else if (art === 'tnt') {
    fuelle(ctx, 'rgb(200,45,40)', x, y, w, h);
    umrissText(ctx, 'TNT', 14, WEISS, x + w / 2, y + h / 2);
  }
}

// ==========================================
// KÖNIG DER PLATTFORM (gegeneinander, ein Bildschirm)
// ==========================================

// [x, y, Breite, Typ], alle mit einem Sprung zu erreichen
const PODESTE = [
  [130, 560, 250, 'gras'], [625, 560, 250, 'gras'], [1120, 560, 250, 'gras'],
  [390, 445, 220, 'stein'], [890, 445, 220, 'stein'],
  [90, 330, 220, 'gras'], [640, 330, 220, 'gras'], [1190, 330, 220, 'gras'],
  [370, 215, 220, 'stein'], [910, 215, 220, 'stein']
];
// In Schritten: so lange bleibt das Gold (am Ende kürzer), so lange wird vorher gewarnt
const WANDERT = 6 * 60, WANDERT_ENDSPURT = 4 * 60, WARNUNG = 90;
// Punkte zum Sieg, Rundenzeit und Endspurt in Sekunden
const ZIELPUNKTE = 30, RUNDENZEIT = 60, ENDSPURT = 15;
// So lange ununterbrochen allein auf Gold, dann zählt es doppelt
const SERIE = 2 * 60;
// Items (Boxhandschuh, Eis, verdrehte Steuerung): Abstand, Liegezeit, Wirkdauer
const ITEM_ALLE = 6 * 60, ITEM_BLEIBT = 7 * 60, FAUST_DAUER = 7 * 60, GEFROREN = 90;
const VERDREHT = 5 * 60;
const GOLDEN = [[245, 190, 40], [255, 232, 130], [170, 115, 10]];
const GOLD_DUNKEL = 'rgb(245,190,40)', GOLD_HELL = 'rgb(255,232,130)';

export class Koenig extends Modus {
  static titel = 'König der Plattform';
  static ziel = [
    'Allein auf Gold gibt Punkte. Wer bleibt, bekommt doppelt!',
    'Boxhandschuh haut weg, Eis friert, Lila verdreht die Steuerung.',
    '30 Punkte oder nach 60 s die meisten. 3 Runden.'
  ];
  static duell = true;

  constructor(spiel) {
    super(spiel);
    this.platten = PODESTE.map(([x, y, breite, typ]) => new Plattform(x, y, breite, v.plattform_dicke, typ));
    this.figuren[0].setze_platz(250, v.boden_y);
    this.figuren[1].setze_platz(v.breite - 250, v.boden_y);
    // Anfangs genau in der Mitte, so ist es für beide gleich weit
    this.gold = 6;
    this.naechstes = null;
    this.rest = WANDERT;
    this.zeit = RUNDENZEIT * v.fps;
    // Je Figur: gesammelte Punkte mal fps
    this.schritte = [0, 0];
    this.auf_gold = [false, false];
    this.serie = [0, 0];
    this.faust = [0, 0];
    this.eis = [0, 0];
    this.verdreht = [0, 0];
    this.stoss = [0, 0];
    this.item = null;
    this.item_in = 3 * 60;
    kopfsprung_start(this);
  }

  punkte(i) { return Math.floor(this.schritte[i] / v.fps); }

  get endspurt() { return this.zeit <= ENDSPURT * v.fps; }

  // 1, mit Serie 2, im Endspurt eins mehr
  faktor(i) { return 1 + (this.serie[i] >= SERIE ? 1 : 0) + (this.endspurt ? 1 : 0); }

  schritt() {
    const vorher_unten = this.figuren.map((f) => f.rect.bottom);
    for (const figur of this.figuren) {
      const i = figur.nummer;
      let [links, rechts, sprung] = this.spiel.eingabe_von(i);
      if (figur.benommen) sprung = false;
      if (this.verdreht[i]) [links, rechts] = [rechts, links];
      if (this.eis[i]) links = rechts = sprung = false;
      const platten = figur.durchfall_rest
        ? this.platten.filter((p) => p !== figur.durchfall) : this.platten;
      const war = figur.am_boden;
      figur.lauf([links, rechts, sprung], platten, v.boden_y);
      this.spiel.sprung_effekte(figur, war);
      // Wegschleudern nach einem Faustschlag, wird langsam schwächer
      if (this.stoss[i]) {
        figur.schiebe(this.stoss[i]);
        this.stoss[i] = Math.abs(this.stoss[i]) < 1.5 ? 0 : this.stoss[i] * 0.93;
      }
      figur.durchfall_rest = Math.max(0, figur.durchfall_rest - 1);
      figur.benommen = Math.max(0, figur.benommen - 1);
      this.eis[i] = Math.max(0, this.eis[i] - 1);
      this.faust[i] = Math.max(0, this.faust[i] - 1);
      this.verdreht[i] = Math.max(0, this.verdreht[i] - 1);
    }
    kopfsprung(this, vorher_unten);
    this.schlagen();
    this.items();

    const platte = this.platten[this.gold];
    this.auf_gold = this.figuren.map((f) => f.am_boden && f.stand_plattform === platte);
    const [a, b] = this.auf_gold;
    const allein = a !== b ? (a ? 0 : 1) : null;
    for (const i of [0, 1]) {
      if (i !== allein) {
        // Beim Hüpfen auf dem Gold bleibt die Serie, erst woanders ist sie weg
        const f = this.figuren[i];
        if (this.auf_gold[i] || (f.am_boden && f.stand_plattform !== platte)) this.serie[i] = 0;
        continue;
      }
      this.serie[i]++;
      if (this.serie[i] === SERIE) this.effekte.spiele('karte');
      const vorher = this.punkte(i);
      this.schritte[i] += this.faktor(i);
      if (this.punkte(i) > vorher) this.effekte.funken(...this.figuren[i].rect.midtop);
    }

    this.spiel.himmel.aktualisieren(0, 0);
    this.effekte.aktualisieren();
    this.zeit--;
    if (this.zeit === ENDSPURT * v.fps) this.effekte.spiele('start');

    const sieger = this.schritte.findIndex((s) => s >= ZIELPUNKTE * v.fps);
    if (sieger >= 0) {
      this.ergebnis = [sieger, t('{} hat zuerst {} Punkte.', this.figuren[sieger].name, ZIELPUNKTE)];
    } else if (this.zeit <= 0) {
      const unterschied = this.punkte(0) - this.punkte(1);
      const erster = unterschied > 0 ? 0 : 1;
      this.ergebnis = unterschied
        ? [erster, t('Zeit um! {} hat mehr Punkte.', this.figuren[erster].name)]
        : [null, 'Zeit um! Beide haben gleich viele Punkte.'];
    } else {
      this.gold_wandert();
    }
  }

  // Mit Faust reicht eine Berührung
  schlagen() {
    for (const i of [0, 1]) {
      const ich = this.figuren[i], er = this.figuren[1 - i];
      if (!this.faust[i]) continue;
      const a = ich.rect, b = er.rect;
      if (a.right + 12 < b.left || b.right + 12 < a.left || a.bottom < b.top || b.bottom < a.top) continue;
      this.faust[i] = 0;
      const richtung = b.centerx >= a.centerx ? 1 : -1;
      this.stoss[1 - i] = 22 * richtung;
      er.sprungkraft = -10;
      er.stand_plattform = null;
      er.am_boden = false;
      er.benommen = 30;
      this.serie[1 - i] = 0;
      this.effekte.spiele('einsteigen');
      this.effekte.sterne(b.centerx, b.centery);
    }
  }

  items() {
    if (this.item) {
      const { x, y } = this.item;
      const i = this.figuren.findIndex((f) => f.rect.left < x + 22 && f.rect.right > x - 22 &&
        f.rect.top < y + 22 && f.rect.bottom > y - 22);
      if (i >= 0) {
        if (this.item.art === 'faust') this.faust[i] = FAUST_DAUER;
        else if (this.item.art === 'frost') this.eis[1 - i] = GEFROREN;
        else this.verdreht[1 - i] = VERDREHT;
        this.effekte.spiele('karte');
        this.effekte.sterne(x, y);
        this.item = null;
        this.item_in = ITEM_ALLE;
      } else if (--this.item.rest <= 0) {
        this.item = null;
        this.item_in = ITEM_ALLE;
      }
      return;
    }
    if (--this.item_in > 0) return;
    // Nicht auf Gold und nicht direkt vor jemandem
    const frei = this.platten.filter((p, i) => i !== this.gold && i !== this.naechstes &&
      !this.figuren.some((f) => f.stand_plattform === p));
    const platte = zufall.choice(frei);
    // Den Handschuh gibt es doppelt so oft
    this.item = { art: zufall.choice(['faust', 'faust', 'frost', 'tausch']),
      x: platte.rect.centerx, y: platte.rect.top - 26, rest: ITEM_BLEIBT };
  }

  gold_wandert() {
    this.rest--;
    if (this.endspurt) this.rest = Math.min(this.rest, WANDERT_ENDSPURT);
    if (this.rest === WARNUNG) {
      // Nicht dorthin, wo gerade jemand steht
      const frei = this.platten.map((p, i) => i).filter((i) => i !== this.gold &&
        !this.figuren.some((f) => f.stand_plattform === this.platten[i]));
      this.naechstes = zufall.choice(frei);
      this.effekte.spiele('start');
    } else if (this.rest <= 0) {
      this.gold = this.naechstes;
      this.naechstes = null;
      this.rest = this.endspurt ? WANDERT_ENDSPURT : WANDERT;
      this.serie = [0, 0];
      this.effekte.spiele('karte');
      this.effekte.sterne(...this.platten[this.gold].rect.midtop);
    }
  }

  zeichnen(ctx) {
    this.spiel.himmel.zeichnen(ctx);
    const blinkt = Math.floor(this.rest / 10) % 2 === 0;
    this.platten.forEach((p, i) => {
      const { x, y, w, h, centerx } = p.rect;
      if (i === this.gold) {
        // Blasser, kurz bevor es weiterzieht
        ctx.globalAlpha = this.naechstes !== null && blinkt ? 0.55 : 1;
        if (!maleEigen(ctx, 'Gold', x, y, w, h)) klotz(ctx, [x, y, w, h], GOLDEN, 5);
        ctx.globalAlpha = 1;
        this.zeichne_krone(ctx, centerx, y + h + 8);
        return;
      }
      p.zeichnen(ctx);
      if (i === this.naechstes) {
        ctx.strokeStyle = blinkt ? GOLD_HELL : GOLD_DUNKEL;
        ctx.lineWidth = 6;
        ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
        this.zeichne_krone(ctx, centerx, y + h + 8 + (blinkt ? 4 : 0));
      }
    });
    if (this.item && (this.item.rest > 90 || Math.floor(this.item.rest / 8) % 2)) {
      const { art, x, y } = this.item;
      const wippen = Math.sin(this.item.rest / 12) * 4;
      ctx.drawImage(item_bild(art), x - 26, y - 26 + Math.round(wippen));
    }
    this.figuren.forEach((figur, i) => {
      figur.zeichnen(ctx);
      figur.zeichne_marke(ctx);
      const r = figur.rect;
      if (this.eis[i]) {
        fuelle(ctx, 'rgba(150,220,255,0.55)', r.x - 6, r.y - 6, r.w + 12, r.h + 8);
      }
      if (this.faust[i]) ctx.drawImage(item_bild('faust'), r.right - 8, r.centery - 18, 36, 36);
      if (this.verdreht[i]) ctx.drawImage(item_bild('tausch'), r.centerx - 18, r.top - 78, 36, 36);
      if (this.auf_gold[i] && !this.auf_gold[1 - i] && this.faktor(i) > 1) {
        umrissText(ctx, `x${this.faktor(i)}`, 20, GOLD_HELL, r.centerx, r.top - 55);
      }
    });
    this.zeichne_stand(ctx);
  }

  zeichne_krone(ctx, x, y) {
    if (maleEigen(ctx, 'Krone', x - 21, y - 4, 42, 30)) return;
    for (const [farbe, rand] of [[SCHATTEN, 3], [GOLD_DUNKEL, 0]]) {
      ctx.fillStyle = farbe;
      ctx.beginPath();
      [[-18 - rand, -rand], [-9, 9], [0, -3 - rand], [9, 9], [18 + rand, -rand],
        [14 + rand, 22 + rand], [-14 - rand, 22 + rand]]
        .forEach(([dx, dy], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
      ctx.fill();
    }
  }

  // Links und rechts je ein Balken, in der Mitte die Restzeit
  zeichne_stand(ctx) {
    this.figuren.forEach((figur, i) => {
      // Rechts davon liegen Pause- und Vollbild-Knopf
      const x = i ? 1020 : 170, w = 310;
      fuelle(ctx, SCHATTEN, x - 4, 8, w + 8, 66);
      klartext(ctx, `${figur.name}  ${this.punkte(i)}/${ZIELPUNKTE}`, 16, figur.farbe, x + w / 2, 18);
      fuelle(ctx, 'rgb(60,62,72)', x, 46, w, 20);
      fuelle(ctx, figur.farbe, x, 46, w * Math.min(1, this.schritte[i] / (ZIELPUNKTE * v.fps)), 20);
    });
    umrissText(ctx, String(Math.ceil(Math.max(0, this.zeit) / v.fps)), 20,
      this.endspurt ? 'rgb(255,110,90)' : WEISS, v.breite / 2, 90);
    if (this.auf_gold[0] && this.auf_gold[1]) {
      umrissText(ctx, t('BESETZT!'), 14, 'rgb(255,110,90)', v.breite / 2, 122);
    } else if (this.endspurt && this.zeit > (ENDSPURT - 3) * v.fps) {
      umrissText(ctx, t('ENDSPURT! Mehr Punkte!'), 24, GOLD_HELL, v.breite / 2, 140);
    }
  }
}

// ==========================================
// SCHALTER UND TOR (zusammen, ein Bildschirm)
// ==========================================

// Den Turm baut turm_bau.js, jedes Mal anders. Hier laufen die Knöpfe:
// halten (nur solange man darauf steht), fest (Hebel), uhr (noch kurz danach),
// doppel (alle gleichzeitig, dann für immer), helfer (zeigt alles darunter)
const SCHALTER = 100;
// Ab diesem Höhenunterschied der Figuren zoomt die Kamera raus
const ZOOM_AB = 560, ZOOM_MIN = 0.45;

export class Tor extends Modus {
  static titel = 'Schalter und Tor';
  static ziel = [
    'Farbige Knöpfe zeigen Plattformen ihrer Farbe.',
    'Knopf: draufbleiben. Hebel: bleibt. Uhr: kurz. 2x: zusammen.',
    'Weiß holt den anderen hoch. Beide müssen ins Ziel!'
  ];
  static rekord = 'tor_normal';
  static zeitrekord = true;

  constructor(spiel) {
    super(spiel);
    // So weit ist die Kamera nach oben gefahren
    this.kamera = 0;
    this.zoom = 1;
    this.schritte = 0;
    Object.assign(this, baue_turm());
    this.etagen = this.boeden.length - 1;
    // Der oberste Boden ist das Ziel
    for (const p of this.feste) if (p.stufe_h === this.boeden[this.etagen]) p.typ = 'ziel';
    // Höchster Boden, auf dem die Figur schon stand
    this.erreicht = [0, 0];
    // Höhe, auf der jede Figur zuletzt stand: danach richtet sich die Kamera
    this.stand_hoehe = [0, 0];
    this.figuren[0].setze_platz(470, v.boden_y);
    this.figuren[1].setze_platz(1030, v.boden_y);
  }

  get boden() { return v.boden_y + this.kamera; }

  boden_von(k) { return this.boden - this.boeden[k]; }

  // Waren schon beide darüber, bleiben die Plattformen für immer
  fest(k) { return Math.min(...this.erreicht) > k; }

  get dauer() { return Math.max(1, Math.round(this.schritte * 10 / v.fps)); }

  get alle_platten() { return [...this.feste, ...this.gruppen.flatMap((g) => g.platten)]; }

  get platten() {
    return [...this.feste, ...this.gruppen.flatMap((g) => (g.offen ? g.platten : []))];
  }

  // Nach Stacheln zurück auf den höchsten Boden, den man schon erreicht hat
  zurueck_setzen(figur) {
    this.effekte.spiele('verpasst');
    this.effekte.staub(...figur.rect.midbottom, 16, 'rgb(255,90,60)');
    figur.setze_platz(470 + figur.nummer * 560, this.boden_von(this.erreicht[figur.nummer]));
    figur.stand_plattform = null;
    figur.sprungkraft = 0;
  }

  schritt() {
    this.schritte++;
    for (const p of this.alle_platten) p.aktualisieren(0, 0, 1 / 60);

    const platten = this.platten;
    for (const figur of this.figuren) {
      const war = figur.am_boden;
      const stacheln = figur.lauf(this.spiel.eingabe_von(figur.nummer), platten, this.boden);
      this.spiel.sprung_effekte(figur, war);
      if (stacheln) this.zurueck_setzen(figur);
    }

    this.figuren.forEach((figur, i) => {
      for (let k = this.etagen; k > this.erreicht[i]; k--) {
        if (!figur.am_boden || figur.rect.bottom !== this.boden_von(k)) continue;
        const war_fest = this.fest(k - 1);
        this.erreicht[i] = k;
        if (!war_fest && this.fest(k - 1)) {
          this.effekte.spiele('meilenstein');
          this.effekte.sterne(...figur.rect.midbottom);
        }
        break;
      }
    });
    this.schalte();

    const oben = this.boden_von(this.etagen);
    const gewonnen = this.figuren.every((f) => f.am_boden && f.rect.bottom === oben);
    const versatz = this.kamera_folgen();
    this.spiel.himmel.aktualisieren(versatz, this.kamera);
    this.effekte.aktualisieren(versatz);
    if (gewonnen) {
      this.effekte.konfetti(v.breite / 2, this.boden_von(this.etagen));
      this.ergebnis = [null, 'Beide haben das Ziel erreicht!'];
    }
  }

  // Welche Knöpfe sind gedrückt, welche Plattformen sind da?
  schalte() {
    const helfen = new Set();
    for (const knopf of this.knoepfe) {
      const y = this.boden - knopf.h;
      const war = knopf.gedrueckt;
      knopf.gedrueckt = this.figuren.some((f) => f.am_boden && f.rect.bottom === y &&
        Math.abs(f.rect.centerx - knopf.x) <= SCHALTER / 2 + 10);
      if (knopf.gedrueckt && !war && !this.fest(knopf.abschnitt)) this.effekte.spiele('karte');
      if (knopf.gedrueckt && knopf.art === 'helfer') helfen.add(knopf.abschnitt);
    }
    for (const g of this.gruppen) {
      const meine = this.knoepfe.filter((q) => q.gruppe === g);
      if (meine.some((q) => q.art === 'fest' && q.gedrueckt)) g.an = true;
      const doppel = meine.filter((q) => q.art === 'doppel');
      if (doppel.length && !g.an && doppel.every((q) => q.gedrueckt)) {
        g.an = true;
        this.effekte.spiele('meilenstein');
      }
      if (meine.some((q) => q.art === 'uhr' && q.gedrueckt)) g.rest = UHR_DAUER;
      else g.rest = Math.max(0, g.rest - 1);
      // In den letzten drei Sekunden tickt sie
      if (g.rest > 0 && g.rest <= 3 * v.fps && g.rest % v.fps === 0) this.effekte.spiele('start');
      g.offen = g.an || g.rest > 0 || meine.some((q) => q.art === 'halten' && q.gedrueckt) ||
        helfen.has(g.abschnitt) || this.fest(g.abschnitt);
    }
  }

  // Die Kamera bleibt in der Mitte zwischen beiden, aber nicht unter der Wiese.
  // Damit sie nicht wackelt, zählt beim Springen die Höhe, auf der man zuletzt
  // stand. Nur wer deutlich darunter fällt, nimmt sie gleich mit
  kamera_folgen() {
    this.figuren.forEach((figur, i) => {
      const hoehe = this.boden - figur.rect.bottom;
      if (figur.am_boden || hoehe < this.stand_hoehe[i] - 150) this.stand_hoehe[i] = hoehe;
    });
    const [a, b] = this.stand_hoehe;
    const zoom = Math.max(ZOOM_MIN, Math.min(1, ZOOM_AB / Math.max(1, Math.abs(a - b))));
    this.zoom += (zoom - this.zoom) * 0.04;
    if (Math.abs(zoom - this.zoom) < 0.005) this.zoom = zoom;

    const weg = v.hoehe / 2 - (this.boden - (a + b) / 2 - 40);
    const tempo = Math.abs(weg) > 300 ? 30 : 12;
    let versatz = Math.abs(weg) < 8 ? 0 : Math.round(weg * 0.07);
    versatz = Math.max(-this.kamera, Math.max(-tempo, Math.min(tempo, versatz)));
    if (versatz) {
      this.kamera += versatz;
      for (const figur of this.figuren) figur.verschieben(versatz);
      for (const p of this.alle_platten) {
        p.rect.y += versatz;
      }
    }
    return versatz;
  }

  // Wo ein Punkt der Welt beim Zoomen auf dem Bildschirm landet
  auf_schirm(x, y) {
    return [v.breite / 2 + (x - v.breite / 2) * this.zoom, v.hoehe / 2 + (y - v.hoehe / 2) * this.zoom];
  }

  emote_ort(figur) { return this.auf_schirm(figur.rect.centerx, figur.rect.top); }

  zeichnen(ctx) {
    this.spiel.himmel.zeichnen(ctx, false);
    ctx.save();
    ctx.translate(v.breite / 2, v.hoehe / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-v.breite / 2, -v.hoehe / 2);
    this.spiel.himmel.zeichne_boden(ctx);
    for (const p of this.feste) p.zeichnen(ctx);
    for (let k = 1; k <= this.etagen; k++) {
      umrissText(ctx, `${this.boeden[k] / v.pixel_pro_meter} m`, 14, GOLD, 40, this.boden_von(k) + 14);
    }
    for (const g of this.gruppen) this.zeichne_gruppe(ctx, g);
    for (const knopf of this.knoepfe) this.zeichne_knopf(ctx, knopf);
    for (const figur of this.figuren) {
      figur.zeichnen(ctx);
      figur.zeichne_marke(ctx);
    }
    ctx.restore();
    const meter = Math.trunc(Math.max(...this.figuren.map(
      (f) => this.boden - f.rect.bottom)) / v.pixel_pro_meter);
    umrissText(ctx, t('Zeit: {} s', Math.floor(this.schritte / v.fps)), 16, GOLD, 150, 30);
    umrissText(ctx, t('Höhe: {} / {} m', Math.max(0, meter),
      this.boeden[this.etagen] / v.pixel_pro_meter), 14, WEISS, 150, 58);
  }

  // Plattformen einer Farbe: da oder nur als Umriss, mit ihrer Nummer
  zeichne_gruppe(ctx, g) {
    for (const p of g.platten) {
      const { x, y, w, h } = p.rect;
      if (g.offen) {
        p.zeichnen(ctx);
        ctx.globalAlpha = 0.75;
        fuelle(ctx, g.farbe, x, y, w, h);
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.22;
        fuelle(ctx, g.farbe, x, y, w, h);
        ctx.globalAlpha = 1;
        ctx.setLineDash([12, 8]);
        ctx.strokeStyle = g.farbe;
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
        ctx.setLineDash([]);
      }
      // Läuft eine Uhr, sieht man die restlichen Sekunden
      const text = g.rest > 0 && !g.an && !this.fest(g.abschnitt)
        ? `${g.nr}: ${Math.ceil(g.rest / v.fps)}` : String(g.nr);
      klartext(ctx, text, 14, WEISS, x + w / 2, y + 7);
    }
  }

  // Knopf, Hebel, Uhr, Doppelknopf oder der weiße Helfer
  zeichne_knopf(ctx, knopf) {
    const { art, x, gruppe } = knopf;
    const boden = this.boden - knopf.h;
    const farbe = gruppe ? gruppe.farbe : WEISS;
    const an = knopf.gedrueckt || ((art === 'fest' || art === 'doppel') && gruppe.an);
    // Eigenes Bild: je Art eines, gedrückt sitzt es tiefer. Farbe und Nummer
    // zeigt weiter das Schildchen darunter
    const name = { fest: 'Hebel', uhr: 'Knopf_Uhr', doppel: 'Knopf_Doppel', helfer: 'Knopf_Helfer' }[art] ?? 'Knopf_Halten';
    const hat_an = art === 'fest' && an && eigen('Hebel_An');
    if (maleEigen(ctx, hat_an ? 'Hebel_An' : name, x - 50, boden - 60 + (an && art !== 'fest' ? 8 : 0), 100, 60,
      art === 'fest' && an && !hat_an)) {
      // fertig
    } else if (art === 'fest') {
      // Ein Hebel, der nach dem Berühren umgelegt bleibt
      const spitze = [x + (an ? 30 : -30), boden - 46];
      linie(ctx, SCHATTEN, 12, [[x, boden - 6], spitze]);
      linie(ctx, WEISS, 5, [[x, boden - 6], spitze]);
      kreis(ctx, SCHATTEN, ...spitze, 13);
      kreis(ctx, farbe, ...spitze, 10);
      fuelle(ctx, SCHATTEN, x - 31, boden - 13, 62, 13);
      fuelle(ctx, farbe, x - 28, boden - 10, 56, 10);
    } else {
      const hoch = an ? 6 : 14;
      fuelle(ctx, SCHATTEN, x - SCHALTER / 2 - 3, boden - hoch - 3, SCHALTER + 6, hoch + 3);
      fuelle(ctx, farbe, x - SCHALTER / 2, boden - hoch, SCHALTER, hoch);
    }
    if (eigen(name)) {
      // Das eigene Bild zeigt schon alles
    } else if (art === 'uhr') {
      const y = boden - 44;
      kreis(ctx, SCHATTEN, x, y, 20);
      kreis(ctx, farbe, x, y, 17);
      kreis(ctx, WEISS, x, y, 13);
      linie(ctx, SCHATTEN, 3, [[x, y - 10], [x, y], [x + 7, y + 3]]);
    } else if (art === 'doppel') {
      umrissText(ctx, '2x', 20, farbe, x, boden - 40);
    } else if (art === 'helfer') {
      // Pfeil nach unten: holt den anderen hoch
      linie(ctx, SCHATTEN, 10, [[x - 14, boden - 44], [x, boden - 28], [x + 14, boden - 44]]);
      linie(ctx, WEISS, 5, [[x - 14, boden - 44], [x, boden - 28], [x + 14, boden - 44]]);
    }
    if (!gruppe) return;
    fuelle(ctx, SCHATTEN, x - 18, boden + 2, 36, 24);
    fuelle(ctx, farbe, x - 15, boden + 5, 30, 18);
    klartext(ctx, String(gruppe.nr), 14, WEISS, x + 1, boden + 7);
  }
}

// ==========================================
// SCHATTEN-PARKOUR (gegeneinander, ein Bildschirm)
// ==========================================

// Ein Weg für beide: Start in einer unteren Ecke, Ziel schräg gegenüber oben
const STUFE_BREITE = 70, ZIEL_BREITE = 120, START_BREITE = 180;
const ZIEL_MITTE = 1410, ZIEL_HOEHE = 170;
// Nur die erste Stufe erreicht man vom Start, alle anderen liegen höher
const STUFE_UNTEN = 600, STUFE_TIEF = 530;
// In Schritten: so lange sieht man am Anfang alles, so oft blitzt es danach,
// so lange dauert das (jedes Mal etwas länger, so wird jede Runde fertig)
const MERKZEIT = 3 * 60, ALLE = 11 * 60, BLITZ = 24, LAENGER = 6;

// Wie weit man höchstens springen kann, wenn das Ziel "hoch" Pixel höher liegt
function sprungweite(hoch) {
  const a = -v.sprungkraft + v.sprungmultiplikator / 2, g = v.sprungmultiplikator;
  const bilder_in_der_luft = (a + Math.sqrt(a * a - 2 * g * hoch)) / g;
  return v.bewegung * bilder_in_der_luft + 70;
}

const schaffbar = ([x1, y1], [x2, y2]) => y1 - y2 <= 100 &&
  Math.abs(x2 - x1) >= 130 && Math.abs(x2 - x1) <= sprungweite(y1 - y2) - 35;

// [Mitte, Oberkante] je Stufe, zuletzt das Ziel. Start links; gespiegelt wird später
function zufalls_weg() {
  const ziel = [ZIEL_MITTE, ZIEL_HOEHE];
  for (;;) {
    const weg = [[zufall.randint(280, 350), STUFE_UNTEN]];
    for (let versuch = 0; versuch < 200 && weg.length <= 13; versuch++) {
      const [x, y] = weg[weg.length - 1];
      if (weg.length >= 9 && schaffbar([x, y], ziel)) return [...weg, ziel];
      // Meist hoch, manchmal auf gleicher Höhe oder wieder runter
      const art = zufall.randint(0, 9);
      const dy = art < 5 ? -zufall.randint(60, 100)
        : art < 7 ? zufall.randint(-30, 30) : zufall.randint(60, 140);
      // Meist Richtung Ziel, manchmal zurück
      const dx = zufall.randint(135, 250) * (zufall.randint(0, 3) ? 1 : -1);
      const neu = [x + dx, y + dy];
      if (neu[0] < 240 || neu[0] > 1420 || neu[1] < ZIEL_HOEHE || neu[1] > STUFE_TIEF) continue;
      if (!schaffbar([x, y], neu)) continue;
      // Nicht auf oder dicht neben eine andere Stufe
      if ([...weg, ziel].some(([a, b]) => Math.abs(a - neu[0]) < 160 && Math.abs(b - neu[1]) < 120)) continue;
      weg.push(neu);
    }
  }
}

export class Schatten extends Modus {
  static titel = 'Schatten-Parkour';
  static ziel = [
    'Merkt euch den Weg: Die Plattformen verschwinden!',
    'Unten ist Lava: Wer reinfällt, verliert!',
    'Wer zuerst oben im Ziel steht, gewinnt. 3 Runden.'
  ];
  static duell = true;

  constructor(spiel) {
    super(spiel);
    // Mal andersherum: Start rechts, Ziel links
    const gespiegelt = zufall.randint(0, 1) === 1;
    const x = (wert) => (gespiegelt ? v.breite - wert : wert);
    const weg = zufalls_weg().map(([mitte, y]) => [x(mitte), y]);
    this.stufen = weg.slice(0, -1).map(([mitte, y]) =>
      new Plattform(mitte - STUFE_BREITE / 2, y, STUFE_BREITE, v.plattform_dicke, 'stein'));
    const [ziel_x, ziel_y] = weg[weg.length - 1];
    this.ziel_platte = new Plattform(ziel_x - ZIEL_BREITE / 2, ziel_y, ZIEL_BREITE, v.plattform_dicke, 'ziel');
    this.schritte = 0;
    // Beide starten auf derselben Plattform in der Ecke, darunter ist nur Lava
    this.start_platte = new Plattform(x(START_BREITE / 2) - START_BREITE / 2, v.boden_y,
      START_BREITE, v.plattform_dicke, 'gras');
    this.figuren.forEach((figur, i) => figur.setze_platz(x(50 + i * 50), v.boden_y));
  }

  // Sind die Stufen gerade zu sehen?
  get sichtbar() {
    if (this.ergebnis !== null) return true;
    if (this.spiel.zustand === 'erklaerung') return false;
    const danach = this.schritte - MERKZEIT;
    if (danach < 0) return true;
    const nummer = Math.floor(danach / ALLE);
    return nummer > 0 && danach % ALLE < BLITZ + nummer * LAENGER;
  }

  schritt() {
    this.schritte++;
    const platten = [this.start_platte, ...this.stufen, this.ziel_platte];
    for (const figur of this.figuren) {
      const war = figur.am_boden;
      // Während der Merkzeit steht man still
      const tasten = this.schritte < MERKZEIT ? [false, false, false] : this.spiel.eingabe_von(figur.nummer);
      figur.lauf(tasten, platten, 1e9);
      this.spiel.sprung_effekte(figur, war);
    }
    this.spiel.himmel.aktualisieren(0, 0);
    this.effekte.aktualisieren();

    const raus = this.figuren.filter((f) => f.rect.bottom >= GLUT + 10);
    if (v.entwickler) {
      for (const figur of raus) figur.hochschleudern();
    } else if (raus.length) {
      this.effekte.spiele('verpasst');
      for (const figur of raus) this.effekte.staub(...figur.rect.midbottom, 20, 'rgb(255,140,40)');
      this.ergebnis = raus.length > 1 ? [null, 'Beide sind gleichzeitig in die Lava gefallen.']
        : [1 - raus[0].nummer, t('{} ist in die Lava gefallen.', raus[0].name)];
      return;
    }

    const oben = this.figuren.filter((f) => f.stand_plattform === this.ziel_platte);
    if (!oben.length) return;
    this.effekte.konfetti(...this.ziel_platte.rect.midtop);
    this.ergebnis = oben.length > 1 ? [null, 'Beide waren gleichzeitig im Ziel.']
      : [oben[0].nummer, t('{} war zuerst im Ziel.', oben[0].name)];
  }

  zeichnen(ctx) {
    this.spiel.himmel.zeichnen(ctx, false);
    this.start_platte.zeichnen(ctx);
    this.ziel_platte.zeichnen(ctx);
    const [x, y] = this.ziel_platte.rect.midtop;
    // Die Zielfahne
    if (!maleEigen(ctx, 'Zielfahne', x - 3, y - 92, 52, 92)) {
      fuelle(ctx, SCHATTEN, x - 3, y - 92, 6, 92);
      fuelle(ctx, GOLD, x + 3, y - 92, 46, 28);
    }
    umrissText(ctx, t('ZIEL'), 14, GOLD, x, y + 36);
    const sichtbar = this.sichtbar;
    if (sichtbar) for (const p of this.stufen) p.zeichnen(ctx);
    for (const figur of this.figuren) {
      figur.zeichnen(ctx);
      figur.zeichne_marke(ctx);
    }
    male_lava(ctx, GLUT);
    if (sichtbar && this.ergebnis === null && this.spiel.zustand !== 'erklaerung' &&
        this.schritte < MERKZEIT) {
      const rest = Math.ceil((MERKZEIT - this.schritte) / v.fps);
      umrissText(ctx, `${t('MERKEN!')} ${rest}`, 20, GOLD, v.breite / 2, 50);
    }
  }
}

// Die Modi im Menü; MINIGAMES stehen dort unter "Minigames"
export const MODI = [Seil, Wettrennen];
export const MINIGAMES = [Lava, Bombe, Broeckel, Koenig, Tor, Schatten];
