# Vollbild: Das Spiel bleibt intern 1500 x 800 groß und wird nur auf den
# ganzen Bildschirm vergrößert (pygame.SCALED). Die Maus passt trotzdem.

import pygame

# Ist das Fenster gerade im Vollbild?
_an = False


def setze(an):

    global _an

    if an == _an:
        return

    try:
        pygame.display.toggle_fullscreen()
    except pygame.error as fehler:
        print("Vollbild ging nicht:", fehler)

    # Auch nach einem Fehler merken, sonst käme er in jedem Bild
    _an = an
