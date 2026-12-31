// 2 Spieler: die Modi an einer Tastatur, online zu zweit und das
// Live-Turm-Rennen (WebRTC). Siehe ARCHITEKTUR.md.

import { szenen } from '../kern/szenen.js';
import './texte.js';
import './partie.js';
import './gast.js';
import './rennen.js';
import { einladung } from './reiter.js';
import { raum_sauber, RAUM_LAENGE } from './netz.js';

export async function starte() {
  // Geteilter Link: gleich zum Beitreten
  const adresse = new URL(location.href);
  const code = raum_sauber(adresse.searchParams.get('raum'));
  if (code.length !== RAUM_LAENGE) return;
  einladung.code = code;
  adresse.searchParams.delete('raum');
  history.replaceState(null, '', adresse);
  szenen.oeffne('menue', { reiter: 'zwei' });
}
