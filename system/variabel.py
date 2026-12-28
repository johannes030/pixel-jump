# Alle Einstellungen des Spiels an einem Ort.
# Außerdem stehen hier die Zustände spiel, game_over und laeuft.

# ===== Fenster und Spiel =====

# Fenstergröße in Pixeln und Bilder pro Sekunde
breite, hoehe = 1500, 800
fps = 60

# Zustände, die sich im Spiel ändern
mode = "light"

# Sprache: "en" = Englisch (Standard), "de" = Deutsch
sprache = "en"
skin = "Spieler1.png"
spiel = False
game_over = False
# Entwicklermodus (Codes ENT_ON und ENT_OFF), wird nie gespeichert
entwickler = False
laeuft = True

# Größe von Figur und Schildern
bild_breite = bild_hoehe = 200

# Lauftempo, Sprungstärke (negativ = nach oben) und Schwerkraft
bewegung = 5
sprungkraft = -14
sprungmultiplikator = 0.7

# Hitbox der Schilder: um so viel kleiner als das Bild
hitbox_breite, hitbox_hoehe = -80, -80

# Spieler: 200 - 116 = 84 Pixel, so breit wie die Figur
spieler_hitbox_breite = -116

# ===== Boden und Kamera =====

# Boden und die Höhe, ab der die Kamera mitgeht
boden_x, boden_y, boden_hoehe = 0, 674, 200
kamera_hoehe = 350

# ===== Himmel und Welt =====

# (Höhe in Metern, Farbe): dazwischen wird weich überblendet.
# Ab 150 m ist es am schwersten, dort beginnt das Weltall.
himmel_tag = [
    (0, (135, 206, 250)),
    (40, (90, 160, 235)),
    (80, (55, 90, 175)),
    (120, (20, 28, 75)),
    (160, (0, 0, 0))
]
# Dasselbe für das dunkle Design: es beginnt schon am Abend
himmel_nacht = [
    (0, (60, 80, 140)),
    (50, (30, 40, 95)),
    (110, (8, 10, 40)),
    (160, (0, 0, 0))
]

schmetterlinge_anzahl = 7
# Wolken (ohne die Datei gibt es keine): (x, y, Breite, Tempo je Bild)
# y liegt so, dass im Menü keine hinter dem weißen Text zieht
wolke_bild = "Wolke.png"
wolken = [
    (80, 25, 190, 0.35), (620, 55, 130, 0.2), (1150, 15, 230, 0.28),
    (350, 490, 150, 0.22), (980, 520, 120, 0.3)
]
# (von, bis) in Metern: nur dort starten neue
voegel_hoehe = (8, 70)
flugzeug_hoehe = (50, 125)
# Sterne werden ab hier sichtbar und sind ab sterne_voll ganz hell
sterne_ab = 100
sterne_voll = 150
mond_ab = 140

# ===== Schilder =====

start_x, start_y = 50, 300
start_bild = "Schild3.png"

close_x, close_y = 1250, 300
close_bild = "Schild4.png"

# Knopf für die Einstellungen
einstellungen_x, einstellungen_y = 950, 300
einstellungen_bild = "Schild5.png"

# Knopf für das Menü (ohne Schild8.png ein Platzhalter)
menue_x, menue_y = 350, 300
menue_bild = "Schild8.png"

# Lava im Minigame; ohne die Datei wird sie gemalt
lava_bild = "Lava.png"
# Bombe im Minigame; ohne die Datei wird sie gemalt
bombe_bild = "Bombe.png"
# Seifenblase in der Lava-Flucht; ohne die Datei wird sie gemalt
blase_bild = "Blase.png"
# Items im Wettrennen; fehlt eine Datei, wird das Item gemalt
item_bilder = {
    "frost": "Item_Eis.png",
    "tausch": "Item_Verdreht.png",
    "sprung": "Item_Sprung.png"
}

# Knopf für das Inventar
inventar_x, inventar_y = 650, 300
inventar_bild = "Schild7.png"

# Ton (auch im Einstellungsmenü änderbar)
musik_lautstaerke = 60
effekt_lautstaerke = 100
ton_an = True

# Ganzer Bildschirm (Einstellungen oder Taste M)
vollbild = False

# ===== Texte und Schrift =====

schrift_ebene1 = "PressStart2P-Regular.ttf"
schrift_gameover = "PressStart2P-Regular.ttf"
schrift_neustart = "PressStart2P-Regular.ttf"
schrift_hud = "PressStart2P-Regular.ttf"


# ===== Tastenbelegung (in den Einstellungen umschaltbar) =====

# "ad" = A und D, "pfeile" = Pfeil links und rechts
tasten_laufen = "ad"
# "space" = Leertaste, "w" = W, "hoch" = Pfeil hoch
taste_springen = "space"

text_gameover = "GAME OVER"
text_neustart = "Drücke E für einen Neustart"

groesse_ebene1 = 25
groesse_gameover = 60
groesse_neustart = 25
groesse_hud = 20

farbe_ebene1 = (255, 255, 255)
farbe_neustart = (255, 255, 255)
farbe_hud = (255, 255, 255)
farbe_gameover = (255, 25, 30)

text_x = breite // 2
text_y = 150
zeilenabstand = 10

# ===== Anzeige oben links =====

hud_x = 25
hud_y = 25
hud_abstand = 10

# ===== Plattformen =====

plattform_min_breite = 100
plattform_max_breite = 250

# Breite bei maximaler Schwierigkeit
plattform_min_breite_schwer = 80
plattform_max_breite_schwer = 120

plattform_min_hoehe = 100
plattform_max_hoehe = 125

plattform_seitenabstand = 140
plattform_dicke = 27

plattform_start_x = 500
plattform_start_y = 550

# ===== Punktesystem =====

pixel_pro_meter = 100

# Punkte für Höhe, neue Plattform und Meilenstein
punkte_pro_meter = 1
punkte_pro_plattform = 20
punkte_pro_meilenstein = 200


# ===== Challenges =====

# Bonus beim Ziel plus Punkte je übrige Sekunde
challenge_bonus = 200
challenge_punkte_pro_sekunde = 10

# Erster Startblock ab dieser Höhe (in Metern)
challenge_ab = 20

# Zufälliger Abstand vom Ziel bis zum nächsten Start
challenge_pause = 30
challenge_pause_max = 70


# ===== Wind =====

# Ab dieser Höhe (Meter), Zeiten in Bildern (60 = 1 Sekunde)
wind_ab = 30
wind_pause = (360, 720)
wind_warnung = 90
wind_dauer = 180
# Schub in Pixeln pro Bild, wirkt nur in der Luft
wind_staerke = 2.0

# ===== Schneesturm =====

# Ab schnee_ab schneit es alle schnee_periode Meter
# für schnee_laenge Meter
schnee_ab = 60
schnee_laenge = 40
schnee_periode = 150
# Anteil rutschiger Plattformen im Schneesturm
eis_anteil = 0.5
# Wie schnell man auf Eis lenkt und bremst (1 = wie normal)
eis_griff = 0.04
# So stark zieht es einen auf Eis weg (Pixel pro Bild, je Bild).
# eis_schub / eis_griff = Rutschtempo, muss kleiner als bewegung sein,
# damit man noch gegenlenken kann
eis_schub = 0.16
textur_eis = "Plattform_Eis.png"

# ===== Ballon =====

ballon_bild = "Heißluftballon.png"
# So groß, dass die Figur in den Korb passt
ballon_hoehe = 440
# Wo im Bild der Korb beginnt (0 = oben, 1 = unten)
ballon_korb_ab = 0.855
# So schnell steigt der leere Ballon wieder weg
ballon_abflug = 4
ballon_ab = 40
# Meter bis zum nächsten Ballon
ballon_pause = (50, 100)
ballon_tempo = 3
# Tempo beim Mitfliegen und höchste Flugweite in Pixeln
ballon_zug = 9
ballon_weite = 900

# ===== Schwierigkeit =====

# Die nächsten drei Werte werden zurzeit nicht benutzt
bewegung_ab = 25
stacheln_ab = 40
fallend_ab = 60

# Sekunden, bis eine betretene Plattform fällt
fall_verzoegerung = 0.1
# Wie schnell sie dann immer schneller fällt
fall_beschleunigung = 900

# Tempo beweglicher Plattformen und Zuwachs je 100 m
bewegung_geschwindigkeit = 1.2
bewegung_zuwachs = 0.8

# So viel schneller sind sie bei maximaler Schwierigkeit
bewegung_zuwachs_schwer = 1.8

# So weit bewegen sich Plattformen nach links und rechts
bewegung_weite = 80

# Zurzeit unbenutzt
fallend_wahrscheinlichkeit = 0.55

# Ab dieser Höhe (in Metern) fast nur noch fallende und
# bewegliche Plattformen, außer an Meilensteinen
schwierigkeit_max_ab = 150

# Anteil normaler Grasplattformen ab dieser Höhe (0.1 = 10 %)
gras_anteil_max = 0.1

# Maximale Schwierigkeit
# Die nächsten zwei Werte werden zurzeit nicht benutzt
fallend_max_wahrscheinlichkeit = 0.7
stachel_max_wahrscheinlichkeit = 0.4

# Anteile der Plattformarten ganz unten und kurz vor der
# maximalen Schwierigkeit. Der Rest ist jeweils Gras.
anteile_leicht = {"beweglich": 0.14, "stacheln": 0.07, "fallend": 0.07}
anteile_schwer = {"beweglich": 0.30, "stacheln": 0.27, "fallend": 0.28}

# Verzweigungen
# Wie oft und wie lange es mehrere Wege gibt
verzweigung_wahrscheinlichkeit = 0.55
verzweigung_min_stufen = 2
verzweigung_max_stufen = 5

# Mindestabstand zwischen Plattformen
plattform_sicherheitsabstand = 25

# Maximale Sprungabstände
# Grenzen, damit jeder Sprung schaffbar bleibt
sprung_max_horizontal = 125
sprung_max_vertikal = 125
# So viel der Sprungweite nutzt die Erzeugung höchstens
sprung_anteil = 0.65

# ===== Meilensteine =====

meilensteine = [100, 250, 500, 1000]

# Danach alle 500 Meter ein Meilenstein


# ===== PNG-Dateien =====

textur_start = "Plattform_Start.png"
textur_ziel = "Plattform_Ziel.png"
textur_stein = "Plattform_Stein.png"
textur_gras = "Plattform_Gras.png"
textur_stacheln = "Plattform_Stacheln.png"
textur_fallend = "Plattform_Fallend.png"
textur_beweglich = "Plattform_Beweglich.png"

bild_fahne = "Fahne.png"
bild_statue = "Statue.png"