# Die Spielfigur: Laufen, Springen, Schwerkraft und Landen.

import pygame
import variabel as v

from helfer import lade_bild, LAUF_TASTEN, SPRUNG_TASTEN
from plattform import STACHEL_HOEHE


# Die Figur hat zwei Positionen: x/y als Kommazahl für die
# genaue Rechnung und rect (ganze Zahlen) für Kollisionen
class Spieler:

    def __init__(self, bild, breite):

        self.breite = breite
        self.setze_skin(bild)

        # Die Hitbox ist kleiner als das Bild (negative Werte verkleinern)
        self.rect = self.bild.get_rect(
            topleft=(300, 500)
        ).inflate(
            v.spieler_hitbox_breite,
            v.hitbox_hoehe
        )

        self.rect.bottom = v.boden_y

        # Genaue Position
        self.x = float(self.rect.x)
        self.y = float(self.rect.y)

        # Senkrechtes Tempo: negativ = nach oben, positiv = nach unten
        self.sprungkraft = 0
        self.am_boden = False
        # Merkt, ob die Sprungtaste schon gedrückt war
        self.sprungtaste = False

        # Plattform, auf der die Figur gerade steht
        self.stand_plattform = None

        # Waagerechtes Tempo, wichtig zum Rutschen auf Eis
        self.tempo_x = 0.0
        # Eisplattform, auf der man gerade rutscht, und wohin
        self.rutsch_platte = None
        self.rutsch_richtung = 1

    # Bild wechseln, die Hitbox bleibt bei allen Skins gleich
    def setze_skin(self, datei):

        self.bild = lade_bild(datei)

        # Leerer Rand unter den Füßen im Bild
        self.fuss_rand = (
            self.bild.get_height()
            - self.bild.get_bounding_rect(min_alpha=20).bottom
        )

    # ======================================
    # BEWEGUNG
    # ======================================

    # Wird in jedem Bild einmal aufgerufen
    def bewegen(
        self,
        tasten,
        plattformen,
        boden_y,
        anzeige=None,
        manager=None,
        wind=0
    ):

        eis = self.stand_plattform

        if eis is not None and eis.typ != "eis":
            eis = None

        # Neu auf dem Eis: man rutscht in Laufrichtung weiter,
        # aus dem Stand in eine zufällige Richtung
        if eis is not None and eis is not self.rutsch_platte:

            if abs(self.tempo_x) > 0.5:
                self.rutsch_richtung = 1 if self.tempo_x > 0 else -1
            else:
                self.rutsch_richtung = eis.richtung

        self.rutsch_platte = eis

        # ==================================
        # BEWEGLICHE PLATTFORM MITNEHMEN
        # ==================================

        # Eine bewegte Plattform nimmt die Figur mit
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

        links, rechts = LAUF_TASTEN[v.tasten_laufen][1]
        sprung = SPRUNG_TASTEN[v.taste_springen][1]

        wunsch = (tasten[rechts] - tasten[links]) * v.bewegung

        # Auf Eis reagiert man träge und wird weggezogen
        if eis is not None:
            self.tempo_x += (
                (wunsch - self.tempo_x) * v.eis_griff
                + self.rutsch_richtung * v.eis_schub
            )
        else:
            self.tempo_x = wunsch

        self.x += self.tempo_x

        # Wind schiebt nur in der Luft
        if not self.am_boden:
            self.x += wind

        # Nicht aus dem Fenster laufen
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

        # Springen nur vom Boden und nur bei neuem Tastendruck
        if (
            tasten[sprung]
            and self.am_boden
            and not self.sprungtaste
        ):

            self.sprungkraft = v.sprungkraft
            self.am_boden = False

        self.sprungtaste = tasten[sprung]

        vorher_unten = self.rect.bottom

        # ==================================
        # SCHWERKRAFT
        # ==================================

        # Tempo anwenden, dann wirkt die Schwerkraft darauf
        self.y += self.sprungkraft
        self.rect.y = round(self.y)

        self.sprungkraft += v.sprungmultiplikator

        self.am_boden = False

        # ==================================
        # LANDUNG
        # ==================================

        # Landen kann man nur, während man fällt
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

                # Auf Stacheln gelandet = Game Over
                if p.typ == "stacheln" and not v.entwickler:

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

                # Jede Plattform gibt nur einmal Punkte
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

            # Keine Plattform getroffen: vielleicht der Boden
            elif vorher_unten <= boden_y <= self.rect.bottom:

                self.rect.bottom = boden_y
                self.y = float(self.rect.y)

                self.sprungkraft = 0
                self.am_boden = True

    # ======================================
    # KAMERA
    # ======================================

    # Schiebt die Figur mit, wenn die Kamera nach oben geht
    def verschieben(self, versatz):

        self.y += versatz
        self.rect.y = round(self.y)

    # ======================================
    # SPIELER ZEICHNEN
    # ======================================

    # Bild so setzen, dass die Füße unten an der Hitbox stehen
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
