# Die Schilder im Menü: Start, Beenden, Einstellungen, Menü und Skins.

import pygame
import variabel
from helfer import lade_bild, pfad
from sprache import t


# Ein Schild wird durch Berühren mit der Figur ausgelöst
class Schild:

    def __init__(self, x, y, bild, text=""):

        # Ohne Bild wird ein Platzhalter mit Text gezeichnet
        self.bild = None if bild is None else lade_bild(bild)
        self.text = text

        self.rect = pygame.Rect(
            x, y, variabel.bild_breite, variabel.bild_hoehe
        ).inflate(
            variabel.hitbox_breite,
            variabel.hitbox_hoehe
        )

        self.sichtbar = True
        # Verhindert mehrfaches Auslösen bei einer Berührung
        self.beruehrt = False

    # Zeichnet das Schild, solange es sichtbar ist
    def zeichnen(self, screen):

        if self.sichtbar and self.bild is None:

            flaeche = pygame.Rect(0, 0, 140, 140)
            flaeche.center = self.rect.center

            pygame.draw.rect(screen, (90, 90, 110), flaeche)
            pygame.draw.rect(screen, (255, 255, 255), flaeche, 4)

            schrift = pygame.font.Font(pfad(variabel.schrift_hud), 20)
            bild = schrift.render(t(self.text), True, (255, 255, 255))
            screen.blit(bild, bild.get_rect(center=flaeche.center))

        elif self.sichtbar:

            screen.blit(
                self.bild,
                self.bild.get_rect(center=self.rect.center)
            )

    # Start-Schild: beginnt das Spiel
    def pruefe_schild3(self, spieler_rect):

        if self.sichtbar:

            if spieler_rect.colliderect(self.rect):
                variabel.spiel = True