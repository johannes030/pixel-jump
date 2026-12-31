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

const REIHE = 5, SEITE = 10;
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
    this.wahl = 0;
    this.neu_wahl = null;
    this.frage = null;
    this.meldung = '';
    this.vorher = null;
    this.angezogen = false;
  }

  betreten() {
    this.lies();
    this.wahl = Math.max(0, this.skins.indexOf(v.skin));
  }

  lies() {
    this.skins = namen.freie_skins();
    this.frage = null;
    this.wahl = Math.min(this.wahl, this.skins.length);
  }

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

  wege() {
    return [
      ['Zeichnen', 'Pixel für Pixel', () => this.werkzeug('maler')],
      ['Aus Foto', 'Kamera oder Bild', () => this.werkzeug('foto')],
      ['PNG laden', 'Fertige Figur vom Gerät', () => this.importieren()]
    ];
  }

  ereignis(e) {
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
    const felder = this.skins.length + 1;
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
      if (this.wahl === this.skins.length) this.neu_wahl = 0;
      else this.anziehen();
    }
    return true;
  }

  blaettern(richtung) {
    this.wahl = Math.max(0, Math.min(this.skins.length, this.wahl + richtung * SEITE));
    this.frage = null;
  }

  tippe(i) {
    this.frage = null;
    this.meldung = '';
    if (i === this.skins.length) {
      this.wahl = i;
      this.neu_wahl = 0;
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
    grund(ctx, 'INVENTAR');
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => szenen.schliesse(), { farben: ROT });

    const felder = [...this.skins, '+'];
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

  zeichneKarte(ctx, [x, y, w, h], datei, gewaehlt) {
    fuelle(ctx, 'rgb(90,90,110)', x, y, w, h);
    rahmen(ctx, gewaehlt ? GOLD : BLASS, [x, y, w, h], gewaehlt ? 6 : 2);
    const mitte = x + w / 2;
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
