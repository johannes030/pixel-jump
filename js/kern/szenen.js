// Szenen, Ereignisse und die Spielschleife (fest 60 Schritte je Sekunde).
//
// szenen.wechsle(name, daten)  alles schließen und eine Szene starten
// szenen.oeffne(name, daten)   darüber legen (Menü); die darunter steht
// szenen.schliesse()           oberste schließen

import { v } from './variabel.js';
import { szenenPlaene } from './registry.js';
import { canvas, ctx, hochkant, logisch, vollbildGeht, vollbildUmschalten, vollbildBeimStart } from './leinwand.js';
import { eingabe } from './eingabe.js';
import { klang } from './ton.js';
import { einstellungen } from './einstellungen.js';
import { pause } from './pause.js';
import { dialogOffen } from './dialog.js';
import { uhr } from './uhr.js';
import { klotz, fuelle, STEIN, WEISS } from './grafik.js';

const stapel = [];
const SCHRITT = 1000 / 60;

export const szenen = {
  get oben() { return stapel[stapel.length - 1]; },

  wechsle(name, daten) {
    while (stapel.length) stapel.pop().verlassen?.();
    pause.schliessen();
    this.oeffne(name, daten);
  },

  oeffne(name, daten) {
    const erzeuge = szenenPlaene.get(name);
    if (!erzeuge) throw new Error('Unbekannte Szene: ' + name);
    const szene = erzeuge(daten);
    szene.name = name;
    eingabe.loslassen();
    stapel.push(szene);
    szene.betreten?.(daten);
    return szene;
  },

  schliesse() {
    if (stapel.length < 2) return;
    stapel.pop().verlassen?.();
    eingabe.loslassen();
    this.oben.wieder?.();
  },

  // Die laufende Runde anhalten (wie ESC)
  pausiere() { pausieren(); },

  // Aus einer Runde ins Hauptmenü
  zumHauptmenue() {
    this.wechsle('endlos');
  }
};

// ===== Knöpfe, die über jeder Szene liegen (rechts oben) =====

function symbolKnoepfe(szene) {
  const liste = [];
  if (szene.pausierbar) {
    if (eingabe.istTouch) liste.push('pause');
  } else if (vollbildGeht() && !szene.ohneSymbole) {
    liste.push('vollbild');
  }
  return liste.map((art, i) => ({ art, kasten: [v.breite - 84 - i * 80, 14, 66, 60] }));
}

function zeichneSymbole(szene) {
  for (const { art, kasten: [x, y, w, h] } of symbolKnoepfe(szene)) {
    ctx.globalAlpha = 0.75;
    klotz(ctx, [x, y, w, h], STEIN, 4);
    ctx.globalAlpha = 1;
    if (art === 'pause') {
      fuelle(ctx, WEISS, x + 22, y + 16, 8, 28);
      fuelle(ctx, WEISS, x + 38, y + 16, 8, 28);
    } else {
      for (const [px, py, dx, dy] of [[18, 16, 1, 1], [48, 16, -1, 1], [18, 44, 1, -1], [48, 44, -1, -1]]) {
        fuelle(ctx, WEISS, x + px - (dx < 0 ? 12 : 0), y + py - (dy < 0 ? 4 : 0), 12, 4);
        fuelle(ctx, WEISS, x + px - (dx < 0 ? 4 : 0), y + py - (dy < 0 ? 12 : 0), 4, 12);
      }
    }
  }
}

function zeichneStick() {
  const s = eingabe.stick;
  if (!s) return;
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = WEISS;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(s.x0, s.y0, 60, 0, 7);
  ctx.stroke();
  ctx.fillStyle = WEISS;
  ctx.beginPath();
  ctx.arc(s.x, s.y0, 28, 0, 7);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function pausieren() {
  const szene = szenen.oben;
  if (!pause.offen && szene?.pausierbar) {
    zeichne();
    pause.oeffnen(canvas, szene, () => (szene.zurueck ? szene.zurueck() : szenen.zumHauptmenue()));
  }
}

// ===== Ereignisse =====

// Symbol, auf dem der Zeiger aufgesetzt hat
let symbol = null;

function verteile(e) {
  const szene = szenen.oben;
  if (!szene || dialogOffen()) return;

  if (e.art === 'taste') {
    // M: Vollbild und T: Ton gehen überall, außer beim Tippen
    if ((e.code === 'KeyM' || e.code === 'KeyT') && !szene.tippt) {
      if (e.wiederholung) return;
      if (e.code === 'KeyM') {
        vollbildUmschalten();
      } else {
        v.ton_an = !v.ton_an;
        einstellungen.speichern();
      }
      return;
    }
  }

  if (pause.offen) {
    pause.ereignis(e);
    return;
  }

  if (e.art === 'taste' && (e.code === 'Escape' || e.code === 'KeyP') && szene.pausierbar) {
    if (!e.wiederholung) pausieren();
    return;
  }

  if (e.art === 'zeiger_runter') {
    symbol = symbolKnoepfe(szene).find(({ kasten: [x, y, w, h] }) =>
      e.x >= x && e.x < x + w && e.y >= y && e.y < y + h) ?? null;
    if (symbol) return;
  }
  if (e.art === 'zeiger_hoch' && symbol) {
    const { art, kasten: [x, y, w, h] } = symbol;
    symbol = null;
    if (e.x >= x && e.x < x + w && e.y >= y && e.y < y + h) {
      if (art === 'pause') pausieren();
      else vollbildUmschalten();
    }
    return;
  }

  const verbraucht = szene.ereignis?.(e);

  if (!verbraucht && e.art === 'zeiger_runter' && e.zeiger !== 'mouse' && szene.steuerung) {
    eingabe.fingerRunter(e.id, e.x, e.y);
  }
}

function zeigerEreignis(art, ev) {
  const [x, y] = logisch(ev.clientX, ev.clientY);
  return { art, x, y, id: ev.pointerId, zeiger: ev.pointerType, knopf: ev.button, knoepfe: ev.buttons };
}

function verbinde() {
  addEventListener('keydown', (ev) => {
    if (dialogOffen() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.code === 'Space' || ev.code.startsWith('Arrow') || ev.code === 'Backspace' || ev.code === 'Tab') {
      ev.preventDefault();
    }
    klang.entsperren();
    eingabe.tasteRunter(ev.code);
    verteile({ art: 'taste', code: ev.code, key: ev.key, wiederholung: ev.repeat });
    if (ev.code !== 'Escape' && ev.code !== 'KeyM') vollbildBeimStart();
  });
  addEventListener('keyup', (ev) => eingabe.tasteHoch(ev.code));

  canvas.addEventListener('pointerdown', (ev) => {
    klang.entsperren();
    if (ev.pointerType !== 'mouse') eingabe.istTouch = true;
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* egal */ }
    ev.preventDefault();
    verteile(zeigerEreignis('zeiger_runter', ev));
  });
  canvas.addEventListener('pointermove', (ev) => {
    const e = zeigerEreignis('zeiger_bewegt', ev);
    if (ev.pointerType !== 'mouse') eingabe.fingerBewegt(e.id, e.x, e.y);
    verteile(e);
  });
  const hoch = (ev) => {
    klang.entsperren();
    eingabe.fingerHoch(ev.pointerId);
    verteile(zeigerEreignis(ev.type === 'pointercancel' ? 'zeiger_abbruch' : 'zeiger_hoch', ev));
    if (ev.type === 'pointerup') vollbildBeimStart();
  };
  canvas.addEventListener('pointerup', hoch);
  canvas.addEventListener('pointercancel', hoch);
  canvas.addEventListener('wheel', (ev) => {
    const [x, y] = logisch(ev.clientX, ev.clientY);
    ev.preventDefault();
    verteile({ art: 'rad', x, y, dy: ev.deltaY });
  }, { passive: false });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const weg = () => {
    eingabe.loslassen();
    if (v.entwickler && !document.hidden) return;
    if (pause.offen) pause.anhalten();
    else pausieren();
  };
  addEventListener('blur', weg);
  document.addEventListener('visibilitychange', () => { if (document.hidden) weg(); });
}

// ===== Schleife =====

export function schritt() {
  const szene = szenen.oben;
  if (hochkant) {
    if (szene.pausierbar) pausieren();
    return;
  }
  if (pause.offen) {
    pause.schritt();
    return;
  }
  uhr.weiter();
  szene.schritt?.();
  eingabe.schrittEnde();
}

export function zeichne() {
  ctx.globalAlpha = 1;
  if (pause.offen) {
    pause.zeichnen(ctx);
    return;
  }
  const szene = szenen.oben;
  szene.zeichnen(ctx);
  if (szene.steuerung) zeichneStick();
  zeichneSymbole(szene);
}

export function starteSchleife() {
  verbinde();
  let zuletzt = null, rest = 0;
  const bild = (jetzt) => {
    requestAnimationFrame(bild);
    if (zuletzt === null) zuletzt = jetzt - SCHRITT;
    let dauer = jetzt - zuletzt;
    zuletzt = jetzt;
    // Bei 60-Hz-Schirmen genau ein Schritt je Bild: kein Ruckeln durch Rundung
    if (Math.abs(dauer - SCHRITT) < 1.5) dauer = SCHRITT;
    rest = Math.min(rest + dauer, SCHRITT * 4);
    let gerechnet = false;
    while (rest >= SCHRITT - 0.01) {
      rest -= SCHRITT;
      schritt();
      gerechnet = true;
    }
    if (gerechnet) zeichne();
  };
  requestAnimationFrame(bild);
}
