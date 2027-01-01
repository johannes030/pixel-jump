// Die Partie beim Gast (P2): nur Tasten und Klicks hin, Bild und Töne zurück
// (zweispieler_netz.py, GastSpiel). Szene 'zwei_gast'.

import { v } from '../kern/variabel.js';
import { klang } from '../kern/ton.js';
import { eingabe } from '../kern/eingabe.js';
import { szenen } from '../kern/szenen.js';
import { registriereSzene } from '../kern/registry.js';
import { fuelle, klotz, schreiben, umrissText, STEIN, GOLD, WEISS } from '../kern/grafik.js';
import { alle_tasten, oder, wisch, zeichne_netz_tasten } from './partie.js';
import { drin } from './daten.js';
import { EmoteWahl, EMOTE_TASTEN, SPERRE_EMOTE } from './emotes.js';

const TOENE = new Set(['sprung', 'landung', 'start', 'geschafft', 'verpasst', 'meilenstein', 'rekord',
  'ende', 'wind', 'schnee', 'rutschen', 'ballon_kommt', 'einsteigen', 'absetzen', 'karte']);
const ZURUECK = ['KeyA', 'KeyW', 'ArrowLeft', 'ArrowUp'];
const VOR = ['KeyD', 'KeyS', 'ArrowRight', 'ArrowDown'];
// Verlassen-Knopf für Finger, unten in der Mitte
const X_KASTEN = [715, 730, 70, 62];

class GastSpiel {
  constructor({ verbindung, zurueck = null }) {
    this.verbindung = verbindung;
    this.beim_ende = zurueck;
    this.zustand = 'erklaerung';
    this.pause = false;
    this.gesendet = 0;
    // Zeitpunkt des ersten ESC
    this.esc = -1e9;
    this.zeiger = null;
    this.video = null;
    this.emote_pause = 0;
    // Gezeigt wird es im Bild des Gastgebers
    this.wahl_emote = new EmoteWahl((i, name) => {
      if (this.emote_pause) return;
      this.emote_pause = SPERRE_EMOTE;
      this.verbindung.sende({ a: 'emote', e: name });
    });
    // Neben dem X unten in der Mitte
    this.wahl_emote.knoepfe = eingabe.istTouch ? [{ spieler: 1, kasten: [805, 736, 62, 56] }] : [];
    this.wahl_emote.orte = [null, [750, eingabe.istTouch ? 610 : 706]];
  }

  get pausierbar() { return false; }
  get steuerung() { return !this.pause && (this.zustand === 'anlauf' || this.zustand === 'lauf'); }

  betreten() {
    const video = this.video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    // Manche Handys entpacken nur Videos, die auf der Seite liegen
    video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none';
    document.body.append(video);
    // Weg vom Fenster: keine Taste bleibt hängen
    this.los = () => this._sende_tasten(0);
    addEventListener('blur', this.los);
    document.addEventListener('visibilitychange', this.los);
  }

  verlassen() {
    removeEventListener('blur', this.los);
    document.removeEventListener('visibilitychange', this.los);
    this.video.srcObject = null;
    this.video.remove();
  }

  zurueck(meldung = '') {
    this.beim_ende?.(meldung);
    szenen.schliesse();
  }

  // Erst beim zweiten Mal wird wirklich verlassen
  _verlassen() {
    if (performance.now() - this.esc < 3000) {
      this._knopf('lobby');
      this.zurueck();
    } else this.esc = performance.now();
  }

  _sende_tasten(bits) {
    if (bits === this.gesendet) return;
    this.gesendet = bits;
    this.verbindung.sende({ a: 'tasten', b: bits });
  }

  _knopf(k) { this.verbindung.sende({ a: 'knopf', k }); }

  ereignis(e) {
    if (this.wahl_emote.ereignis(e, (code) => (EMOTE_TASTEN.includes(code) ? 1 : null))) return true;
    if (e.art === 'taste') {
      if (e.wiederholung) return true;
      if (e.code === 'Escape') this._verlassen();
      else if (e.code === 'KeyE') this._knopf('neustart');
      else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') this._knopf('bestaetigt');
      else if (ZURUECK.includes(e.code)) this._knopf('zurueck');
      else if (VOR.includes(e.code)) this._knopf('vor');
      return true;
    }
    if (e.art === 'zeiger_runter') {
      // Weiterreichen an die Wisch-Steuerung
      if (this.steuerung && e.zeiger !== 'mouse' && !drin(X_KASTEN, e.x, e.y)) return false;
      if (eingabe.istTouch && drin(X_KASTEN, e.x, e.y)) this._verlassen();
      else if (e.knopf === 0) this.zeiger = e.id;
    } else if (e.art === 'zeiger_hoch' && this.zeiger === e.id) {
      this.zeiger = null;
      this.verbindung.sende({ a: 'klick', x: Math.round(e.x), y: Math.round(e.y) });
    }
    return true;
  }

  schritt() {
    const liste = this.verbindung.lesen();
    for (let i = 0; i < liste.length; i++) {
      const n = liste[i];
      // Der Gastgeber ist zurück in der Lobby. Was danach kam, gehört dorthin
      if (n.a === 'lobby' && n.n === this.verbindung.lobby_nr) {
        this.verbindung.nachrichten.unshift(...liste.slice(i + 1));
        this.zurueck();
        return;
      }
      if (n.a === 'toene' && Array.isArray(n.t)) {
        for (const name of n.t.slice(0, 8)) if (TOENE.has(name)) klang.spiele(name);
      } else if (n.a === 'zustand') {
        this.zustand = String(n.z);
      } else if (n.a === 'pause') {
        this.pause = n.an === true;
      }
    }
    if (this.verbindung.weg) {
      this.zurueck(this.verbindung.weg);
      return;
    }
    this.wahl_emote.schritt();
    this.emote_pause = Math.max(0, this.emote_pause - 1);
    this._bild_holen();
    const tasten = oder(alle_tasten(), wisch());
    this._sende_tasten(tasten.reduce((bits, an, i) => bits | (an ? 1 << i : 0), 0));
  }

  _bild_holen() {
    const { bild, anruf } = this.verbindung;
    if (!bild || this.video.srcObject === bild) return;
    this.video.srcObject = bild;
    this.video.play().catch(() => {});
    // So wenig Puffer wie möglich
    for (const r of anruf?.peerConnection?.getReceivers() ?? []) {
      try {
        if ('jitterBufferTarget' in r) r.jitterBufferTarget = 0;
        else r.playoutDelayHint = 0;
      } catch { /* dann eben nicht */ }
    }
  }

  zeichnen(ctx) {
    const mitte = v.breite / 2;
    if (this.video.videoWidth) {
      ctx.drawImage(this.video, 0, 0, v.breite, v.hoehe);
    } else {
      fuelle(ctx, 'rgb(20,20,30)', 0, 0, v.breite, v.hoehe);
      umrissText(ctx, 'Warte auf den Gastgeber ...', 14, WEISS, mitte, v.hoehe / 2);
    }
    if (this.zustand === 'erklaerung' && this.video.videoWidth) {
      zeichne_netz_tasten(ctx);
    }
    if (this.pause) {
      fuelle(ctx, 'rgba(0,0,0,0.5)', 0, 0, v.breite, v.hoehe);
      umrissText(ctx, 'Pause beim Gastgeber', 20, GOLD, mitte, v.hoehe / 2 - 20);
    }
    if (eingabe.istTouch) {
      ctx.globalAlpha = 0.7;
      klotz(ctx, X_KASTEN, STEIN, 4);
      ctx.globalAlpha = 1;
      schreiben(ctx, 'X', 20, WEISS, { center: [mitte, 762] });
    }
    this.wahl_emote.zeichnen(ctx);
    if (performance.now() - this.esc < 3000) {
      umrissText(ctx, eingabe.istTouch ? 'Nochmal X: Zur Lobby' : 'Nochmal ESC: Zur Lobby',
        14, GOLD, mitte, 120);
    }
  }
}

registriereSzene('zwei_gast', (daten) => new GastSpiel(daten));
