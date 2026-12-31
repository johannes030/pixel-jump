// Was das Start-Schild startet: Endlos (Standard), ein Level oder das
// Turm-Duell. Die Wahl wird nicht gespeichert.

import { szenen } from '../kern/szenen.js';
import * as level_daten from './level_daten.js';
import * as turm_daten from './turm_daten.js';

let code = null;

export const spielwahl = {
  modus: 'endlos',      // 'endlos' | 'level' | 'turm'
  levelId: null,

  get turmCode() { return (code ??= turm_daten.letzter_code()); },
  set turmCode(neu) { code = neu; },

  // Für den Reiter "Code": TURM1234/ZEIT1234 wählt einen Turm
  waehleTurm(neu) {
    this.modus = 'turm';
    this.turmCode = turm_daten.code_sauber(neu);
  },

  level() {
    const level = this.levelId ? level_daten.finde(this.levelId) : null;
    return level_daten.spielbar(level) ? level : null;
  },

  // Level oder Turm starten. false, wenn das Level nicht (mehr) geht.
  // Endlos startet die Szene 'endlos' selbst (starte() dort)
  starte() {
    if (this.modus === 'turm') {
      szenen.wechsle('turm', { code: this.turmCode });
    } else if (this.modus === 'level') {
      if (!this.level()) return false;
      szenen.wechsle('level', { id: this.levelId });
    } else {
      szenen.wechsle('endlos');
      szenen.oben.starte();
    }
    return true;
  }
};
