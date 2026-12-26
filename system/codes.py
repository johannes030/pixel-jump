# Das Code-Fenster: Code eintippen und damit etwas freischalten.

import pygame
import privat
import spielerdaten
import variabel as v

from helfer import pfad, text_zeichnen
from sprache import t

# Jede Code-Funktion bekommt die Spielerdaten und darf sie ändern
def freischalten(daten, skin):

    if skin not in daten["skins"]:
        daten["skins"].append(skin)


def weihnachten(daten):

    freischalten(daten, "Spieler_Weihnachtsmann.png")


def alles_zuruecksetzen(daten):

    # Rekord und Freischaltungen löschen, Skin-Dateien bleiben
    daten.update(spielerdaten.neu())
    v.skin = daten["skin"]

    # Nach dem Reset ist wieder Englisch eingestellt
    v.sprache = "en"


def entwickler_an(daten):

    v.entwickler = True


def entwickler_aus(daten):

    v.entwickler = False


# "CODE": (Funktion, Text, der dann erscheint). Immer GROSSBUCHSTABEN.
CODES = {
    "CHRISTMAS": (weihnachten, "Weihnachtsmann im Inventar!"),
    "ENT_ON": (entwickler_an, "Entwicklermodus an"),
    "ENT_OFF": (entwickler_aus, "Entwicklermodus aus"),
    "RESET": (alles_zuruecksetzen, "Alles zurückgesetzt")
}

MAX_LAENGE = 20


class CodeFenster:

    def __init__(self):

        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)
        self.offen = False
        self.oeffnen()
        self.offen = False

    # Fenster mit leerem Eingabefeld öffnen
    def oeffnen(self):

        self.offen = True
        self.eingabe = ""
        self.meldung = ""
        self.richtig = False

    # Gibt True zurück, wenn ein gültiger Code eingelöst wurde
    def taste(self, event, daten):

        if event.key == pygame.K_ESCAPE:
            self.offen = False

        elif event.key == pygame.K_BACKSPACE:
            self.eingabe = self.eingabe[:-1]

        elif event.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
            return self.pruefen(daten)

        # Nur Buchstaben, Zahlen und Unterstrich annehmen
        elif (event.unicode.isalnum() or event.unicode == "_") and len(self.eingabe) < MAX_LAENGE:
            self.eingabe += event.unicode.upper()

        return False

    def pruefen(self, daten):

        if not self.eingabe:
            return False

        # Codes der privaten Figuren
        eigene = {e["code"]: e for e in privat.figuren()}

        self.richtig = self.eingabe in CODES or self.eingabe in eigene

        if self.eingabe in eigene:
            figur = eigene[self.eingabe]
            freischalten(daten, figur["bild"])
            self.meldung = t("{} im Inventar!").format(figur["name"])

        elif self.richtig:
            funktion, self.meldung = CODES[self.eingabe]
            funktion(daten)

        else:
            self.meldung = "Unbekannter Code"

        self.eingabe = ""

        return self.richtig

    def zeichnen(self, screen):

        fenster = pygame.Rect(0, 0, 800, 360)
        fenster.center = (v.breite // 2, v.hoehe // 2)

        pygame.draw.rect(screen, (25, 30, 60), fenster)
        pygame.draw.rect(screen, (255, 255, 255), fenster, 4)

        text_zeichnen(
            screen, "CODE EINGEBEN", self.schrift,
            (255, 215, 0), fenster.centerx, fenster.top + 40
        )

        feld = pygame.Rect(0, 0, 520, 60)
        feld.center = fenster.center

        pygame.draw.rect(screen, (10, 10, 20), feld)
        pygame.draw.rect(screen, (170, 180, 210), feld, 3)

        # Blinkender Strich hinter dem Text
        strich = "_" if pygame.time.get_ticks() // 500 % 2 == 0 else " "

        text_zeichnen(
            screen, self.eingabe + strich, self.schrift,
            (255, 255, 255), feld.centerx, feld.top + 20
        )

        farbe = (90, 230, 120) if self.richtig else (255, 90, 90)

        text_zeichnen(
            screen, self.meldung, self.schrift,
            farbe, fenster.centerx, feld.bottom + 30
        )

        text_zeichnen(
            screen, "ENTER bestätigen   ESC zurück", self.schrift,
            (170, 180, 210), fenster.centerx, fenster.bottom - 50
        )
