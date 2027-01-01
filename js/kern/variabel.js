// Alle Einstellwerte an einem Ort (aus variabel.py übernommen).
// Immer "v.name" lesen, nie einzelne Werte herauskopieren: Einstellungen
// und Entwicklermodus ändern sie zur Laufzeit.

export const v = {
  // Logische Fenstergröße und Schritte pro Sekunde
  breite: 1500, hoehe: 800, fps: 60,

  mode: 'light',
  sprache: 'en',
  skin: 'Spieler1.png',
  // Entwicklermodus (Codes ENT_ON und ENT_OFF), wird nie gespeichert
  entwickler: false,

  bild_breite: 200, bild_hoehe: 200,

  // So viele Emotes nimmt man mit ins Spiel (Auswahl im Inventar)
  emote_anzahl: 5,

  // Bröckelboden: true = auch TNT-Plattformen, false = ohne
  broeckel_tnt: false,
  // true = das erste Tutorial führt auch durch Menü, Inventar und Einstellungen
  tutorial_menues: false,

  bewegung: 5, sprungkraft: -14, sprungmultiplikator: 0.7,

  hitbox_breite: -80, hitbox_hoehe: -80,
  spieler_hitbox_breite: -116,

  boden_x: 0, boden_y: 674, boden_hoehe: 200,
  kamera_hoehe: 350,

  himmel_tag: [
    [0, [135, 206, 250]], [40, [90, 160, 235]], [80, [55, 90, 175]],
    [120, [20, 28, 75]], [160, [0, 0, 0]]
  ],
  himmel_nacht: [
    [0, [60, 80, 140]], [50, [30, 40, 95]], [110, [8, 10, 40]],
    [160, [0, 0, 0]]
  ],

  schmetterlinge_anzahl: 7,
  wolke_bild: 'Wolke.png',
  wolken: [
    [80, 25, 190, 0.35], [620, 55, 130, 0.2], [1150, 15, 230, 0.28],
    [350, 490, 150, 0.22], [980, 520, 120, 0.3]
  ],
  voegel_hoehe: [8, 70], flugzeug_hoehe: [50, 125],
  sterne_ab: 100, sterne_voll: 150, mond_ab: 140,

  // Schilder im Menü
  // Vier Schilder mittig (das Beenden-Schild gibt es im Browser nicht)
  start_x: 200, start_y: 300, start_bild: 'Schild3.png',
  close_x: 1250, close_y: 300, close_bild: 'Schild4.png',
  einstellungen_x: 1100, einstellungen_y: 300, einstellungen_bild: 'Schild5.png',
  menue_x: 500, menue_y: 300, menue_bild: 'Schild8.png',
  inventar_x: 800, inventar_y: 300, inventar_bild: 'Schild7.png',

  lava_bild: 'Lava.png', bombe_bild: 'Bombe.png', blase_bild: 'Blase.png',
  item_bilder: {
    frost: 'Item_Eis.png', tausch: 'Item_Verdreht.png', sprung: 'Item_Sprung.png',
    faust: 'Boxhandschuh.png'
  },

  // Ton
  musik_lautstaerke: 60, effekt_lautstaerke: 100, ton_an: true,
  vollbild: false,

  // Tastatur: "ad" oder "pfeile"; Springen "space", "w" oder "hoch"
  tasten_laufen: 'ad', taste_springen: 'space',
  // Handy: false = links wischen zum Laufen, rechts tippen zum Springen
  touch_getauscht: false,
  // Dieses Gerät zeigt 2-Spieler-Spiele, Handys steuern (zwei/stream.js)
  streamen: false,

  text_gameover: 'GAME OVER',
  text_neustart: 'Drücke E für einen Neustart',
  groesse_ebene1: 25, groesse_gameover: 60, groesse_neustart: 25, groesse_hud: 20,
  farbe_ebene1: '#ffffff', farbe_neustart: '#ffffff', farbe_hud: '#ffffff',
  farbe_gameover: 'rgb(255,25,30)',
  text_x: 750, text_y: 150, zeilenabstand: 10,
  hud_x: 25, hud_y: 25, hud_abstand: 10,

  // Plattformen
  plattform_min_breite: 100, plattform_max_breite: 250,
  plattform_min_breite_schwer: 80, plattform_max_breite_schwer: 120,
  plattform_min_hoehe: 100, plattform_max_hoehe: 125,
  plattform_seitenabstand: 140, plattform_dicke: 27,
  plattform_start_x: 500, plattform_start_y: 550,

  // Punkte
  pixel_pro_meter: 100,
  punkte_pro_meter: 1, punkte_pro_plattform: 20, punkte_pro_meilenstein: 200,

  // Challenges
  challenge_bonus: 200, challenge_punkte_pro_sekunde: 10,
  challenge_ab: 20, challenge_pause: 30, challenge_pause_max: 70,

  // Wind (Zeiten in Bildern)
  wind_ab: 30, wind_pause: [360, 720], wind_warnung: 90, wind_dauer: 180,
  wind_staerke: 2.0,

  // Schneesturm
  schnee_ab: 60, schnee_laenge: 40, schnee_periode: 150,
  eis_anteil: 0.5, eis_griff: 0.04, eis_schub: 0.16,
  textur_eis: 'Plattform_Eis.png',

  // Ballon
  ballon_bild: 'Heißluftballon.png', ballon_hoehe: 440, ballon_korb_ab: 0.855,
  ballon_abflug: 4, ballon_ab: 40, ballon_pause: [50, 100], ballon_tempo: 3,
  ballon_zug: 9, ballon_weite: 900,

  // Schwierigkeit
  bewegung_ab: 25,
  fall_verzoegerung: 0.1, fall_beschleunigung: 900,
  bewegung_geschwindigkeit: 1.2, bewegung_zuwachs: 0.8,
  bewegung_zuwachs_schwer: 1.8, bewegung_weite: 80,
  // Endlos und 2 Spieler: weiterer Fahrweg; Rand für die Daumen am Handy
  weite_zufall: 220, rand_finger: 260,
  schwierigkeit_max_ab: 150, gras_anteil_max: 0.1,
  anteile_leicht: { beweglich: 0.14, stacheln: 0.07, fallend: 0.07 },
  anteile_schwer: { beweglich: 0.30, stacheln: 0.27, fallend: 0.28 },
  verzweigung_wahrscheinlichkeit: 0.55,
  verzweigung_min_stufen: 2, verzweigung_max_stufen: 5,
  plattform_sicherheitsabstand: 25,
  sprung_max_horizontal: 125, sprung_max_vertikal: 125, sprung_anteil: 0.65,

  meilensteine: [100, 250, 500, 1000],

  textur_start: 'Plattform_Start.png', textur_ziel: 'Plattform_Ziel.png',
  textur_stein: 'Plattform_Stein.png', textur_gras: 'Plattform_Gras.png',
  textur_stacheln: 'Plattform_Stacheln.png',
  textur_fallend: 'Plattform_Fallend.png',
  textur_beweglich: 'Plattform_Beweglich.png',
  bild_fahne: 'Fahne.png'
};

// Die Werte vor jeder Änderung (für "Zurücksetzen" und ENT_OFF)
export const STANDARD = structuredClone(v);
