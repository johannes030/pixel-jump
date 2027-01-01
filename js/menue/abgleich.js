// Zwei eigene Geräte abgleichen: Eines zeigt einen Code (Einstellungen), auf dem
// anderen tippt man ihn im Reiter "Code" ein (codes.js), dann schicken beide ihren Stand in Stücken und mischen
// den fremden dazu (abgleich_daten.js). Läuft nur über Ereignisse, nicht über
// schritt(): ein verdeckter Tab soll nicht hängen bleiben.

import { v } from '../kern/variabel.js';
import { t, registriereTexte } from '../kern/sprache.js';
import { registriereSzene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { Knoepfe } from '../kern/ui.js';
import { schreiben, GOLD, WEISS, BLASS, ROT } from '../kern/grafik.js';
import { ladePeer, neuer_raum, raum_sauber, peer_fehler, schicke, RAUM_LAENGE } from '../zwei/netz.js';
import { SERVER } from '../zwei/weiterleitung.js';
import { packe, mische } from './abgleich_daten.js';
import { grund } from './gemeinsam.js';

registriereTexte({
  'GERÄTE ABGLEICHEN': 'SYNC DEVICES',
  'Geräte abgleichen': 'Sync devices',
  'Danach haben beide Geräte alles vom anderen.': 'Afterwards both devices have everything from each other.',
  'Einstellungen und Tasten bleiben je Gerät.': 'Settings and keys stay on each device.',
  'Gib diesen Code auf dem anderen Gerät ein, im Menü unter „Code“:': 'Enter this code on the other device, in the menu under "Code":',
  'Lass diese Seite offen.': 'Keep this page open.',
  'Verbinde ...': 'Connecting ...',
  'Übertrage ... {} %': 'Transferring ... {} %',
  'Fertig! Beide Geräte sind gleich.': 'Done! Both devices are the same now.',
  'Neu hier: {} Skins, {} Level, {} Bestzeiten': 'New here: {} skins, {} levels, {} best times',
  'Rekord übernommen': 'Record taken over',
  'Das Übertragen hat nicht geklappt.': 'The transfer failed.'
});

const VORSATZ = 'pixeljump3-sync-';
const STUECK = 16000, MAX_STUECKE = 800, FRIST = 30000;
const KAPUTT = 'Das Übertragen hat nicht geklappt.';

class Abgleich {
  // Ohne code: einen zeigen und warten. Mit code: zu diesem verbinden
  constructor({ code = null } = {}) {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    // 'wartet', 'verbindet', 'laeuft', 'fertig', 'fehler'
    this.stand = 'verbindet';
    this.code = '';
    this.prozent = 0;
    this.meldung = '';
    this.ergebnis = null;
    if (code) this.verbinde(code);
    else this.zeige_code();
  }

  ende() {
    clearTimeout(this.frist);
    const peer = this.peer;
    this.peer = null;
    // Kurz warten, damit das Letzte noch hinausgeht
    if (peer) setTimeout(() => peer.destroy(), 800);
  }

  scheitere(grund) {
    if (this.stand === 'fertig') return;
    this.ende();
    this.stand = 'fehler';
    this.meldung = grund;
  }

  // Wieder FRIST Zeit, bis das Nächste kommen muss
  warte() {
    clearTimeout(this.frist);
    this.frist = setTimeout(() => this.scheitere(KAPUTT), FRIST);
  }

  async oeffne(id) {
    let Peer;
    try { Peer = await ladePeer(); } catch { this.scheitere('Der Vermittlungsdienst ist nicht erreichbar.'); return null; }
    if (this.zu) return null;
    const peer = new Peer(id, { debug: 0, config: { iceServers: SERVER } });
    this.peer = peer;
    peer.on('error', (f) => { if (this.peer === peer && this.stand !== 'laeuft') this.scheitere(peer_fehler(f)); });
    return peer;
  }

  async zeige_code() {
    const code = neuer_raum();
    const peer = await this.oeffne(VORSATZ + code);
    if (!peer) return;
    let belegt = false;
    peer.on('open', () => { this.code = code; this.stand = 'wartet'; });
    peer.on('connection', (conn) => {
      if (belegt) return conn.on('open', () => conn.close());
      belegt = true;
      this.tausche(peer, conn);
    });
  }

  async verbinde(code) {
    const peer = await this.oeffne(undefined);
    if (!peer) return;
    this.warte();
    peer.on('open', () => this.tausche(peer, peer.connect(VORSATZ + code, { serialization: 'raw', reliable: true })));
  }

  // Beide Seiten gleich: eigenen Stand schicken, fremden sammeln und mischen
  tausche(peer, conn) {
    const stuecke = [];
    let anzahl = 0, gemischt = false, drueben_fertig = false;
    const aktuell = () => this.peer === peer;
    const pruefe_ende = () => {
      if (gemischt && drueben_fertig && aktuell()) { this.stand = 'fertig'; this.ende(); }
    };

    conn.on('open', () => {
      if (!aktuell()) return;
      this.stand = 'laeuft';
      this.warte();
      const text = JSON.stringify(packe());
      const n = Math.ceil(text.length / STUECK);
      if (n > MAX_STUECKE) return this.scheitere(KAPUTT);
      for (let i = 0; i < n; i++) schicke(conn, { a: 'teil', i, n, t: text.slice(i * STUECK, (i + 1) * STUECK) });
    });

    conn.on('data', async (roh) => {
      // Ein Stück ist länger als eine Spiel-Nachricht: selbst prüfen
      let n = null;
      try { n = typeof roh === 'string' && roh.length < 8 * STUECK ? JSON.parse(roh) : null; } catch { n = null; }
      if (!n || !aktuell()) return;
      this.warte();
      if (n.a === 'fertig') { drueben_fertig = true; pruefe_ende(); return; }
      if (n.a !== 'teil' || typeof n.t !== 'string' || !Number.isInteger(n.i) || !Number.isInteger(n.n) ||
          n.n < 1 || n.n > MAX_STUECKE || n.i < 0 || n.i >= n.n || stuecke[n.i] !== undefined) return;
      stuecke[n.i] = n.t;
      anzahl++;
      this.prozent = Math.round(100 * anzahl / n.n);
      if (anzahl < n.n) return;
      clearTimeout(this.frist);
      try {
        this.ergebnis = await mische(JSON.parse(stuecke.join('')));
      } catch (fehler) {
        console.warn(fehler);
        this.ergebnis = null;
      }
      if (!this.ergebnis) return this.scheitere(KAPUTT);
      gemischt = true;
      this.warte();
      schicke(conn, { a: 'fertig' });
      pruefe_ende();
    });

    conn.on('close', () => {
      if (!aktuell()) return;
      // Hier ist alles angekommen, der andere hat schon aufgelegt
      if (gemischt) { this.stand = 'fertig'; this.ende(); } else this.scheitere(KAPUTT);
    });
    conn.on('error', () => { if (aktuell() && !gemischt) this.scheitere(KAPUTT); });
  }

  schliesse() { szenen.schliesse(); }

  verlassen() {
    this.zu = true;
    this.ende();
  }

  ereignis(e) {
    if (e.art === 'taste') {
      if (e.code === 'Escape' || e.code === 'KeyQ') this.schliesse();
      return true;
    }
    return this.ui.ereignis(e);
  }

  zeichnen(ctx) {
    const mitte = v.breite / 2;
    const zeile = (text, y, groesse = 20, farbe = WEISS) => schreiben(ctx, text, groesse, farbe, { center: [mitte, y] });
    grund(ctx, 'GERÄTE ABGLEICHEN');
    this.ui.beginne();
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => this.schliesse(), { farben: ROT });

    if (this.stand === 'wartet') {
      zeile(t('Danach haben beide Geräte alles vom anderen.'), 170);
      zeile(t('Einstellungen und Tasten bleiben je Gerät.'), 210, 16, BLASS);
      zeile(t('Gib diesen Code auf dem anderen Gerät ein, im Menü unter „Code“:'), 300, 16);
      zeile(`SYNC-${this.code}`, 400, 60, GOLD);
      zeile(t('Lass diese Seite offen.'), 500, 16, BLASS);
    } else if (this.stand === 'verbindet') {
      zeile(t('Verbinde ...'), 380);
    } else if (this.stand === 'laeuft') {
      zeile(t('Übertrage ... {} %', this.prozent), 380);
    } else if (this.stand === 'fertig') {
      zeile(t('Fertig! Beide Geräte sind gleich.'), 300, 30, GOLD);
      const e = this.ergebnis;
      zeile(t('Neu hier: {} Skins, {} Level, {} Bestzeiten', e.skins, e.level, e.zeiten), 380);
      if (e.rekord) zeile(t('Rekord übernommen'), 425, 20, GOLD);
    } else {
      zeile(t(this.meldung), 380, 20, 'rgb(255,110,110)');
    }
    if (this.stand === 'fertig' || this.stand === 'fehler') {
      this.ui.knopf(ctx, [mitte - 200, 520, 400, 70], 'OK', () => this.schliesse());
    }
  }
}

registriereSzene('abgleich', (daten) => new Abgleich(daten));
