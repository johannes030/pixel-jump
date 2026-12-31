// Reiter "Community Level" und "Online-Skins": Inhalte aus dem öffentlichen
// GitHub-Repository ansehen und übernehmen (online_level.py, online_skins.py).

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereReiter } from '../kern/registry.js';
import { ladeBildVon } from '../kern/assets.js';
import * as skins from '../kern/skins.js';
import { schildText, GOLD, WEISS, GRUEN, ROT, STEIN, BLASS } from '../kern/grafik.js';
import { bestwert, speichern } from '../spiel/spielerdaten.js';
import { spielwahl } from '../spiel/spielwahl.js';
import * as level_daten from '../spiel/level_daten.js';
import { karte, levelBild } from './gemeinsam.js';
import * as netz from './netz_inhalt.js';
import * as namen from './skin_namen.js';
import * as belohnungen from './belohnungen.js';

const PRO_SEITE = 8, MINDESTABSTAND = 30000;

class OnlineReiter {
  ordner = 'community_level';
  endung = '.json';
  grenze = netz.MAX_LEVEL_DATEI;
  kopf = 'Level von anderen: anklicken zum Herunterladen';
  laedt_text = 'Lade Level ...';
  leer_text = 'Noch keine Community Level vorhanden.';
  zeilenhoehe = 225;
  kartenhoehe = 210;

  constructor(menue) {
    this.menue = menue;
    this.eintraege = [];
    this.laedt = false;
    this.fehler = null;
    this.hinweis = '';
    this.seite = 0;
    this.neuAb = 0;
  }

  oeffnen() {
    this.hinweis = '';
    this.lade();
  }

  async lade() {
    if (this.laedt) return;
    this.laedt = true;
    this.fehler = null;
    try {
      const { dateien, fehler } = await netz.hole_ordner(this.ordner, this.endung, this.grenze);
      this.eintraege = await this.pruefe(dateien);
      this.fehler = fehler;
    } catch (fehler) {
      console.warn(fehler);
      this.fehler = ['GitHub hat etwas Unlesbares geschickt.', ''];
    }
    this.laedt = false;
  }

  neu_laden() {
    this.menue.meldung = '';
    this.hinweis = '';
    if (performance.now() < this.neuAb) {
      this.menue.meldung = t('Bitte kurz warten.');
      return;
    }
    this.neuAb = performance.now() + MINDESTABSTAND;
    netz.vergiss(this.ordner);
    this.lade();
  }

  async pruefe(dateien) {
    const liste = [];
    for (const d of dateien) {
      const level = level_daten.laden(new TextDecoder().decode(d.bytes));
      if (level_daten.spielbar(level)) liste.push({ ...d, level, inhalt: new TextDecoder().decode(d.bytes) });
    }
    return liste;
  }

  // Gleiche Plattformen = gleiches Level, egal wie es heißt
  abdruck(level) {
    return level.plattformen.map((p) => `${p.typ},${p.x},${p.hoehe},${p.breite}`).sort().join(';');
  }

  vorhanden(level) {
    const gesucht = this.abdruck(level);
    return [...level_daten.eingebaute(), ...level_daten.eigene()]
      .find((e) => level_daten.spielbar(e.level) && this.abdruck(e.level) === gesucht)?.id ?? null;
  }

  waehle({ level, inhalt }) {
    this.menue.meldung = '';
    let id = this.vorhanden(level);
    let text = '{} ist schon da und jetzt ausgewählt.';
    if (id === null) {
      const [neu, grund] = level_daten.importieren(inhalt);
      if (neu === null) {
        this.menue.meldung = t(grund);
        return;
      }
      id = neu;
      text = '{} heruntergeladen und ausgewählt!';
    }
    spielwahl.modus = 'level';
    spielwahl.levelId = id;
    this.hinweis = t(text, level_daten.finde(id)?.name ?? level.name);
  }

  karte(ctx, kasten, eintrag) {
    const id = this.vorhanden(eintrag.level);
    const gewaehlt = id !== null && spielwahl.modus === 'level' && id === spielwahl.levelId;
    karte(ctx, this.menue, kasten, {
      bild: levelBild(eintrag.level, kasten[2] - 24, kasten[3] - 68),
      name: eintrag.level.name,
      unter: t(id ? 'Schon da' : 'Herunterladen'),
      gewaehlt
    }, () => this.waehle(eintrag));
    belohnungen.auf_karte(ctx, kasten, id, eintrag.level);
  }

  liste() { return this.eintraege; }

  ereignis(e) {
    if (e.art !== 'rad') return false;
    this.seite += Math.sign(e.dy);
    return true;
  }

  zeichnen(ctx) {
    const menue = this.menue, mitte = v.breite / 2;
    schildText(ctx, this.kopf, 14, mitte, 112, GOLD);
    const liste = this.liste();
    const seiten = Math.max(1, Math.ceil(liste.length / PRO_SEITE));
    this.seite = ((this.seite % seiten) + seiten) % seiten;
    liste.slice(this.seite * PRO_SEITE, (this.seite + 1) * PRO_SEITE).forEach((eintrag, nr) => {
      this.karte(ctx, [mitte - 570 + (nr % 4) * 290, 145 + Math.floor(nr / 4) * this.zeilenhoehe, 270,
        this.kartenhoehe], eintrag);
    });

    let status = '', farben = STEIN;
    if (this.laedt) status = t(this.laedt_text);
    else if (this.hinweis) [status, farben] = [this.hinweis, GRUEN];
    else if (this.fehler) [status, farben] = [t(this.fehler[0], this.fehler[1]), ROT];
    else if (!liste.length) status = t(this.leer_text);
    if (status) schildText(ctx, status, 14, mitte, liste.length ? 625 : 340, WEISS, farben);

    menue.knopf([mitte - 180, 670, 360, 50], 'Neu laden', () => this.neu_laden());
    if (seiten > 1) {
      menue.knopf([mitte + 340, 670, 200, 50], `${this.seite + 1}/${seiten} >`, () => { this.seite++; }, { roh: true });
    }
  }
}

class OnlineSkinReiter extends OnlineReiter {
  ordner = 'community_skins';
  endung = '.png';
  grenze = netz.MAX_SKIN;
  kopf = 'Figuren von anderen: anklicken zum Herunterladen';
  laedt_text = 'Lade Skins ...';
  leer_text = 'Noch keine Online-Skins vorhanden.';
  mit_code = new Set();
  gefunden = new Map();
  sprueche = {};
  // Höher als die Level-Karten: darunter steht noch der Spruch
  zeilenhoehe = 232;
  kartenhoehe = 225;

  async pruefe(dateien) {
    this.sprueche = await netz.hole_sprueche();
    // Skins mit Code gibt es nur über den Code, Belohnungen nur über das Level
    const { liste } = await netz.hole_code_liste();
    this.mit_code = new Set((liste?.codes ?? []).map((e) => e.skin.toLowerCase()));
    const gut = [];
    for (const d of dateien) {
      if (!netz.ist_skin(d.bytes) || !netz.ist_skin_name(d.name)) continue;
      const url = netz.als_url(d.bytes);
      try {
        gut.push({ name: d.name, url, bild: await ladeBildVon(url) });
      } catch { /* kaputt */ }
    }
    // Schon früher geholte bekommen so auch ihren Spruch
    for (const eintrag of gut) {
      const datei = this.datei_von(eintrag);
      if (datei) namen.merke_quelle(datei, eintrag.name);
    }
    return gut;
  }

  liste() {
    return this.eintraege.filter((e) => !this.mit_code.has(e.name.toLowerCase())
      && !belohnungen.ist_belohnung('skin', e.name));
  }

  // Datei dieses Skins, wenn er schon da ist
  datei_von(eintrag) {
    if (skins.MITGELIEFERT.includes(eintrag.name)) return eintrag.name;
    let fund = this.gefunden.get(eintrag);
    if (fund === undefined) {
      fund = skins.eigeneNamen().find((n) => skins.urlVon(n) === eintrag.url) ?? null;
      this.gefunden.set(eintrag, fund);
    }
    return fund && skins.gibtEs(fund) ? fund : null;
  }

  async waehle(eintrag) {
    this.menue.meldung = '';
    let datei = this.datei_von(eintrag);
    if (datei) namen.merke_quelle(datei, eintrag.name);
    if (datei && namen.ist_frei(datei)) {
      this.hinweis = t('{} ist schon im Inventar.', namen.anzeige_name(datei));
      return;
    }
    if (datei) {
      // Gesperrt, aber hier angeklickt: freischalten
      bestwert.skins.push(datei);
      speichern();
    } else {
      datei = namen.neue_datei(namen.name_von(eintrag.name));
      try {
        if (!await skins.speichere(datei, eintrag.url)) {
          this.menue.meldung = t('Nicht gespeichert: Der Speicher ist voll.');
        }
      } catch {
        this.menue.meldung = t('Diese Datei ist kaputt.');
        return;
      }
      this.gefunden.delete(eintrag);
      namen.merke_quelle(datei, eintrag.name);
    }
    this.hinweis = t('{} ist jetzt im Inventar!', namen.anzeige_name(datei));
  }

  karte(ctx, kasten, eintrag) {
    const datei = this.datei_von(eintrag);
    const frei = datei !== null && namen.ist_frei(datei);
    const [, , w, h] = kasten;
    karte(ctx, this.menue, kasten, {
      name: namen.name_von(eintrag.name),
      zusatz: Object.hasOwn(this.sprueche, eintrag.name) ? this.sprueche[eintrag.name] : '',
      unter: t(frei ? 'Schon da' : 'Herunterladen'),
      gewaehlt: frei && datei === v.skin,
      farbe: frei ? WEISS : BLASS
    }, () => this.waehle(eintrag));
    const spruch = Object.hasOwn(this.sprueche, eintrag.name);
    const g = spruch ? h - 126 : h - 74;
    ctx.drawImage(eintrag.bild, kasten[0] + (w - g * 1.3) / 2, kasten[1] - (spruch ? 2 : 14), g * 1.3, g * 1.3);
  }
}

registriereReiter({ id: 'community', titel: 'Community Level', reihenfolge: 30, erzeuge: (m) => new OnlineReiter(m) });
registriereReiter({ id: 'online_skins', titel: 'Online-Skins', reihenfolge: 50, erzeuge: (m) => new OnlineSkinReiter(m) });
