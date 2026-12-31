// Inventar: Figuren ansehen, anziehen, bearbeiten, löschen und neue holen
// (malen, aus Foto, PNG laden). Über das PNG-Laden kommen auch eigene
// ("private") Figuren ins Spiel: sie bleiben nur in diesem Browser.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereSzene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { eingabe } from '../kern/eingabe.js';
import { waehleDatei, speichereDatei } from '../kern/dialog.js';
import { ladeBildVon, skaliert } from '../kern/assets.js';
import { klang } from '../kern/ton.js';
import { Knoepfe } from '../kern/ui.js';
import * as skins from '../kern/skins.js';
import { fuelle, schreiben, GOLD, WEISS, BLASS, ROT, GRUEN, ORANGE } from '../kern/grafik.js';
import { bestwert, speichern } from '../spiel/spielerdaten.js';
import { grund, rahmen, passend, umbrechen } from './gemeinsam.js';
import * as namen from './skin_namen.js';
import { emotes, lade_emotes } from '../zwei/emotes.js';
import { gewaehlte_emotes, emote_anzahl, emote_umschalten } from './emote_wahl.js';
import * as belohnungen from './belohnungen.js';

const REIHE = 5, SEITE = 10;
const E_REIHE = 9, E_SEITE = 27;
const MAX_KANTE = 2048;

// PNG vom Gerät übernehmen. Gibt [Datei, Meldung]
export async function lade_png(datei) {
  if (!datei) return [null, ''];
  if (datei.zuGross) return [null, t('Diese Datei ist zu groß.')];
  if (!datei.url.startsWith('data:image/png')) return [null, t('Bitte ein PNG-Bild wählen.')];
  let bild;
  try {
    bild = await ladeBildVon(datei.url);
  } catch {
    return [null, t('Diese Datei ist kaputt.')];
  }
  const { width: b, height: h } = bild;
  if (b < 8 || h < 8 || b > MAX_KANTE || h > MAX_KANTE) return [null, t('Das Bild hat eine unpassende Größe.')];
  // Große Bilder verkleinern, sonst ist der Speicher gleich voll
  let url = datei.url;
  if (Math.max(b, h) > 480) {
    const f = 480 / Math.max(b, h);
    url = skaliert(bild, Math.max(1, Math.round(b * f)), Math.max(1, Math.round(h * f)), true).toDataURL('image/png');
  }
  const ziel = namen.neue_datei(namen.name_von(datei.name));
  const gut = await skins.speichere(ziel, url);
  return [ziel, gut ? t('Geladen: {}', namen.anzeige_name(ziel)) : t('Nicht gespeichert: Der Speicher ist voll.')];
}

class Inventar {
  // nurAnschauen: im Tutorial, ohne Löschen und Werkzeuge
  constructor({ nurAnschauen = false } = {}) {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    this.nurAnschauen = nurAnschauen;
    this.skins = [];
    // Noch nicht verdiente Level-Belohnungen, hinter den Figuren
    this.zu = [];
    this.wahl = 0;
    this.neu_wahl = null;
    this.frage = null;
    this.meldung = '';
    this.vorher = null;
    this.angezogen = false;
    // Die Ansicht "Emotes": gewähltes Feld oder null
    this.emote_wahl = null;
  }

  betreten() {
    lade_emotes();
    this.lies();
    this.wahl = Math.max(0, this.skins.indexOf(v.skin));
  }

  lies() {
    this.skins = namen.freie_skins();
    this.zu = this.nurAnschauen ? [] : belohnungen.gesperrte_skins();
    this.frage = null;
    this.wahl = Math.min(this.wahl, this.plus);
  }

  // Stelle des Feldes "+"
  get plus() { return this.skins.length + this.zu.length; }
  // Die gewählte gesperrte Belohnung, sonst undefined
  get gesperrte() { return this.zu[this.wahl - this.skins.length]; }

  // Zurück aus Maler oder Generator: ein neuer Skin wird gleich gewählt
  wieder() {
    const alt = new Set(this.vorher ?? this.skins);
    this.lies();
    const neu = this.skins.find((n) => !alt.has(n));
    if (neu) this.wahl = this.skins.indexOf(neu);
    this.ui.liste = [];
  }

  get datei() { return this.skins[this.wahl] ?? null; }

  anziehen() {
    const datei = this.datei;
    if (!datei) return;
    v.skin = datei;
    this.angezogen = true;
    klang.spiele('karte');
    if (this.nurAnschauen) return;
    bestwert.skin = datei;
    speichern();
    szenen.schliesse();
  }

  bearbeiten() {
    if (this.nurAnschauen || !this.datei) return;
    this.werkzeug('maler', { datei: this.datei });
  }

  werkzeug(name, daten) {
    this.neu_wahl = null;
    this.meldung = '';
    this.vorher = [...this.skins];
    szenen.oeffne(name, daten);
  }

  // Erst beim zweiten Mal wird wirklich gelöscht
  loeschen() {
    const datei = this.datei;
    if (this.nurAnschauen || !datei) return;
    if (!skins.eigeneNamen().includes(datei)) {
      this.meldung = t('Diesen Skin kann man nicht löschen.');
      return;
    }
    if (this.frage !== datei) {
      this.frage = datei;
      this.meldung = t('Nochmal drücken: wirklich löschen?');
      return;
    }
    namen.loesche(datei);
    if (datei === v.skin) {
      v.skin = bestwert.skin = skins.STANDARD_SKIN;
      speichern();
    }
    this.lies();
    this.meldung = t('Skin gelöscht.');
  }

  exportieren() {
    const url = this.datei && skins.urlVon(this.datei);
    if (!url) return;
    const bytes = Uint8Array.from(atob(url.split(',')[1]), (z) => z.charCodeAt(0));
    speichereDatei(this.datei, new Blob([bytes], { type: 'image/png' }), 'image/png');
  }

  async importieren() {
    this.neu_wahl = null;
    const [datei, meldung] = await lade_png(await waehleDatei('.png,image/png', 'url', 4000000));
    this.lies();
    if (datei) this.wahl = Math.max(0, this.skins.indexOf(datei));
    this.meldung = meldung;
  }

  zeige_emotes(an) {
    // Im Tutorial gibt es nur die Figuren
    if (this.nurAnschauen) return;
    this.emote_wahl = an ? 0 : null;
    this.frage = null;
    this.meldung = '';
    this.ui.liste = [];
  }

  zeige_hinweis(e) {
    this.meldung = belohnungen.hinweis(e.art, e.datei);
  }

  nimm_emote(i) {
    const emote = emotes[i];
    if (!emote) return;
    this.emote_wahl = i;
    const grund_text = emote_umschalten(emote.name);
    this.meldung = grund_text ? t(grund_text) : '';
    if (grund_text === 'Gesperrt') this.zeige_hinweis({ art: 'emote', datei: emote.name });
    if (!grund_text) klang.spiele('karte');
  }

  emote_taste(code) {
    const letzte = Math.max(0, emotes.length - 1);
    const gehe = (weit) => { this.emote_wahl = Math.max(0, Math.min(letzte, this.emote_wahl + weit)); };
    if (code === 'Escape' || code === 'Tab') this.zeige_emotes(false);
    else if (code === 'KeyA' || code === 'ArrowLeft') gehe(-1);
    else if (code === 'KeyD' || code === 'ArrowRight') gehe(1);
    else if (code === 'KeyW' || code === 'ArrowUp') gehe(-E_REIHE);
    else if (code === 'KeyS' || code === 'ArrowDown') gehe(E_REIHE);
    else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') this.nimm_emote(this.emote_wahl);
  }

  wege() {
    return [
      ['Zeichnen', 'Pixel für Pixel', () => this.werkzeug('maler')],
      ['Aus Foto', 'Kamera oder Bild', () => this.werkzeug('foto')],
      ['PNG laden', 'Fertige Figur vom Gerät', () => this.importieren()]
    ];
  }

  ereignis(e) {
    if (this.emote_wahl !== null) {
      if (e.art === 'taste') this.emote_taste(e.code);
      else if (e.art === 'rad') this.emote_taste(e.dy > 0 ? 'ArrowDown' : 'ArrowUp');
      else return this.ui.ereignis(e);
      return true;
    }
    if (e.art === 'taste' && e.code === 'Tab' && this.neu_wahl === null) {
      this.zeige_emotes(true);
      return true;
    }
    if (e.art === 'rad') {
      this.blaettern(Math.sign(e.dy));
      return true;
    }
    if (e.art !== 'taste') return this.ui.ereignis(e);
    const links = e.code === 'KeyA' || e.code === 'ArrowLeft';
    const rechts = e.code === 'KeyD' || e.code === 'ArrowRight';
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space';

    if (this.neu_wahl !== null) {
      if (e.code === 'Escape') this.neu_wahl = null;
      else if (links) this.neu_wahl = (this.neu_wahl + 2) % 3;
      else if (rechts) this.neu_wahl = (this.neu_wahl + 1) % 3;
      else if (enter && !this.nurAnschauen) this.wege()[this.neu_wahl][2]();
      return true;
    }
    if (e.code === 'KeyX' || e.code === 'Delete') {
      this.loeschen();
      return true;
    }
    // Jede andere Taste bricht das Löschen ab
    if (this.frage) {
      this.frage = null;
      this.meldung = '';
    }
    const felder = this.plus + 1;
    if (e.code === 'Escape') {
      szenen.schliesse();
    } else if (links) {
      this.wahl = (this.wahl - 1 + felder) % felder;
    } else if (rechts) {
      this.wahl = (this.wahl + 1) % felder;
    } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (this.wahl >= REIHE) this.wahl -= REIHE;
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      if (Math.floor(this.wahl / REIHE) < Math.floor((felder - 1) / REIHE)) {
        this.wahl = Math.min(this.wahl + REIHE, felder - 1);
      }
    } else if (e.code === 'KeyB') {
      this.bearbeiten();
    } else if (enter) {
      if (this.wahl === this.plus) this.neu_wahl = 0;
      else if (this.gesperrte) this.zeige_hinweis(this.gesperrte);
      else this.anziehen();
    }
    return true;
  }

  blaettern(richtung) {
    this.wahl = Math.max(0, Math.min(this.plus, this.wahl + richtung * SEITE));
    this.frage = null;
  }

  tippe(i) {
    this.frage = null;
    this.meldung = '';
    if (i === this.plus) {
      this.wahl = i;
      this.neu_wahl = 0;
    } else if (i >= this.skins.length) {
      this.wahl = i;
      this.zeige_hinweis(this.gesperrte);
    } else if (this.wahl === i) {
      this.anziehen();
    } else {
      this.wahl = i;
    }
  }

  zeichnen(ctx) {
    this.ui.beginne();
    const mitte = v.breite / 2;
    if (this.neu_wahl !== null) {
      this.zeichneNeu(ctx);
      return;
    }
    if (this.emote_wahl !== null) {
      this.zeichneEmotes(ctx);
      return;
    }
    grund(ctx, 'INVENTAR');
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => szenen.schliesse(), { farben: ROT });
    this.zeichneReiter(ctx);

    const felder = [...this.skins, ...this.zu, '+'];
    const start = Math.floor(this.wahl / SEITE) * SEITE;
    felder.slice(start, start + SEITE).forEach((datei, i) => {
      const kasten = [60 + (i % REIHE) * 280, 92 + Math.floor(i / REIHE) * 302, 260, 290];
      this.zeichneKarte(ctx, kasten, datei, start + i === this.wahl);
      this.ui.knopf(ctx, kasten, '', () => this.tippe(start + i), { unsichtbar: true });
    });

    if (this.meldung) schreiben(ctx, this.meldung, 16, 'rgb(255,140,140)', { center: [mitte, 703] });

    const datei = this.datei;
    if (datei) {
      const knoepfe = [['Anziehen', () => this.anziehen(), GRUEN]];
      if (!this.nurAnschauen) {
        knoepfe.push(['Bearbeiten', () => this.bearbeiten()]);
        if (skins.eigeneNamen().includes(datei)) {
          knoepfe.push(['Export', () => this.exportieren()],
            [this.frage === datei ? 'Wirklich?' : 'Löschen', () => this.loeschen(), this.frage === datei ? ROT : undefined]);
        }
      }
      knoepfe.forEach(([text, aktion, farben], i) => {
        this.ui.knopf(ctx, [60 + i * 240, 724, 220, 56], text, aktion, { farben });
      });
    }
    const seiten = Math.ceil(felder.length / SEITE);
    if (seiten > 1) {
      this.ui.knopf(ctx, [1120, 724, 80, 56], '<', () => this.blaettern(-1), { farben: GRUEN });
      schreiben(ctx, `${start / SEITE + 1}/${seiten}`, 18, WEISS, { center: [1270, 753] });
      this.ui.knopf(ctx, [1340, 724, 80, 56], '>', () => this.blaettern(1), { farben: GRUEN });
    }
  }

  // Die zwei Reiter oben links; der offene ist grün
  zeichneReiter(ctx) {
    // Im Tutorial gibt es nur die Figuren
    if (this.nurAnschauen) return;
    const emotes_offen = this.emote_wahl !== null;
    const reiter = [['Skins', false], ['Emotes', true]];
    reiter.forEach(([text, an], i) => {
      this.ui.knopf(ctx, [30 + i * 210, 20, 200, 60], text, () => {
        if (an !== emotes_offen) this.zeige_emotes(an);
      }, { farben: an === emotes_offen ? GRUEN : undefined });
    });
  }

  zeichneEmotes(ctx) {
    const mitte = v.breite / 2;
    grund(ctx, 'INVENTAR');
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => szenen.schliesse(), { farben: ROT });
    this.zeichneReiter(ctx);
    const meine = gewaehlte_emotes();
    schreiben(ctx, t('{} von {} gewählt', meine.length, emote_anzahl()), 16, WEISS, { center: [mitte, 120] });

    const start = Math.floor(this.emote_wahl / E_SEITE) * E_SEITE;
    emotes.slice(start, start + E_SEITE).forEach((emote, i) => {
      const kasten = [57 + (i % E_REIHE) * 155, 155 + Math.floor(i / E_REIHE) * 165, 145, 155];
      const [x, y, w, h] = kasten;
      const platz = meine.indexOf(emote.name);
      fuelle(ctx, platz >= 0 ? 'rgb(40,110,70)' : 'rgb(90,90,110)', x, y, w, h);
      rahmen(ctx, start + i === this.emote_wahl ? GOLD : BLASS, kasten, start + i === this.emote_wahl ? 6 : 2);
      const zu = !belohnungen.emote_frei(emote.name);
      ctx.globalAlpha = zu ? 0.3 : 1;
      ctx.drawImage(emote.bild, x + 22, y + 14, 100, 100);
      ctx.globalAlpha = 1;
      if (zu) belohnungen.schloss(ctx, x + w / 2, y + 62, 1.6);
      passend(ctx, zu ? t('Gesperrt') : emote.name, 12, zu ? GOLD : WEISS, { center: [x + w / 2, y + 135] }, w - 12);
      // Mit dieser Zifferntaste nimmt man es im Spiel
      if (platz >= 0) schreiben(ctx, String(platz + 1), 16, GOLD, { center: [x + 22, y + 22] });
      this.ui.knopf(ctx, kasten, '', () => this.nimm_emote(start + i), { unsichtbar: true });
    });
    if (!emotes.length) schreiben(ctx, t('Laden ...'), 16, WEISS, { center: [mitte, 300] });

    if (this.meldung) schreiben(ctx, this.meldung, 16, 'rgb(255,140,140)', { center: [mitte, 675] });
    else {
      schreiben(ctx, t(eingabe.istTouch ? 'Antippen: mitnehmen oder ablegen'
        : 'Klick oder ENTER: mitnehmen oder ablegen   ESC: zurück'), 14, BLASS, { center: [mitte, 675] });
    }
    const seiten = Math.ceil(emotes.length / E_SEITE);
    if (seiten > 1) {
      const blaettere = (r) => {
        this.emote_wahl = Math.max(0, Math.min(emotes.length - 1, start + r * E_SEITE));
      };
      this.ui.knopf(ctx, [1120, 724, 80, 56], '<', () => blaettere(-1), { farben: GRUEN });
      schreiben(ctx, `${start / E_SEITE + 1}/${seiten}`, 18, WEISS, { center: [1270, 753] });
      this.ui.knopf(ctx, [1340, 724, 80, 56], '>', () => blaettere(1), { farben: GRUEN });
    }
  }

  zeichneGesperrt(ctx, [x, y, w, h], e) {
    const mitte = x + w / 2;
    ctx.globalAlpha = 0.3;
    ctx.drawImage(e.bild, x + 30, y - 6);
    ctx.globalAlpha = 1;
    belohnungen.schloss(ctx, mitte, y + 100, 2.5);
    schreiben(ctx, t('Gesperrt'), 12, GOLD, { center: [mitte, y + 20] });
    passend(ctx, belohnungen.ding_name(e), 16, BLASS, { center: [mitte, y + 208] }, w - 16);
    umbrechen(ctx, belohnungen.hinweis(e.art, e.datei), 12, w - 20).slice(0, 3).forEach((zeile, i) => {
      passend(ctx, zeile, 12, WEISS, { center: [mitte, y + 236 + i * 20] }, w - 16);
    });
  }

  zeichneKarte(ctx, [x, y, w, h], datei, gewaehlt) {
    fuelle(ctx, 'rgb(90,90,110)', x, y, w, h);
    rahmen(ctx, gewaehlt ? GOLD : BLASS, [x, y, w, h], gewaehlt ? 6 : 2);
    const mitte = x + w / 2;
    if (typeof datei !== 'string') {
      this.zeichneGesperrt(ctx, [x, y, w, h], datei);
      return;
    }
    let name, spruch;
    if (datei === '+') {
      fuelle(ctx, WEISS, mitte - 45, y + 101, 90, 18);
      fuelle(ctx, WEISS, mitte - 9, y + 65, 18, 90);
      name = t('Neuer Skin');
      spruch = 'Zeichnen, Foto oder PNG';
    } else {
      ctx.drawImage(skins.figur(datei).bild, x + 30, y - 6);
      name = namen.anzeige_name(datei);
      spruch = namen.KARTEN[datei]?.[1] ?? 'Selbst gemacht!';
    }
    // Fremde Sprüche werden nicht übersetzt
    const fremd = datei === '+' ? null : namen.spruch_von(datei);
    if (datei === v.skin) schreiben(ctx, t('AKTIV'), 12, 'rgb(90,230,120)', { center: [mitte, y + 20] });
    passend(ctx, name, 16, GOLD, { center: [mitte, y + 208] }, w - 16);
    umbrechen(ctx, fremd ?? t(spruch), 12, w - 20).slice(0, 3).forEach((zeile, i) => {
      passend(ctx, zeile, 12, WEISS, { center: [mitte, y + 236 + i * 20] }, w - 16);
    });
  }

  zeichneNeu(ctx) {
    grund(ctx, 'NEUER SKIN');
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => { this.neu_wahl = null; }, { farben: ROT });
    this.wege().forEach(([titel, erklaerung, aktion], i) => {
      const x = 75 + i * 460, gewaehlt = i === this.neu_wahl;
      this.ui.knopf(ctx, [x, 250, 430, 300], '', () => { if (!this.nurAnschauen) aktion(); },
        { farben: gewaehlt ? ORANGE : undefined, stufe: 10 });
      schreiben(ctx, t(titel), 28, WEISS, { center: [x + 215, 360] });
      umbrechen(ctx, t(erklaerung), 16, 390).forEach((zeile, k) => {
        schreiben(ctx, zeile, 16, WEISS, { center: [x + 215, 430 + k * 28] });
      });
    });
    if (!eingabe.istTouch) schreiben(ctx, t('A/D wählen   ENTER öffnen   ESC zurück'), 16, BLASS, { center: [v.breite / 2, 750] });
  }
}

export const neuesInventar = (daten) => new Inventar(daten);
registriereSzene('inventar', neuesInventar);
