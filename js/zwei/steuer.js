// Das Handy als Steuergerät beim Streamen (stream.js). Szene 'steuer'.
// Keine Spielwelt, kein Bild: nur große Tasten über die ganze Seite (HTML,
// nicht die Leinwand, damit auch hochkant alles passt). Empfangene Texte
// kommen nur über textContent auf die Seite.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { szenen } from '../kern/szenen.js';
import { registriereSzene } from '../kern/registry.js';
import { adresse } from '../kern/assets.js';
import { figur } from '../kern/skins.js';
import { frageText, dialogOffen } from '../kern/dialog.js';
import { vollbildGeht, vollbildUmschalten } from '../kern/leinwand.js';
import { Peer } from './relais.js';
import { lies, schicke, peer_fehler, raum_sauber, VORSATZ } from './netz.js';
import { daten_laden, daten_speichern, figuren_liste, name_sauber, FARBEN, MAX_NAME } from './daten.js';
import { STEUER_VERSION } from './stream.js';
import { MODI, MINIGAMES } from './modi.js';
import { meine_emotes, lade_emotes, SPERRE_EMOTE } from './emotes.js';

const LAGEN = ['hauptmenue', 'auswahl', 'anderswo', 'erklaerung', 'anlauf', 'lauf', 'pause', 'gleich', 'ergebnis'];
const MIT_TASTEN = ['erklaerung', 'anlauf', 'lauf', 'gleich'];
// Nur in einer Partie gibt es eine Figur für das Emote
const MIT_EMOTES = ['erklaerung', 'anlauf', 'lauf', 'ergebnis'];
const HILFE = 'Am großen Gerät muss "Streamen" an sein.';
// Bei diesen Antworten hilft kein neuer Versuch von allein
const ABSAGEN = {
  voll: 'Es sind schon zwei Steuergeräte verbunden.',
  zu: 'Das Streamen wurde beendet.',
  version: 'Der andere hat eine andere Spielversion.',
  spiel: 'Das ist ein normaler Raum. Tritt mit "Raum beitreten" bei.',
  ersetzt: 'Ein anderes Fenster hat diesen Platz übernommen.'
};
// Wie beim Spielen am Handy (kern/eingabe.js): auf der Laufseite wischen, auf der
// anderen tippen. Maße wie dort, in Spielpixeln von 1500 Breite
const TOT = 16, RADIUS = 60;
const massstab = () => Math.max(innerWidth, innerHeight) / 1500;

function kennung() {
  const neu = () => [...crypto.getRandomValues(new Uint32Array(3))].map((n) => n.toString(36)).join('');
  try {
    let k = sessionStorage.getItem('pj_steuer_id');
    if (!k) sessionStorage.setItem('pj_steuer_id', k = neu());
    return k;
  } catch { return neu(); }
}

function element(art, klasse, eltern) {
  const e = document.createElement(art);
  if (klasse) e.className = klasse;
  if (art === 'button') e.type = 'button';
  eltern?.append(e);
  return e;
}

let stil = false;
function lade_stil() {
  if (stil) return;
  stil = true;
  const link = element('link', '', document.head);
  link.rel = 'stylesheet';
  link.href = adresse('js/zwei/steuer.css');
}

class Steuer {
  constructor({ raum }) {
    this.raum = raum_sauber(raum);
    this.ohneSymbole = true;
    this.kennung = kennung();
    const daten = daten_laden();
    this.spielername = daten.netzname;
    this.liste = figuren_liste();
    this.skin = this.liste.includes(daten.netzskin) ? daten.netzskin
      : this.liste.includes(v.skin) ? v.skin : this.liste[0];
    this.peer = null;
    this.conn = null;
    this.platz = null;
    // Bleibt über Abbrüche: derselbe Platz wie vorher
    this.letzter_platz = null;
    this.stand = null;
    // Meldung, solange keine Verbindung steht
    this.fehler = '';
    this.abgesagt = false;
    this.stick = null;            // {id, x0, y0, x}
    this.spruenge = new Set();    // Finger auf der Sprungseite
    this.bits = 0;
    this.gesendet = 0;
  }

  get steuerung() { return false; }

  // ===== Verbindung =====

  async _verbinde() {
    this._trenne();
    this.abgesagt = false;
    this.versucht = this.gehoert = performance.now();
    if (this.zu) return;
    const peer = this.peer = new Peer();
    peer.on('error', (f) => {
      if (this.peer !== peer) return;
      this.fehler = peer_fehler(f);
    });
    peer.on('open', () => {
      if (this.peer !== peer || this.conn) return;
      const conn = this.conn = peer.connect(VORSATZ + this.raum, { serialization: 'raw', reliable: true });
      conn.on('open', () => schicke(conn, {
        a: 'steuer', v: STEUER_VERSION, id: this.kennung, name: this.spielername, skin: this.skin,
        p: this.letzter_platz
      }));
      conn.on('data', (daten) => { if (this.conn === conn) this._empfange(daten); });
      conn.on('close', () => { if (this.conn === conn) this._verloren(); });
    });
  }

  _trenne() {
    const peer = this.peer;
    this.peer = this.conn = null;
    this.platz = this.stand = null;
    this._loslassen();
    peer?.destroy();
  }

  _verloren() {
    if (this.abgesagt) return;
    this.fehler = 'Die Verbindung ist abgerissen.';
    this._trenne();
    this.versucht = performance.now();
    this._zeige();
  }

  _empfange(daten) {
    this.gehoert = performance.now();
    const n = lies(daten);
    if (!n) return;
    if (n.a === 'nein') {
      this.fehler = ABSAGEN[n.grund] ?? ABSAGEN.version;
      this._trenne();
      this.abgesagt = true;
    } else if (n.a === 'platz' && (n.p === 0 || n.p === 1) && n.v === STEUER_VERSION) {
      this.platz = this.letzter_platz = n.p;
      this.fehler = '';
    } else if (n.a === 'stand' && this.platz !== null && LAGEN.includes(n.l)) {
      const punkte = Array.isArray(n.punkte) ? n.punkte : [];
      this.stand = {
        lage: n.l,
        name: name_sauber(n.name),
        partner: n.partner === null ? null : name_sauber(n.partner),
        modus: [...MODI, ...MINIGAMES].find((m) => m.titel === n.m) ?? null,
        punkte: [0, 1].map((i) => (Number.isInteger(punkte[i]) ? punkte[i] : 0)),
        sieger: n.sieger === 0 || n.sieger === 1 ? n.sieger : null,
        endbild: n.endbild === true,
        sperre: n.sperre === true
      };
    } else {
      return;
    }
    this._zeige();
  }

  _sende(nachricht) {
    if (this.conn && this.platz !== null) schicke(this.conn, nachricht);
  }

  // Alle 150 ms: gehaltene Tasten wiederholen, Lebenszeichen, neu verbinden
  _takt() {
    const jetzt = performance.now();
    if (this.bits) this._sende({ a: 'tasten', b: this.bits });
    else if (jetzt - this.gesendet > 500) {
      this.gesendet = jetzt;
      this._sende(document.hidden ? { a: 'fort', an: true } : { a: 'puls' });
    }
    if (this.abgesagt || document.hidden) return;
    if (this.platz !== null) {
      if (jetzt - this.gehoert > 5000) this._verloren();
    } else if (jetzt - this.versucht > (this.conn || !this.fehler ? 16000 : 2500)) {
      this.fehler ||= 'Keine Verbindung. Ist das Internet an?';
      this._verbinde();
      this._zeige();
    }
  }

  // ===== Wischen und Tippen =====

  _neu_bits() {
    const s = this.stick;
    const dx = s ? s.x - s.x0 : 0, tot = TOT * massstab();
    const bits = (dx < -tot ? 1 : 0) | (dx > tot ? 2 : 0) | (this.spruenge.size ? 4 : 0);
    this.sprung_seite?.classList.toggle('an', !!this.spruenge.size);
    this.kreis.hidden = !s;
    if (s) {
      const r = this.feld.getBoundingClientRect();
      this.kreis.style.left = `${s.x0 - r.left}px`;
      this.kreis.style.top = `${s.y0 - r.top}px`;
      this.kreis.style.setProperty('--weg', `${dx}px`);
    }
    if (bits === this.bits) return;
    // Neu gesprungen: kurz rütteln, man schaut ja auf den anderen Bildschirm
    if (bits & ~this.bits & 4) navigator.vibrate?.(12);
    this.bits = bits;
    this.gesendet = performance.now();
    this._sende({ a: 'tasten', b: bits });
  }

  _auf(ev) {
    const r = this.feld.getBoundingClientRect();
    const links = ev.clientX < r.left + r.width / 2;
    if (links !== v.touch_getauscht) {
      this.stick ??= { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX };
    } else {
      this.spruenge.add(ev.pointerId);
    }
    this._neu_bits();
  }

  _bewegt(ev) {
    const s = this.stick;
    if (s?.id !== ev.pointerId) return;
    const radius = RADIUS * massstab();
    s.x = ev.clientX;
    // Weiter zieht der Nullpunkt mit, damit die Richtung schnell wechselt
    s.x0 = Math.min(Math.max(s.x0, s.x - radius), s.x + radius);
    this._neu_bits();
  }

  _weg(id) {
    const war_stick = this.stick?.id === id;
    if (war_stick) this.stick = null;
    if (this.spruenge.delete(id) || war_stick) this._neu_bits();
  }

  _loslassen() {
    this.stick = null;
    this.spruenge.clear();
    if (this.feld) this._neu_bits();
  }

  // ===== Aufbau =====

  betreten() {
    lade_stil();
    lade_emotes();
    this._baue();
    this.sichtbar = () => {
      const fort = document.hidden;
      if (fort) this._loslassen();
      this._sende({ a: 'fort', an: fort });
      if (!fort) {
        this.gehoert = performance.now();
        this._wachhalten();
      }
    };
    this.los = () => this._loslassen();
    this.seite_weg = () => {
      this._loslassen();
      this._sende({ a: 'fort', an: true });
    };
    this.hoch = (ev) => this._weg(ev.pointerId);
    document.addEventListener('visibilitychange', this.sichtbar);
    addEventListener('blur', this.los);
    addEventListener('pagehide', this.seite_weg);
    addEventListener('pointerup', this.hoch);
    addEventListener('pointercancel', this.hoch);
    this.uhr = setInterval(() => this._takt(), 150);
    this._wachhalten();
    this._verbinde();
    this._zeige();
  }

  async _wachhalten() {
    try {
      if (this.wach && !this.wach.released) return;
      const wach = await navigator.wakeLock?.request('screen');
      if (this.zu) wach?.release();
      else this.wach = wach;
    } catch { /* dann eben nicht */ }
  }

  verlassen() {
    this.zu = true;
    clearInterval(this.uhr);
    document.removeEventListener('visibilitychange', this.sichtbar);
    removeEventListener('blur', this.los);
    removeEventListener('pagehide', this.seite_weg);
    removeEventListener('pointerup', this.hoch);
    removeEventListener('pointercancel', this.hoch);
    this._loslassen();
    this._sende({ a: 'tschuess' });
    const peer = this.peer;
    this.peer = this.conn = null;
    setTimeout(() => peer?.destroy(), 400);
    this.wach?.release().catch(() => {});
    this.decke.remove();
    // Der Link soll nach dem Verlassen nicht mehr gelten
    const hier = new URL(location.href);
    if (hier.searchParams.has('steuer')) {
      hier.searchParams.delete('steuer');
      history.replaceState(null, '', hier);
    }
  }

  _baue() {
    const decke = this.decke = element('div', '', document.body);
    decke.id = 'steuer';
    decke.addEventListener('contextmenu', (e) => e.preventDefault());
    // Ins Vollbild darf man nur nach einem Tippen
    decke.addEventListener('pointerup', () => {
      if (this.vollbild_versucht) return;
      this.vollbild_versucht = true;
      if (vollbildGeht() && !document.fullscreenElement) vollbildUmschalten();
      this._wachhalten();
    });

    const kopf = element('div', 'kopf', decke);
    this.marke = element('div', 'marke', kopf);
    this.bild = element('canvas', 'figur', kopf);
    this.bild.width = this.bild.height = 200;
    const wer = element('div', 'wer', kopf);
    this.wer_name = element('div', 'name', wer);
    this.wer_info = element('div', 'info', wer);
    // Oben neben "Verlassen": weit weg von den Fingern beim Spielen
    this.emote_knopf = element('button', 'emote', kopf);
    this.emote_knopf.addEventListener('click', () => this._emote_auswahl());
    this.verlassen_knopf = element('button', 'rot', kopf);
    this.verlassen_knopf.addEventListener('click', () => szenen.schliesse());

    this.emote_reihe = element('div', 'emotes', decke);
    this.emote_reihe.hidden = true;

    const mitte = element('div', 'mitte', decke);
    this.titel = element('div', 'titel', mitte);
    this.text = element('div', 'text', mitte);
    const angaben = this.angaben = element('div', 'reihe', mitte);
    const vor = element('button', '', angaben);
    vor.textContent = '<';
    this.name_knopf = element('button', '', angaben);
    const nach = element('button', '', angaben);
    nach.textContent = '>';
    vor.addEventListener('click', () => this._blaettere(-1));
    nach.addEventListener('click', () => this._blaettere(1));
    this.name_knopf.addEventListener('click', () => this._tippe_name());

    const reihe = element('div', 'reihe', mitte);
    this.knoepfe = {};
    for (const [k, klasse] of [['auswahl', 'gruen'], ['start', 'gruen'], ['weiter', 'gruen'],
      ['pause', ''], ['neustart', ''], ['menue', 'rot'], ['nochmal', 'gruen']]) {
      const knopf = this.knoepfe[k] = element('button', klasse, reihe);
      knopf.dataset.knopf = k;
      knopf.addEventListener('click', () => {
        if (k === 'nochmal') this._verbinde().then(() => this._zeige());
        else this._sende({ a: 'knopf', k });
      });
    }

    const feld = this.feld = element('div', 'tasten', decke);
    this.haelften = [element('div', 'haelfte', feld), element('div', 'haelfte', feld)];
    this.sprung_seite = this.haelften[v.touch_getauscht ? 0 : 1];
    this.kreis = element('div', 'kreis', feld);
    element('i', '', this.kreis);
    this.kreis.hidden = true;
    feld.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this._auf(ev);
    });
    feld.addEventListener('pointermove', (ev) => this._bewegt(ev));
  }

  async _emote_auswahl() {
    const reihe = this.emote_reihe;
    if (!reihe.hidden) {
      reihe.hidden = true;
      return;
    }
    // Neu gelesen: so kommen auch neu dazugekommene Emotes
    await lade_emotes();
    if (this.zu) return;
    reihe.replaceChildren();
    for (const { name, url } of meine_emotes()) {
      const knopf = element('button', '', reihe);
      knopf.title = name;
      const bild = element('img', '', knopf);
      bild.src = url;
      bild.alt = name;
      knopf.addEventListener('click', () => {
        reihe.hidden = true;
        if (performance.now() - (this.emote_zeit ?? -1e9) < SPERRE_EMOTE * 1000 / 60) return;
        this.emote_zeit = performance.now();
        this._sende({ a: 'emote', e: name });
      });
    }
    reihe.hidden = false;
  }

  _blaettere(richtung) {
    const nummer = this.liste.indexOf(this.skin) + richtung;
    this.skin = this.liste[(nummer + this.liste.length) % this.liste.length];
    this._merke();
  }

  async _tippe_name() {
    const text = await frageText({ titel: 'Dein Name', wert: this.spielername, max: MAX_NAME });
    if (text === null || this.zu) return;
    this.spielername = name_sauber(text);
    this._merke();
  }

  _merke() {
    const daten = daten_laden();
    daten.netzname = this.spielername;
    daten.netzskin = this.skin;
    daten_speichern(daten);
    this._sende({ a: 'angaben', name: this.spielername, skin: this.skin });
    this._zeige();
  }

  // Alles, was sich ändern kann. Die Elemente selbst bleiben stehen
  _zeige() {
    if (this.zu) return;
    const { platz, stand } = this;
    const lage = platz === null ? null : stand?.lage;
    const sichtbar = new Set();
    let titel = '', text = '';

    this.decke.style.setProperty('--farbe', platz === null ? '#4a5568' : FARBEN[platz]);
    this.marke.textContent = platz === null ? '?' : `P${platz + 1}`;
    this.wer_name.textContent = this.spielername || (platz === null ? t('Steuergerät') : `P${platz + 1}`);
    this.wer_info.textContent = t('Raum {}', this.raum);
    this.verlassen_knopf.textContent = t('Verlassen');
    this.name_knopf.textContent = this.spielername || t('Dein Name');
    const bild = this.bild.getContext('2d');
    bild.clearRect(0, 0, 200, 200);
    bild.drawImage(figur(this.skin).bild, 0, 0);

    if (stand && stand.partner !== null) {
      this.wer_info.textContent += ` · ${t('mit {}', stand.partner)}`;
    }

    if (platz === null) {
      titel = this.abgesagt ? t('Nicht verbunden') : t('Verbinde mit Raum {} ...', this.raum);
      text = [this.fehler && t(this.fehler), t(HILFE)].filter(Boolean).join('\n');
      if (this.abgesagt) sichtbar.add('nochmal');
    } else if (lage === 'auswahl') {
      titel = stand.modus ? t(stand.modus.titel) : '';
      text = t('Das Spiel wählst du am großen Bildschirm.');
      if (stand.partner === null) text += `\n${t('Warte auf das zweite Handy ...')}`;
      sichtbar.add('start');
    } else if (lage === 'hauptmenue') {
      titel = t('Verbunden!');
      text = t('Am großen Bildschirm ist das Hauptmenü offen.');
      sichtbar.add('auswahl');
    } else if (lage === 'erklaerung') {
      titel = stand.modus ? t(stand.modus.titel) : '';
      text = stand.modus?.ziel.map((z) => t(z)).join('\n') ?? '';
      sichtbar.add('start').add('menue');
    } else if (lage === 'anlauf' || lage === 'lauf') {
      titel = stand.modus ? t(stand.modus.titel) : '';
      if (stand.modus?.duell) text = `${stand.punkte[platz]} : ${stand.punkte[1 - platz]}`;
      sichtbar.add('pause');
    } else if (lage === 'gleich') {
      titel = t('Gleich geht es weiter ...');
    } else if (lage === 'pause') {
      titel = 'PAUSE';
      if (stand.partner === null) text = t('Warte auf das zweite Handy ...');
      sichtbar.add('weiter').add('neustart').add('menue');
    } else if (lage === 'ergebnis') {
      if (stand.modus?.duell) {
        titel = stand.sieger === null ? t('Unentschieden!')
          : t(stand.sieger === platz ? 'Gewonnen!' : 'Verloren!');
        text = `${stand.punkte[platz]} : ${stand.punkte[1 - platz]}`;
      } else {
        titel = t(stand.modus?.zeitrekord ? 'Geschafft!' : 'Spiel vorbei!');
      }
      sichtbar.add('weiter').add('menue');
    } else if (lage === 'anderswo') {
      titel = t('Verbunden!');
      text = t('Am großen Bildschirm läuft gerade etwas anderes. Öffne dort den Reiter "2 Spieler".');
    } else {
      titel = t('Verbunden!');
    }

    const beschriftung = {
      auswahl: t('2-Spieler-Spiele öffnen'), start: t(lage === 'erklaerung' ? "Los geht's" : 'Start'),
      weiter: t(lage !== 'ergebnis' ? 'Weiter' : stand.endbild ? 'Nochmal spielen' : 'Nächste Runde'),
      pause: t('Pause'), neustart: t('Neustart'), menue: t('Menü'), nochmal: t('Nochmal versuchen')
    };
    for (const [k, knopf] of Object.entries(this.knoepfe)) {
      knopf.textContent = beschriftung[k];
      knopf.hidden = !sichtbar.has(k);
      knopf.disabled = lage === 'ergebnis' && !!stand.sperre;
    }
    this.titel.textContent = titel;
    this.text.textContent = text;
    this.angaben.hidden = !(lage === 'auswahl' || lage === 'hauptmenue' || lage === 'anderswo');

    const mit_emotes = MIT_EMOTES.includes(lage);
    this.emote_knopf.hidden = !mit_emotes;
    this.emote_knopf.textContent = ':)';
    if (!mit_emotes) this.emote_reihe.hidden = true;
    const tasten = MIT_TASTEN.includes(lage);
    if (!tasten && !this.feld.hidden) this._loslassen();
    this.feld.hidden = !tasten;
    for (const h of this.haelften) h.textContent = t(h === this.sprung_seite ? 'Tippen:\nspringen' : 'Wischen:\nlaufen');
    this.decke.classList.toggle('spielt', tasten);
  }

  ereignis(e) {
    if (e.art === 'taste' && e.code === 'Escape' && !dialogOffen()) szenen.schliesse();
    return true;
  }

  zeichnen(ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, v.breite, v.hoehe);
  }
}

registriereSzene('steuer', (daten) => new Steuer(daten));
