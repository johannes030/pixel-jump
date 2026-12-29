# Kleine Hilfsfunktionen, die mehrere Dateien benutzen.

import pygame
import variabel as v
from orte import finde
from sprache import t

# Voller Pfad zu einer Datei (siehe orte.py)
def pfad(datei):

    return finde(datei)


# Bild laden und auf die Standardgröße bringen
def lade_bild(datei):

    bild = pygame.image.load(
        pfad(datei)
    ).convert_alpha()

    return pygame.transform.scale(
        bild,
        (v.bild_breite, v.bild_hoehe)
    )


# Wählbare Tasten: Einstellwert -> (Name, Tasten)
LAUF_TASTEN = {
    "ad": ("A / D", (pygame.K_a, pygame.K_d)),
    "pfeile": ("Pfeile", (pygame.K_LEFT, pygame.K_RIGHT))
}

SPRUNG_TASTEN = {
    "space": ("SPACE", pygame.K_SPACE),
    "w": ("W", pygame.K_w),
    "hoch": ("Pfeil hoch", pygame.K_UP)
}


# Erklärung im Menü, passend zur Tastenbelegung
def anleitung():

    springen = SPRUNG_TASTEN[v.taste_springen][0]

    if v.tasten_laufen == "ad":
        laufen = "A & D"
    else:
        laufen = t("den Pfeiltasten")

    return t(
        "Hallo, schön dass du da bist!\nSpring gegen Start und los geht's\n"
        "Laufen: {}   Springen: {}"
    ).format(laufen, t(springen))


# Text mittig zeichnen; "\n" beginnt eine neue Zeile
def text_zeichnen(screen, text, schrift, farbe, x, y):

    for zeile in t(text).split("\n"):

        bild = schrift.render(zeile, True, farbe)

        screen.blit(
            bild,
            bild.get_rect(midtop=(x, y))
        )

        y += schrift.get_linesize() + v.zeilenabstand


# Erzeugt alles neu für eine frische Runde (Start und Taste E)
def neustart():

    # Import erst hier, sonst würden sich die Dateien
    # gegenseitig importieren
    from spieler import Spieler
    from schild import Schild
    from plattform import PlattformManager

    v.spiel = False
    v.game_over = False

    # Die Reihenfolge muss zum Entpacken in main.py passen
    return (
        Spieler(v.skin, v.breite),

        Schild(
            v.start_x,
            v.start_y,
            v.start_bild
        ),

        Schild(
            v.close_x,
            v.close_y,
            v.close_bild
        ),

        PlattformManager(),
        0
    )