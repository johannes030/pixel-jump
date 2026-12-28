# 2-Spieler-Modus an einer Tastatur: die Figuren, der Ablauf einer Partie
# und die Basis für die Spielmodi (die Modi stehen in zweispieler_modi.py).
# ZweiSpiel wird wie LevelLauf von der Spielschleife benutzt:
# neustart() bei Taste E, schritt() und zeichnen() in jedem Bild.
# Ändert keinen Einzelspieler-Rekord und keine Freischaltungen.

import json
import random

import pygame
import variabel as v

from helfer import (
    LAUF_TASTEN, SPRUNG_TASTEN, pfad, text_zeichnen
)
from himmel import Himmel
from menue_grafik import STEIN, klotz, umriss_text
from plattform import PlattformManager
from spieler import Spieler
from sprache import t

# Eigene Datei in spielerdaten: Rekorde und gewählte Figuren
DATEI = "zweispieler.json"

# Feste Tasten: (links, rechts, springen, ziehen)
STEUERUNG = (
    (pygame.K_a, pygame.K_d, pygame.K_w, pygame.K_s),
    (pygame.K_LEFT, pygame.K_RIGHT, pygame.K_UP, pygame.K_DOWN)
)
FARBEN = ((70, 170, 255), (255, 105, 80))

# Mit diesen Tasten geht es vom Erklärbild los
LOS_TASTEN = (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE)

GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
BLASS = (185, 190, 210)

# So viele Siege braucht man (Best of 3)
SIEGE_NOETIG = 2
# Bilder für "3, 2, 1" vor jeder Runde
ANLAUF = 90


def daten_laden():

    daten = {"rekorde": {}, "skins": []}

    try:
        with open(pfad(DATEI), encoding="utf-8") as datei:
            gelesen = json.load(datei)

        daten["rekorde"] = {
            str(k): int(w) for k, w in gelesen.get("rekorde", {}).items()
        }
        daten["skins"] = [str(s) for s in gelesen.get("skins", [])]

    except (OSError, ValueError, TypeError, AttributeError):
        pass

    return daten


def daten_speichern(daten):

    try:
        with open(pfad(DATEI), "w", encoding="utf-8") as datei:
            json.dump(daten, datei)

    except OSError as fehler:
        print("2-Spieler-Daten nicht gespeichert:", fehler)


# Eine Figur mit eigenen Tasten. Die Physik ist die von Spieler
class Figur(Spieler):

    def __init__(self, nummer, skin):

        super().__init__(skin, v.breite)

        self.nummer = nummer
        self.name = f"P{nummer + 1}"
        self.farbe = FARBEN[nummer]

    def setze_platz(self, mitte, unten=None):

        self.rect.centerx = mitte

        if unten is not None:
            self.rect.bottom = unten

        self.x = float(self.rect.x)
        self.y = float(self.rect.y)

    # (links, rechts, springen, ziehen) dieser Figur
    def eingabe(self, tasten):

        return tuple(bool(tasten[k]) for k in STEUERUNG[self.nummer])

    # Ein Bild bewegen. Gibt True zurück, wenn man auf Stacheln landet
    def lauf(self, eingabe, plattformen, boden_y):

        # Spieler.bewegen fragt die Tasten aus den Einstellungen ab:
        # die bekommt es hier mit den Werten dieser Figur
        links, rechts = LAUF_TASTEN[v.tasten_laufen][1]
        sprung = SPRUNG_TASTEN[v.taste_springen][1]
        ersatz = {links: eingabe[0], rechts: eingabe[1], sprung: eingabe[2]}

        vorher = v.game_over
        v.game_over = False
        self.bewegen(ersatz, plattformen, boden_y)
        stacheln = v.game_over
        v.game_over = vorher

        return stacheln

    # Schiebt x (Kommazahl und rect) und bleibt im Fenster
    def schiebe(self, weite):

        self.x = max(0, min(v.breite - self.rect.width, self.x + weite))
        self.rect.x = round(self.x)

    def zeichne_marke(self, screen, schrift):

        x, y = self.rect.centerx, self.rect.top - 4
        ecken = ((x - 9, y - 10), (x + 9, y - 10), (x, y + 2))

        pygame.draw.polygon(screen, self.farbe, ecken)
        pygame.draw.polygon(screen, (20, 20, 30), ecken, 2)

        kasten = pygame.Rect(0, 0, 36, 20)
        kasten.midbottom = (x, y - 11)
        pygame.draw.rect(screen, (20, 20, 30), kasten.inflate(4, 4))
        pygame.draw.rect(screen, self.farbe, kasten)

        bild = schrift.render(self.name, True, WEISS)
        screen.blit(bild, bild.get_rect(center=(x + 1, kasten.centery + 1)))


# Basis aller Spielmodi
class Modus:

    titel = ""
    # Zeilen auf dem Erklärbild
    ziel = ()
    # Zusätzliche Tasten dieses Modus, als Text
    extra = ""
    # True: gegeneinander mit Punktestand (Best of 3)
    duell = False
    # Schlüssel für den gemeinsamen Rekord (kooperative Modi)
    rekord = None

    def __init__(self, spiel):

        self.spiel = spiel
        self.figuren = spiel.figuren
        self.effekte = spiel.effekte
        # None, solange die Runde läuft, sonst (Sieger oder None, Text)
        self.ergebnis = None

    def schritt(self, tasten, dt):
        pass

    def zeichnen(self, screen):
        pass


# Basis der Modi mit endloser Welt, in der die Kamera nach oben geht
class KletterModus(Modus):

    def __init__(self, spiel):

        super().__init__(spiel)

        self.kamera = 0
        self.meter = 0
        self.manager = PlattformManager()
        # Challenges gibt es zu zweit nicht
        self.manager.naechstes_event = 10 ** 9
        self.manager.starten()
        self.figuren[0].setze_platz(350, v.boden_y)
        self.figuren[1].setze_platz(470, v.boden_y)

    @property
    def boden(self):

        return v.boden_y + self.kamera

    def hoehe_von(self, figur):

        return int(max(0, self.boden - figur.rect.bottom) / v.pixel_pro_meter)

    # Bewegen mit Tönen und Staub; True bei Landung auf Stacheln
    def bewege(self, figur, eingabe, plattformen=None):

        war = figur.am_boden
        stacheln = figur.lauf(
            eingabe,
            self.manager.plattformen if plattformen is None else plattformen,
            self.boden
        )
        self.spiel.sprung_effekte(figur, war)

        return stacheln

    # Alles um "versatz" Pixel nach unten schieben, neue Reihen erzeugen
    def welt_weiter(self, versatz, dt):

        self.kamera += versatz

        if versatz:
            for figur in self.figuren:
                figur.verschieben(versatz)

        self.manager.aktualisieren(versatz, self.meter, dt)
        self.spiel.himmel.aktualisieren(versatz, self.kamera)
        self.effekte.aktualisieren(versatz)

    def zeichne_welt(self, screen):

        self.spiel.himmel.zeichnen(screen)
        self.manager.zeichnen(screen)


# Eine Partie: Erklärbild, Runden, Ergebnis
class ZweiSpiel:

    def __init__(self, modus, skins, effekte):

        self.modus_klasse = modus
        self.skins = skins
        self.effekte = effekte
        self.himmel = Himmel()
        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)
        self.mittel = pygame.font.Font(pfad(v.schrift_hud), 14)
        self.klein = pygame.font.Font(pfad(v.schrift_hud), 10)
        self.gross = pygame.font.Font(pfad(v.schrift_hud), 36)
        self.punkte = [0, 0]
        self.neue_runde()
        # "erklaerung", "anlauf", "lauf" oder "ergebnis"
        self.zustand = "erklaerung"
        # Damit eine noch gehaltene Taste nichts auslöst
        self.los_gedrueckt = True

    def neue_runde(self):

        # Die Plattformen werden nur erzeugt, wenn v.spiel gilt
        v.spiel = True
        v.game_over = False
        self.himmel.zuruecksetzen()
        self.effekte.teilchen = []
        self.effekte.meldung_rest = 0
        self.figuren = [Figur(i, skin) for i, skin in enumerate(self.skins)]
        self.modus = self.modus_klasse(self)
        self.zustand = "anlauf"
        self.anlauf = ANLAUF
        self.neuer_rekord = False

    @property
    def partie_vorbei(self):

        return max(self.punkte) >= SIEGE_NOETIG

    # Taste E: nach der Runde weiter, sonst die Runde von vorn
    def neustart(self):

        if self.zustand == "erklaerung":
            self.zustand = "anlauf"
            return

        if self.zustand == "ergebnis" and self.partie_vorbei:
            self.punkte = [0, 0]

        self.neue_runde()

    def sprung_effekte(self, figur, war_am_boden):

        if war_am_boden and figur.sprungkraft < 0:
            self.effekte.spiele("sprung")
            self.effekte.staub(*figur.rect.midbottom, 6)

        elif not war_am_boden and figur.am_boden:
            self.effekte.spiele("landung")
            self.effekte.staub(*figur.rect.midbottom)

    def schritt(self, tasten, dt):

        if self.zustand == "erklaerung":
            gedrueckt = any(tasten[k] for k in LOS_TASTEN)

            if gedrueckt and not self.los_gedrueckt:
                self.zustand = "anlauf"

            self.los_gedrueckt = gedrueckt

        elif self.zustand == "anlauf":
            self.anlauf -= 1

            if self.anlauf <= 0:
                self.zustand = "lauf"

        elif self.zustand == "lauf":
            self.modus.schritt(tasten, dt)

            if self.modus.ergebnis is not None:
                self.beenden()

        else:
            self.effekte.aktualisieren()

    def beenden(self):

        self.zustand = "ergebnis"
        sieger = self.modus.ergebnis[0]
        modus = self.modus

        if modus.duell:

            if sieger is not None:
                self.punkte[sieger] += 1

            self.effekte.spiele("geschafft" if sieger is not None else "ende")

        else:
            daten = daten_laden()
            alt = daten["rekorde"].get(modus.rekord, 0)

            # Mit Entwicklermodus zählt nichts
            if modus.meter > alt and not v.entwickler:
                daten["rekorde"][modus.rekord] = modus.meter
                daten_speichern(daten)
                self.neuer_rekord = True

            self.rekord = max(alt, modus.meter if self.neuer_rekord else 0)
            self.effekte.spiele("rekord" if self.neuer_rekord else "ende")

    # ===== Zeichnen =====

    def zeichnen(self, screen):

        self.modus.zeichnen(screen)
        self.effekte.zeichnen(screen)

        if self.modus.duell:
            umriss_text(
                screen, f"P1  {self.punkte[0]} : {self.punkte[1]}  P2",
                self.schrift, WEISS, v.breite // 2, 20
            )

        if self.zustand == "erklaerung":
            self.zeichne_erklaerung(screen)

        elif self.zustand == "anlauf":
            umriss_text(
                screen, str((self.anlauf - 1) // 30 + 1), self.gross,
                GOLD, v.breite // 2, 190
            )

        elif self.zustand == "ergebnis":
            self.zeichne_ergebnis(screen)

        if self.zustand != "erklaerung":
            umriss_text(
                screen, "E: Neustart   ESC: Menü   T: Ton", self.klein,
                WEISS, v.breite // 2, v.hoehe - 18
            )

    def tafel(self, screen, breite, hoehe):

        dunkel = pygame.Surface((v.breite, v.hoehe), pygame.SRCALPHA)
        dunkel.fill((0, 0, 0, 110))
        screen.blit(dunkel, (0, 0))

        rect = pygame.Rect(0, 0, breite, hoehe)
        rect.center = (v.breite // 2, v.hoehe // 2)
        klotz(screen, rect, STEIN, 8)

        return rect

    def zeichne_erklaerung(self, screen):

        rect = self.tafel(screen, 1060, 540)
        mitte = v.breite // 2

        text_zeichnen(
            screen, self.modus.titel, self.schrift, GOLD, mitte, rect.y + 35
        )

        y = rect.y + 95

        for zeile in self.modus.ziel:
            text_zeichnen(screen, zeile, self.mittel, WEISS, mitte, y)
            y += 34

        for i, text in enumerate((
            "A / D laufen\nW springen",
            "Pfeile laufen\nPfeil hoch springen"
        )):
            x = mitte - 260 + i * 520
            figur = self.figuren[i]
            screen.blit(figur.bild, figur.bild.get_rect(
                midtop=(x, rect.y + 225)
            ))
            text_zeichnen(
                screen, figur.name, self.schrift, figur.farbe,
                x, rect.y + 230
            )
            text_zeichnen(
                screen, text, self.mittel, WEISS, x, rect.y + 415
            )

        if self.modus.extra:
            text_zeichnen(
                screen, self.modus.extra, self.mittel, GOLD,
                mitte, rect.y + 470
            )

        text_zeichnen(
            screen, "ENTER: Los geht's   ESC: Menü", self.mittel,
            BLASS, mitte, rect.y + 508
        )

    def zeichne_ergebnis(self, screen):

        rect = self.tafel(screen, 900, 360)
        mitte = v.breite // 2
        sieger, grund = self.modus.ergebnis

        if not self.modus.duell:
            titel, farbe = "VERLOREN!", (255, 110, 90)
        elif sieger is None:
            titel, farbe = "UNENTSCHIEDEN!", WEISS
        else:
            fertig = self.partie_vorbei
            titel = t(
                "P{} GEWINNT DIE PARTIE!" if fertig
                else "Runde an P{}!"
            ).format(sieger + 1)
            farbe = FARBEN[sieger]

        text_zeichnen(screen, titel, self.schrift, farbe, mitte, rect.y + 45)
        text_zeichnen(screen, grund, self.mittel, WEISS, mitte, rect.y + 115)

        if self.modus.duell:
            text_zeichnen(
                screen, f"P1  {self.punkte[0]} : {self.punkte[1]}  P2",
                self.gross, WEISS, mitte, rect.y + 170
            )
            weiter = (
                "E: neue Partie   ESC: Menü" if self.partie_vorbei
                else "E: nächste Runde   ESC: Menü"
            )
        else:
            text_zeichnen(
                screen, t("Höhe: {} m").format(self.modus.meter),
                self.schrift, WEISS, mitte, rect.y + 175
            )
            text_zeichnen(
                screen,
                "NEUER REKORD!" if self.neuer_rekord
                else t("Rekord: {} m").format(self.rekord),
                self.mittel, GOLD, mitte, rect.y + 225
            )
            weiter = "E: nochmal   ESC: Menü"

        text_zeichnen(screen, weiter, self.mittel, GOLD, mitte, rect.y + 305)


# Zufällige Zahl der Sekunden in Bildern
def bilder(von, bis):

    return random.randint(int(von * v.fps), int(bis * v.fps))
