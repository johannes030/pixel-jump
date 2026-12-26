# Der Heißluftballon: fliegt selten vorbei. Wer ihn erwischt,
# wird zu einer sicheren Plattform weiter oben getragen.

import math
import os
import random

import pygame
import variabel as v

from helfer import pfad


# Ballonbild laden, ohne Datei wird ein Platzhalter gemalt
def lade_ballon():

    if os.path.exists(pfad(v.ballon_bild)):

        bild = pygame.image.load(pfad(v.ballon_bild)).convert_alpha()
        bild = bild.subsurface(bild.get_bounding_rect(min_alpha=20)).copy()

        breite = round(bild.get_width() * v.ballon_hoehe / bild.get_height())

        return pygame.transform.smoothscale(bild, (breite, v.ballon_hoehe))

    bild = pygame.Surface((90, v.ballon_hoehe), pygame.SRCALPHA)

    pygame.draw.ellipse(bild, (230, 70, 70), (0, 0, 90, 95))
    pygame.draw.ellipse(bild, (255, 210, 60), (25, 0, 40, 95))
    pygame.draw.line(bild, (90, 60, 40), (18, 80), (33, 108), 3)
    pygame.draw.line(bild, (90, 60, 40), (72, 80), (57, 108), 3)
    pygame.draw.rect(bild, (150, 100, 50), (30, 106, 30, 22))

    return bild


class Ballon:

    def __init__(self):

        self.bild = lade_ballon()
        self.rect = self.bild.get_rect()
        self.zuruecksetzen()

    def zuruecksetzen(self):

        self.fliegt = False
        self.ziel = None
        # Leerer Ballon, der nach der Fahrt wegfliegt
        self.steigt = False
        self.richtung = 1
        self.x = 0.0
        self.y = 0.0
        self.naechster = v.ballon_ab + random.randint(0, 20)

    # Trägt der Ballon gerade die Figur?
    @property
    def traegt(self):

        return self.ziel is not None

    def pausieren(self, meter):

        self.fliegt = False
        self.ziel = None
        self.steigt = False
        self.naechster = meter + random.randint(*v.ballon_pause)

    # Höchste sichere Plattform in Reichweite über der Figur.
    # An Start, Ziel und Meilenstein fliegt er nicht vorbei.
    def suche_ziel(self, spieler, plattformen):

        darueber = sorted(
            (p for p in plattformen if p.rect.top < spieler.rect.top - 100),
            key=lambda p: -p.rect.top
        )

        ziel = None

        for p in darueber:

            if spieler.rect.bottom - p.rect.top > v.ballon_weite:
                break

            if p.typ not in ("stacheln", "fallend", "eis"):
                ziel = p

            if p.typ in ("start", "ziel") or p.meilenstein:
                break

        return ziel

    # Vorbeifliegen und Einsteigen
    def aktualisieren(self, versatz, meter, spieler, manager, effekte):

        if self.traegt:
            return

        if self.steigt:

            self.rect.y += round(versatz) - v.ballon_abflug

            if self.rect.bottom < 0:
                self.pausieren(meter)

            return

        if not self.fliegt:

            # Während einer Challenge kommt kein Ballon
            if meter >= self.naechster and not manager.challenge_aktiv:

                self.fliegt = True
                self.richtung = random.choice([-1, 1])
                halb = self.rect.width / 2
                self.x = -halb if self.richtung > 0 else v.breite + halb
                # y ist die Unterkante: Korb auf Höhe der Figur
                self.y = float(spieler.rect.bottom - 30)
                effekte.spiele("ballon_kommt")
                effekte.melden("EIN BALLON!", (255, 160, 90))

            return

        self.x += v.ballon_tempo * self.richtung
        self.y += versatz
        self.rect.midbottom = (
            round(self.x),
            round(self.y + math.sin(self.x / 60) * 10)
        )

        # Einsteigen geht nur am Korb
        if self.korb().inflate(30, 60).colliderect(spieler.rect):

            ziel = self.suche_ziel(spieler, manager.plattformen)

            if ziel is not None:

                self.ziel = ziel
                self.einsteigen(spieler)
                effekte.spiele("einsteigen")
                effekte.melden("GRATIS-FAHRT!", (255, 220, 60))

        elif (
            not -self.rect.width <= self.x <= v.breite + self.rect.width
            or self.rect.top > v.hoehe
        ):
            self.pausieren(meter)

    # Korb unter die Füße der Figur setzen
    def einsteigen(self, spieler):

        self.rect.midbottom = (spieler.rect.centerx, spieler.rect.bottom + 8)

    # Der untere Teil des Bildes
    def korb(self):

        oben = round(self.rect.height * v.ballon_korb_ab)
        breite = self.rect.width // 2

        return pygame.Rect(
            self.rect.centerx - breite // 2,
            self.rect.top + oben,
            breite,
            self.rect.height - oben
        )

    # Vorderseite des Korbs über die Figur malen: sie sitzt drin
    def zeichne_korb(self, screen):

        if self.traegt:

            korb = self.korb()

            screen.blit(
                self.bild,
                korb,
                korb.move(-self.rect.x, -self.rect.y)
            )

    # Ersetzt die Bewegung der Figur, solange sie mitfliegt
    def tragen(self, spieler, meter):

        ziel_x = self.ziel.rect.centerx
        ziel_unten = self.ziel.rect.top - 30

        dx = ziel_x - spieler.rect.centerx
        dy = ziel_unten - spieler.rect.bottom
        abstand = math.hypot(dx, dy)

        anteil = min(1.0, v.ballon_zug / abstand) if abstand else 1.0

        spieler.x += dx * anteil
        spieler.y += dy * anteil
        spieler.rect.x = round(spieler.x)
        spieler.rect.y = round(spieler.y)

        spieler.sprungkraft = 0
        spieler.am_boden = False
        spieler.stand_plattform = None

        self.einsteigen(spieler)

        # Über dem Ziel absetzen, die Figur fällt das letzte Stück
        if abstand <= v.ballon_zug + 6:
            self.ziel = None
            self.steigt = True

    def zeichnen(self, screen):

        if self.fliegt:
            screen.blit(self.bild, self.rect)
