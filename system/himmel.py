# Die Welt im Hintergrund: Himmel, der nach oben dunkler wird, Grasboden,
# Schmetterlinge, Vögel, Flugzeuge, Sterne und Mond.
# Alles ist nur Schmuck: nichts davon kann man berühren.

import math
import os
import random

import pygame
import variabel as v

from helfer import pfad

# Ausschnitt der Gras-Textur ohne die seitlichen Ränder
BODEN_AUSSCHNITT = (168, 144, 1392, 288)
ERDE = (122, 66, 28)

FLUEGEL_FARBEN = [
    (255, 140, 40), (255, 90, 160), (255, 220, 60), (150, 110, 255)
]


def mischen(a, b, anteil):
    anteil = max(0.0, min(1.0, anteil))
    return tuple(int(x + (y - x) * anteil) for x, y in zip(a, b))


# Himmelsfarbe in dieser Höhe: zwischen den Stufen wird weich überblendet
def himmel_farbe(meter):

    stufen = v.himmel_nacht if v.mode == "dark" else v.himmel_tag
    unten_meter, unten = stufen[0]

    for oben_meter, oben in stufen[1:]:

        if meter < oben_meter:
            return mischen(
                unten, oben,
                (meter - unten_meter) / (oben_meter - unten_meter)
            )

        unten_meter, unten = oben_meter, oben

    return unten


class Himmel:

    def __init__(self):

        bild = pygame.image.load(pfad(v.textur_gras)).convert_alpha()
        streifen = bild.subsurface(BODEN_AUSSCHNITT).copy()
        streifen = pygame.transform.scale(streifen, (464, 96))
        # Jedes zweite Stück gespiegelt, so sieht man keine Kante
        self.gras = (streifen, pygame.transform.flip(streifen, True, False))

        self.wolken = []

        if os.path.exists(pfad(v.wolke_bild)):
            wolke = pygame.image.load(pfad(v.wolke_bild)).convert_alpha()

            for x, y, breite, tempo in v.wolken:
                hoehe = wolke.get_height() * breite // wolke.get_width()
                self.wolken.append((
                    pygame.transform.smoothscale(wolke, (breite, hoehe)),
                    x, y, tempo
                ))

        # Sterne liegen fest: (x, y, Größe, Takt)
        self.sterne = [
            (
                random.randrange(v.breite),
                random.randrange(v.hoehe),
                random.choice((2, 2, 3, 4)),
                random.uniform(0, 6.3)
            )
            for _ in range(160)
        ]
        self.zuruecksetzen()

    def zuruecksetzen(self):

        self.zeit = 0
        self.meter = 0
        self.kamera = 0
        self.voegel = []
        self.flugzeuge = []
        self.schnuppe = None

        # Höhe über dem Boden, damit sie unten bleiben
        self.schmetterlinge = [
            {
                "x": random.uniform(40, v.breite - 40),
                "hoch": random.uniform(30, 260),
                "takt": random.uniform(0, 6.3),
                "tempo": random.choice((-1, 1)) * random.uniform(0.5, 1.2),
                "farbe": random.choice(FLUEGEL_FARBEN)
            }
            for _ in range(v.schmetterlinge_anzahl)
        ]

    # Jedes Bild: alles weiterbewegen und Neues losschicken
    def aktualisieren(self, versatz, kamera_gesamt):

        self.zeit += 1
        self.kamera = kamera_gesamt
        self.meter = kamera_gesamt / v.pixel_pro_meter

        for s in self.schmetterlinge:
            s["takt"] += 0.05
            s["x"] = (s["x"] + s["tempo"]) % v.breite
            s["hoch"] = max(20, s["hoch"] + math.sin(s["takt"] * 2) * 0.9)

        # Vögel und Flugzeuge sind weit weg und sinken darum langsamer
        for tier in self.voegel + self.flugzeuge:
            tier["x"] += tier["tempo"]
            tier["y"] += versatz * 0.3

        self.voegel = [t for t in self.voegel if self.sichtbar(t)]
        self.flugzeuge = [t for t in self.flugzeuge if self.sichtbar(t)]

        von, bis = v.voegel_hoehe
        if von <= self.meter < bis and len(self.voegel) < 4:
            if random.random() < 0.012:
                self.voegel.append(self.neuer_flieger(2.0, 3.2, 60, 450))

        von, bis = v.flugzeug_hoehe
        if von <= self.meter < bis and not self.flugzeuge:
            if random.random() < 0.006:
                self.flugzeuge.append(self.neuer_flieger(2.5, 4.0, 80, 300))

        if self.schnuppe:
            self.schnuppe[0] += 14
            self.schnuppe[1] += 6
            self.schnuppe[2] -= 1

            if self.schnuppe[2] <= 0:
                self.schnuppe = None

        elif self.meter >= v.sterne_voll and random.random() < 0.004:
            self.schnuppe = [
                random.randrange(0, v.breite - 500),
                random.randrange(20, 300),
                45
            ]

    def neuer_flieger(self, langsam, schnell, oben, unten):

        richtung = random.choice((-1, 1))

        return {
            "x": -100 if richtung > 0 else v.breite + 100,
            "y": random.uniform(oben, unten),
            "tempo": richtung * random.uniform(langsam, schnell)
        }

    def sichtbar(self, tier):

        return -250 < tier["x"] < v.breite + 250 and tier["y"] < v.hoehe + 50

    # Alles hinter den Plattformen zeichnen
    # Ohne Boden: in gebauten Leveln
    def zeichnen(self, screen, boden=True):

        farbe = himmel_farbe(self.meter)
        screen.fill(farbe)

        self.zeichne_sterne(screen, farbe)
        self.zeichne_mond(screen, farbe)
        self.zeichne_wolken(screen)

        for flugzeug in self.flugzeuge:
            self.zeichne_flugzeug(screen, flugzeug, farbe)

        for vogel in self.voegel:
            self.zeichne_vogel(screen, vogel)

        if boden:
            self.zeichne_boden(screen)

        for schmetterling in self.schmetterlinge:
            self.zeichne_schmetterling(screen, schmetterling)

    # Wolken ziehen zur Seite, sinken beim Klettern langsam mit und
    # verschwinden, wenn die Sterne kommen
    def zeichne_wolken(self, screen):

        rest = 1 - max(0.0, min(1.0, (
            (self.meter - v.sterne_ab) / (v.sterne_voll - v.sterne_ab)
        )))
        staerke = int((70 if v.mode == "dark" else 210) * rest)

        if staerke <= 0:
            return

        for bild, x, y, tempo in self.wolken:
            breite, hoehe = bild.get_size()
            links = (x + self.zeit * tempo) % (v.breite + breite) - breite
            oben = (
                (y + hoehe + self.kamera * 0.15) % (v.hoehe + hoehe) - hoehe
            )
            bild.set_alpha(staerke)
            screen.blit(bild, (links, oben))

    def zeichne_sterne(self, screen, himmel):

        staerke = (
            (self.meter - v.sterne_ab) / (v.sterne_voll - v.sterne_ab)
        )

        if staerke <= 0:
            return

        for x, y, groesse, takt in self.sterne:
            funkeln = 0.7 + 0.3 * math.sin(self.zeit * 0.05 + takt)
            screen.fill(
                mischen(himmel, (255, 255, 230), staerke * funkeln),
                (x, int(y + self.kamera * 0.02) % v.hoehe, groesse, groesse)
            )

        if self.schnuppe:
            x, y = self.schnuppe[0], self.schnuppe[1]

            for i in range(10):
                screen.fill(
                    mischen((255, 255, 230), himmel, i / 10),
                    (x - i * 9, y - i * 4, 5, 5)
                )

    # Der Mond kommt mit den letzten Metern langsam von oben herein
    def zeichne_mond(self, screen, himmel):

        weit = (self.meter - v.mond_ab) / 30

        if weit <= 0:
            return

        x, y = v.breite - 220, int(-80 + 240 * min(1, weit))

        for dy in range(-6, 7):
            for dx in range(-6, 7):

                if dx * dx + dy * dy > 38:
                    continue

                krater = (dx, dy) in (
                    (-2, -2), (-1, -2), (-2, -1), (2, 1), (3, 1), (0, 3)
                )
                screen.fill(
                    (190, 190, 180) if krater else (240, 238, 215),
                    (x + dx * 10, y + dy * 10, 10, 10)
                )

    def zeichne_schmetterling(self, screen, s):

        x = int(s["x"])
        y = int(v.boden_y + self.kamera - s["hoch"])

        if y > v.hoehe:
            return

        # Flügel schlagen: mal breit, mal schmal
        breit = 13 if (self.zeit // 6 + int(s["takt"])) % 2 else 7

        for seite in (-1, 1):
            links = x - breit - 1 if seite < 0 else x + 3
            screen.fill(s["farbe"], (links, y - 11, breit, 13))
            screen.fill(
                mischen(s["farbe"], (0, 0, 0), 0.25),
                (links + (2 if seite > 0 else 0), y + 2, breit - 2, 8)
            )

        screen.fill((40, 30, 30), (x - 1, y - 9, 4, 19))

    def zeichne_vogel(self, screen, vogel):

        x, y = int(vogel["x"]), int(vogel["y"])
        hoch = (self.zeit // 10) % 2
        farbe = (45, 50, 70) if self.meter < 45 else (200, 205, 220)

        # Flügel in Stufen nach oben oder unten
        for i in range(1, 4):
            dy = -i * 4 if hoch else i * 3
            screen.fill(farbe, (x - i * 6, y + dy, 7, 5))
            screen.fill(farbe, (x + i * 6, y + dy, 7, 5))

        screen.fill(farbe, (x - 2, y - 1, 12, 8))
        kopf = x + 8 if vogel["tempo"] > 0 else x - 6
        screen.fill((240, 170, 40), (kopf, y, 4, 4))

    def zeichne_flugzeug(self, screen, f, himmel):

        x, y = int(f["x"]), int(f["y"])
        r = 1 if f["tempo"] > 0 else -1

        def klotz(vor, ab, breite, hoehe, farbe):
            # "vor" zählt in Flugrichtung
            links = x + vor if r > 0 else x - vor - breite
            screen.fill(farbe, (links, y + ab, breite, hoehe))

        # Kondensstreifen, der hinten verblasst
        for i in range(12):
            klotz(-62 - i * 14, 4, 12, 4,
                  mischen((235, 240, 250), himmel, i / 12))

        klotz(-44, 0, 88, 14, (230, 232, 240))
        klotz(44, 3, 8, 8, (230, 232, 240))
        klotz(-44, -18, 12, 18, (220, 60, 60))
        klotz(-10, 8, 22, 18, (170, 175, 190))
        klotz(-10, -8, 10, 8, (170, 175, 190))

        for i in range(5):
            klotz(-22 + i * 12, 3, 5, 5, (60, 90, 160))

        # Blinklicht
        if self.zeit % 40 < 12:
            klotz(-44, -24, 6, 6, (255, 60, 60))

    def zeichne_boden(self, screen):

        oben = v.boden_y + self.kamera

        if oben >= v.hoehe:
            return

        hoehe = self.gras[0].get_height()
        screen.fill(ERDE, (0, oben + hoehe - 2, v.breite, v.boden_hoehe))

        for i, x in enumerate(range(0, v.breite, self.gras[0].get_width())):
            screen.blit(self.gras[i % 2], (x, oben))
