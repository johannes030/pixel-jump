// Plattformen und ihr Manager: Erzeugen der Welt, Schwierigkeit,
// Meilensteine und Challenges (plattform.py).
//
// Die Reihenfolge der Zufallsaufrufe entspricht genau dem Python-Original:
// nur so gibt ein Turm-Code denselben Turm. Wer hier die Erzeugung ändert,
// erhöht VERSION in turm_daten.js.

import { v } from '../kern/variabel.js';
import { Rect, pyRound } from '../kern/rect.js';
import { zufall } from '../kern/zufall.js';
import { bild, merke, textur } from '../kern/assets.js';
import { flaeche } from '../kern/grafik.js';
import * as skins from '../kern/skins.js';
import { uhr } from '../kern/uhr.js';
import { ist_schnee } from './wetter.js';

// Bereich der PNG-Datei, in dem die Plattform liegt
export const BILD_AUSSCHNITT = [136, 135, 1456, 305];

// So weit ragen die Stacheln über die Plattform
export const STACHEL_HOEHE = 18;

export function ladeEis(breite, hoehe) {
  if (bild(v.textur_eis)) return textur(v.textur_eis, breite, hoehe);
  return merke(`eis|${breite}|${hoehe}`, () => {
    const c = flaeche(breite, hoehe);
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(150,215,245)';
    ctx.fillRect(0, 0, breite, hoehe);
    ctx.fillStyle = 'rgb(240,250,255)';
    ctx.fillRect(0, 0, breite, 8);
    ctx.strokeStyle = 'rgb(80,140,190)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, breite - 2, hoehe - 2);
    return c;
  });
}

// Die Statue am Meilenstein ist die gerade getragene Figur aus Stein
export function ladeStatue(skin = v.skin) {
  return merke(`statue|${skins.schluessel(skin)}`, () => {
    const f = skins.figur(skin).bild;
    const quelle = f.getContext('2d').getImageData(0, 0, f.width, f.height).data;
    let l = f.width, o = f.height, r = 0, u = 0;
    for (let y = 0; y < f.height; y++) {
      for (let x = 0; x < f.width; x++) {
        if (quelle[(y * f.width + x) * 4 + 3] >= 20) {
          l = Math.min(l, x); r = Math.max(r, x); o = Math.min(o, y); u = Math.max(u, y);
        }
      }
    }
    const fw = Math.max(1, r - l + 1), fh = Math.max(1, u - o + 1);
    const hoehe = 64;
    const breite = Math.min(55, Math.max(1, Math.floor(fw * hoehe / fh)));
    const grau = flaeche(breite, hoehe);
    const g = grau.getContext('2d');
    g.drawImage(f, l, o, fw, fh, 0, 0, breite, hoehe);
    // Aus jeder Farbe wird ein Grauton
    const daten = g.getImageData(0, 0, breite, hoehe);
    const d = daten.data;
    for (let i = 0; i < d.length; i += 4) {
      const w = 75 + Math.floor((d[i] * 30 + d[i + 1] * 59 + d[i + 2] * 11) * 60 / 10000);
      d[i] = d[i + 1] = w;
      d[i + 2] = Math.min(255, w + 8);
    }
    g.putImageData(daten, 0, 0);

    const statue = flaeche(55, 75);
    const ctx = statue.getContext('2d');
    ctx.drawImage(grau, 27 - (breite >> 1), 66 - hoehe);
    // Sockel
    ctx.fillStyle = 'rgb(60,62,72)';
    ctx.fillRect(6, 65, 43, 10);
    ctx.fillStyle = 'rgb(135,138,150)';
    ctx.fillRect(8, 67, 39, 6);
    ctx.fillStyle = 'rgb(185,188,198)';
    ctx.fillRect(8, 67, 39, 2);
    return statue;
  });
}

// Linker und rechter Wendepunkt einer beweglichen Plattform
// weite: Fahrweg je Seite, rand: Abstand zum Bildschirmrand
export function bewegungs_grenzen(mitte, breite, weite = v.bewegung_weite, rand = 20) {
  return [
    Math.max(rand, mitte - weite),
    Math.min(v.breite - breite - rand, mitte + weite)
  ];
}

// Gesamte Fläche, die eine Plattform erreichen kann
export function bewegungs_bereich(rect, typ, mitte, weite, rand) {
  if (typ !== 'beweglich') return rect.copy();
  const [links, rechts] = bewegungs_grenzen(mitte, rect.width, weite, rand);
  return new Rect(links, rect.y, rechts - links + rect.width, rect.height);
}

const TEXTUREN = {
  gras: 'textur_gras', start: 'textur_start', ziel: 'textur_ziel',
  stein: 'textur_stein', stacheln: 'textur_stacheln', fallend: 'textur_fallend',
  beweglich: 'textur_beweglich'
};

// Typen: gras, stein, start, ziel, stacheln, fallend, beweglich, eis
export class Plattform {
  constructor(x, y, breite, hoehe, typ = 'gras', meter = 0,
    { checkpoint = false, meilenstein = false, rng = zufall, weite, rand } = {}) {
    this.weite = weite;
    this.rand = rand;
    this.rect = new Rect(x, y, breite, hoehe);
    this.typ = typ;
    this.meter = meter;
    this.checkpoint = checkpoint;
    this.meilenstein = meilenstein;

    // Merker, damit es jede Belohnung nur einmal gibt
    this.belohnt = false;
    this.meilenstein_belohnt = false;
    this.event_belohnt = false;
    this.challenge_dauer = 0;

    this.x = x;
    this.mitte = x;
    this.richtung = rng.choice([-1, 1]);

    // Bewegung für den Spieler
    this.bewegung_x = 0;
    this.bewegung_y = 0;

    this.fall_start = null;
    this.fall_speed = 0;
    this.fall_rest = 0;

    this.deko = null;
    this.fahne = null;
    this._bild = null;

    if (meilenstein) {
      this.deko = ladeStatue();
      this.fahne = textur(v.bild_fahne, 40, 60);
    } else if (checkpoint) {
      this.deko = textur(v.bild_fahne, 55, 75);
    }
  }

  // Erst beim Zeichnen geladen: so läuft die Erzeugung auch ohne Bilder
  get bild() {
    if (!this._bild) {
      const { w, h } = this.rect;
      this._bild = this.typ === 'eis' ? ladeEis(w, h)
        : textur(v[TEXTUREN[this.typ]], w,
          this.typ === 'stacheln' ? h + STACHEL_HOEHE : h, BILD_AUSSCHNITT);
    }
    return this._bild;
  }

  // Die Figur ist gelandet: eine fallende Plattform startet ihren Timer
  beruehrt() {
    if (this.typ === 'fallend' && this.fall_start === null) this.fall_start = uhr.jetzt();
  }

  // Kamera, Hin-und-her-Bewegung und Fallen anwenden
  aktualisieren(versatz, meter, dt) {
    const altX = this.rect.x, altY = this.rect.y;
    this.rect.y += pyRound(versatz);

    if (this.typ === 'beweglich') {
      const tempo = v.bewegung_geschwindigkeit + Math.min(4,
        Math.min(1, meter / v.schwierigkeit_max_ab) * v.bewegung_zuwachs_schwer +
        Math.floor(meter / 100) * v.bewegung_zuwachs);
      this.x += this.richtung * tempo * dt * 60;
      const [links, rechts] = bewegungs_grenzen(this.mitte, this.rect.width,
        this.weite, this.rand);
      if (this.x < links) {
        this.x = links;
        this.richtung = 1;
      } else if (this.x > rechts) {
        this.x = rechts;
        this.richtung = -1;
      }
      this.rect.x = pyRound(this.x);
    }

    if (this.fall_start !== null &&
        uhr.jetzt() - this.fall_start >= v.fall_verzoegerung * 1000) {
      this.fall_speed += v.fall_beschleunigung * dt;
      this.fall_rest += this.fall_speed * dt;
      const bewegung = Math.trunc(this.fall_rest);
      this.rect.y += bewegung;
      this.fall_rest -= bewegung;
    }

    // Kamerabewegung nicht doppelt übernehmen
    this.bewegung_x = this.rect.x - altX;
    this.bewegung_y = this.rect.y - altY - pyRound(versatz);
  }

  zeichnen(ctx) {
    ctx.drawImage(this.bild, this.rect.x,
      this.typ === 'stacheln' ? this.rect.y - STACHEL_HOEHE : this.rect.y);
    if (this.deko) {
      ctx.drawImage(this.deko, this.rect.centerx - (this.deko.width >> 1),
        this.rect.top - this.deko.height);
    }
    if (this.fahne) {
      ctx.drawImage(this.fahne, this.rect.right - 25 - (this.fahne.width >> 1),
        this.rect.top - this.fahne.height);
    }
  }
}

// Verwaltet alle Plattformen und die laufende Challenge
export class PlattformManager {
  // Ohne Angaben wie im Original (Türme müssen überall gleich sein)
  constructor(rng = zufall, { weite = v.bewegung_weite, rand = 20, wechseln = false } = {}) {
    this.wechseln = wechseln;
    this.reihen = 0;
    this.rng = rng;
    this.weite = weite;
    this.rand = rand;
    this.plattformen = [];
    this.gestartet = false;
    this.letzte = null;
    this.letzte_reihe = [];
    this.letzte_welt_hoehe = 0;
    this.challenge_aktiv = false;
    this.challenge_start = null;
    this.challenge_dauer = 0;
    this.naechstes_event = rng.randint(v.challenge_ab, v.challenge_ab + 20);
    this.ziel_meter = null;
    this.zweig_rest = 0;
  }

  // Erste Plattform und die ersten 12 Reihen erzeugen
  starten() {
    if (this.gestartet) return;
    this.gestartet = true;
    this.letzte = new Plattform(v.plattform_start_x, v.plattform_start_y, 250,
      v.plattform_dicke, 'stein', 0,
      { rng: this.rng, weite: this.weite, rand: this.rand });
    this.plattformen.push(this.letzte);
    this.letzte_reihe = [this.letzte];
    this.letzte_welt_hoehe = v.boden_y - v.plattform_start_y;
    for (let i = 0; i < 12; i++) this.neue_plattform();
  }

  ist_meilenstein(meter) {
    return v.meilensteine.includes(meter) || (meter > 1000 && meter % 500 === 0);
  }

  // 0 = leicht, 1 = maximale Schwierigkeit
  schwierigkeit(meter) {
    return Math.max(0, Math.min(1, meter / v.schwierigkeit_max_ab));
  }

  typ_auswaehlen(meter) {
    const schwierigkeit = this.schwierigkeit(meter);
    const rng = this.rng;

    if (ist_schnee(meter) && rng.random() < v.eis_anteil) return 'eis';

    if (schwierigkeit >= 1) {
      if (rng.random() < v.gras_anteil_max) return 'gras';
      return rng.choice(['fallend', 'beweglich']);
    }

    let r = rng.random();
    for (const [typ, leicht] of Object.entries(v.anteile_leicht)) {
      const schwer = v.anteile_schwer[typ];
      r -= leicht + (schwer - leicht) * schwierigkeit;
      if (r < 0) return typ;
    }
    return 'gras';
  }

  // Ist rund um die neue Plattform genug Platz?
  position_frei(rect, typ = 'gras') {
    const abstand = v.plattform_sicherheitsabstand;
    const pruef = bewegungs_bereich(rect, typ, rect.x, this.weite, this.rand).inflate(abstand * 2, abstand);
    for (const p of this.plattformen) {
      const hitbox = bewegungs_bereich(p.rect, p.typ, p.mitte, this.weite, this.rand);
      if (p.typ === 'stacheln') {
        hitbox.y -= STACHEL_HOEHE;
        hitbox.h += STACHEL_HOEHE;
      }
      if (pruef.colliderect(hitbox)) return false;
    }
    return true;
  }

  // Sucht bis zu 60-mal eine erreichbare, freie x-Position
  position_suchen(eltern, y, breite, richtung, typ) {
    const maxAbstand = Math.trunc(v.sprung_max_horizontal * v.sprung_anteil);
    const rng = this.rng;

    for (let i = 0; i < 60; i++) {
      let x;
      if (richtung === -1) {
        x = eltern.rect.left - breite + rng.randint(-maxAbstand, 30);
      } else if (richtung === 1) {
        x = eltern.rect.right + rng.randint(-30, maxAbstand);
      } else {
        x = eltern.rect.centerx - Math.floor(breite / 2) + rng.randint(-maxAbstand, maxAbstand);
      }
      x = Math.max(this.rand, Math.min(v.breite - breite - this.rand, x));
      const rect = new Rect(x, y, breite, v.plattform_dicke);
      const luecke = Math.max(0, rect.left - eltern.rect.right, eltern.rect.left - rect.right);
      if (luecke > maxAbstand) continue;
      if (this.position_frei(rect, typ)) return x;
    }
    return null;
  }

  // Erzeugt oben eine neue Reihe
  neue_plattform() {
    const rng = this.rng;
    const schwierigkeit = this.schwierigkeit(this.letzte_welt_hoehe / v.pixel_pro_meter);

    const minHoehe = v.plattform_min_hoehe;
    let maxHoehe = Math.min(v.sprung_max_vertikal,
      v.plattform_max_hoehe + Math.trunc(schwierigkeit * 10));
    maxHoehe = Math.max(minHoehe, maxHoehe);

    let schritt = rng.randint(minHoehe, maxHoehe);
    let weltHoehe = this.letzte_welt_hoehe + schritt;
    let meter = weltHoehe / v.pixel_pro_meter;
    let y = this.letzte_reihe[0].rect.top - schritt;

    // Breite je nach Schwierigkeit
    const leichtMin = v.plattform_min_breite + 20;
    const minBreite = leichtMin +
      Math.trunc(schwierigkeit * (v.plattform_min_breite_schwer - leichtMin));
    let maxBreite = v.plattform_max_breite +
      Math.trunc(schwierigkeit * (v.plattform_max_breite_schwer - v.plattform_max_breite));
    maxBreite = Math.max(minBreite, maxBreite);

    // Nächster Meilenstein
    let naechster = v.meilensteine.find((m) => m * v.pixel_pro_meter > this.letzte_welt_hoehe);
    if (naechster === undefined) {
      naechster = (Math.trunc(this.letzte_welt_hoehe / v.pixel_pro_meter / 500) + 1) * 500;
    }

    let fest = naechster;
    if (this.ziel_meter !== null) fest = Math.min(fest, this.ziel_meter);

    const rest = fest * v.pixel_pro_meter - this.letzte_welt_hoehe;
    const erreicht = rest <= maxHoehe;

    if (!erreicht && rest < 2 * minHoehe) {
      schritt = Math.floor(rest / 2);
      weltHoehe = this.letzte_welt_hoehe + schritt;
      meter = weltHoehe / v.pixel_pro_meter;
      y = this.letzte_reihe[0].rect.top - schritt;
    }
    if (erreicht) {
      weltHoehe = fest * v.pixel_pro_meter;
      meter = fest;
      schritt = weltHoehe - this.letzte_welt_hoehe;
      y = this.letzte_reihe[0].rect.top - schritt;
    }

    const meilenstein = erreicht && fest === naechster;
    const ziel = erreicht && fest === this.ziel_meter;

    // Startblock nicht direkt neben einem Meilenstein
    const start = this.ziel_meter === null && !erreicht &&
      meter >= this.naechstes_event && rest > 3 * v.pixel_pro_meter;

    let sonder = null, dauer = 0;
    if (start) {
      sonder = 'start';
      const [laenge, d] = this.challenge_werte(meter);
      dauer = d;
      this.ziel_meter = this.ziel_festlegen(meter + laenge);
    } else if (ziel) {
      sonder = 'ziel';
      this.ziel_meter = null;
      this.naechstes_event = meter + rng.randint(v.challenge_pause, v.challenge_pause_max);
    } else if (meilenstein) {
      sonder = 'stein';
    }

    // Ein Weg oder mehrere Wege
    if (this.zweig_rest <= 0 && rng.random() < v.verzweigung_wahrscheinlichkeit) {
      this.zweig_rest = rng.randint(v.verzweigung_min_stufen, v.verzweigung_max_stufen);
    }
    let anzahl = 1;
    if (this.zweig_rest > 0) {
      anzahl = rng.choice([2, 2, 3]);
      this.zweig_rest--;
    }
    if (sonder) anzahl = 1;

    const neueReihe = [];

    // Mindestens ein sicherer Weg muss existieren
    let sichereEltern = this.letzte_reihe.filter((p) => p.typ !== 'stacheln' && p.typ !== 'fallend');
    // Bei maximaler Schwierigkeit darf auch der Hauptweg fallen,
    // aber nie zwei Reihen hintereinander
    const fallendErlaubt = this.schwierigkeit(meter) >= 1 && sichereEltern.length > 0;
    if (!sichereEltern.length) sichereEltern = this.letzte_reihe;

    const sichereTypen = this.schwierigkeit(meter) >= 1 ? ['beweglich'] : ['gras', 'beweglich'];
    if (ist_schnee(meter)) sichereTypen.push('eis');

    const optionen = {
      checkpoint: meilenstein, meilenstein, rng, weite: this.weite, rand: this.rand
    };

    for (let i = 0; i < anzahl; i++) {
      let breite = rng.randint(minBreite, maxBreite);
      if (sonder) breite = 250;
      const eltern = rng.choice(sichereEltern);
      const richtung = anzahl > 1 ? (i % 2 === 0 ? -1 : 1) : null;

      let typ = sonder;
      if (!sonder) {
        typ = this.typ_auswaehlen(meter);
        // Der Hauptweg bleibt begehbar
        if (!neueReihe.length && (typ === 'stacheln' || typ === 'fallend') &&
            !(typ === 'fallend' && fallendErlaubt)) {
          typ = rng.choice(sichereTypen);
        }
      }

      const x = this.position_suchen(eltern, y, breite, richtung, typ);
      if (x === null) continue;
      const p = new Plattform(x, y, breite, v.plattform_dicke, typ, meter, optionen);
      this.plattformen.push(p);
      neueReihe.push(p);
    }

    // Falls nirgends Platz war, trotzdem eine setzen
    if (!neueReihe.length) {
      const eltern = rng.choice(sichereEltern);
      const breite = sonder ? 250 : v.plattform_min_breite;
      let x = eltern.rect.centerx - Math.floor(breite / 2);
      x = Math.max(this.rand, Math.min(v.breite - breite - this.rand, x));
      const p = new Plattform(x, y, breite, v.plattform_dicke, sonder || sichereTypen[0], meter, optionen);
      this.plattformen.push(p);
      neueReihe.push(p);
    }

    if (start) neueReihe[0].challenge_dauer = dauer;
    this.letzte_reihe = neueReihe;
    this.letzte = neueReihe[0];
    this.letzte_welt_hoehe = weltHoehe;

    // Von Reihe zu Reihe verschieden weit: sonst koennten zwei bewegliche
    // fuer immer im gleichen Abstand fahren, zu weit fuer einen Sprung
    if (this.wechseln) {
      const weite = this.weite - 30 * (this.reihen++ % 3);
      for (const p of neueReihe) p.weite = weite;
    }
  }

  // Jeden Schritt im laufenden Spiel
  aktualisieren(versatz, meter = 0, dt = 1 / 60) {
    if (!this.gestartet) this.starten();
    for (const p of this.plattformen) p.aktualisieren(versatz, meter, dt);
    while (this.letzte.rect.top > -300) this.neue_plattform();
    this.plattformen = this.plattformen.filter(
      (p) => p.rect.top < v.hoehe + 150 || this.letzte_reihe.includes(p));
  }

  // [Länge in Metern, Zeit in Sekunden]
  challenge_werte(meter) {
    const s = this.schwierigkeit(meter);
    const extra = Math.max(0, Math.min(1, (meter - v.schwierigkeit_max_ab) / 200));
    const laenge = pyRound(15 + 10 * s + 10 * extra);
    return [laenge, laenge * (2.0 - 0.6 * s - 0.3 * extra)];
  }

  ziel_festlegen(ziel) {
    ziel = pyRound(ziel);
    // Liegt ein Meilenstein ganz nah, ist er das Ziel
    for (let m = ziel - 3; m < ziel + 4; m++) {
      if (this.ist_meilenstein(m)) return m;
    }
    return ziel;
  }

  challenge_starten(dauer) {
    this.challenge_aktiv = true;
    this.challenge_dauer = dauer;
    this.challenge_start = uhr.jetzt();
  }

  // Übrige Sekunden, oder null ohne Challenge
  restzeit() {
    if (!this.challenge_aktiv) return null;
    return Math.max(0, this.challenge_dauer - (uhr.jetzt() - this.challenge_start) / 1000);
  }

  challenge_beenden() {
    this.challenge_aktiv = false;
    this.challenge_start = null;
  }

  // Bei jeder Landung: Meilenstein, Start, Ziel
  landung(p, anzeige) {
    if (!anzeige) return;
    if (p.meilenstein && !p.meilenstein_belohnt) {
      p.meilenstein_belohnt = true;
      anzeige.meilenstein_punkte += v.punkte_pro_meilenstein;
    }
    if (p.typ === 'start' && !p.event_belohnt) {
      p.event_belohnt = true;
      this.challenge_starten(p.challenge_dauer);
    } else if (p.typ === 'ziel' && this.challenge_aktiv) {
      const rest = this.restzeit();
      if (rest > 0) {
        anzeige.challenge_punkte += v.challenge_bonus +
          Math.trunc(rest * v.challenge_punkte_pro_sekunde);
      }
      this.challenge_beenden();
    }
  }

  challenge_pruefen() {
    if (this.challenge_aktiv && this.restzeit() <= 0) this.challenge_beenden();
  }

  // Nur sichtbare Plattformen zeichnen
  zeichnen(ctx) {
    for (const p of this.plattformen) {
      if (-100 < p.rect.bottom && p.rect.top < v.hoehe) p.zeichnen(ctx);
    }
  }
}
