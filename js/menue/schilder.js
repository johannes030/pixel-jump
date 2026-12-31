// Das spielbare Hauptmenü: Gegen ein Schild springen oder es antippen.
// Das Beenden-Schild der .exe gibt es im Browser nicht.

import { v } from '../kern/variabel.js';
import { t } from '../kern/sprache.js';
import { registriereMenueSchicht } from '../kern/registry.js';
import { szenen } from '../kern/szenen.js';
import { eingabe } from '../kern/eingabe.js';
import { textZeichnen, umrissText, schreiben, GOLD, WEISS } from '../kern/grafik.js';
import { Schild } from '../spiel/schild.js';
import { spielwahl } from '../spiel/spielwahl.js';
import { rahmen, drin } from './gemeinsam.js';

let schilder = [];
let unterZeiger = null;
let gedrueckt = null;

function starte(szene) {
  if (spielwahl.modus === 'endlos') szene.starte();
  else if (!spielwahl.starte()) szenen.oeffne('menue', { reiter: 'spielen' });
}

const bei = (e) => schilder.find((s) => {
  const r = s.schild.rect;
  // Etwas großzügiger als die Hitbox: das ganze gemalte Schild
  return drin([r.x - 20, r.y - 20, r.w + 40, r.h + 60], e.x, e.y);
}) ?? null;

registriereMenueSchicht({
  neustart() {
    schilder = [
      { schild: new Schild(v.start_x, v.start_y, v.start_bild), name: 'Start', tun: starte },
      { schild: new Schild(v.menue_x, v.menue_y, v.menue_bild, 'Menü'), name: 'Menü', tun: () => szenen.oeffne('menue') },
      { schild: new Schild(v.inventar_x, v.inventar_y, v.inventar_bild, 'Skins'), name: 'Skins', tun: () => szenen.oeffne('inventar') },
      { schild: new Schild(v.einstellungen_x, v.einstellungen_y, v.einstellungen_bild, 'Einstellungen'), name: 'Einstellungen', tun: () => szenen.oeffne('einstellungen') }
    ];
    unterZeiger = gedrueckt = null;
  },

  wieder() { gedrueckt = unterZeiger = null; },

  schritt(szene) {
    for (const s of schilder) {
      if (s.schild.neuBeruehrt(szene.spieler.rect)) {
        s.tun(szene);
        return;
      }
    }
  },

  ereignis(e, szene) {
    if (e.art === 'zeiger_bewegt') {
      if (e.zeiger === 'mouse') unterZeiger = bei(e);
      return false;
    }
    if (e.art === 'zeiger_runter') {
      const s = e.knopf === 0 ? bei(e) : null;
      gedrueckt = s ? { s, id: e.id } : null;
      return !!s;
    }
    if ((e.art === 'zeiger_hoch' || e.art === 'zeiger_abbruch') && gedrueckt?.id === e.id) {
      const { s } = gedrueckt;
      gedrueckt = null;
      if (e.art === 'zeiger_hoch' && bei(e) === s) s.tun(szene);
      return true;
    }
    return false;
  },

  zeichnen(ctx) {
    for (const s of schilder) {
      s.schild.zeichnen(ctx);
      const r = s.schild.rect;
      if (unterZeiger === s) rahmen(ctx, WEISS, [r.x - 16, r.y - 16, r.w + 32, r.h + 32]);
    }
    const springen = { space: 'SPACE', w: 'W', hoch: 'Pfeil hoch' }[v.taste_springen];
    const laufen = v.tasten_laufen === 'ad' ? 'A & D' : t('den Pfeiltasten');
    const zweite = eingabe.istTouch
      ? t(v.touch_getauscht ? 'Laufen: rechts ziehen   Springen: links tippen'
        : 'Laufen: links ziehen   Springen: rechts tippen')
      : t('Laufen: {}   Springen: {}', laufen, t(springen));
    textZeichnen(ctx, t('Hallo, schön dass du da bist!\nSpring gegen Start und los geht\'s') + '\n' + zweite,
      v.groesse_ebene1, v.farbe_ebene1, v.text_x, v.text_y);

    const start = schilder[0].schild.rect;
    const x = start.center[0];
    if (spielwahl.modus === 'turm') schreiben(ctx, spielwahl.turmCode, 16, GOLD, { midtop: [x, start.bottom + 28] });
    const level = spielwahl.modus === 'level' ? spielwahl.level() : null;
    if (level) schreiben(ctx, t(level.name).slice(0, 16), 16, GOLD, { midtop: [x, start.bottom + 28] });
    umrissText(ctx, eingabe.istTouch ? 'Schilder kann man auch antippen.' : 'T: Ton   M: Vollbild   Schilder kann man auch anklicken.',
      16, WEISS, v.breite / 2, v.hoehe - 30);
  }
});
