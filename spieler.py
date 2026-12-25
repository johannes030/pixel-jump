
import pygame
import variabel as v

from helfer import lade_bild
from plattform import STACHEL_HOEHE


class Spieler:

    def __init__(self, bild, breite):

        self.breite = breite
        self.bild = lade_bild(bild)

        self.rect = self.bild.get_rect(
            topleft=(300, 500)
        ).inflate(
            v.spieler_hitbox_breite,
            v.hitbox_hoehe
        )

        # Leerer Rand unter den Füßen im Bild
        self.fuss_rand = (
            self.bild.get_height()
            - self.bild.get_bounding_rect(min_alpha=20).bottom
        )

        self.rect.bottom = v.boden_y

        self.x = float(self.rect.x)
        self.y = float(self.rect.y)

        self.sprungkraft = 0
        self.am_boden = False
        self.sprungtaste = False

        self.stand_plattform = None

    # ======================================
    # BEWEGUNG
    # ======================================

    def bewegen(
        self,
        tasten,
        plattformen,
        boden_y,
        anzeige=None,
        manager=None
    ):

        # ==================================
        # BEWEGLICHE PLATTFORM MITNEHMEN
        # ==================================

        if self.stand_plattform is not None:

            p = self.stand_plattform

            if p in plattformen:

                self.x += p.bewegung_x
                self.y += p.bewegung_y

                self.rect.x = round(self.x)
                self.rect.y = round(self.y)

            self.stand_plattform = None

        # ==================================
        # LINKS UND RECHTS
        # ==================================

        if tasten[pygame.K_d]:
            self.x += v.bewegung

        if tasten[pygame.K_a]:
            self.x -= v.bewegung

        self.x = max(
            0,
            min(
                self.breite - self.rect.width,
                self.x
            )
        )

        self.rect.x = round(self.x)

        # ==================================
        # SPRINGEN
        # ==================================

        if (
            tasten[pygame.K_SPACE]
            and self.am_boden
            and not self.sprungtaste
        ):

            self.sprungkraft = v.sprungkraft
            self.am_boden = False

        self.sprungtaste = tasten[pygame.K_SPACE]

        vorher_unten = self.rect.bottom

        # ==================================
        # SCHWERKRAFT
        # ==================================

        self.y += self.sprungkraft
        self.rect.y = round(self.y)

        self.sprungkraft += v.sprungmultiplikator

        self.am_boden = False

        # ==================================
        # LANDUNG
        # ==================================

        if self.sprungkraft >= 0:

            kandidaten = []

            for p in plattformen:

                landeflaeche = p.rect.top

                # Horizontale Überschneidung

                horizontal = (
                    self.rect.right > p.rect.left
                    and self.rect.left < p.rect.right
                )

                # Nur von oben landen

                von_oben = (
                    vorher_unten <= landeflaeche
                    and self.rect.bottom >= landeflaeche
                )

                if horizontal and von_oben:
                    kandidaten.append(p)

            if kandidaten:

                # Zuerst die oberste Plattform, bei gleicher
                # Höhe die, auf der man am meisten steht

                p = min(
                    kandidaten,
                    key=lambda plattform: (
                        plattform.rect.top,
                        -self.rect.clip((
                            plattform.rect.left,
                            self.rect.top,
                            plattform.rect.width,
                            self.rect.height
                        )).width
                    )
                )

                # ==================================
                # STACHELN
                # ==================================

                if p.typ == "stacheln":

                    self.rect.bottom = p.rect.top
                    self.y = float(self.rect.y)

                    v.game_over = True
                    return

                # ==================================
                # NORMALE LANDUNG
                # ==================================

                self.rect.bottom = p.rect.top

                self.y = float(self.rect.y)

                self.sprungkraft = 0
                self.am_boden = True

                self.stand_plattform = p

                p.beruehrt()

                # ==================================
                # PUNKTE
                # ==================================

                if anzeige is not None and not p.belohnt:

                    p.belohnt = True

                    anzeige.plattform_punkte += (
                        v.punkte_pro_plattform
                    )

                if manager is not None:
                    manager.landung(p, anzeige)

            # ==================================
            # BODEN
            # ==================================

            elif vorher_unten <= boden_y <= self.rect.bottom:

                self.rect.bottom = boden_y
                self.y = float(self.rect.y)

                self.sprungkraft = 0
                self.am_boden = True

    # ======================================
    # KAMERA
    # ======================================

    def verschieben(self, versatz):

        self.y += versatz
        self.rect.y = round(self.y)

    # ======================================
    # SPIELER ZEICHNEN
    # ======================================

    def zeichnen(self, screen):

        bild_rect = self.bild.get_rect(
            midbottom=(
                self.rect.centerx,
                self.rect.bottom + self.fuss_rand
            )
        )

        screen.blit(
            self.bild,
            bild_rect
        )
