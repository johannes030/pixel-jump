import os
import pygame
import variabel as v

ordner = os.path.dirname(os.path.abspath(__file__))


def pfad(datei):

    return os.path.join(ordner, datei)


def lade_bild(datei):

    bild = pygame.image.load(
        pfad(datei)
    ).convert_alpha()

    return pygame.transform.scale(
        bild,
        (v.bild_breite, v.bild_hoehe)
    )


def text_zeichnen(screen, text, schrift, farbe, x, y):

    for zeile in text.split("\n"):

        bild = schrift.render(zeile, True, farbe)

        screen.blit(
            bild,
            bild.get_rect(midtop=(x, y))
        )

        y += schrift.get_linesize() + v.zeilenabstand


def neustart():

    from spieler import Spieler
    from schild import Schild
    from plattform import PlattformManager

    v.spiel = False
    v.game_over = False

    return (
        Spieler("Spieler1.png", v.breite),

        Schild(
            v.schild_x,
            v.schild_y,
            "Schild1.png",
            "Schild2.png"
        ),

        Schild(
            v.start_x,
            v.start_y,
            v.start_bild,
            v.start_bild
        ),

        Schild(
            v.close_x,
            v.close_y,
            v.close_bild,
            v.close_bild
        ),

        PlattformManager(),
        0,
        v.mode
    )