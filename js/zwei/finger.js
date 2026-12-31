// Knöpfe für die Finger: je Figur links, rechts, springen und (Am Seil)
// ziehen. Mehrere Finger gleichzeitig, man darf von Knopf zu Knopf rutschen.

import { v } from '../kern/variabel.js';
import { klotz, fuelle, STEIN, WEISS } from '../kern/grafik.js';
import { eingabe } from '../kern/eingabe.js';
import { drin } from './daten.js';

const BLAU = [[70, 140, 220], [140, 200, 255], [35, 85, 150]];
const ROT = [[220, 90, 70], [255, 160, 140], [150, 45, 35]];

// Reihenfolge wie bei den Tasten: links, rechts, springen, ziehen
const RICHTUNG = [-Math.PI / 2, Math.PI / 2, 0, Math.PI];

// Handy (zu klein für zwei an einem Gerät)
export const istHandy = () => eingabe.istTouch && Math.min(screen.width, screen.height) < 600;

function liste(zu_zweit, ziehen) {
  const k = (spieler, taste, x, w = 130) => ({ spieler, taste, kasten: [x, 650, w, 134] });
  let knoepfe;
  if (zu_zweit) {
    // Außen laufen, zur Mitte hin springen
    knoepfe = [
      k(0, 0, 14, 126), k(0, 1, 150, 126), k(0, 2, 596), k(0, 3, 456),
      k(1, 0, 1224, 126), k(1, 1, 1360, 126), k(1, 2, 774), k(1, 3, 914)
    ];
  } else {
    knoepfe = [k(0, 0, 16, 156), k(0, 1, 188, 156), k(0, 2, 1328, 156), k(0, 3, 1156, 156)];
    if (v.touch_getauscht) for (const q of knoepfe) if (q.taste >= 2) q.kasten[0] = q.taste === 2 ? 16 : 188;
    if (v.touch_getauscht) for (const q of knoepfe) if (q.taste < 2) q.kasten[0] = q.taste ? 1328 : 1156;
  }
  return ziehen ? knoepfe : knoepfe.filter((q) => q.taste !== 3);
}

export class Finger {
  constructor() {
    this.knoepfe = [];
    this.auf = new Map();        // Finger-id -> Knopf
    this.neu = new Set();        // seit dem letzten Schritt berührt
    // Auch wenn die Pause die Ereignisse schluckt: Loslassen zählt
    this.weg = (ev) => this.auf.delete(ev.pointerId);
    addEventListener('pointerup', this.weg);
    addEventListener('pointercancel', this.weg);
  }

  ende() {
    removeEventListener('pointerup', this.weg);
    removeEventListener('pointercancel', this.weg);
  }

  // Jeden Schritt: was gerade zu sehen ist
  stelle(sichtbar, zu_zweit, ziehen) {
    this.knoepfe = sichtbar ? liste(zu_zweit, ziehen) : [];
    if (!sichtbar) this.leeren();
  }

  leeren() {
    this.auf.clear();
    this.neu.clear();
  }

  _bei(x, y) {
    return this.knoepfe.find((k) => drin(k.kasten, x, y));
  }

  // true: das Ereignis gehört zu einem Knopf
  ereignis(e) {
    if (e.art === 'zeiger_runter') {
      const k = this._bei(e.x, e.y);
      if (!k) return false;
      this.auf.set(e.id, k);
      this.neu.add(k.spieler * 4 + k.taste);
      return true;
    }
    if (!this.auf.has(e.id)) return false;
    if (e.art === 'zeiger_bewegt') {
      const k = this._bei(e.x, e.y);
      if (k && k.spieler === this.auf.get(e.id).spieler) this.auf.set(e.id, k);
      return true;
    }
    this.auf.delete(e.id);
    return true;
  }

  // [links, rechts, springen, ziehen] einer Figur
  tasten(spieler) {
    const werte = [0, 1, 2, 3].map((i) => this.neu.has(spieler * 4 + i));
    for (const k of this.auf.values()) if (k.spieler === spieler) werte[k.taste] = true;
    return werte;
  }

  schrittEnde() { this.neu.clear(); }

  zeichnen(ctx) {
    const gehalten = new Set(this.auf.values());
    for (const k of this.knoepfe) {
      const [x, y, w, h] = k.kasten;
      const zwei = this.knoepfe.some((q) => q.spieler === 1);
      ctx.globalAlpha = gehalten.has(k) ? 0.85 : 0.5;
      klotz(ctx, k.kasten, zwei ? (k.spieler ? ROT : BLAU) : STEIN, 8, gehalten.has(k));
      ctx.globalAlpha = 0.9;
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(RICHTUNG[k.taste]);
      ctx.fillStyle = WEISS;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(30, 4);
      ctx.lineTo(-30, 4);
      ctx.fill();
      fuelle(ctx, WEISS, -10, 4, 20, 24);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}
