// Baut den Turm für "Schalter und Tor". Er besteht aus Abschnitten, dazwischen
// liegt jeweils ein durchgehender Boden. Jeder Abschnitt ist eine der sechs
// Arten unten, jedes Mal anders angeordnet.
//
// Darauf verlässt sich alles:
// - Stufen liegen 100 Pixel übereinander. Fehlt eine, sind es 200 und man
//   kommt nicht weiter (ein Sprung schafft keine 150).
// - Die Bahnen links und rechts liegen so weit auseinander, dass man nicht
//   hinüberspringen kann. In der Mitte stehen nur niedrige Sackgassen, oder
//   die ganze Treppe dort fehlt ab Stufe 3.
// - Wer einen Boden erreicht hat, kommt nicht mehr herunter. Darum liegt auf
//   jedem ein weißer Knopf, der alles darunter zeigt: So kann man sich nie
//   festfahren.
//
// Nebenbei entsteht "plan", ein Lösungsweg zum Prüfen des Turms:
// ['geh', Figur, Plattform oder {x, h}] oder ['warte', Schritte]

import { v } from '../kern/variabel.js';
import { zufall } from '../kern/zufall.js';
import { Plattform } from '../spiel/plattform.js';

export const STUFE_HOCH = 100;
// So lange bleiben die Plattformen einer Uhr stehen, in Schritten
export const UHR_DAUER = 8 * 60;

const FARBEN = ['rgb(255,190,30)', 'rgb(70,200,90)', 'rgb(175,100,240)',
  'rgb(255,115,35)', 'rgb(40,200,225)', 'rgb(240,80,170)', 'rgb(80,130,255)', 'rgb(235,70,60)'];
// Mittelpunkte der Bahnen: [von, bis]
const LINKS = [110, 330], RECHTS = [1170, 1390], MITTE = [660, 840];
// Plätze für Knöpfe auf einem Boden
const PLAETZE = [600, 750, 900];
// Wohin die Testspieler zum Warten gehen
const ECKE = [470, 1030];

function mische(liste) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = zufall.randint(0, i);
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

const muenze = () => zufall.randint(0, 1) === 1;

class Bauer {
  constructor() {
    this.feste = [];
    this.gruppen = [];
    this.knoepfe = [];
    this.plan = [];
    // Höhen der Böden über der Wiese, beginnend mit der Wiese
    this.boeden = [0];
    this.arten = [];
    this.farben = mische(FARBEN);
  }

  platte(mitte, h, breite, typ) {
    const p = new Plattform(mitte - breite / 2, v.boden_y - h, breite, v.plattform_dicke, typ, 0,
      { weite: 40, rand: 20 });
    p.stufe_h = h;
    return p;
  }

  gruppe() {
    const nr = this.gruppen.length + 1;
    const g = { nr, farbe: this.farben[(nr - 1) % this.farben.length], abschnitt: this.k,
      platten: [], an: false, rest: 0, offen: false };
    this.gruppen.push(g);
    return g;
  }

  // art: halten, fest, uhr, doppel, helfer
  knopf(art, x, h, gruppe = null) {
    const knopf = { art, x, h, gruppe, abschnitt: this.k, gedrueckt: false };
    this.knoepfe.push(knopf);
    return knopf;
  }

  knopf_auf(art, platte, gruppe) {
    return this.knopf(art, platte.rect.centerx, platte.stufe_h, gruppe);
  }

  // Treppe in einer Bahn, Stufe 1 bis "hoch" im Zickzack. fehlt: {Stufe: Gruppe},
  // knopfstufen: dort liegt eine breite, feste Plattform für einen Knopf
  treppe(bahn, hoch, { fehlt = {}, knopfstufen = [] } = {}) {
    const stufen = [null];
    let rechts = muenze();
    for (let i = 1; i <= hoch; i++) {
      const x = rechts ? bahn[1] - zufall.randint(0, 60) : bahn[0] + zufall.randint(0, 60);
      rechts = !rechts;
      const h = this.unten + i * STUFE_HOCH;
      let p;
      if (fehlt[i]) {
        p = this.platte(x, h, 150, 'stein');
        fehlt[i].platten.push(p);
      } else {
        const knopf = knopfstufen.includes(i);
        // Neben einer Lücke muss man oft warten, auf Eis ginge das nicht
        const warten = fehlt[i - 1] || fehlt[i + 1];
        const typ = knopf ? zufall.choice(['stein', 'gras'])
          : zufall.choice(this.k && !warten ? ['gras', 'stein', 'beweglich', 'eis'] : ['gras', 'stein', 'beweglich']);
        p = this.platte(x, h, knopf || typ === 'eis' ? 170 : 150, typ);
        this.feste.push(p);
      }
      stufen.push(p);
    }
    return stufen;
  }

  // Plan: von Stufe "von" bis "bis" hinauf
  klettern(i, stufen, von, bis) {
    for (let j = von; j <= bis; j++) this.plan.push(['geh', i, stufen[j]]);
  }

  boden_ziel(i, x = ECKE[i], h = this.unten) { this.plan.push(['geh', i, { x, h }]); }

  ganz_hoch(i) { this.plan.push(['geh', i, { x: null, h: this.oben }]); }

  stacheln(x, stufe) {
    this.feste.push(this.platte(x, this.unten + stufe * STUFE_HOCH, 100, 'stacheln'));
  }

  // Eine Sackgasse ohne Knopf
  irrweg(bahn) {
    const hoch = zufall.randint(2, this.n - 2);
    this.treppe(bahn, hoch);
  }

  // Kurzer Stummel in der Mitte, reicht nur eine Stufe hoch
  stummel() {
    const p = this.platte(zufall.randint(680, 820), this.unten + STUFE_HOCH, 170,
      zufall.choice(['gras', 'stein']));
    this.feste.push(p);
    return p;
  }

  // Eine oder zwei fehlende Stufen in der Hauptbahn, darüber ist noch Platz
  luecken(gruppe) {
    const erste = zufall.randint(2, 3);
    const fehlt = { [erste]: gruppe };
    let letzte = erste;
    if (muenze() && erste + 2 <= this.n - 2) {
      letzte = erste + 2;
      fehlt[letzte] = gruppe;
    }
    return [fehlt, erste, letzte];
  }

  // ===== Die Abschnittsarten =====
  // a: die Bahn der Hauptrolle, b: die andere

  // Beide trennen sich und schalten sich abwechselnd den Weg frei
  kreuz(a, b) {
    const drei = muenze();
    const g1 = this.gruppe(), g2 = this.gruppe(), g3 = drei ? this.gruppe() : null;
    const fehlt_a = { 2: g1 };
    if (g3) fehlt_a[5] = g3;
    const sa = this.treppe(a, this.n - 1, { fehlt: fehlt_a, knopfstufen: [3] });
    const sb = this.treppe(b, this.n - 1, { fehlt: { 3: g2 }, knopfstufen: g3 ? [1, 4] : [1] });
    this.knopf_auf('halten', sb[1], g1);
    this.knopf_auf('halten', sa[3], g2);
    if (g3) this.knopf_auf('halten', sb[4], g3);

    this.boden_ziel(0);
    this.klettern(1, sb, 1, 1);
    this.klettern(0, sa, 1, 3);
    this.klettern(1, sb, 2, 4);
    this.klettern(0, sa, 4, this.n - 1);
    this.ganz_hoch(0);
    this.klettern(1, sb, 5, this.n - 1);
    this.ganz_hoch(1);
  }

  // Der Hebel liegt am Ende einer Sackgasse, manchmal braucht man zwei
  sackgasse(a, b) {
    const g1 = this.gruppe(), g2 = muenze() ? this.gruppe() : null;
    const erste = zufall.randint(2, 3);
    const fehlt = { [erste]: g1 };
    if (g2) fehlt[erste + 2] = g2;
    const haupt = this.treppe(a, this.n - 1, { fehlt });
    const hoch = zufall.randint(2, this.n - 2);
    const seite = this.treppe(b, hoch, { knopfstufen: [hoch] });
    this.knopf_auf('fest', seite[hoch], g1);
    const stummel = this.stummel();
    if (g2) {
      this.knopf_auf('fest', stummel, g2);
      this.plan.push(['geh', 0, stummel]);
      this.boden_ziel(0);
    }
    this.klettern(1, seite, 1, hoch);
    this.klettern(0, haupt, 1, this.n - 1);
    this.ganz_hoch(0);
    this.boden_ziel(1);
    this.klettern(1, haupt, 1, this.n - 1);
    this.ganz_hoch(1);
  }

  // Zwei Sackgassen, beide Knöpfe gleichzeitig öffnen die Treppe in der Mitte
  doppel() {
    const g = this.gruppe();
    const fehlt = {};
    for (let i = 3; i < this.n; i++) fehlt[i] = g;
    const mitte = this.treppe(MITTE, this.n - 1, { fehlt });
    const enden = [LINKS, RECHTS].map((bahn) => {
      const hoch = zufall.randint(2, this.n - 2);
      const weg = this.treppe(bahn, hoch, { knopfstufen: [hoch] });
      this.knopf_auf('doppel', weg[hoch], g);
      return [weg, hoch];
    });
    enden.forEach(([weg, hoch], i) => this.klettern(i, weg, 1, hoch));
    this.plan.push(['warte', 10]);
    for (const i of [0, 1]) {
      this.boden_ziel(i);
      this.klettern(i, mitte, 1, this.n - 1);
      this.ganz_hoch(i);
    }
  }

  // Einer hält unten, der andere klettert hoch und hält dann oben
  halten(a, b) {
    const g = this.gruppe();
    const [fehlt, , letzte] = this.luecken(g);
    const halt = zufall.randint(letzte + 1, this.n - 1);
    const haupt = this.treppe(a, this.n - 1, { fehlt, knopfstufen: [halt] });
    this.irrweg(b);
    const unten = this.knopf('halten', zufall.choice(this.plaetze), this.unten, g);
    this.knopf_auf('halten', haupt[halt], g);

    this.boden_ziel(0, unten.x);
    this.klettern(1, haupt, 1, halt);
    this.klettern(0, haupt, 1, this.n - 1);
    this.ganz_hoch(0);
    this.klettern(1, haupt, halt + 1, this.n - 1);
    this.ganz_hoch(1);
  }

  // Die Uhr am Ende der Sackgasse lässt die Stufen nur kurz stehen
  uhr(a, b) {
    const g = this.gruppe();
    const [fehlt, erste] = this.luecken(g);
    const haupt = this.treppe(a, this.n - 1, { fehlt });
    const hoch = zufall.randint(2, 3);
    const seite = this.treppe(b, hoch, { knopfstufen: [hoch] });
    this.knopf_auf('uhr', seite[hoch], g);
    this.stummel();

    this.boden_ziel(0);
    this.klettern(0, haupt, 1, erste - 1);
    this.klettern(1, seite, 1, hoch);
    this.klettern(0, haupt, erste, this.n - 1);
    this.ganz_hoch(0);
    // Für den zweiten: der weiße Knopf oben
    this.plan.push(['geh', 0, { x: this.helfer, h: this.oben }]);
    this.boden_ziel(1);
    this.klettern(1, haupt, 1, this.n - 1);
    this.ganz_hoch(1);
  }

  // Unten halten, der andere holt oben den Hebel für den zweiten Weg
  kette(a, b) {
    const g1 = this.gruppe(), g2 = this.gruppe();
    const [fehlt_a, , letzte] = this.luecken(g1);
    const hebel = zufall.randint(letzte + 1, this.n - 1);
    const erster = this.treppe(a, this.n - 1, { fehlt: fehlt_a, knopfstufen: [hebel] });
    const [fehlt_b] = this.luecken(g2);
    const zweiter = this.treppe(b, this.n - 1, { fehlt: fehlt_b });
    const unten = this.knopf('halten', zufall.choice(this.plaetze), this.unten, g1);
    this.knopf_auf('fest', erster[hebel], g2);

    this.boden_ziel(0, unten.x);
    this.klettern(1, erster, 1, this.n - 1);
    this.ganz_hoch(1);
    this.boden_ziel(0);
    this.klettern(0, zweiter, 1, this.n - 1);
    this.ganz_hoch(0);
  }

  abschnitt(art, k, n) {
    this.k = k;
    this.n = n;
    this.unten = this.boeden[k];
    this.oben = this.unten + n * STUFE_HOCH;
    this.boeden.push(this.oben);
    this.arten.push(art);
    // Der weiße Knopf auf dem Boden darüber
    this.helfer = zufall.choice(PLAETZE);
    // Auf dem Boden unten liegt schon der weiße Knopf des Abschnitts darunter
    this.plaetze = PLAETZE.filter((x) => !this.knoepfe.some((q) => q.h === this.unten && q.x === x));

    const [a, b] = muenze() ? [LINKS, RECHTS] : [RECHTS, LINKS];
    this[art](a, b);
    // Stacheln neben den Wegen. Beim Doppelknopf steht dort die Mitteltreppe
    if (art !== 'doppel') {
      for (const x of mische([510, 990]).slice(0, zufall.randint(0, 2))) {
        this.stacheln(x, zufall.randint(3, n - 2));
      }
    }

    this.knopf('helfer', this.helfer, this.oben);
    for (let x = 150; x < v.breite; x += 300) this.feste.push(this.platte(x, this.oben, 300, 'stein'));
    // Beide auf den neuen Boden, weg von den Knöpfen
    for (const i of [0, 1]) this.plan.push(['geh', i, { x: ECKE[i], h: this.oben }]);
  }
}

export const ARTEN = ['kreuz', 'sackgasse', 'doppel', 'halten', 'uhr', 'kette'];

export function baue_turm() {
  const bauer = new Bauer();
  // Zwischen 36 und 49 Metern
  const ziel = zufall.randint(36, 43) * 100;
  let topf = [];
  for (let k = 0; bauer.boeden[k] < ziel; k++) {
    // Erst kommt jede Art einmal dran, bevor sich eine wiederholt
    if (!topf.length) {
      topf = mische(ARTEN);
      if (topf[topf.length - 1] === bauer.arten[k - 1]) topf.reverse();
    }
    bauer.abschnitt(topf.pop(), k, zufall.randint(6, 7));
  }
  return {
    feste: bauer.feste, gruppen: bauer.gruppen, knoepfe: bauer.knoepfe,
    boeden: bauer.boeden, arten: bauer.arten, plan: bauer.plan
  };
}
