# Wetter: Windböen und Schneesturm.
# Gezählt wird in Bildern, so steht das Wetter in Menüs still.

import random

import pygame
import variabel as v

WARTEN, WARNUNG, WEHT = 0, 1, 2


# Liegt diese Höhe in einer Schneezone?
def ist_schnee(meter):

    if meter < v.schnee_ab:
        return False

    return (meter - v.schnee_ab) % v.schnee_periode < v.schnee_laenge


class Wetter:

    def __init__(self):

        self.zuruecksetzen()

    def zuruecksetzen(self):

        self.phase = WARTEN
        self.rest = random.randint(*v.wind_pause)
        self.richtung = 1
        self.schnee = False

        # Windstreifen: [x, y] und Schneeflocken: [x, y, Tempo]
        self.streifen = []
        self.flocken = []

    # Seitlicher Schub in Pixeln pro Bild (0 = windstill)
    @property
    def wind(self):

        return self.richtung * v.wind_staerke if self.phase == WEHT else 0

    def aktualisieren(self, meter, effekte):

        schnee = ist_schnee(meter)

        if schnee and not self.schnee:
            effekte.spiele("schnee")
            effekte.melden("SCHNEESTURM!", (200, 235, 255))

        self.schnee = schnee

        # ===== Wind: warten, warnen, wehen =====

        if meter >= v.wind_ab:

            self.rest -= 1

            if self.rest <= 0:

                if self.phase == WARTEN:

                    self.phase = WARNUNG
                    self.rest = v.wind_warnung
                    self.richtung = random.choice([-1, 1])

                    pfeile = ">>>" if self.richtung > 0 else "<<<"
                    effekte.melden(f"WIND {pfeile}", (255, 255, 255))

                elif self.phase == WARNUNG:

                    self.phase = WEHT
                    effekte.spiele("wind")
                    self.rest = v.wind_dauer

                else:

                    self.phase = WARTEN
                    self.rest = random.randint(*v.wind_pause)

        # Bei der Warnung wenige, beim Wehen viele Streifen
        if self.phase != WARTEN:

            for _ in range(3 if self.phase == WEHT else 1):

                self.streifen.append([
                    0 if self.richtung > 0 else v.breite,
                    random.randint(0, v.hoehe)
                ])

        for s in self.streifen:
            s[0] += 22 * self.richtung

        self.streifen = [s for s in self.streifen if -60 < s[0] < v.breite + 60]

        # ===== Schneeflocken =====

        if self.schnee:

            for _ in range(3):
                self.flocken.append(
                    [random.randint(0, v.breite), 0, random.uniform(2, 5)]
                )

        for f in self.flocken:

            f[0] += self.wind * 2 + random.uniform(-1, 1)
            f[1] += f[2]

        self.flocken = [f for f in self.flocken if f[1] < v.hoehe]

    def zeichnen(self, screen):

        for x, y in self.streifen:
            pygame.draw.line(screen, (235, 245, 255), (x, y), (x + 40, y), 2)

        for x, y, tempo in self.flocken:
            pygame.draw.circle(screen, (255, 255, 255), (int(x), int(y)), int(tempo))
