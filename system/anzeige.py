# Höhe, Punkte und Stoppuhr, oben links angezeigt.

import pygame
import variabel as v
from sprache import t

from helfer import pfad


def zeit_text(zeit):

    return (
        f"{zeit // 60000:02}:"
        f"{zeit // 1000 % 60:02}."
        f"{zeit % 1000 // 10:02}"
    )


class Anzeige:

    def __init__(self):

        # Für den Hinweis im Entwicklermodus
        self.schrift_dev = pygame.font.Font(pfad(v.schrift_hud), 16)

        self.schrift = pygame.font.Font(
            pfad(v.schrift_hud),
            v.groesse_hud
        )

        self.zuruecksetzen()

    # Alles auf null für eine neue Runde
    def zuruecksetzen(self):

        self.hoehe_max = 0

        self.plattform_punkte = 0
        self.meilenstein_punkte = 0
        self.challenge_punkte = 0

        self.zeit = 0
        self.startzeit = 0
        self.laeuft = False

    @property
    # Höchste erreichte Höhe in Metern
    def meter(self):

        return int(
            self.hoehe_max / v.pixel_pro_meter
        )

    @property
    # Gesamtpunkte = Meter + Plattformen + Meilensteine + Challenges
    def punkte(self):

        return (
            self.meter * v.punkte_pro_meter
            + self.plattform_punkte
            + self.meilenstein_punkte
            + self.challenge_punkte
        )

    # Stoppuhr starten
    def starten(self):

        if not self.laeuft:

            self.startzeit = pygame.time.get_ticks()
            self.laeuft = True

    # Höhe und Zeit nachführen; die Höhe sinkt nie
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

    # Stoppuhr beim Game Over anhalten
    def stoppen(self):

        if self.laeuft:

            self.zeit = (
                pygame.time.get_ticks()
                - self.startzeit
            )

            self.laeuft = False

    # Millisekunden als Minuten:Sekunden.Hundertstel
    def zeit_formatieren(self):

        return zeit_text(self.zeit)

    # Zeilen untereinander mit Schatten zeichnen
    def zeichnen(self, screen, restzeit=None):

        zeilen = [
            t("HOEHE: {} m").format(self.meter),
            t("PUNKTE: {}").format(self.punkte),
            t("ZEIT: {}").format(self.zeit_formatieren())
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