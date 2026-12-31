// Die Partie beim Gastgeber (P1): Er rechnet alles und schickt sein Bild als
// Video samt den Namen der Töne. Der Gast schickt nur Tasten und Klicks
// (zweispieler_netz.py, HostSpiel).

import { v } from '../kern/variabel.js';
import { klang } from '../kern/ton.js';
import { pause } from '../kern/pause.js';
import { eingabe } from '../kern/eingabe.js';
import { flaeche } from '../kern/grafik.js';
import { drin } from './daten.js';

const KNOEPFE = { bestaetigt: 'Enter', zurueck: 'KeyA', vor: 'KeyD' };
const INS_MENUE = 'Der Mitspieler ist ins Menü gegangen.';

export class HostNetz {
  constructor(verbindung, spiel) {
    this.verbindung = verbindung;
    this.spiel = spiel;
    this.gehalten = 0;
    this.getippt = 0;
    this.zustand = '';
    this.pause = false;
    klang.mithoeren = [];

    // Kleiner als das Spielbild: das hält die Verzögerung niedrig
    const handy = eingabe.istTouch;
    this.sendebild = flaeche(handy ? 750 : 1125, handy ? 400 : 600);
    this.ctx = this.sendebild.getContext('2d', { alpha: false });
    this.ctx.fillRect(0, 0, this.sendebild.width, this.sendebild.height);
    this.strom = this.sendebild.captureStream(handy ? 30 : 60);
    for (const spur of this.strom.getVideoTracks()) spur.contentHint = 'motion';
    this.anruf = verbindung.peer.call(verbindung.conn.peer, this.strom);
    this._stelle_ein(0);

    this.uhr = setInterval(() => this._wache(), 250);
  }

  // Sobald die Video-Verbindung steht: genug Bandbreite. Scharf halten: verwaschene Pixel stören mehr als
  // einzelne ausgelassene Bilder
  async _stelle_ein(versuch) {
    const sender = this.anruf?.peerConnection?.getSenders().find((s) => s.track);
    try {
      const werte = sender.getParameters();
      werte.encodings[0].maxBitrate = 4000000;
      werte.degradationPreference = 'maintain-resolution';
      await sender.setParameters(werte);
    } catch {
      if (versuch < 10 && !this.verbindung.weg) {
        this.zeit = setTimeout(() => this._stelle_ein(versuch + 1), 500);
      }
    }
  }

  // Läuft auch in der Pause: der Gast soll wissen, warum nichts passiert
  _wache() {
    const an = pause.offen || document.hidden;
    if (an !== this.pause) {
      this.pause = an;
      this.verbindung.sende({ a: 'pause', an });
    }
    if (!an) return;
    // In der Pause zählen die Knöpfe des Gasts nicht
    for (const n of this.verbindung.lesen()) if (n.a === 'tasten') this._tasten(n);
    this.getippt = 0;
    if (this.verbindung.weg) pause.schliessen();
  }

  _tasten(n) {
    this.gehalten = Number.isInteger(n.b) ? n.b & 7 : 0;
    // Auch ein ganz kurzer Tipper zählt
    this.getippt |= this.gehalten;
  }

  // false: die Partie ist zu Ende
  vor_schritt() {
    const spiel = this.spiel;
    let gedrueckt = 0;
    for (const n of this.verbindung.lesen()) {
      if (n.a === 'tasten') {
        this._tasten(n);
        continue;
      }
      if (++gedrueckt > 8) continue;
      if (n.a === 'emote') {
        spiel.emote(1, n.e);
        continue;
      }
      spiel.vom_gast = INS_MENUE;
      if (n.a === 'knopf' && n.k === 'neustart') spiel.neustart();
      else if (n.a === 'knopf' && Object.hasOwn(KNOEPFE, n.k)) spiel.taste(KNOEPFE[n.k]);
      else if (n.a === 'klick' && !spiel.sperre && Number.isFinite(n.x) && Number.isFinite(n.y)) {
        const knopf = spiel.knoepfe.find(([kasten, , nur_selbst]) => !nur_selbst && drin(kasten, n.x, n.y));
        knopf?.[1]();
      }
      spiel.vom_gast = null;
      if (spiel.beendet) return false;
    }
    if (this.verbindung.weg) {
      spiel.zurueck(this.verbindung.weg);
      return false;
    }
    return true;
  }

  tasten() {
    const bits = this.gehalten | this.getippt;
    return [0, 1, 2].map((i) => !!(bits >> i & 1));
  }

  nach_schritt() {
    this.getippt = 0;
    const toene = klang.mithoeren;
    if (toene?.length) this.verbindung.sende({ a: 'toene', t: toene.splice(0).slice(0, 8) });
    const zustand = this.spiel.zustand;
    if (zustand !== this.zustand) {
      this.zustand = zustand;
      this.verbindung.sende({ a: 'zustand', z: zustand });
    }
  }

  // Das fertige Bild in die Sende-Fläche kopieren
  bild(ctx) {
    this.ctx.drawImage(ctx.canvas, 0, 0, v.breite, v.hoehe,
      0, 0, this.sendebild.width, this.sendebild.height);
  }

  schliessen() {
    clearInterval(this.uhr);
    clearTimeout(this.zeit);
    klang.mithoeren = null;
    this.verbindung.schliessen();
    for (const spur of this.strom.getTracks()) spur.stop();
  }
}
