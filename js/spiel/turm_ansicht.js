// Ansicht "Turm-Duell" im Reiter "Spielen": Code wählen, Bestenliste, Haken
// für die Geister, Geist-Dateien und Code teilen (turm_reiter.py). Unten ist
// Platz für das Live-Rennen (registriereTurmErweiterung).
//
//   const ansicht = new TurmAnsicht();  in oeffnen(): ansicht.oeffnen(menue)
//   in zeichnen(ctx, menue): ansicht.zeichnen(ctx, menue)   (y 170 bis 750)

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registry } from '../kern/registry.js';
import { frageText, waehleDatei, speichereDatei, teileText } from '../kern/dialog.js';
import { schildText, umrissText, fuelle, GRUEN, GOLD, WEISS } from '../kern/grafik.js';
import * as turm_daten from './turm_daten.js';
import { eigener_name } from './turm_lauf.js';
import { spielwahl } from './spielwahl.js';

export class TurmAnsicht {
  constructor() {
    this.daten = { liste: [], geist: null, fremde: [] };
  }

  get code() { return spielwahl.turmCode; }

  oeffnen(menue) {
    this.waehle(this.code);
    registry.turmErweiterung?.oeffnen?.(menue, this);
  }

  waehle(code) {
    spielwahl.turmCode = code;
    this.daten = turm_daten.lade(code);
  }

  schliessen() { registry.turmErweiterung?.schliessen?.(); }
  aktualisieren(menue) { registry.turmErweiterung?.aktualisieren?.(menue, this); }

  async tippeCode(menue) {
    const text = await frageText({ titel: 'Code eingeben', max: turm_daten.MAX_CODE });
    const code = turm_daten.code_sauber(text ?? '');
    if (code) {
      menue.meldung = '';
      this.waehle(code);
    }
  }

  async tippeName() {
    const text = await frageText({ titel: 'Dein Name', wert: turm_daten.lade_name(), max: turm_daten.MAX_NAME });
    if (text && turm_daten.name_sauber(text)) {
      turm_daten.speichere_name(text);
      this.waehle(this.code);
    }
  }

  async teile(menue) {
    const bester = this.daten.geist;
    const text = bester
      ? t('Schlag meine {} bei Pixel Jump! Code: {}',
        turm_daten.wert_text(this.code, bester.meter, bester.zeit), this.code)
      : t('Turm-Duell bei Pixel Jump! Code: {}', this.code);
    if (await teileText(text) === 'kopiert') menue.meldung = t('Kopiert. Füge es in den Chat ein.');
  }

  async verschicke(menue) {
    const inhalt = turm_daten.exportiere(this.code);
    if (!inhalt) {
      menue.meldung = t('Zu diesem Code hast du noch keinen Lauf.');
      return;
    }
    if (await speichereDatei(`Geist_${this.code}${turm_daten.ENDUNG}`, inhalt)) {
      menue.meldung = t('Geist gespeichert. Schick die Datei an deine Freunde.');
    }
  }

  async ladeGeist(menue) {
    // Ohne "accept": Handys kennen die Endung .pjgeist nicht
    const datei = await waehleDatei('', 'text', turm_daten.MAX_GEIST_DATEI);
    if (!datei) return;
    const [code, grund] = datei.zuGross
      ? [null, 'Diese Datei ist zu groß.'] : turm_daten.importiere(datei.text);
    if (code) this.waehle(code);
    menue.meldung = t(grund ?? 'Geist geladen. Spring gegen Start!');
  }

  zeichnen(ctx, menue) {
    const mitte = v.breite / 2;
    const zeit = turm_daten.ist_zeit(this.code);
    const knopf = (x, y, b, text, aktion, opts) => menue.knopf([x, y, b, 46], text, aktion, opts);

    schildText(ctx, zeit
      ? t('Zeit-Turm: Wer ist zuerst auf {} m? Start-Schild startet.', turm_daten.ZIEL)
      : 'Höhen-Turm: Wer kommt am höchsten? Start-Schild startet.', 16, mitte, 180);
    schildText(ctx, 'Code: ' + this.code, 20, mitte, 236, GOLD);
    knopf(mitte + 300, 213, 270, t('Name: {}', eigener_name()), () => this.tippeName(), { roh: true });
    knopf(mitte - 570, 213, 270, 'Los!', () => spielwahl.starte(), { farben: GRUEN });

    // Bestenliste; hinter jedem Namen mit Geist ein Haken
    const liste = turm_daten.rangliste(this.code, this.daten);
    if (!liste.length) {
      schildText(ctx, turm_daten.veraltet(this.code)
        ? 'Neuer Turm: Deine alten Läufe zu diesem Code zählen nicht mehr.'
        : 'Noch kein Lauf mit diesem Code.', 16, mitte, 340);
    }
    const mitGeist = new Set(this.daten.fremde.map((g) => g.name.toLowerCase()));
    if (this.daten.geist) mitGeist.add(this.daten.geist.name.toLowerCase());
    const aus = turm_daten.geister_aus();

    liste.forEach((p, i) => {
      const y = 272 + i * 29;
      umrissText(ctx, `${i + 1}. ${p.name}  ${turm_daten.wert_text(this.code, p.meter, p.zeit)}`,
        16, WEISS, mitte, y - 8);
      const n = p.name.toLowerCase();
      if (!mitGeist.has(n)) return;
      const x = mitte + 250;
      menue.knopf([x - 14, y - 14, 28, 26], '', () => turm_daten.schalte_geist(p.name), { stufe: 3 });
      if (!aus.has(n)) {
        ctx.strokeStyle = 'rgb(90,230,120)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x - 8, y - 2);
        ctx.lineTo(x - 2, y + 5);
        ctx.lineTo(x + 9, y - 8);
        ctx.stroke();
      }
    });

    knopf(mitte - 570, 455, 270, 'Neu: Höhe', () => this.waehle(turm_daten.neuer_code()));
    knopf(mitte - 280, 455, 270, 'Neu: Zeit', () => this.waehle(turm_daten.neuer_code(true)));
    knopf(mitte + 10, 455, 270, 'Code teilen', () => this.teile(menue));
    knopf(mitte + 300, 455, 270, 'Code eingeben', () => this.tippeCode(menue));
    knopf(mitte - 340, 515, 320, 'Geist verschicken', () => this.verschicke(menue), { farben: GRUEN });
    knopf(mitte + 20, 515, 320, 'Geist laden', () => this.ladeGeist(menue), { farben: GRUEN });

    // Live-Rennen: Bereich y 575 bis 750
    fuelle(ctx, 'rgb(74,85,104)', 100, 575, v.breite - 200, 3);
    registry.turmErweiterung?.zeichnen(ctx, menue, this);
  }
}
