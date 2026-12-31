// Die Leinwand: logisch immer 1500x800, auf jede Größe gestreckt.

import { v } from './variabel.js';
import { t } from './sprache.js';

export let canvas = null;
export let ctx = null;
// Handy hochkant: dann steht das Spiel
export let hochkant = false;

export function starteLeinwand() {
  canvas = document.getElementById('spiel');
  canvas.width = v.breite;
  canvas.height = v.hoehe;
  ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  addEventListener('resize', passeAn);
  addEventListener('orientationchange', passeAn);
  window.visualViewport?.addEventListener('resize', passeAn);
  document.addEventListener('fullscreenchange', () => {
    v.vollbild = !!document.fullscreenElement;
    passeAn();
  });
  passeAn();
}

export function passeAn() {
  const sicht = window.visualViewport;
  const b = sicht ? sicht.width : innerWidth;
  const h = sicht ? sicht.height : innerHeight;
  const faktor = Math.min(b / v.breite, h / v.hoehe);
  canvas.style.width = `${Math.floor(v.breite * faktor)}px`;
  canvas.style.height = `${Math.floor(v.hoehe * faktor)}px`;
  hochkant = h > b && matchMedia('(pointer: coarse)').matches;
  const hinweis = document.getElementById('drehen');
  hinweis.hidden = !hochkant;
  hinweis.querySelector('p').textContent = t('Bitte drehe dein Handy quer.');
}

// Fensterkoordinaten -> logische Koordinaten
export function logisch(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return [
    (clientX - r.left) * v.breite / r.width,
    (clientY - r.top) * v.hoehe / r.height
  ];
}

export const vollbildGeht = () => !!document.documentElement.requestFullscreen;

// Beim ersten Tippen, Klicken oder Tastendruck ins Vollbild (von allein darf
// eine Seite das nicht). Nur einmal: wer es verlässt, bleibt draußen.
let gestartet = false;
export function vollbildBeimStart() {
  if (gestartet) return;
  gestartet = true;
  if (vollbildGeht() && !document.fullscreenElement) vollbildUmschalten();
}

// Muss direkt aus einem Klick oder Tastendruck kommen
export function vollbildUmschalten() {
  if (!vollbildGeht()) return;
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else {
    document.documentElement.requestFullscreen()
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => {});
  }
}
