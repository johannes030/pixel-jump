// 2 Spieler: die Modi an einer Tastatur, online zu zweit und das
// Live-Turm-Rennen (WebRTC). Siehe ARCHITEKTUR.md.

import { szenen } from '../kern/szenen.js';
import { v } from '../kern/variabel.js';
import './texte.js';
import './partie.js';
import './gast.js';
import './rennen.js';
import './lobby.js';
import './steuer.js';
import { stream } from './stream.js';
import { lade_emotes } from './emotes.js';
import { einladung } from './reiter.js';
import { raum_sauber, RAUM_LAENGE } from './netz.js';

export async function starte() {
  lade_emotes();
  // Geteilter Link: gleich zum Beitreten
  const adresse = new URL(location.href);
  const steuer = raum_sauber(adresse.searchParams.get('steuer'));
  if (steuer.length === RAUM_LAENGE) {
    // Der Link bleibt stehen: neu laden verbindet wieder
    v.streamen = false;
    szenen.wechsle('endlos');
    szenen.oeffne('steuer', { raum: steuer });
    return;
  }
  // War "Streamen" an, gleich wieder den Raum öffnen
  stream.pruefe();
  const code = raum_sauber(adresse.searchParams.get('raum'));
  if (code.length !== RAUM_LAENGE) return;
  einladung.code = code;
  adresse.searchParams.delete('raum');
  history.replaceState(null, '', adresse);
  szenen.oeffne('menue', { reiter: 'zwei' });
}
