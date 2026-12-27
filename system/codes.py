# Das Code-Fenster: Code eintippen und damit etwas freischalten.

import pygame
import menue_grafik
import privat
import spielerdaten
import variabel as v

from helfer import pfad
from plattform import lade_textur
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

        fenster = pygame.Rect(0, 0, 800, 420)
        fenster.center = (v.breite // 2, v.hoehe // 2 - 10)

        # Steintafel mit Schatten, darauf das Schloss-Schild
        menue_grafik.stufenecken(
            screen, menue_grafik.SCHATTEN, fenster.move(0, 8), 10
        )
        menue_grafik.klotz(screen, fenster, menue_grafik.STEIN, 10)

        schloss = lade_textur("Schild6.png", (100, 100))
        screen.blit(
            schloss,
            schloss.get_rect(midtop=(fenster.centerx, fenster.top + 28))
        )

        menue_grafik.schreiben(
            screen, t("CODE EINGEBEN"), self.schrift, (255, 215, 0),
            midtop=(fenster.centerx, fenster.top + 146)
        )

        # Vertieftes Eingabefeld
        feld = pygame.Rect(0, 0, 520, 64)
        feld.midtop = (fenster.centerx, fenster.top + 188)

        menue_grafik.stufenecken(screen, (120, 135, 160), feld.move(0, 4), 5)
        menue_grafik.stufenecken(screen, menue_grafik.SCHATTEN, feld, 5)

        # Blinkender Strich hinter dem Text
        strich = "_" if pygame.time.get_ticks() // 500 % 2 == 0 else " "

        menue_grafik.schreiben(
            screen, self.eingabe + strich, self.schrift,
            center=feld.center
        )

        farbe = (130, 245, 160) if self.richtig else (255, 160, 160)

        menue_grafik.schreiben(
            screen, t(self.meldung), self.schrift, farbe,
            midtop=(fenster.centerx, feld.bottom + 36)
        )

        menue_grafik.schreiben(
            screen, t("ENTER bestätigen   ESC zurück"), self.schrift,
            (205, 212, 232),
            midtop=(fenster.centerx, fenster.bottom - 52)
        )
