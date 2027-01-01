// Live-Rennen: beide klettern denselben Turm auf dem eigenen Gerät und sehen
// den anderen als durchsichtige Figur. Kein Anhalten, keine Pause. Gewonnen
// hat, wer höher kommt, bei Zeit-Codes wer schneller im Ziel ist. Drei Runden
// sind ein Turnier (rennen.py). Szene 'rennen'.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { uhr } from '../kern/uhr.js';
import { klang } from '../kern/ton.js';
import { eingabe } from '../kern/eingabe.js';
import { szenen } from '../kern/szenen.js';
import { registriereSzene } from '../kern/registry.js';
import { fuelle, klotz, schreiben, umrissText, STEIN, GOLD, WEISS, BLASS } from '../kern/grafik.js';
import { TurmLauf } from '../spiel/turm_lauf.js';
import * as turm_daten from '../spiel/turm_daten.js';
import { figur, gibtEs } from '../kern/skins.js';

const COUNTDOWN = 3000;
// Nur jedes so vielte Bild wird gesendet
const ABSTAND = 3;
// So viele Runden hat ein Turnier
const RUNDEN = 3;
const ROT = 'rgb(255,90,90)';

const zahl = (n) => Number.isFinite(n) && Math.abs(n) < 1e9;

class Rennen extends TurmLauf {
  constructor({ verbindung, zurueck = null }) {
    super(turm_daten.code_sauber(verbindung.code ?? '') || turm_daten.neuer_code());
    this.netz = verbindung;
    this.beim_ende = zurueck;
    this.takt = 0;
    // Gewonnene Runden im Turnier: [ich, der andere]
    this.stand = [0, 0];
  }

  get pausierbar() { return false; }

  // Ohne die Tafel "So geht's" vom Turm-Duell: der Countdown läuft schon
  betreten() { this.neustart(); }

  neustart() {
    super.neustart();
    // Die in der Lobby gewählte Figur
    if (this.netz.mein_skin) this.spieler.setzeSkin(this.netz.mein_skin);
    // Im Rennen zählt nur der andere, keine alten Geister
    this.geister = [];
    this.gegner = null;
    this.gewertet = false;
    if (this.runde_im_turnier === 1) this.stand = [0, 0];
    this.start = performance.now() + COUNTDOWN;
    // Wann ESC zum ersten Mal gedrückt wurde
    this.esc = -1e9;
  }

  get runde_im_turnier() { return (this.netz.runde - 1) % RUNDEN + 1; }

  get beide_fertig() { return !!(this.vorbei && this.gegner?.tot); }

  // 1: ich bin vorn, -1: der andere, 0: gleich
  vergleich() {
    const unterschied = turm_daten.besser(this.code,
      { meter: this.anzeige.meter, punkte: 0, zeit: this.anzeige.zeit },
      { meter: this.gegner.m, punkte: 0, zeit: this.gegner.t });
    return Math.sign(-unterschied) || 0;
  }

  // Zurück in die Lobby; "gerufen": der andere ist schon dort
  zurueck(gerufen = false) {
    if (this.weg_hier) return;
    this.weg_hier = true;
    if (!gerufen) this.netz.sende({ a: 'lobby', n: this.netz.lobby_nr });
    this.beim_ende?.(this.netz.weg ?? '');
    szenen.schliesse();
  }

  verlassen() {
    // Zurück im Menü läuft wieder Musik
    klang.musikStart();
  }

  // Verlassen: fertig oder allein reicht einmal, sonst zweimal
  _verlassen() {
    const jetzt = performance.now();
    if (this.beide_fertig || this.netz.weg || jetzt - this.esc < 2500) this.zurueck();
    else this.esc = jetzt;
  }

  naechste() {
    if (!this.beide_fertig || !this.netz.gastgeber || this.netz.weg) return;
    this.netz.runde++;
    this.code = this.netz.code = turm_daten.neuer_code(turm_daten.ist_zeit(this.code));
    this.neustart();
  }

  get x_kasten() { return [v.breite - 170, 14, 66, 60]; }

  ereignis(e) {
    if (e.art === 'taste') {
      if (e.wiederholung) return true;
      if (e.code === 'Escape') this._verlassen();
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') this.naechste();
      return true;
    }
    if (this.vorbei) return this.endeSeit >= 30 && this.ui.ereignis(e);
    const [x, y, w, h] = this.x_kasten;
    if (e.art === 'zeiger_runter' && e.x >= x && e.x < x + w && e.y >= y && e.y < y + h) {
      this._verlassen();
      return true;
    }
    return false;
  }

  _empfange() {
    const liste = this.netz.lesen();
    for (let i = 0; i < liste.length; i++) {
      const n = liste[i];
      if (n.a === 'lobby' && n.n === this.netz.lobby_nr) {
        this.netz.nachrichten.unshift(...liste.slice(i + 1));
        this.zurueck(true);
        return;
      }
      if (n.a === 'pos' && n.runde === this.netz.runde) {
        if ([n.x, n.y, n.m, n.t].every(zahl) && n.m >= 0 && n.t >= 0) {
          this.gegner = { x: Math.trunc(n.x), y: Math.trunc(n.y), m: Math.trunc(n.m), t: n.t, tot: n.tot === true };
        }
      } else if (n.a === 'los' && !this.netz.gastgeber && Number.isInteger(n.runde) &&
                 n.runde > this.netz.runde && turm_daten.code_sauber(n.code ?? '')) {
        // Der Gastgeber hat die nächste Runde gestartet
        this.netz.runde = n.runde;
        this.code = this.netz.code = turm_daten.code_sauber(n.code);
        this.neustart();
      }
    }
  }

  schritt() {
    this._empfange();
    if (this.weg_hier) return;
    const jetzt = performance.now();
    if (jetzt >= this.start) {
      // Beide Uhren laufen ab demselben Augenblick, auch im Hintergrund
      if (!this.vorbei) {
        this.anzeige.starten();
        this.anzeige.startzeit = uhr.jetzt() - Math.round(jetzt - this.start);
      }
      super.schritt();
    }

    if (this.beide_fertig && !this.gewertet) {
      this.gewertet = true;
      const ergebnis = this.vergleich();
      if (ergebnis) this.stand[ergebnis > 0 ? 0 : 1]++;
    }

    if (++this.takt % ABSTAND === 0) {
      const [, x, y] = this.stelle();
      this.netz.sende({
        a: 'pos', runde: this.netz.runde, x, y,
        m: this.anzeige.meter, t: this.anzeige.zeit, tot: this.vorbei
      });
      // Bis der Gast die neue Runde bemerkt, wird sie wiederholt
      if (this.netz.gastgeber && this.netz.runde > 1 && this.gegner === null) {
        this.netz.sende({ a: 'los', code: this.code, runde: this.netz.runde });
      }
    }
  }

  zeilen() {
    const zeilen = super.zeilen();
    zeilen.splice(1, 0, `${this.netz.partner_name}: ${this.gegner?.m ?? 0} m`);
    return zeilen;
  }

  zeichnen(ctx) {
    const mitte = v.breite / 2;
    this.ui.beginne();
    if (!this.vorbei) {
      this.zeichneSpiel(ctx);
      this.zeichneHinweis(ctx, 'ESC: Rennen verlassen');
      if (this.gegner && !this.gegner.tot) {
        const f = gibtEs(this.netz.partner_skin) ? figur(this.netz.partner_skin) : null;
        this.zeichneFigur(ctx, this.netz.partner_name, this.gegner.x, this.gegner.y, f?.bild, f?.fussRand);
      }
      const rest = this.start - performance.now();
      if (rest > 0) umrissText(ctx, String(Math.floor(rest / 1000) + 1), 36, GOLD, mitte, 300);
      if (eingabe.istTouch) {
        klotz(ctx, this.x_kasten, STEIN, 4);
        schreiben(ctx, 'X', 20, WEISS, { center: [this.x_kasten[0] + 33, 46] });
      }
    } else {
      fuelle(ctx, 'rgb(20,20,20)', 0, 0, v.breite, v.hoehe);
      this.zeichne_ergebnis(ctx, mitte);
    }

    if (this.netz.weg) {
      umrissText(ctx, 'Verbindung getrennt.', 20, ROT, mitte, 740);
    } else if (performance.now() - this.esc < 2500) {
      umrissText(ctx, eingabe.istTouch ? 'Nochmal X: Rennen verlassen' : 'Nochmal ESC: Rennen verlassen',
        20, ROT, mitte, 740);
    }
  }

  zeichne_ergebnis(ctx, mitte) {
    const meine = turm_daten.wert_text(this.code, this.anzeige.meter, this.anzeige.zeit);
    const seine = this.gegner ? turm_daten.wert_text(this.code, this.gegner.m, this.gegner.t) : '0 m';
    let titel, farbe, unter;

    if (!this.beide_fertig) {
      [titel, farbe] = this.geschafft ? ['GESCHAFFT!', GOLD] : ['Du bist unten.', ROT];
      unter = t('{} klettert noch: {}', this.netz.partner_name, seine);
    } else {
      [titel, farbe] = { 1: ['GEWONNEN!', GOLD], '-1': ['Verloren.', ROT], 0: ['Unentschieden!', WEISS] }[this.vergleich()];
      unter = `${this.netz.partner_name}: ${seine}`;
    }

    umrissText(ctx, titel, 36, farbe, mitte, 180);
    schreiben(ctx, t('Du: {}', meine), 20, WEISS, { midtop: [mitte, 290] });
    schreiben(ctx, unter, 20, WEISS, { midtop: [mitte, 340] });
    schreiben(ctx, t('Turnier: Runde {} von {}   Stand {} : {}', this.runde_im_turnier, RUNDEN, ...this.stand),
      20, GOLD, { midtop: [mitte, 420] });

    const letzte = this.runde_im_turnier === RUNDEN;
    if (this.beide_fertig) {
      if (letzte) {
        const [ich, er] = this.stand;
        umrissText(ctx, ich > er ? 'TURNIER GEWONNEN!' : ich < er ? 'Turnier verloren.' : 'Turnier unentschieden.',
          20, ich >= er ? GOLD : ROT, mitte, 490);
      }
      if (!this.netz.gastgeber) {
        umrissText(ctx, 'Der Gastgeber startet das nächste Rennen.', 20, BLASS, mitte, 560);
      }
    }
    if (this.endeSeit < 30) return;
    const weiter = this.beide_fertig && this.netz.gastgeber && !this.netz.weg;
    if (weiter) {
      this.ui.knopf(ctx, [mitte - 430, 620, 410, 64], letzte ? 'Neues Turnier' : 'Nächste Runde',
        () => this.naechste(), { gewaehlt: true });
    }
    this.ui.knopf(ctx, [weiter ? mitte + 20 : mitte - 205, 620, 410, 64], 'Zur Lobby', () => this._verlassen());
  }
}

registriereSzene('rennen', (daten) => new Rennen(daten));
