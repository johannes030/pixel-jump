// Die Spielmodi zu zweit (zweispieler_modi.py). Ein neues Minigame ist eine
// Klasse von Modus (partie.js), die unten in MINIGAMES eingetragen wird.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { uhr } from '../kern/uhr.js';
import { zufall } from '../kern/zufall.js';
import { Rect } from '../kern/rect.js';
import { bild, merke, skaliert } from '../kern/assets.js';
import { flaeche, fuelle, umrissText, sichtbarerBereich, GOLD, WEISS } from '../kern/grafik.js';
import { Plattform } from '../spiel/plattform.js';
import { Modus, KletterModus } from './partie.js';
import { FARBEN, klartext, daten_laden } from './daten.js';
import { seil_text } from './tasten.js';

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
  static get extra() { return seil_text(); }
  static rekord = 'seil';
  static ziehen = true;

  constructor(spiel) {
    super(spiel);
    for (const figur of this.figuren) {
      Object.assign(figur, { haengt: false, zug_x: 0, vx: 0, seil: LAENGE });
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
        stacheln = this.pendeln(figur, partner, eingaben[i], eingaben[1 - i]);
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
        figur.seil = LAENGE;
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
  pendeln(figur, partner, tasten, ziehen) {
    // Steht der Partner nicht mehr, fällt man normal weiter
    if (!partner.am_boden) {
      figur.haengt = false;
      figur.zug_x = figur.vx;
      return false;
    }

    figur.vx += (tasten[1] - tasten[0]) * 0.35;
    figur.vx *= 0.992;
    figur.sprungkraft = (figur.sprungkraft + v.sprungmultiplikator) * 0.995;

    // Einholen mit der Zieh-Taste
    if (ziehen[3]) figur.seil = Math.max(50, figur.seil - 3);

    const vorher_unten = figur.rect.bottom;
    figur.schiebe(figur.vx);
    if (figur.x === 0 || figur.x === v.breite - figur.rect.width) figur.vx = 0;

    figur.y += figur.sprungkraft;
    figur.rect.y = Math.round(figur.y);

    // Das Seil federt zurück und bremst die Bewegung nach außen
    const dx = figur.rect.centerx - partner.rect.centerx;
    const dy = figur.rect.centery - partner.rect.centery;
    const weite = Math.hypot(dx, dy);
    if (weite > figur.seil) {
      const nx = dx / weite, ny = dy / weite;
      const aussen = figur.vx * nx + figur.sprungkraft * ny;
      const zurueck = (weite - figur.seil) * 0.03 + Math.max(0, aussen) * 0.12;
      figur.vx -= nx * zurueck;
      figur.sprungkraft -= ny * zurueck;
    }

    // Ganz eingeholt: hochklettern
    if (figur.seil <= 60 && weite < 110) {
      figur.haengt = false;
      figur.setze_platz(partner.rect.centerx, partner.rect.bottom);
      figur.sprungkraft = -6;
      figur.am_boden = false;
      figur.stand_plattform = null;
      this.effekte.spiele('absetzen');
      return false;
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
    linie(ctx, 'rgb(40,25,15)', 8, punkte);
    linie(ctx, farbe, 4, punkte);
    for (const figur of this.figuren) figur.zeichne_marke(ctx);
    hoehe_text(ctx, this.meter, this.bestwert);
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
    for (const figur of this.figuren) {
      figur.effekte_rest = { frost: 0, tausch: 0, sprung: 0 };
      // Nach einem Kopfsprung fällt man durch diese Plattform
      figur.durchfall = null;
      figur.durchfall_rest = 0;
      figur.benommen = 0;
    }
    // Liste aus [Art, Plattform]
    this.items = [];
    this.naechstes_item = bilder(2, 4);
    this.kopfsprung_pause = 0;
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

    this.kopfsprung(vorher_unten);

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

  kopfsprung(vorher_unten) {
    this.kopfsprung_pause = Math.max(0, this.kopfsprung_pause - 1);

    for (const oben of this.figuren) {
      const unten = this.figuren[1 - oben.nummer];
      if (this.kopfsprung_pause === 0 && oben.sprungkraft > 1 &&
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
        this.kopfsprung_pause = 30;
        this.effekte.spiele('einsteigen');
        this.effekte.sterne(...unten.rect.midtop);
        return;
      }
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
    this.zeichne_lava(ctx);
    for (const figur of this.figuren) if (figur.blase !== null) this.zeichne_blase(ctx, figur);
    hoehe_text(ctx, this.meter, this.bestwert);
  }

  zeichne_lava(ctx) {
    const oben = Math.round(this.lava_y);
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

// Die Modi im Menü; MINIGAMES stehen dort unter "Minigames"
export const MODI = [Seil, Wettrennen];
export const MINIGAMES = [Lava, Bombe];
