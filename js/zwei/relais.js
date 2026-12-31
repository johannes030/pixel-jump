// Verbindung beim Streamen über freie Nachrichten-Server (MQTT über WebSocket).
// Alles läuft über den Server, darum klappt es auch dort, wo sich Geräte nicht
// direkt erreichen (WLAN-Trennung, mobile Daten). Die Server sind öffentlich:
// Namen und Tasten sind dort nicht geheim.
//
// Bietet den Teil der PeerJS-Schnittstelle, den stream.js und steuer.js nutzen:
// new Peer(id?), on('open' | 'connection' | 'error'), connect(id), destroy().
//
// Kanäle: pixeljump/s1/<id>/h (ans Gerät), .../g/<gast> (ans Handy)
// Umschlag: {c: gast, t: 'o' anklopfen | 'a' angenommen | 'd' Daten | 'x' zu, d}

export const SERVER = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt'
];

const PFAD = 'pixeljump/s1/';
const MAX_PAKET = 20000, MAX_GAESTE = 12, ANTWORT_FRIST = 5000;

const kodierer = new TextEncoder(), dekodierer = new TextDecoder();
const zufall = () => [...crypto.getRandomValues(new Uint32Array(2))].map((n) => n.toString(36)).join('');

function umschlag(text) {
  try {
    const n = JSON.parse(text);
    return n && typeof n.c === 'string' && /^[a-z0-9]{1,20}$/.test(n.c) ? n : null;
  } catch { return null; }
}

// ===== Das Nötigste von MQTT 3.1.1 =====

function feld(text) {
  const b = kodierer.encode(text);
  return [b.length >> 8, b.length & 255, ...b];
}

function paket(kopf, inhalt) {
  const laenge = [];
  let n = inhalt.length;
  do {
    laenge.push((n % 128) | (n > 127 ? 128 : 0));
    n = Math.floor(n / 128);
  } while (n);
  return new Uint8Array([kopf, ...laenge, ...inhalt]);
}

class Mqtt {
  // wille: [kanal, text], schickt der Server, wenn diese Seite wegbricht
  constructor(adresse, kanal, wille, { bereit, nachricht, ende }) {
    this.zu = false;
    this.rest = new Uint8Array(0);
    const fertig = () => {
      if (this.zu) return;
      this.zu = true;
      clearInterval(this.ping);
      clearTimeout(this.frist);
      ende();
    };
    this.fertig = fertig;
    this.ws = new WebSocket(adresse, 'mqtt');
    this.ws.binaryType = 'arraybuffer';
    this.frist = setTimeout(() => this.schliesse(), ANTWORT_FRIST);
    this.ws.onopen = () => this._roh(paket(0x10, [
      ...feld('MQTT'), 4, wille ? 0x06 : 0x02, 0, 20,
      ...feld(`pj${zufall()}`), ...(wille ? [...feld(wille[0]), ...feld(wille[1])] : [])
    ]));
    this.ws.onmessage = (ev) => this._lies(new Uint8Array(ev.data), kanal, bereit, nachricht);
    this.ws.onclose = this.ws.onerror = fertig;
  }

  _roh(bytes) {
    if (this.ws.readyState === 1) this.ws.send(bytes);
  }

  _lies(neu, kanal, bereit, nachricht) {
    const alles = new Uint8Array(this.rest.length + neu.length);
    alles.set(this.rest);
    alles.set(neu, this.rest.length);
    let ab = 0;
    while (ab + 2 <= alles.length) {
      let laenge = 0, mal = 1, i = ab + 1, b;
      do {
        b = alles[i++];
        if (b === undefined) break;
        laenge += (b & 127) * mal;
        mal *= 128;
      } while (b & 128 && i < ab + 5);
      if (laenge > MAX_PAKET) return this.schliesse();
      if (b === undefined || i + laenge > alles.length) break;
      const art = alles[ab] >> 4, inhalt = alles.subarray(i, i + laenge);
      ab = i + laenge;
      if (art === 2) {
        if (inhalt[1]) return this.schliesse();
        this._roh(paket(0x82, [0, 1, ...feld(kanal), 0]));
      } else if (art === 9) {
        clearTimeout(this.frist);
        this.ping = setInterval(() => this._roh(new Uint8Array([0xc0, 0])), 10000);
        bereit();
      } else if (art === 3) {
        const n = (inhalt[0] << 8) | inhalt[1];
        nachricht(dekodierer.decode(inhalt.subarray(2 + n)));
      }
    }
    this.rest = alles.slice(ab);
  }

  sende(kanal, text) {
    this._roh(paket(0x30, [...feld(kanal), ...kodierer.encode(text)]));
  }

  schliesse() {
    // Ordentlich abmelden, sonst schickt der Server noch den letzten Willen
    this._roh(new Uint8Array([0xe0, 0]));
    try { this.ws.close(); } catch { /* schon zu */ }
    this.fertig();
  }
}

// ===== Wie bei PeerJS =====

class Melder {
  constructor() { this.hoerer = {}; }
  on(art, was) { (this.hoerer[art] ??= []).push(was); }
  melde(art, wert) { for (const was of this.hoerer[art] ?? []) was(wert); }
}

class Leitung extends Melder {
  constructor(sende, weg) {
    super();
    this.serialization = 'raw';
    this.open = false;
    this.beendet = false;
    this.sende = sende;
    this.weg = weg;
  }

  send(text) {
    if (this.open) this.sende('d', text);
  }

  close() {
    if (!this.beendet) this.sende('x');
    this.ende();
  }

  ende() {
    if (this.beendet) return;
    this.beendet = true;
    this.open = false;
    this.weg();
    this.melde('close');
  }

  auf() {
    if (this.beendet || this.open) return;
    this.open = true;
    this.melde('open');
  }
}

export class Peer extends Melder {
  // Mit id: das Gerät, das streamt. Ohne: ein Handy
  constructor(id) {
    super();
    this.id = id ?? null;
    this.destroyed = false;
    this.disconnected = false;
    this.leitungen = new Set();
    this.server = [];
    if (id) this._horche();
    else queueMicrotask(() => { if (!this.destroyed) this.melde('open'); });
  }

  reconnect() { /* die Server verbinden sich selbst neu */ }

  destroy() {
    if (this.destroyed) return;
    for (const leitung of [...this.leitungen]) leitung.close();
    this.destroyed = true;
    clearTimeout(this.frist);
    for (const mqtt of this.server) mqtt?.schliesse();
  }

  // Das Gerät hört auf allen Servern zugleich
  _horche() {
    const kanal = `${PFAD}${this.id}`;
    let offen = false, fehlschlaege = 0;
    const verbinde = (i) => {
      if (this.destroyed) return;
      const gaeste = new Map();
      const mqtt = this.server[i] = new Mqtt(SERVER[i], `${kanal}/h`, null, {
        bereit: () => {
          if (offen || this.destroyed) return;
          offen = true;
          this.melde('open');
        },
        nachricht: (text) => {
          const n = umschlag(text);
          if (!n || this.destroyed) return;
          let leitung = gaeste.get(n.c);
          const zum_gast = (t, d) => mqtt.sende(`${kanal}/g/${n.c}`, JSON.stringify({ c: n.c, t, d }));
          if (n.t === 'o') {
            if (leitung) return zum_gast('a');
            if (this.leitungen.size >= MAX_GAESTE) return;
            leitung = new Leitung(zum_gast, () => {
              gaeste.delete(n.c);
              this.leitungen.delete(leitung);
            });
            gaeste.set(n.c, leitung);
            this.leitungen.add(leitung);
            this.melde('connection', leitung);
            zum_gast('a');
            leitung.auf();
          } else if (n.t === 'd' && typeof n.d === 'string') {
            leitung?.melde('data', n.d);
          } else if (n.t === 'x') {
            leitung?.ende();
          }
        },
        ende: () => {
          for (const leitung of [...gaeste.values()]) leitung.ende();
          if (this.destroyed) return;
          if (!offen && ++fehlschlaege === SERVER.length) this.melde('error', { type: 'network' });
          else this.frist = setTimeout(() => verbinde(i), 3000);
        }
      });
    };
    SERVER.forEach((_, i) => verbinde(i));
  }

  // Das Handy probiert die Server der Reihe nach, bis das Gerät antwortet
  connect(id) {
    const gast = zufall().slice(0, 20), kanal = `${PFAD}${id}`;
    const zum_geraet = (t, d) => this.server[0]?.sende(`${kanal}/h`, JSON.stringify({ c: gast, t, d }));
    const leitung = new Leitung(zum_geraet, () => {
      clearTimeout(this.frist);
      this.leitungen.delete(leitung);
      this.server[0]?.schliesse();
    });
    this.leitungen.add(leitung);
    let erreicht = false;
    const versuche = (i) => {
      if (this.destroyed || leitung.beendet) return;
      if (i >= SERVER.length) {
        this.server = [];
        this.melde('error', { type: erreicht ? 'peer-unavailable' : 'network' });
        return;
      }
      let weiter = false;
      const naechster = () => {
        if (weiter || this.destroyed) return;
        weiter = true;
        clearTimeout(this.frist);
        const alt = this.server[0];
        this.server = [];
        alt?.schliesse();
        versuche(i + 1);
      };
      this.server[0] = new Mqtt(SERVER[i], `${kanal}/g/${gast}`,
        [`${kanal}/h`, JSON.stringify({ c: gast, t: 'x' })], {
          bereit: () => {
            erreicht = true;
            zum_geraet('o');
            this.frist = setTimeout(naechster, ANTWORT_FRIST);
          },
          nachricht: (text) => {
            const n = umschlag(text);
            if (weiter || !n || n.c !== gast) return;
            if (n.t === 'a') {
              clearTimeout(this.frist);
              leitung.auf();
            } else if (n.t === 'd' && leitung.open && typeof n.d === 'string') {
              leitung.melde('data', n.d);
            } else if (n.t === 'x') {
              leitung.ende();
            }
          },
          ende: () => {
            if (leitung.open) leitung.ende();
            else if (!leitung.beendet) naechster();
          }
        });
    };
    versuche(0);
    return leitung;
  }
}

// Streamt gerade ein Gerät unter dieser Kennung?
export function gibt_es(id) {
  return new Promise((antwort) => {
    const peer = new Peer();
    const fertig = (ja) => {
      peer.destroy();
      antwort(ja);
    };
    peer.on('error', () => fertig(false));
    peer.on('open', () => peer.connect(id).on('open', () => fertig(true)));
  });
}
