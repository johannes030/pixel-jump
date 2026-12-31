// Eingaben: Tastatur und Finger. Beides geht immer gleichzeitig.
//
// Finger: auf der Laufseite ziehen (wie ein Stick, der Nullpunkt ist dort,
// wo der Finger aufsetzt), auf der anderen Seite tippen zum Springen.

import { v } from './variabel.js';

export const LAUF_TASTEN = { ad: ['KeyA', 'KeyD'], pfeile: ['ArrowLeft', 'ArrowRight'] };
export const SPRUNG_TASTEN = { space: 'Space', w: 'KeyW', hoch: 'ArrowUp' };

// Ab so vielen (logischen) Pixeln läuft die Figur
const TOT = 16;
// Weiter zieht der Nullpunkt mit, damit die Richtung schnell wechselt
const RADIUS = 60;

const gehalten = new Set();
// Seit dem letzten Schritt gedrückt: so geht kein kurzes Tippen verloren
const neu = new Set();

let stick = null;                  // {id, x0, y0, x, y}
const spruenge = new Set();        // Finger auf der Sprungseite
let sprungNeu = false;

export const eingabe = {
  // Wurde das Spiel schon mit dem Finger bedient?
  istTouch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,

  // Irgendeine Taste (event.code), unabhängig von den Einstellungen
  gedrueckt: (code) => gehalten.has(code) || neu.has(code),

  // Nur der Finger: {links, rechts, springen}
  touch() {
    const dx = stick ? stick.x - stick.x0 : 0;
    return {
      links: dx < -TOT,
      rechts: dx > TOT,
      springen: spruenge.size > 0 || sprungNeu
    };
  },

  // Was Spieler.bewegen bekommt: Tasten aus den Einstellungen plus Finger
  tasten() {
    const [l, r] = LAUF_TASTEN[v.tasten_laufen];
    const finger = this.touch();
    return {
      links: this.gedrueckt(l) || finger.links,
      rechts: this.gedrueckt(r) || finger.rechts,
      springen: this.gedrueckt(SPRUNG_TASTEN[v.taste_springen]) || finger.springen
    };
  },

  // ===== vom Kern aufgerufen =====

  tasteRunter(code) { gehalten.add(code); neu.add(code); },
  tasteHoch(code) { gehalten.delete(code); },

  fingerRunter(id, x, y) {
    this.istTouch = true;
    const links = x < v.breite / 2;
    if (links !== v.touch_getauscht) {
      if (!stick) stick = { id, x0: x, y0: y, x, y };
    } else {
      spruenge.add(id);
      sprungNeu = true;
    }
  },

  fingerBewegt(id, x, y) {
    if (!stick || stick.id !== id) return;
    stick.x = x;
    stick.y = y;
    if (x - stick.x0 > RADIUS) stick.x0 = x - RADIUS;
    if (stick.x0 - x > RADIUS) stick.x0 = x + RADIUS;
  },

  fingerHoch(id) {
    if (stick?.id === id) stick = null;
    spruenge.delete(id);
  },

  schrittEnde() {
    neu.clear();
    sprungNeu = false;
  },

  loslassen() {
    gehalten.clear();
    neu.clear();
    spruenge.clear();
    sprungNeu = false;
    stick = null;
  },

  // Der Stick, für die Anzeige
  get stick() { return stick; }
};
