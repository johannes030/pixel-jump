import pygame
import variabel as v

from helfer import pfad


class Anzeige:

    def __init__(self):

        self.schrift = pygame.font.Font(
            pfad(v.schrift_hud),
            v.groesse_hud
        )

        self.zuruecksetzen()

    def zuruecksetzen(self):

        self.hoehe_max = 0

        self.plattform_punkte = 0
        self.meilenstein_punkte = 0
        self.challenge_punkte = 0

        self.zeit = 0
        self.startzeit = 0
        self.laeuft = False

    @property
    def meter(self):

        return int(
            self.hoehe_max / v.pixel_pro_meter
        )

    @property
    def punkte(self):

        return (
            self.meter * v.punkte_pro_meter
            + self.plattform_punkte
            + self.meilenstein_punkte
            + self.challenge_punkte
        )

    def starten(self):

        if not self.laeuft:

            self.startzeit = pygame.time.get_ticks()
            self.laeuft = True

    def aktualisieren(self, aktuelle_hoehe):

        self.hoehe_max = max(
            self.hoehe_max,
            aktuelle_hoehe
        )

        if self.laeuft:

            self.zeit = (
                pygame.time.get_ticks()
                - self.startzeit
            )

    def stoppen(self):

        if self.laeuft:

            self.zeit = (
                pygame.time.get_ticks()
                - self.startzeit
            )

            self.laeuft = False

    def zeit_formatieren(self):

        return (
            f"{self.zeit // 60000:02}:"
            f"{self.zeit // 1000 % 60:02}."
            f"{self.zeit % 1000 // 10:02}"
        )

    def zeichnen(self, screen, restzeit=None):

        zeilen = [
            f"HOEHE: {self.meter} m",
            f"PUNKTE: {self.punkte}",
            f"ZEIT: {self.zeit_formatieren()}"
        ]

        if restzeit is not None:

            zeilen.append(
                f"CHALLENGE: {max(0, restzeit):.1f} s"
            )

        y = v.hud_y

        for text in zeilen:

            # Schatten
            schatten = self.schrift.render(
                text, True, (20, 20, 20)
            )

            bild = self.schrift.render(
                text, True, v.farbe_hud
            )

            screen.blit(
                schatten,
                (v.hud_x + 2, y + 2)
            )

            screen.blit(
                bild,
                (v.hud_x, y)
            )

            y += (
                self.schrift.get_linesize()
                + v.hud_abstand
            )