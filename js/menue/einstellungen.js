// Einstellungen. Absichtlich nichts, was das Spiel leichter oder schwerer macht.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereSzene } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { eingabe } from '../kern/eingabe.js';
import { einstellungen, AUSWAHL } from '../kern/einstellungen.js';
import { vollbildGeht, vollbildUmschalten } from '../kern/leinwand.js';
import { klang } from '../kern/ton.js';
import { Knoepfe } from '../kern/ui.js';
import { fuelle, schreiben, GOLD, WEISS, BLASS, ROT, GRUEN, ORANGE } from '../kern/grafik.js';
import { grund } from './gemeinsam.js';

export const LAUF = { ad: 'A / D', pfeile: 'Pfeile' };
export const SPRUNG = { space: 'SPACE', w: 'W', hoch: 'Pfeil hoch' };

class Einstellungen {
  // nurAnschauen: im Tutorial, ohne Zurücksetzen und Tutorial
  constructor({ nurAnschauen = false } = {}) {
    this.ui = new Knoepfe();
    this.ohneSymbole = true;
    this.zeile = 0;
    this.nurAnschauen = nurAnschauen;
    this.geaendert = false;
    this.frage = false;
  }

  zeilen() {
    const z = [
      { name: 'musik_lautstaerke', titel: 'Musik', text: `${v.musik_lautstaerke} %` },
      { name: 'effekt_lautstaerke', titel: 'Effekte', text: `${v.effekt_lautstaerke} %` },
      { name: 'ton_an', titel: 'Ton', text: t(v.ton_an ? 'An' : 'Aus') }
    ];
    if (vollbildGeht()) z.push({ name: 'vollbild', titel: 'Vollbild', text: t(document.fullscreenElement ? 'An' : 'Aus') });
    z.push(
      { name: 'mode', titel: 'Design', text: t(v.mode === 'light' ? 'Hell' : 'Dunkel') },
      { name: 'tasten_laufen', titel: 'Laufen', text: t(LAUF[v.tasten_laufen]) },
      { name: 'taste_springen', titel: 'Springen', text: t(SPRUNG[v.taste_springen]) },
      { name: 'touch_getauscht', titel: 'Finger zum Laufen', text: t(v.touch_getauscht ? 'rechts' : 'links') },
      { name: 'sprache', titel: 'Sprache', text: v.sprache === 'en' ? 'English' : 'Deutsch' }
    );
    if (!this.nurAnschauen) {
      // Dieses Gerät zeigt das Spiel, Handys steuern (js/zwei/stream.js)
      z.push({ name: 'streamen', titel: 'Streamen', text: t(v.streamen ? 'An' : 'Aus') },{ aktion: 'zurueck', titel: this.frage ? 'Wirklich alles zurücksetzen?' : 'Alles zurücksetzen' },
        { aktion: 'tutorial', titel: 'Tutorial starten' },
        // steht neben dem Tutorial in derselben Reihe
        { aktion: 'abgleich', titel: 'Geräte abgleichen', daneben: true });
    }
    return z;
  }

  aendern(zeile, richtung) {
    if (zeile.aktion) return;
    const { name } = zeile;
    if (name === 'vollbild') {
      vollbildUmschalten();
    } else if (AUSWAHL[name]) {
      const werte = AUSWAHL[name];
      v[name] = werte[(werte.indexOf(v[name]) + richtung + werte.length) % werte.length];
    } else if (typeof v[name] === 'boolean') {
      v[name] = !v[name];
    } else {
      v[name] = Math.max(0, Math.min(100, v[name] + richtung * 10));
    }
    this.geaendert = true;
    einstellungen.speichern();
    if (name === 'effekt_lautstaerke') klang.spiele('karte');
    // Gleich zum Raum-Code
    if (name === 'streamen' && v.streamen) {
      this.schliesse();
      if (szenen.oben.name === 'menue') szenen.oben.zeige('zwei');
      else szenen.oeffne('menue', { reiter: 'zwei' });
    }
  }

  ausloesen(aktion) {
    if (aktion === 'zurueck') {
      if (this.frage) einstellungen.zuruecksetzen();
      this.frage = !this.frage;
    } else if (aktion === 'abgleich') {
      szenen.oeffne('abgleich');
    } else if (aktion === 'tutorial') {
      szenen.wechsle('tutorial');
    }
  }

  schliesse() {
    einstellungen.speichern();
    szenen.schliesse();
  }

  ereignis(e) {
    if (e.art === 'taste') {
      const zeilen = this.zeilen();
      const zeile = zeilen[this.zeile];
      if (e.code === 'Escape' || e.code === 'KeyQ') this.schliesse();
      else if (e.code === 'KeyW' || e.code === 'ArrowUp') this.zeile = (this.zeile - 1 + zeilen.length) % zeilen.length;
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.zeile = (this.zeile + 1) % zeilen.length;
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.aendern(zeile, -1);
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.aendern(zeile, 1);
      else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        if (zeile.aktion) this.ausloesen(zeile.aktion);
        else this.aendern(zeile, 1);
      }
      return true;
    }
    return this.ui.ereignis(e);
  }

  zeichnen(ctx) {
    grund(ctx, 'EINSTELLUNGEN');
    this.ui.beginne();
    this.ui.knopf(ctx, [v.breite - 90, 20, 70, 60], 'X', () => this.schliesse(), { farben: ROT });
    const mitte = v.breite / 2;
    const zeilen = this.zeilen();
    this.zeile = Math.min(this.zeile, zeilen.length - 1);
    let reihe = -1;
    zeilen.forEach((zeile, i) => {
      if (!zeile.daneben) reihe++;
      const y = 92 + reihe * 56;
      const gewaehlt = i === this.zeile && !eingabe.istTouch;
      if (zeile.aktion) {
        const halb = zeile.daneben || zeilen[i + 1]?.daneben;
        const [x, w] = !halb ? [mitte - 320, 640] : [zeile.daneben ? mitte + 5 : mitte - 325, 320];
        this.ui.knopf(ctx, [x, y, w, 48], zeile.titel, () => this.ausloesen(zeile.aktion),
          { farben: gewaehlt ? ORANGE : undefined });
        return;
      }
      if (gewaehlt) fuelle(ctx, 'rgba(255,215,0,0.16)', mitte - 500, y - 2, 1000, 52);
      schreiben(ctx, t(zeile.titel), 20, gewaehlt ? GOLD : WEISS, { midleft: [mitte - 470, y + 25] });
      this.ui.knopf(ctx, [mitte + 20, y, 80, 48], '<', () => { this.zeile = i; this.aendern(zeile, -1); }, { farben: GRUEN });
      schreiben(ctx, zeile.text, 20, WEISS, { center: [mitte + 265, y + 25] });
      this.ui.knopf(ctx, [mitte + 430, y, 80, 48], '>', () => { this.zeile = i; this.aendern(zeile, 1); }, { farben: GRUEN });
    });
    if (!eingabe.istTouch) schreiben(ctx, t('WASD/Pfeile wählen und ändern   ESC zurück'), 16, BLASS, { center: [mitte, 770] });
  }
}

export const neueEinstellungen = (daten) => new Einstellungen(daten);
registriereSzene('einstellungen', neueEinstellungen);
