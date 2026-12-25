# ===== Fenster und Spiel =====

breite, hoehe = 1500, 800
fps = 60

mode = "light"
spiel = False
game_over = False
laeuft = True

bild_breite = bild_hoehe = 200

bewegung = 5
sprungkraft = -14
sprungmultiplikator = 0.7

hitbox_breite, hitbox_hoehe = -80, -80

# Spieler: 200 - 116 = 84 Pixel, so breit wie die Figur
spieler_hitbox_breite = -116

# ===== Boden und Kamera =====

boden_x, boden_y, boden_hoehe = 0, 674, 200
kamera_hoehe = 350

himmel_farbe_hell = (10, 20, 60)
himmel_farbe_dunkel = (99, 184, 255)

boden_farbe_hell = (117, 117, 117)
boden_farbe_dunkel = (255, 255, 255)

# ===== Schilder =====

schild_x, schild_y = 300, 300

start_x, start_y = 800, 300
start_bild = "Schild3.png"

close_x, close_y = 50, 300
close_bild = "Schild4.png"

# ===== Texte und Schrift =====

schrift_ebene1 = "PressStart2P-Regular.ttf"
schrift_gameover = "PressStart2P-Regular.ttf"
schrift_neustart = "PressStart2P-Regular.ttf"
schrift_hud = "PressStart2P-Regular.ttf"

text_ebene1 = (
    "Du bist im Menü\n"
    "Mit SPACE springst du\n"
    "Mit A & D läufst du"
)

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

punkte_pro_meter = 1
punkte_pro_plattform = 20
punkte_pro_meilenstein = 200


# ===== Challenges =====

challenge_bonus = 200
challenge_punkte_pro_sekunde = 10

challenge_zeit_start = 60.0
challenge_zeit_min = 30.0
challenge_zeit_abzug = 0.5

checkpoint_abstand = 50

# Erstes Challenge-Event
challenge_ab = 100

# Mindestpause zwischen zwei Events in Metern
challenge_pause = 50

# Wahrscheinlichkeit für ein Event
challenge_wahrscheinlichkeit = 0.65


# ===== Schwierigkeit =====

bewegung_ab = 25
stacheln_ab = 40
fallend_ab = 60

fall_verzoegerung = 0.1

bewegung_geschwindigkeit = 1.2
bewegung_zuwachs = 0.8

# So viel schneller sind sie bei maximaler Schwierigkeit
bewegung_zuwachs_schwer = 1.8

# So weit bewegen sich Plattformen nach links und rechts
bewegung_weite = 40

fallend_wahrscheinlichkeit = 0.55

# Ab dieser Höhe (in Metern) fast nur noch fallende und
# bewegliche Plattformen, außer an Meilensteinen
schwierigkeit_max_ab = 75

# Anteil normaler Grasplattformen ab dieser Höhe (0.1 = 10 %)
gras_anteil_max = 0.1

# Maximale Schwierigkeit
fallend_max_wahrscheinlichkeit = 0.7
stachel_max_wahrscheinlichkeit = 0.4

# Verzweigungen
verzweigung_wahrscheinlichkeit = 0.55
verzweigung_min_stufen = 2
verzweigung_max_stufen = 5

# Mindestabstand zwischen Plattformen
plattform_sicherheitsabstand = 25

# Maximale Sprungabstände
sprung_max_horizontal = 125
sprung_max_vertikal = 125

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