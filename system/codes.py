# Das Code-Fenster: Code eintippen und damit etwas freischalten.

import re
import pygame
import menue_grafik
import online_codes
import privat
import bestzeiten
import spielerdaten
import skin_namen
import variabel as v

from helfer import pfad
from inventar import GESPERRT
from online_skins import bild_von, ist_skin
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
    bestzeiten.loeschen()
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

# Codes aus dem Turm-Duell (ältere mit Minus)
TURM_CODE = re.compile(r"(TURM|ZEIT)-?[0-9]{4}")

# Meldungen, wenn ein Online-Code nicht klappt
ONLINE_FEHLER = {
    "falsch": "Unbekannter Code",
    "offline": "Keine Verbindung: Code nicht prüfbar.",
    "offline_skin": "Keine Verbindung: Skin nicht geladen.",
    "skin": "Der Skin zum Code ging nicht."
}


class CodeFenster:

    def __init__(self):

        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)
        self.offen = False
        # Wählt einen Turm aus; setzt das Spielmenü ein
        self.turm = None
        # Fragt im Hintergrund nach Online-Codes
        self.online = online_codes.Pruefung()
        self.oeffnen()
        self.offen = False

    # Fenster mit leerem Eingabefeld öffnen
    def oeffnen(self):

        self.offen = True
        self.eingabe = ""
        self.meldung = "Prüfe Code ..." if self.online.laeuft else ""
        self.richtig = False

    # Gibt True zurück, wenn ein gültiger Code eingelöst wurde
    def taste(self, event, daten):

        if event.key == pygame.K_ESCAPE:
            self.offen = False

        elif event.key == pygame.K_BACKSPACE:
            self.eingabe = self.eingabe[:-1]

        elif event.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
            return self.pruefen(daten)

        elif len(self.eingabe) < MAX_LAENGE:

            # Nur Buchstaben, Zahlen, Unterstrich und Minus annehmen
            if event.key in (pygame.K_MINUS, pygame.K_KP_MINUS):
                if event.unicode != "_":
                    self.eingabe += "-"
                else:
                    self.eingabe += "_"

            elif event.unicode.isalnum() or event.unicode in ("_", "-"):
                self.eingabe += event.unicode.upper()

        return False

    def pruefen(self, daten):

        # Erst muss die letzte Prüfung fertig sein
        if not self.eingabe or self.online.laeuft:
            return False

        # Codes der privaten Figuren
        eigene = {e["code"]: e for e in privat.figuren()}

        self.richtig = self.eingabe in CODES or self.eingabe in eigene

        if self.eingabe in eigene:
            figur = eigene[self.eingabe]
            freischalten(daten, figur["bild"])
            self.meldung = t("{} im Inventar!").format(figur["name"])

        elif self.turm and TURM_CODE.fullmatch(self.eingabe):
            self.turm(self.eingabe)
            self.richtig = True
            self.meldung = "Turm gewählt! Spring gegen Start."

        elif self.richtig:
            funktion, self.meldung = CODES[self.eingabe]
            funktion(daten)

        else:
            # Vielleicht ein Online-Code: die Antwort holt abholen()
            self.online.starte(self.eingabe)
            self.meldung = "Prüfe Code ..."

        self.eingabe = ""

        return self.richtig

    # In jedem Bild aufrufen. True, wenn ein Online-Code etwas freigeschaltet
    # hat (dann müssen die Spielerdaten gespeichert werden)
    def abholen(self, daten):

        ergebnis = self.online.abholen()

        if ergebnis is None:
            return False

        art, skin, inhalt = ergebnis

        if art == "ok":
            try:
                datei = self.hole_skin(skin, inhalt)
            except (OSError, ValueError, pygame.error):
                datei, art = None, "skin"

        if art != "ok" or datei is None:
            self.richtig = False
            self.meldung = ONLINE_FEHLER.get(art, ONLINE_FEHLER["skin"])
            return False

        freischalten(daten, datei)
        self.richtig = True
        name = (
            t("Weihnachtsmann") if datei == "Spieler_Weihnachtsmann.png"
            else skin_namen.name_von(datei)
        )
        self.meldung = t("{} im Inventar!").format(name)

        return True

    # Die Datei im Spiel zum Skin aus dem Code; None, wenn es ihn nicht gibt
    def hole_skin(self, skin, inhalt):

        if inhalt is None:
            # Mitgeliefert (nur gesperrte) oder früher schon geholt
            return skin if skin in GESPERRT else online_codes.schon_geholt(skin)

        if not ist_skin(inhalt):
            return None

        # Erst prüfen, ob sich das Bild wirklich öffnen lässt
        bild_von(inhalt)

        return online_codes.speichere(skin, inhalt)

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

        if self.online.laeuft:
            farbe = (255, 255, 255)

        menue_grafik.schreiben(
            screen, t(self.meldung), self.schrift, farbe,
            midtop=(fenster.centerx, feld.bottom + 36)
        )

        menue_grafik.schreiben(
            screen, t("ENTER bestätigen   ESC zurück"), self.schrift,
            (205, 212, 232),
            midtop=(fenster.centerx, fenster.bottom - 52)
        )
