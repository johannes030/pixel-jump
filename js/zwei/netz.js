// Verbindung zu zweit über WebRTC. Zum Finden dient der freie Vermittlungs-
// dienst von PeerJS (nur dafür, die Daten gehen direkt bzw. über dessen
// Weiterleitung). Der Gastgeber bekommt einen kurzen Raum-Code, genau ein
// Gast darf hinein. Alles Empfangene ist fremd und wird geprüft.

import { SERVER } from './weiterleitung.js';
import { gibt_es } from './relais.js';
import { name_sauber } from './daten.js';

export const VERSION = 4;
export const RAUM_LAENGE = 5;
// Ohne 0/O und 1/I, die verwechselt man
const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const VORSATZ = 'pixeljump3-';
// Millisekunden
const PULS = 1000, STILLE = 12000, HALLO_FRIST = 8000, BEITRITT_FRIST = 20000;
const MAX_NACHRICHT = 2000, MAX_WARTEND = 300;

export const VERLASSEN = 'Der Mitspieler hat das Spiel verlassen.';
export const ABGERISSEN = 'Die Verbindung ist abgerissen.';
const KEIN_DIENST = 'Der Vermittlungsdienst ist nicht erreichbar.';
const KEINE_VERBINDUNG = 'Keine Verbindung. Geht beide ins selbe WLAN.';

export const raum_sauber = (text) => [...String(text ?? '').toUpperCase()]
  .filter((z) => ZEICHEN.includes(z)).join('').slice(0, RAUM_LAENGE);

export const raum_link = (code) => `${location.origin}${location.pathname}?raum=${code}`;

export function neuer_raum() {
  return [...crypto.getRandomValues(new Uint32Array(RAUM_LAENGE))]
    .map((n) => ZEICHEN[n % ZEICHEN.length]).join('');
}

// PeerJS liegt im Ordner und wird erst geladen, wenn jemand online spielt
let laden = null;
export function ladePeer() {
  laden ??= new Promise((gut, schlecht) => {
    if (window.Peer) return gut(window.Peer);
    const skript = document.createElement('script');
    skript.src = new URL('./vendor/peerjs-1.5.5.min.js', import.meta.url).href;
    skript.onload = () => gut(window.Peer);
    skript.onerror = () => { laden = null; skript.remove(); schlecht(new Error('PeerJS fehlt')); };
    document.head.append(skript);
  });
  return laden;
}

// Text -> Nachricht {a: ...} oder null
export function lies(daten) {
  if (typeof daten !== 'string' || daten.length > MAX_NACHRICHT) return null;
  try {
    const n = JSON.parse(daten);
    return n && typeof n === 'object' && !Array.isArray(n) && typeof n.a === 'string' ? n : null;
  } catch { return null; }
}

export function schicke(conn, nachricht) {
  try { if (conn.open) conn.send(JSON.stringify(nachricht)); } catch { /* gleich zu */ }
}

// Eine stehende Verbindung zu genau einem Mitspieler
class Verbindung {
  constructor(peer, conn, gastgeber) {
    this.peer = peer;
    this.conn = conn;
    this.gastgeber = gastgeber;
    this.partner_name = '';
    this.partner_skin = '';
    // Was gespielt wird: 'zwei' oder 'rennen' (mit Turm-Code)
    this.art = 'zwei';
    this.code = null;
    this.runde = 1;
    // Bild vom Gastgeber (nur beim Gast)
    this.bild = null;
    // Warum die Verbindung zu Ende ist, sonst null
    this.weg = null;
    this.nachrichten = [];
    this.gehoert = this.takt = performance.now();
    this.uhr = setInterval(() => this._puls(), PULS);
    this.tschuess = () => this.schliessen();
    addEventListener('pagehide', this.tschuess);
    conn.on('close', () => this._ende(ABGERISSEN));
    conn.on('error', () => this._ende(ABGERISSEN));
  }

  _puls() {
    const jetzt = performance.now();
    // War die eigene Seite eingeschlafen, zählt die Stille erst ab jetzt
    if (jetzt - this.takt > 3 * PULS) this.gehoert = jetzt;
    this.takt = jetzt;
    this.sende({ a: 'puls' });
    if (jetzt - this.gehoert > STILLE) this._ende(ABGERISSEN);
  }

  empfange(daten) {
    this.gehoert = performance.now();
    const n = lies(daten);
    if (!n || this.weg) return;
    if (n.a === 'tschuess') this._ende(VERLASSEN);
    else if (n.a !== 'puls' && this.nachrichten.length < MAX_WARTEND) this.nachrichten.push(n);
  }

  // Alle seit dem letzten Aufruf angekommenen Nachrichten
  lesen() {
    const liste = this.nachrichten;
    this.nachrichten = [];
    return liste;
  }

  sende(nachricht) {
    if (!this.weg) schicke(this.conn, nachricht);
  }

  _ende(grund) {
    if (this.weg) return;
    this.weg = grund;
    clearInterval(this.uhr);
    removeEventListener('pagehide', this.tschuess);
    // Kurz warten, damit der Abschied noch hinausgeht
    setTimeout(() => this.peer.destroy(), 400);
  }

  schliessen() {
    this.sende({ a: 'tschuess' });
    this._ende(VERLASSEN);
    for (const spur of this.video?.strom.getTracks() ?? []) spur.stop();
  }
}

export function peer_fehler(fehler) {
  if (fehler.type === 'peer-unavailable') return 'Diesen Raum gibt es nicht.';
  if (fehler.type === 'browser-incompatible') return 'Dieser Browser kann nicht online spielen.';
  if (fehler.type === 'webrtc') return KEINE_VERBINDUNG;
  return KEIN_DIENST;
}

// Gemeinsames von Gastgeber und Gast. Abfragen: code, fehler, verbindung
class Lobby {
  constructor() {
    this.fehler = null;
    this.verbindung = null;
    this.peer = null;
    this.zu = false;
    // true: die Verbindung gehört jetzt der Partie
    this.genommen = false;
  }

  async _starte(id) {
    let Peer;
    try { Peer = await ladePeer(); } catch { this.fehler = KEIN_DIENST; return null; }
    if (this.zu) return null;
    try {
      const wahl = { debug: 0, config: { iceServers: SERVER } };
      this.peer = id ? new Peer(id, wahl) : new Peer(wahl);
    } catch {
      this.fehler = 'Dieser Browser kann nicht online spielen.';
      return null;
    }
    return this.peer;
  }

  nimm() {
    this.genommen = true;
    return this.verbindung;
  }

  schliessen() {
    this.zu = true;
    clearTimeout(this.frist);
    if (this.genommen) return;
    if (this.verbindung) this.verbindung.schliessen();
    else this.peer?.destroy();
  }
}

// Eröffnen: wartet auf genau einen Gast
export class Raum extends Lobby {
  // art 'zwei' oder 'rennen' (dann mit dem Turm-Code)
  constructor({ name, art = 'zwei', turm = null }) {
    super();
    this.gastgeber = true;
    this.code = null;
    this.angaben = { name: name_sauber(name), art, turm };
    this.anwaerter = null;
    this._oeffne(0);
  }

  async _oeffne(versuch) {
    const raum = neuer_raum();
    const peer = await this._starte(VORSATZ + raum);
    if (!peer) return;
    peer.on('open', () => { this.code = raum; });
    peer.on('connection', (conn) => this._anklopfen(conn));
    peer.on('error', (f) => {
      if (this.verbindung) return;
      if (f.type === 'unavailable-id' && versuch < 4) {
        peer.destroy();
        this._oeffne(versuch + 1);
      } else {
        this.fehler = peer_fehler(f);
      }
    });
    // Nach dem Teilen-Fenster am Handy ist die Leitung zum Dienst oft weg
    peer.on('disconnected', () => {
      if (!this.zu && !this.genommen) {
        setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1000);
      }
    });
  }

  _anklopfen(conn) {
    const weg = (grund) => {
      conn.on('open', () => {
        schicke(conn, { a: 'nein', grund });
        setTimeout(() => conn.close(), 800);
      });
    };
    if (this.anwaerter || this.verbindung || this.zu) return weg('voll');
    if (conn.serialization !== 'raw') return weg('version');
    this.anwaerter = conn;
    const frei = () => {
      if (this.anwaerter === conn && !this.verbindung) this.anwaerter = null;
    };
    const frist = setTimeout(() => { frei(); if (!this.verbindung) conn.close(); }, HALLO_FRIST);
    conn.on('close', frei);
    conn.on('data', (daten) => {
      if (this.verbindung) {
        if (this.verbindung.conn === conn) this.verbindung.empfange(daten);
        return;
      }
      const n = lies(daten);
      // Ein Handy will Steuergerät sein, hier wird aber normal gespielt
      if (n?.a === 'steuer') {
        schicke(conn, { a: 'nein', grund: 'spiel' });
        return;
      }
      if (this.anwaerter !== conn || n?.a !== 'hallo' || this.zu) return;
      if (n.v !== VERSION) {
        schicke(conn, { a: 'nein', grund: 'version' });
        return;
      }
      clearTimeout(frist);
      const { name, art, turm } = this.angaben;
      const verbindung = new Verbindung(this.peer, conn, true);
      verbindung.partner_name = name_sauber(n.name) || 'P2';
      verbindung.partner_skin = typeof n.skin === 'string' ? n.skin.slice(0, 80) : '';
      verbindung.art = art;
      verbindung.code = turm;
      schicke(conn, { a: 'willkommen', v: VERSION, name, art, code: turm });
      this.verbindung = verbindung;
    });
  }
}

// Beitreten mit dem Raum-Code
export class Beitritt extends Lobby {
  constructor(raum, { name, skin }) {
    super();
    this.gastgeber = false;
    this.code = raum_sauber(raum);
    this.angaben = { name: name_sauber(name), skin };
    this.frist = setTimeout(() => {
      if (!this.verbindung) this.fehler ??= KEINE_VERBINDUNG;
    }, BEITRITT_FRIST);
    this._oeffne();
  }

  async _oeffne() {
    const peer = await this._starte(null);
    if (!peer) return;
    const ziel = VORSATZ + this.code;
    let anruf = null;
    // Das Bild des Gastgebers; nur von ihm
    peer.on('call', (ruf) => {
      if (ruf.peer !== ziel || anruf) return ruf.close();
      anruf = ruf;
      ruf.answer();
      ruf.on('stream', (strom) => {
        if (this.verbindung) {
          this.verbindung.bild = strom;
          this.verbindung.anruf = ruf;
        } else {
          this.strom = strom;
          this.anruf = ruf;
        }
      });
    });
    peer.on('error', async (f) => {
      if (this.verbindung) return;
      // Vielleicht streamt jemand unter diesem Code
      if (f.type === 'peer-unavailable' && await gibt_es(ziel)) this.stream = true;
      else if (!this.verbindung) this.fehler = peer_fehler(f);
    });
    peer.on('open', () => {
      if (this.zu || this.verbindung) return;
      const conn = peer.connect(ziel, { serialization: 'raw', reliable: true });
      conn.on('open', () => schicke(conn, {
        a: 'hallo', v: VERSION, name: this.angaben.name, skin: this.angaben.skin
      }));
      conn.on('data', (daten) => {
        if (this.verbindung) return this.verbindung.empfange(daten);
        const n = lies(daten);
        if (n?.a === 'nein') {
          // Ein Stream: der Reiter macht daraus ein Steuergerät
          if (n.grund === 'stream') {
            this.stream = true;
            return;
          }
          this.fehler = n.grund === 'voll' ? 'In diesem Raum spielen schon zwei.'
            : 'Der andere hat eine andere Spielversion.';
        } else if (n?.a === 'willkommen' && n.v === VERSION) {
          const verbindung = new Verbindung(peer, conn, false);
          verbindung.partner_name = name_sauber(n.name) || 'P1';
          verbindung.art = n.art === 'rennen' ? 'rennen' : 'zwei';
          verbindung.code = typeof n.code === 'string' ? n.code.slice(0, 20) : null;
          verbindung.bild = this.strom ?? null;
          verbindung.anruf = this.anruf ?? null;
          this.verbindung = verbindung;
        }
      });
      conn.on('close', () => { if (!this.verbindung) this.fehler ??= KEINE_VERBINDUNG; });
    });
  }
}
