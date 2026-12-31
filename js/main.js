// Start: laden, Module anmelden, Schleife starten.

import { starteLeinwand, ctx, passeAn } from './kern/leinwand.js';
import { ladeAlles } from './kern/assets.js';
import { ladeEigene } from './kern/skins.js';
import { einstellungen } from './kern/einstellungen.js';
import { klang } from './kern/ton.js';
import { szenen, starteSchleife } from './kern/szenen.js';
import './kern/reitermenue.js';
import { starteSpielerdaten } from './spiel/spielerdaten.js';
import { ladeEingebaute } from './spiel/level_daten.js';
import './spiel/endlos.js';
import './spiel/level_lauf.js';
import './spiel/turm_lauf.js';

// Reihenfolge wichtig: Späteres darf Früheres überschreiben
const MODULE = ['./menue/index.js', './zwei/index.js'];

function balken(anteil) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1500, 800);
  ctx.fillStyle = '#4a5568';
  ctx.fillRect(450, 390, 600, 20);
  ctx.fillStyle = '#ffd700';
  ctx.fillRect(450, 390, 600 * anteil, 20);
}

async function start() {
  starteLeinwand();
  einstellungen.laden();
  passeAn();
  await ladeAlles(balken);
  await Promise.all([ladeEigene(), ladeEingebaute()]);
  starteSpielerdaten();
  klang.vorbereiten();

  const geladen = [];
  for (const pfad of MODULE) {
    // Ein Fehler in einem Modul darf das Spiel nicht mitreißen
    try { geladen.push(await import(pfad)); } catch (fehler) { console.error(pfad, fehler); }
  }

  szenen.wechsle('endlos');
  for (const modul of geladen) {
    try { await modul.starte?.(); } catch (fehler) { console.error(fehler); }
  }
  starteSchleife();
  document.body.dataset.bereit = '1';
}

start().catch((fehler) => {
  console.error(fehler);
  document.body.insertAdjacentText('afterbegin', 'Fehler beim Start: ' + fehler.message);
});
