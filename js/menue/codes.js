// Reiter "Code": Code eintippen und damit etwas freischalten (codes.py).

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereReiter } from '../kern/registry.js';
import { einstellungen } from '../kern/einstellungen.js';
import { frageText } from '../kern/dialog.js';
import { szenen } from '../kern/szenen.js';
import { uhr } from '../kern/uhr.js';
import * as skins from '../kern/skins.js';
import { bild } from '../kern/assets.js';
import { schreiben, klotz, fuelle, stufenecken, STEIN, GRUEN, GOLD, WEISS, BLASS, SCHATTEN } from '../kern/grafik.js';
import { bestwert, neu, speichern } from '../spiel/spielerdaten.js';
import { spielwahl } from '../spiel/spielwahl.js';
import * as bestzeiten from '../spiel/bestzeiten.js';
import * as code_liste from './code_liste.js';
import * as netz from './netz_inhalt.js';
import * as geheim from './geheim.js';
import * as namen from './skin_namen.js';
import * as belohnungen from './belohnungen.js';
import { entwickler } from './entwickler.js';

export const TURM_CODE = /^(TURM|ZEIT)-?[0-9]{4}$/;
const erlaubtes = (text) => text.toUpperCase().replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, code_liste.MAX_LAENGE);

function freischalten(skin) {
  if (!bestwert.skins.includes(skin)) bestwert.skins.push(skin);
  speichern();
}

// Rekord und Freischaltungen löschen, Skin-Dateien bleiben
function alles_zuruecksetzen() {
  const tutorial = bestwert.tutorial;
  for (const name of Object.keys(bestwert)) delete bestwert[name];
  Object.assign(bestwert, neu(), tutorial ? { tutorial } : {});
  speichern();
  bestzeiten.loeschen();
  belohnungen.zuruecksetzen();
  v.skin = bestwert.skin;
  v.sprache = 'en';
  einstellungen.speichern();
}

// Vom anderen Gerät (Einstellungen, "Geräte abgleichen")
const SYNC_CODE = /^SYNC-?([A-HJ-NP-Z2-9]{5})$/;

// CODE: [Funktion, Meldung]. Immer GROSSBUCHSTABEN
const CODES = {
  CHRISTMAS: [() => freischalten('Spieler_Weihnachtsmann.png'), 'Weihnachtsmann im Inventar!'],
  ENT_ON: [() => entwickler.an(), 'Entwicklermodus an'],
  ENT_OFF: [() => entwickler.aus(), 'Entwicklermodus aus'],
  RESET: [alles_zuruecksetzen, 'Alles zurückgesetzt']
};

const ONLINE_FEHLER = {
  falsch: 'Unbekannter Code',
  offline: 'Keine Verbindung: Code nicht prüfbar.',
  offline_skin: 'Keine Verbindung: Skin nicht geladen.',
  skin: 'Der Skin zum Code ging nicht.'
};

// Speichert die entschlüsselte Figur nur in diesem Browser, gesperrt wie Code-Skins
async function geheime_figur({ name, spruch_de, spruch_en, bild }) {
  const datei_soll = namen.datei_fuer(name);
  if (!datei_soll || !netz.ist_skin(bild)) return { fehler: ONLINE_FEHLER.skin };
  const url = netz.als_url(bild);
  let datei = skins.eigeneNamen().find((n) => skins.urlVon(n) === url);
  if (!datei) {
    datei = namen.neue_datei(name);
    try {
      await skins.speichere(datei, url);
    } catch {
      return { fehler: ONLINE_FEHLER.skin };
    }
  }
  namen.merke_code_skin(datei, datei_soll);
  namen.merke_geheim_spruch(datei, v.sprache === 'en' ? spruch_en : spruch_de);
  return { datei };
}

// Die Figur zum Online-Code holen. Gibt {datei} oder {fehler}
async function online(code) {
  if (!globalThis.crypto?.subtle) return { fehler: 'Codes aus dem Netz gehen nur über https.' };
  const { liste, online: frisch } = await netz.hole_code_liste();
  const skin = liste ? await code_liste.suche(code, liste) : null;
  if (skin === null) {
    const figur = await geheim.suche(code);
    if (figur) return geheime_figur(figur);
  }
  if (!liste) return { fehler: ONLINE_FEHLER.offline };
  if (skin === null) return { fehler: ONLINE_FEHLER[frisch ? 'falsch' : 'offline'] };
  if (!netz.ist_skin_name(skin)) return { fehler: ONLINE_FEHLER.skin };

  await netz.hole_sprueche();

  // Mitgelieferte und schon geholte brauchen kein Netz
  if (skins.MITGELIEFERT.includes(skin)) {
    return namen.GESPERRT.includes(skin) ? { datei: skin } : { fehler: ONLINE_FEHLER.skin };
  }
  const geholt = Object.entries(namen.code_skins()).find(([d, q]) => q === skin && skins.gibtEs(d));
  if (geholt) return { datei: geholt[0] };

  let bytes;
  try {
    bytes = await netz.hole(netz.skin_url(skin), netz.MAX_SKIN);
  } catch (fehler) {
    return { fehler: ONLINE_FEHLER[fehler.status ? 'skin' : 'offline_skin'] };
  }
  if (!netz.ist_skin(bytes)) return { fehler: ONLINE_FEHLER.skin };
  const url = netz.als_url(bytes);
  // Liegt genau dieses Bild schon bei den Skins?
  let datei = skins.eigeneNamen().find((n) => skins.urlVon(n) === url);
  if (datei && namen.eigene_skins().includes(datei)) {
    namen.merke_quelle(datei, skin);
    return { datei };
  }
  if (!datei) {
    datei = namen.neue_datei(namen.name_von(skin));
    try {
      await skins.speichere(datei, url);
    } catch {
      return { fehler: ONLINE_FEHLER.skin };
    }
  }
  namen.merke_code_skin(datei, skin);
  namen.merke_quelle(datei, skin);
  return { datei };
}

class CodeReiter {
  constructor(menue) {
    this.menue = menue;
    this.laeuft = false;
    this.oeffnen();
  }

  oeffnen() {
    this.eingabe = '';
    this.meldung = this.laeuft ? t('Prüfe Code ...') : '';
    this.richtig = false;
  }

  get tippt() { return true; }

  antwort(richtig, meldung) {
    this.richtig = richtig;
    this.meldung = meldung;
  }

  async pruefen() {
    const code = this.eingabe;
    if (!code || this.laeuft) return;
    this.eingabe = '';
    if (TURM_CODE.test(code)) {
      spielwahl.waehleTurm(code);
      this.antwort(true, t('Turm gewählt! Spring gegen Start.'));
    } else if (SYNC_CODE.test(code)) {
      this.meldung = '';
      szenen.oeffne('abgleich', { code: SYNC_CODE.exec(code)[1] });
    } else if (Object.hasOwn(CODES, code)) {
      const [funktion, meldung] = CODES[code];
      funktion();
      this.antwort(true, t(meldung));
    } else {
      this.laeuft = true;
      this.antwort(false, t('Prüfe Code ...'));
      let ergebnis;
      try {
        ergebnis = await online(code);
      } catch (fehler) {
        console.warn(fehler);
        ergebnis = { fehler: ONLINE_FEHLER.skin };
      }
      this.laeuft = false;
      if (ergebnis.datei) {
        freischalten(ergebnis.datei);
        this.antwort(true, t('{} im Inventar!', namen.anzeige_name(ergebnis.datei)));
      } else {
        this.antwort(false, t(ergebnis.fehler));
      }
    }
  }

  async tippe() {
    const text = await frageText({ titel: 'Code eingeben', wert: this.eingabe, max: code_liste.MAX_LAENGE, filter: erlaubtes });
    if (text === null) return;
    this.eingabe = erlaubtes(text);
    this.pruefen();
  }

  ereignis(e) {
    if (e.art !== 'taste') return false;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') this.pruefen();
    else if (e.code === 'Backspace') this.eingabe = this.eingabe.slice(0, -1);
    else if (e.key?.length === 1) this.eingabe = erlaubtes(this.eingabe + e.key);
    else return false;
    return true;
  }

  zeichnen(ctx) {
    const menue = this.menue, mitte = v.breite / 2;
    klotz(ctx, [mitte - 400, 130, 800, 530], STEIN, 10);
    const schloss = bild('Schild6.png');
    if (schloss) ctx.drawImage(schloss, mitte - 100, 110, 200, 200);
    schreiben(ctx, t('CODE EINGEBEN'), 20, GOLD, { center: [mitte, 300] });
    stufenecken(ctx, 'rgb(120,135,160)', [mitte - 260, 334, 520, 64], 5);
    const strich = Math.floor(uhr.jetzt() / 500) % 2 ? ' ' : '_';
    menue.knopf([mitte - 260, 330, 520, 64], '', () => this.tippe(), { farben: [[25, 28, 45], [25, 28, 45], [25, 28, 45]], stufe: 1 });
    schreiben(ctx, this.eingabe + strich, 20, WEISS, { center: [mitte, 363] });
    menue.knopf([mitte - 160, 430, 320, 56], 'Einlösen', () => (this.eingabe ? this.pruefen() : this.tippe()), { farben: GRUEN });
    const farbe = this.laeuft ? WEISS : this.richtig ? 'rgb(130,245,160)' : 'rgb(255,160,160)';
    fuelle(ctx, 'rgb(74,85,104)', mitte - 380, 512, 760, 60);
    schreiben(ctx, this.meldung, 16, farbe, { center: [mitte, 540] });
    schreiben(ctx, t('ENTER bestätigen   ESC zurück'), 16, BLASS, { center: [mitte, 620] });
  }
}

registriereReiter({ id: 'code', titel: 'Code', reihenfolge: 40, erzeuge: (menue) => new CodeReiter(menue) });
