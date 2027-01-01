// Die Welt im Hintergrund: Himmel, Grasboden, Wolken, Schmetterlinge, Vögel,
// Flugzeuge, Sterne und Mond. Alles nur Schmuck (himmel.py).

import { eigen, maleEigen } from '../kern/assets.js';
import { v } from '../kern/variabel.js';
import { zufall } from '../kern/zufall.js';
import { bild, merke, skaliert, ausschnittVon } from '../kern/assets.js';
import { flaeche, mischen, rgb } from '../kern/grafik.js';

// Ausschnitt der Gras-Textur ohne die seitlichen Ränder
const BODEN_AUSSCHNITT = [168, 144, 1392, 288];
const ERDE = 'rgb(122,66,28)';
const FLUEGEL_FARBEN = [[255, 140, 40], [255, 90, 160], [255, 220, 60], [150, 110, 255]];

// Himmelsfarbe in dieser Höhe, weich überblendet
export function himmel_farbe(meter) {
  const stufen = v.mode === 'dark' ? v.himmel_nacht : v.himmel_tag;
  let [untenMeter, unten] = stufen[0];
  for (const [obenMeter, oben] of stufen.slice(1)) {
    if (meter < obenMeter) {
      return mischen(unten, oben, (meter - untenMeter) / (obenMeter - untenMeter));
    }
    untenMeter = obenMeter;
    unten = oben;
  }
  return unten;
}

function grasStreifen() {
  return merke('boden', () => {
    const quelle = bild(v.textur_gras);
    const links = quelle
      ? skaliert(ausschnittVon(quelle, BODEN_AUSSCHNITT), 464, 96) : flaeche(464, 96);
    // Jedes zweite Stück gespiegelt, so sieht man keine Kante
    const rechts = flaeche(464, 96);
    const ctx = rechts.getContext('2d');
    ctx.translate(464, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(links, 0, 0);
    return [links, rechts];
  });
}

export class Himmel {
  constructor() {
    this.sterne = Array.from({ length: 160 }, () => [
      zufall.randint(0, v.breite - 1), zufall.randint(0, v.hoehe - 1),
      zufall.choice([2, 2, 3, 4]), zufall.uniform(0, 6.3)]);
    this.zuruecksetzen();
  }

  zuruecksetzen() {
    this.zeit = 0;
    this.meter = 0;
    this.kamera = 0;
    this.voegel = [];
    this.flugzeuge = [];
    this.schnuppe = null;
    this.schmetterlinge = Array.from({ length: v.schmetterlinge_anzahl }, () => ({
      x: zufall.uniform(40, v.breite - 40),
      hoch: zufall.uniform(30, 260),
      takt: zufall.uniform(0, 6.3),
      tempo: zufall.choice([-1, 1]) * zufall.uniform(0.5, 1.2),
      farbe: zufall.choice(FLUEGEL_FARBEN)
    }));
  }

  aktualisieren(versatz, kameraGesamt) {
    this.zeit++;
    this.kamera = kameraGesamt;
    this.meter = kameraGesamt / v.pixel_pro_meter;

    for (const s of this.schmetterlinge) {
      s.takt += 0.05;
      s.x = ((s.x + s.tempo) % v.breite + v.breite) % v.breite;
      s.hoch = Math.max(20, s.hoch + Math.sin(s.takt * 2) * 0.9);
    }

    // Vögel und Flugzeuge sind weit weg und sinken darum langsamer
    for (const tier of [...this.voegel, ...this.flugzeuge]) {
      tier.x += tier.tempo;
      tier.y += versatz * 0.3;
    }
    const sichtbar = (t) => t.x > -250 && t.x < v.breite + 250 && t.y < v.hoehe + 50;
    this.voegel = this.voegel.filter(sichtbar);
    this.flugzeuge = this.flugzeuge.filter(sichtbar);

    let [von, bis] = v.voegel_hoehe;
    if (von <= this.meter && this.meter < bis && this.voegel.length < 4 && zufall.random() < 0.012) {
      this.voegel.push(this.neuer_flieger(2.0, 3.2, 60, 450));
    }
    [von, bis] = v.flugzeug_hoehe;
    if (von <= this.meter && this.meter < bis && !this.flugzeuge.length && zufall.random() < 0.006) {
      this.flugzeuge.push(this.neuer_flieger(2.5, 4.0, 80, 300));
    }

    if (this.schnuppe) {
      this.schnuppe[0] += 14;
      this.schnuppe[1] += 6;
      if (--this.schnuppe[2] <= 0) this.schnuppe = null;
    } else if (this.meter >= v.sterne_voll && zufall.random() < 0.004) {
      this.schnuppe = [zufall.randint(0, v.breite - 501), zufall.randint(20, 299), 45];
    }
  }

  neuer_flieger(langsam, schnell, oben, unten) {
    const richtung = zufall.choice([-1, 1]);
    return {
      x: richtung > 0 ? -100 : v.breite + 100,
      y: zufall.uniform(oben, unten),
      tempo: richtung * zufall.uniform(langsam, schnell)
    };
  }

  // Alles hinter den Plattformen. Ohne Boden: in gebauten Leveln
  zeichnen(ctx, boden = true) {
    const farbe = himmel_farbe(this.meter);
    ctx.fillStyle = rgb(farbe);
    ctx.fillRect(0, 0, v.breite, v.hoehe);
    maleEigen(ctx, 'Himmel', 0, 0, v.breite, v.hoehe);

    this.zeichne_sterne(ctx, farbe);
    this.zeichne_mond(ctx);
    this.zeichne_wolken(ctx);
    for (const f of this.flugzeuge) this.zeichne_flugzeug(ctx, f, farbe);
    for (const vogel of this.voegel) this.zeichne_vogel(ctx, vogel);
    if (boden) this.zeichne_boden(ctx);
    for (const s of this.schmetterlinge) this.zeichne_schmetterling(ctx, s);
  }

  zeichne_wolken(ctx) {
    const quelle = bild(v.wolke_bild);
    if (!quelle) return;
    const rest = 1 - Math.max(0, Math.min(1,
      (this.meter - v.sterne_ab) / (v.sterne_voll - v.sterne_ab)));
    const staerke = Math.trunc((v.mode === 'dark' ? 70 : 210) * rest);
    if (staerke <= 0) return;
    ctx.globalAlpha = staerke / 255;
    for (const [x, y, breite, tempo] of v.wolken) {
      const hoehe = Math.floor(quelle.height * breite / quelle.width);
      const wolke = merke(`wolke|${breite}`, () => skaliert(quelle, breite, hoehe, true));
      const links = (x + this.zeit * tempo) % (v.breite + breite) - breite;
      const oben = (y + hoehe + this.kamera * 0.15) % (v.hoehe + hoehe) - hoehe;
      ctx.drawImage(wolke, Math.round(links), Math.round(oben));
    }
    ctx.globalAlpha = 1;
  }

  zeichne_sterne(ctx, himmel) {
    const staerke = (this.meter - v.sterne_ab) / (v.sterne_voll - v.sterne_ab);
    if (staerke <= 0) return;
    for (const [x, y, groesse, takt] of this.sterne) {
      const funkeln = 0.7 + 0.3 * Math.sin(this.zeit * 0.05 + takt);
      ctx.fillStyle = rgb(mischen(himmel, [255, 255, 230], staerke * funkeln));
      const oben = Math.trunc(y + this.kamera * 0.02) % v.hoehe;
      if (!maleEigen(ctx, 'Stern', x - groesse, oben - groesse, groesse * 3, groesse * 3)) {
        ctx.fillRect(x, oben, groesse, groesse);
      }
    }
    if (this.schnuppe) {
      const [x, y] = this.schnuppe;
      if (maleEigen(ctx, 'Sternschnuppe', x - 80, y - 35, 90, 40)) return;
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = rgb(mischen([255, 255, 230], himmel, i / 10));
        ctx.fillRect(x - i * 9, y - i * 4, 5, 5);
      }
    }
  }

  // Der Mond kommt mit den letzten Metern langsam von oben herein
  zeichne_mond(ctx) {
    const weit = (this.meter - v.mond_ab) / 30;
    if (weit <= 0) return;
    const x = v.breite - 220, y = Math.trunc(-80 + 240 * Math.min(1, weit));
    if (maleEigen(ctx, 'Mond', x - 65, y - 65, 130, 130)) return;
    const krater = ['-2,-2', '-1,-2', '-2,-1', '2,1', '3,1', '0,3'];
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        if (dx * dx + dy * dy > 38) continue;
        ctx.fillStyle = krater.includes(`${dx},${dy}`) ? 'rgb(190,190,180)' : 'rgb(240,238,215)';
        ctx.fillRect(x + dx * 10, y + dy * 10, 10, 10);
      }
    }
  }

  zeichne_schmetterling(ctx, s) {
    const x = Math.trunc(s.x);
    const y = Math.trunc(v.boden_y + this.kamera - s.hoch);
    if (y > v.hoehe) return;
    // Eigenes Bild schlägt auch mit den Flügeln: mal breit, mal schmal
    const flatter = (Math.floor(this.zeit / 6) + Math.trunc(s.takt)) % 2 ? 30 : 20;
    if (maleEigen(ctx, 'Schmetterling', x - flatter / 2, y - 15, flatter, 30)) return;
    // Flügel schlagen: mal breit, mal schmal
    const breit = (Math.floor(this.zeit / 6) + Math.trunc(s.takt)) % 2 ? 13 : 7;
    for (const seite of [-1, 1]) {
      const links = seite < 0 ? x - breit - 1 : x + 3;
      ctx.fillStyle = rgb(s.farbe);
      ctx.fillRect(links, y - 11, breit, 13);
      ctx.fillStyle = rgb(mischen(s.farbe, [0, 0, 0], 0.25));
      ctx.fillRect(links + (seite > 0 ? 2 : 0), y + 2, breit - 2, 8);
    }
    ctx.fillStyle = 'rgb(40,30,30)';
    ctx.fillRect(x - 1, y - 9, 4, 19);
  }

  zeichne_vogel(ctx, vogel) {
    const x = Math.trunc(vogel.x), y = Math.trunc(vogel.y);
    if (maleEigen(ctx, 'Vogel', x - 24, y - 16, 48, 32, vogel.tempo < 0)) return;
    const hoch = Math.floor(this.zeit / 10) % 2;
    ctx.fillStyle = this.meter < 45 ? 'rgb(45,50,70)' : 'rgb(200,205,220)';
    for (let i = 1; i < 4; i++) {
      const dy = hoch ? -i * 4 : i * 3;
      ctx.fillRect(x - i * 6, y + dy, 7, 5);
      ctx.fillRect(x + i * 6, y + dy, 7, 5);
    }
    ctx.fillRect(x - 2, y - 1, 12, 8);
    ctx.fillStyle = 'rgb(240,170,40)';
    ctx.fillRect(vogel.tempo > 0 ? x + 8 : x - 6, y, 4, 4);
  }

  zeichne_flugzeug(ctx, f, himmel) {
    const x = Math.trunc(f.x), y = Math.trunc(f.y);
    const r = f.tempo > 0 ? 1 : -1;
    if (maleEigen(ctx, 'Flugzeug', x - 70, y - 30, 140, 60, r < 0)) return;
    // "vor" zählt in Flugrichtung
    const k = (vor, ab, breite, hoehe, farbe) => {
      ctx.fillStyle = rgb(farbe);
      ctx.fillRect(r > 0 ? x + vor : x - vor - breite, y + ab, breite, hoehe);
    };
    for (let i = 0; i < 12; i++) k(-62 - i * 14, 4, 12, 4, mischen([235, 240, 250], himmel, i / 12));
    k(-44, 0, 88, 14, [230, 232, 240]);
    k(44, 3, 8, 8, [230, 232, 240]);
    k(-44, -18, 12, 18, [220, 60, 60]);
    k(-10, 8, 22, 18, [170, 175, 190]);
    k(-10, -8, 10, 8, [170, 175, 190]);
    for (let i = 0; i < 5; i++) k(-22 + i * 12, 3, 5, 5, [60, 90, 160]);
    if (this.zeit % 40 < 12) k(-44, -24, 6, 6, [255, 60, 60]);
  }

  zeichne_boden(ctx) {
    const oben = Math.round(v.boden_y + this.kamera);
    if (oben >= v.hoehe) return;
    if (eigen('Boden')) {
      for (let x = 0; x < v.breite; x += 464) maleEigen(ctx, 'Boden', x, oben, 464, 126);
      return;
    }
    const gras = grasStreifen();
    ctx.fillStyle = ERDE;
    ctx.fillRect(0, oben + 94, v.breite, v.boden_hoehe);
    for (let i = 0, x = 0; x < v.breite; i++, x += 464) ctx.drawImage(gras[i % 2], x, oben);
  }
}
