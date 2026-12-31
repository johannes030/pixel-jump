// "Streamen": Dieses Gerät zeigt das Spiel, bis zu zwei Handys sind nur
// Steuergeräte (steuer.js). Der Raum bleibt offen, solange v.streamen an ist,
// egal welche Szene gerade läuft. Alles Empfangene ist fremd und wird geprüft.
//
// Handy -> Gerät: steuer {v, id, name, skin, p}, tasten {b}, knopf {k},
//                 angaben {name, skin}, fort {an}, puls, tschuess
// Gerät -> Handy: platz {p}, stand {...}, nein {grund}

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { szenen } from '../kern/szenen.js';
import { pause } from '../kern/pause.js';
import { SERVER } from './weiterleitung.js';
import {
  lies, schicke, ladePeer, neuer_raum, peer_fehler, raum_sauber, VORSATZ, RAUM_LAENGE
} from './netz.js';
import { name_sauber } from './daten.js';

export const STEUER_VERSION = 1;
export const KNOEPFE = ['start', 'weiter', 'neustart', 'menue', 'pause', 'auswahl'];
// Millisekunden: ohne neue Meldung gelten die Tasten als losgelassen
const TASTEN_FRIST = 700;
const STILLE = 5000, STILLE_FORT = 60000, HALLO_FRIST = 8000, MAX_WARTEND = 4;
const ABLAGE = 'pj_stream_raum';

export const steuer_link = (code) => `${location.origin}${location.pathname}?steuer=${code}`;

const merke_raum = (code) => { try { sessionStorage.setItem(ABLAGE, code); } catch { /* egal */ } };
function gemerkter_raum() {
  try {
    const code = raum_sauber(sessionStorage.getItem(ABLAGE));
    return code.length === RAUM_LAENGE ? code : null;
  } catch { return null; }
}

const skin_text = (skin) => (typeof skin === 'string' ? skin.slice(0, 80) : '');

export const stream = {
  an: false,
  code: null,
  fehler: '',
  peer: null,
  // Je Platz null oder {kennung, conn, name, skin, bits, getippt, ...}
  sitze: [null, null],
  // Warum gerade pausiert ist
  meldung: '',
  wartend: new Set(),

  // Verbunden und gerade vorne
  da(i) {
    const sitz = this.sitze[i];
    return !!(sitz?.conn && !sitz.fort);
  },

  // [links, rechts, springen, ziehen] vom Handy
  tasten(i) {
    const sitz = this.sitze[i];
    const bits = sitz?.conn ? sitz.bits | sitz.getippt : 0;
    return [0, 1, 2, 3].map((n) => !!(bits >> n & 1));
  },

  schrittEnde() {
    for (const sitz of this.sitze) if (sitz) sitz.getippt = 0;
  },

  // ===== Raum =====

  pruefe() {
    if (v.streamen && !this.an) this._an();
    else if (!v.streamen && this.an) this._aus();
  },

  _an() {
    this.an = true;
    this.fehler = '';
    this.takt = performance.now();
    this.uhr = setInterval(() => this._takt(), 100);
    this._oeffne(gemerkter_raum(), 0);
  },

  _aus() {
    this.an = false;
    clearInterval(this.uhr);
    clearTimeout(this.neu);
    for (const sitz of this.sitze) if (sitz?.conn) schicke(sitz.conn, { a: 'nein', grund: 'zu' });
    const peer = this.peer;
    // Kurz warten, damit der Abschied noch hinausgeht
    setTimeout(() => peer?.destroy(), 400);
    this.peer = null;
    this.code = null;
    this.fehler = '';
    this.meldung = '';
    this.sitze = [null, null];
    this.wartend.clear();
    try { sessionStorage.removeItem(ABLAGE); } catch { /* egal */ }
  },

  async _oeffne(wunsch, versuch) {
    let Peer, peer;
    const raum = wunsch ?? neuer_raum();
    try {
      Peer = await ladePeer();
      if (!this.an || this.peer) return;
      peer = new Peer(VORSATZ + raum, { debug: 0, config: { iceServers: SERVER } });
    } catch {
      this.fehler = 'Der Vermittlungsdienst ist nicht erreichbar.';
      this._nochmal(wunsch, versuch);
      return;
    }
    this.peer = peer;
    peer.on('open', () => {
      if (this.peer !== peer) return;
      this.code = raum;
      this.fehler = '';
      merke_raum(raum);
    });
    peer.on('connection', (conn) => this._anklopfen(conn));
    peer.on('error', (f) => {
      if (this.peer !== peer) return;
      if (f.type === 'unavailable-id' && !this.code) {
        // Nach dem Neuladen hält der Dienst den alten Raum noch kurz
        this.peer = null;
        peer.destroy();
        this._nochmal(versuch < 3 ? wunsch : null, versuch + 1, 1500);
        return;
      }
      this.fehler = peer_fehler(f);
      if (!this.code || peer.destroyed) {
        this.peer = null;
        this.code = null;
        peer.destroy();
        this._nochmal(wunsch, versuch);
      }
    });
    peer.on('disconnected', () => {
      setTimeout(() => {
        if (this.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect();
      }, 1000);
    });
  },

  _nochmal(wunsch, versuch, warten = 5000) {
    clearTimeout(this.neu);
    if (this.an) this.neu = setTimeout(() => this._oeffne(wunsch, versuch), warten);
  },

  // ===== Handys =====

  _anklopfen(conn) {
    const ab = (grund) => {
      schicke(conn, { a: 'nein', grund });
      setTimeout(() => conn.close(), 800);
    };
    if (conn.serialization !== 'raw' || this.wartend.size >= MAX_WARTEND) {
      conn.on('open', () => conn.close());
      return;
    }
    this.wartend.add(conn);
    const frist = setTimeout(() => { if (this.wartend.delete(conn)) conn.close(); }, HALLO_FRIST);
    conn.on('data', (daten) => {
      const i = this.sitze.findIndex((s) => s?.conn === conn);
      if (i >= 0) return this._empfange(i, daten);
      if (!this.wartend.delete(conn)) return;
      clearTimeout(frist);
      const n = lies(daten);
      if (!this.an) return ab('zu');
      // Ein normaler Mitspieler: er soll als Steuergerät kommen
      if (n?.a === 'hallo') return ab('stream');
      if (n?.a !== 'steuer') return conn.close();
      if (n.v !== STEUER_VERSION) return ab('version');
      this._setze(conn, n, ab);
    });
    const zu = () => {
      this.wartend.delete(conn);
      const i = this.sitze.findIndex((s) => s?.conn === conn);
      if (i >= 0) this._trenne(i);
    };
    conn.on('close', zu);
    conn.on('error', zu);
  },

  _setze(conn, n, ab) {
    const kennung = typeof n.id === 'string' ? n.id.slice(0, 32) : '';
    if (!kennung) return conn.close();
    // Zuerst der eigene alte Platz, dann ein nie benutzter, dann ein verlassener
    let i = this.sitze.findIndex((s) => s?.kennung === kennung);
    // Nach dem Neuladen des Geräts: wieder P1 bzw. P2 wie vorher
    if (i < 0 && (n.p === 0 || n.p === 1) && !this.sitze[n.p]) i = n.p;
    if (i < 0) i = this.sitze.findIndex((s) => !s);
    if (i < 0) i = this.sitze.findIndex((s) => !s.conn);
    if (i < 0) return ab('voll');
    const alt = this.sitze[i]?.conn;
    this.sitze[i] = {
      kennung, conn, name: name_sauber(n.name) || `P${i + 1}`, skin: skin_text(n.skin),
      bits: 0, getippt: 0, gehoert: performance.now(), tasten_zeit: 0, knopf_zeit: 0,
      fort: false, stand: '', gesendet: 0
    };
    if (alt && alt !== conn) {
      schicke(alt, { a: 'nein', grund: 'ersetzt' });
      setTimeout(() => alt.close(), 800);
    }
    this.meldung = '';
    schicke(conn, { a: 'platz', v: STEUER_VERSION, p: i });
  },

  _trenne(i) {
    const sitz = this.sitze[i];
    if (!sitz?.conn) return;
    const { conn } = sitz;
    sitz.conn = null;
    sitz.bits = sitz.getippt = 0;
    if (!sitz.fort) this._verloren(sitz);
    conn.close();
  },

  // Läuft gerade eine Runde, wird sie angehalten
  _verloren(sitz) {
    const szene = szenen.oben;
    if (szene?.name !== 'zwei' || szene.netz) return;
    if (szene.zustand !== 'anlauf' && szene.zustand !== 'lauf') return;
    this.meldung = t('{} ist nicht mehr verbunden.', sitz.name);
    if (pause.offen) pause.anhalten();
    else szenen.pausiere();
  },

  _empfange(i, daten) {
    const sitz = this.sitze[i];
    sitz.gehoert = performance.now();
    const n = lies(daten);
    if (!n) return;
    if (n.a === 'tasten') {
      sitz.bits = Number.isInteger(n.b) ? n.b & 15 : 0;
      // Auch ein ganz kurzer Tipper zählt
      sitz.getippt |= sitz.bits;
      sitz.tasten_zeit = sitz.gehoert;
    } else if (n.a === 'fort') {
      const fort = n.an === true;
      if (fort === sitz.fort) return;
      sitz.fort = fort;
      if (fort) {
        sitz.bits = sitz.getippt = 0;
        this._verloren(sitz);
      } else {
        this.meldung = '';
      }
    } else if (n.a === 'angaben') {
      sitz.name = name_sauber(n.name) || `P${i + 1}`;
      sitz.skin = skin_text(n.skin);
    } else if (n.a === 'knopf' && KNOEPFE.includes(n.k)) {
      // Doppelt getippt überspringt nichts
      if (sitz.gehoert - sitz.knopf_zeit < 250) return;
      sitz.knopf_zeit = sitz.gehoert;
      this._druecke(n.k);
    } else if (n.a === 'tschuess') {
      sitz.bits = sitz.getippt = 0;
      const { conn } = sitz;
      if (!sitz.fort) this._verloren(sitz);
      // Wer selbst geht, gibt seinen Platz frei
      this.sitze[i] = null;
      conn.close();
    }
  },

  // Die Knöpfe auf dem Handy
  _druecke(k) {
    if (pause.offen) {
      const spiel = pause.szene;
      if (spiel?.name !== 'zwei' || spiel.netz) return;
      if (k === 'weiter') {
        this.meldung = '';
        if (pause.countdown === null) pause.weiter();
      } else if (k === 'neustart') {
        pause.schliessen();
        spiel.neustart();
      } else if (k === 'menue') {
        pause.schliessen();
        spiel.zurueck();
      }
      return;
    }
    const szene = szenen.oben;
    if (szene.name === 'zwei' && !szene.netz) {
      if (szene.zustand === 'erklaerung') {
        if (k === 'start') szene.neustart();
        else if (k === 'menue') szene.zurueck();
      } else if (szene.zustand === 'ergebnis') {
        if (szene.sperre) return;
        if (k === 'weiter') szene.weiter();
        else if (k === 'menue') szene.zurueck();
      } else if (k === 'pause') {
        szenen.pausiere();
      }
    } else if (k === 'start' && this._in_auswahl(szene)) {
      szene.aktiv.los();
    } else if (k === 'auswahl' && szene.name === 'endlos' && !szene.imSpiel) {
      szenen.oeffne('menue', { reiter: 'zwei' });
    }
  },

  _in_auswahl(szene) {
    return szene.name === 'menue' && szene.id === 'zwei' && !szene.aktiv.online;
  },

  // Was die Handys wissen müssen
  _lage() {
    const szene = szenen.oben;
    const spiel = pause.offen ? pause.szene : szene;
    if (spiel?.name === 'zwei' && !spiel.netz) {
      return {
        l: pause.offen ? (pause.countdown === null ? 'pause' : 'gleich') : spiel.zustand,
        m: spiel.modus_klasse.titel,
        punkte: [...spiel.punkte],
        sieger: spiel.zustand === 'ergebnis' ? spiel.modus.ergebnis[0] : null,
        endbild: !!spiel.endbild,
        sperre: spiel.sperre > 0
      };
    }
    if (!pause.offen && this._in_auswahl(szene)) return { l: 'auswahl', m: szene.aktiv.gewaehlt.titel };
    if (!pause.offen && szene?.name === 'endlos' && !szene.imSpiel) return { l: 'hauptmenue' };
    return { l: 'anderswo' };
  },

  _takt() {
    const jetzt = performance.now();
    // War die eigene Seite eingeschlafen, zählt die Stille erst ab jetzt
    const geschlafen = jetzt - this.takt > 3000;
    this.takt = jetzt;
    let lage = null;
    this.sitze.forEach((sitz, i) => {
      if (!sitz?.conn) return;
      if (geschlafen) sitz.gehoert = jetzt;
      if (jetzt - sitz.gehoert > (sitz.fort ? STILLE_FORT : STILLE)) return this._trenne(i);
      if (sitz.bits && jetzt - sitz.tasten_zeit > TASTEN_FRIST) sitz.bits = 0;
      if (pause.offen) sitz.getippt = 0;
      lage ??= this._lage();
      const partner = this.sitze[1 - i];
      const stand = JSON.stringify({
        a: 'stand', p: i, name: sitz.name, ...lage,
        partner: this.da(1 - i) ? partner.name : null
      });
      if (stand !== sitz.stand || jetzt - sitz.gesendet > 500) {
        sitz.stand = stand;
        sitz.gesendet = jetzt;
        try { if (sitz.conn.open) sitz.conn.send(stand); } catch { /* gleich zu */ }
      }
    });
  }
};

addEventListener('pj-einstellungen', () => stream.pruefe());
