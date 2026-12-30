# Alles für Augen und Ohren. Die Töne und die Musik werden
# im Code berechnet, es gibt keine Sounddateien.

import array
import math
import random

import pygame
import variabel as v
from sprache import t

from helfer import pfad, text_zeichnen


# ==========================================
# TÖNE (im Code erzeugt, keine Dateien)
# ==========================================

# Einfache 8-Bit-Töne: jede Note gleitet von einer
# Frequenz zur anderen
def ton(noten, dauer=0.08, lautstaerke=0.25):

    if not pygame.mixer.get_init():
        return None

    rate, _, kanaele = pygame.mixer.get_init()

    werte = array.array("h")

    for von, bis in noten:

        anzahl = int(rate * dauer)
        phase = 0.0

        for i in range(anzahl):

            anteil = i / anzahl
            phase += (von + (bis - von) * anteil) / rate

            # Rechteckwelle, die leiser wird
            wert = 1 if math.sin(2 * math.pi * phase) > 0 else -1
            wert = int(wert * 32767 * lautstaerke * (1 - anteil))

            werte.extend([wert] * kanaele)

    return pygame.mixer.Sound(buffer=werte.tobytes())


def klang(werte):

    # Liste von Werten (-1 bis 1) in einen Ton umwandeln
    if not pygame.mixer.get_init():
        return None

    kanaele = pygame.mixer.get_init()[2]
    puffer = array.array("h")

    for wert in werte:
        wert = max(-1.0, min(1.0, wert))
        puffer.extend([int(wert * 32767)] * kanaele)

    return pygame.mixer.Sound(buffer=puffer.tobytes())


# Ton für eine geschaffte Challenge
def konfetti_knall():

    if not pygame.mixer.get_init():
        return None

    rate = pygame.mixer.get_init()[0]
    zufall = random.Random(1)

    # Knall: kurzes Rauschen, das schnell leiser wird
    anzahl = int(rate * 0.18)
    werte = [
        zufall.uniform(-0.5, 0.5) * (1 - i / anzahl) ** 3
        for i in range(anzahl)
    ]

    # Danach Knistern: viele kleine helle Klicks
    rest = [0.0] * int(rate * 0.6)

    for _ in range(45):

        start = int(zufall.random() ** 1.5 * (len(rest) - 300))
        hoehe = zufall.uniform(1500, 4000)
        staerke = 0.22 * (1 - start / len(rest))

        for i in range(220):
            rest[start + i] += (
                math.sin(2 * math.pi * hoehe * i / rate)
                * staerke * (1 - i / 220)
            )

    return klang(werte + rest)


# Ton für einen Meilenstein
def fanfare():

    if not pygame.mixer.get_init():
        return None

    rate = pygame.mixer.get_init()[0]
    werte = []

    # (Akkord, Dauer): da-da-da-DAA-da-DAAAA
    noten = [
        ((392, 523), 0.11),
        ((392, 523), 0.11),
        ((392, 523), 0.11),
        ((523, 659, 784), 0.33),
        ((466, 587, 698), 0.16),
        ((523, 659, 784, 1047), 0.75)
    ]

    for akkord, dauer in noten:

        anzahl = int(rate * dauer)

        for i in range(anzahl):

            zeit = i / rate
            wert = 0.0

            # Grundton und Obertöne klingen wie eine Trompete
            for f in akkord:
                for teil in (1, 2, 3):
                    wert += math.sin(2 * math.pi * f * teil * zeit) / teil

            # Weich anfangen und am Ende ausklingen
            huelle = min(1, i / (rate * 0.012))
            huelle *= min(1, (anzahl - i) / (anzahl * 0.3))

            werte.append(wert / len(akkord) * 0.22 * huelle)

    return klang(werte)


# Berechnet die Musikschleife einmal beim Start
def hintergrund_musik():

    # 8-Bit-Schleife: 8 Takte mit Melodie, Bass und Schlagzeug
    if not pygame.mixer.get_init():
        return None

    rate = pygame.mixer.get_init()[0]
    schritt = int(rate * 0.2)          # Länge einer Achtelnote
    zufall = random.Random(2)

    # Noten als Halbtöne über A2 (110 Hz), None = Pause
    bass = [0, -4, 3, -2] * 2          # Am F C G
    melodie = [
        [24, None, 27, 31, None, 27, 24, None],
        [20, None, 24, 27, None, 24, 20, None],
        [27, None, 31, 34, None, 31, 27, None],
        [22, None, 26, 29, None, 26, 22, 26],
        [36, 31, 27, 31, 36, None, 34, 31],
        [32, 27, 24, 27, 32, None, 31, 27],
        [34, 31, 27, 31, 34, None, 36, 34],
        # Läuft abwärts in den Anfang zurück (Übergang)
        [34, 31, 29, 26, 27, 26, 22, 23]
    ]

    werte = []

    for takt in range(8):
        for i in range(8):

            grundton = bass[takt] + (12 if i % 2 else 0)
            f_bass = 110 * 2 ** (grundton / 12)

            note = melodie[takt][i]
            f_mel = None if note is None else 110 * 2 ** (note / 12)

            for n in range(schritt):

                anteil = n / schritt

                wert = 0.09 if (n * f_bass / rate) % 1 < 0.5 else -0.09
                wert *= 1 - anteil * 0.6

                # Schmale Rechteckwelle klingt nach alter Konsole
                if f_mel is not None:
                    hoch = (n * f_mel / rate) % 1 < 0.25
                    wert += (0.07 if hoch else -0.03) * (1 - anteil)

                # Trommel auf die Zählzeit, Becken dazwischen
                if i % 2 == 0 and anteil < 0.3:
                    f_kick = 130 - 250 * anteil
                    wert += 0.18 * math.sin(
                        2 * math.pi * f_kick * n / rate
                    ) * (1 - anteil / 0.3)

                elif i % 2 == 1 and anteil < 0.12:
                    wert += zufall.uniform(-0.06, 0.06)

                werte.append(wert)

    return klang(werte)


# Ein Objekt für das ganze Spiel
# ===== Töne für Wind, Schnee, Eis, Ballon und Karten =====

# Weich ein- und ausblenden
def huelle(i, anzahl, an=0.1, aus=0.4):

    return min(1.0, i / (anzahl * an), (anzahl - i) / (anzahl * aus))


# Gefiltertes Rauschen: kleine weich = dumpf, große = zischend.
# welle lässt die Lautstärke auf- und abschwellen
def rauschen(dauer, weich_von, weich_bis, staerke, welle=0, an=0.3):

    rate = pygame.mixer.get_init()[0]
    zufall = random.Random(7)
    anzahl = int(rate * dauer)
    wert = 0.0
    werte = []

    for i in range(anzahl):

        weich = weich_von + (weich_bis - weich_von) * i / anzahl
        wert += (zufall.uniform(-1, 1) - wert) * weich

        laut = staerke * huelle(i, anzahl, an)

        if welle:
            laut *= 0.65 + 0.35 * math.sin(2 * math.pi * welle * i / rate)

        werte.append(wert * laut / math.sqrt(weich))

    return werte


# Sinuston, der von einer Frequenz zur anderen gleitet, mit Zittern
def pfeife(von, bis, dauer, staerke, zittern=0, tiefe=0.0):

    rate = pygame.mixer.get_init()[0]
    anzahl = int(rate * dauer)
    phase = 0.0
    werte = []

    for i in range(anzahl):

        f = von + (bis - von) * i / anzahl
        f *= 1 + tiefe * math.sin(2 * math.pi * zittern * i / rate)
        phase += f / rate

        werte.append(
            math.sin(2 * math.pi * phase) * staerke * huelle(i, anzahl)
        )

    return werte


# Glöckchen: heller Ton, der lange ausklingt
def glocke(f, dauer, staerke=0.25):

    rate = pygame.mixer.get_init()[0]
    anzahl = int(rate * dauer)

    return [
        (
            math.sin(2 * math.pi * f * i / rate)
            + 0.4 * math.sin(2 * math.pi * f * 2.76 * i / rate)
        ) * staerke * (1 - i / anzahl) ** 3
        for i in range(anzahl)
    ]


# Mehrere Klänge übereinander, jeweils mit Startzeit in Sekunden
def mischen(*teile):

    rate = pygame.mixer.get_init()[0]
    laenge = max(int(rate * start) + len(w) for start, w in teile)
    summe = [0.0] * laenge

    for start, werte in teile:

        versatz = int(rate * start)

        for i, wert in enumerate(werte):
            summe[versatz + i] += wert

    return klang(summe)


def extra_toene():

    namen = (
        "wind", "schnee", "rutschen", "ballon_kommt",
        "einsteigen", "absetzen", "karte"
    )

    if not pygame.mixer.get_init():
        return dict.fromkeys(namen)

    toene = (
        mischen(
            (0, rauschen(3.0, 0.03, 0.06, 0.2, welle=1.3)),
            (0, pfeife(600, 750, 3.0, 0.07, 1.1, 0.12))
        ),
        mischen(
            (0, pfeife(900, 300, 1.4, 0.22, 9, 0.08)),
            (0, rauschen(1.4, 0.1, 0.02, 0.18))
        ),
        mischen((0, rauschen(0.5, 0.6, 0.25, 0.14, an=0.05))),
        ton([(392, 392), (523, 523), (392, 392), (659, 659)], 0.13, 0.15),
        mischen(*[
            (i * 0.07, glocke(f, 0.6, 0.18))
            for i, f in enumerate((523, 659, 784, 1047, 1319, 1568))
        ]),
        mischen(
            (0, pfeife(900, 350, 0.45, 0.25)),
            (0.4, pfeife(160, 80, 0.18, 0.45))
        ),
        mischen((0, rauschen(0.09, 0.3, 0.8, 0.2, an=0.2)))
    )

    return dict(zip(namen, toene))


class Effekte:

    def __init__(self):

        # Alle Töne nach Namen
        self.toene = {
            "sprung": ton([(150, 900)], 0.25, 0.1),
            "landung": ton([(160, 90)], 0.06, 0.15),
            "start": ton([(440, 440), (660, 660), (880, 880)]),
            "geschafft": konfetti_knall(),
            "verpasst": ton([(300, 300), (220, 220)], 0.15),
            "meilenstein": fanfare(),
            "rekord": ton([(659, 659), (880, 880), (1318, 1318)], 0.12),
            "ende": ton([(400, 250), (250, 100), (100, 50)], 0.18)
        }

        self.toene.update(extra_toene())

        self.stumm = False
        # Beim Gastgeber übers WLAN: Liste der Töne für den Gast
        self.mithoeren = None

        # Eigener Kanal, damit Effekte die Musik nicht abbrechen
        self.musik = hintergrund_musik()
        self.musik_kanal = None

        if self.musik is not None:
            pygame.mixer.set_reserved(1)
            self.musik_kanal = pygame.mixer.Channel(0)

        self.schrift = pygame.font.Font(
            pfad(v.schrift_hud),
            v.groesse_hud
        )

        self.zuruecksetzen()

    # Neue Runde: Effekte löschen, Musik von vorn
    def zuruecksetzen(self):

        self.teilchen = []
        self.meldung = ""
        self.meldung_farbe = (255, 255, 255)
        self.meldung_rest = 0
        self.wackeln_rest = 0
        self.letztes_bild = None
        self.musik_start()

    # loops=-1 bedeutet endlos wiederholen
    def musik_start(self):

        if self.musik_kanal is not None:

            self.musik_kanal.play(self.musik, loops=-1)

            if self.stumm:
                self.musik_kanal.pause()

    def musik_stopp(self):

        if self.musik_kanal is not None:
            self.musik_kanal.stop()

    # Taste M: Musik und Effekte aus oder an
    def ton_umschalten(self):

        self.stumm = not self.stumm

        if self.musik_kanal is not None:

            if self.stumm:
                self.musik_kanal.pause()

            else:
                self.musik_kanal.unpause()

    # Einen Ton abspielen
    def einstellen(self, musik, effekte, an):

        # Lautstärken von 0.0 bis 1.0
        if self.musik_kanal is not None:
            self.musik_kanal.set_volume(musik)

        for ton_objekt in self.toene.values():
            if ton_objekt is not None:
                ton_objekt.set_volume(effekte)

        if self.stumm == an:
            self.ton_umschalten()

    def spiele(self, name):

        if self.mithoeren is not None:
            self.mithoeren.append(name)

        if not self.stumm and self.toene[name] is not None:
            self.toene[name].play()

    # Text für 100 Bilder in der Mitte einblenden
    def melden(self, text, farbe):

        text = t(text)

        self.meldung = text
        self.meldung_farbe = farbe
        self.meldung_rest = 100

    # Jedes Teilchen ist eine Liste:
    # x, y, Tempo x, Tempo y, Lebenszeit, Farbe, Schwerkraft, Stern?
    def staub(self, x, y, anzahl=10, farbe=(225, 215, 190)):

        for _ in range(anzahl):

            self.teilchen.append([
                x + random.uniform(-25, 25),
                y,
                random.uniform(-3, 3),
                random.uniform(-3, -0.5),
                random.randint(15, 30),
                farbe,
                0.2,
                False
            ])

    # Bunte Teilchen, die hochfliegen und herunterfallen
    def konfetti(self, x, y):

        farben = [
            (255, 80, 80), (80, 200, 255),
            (255, 220, 60), (120, 240, 120)
        ]

        for _ in range(90):

            self.teilchen.append([
                x, y,
                random.uniform(-8, 8),
                random.uniform(-10, 2),
                random.randint(45, 90),
                random.choice(farben),
                0.25,
                False
            ])

    # Sterne ohne Schwerkraft
    def sterne(self, x, y):

        for _ in range(25):

            self.teilchen.append([
                x, y,
                random.uniform(-5, 5),
                random.uniform(-5, 5),
                random.randint(30, 60),
                random.choice([(255, 255, 255), (255, 230, 90)]),
                0,
                True
            ])

    # Dreifarbiger Staub (neuer Rekord)
    def funken(self, x, y):

        for farbe in ((255, 220, 60), (255, 120, 60), (90, 230, 120)):
            self.staub(x, y, 15, farbe)

    # Teilchen bewegen und abgelaufene entfernen
    def aktualisieren(self, versatz=0):

        for t in self.teilchen:

            t[0] += t[2]
            t[1] += t[3] + versatz
            t[3] += t[6]
            t[4] -= 1

        self.teilchen = [t for t in self.teilchen if t[4] > 0]

        if self.meldung_rest > 0:
            self.meldung_rest -= 1

    # Teilchen und Einblendung zeichnen
    def zeichnen(self, screen):

        for x, y, _, _, leben, farbe, _, stern in self.teilchen:

            groesse = 3 + leben // 8

            if stern:

                pygame.draw.line(
                    screen, farbe,
                    (x - groesse, y), (x + groesse, y), 3
                )
                pygame.draw.line(
                    screen, farbe,
                    (x, y - groesse), (x, y + groesse), 3
                )

            else:

                pygame.draw.rect(
                    screen,
                    farbe,
                    (x, y, groesse, groesse)
                )

        if self.meldung_rest > 0:

            text_zeichnen(
                screen,
                self.meldung,
                self.schrift,
                self.meldung_farbe,
                v.breite // 2,
                200
            )

    # Gestrichelte Linie auf der Höhe des Rekords
    def rekordlinie(self, screen, y):

        if not -30 < y < v.hoehe:
            return

        for x in range(0, v.breite, 40):

            pygame.draw.rect(
                screen,
                (255, 215, 0),
                (x, y, 22, 4)
            )

        bild = self.schrift.render(t("REKORD"), True, (255, 215, 0))

        screen.blit(
            bild,
            bild.get_rect(bottomright=(v.breite - 20, y - 4))
        )
