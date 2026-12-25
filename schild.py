import variabel
from helfer import lade_bild


class Schild:

    def __init__(self, x, y, bild_light, bild_dark):

        self.bilder = {
            "light": lade_bild(bild_light),
            "dark": lade_bild(bild_dark)
        }

        self.rect = self.bilder["light"].get_rect(
            topleft=(x, y)
        ).inflate(
            variabel.hitbox_breite,
            variabel.hitbox_hoehe
        )

        self.sichtbar = True
        self.beruehrt = False

    def zeichnen(self, screen, mode):

        if self.sichtbar:

            bild = self.bilder[mode]

            screen.blit(
                bild,
                bild.get_rect(center=self.rect.center)
            )

    def pruefe_kollision(self, spieler_rect, mode):

        if self.sichtbar and spieler_rect.colliderect(self.rect):

            if not self.beruehrt:

                self.beruehrt = True

                if mode == "light":
                    return "dark"

                return "light"

        else:
            self.beruehrt = False

        return mode

    def pruefe_schild3(self, spieler_rect):

        if self.sichtbar:

            if spieler_rect.colliderect(self.rect):
                variabel.spiel = True