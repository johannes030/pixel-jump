# Das Inventar: Skins ansehen und wechseln.
# Jede Datei Spieler*.png (mitgeliefert, privat oder selbst gemacht) ist
# ein Skin. Gesperrte und private gibt es erst nach einem Code.

import glob
import os
import subprocess
import sys
import textwrap

import pygame
import online_codes
import privat
import skin_namen
import variabel as v

from helfer import lade_bild, pfad, text_zeichnen
from orte import BILDER, EXE, PRIVAT, SKINS, SYSTEM
from sprache import t

PRO_REIHE = 5

# Die zwei Wege zu einem neuen Skin: (Titel, Erklärung, Programm)
WERKZEUGE = (
    ("Zeichnen", "Pixel für Pixel", "skin_painter.py"),
    ("Generieren", "Aus einem Foto", "skin_generator.py")
)

# Diese Skins gibt es erst, wenn man sie freigeschaltet hat
GESPERRT = {
    "Spieler_Weihnachtsmann.png"
}

# Figuren-Karten: (Name, Spruch) für jeden Skin
KARTEN = {
    "Spieler1.png": ("Der Springer", "Einer geht noch!"),
    "Spieler_Weihnachtsmann.png": ("Weihnachtsmann", "Ho ho hoch hinaus!")
}


def finde_skins(freigeschaltet):

    namen = set()
    # Dazu die Skins, die man per Online-Code bekommen hat
    gesperrt = set(GESPERRT) | online_codes.gesperrte()

    for ordner in (BILDER, PRIVAT, SKINS):
        dateien = glob.glob(os.path.join(glob.escape(ordner), "Spieler*.png"))
        gefunden = {os.path.basename(d) for d in dateien}
        namen |= gefunden

        if ordner == PRIVAT:
            gesperrt |= gefunden

    return [
        n for n in sorted(namen)
        if n not in gesperrt or n in freigeschaltet
    ]


class Inventar:

    def __init__(self):

        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)
        self.mittel = pygame.font.Font(pfad(v.schrift_hud), 14)
        self.klein = pygame.font.Font(pfad(v.schrift_hud), 10)
        self.offen = False
        self.skins = []
        self.bilder = {}
        self.wahl = 0
        # None, 0 (Zeichnen) oder 1 (Generieren), wenn "+" gewählt wurde
        self.neu_wahl = None
        # Läuft gerade Maler oder Generator?
        self.prozess = None
        self.meldung = ""
        # Skin, bei dem auf das zweite X gewartet wird
        self.loesch_frage = None

    def oeffnen(self, freigeschaltet):

        # Bei jedem Öffnen neu suchen, so erscheinen neue Bilder sofort
        self.skins = finde_skins(freigeschaltet)
        self.bilder = {name: lade_bild(name) for name in self.skins}
        self.wahl = self.skins.index(v.skin) if v.skin in self.skins else 0
        self.offen = True
        self.neu_wahl = None
        self.meldung = ""
        self.loesch_frage = None

    # Nur selbst gemachte Skins (spielerdaten/skins) kann man löschen.
    # True, wenn dabei der getragene Skin verschwunden ist
    def loeschen(self):

        datei = self.skins[self.wahl]
        ziel = os.path.join(SKINS, datei)

        if not os.path.exists(ziel):
            self.loesch_frage = None
            self.meldung = "Diesen Skin kann man nicht löschen."
            return False

        if self.loesch_frage != datei:
            self.loesch_frage = datei
            self.meldung = "Nochmal X: wirklich löschen?"
            return False

        try:
            os.remove(ziel)
        except OSError:
            self.meldung = "Löschen ging nicht."
            return False

        skin_namen.vergiss(datei)
        getragen = datei == v.skin

        if getragen:
            v.skin = "Spieler1.png"

        wahl = self.wahl
        self.skins.remove(datei)
        self.bilder = {name: lade_bild(name) for name in self.skins}
        self.wahl = min(wahl, len(self.skins) - 1)
        self.loesch_frage = None
        self.meldung = "Skin gelöscht."

        return getragen

    # "skin" bekommt der Maler mit, wenn man einen vorhandenen bearbeitet
    def starte_werkzeug(self, datei=None, skin=None):

        datei = datei or WERKZEUGE[self.neu_wahl][2]
        umgebung = None

        # Die .exe startet sich selbst noch einmal als Werkzeug
        if EXE:
            befehl = [sys.executable, "--werkzeug", datei[:-3]]
            umgebung = dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
        else:
            befehl = [sys.executable, os.path.join(SYSTEM, datei)]

        if skin:
            befehl.append(skin)

        try:
            self.prozess = subprocess.Popen(befehl, env=umgebung)
        except OSError as fehler:
            self.meldung = t("Start ging nicht: {}").format(fehler)

        self.neu_wahl = None

    # In jedem Bild aufrufen. True, wenn das Werkzeug gerade zuging
    def aktualisieren(self, freigeschaltet):

        if self.prozess is None or self.prozess.poll() is None:
            return False

        fehler = self.prozess.returncode != 0
        self.prozess = None

        vorher = set(self.skins)
        self.oeffnen(freigeschaltet)

        # Ein neuer Skin wird gleich ausgewählt
        neue = [n for n in self.skins if n not in vorher]

        if neue:
            self.wahl = self.skins.index(neue[0])

        if fehler:
            self.meldung = "Das Programm ist mit einem Fehler beendet."

        return True

    # Gibt True zurück, wenn ein Skin angezogen wurde
    def taste(self, taste):

        # Solange ein Werkzeug offen ist, wartet das Inventar
        if self.prozess is not None:
            return False

        links = taste in (pygame.K_a, pygame.K_LEFT)
        rechts = taste in (pygame.K_d, pygame.K_RIGHT)
        hoch = taste in (pygame.K_w, pygame.K_UP)
        runter = taste in (pygame.K_s, pygame.K_DOWN)
        enter = taste in (
            pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE
        )

        # Auswahl Zeichnen oder Generieren
        if self.neu_wahl is not None:

            if taste == pygame.K_ESCAPE:
                self.neu_wahl = None
            elif links or rechts:
                self.neu_wahl = 1 - self.neu_wahl
            elif enter:
                self.starte_werkzeug()

            return False

        if taste in (pygame.K_x, pygame.K_DELETE):
            return self.wahl < len(self.skins) and self.loeschen()

        # Jede andere Taste bricht das Löschen ab
        if self.loesch_frage:
            self.loesch_frage = None
            self.meldung = ""

        # Ein Feld mehr als Skins: das Plus
        felder = len(self.skins) + 1

        if taste == pygame.K_ESCAPE:
            self.offen = False

        elif links:
            self.wahl = (self.wahl - 1) % felder

        elif rechts:
            self.wahl = (self.wahl + 1) % felder

        # Eine Reihe hoch oder runter
        elif hoch:
            if self.wahl >= PRO_REIHE:
                self.wahl -= PRO_REIHE

        elif runter:
            # Ist die Reihe darunter kürzer, geht es auf ihr letztes Feld
            if self.wahl // PRO_REIHE < (felder - 1) // PRO_REIHE:
                self.wahl = min(self.wahl + PRO_REIHE, felder - 1)

        elif taste == pygame.K_b and self.wahl < len(self.skins):
            self.meldung = ""
            self.starte_werkzeug("skin_painter.py", self.skins[self.wahl])

        elif enter and self.wahl == len(self.skins):
            self.neu_wahl = 0
            self.meldung = ""

        elif enter:
            v.skin = self.skins[self.wahl]
            return True

        return False

    def zeichnen(self, screen):

        screen.fill((25, 30, 60))

        if self.prozess is not None or self.neu_wahl is not None:
            self.zeichne_neu(screen)
            return

        text_zeichnen(
            screen, "INVENTAR", self.schrift,
            (255, 215, 0), v.breite // 2, 60
        )

        # Seite mit den Karten rund um die Auswahl
        seite = self.wahl // (PRO_REIHE * 2)
        start = seite * PRO_REIHE * 2

        for i, datei in enumerate(
            (self.skins + ["+"])[start:start + PRO_REIHE * 2]
        ):

            kasten = pygame.Rect(
                60 + (i % PRO_REIHE) * 280,
                100 + (i // PRO_REIHE) * 320,
                260, 305
            )

            self.zeichne_karte(screen, kasten, datei, start + i == self.wahl)

        if self.meldung:
            text_zeichnen(
                screen, self.meldung, self.schrift,
                (255, 120, 120), v.breite // 2, 735
            )

        text_zeichnen(
            screen, "WASD/Pfeile wählen  ENTER anziehen  B bearbeiten  X löschen  ESC zurück",
            self.schrift, (170, 180, 210), v.breite // 2, 762
        )

    # Eine Skin-Karte: oben das Bild, darunter Name und kurzer Spruch
    def zeichne_karte(self, screen, kasten, datei, gewaehlt):

        pygame.draw.rect(screen, (90, 90, 110), kasten)
        pygame.draw.rect(
            screen,
            (255, 215, 0) if gewaehlt else (170, 180, 210),
            kasten,
            6 if gewaehlt else 2
        )

        if datei == "+":
            x, y = kasten.centerx, kasten.y + 115
            pygame.draw.rect(screen, (255, 255, 255), (x - 45, y - 9, 90, 18))
            pygame.draw.rect(screen, (255, 255, 255), (x - 9, y - 45, 18, 90))
            name, spruch = "Neuer Skin", "Zeichnen oder Foto"

        else:
            screen.blit(self.bilder[datei], (kasten.x + 30, kasten.y))
            # Eigene Skins heißen Spieler_<Name>.png
            name, spruch = {**KARTEN, **privat.karten()}.get(
                datei,
                (datei[len("Spieler"):-4].lstrip("_"), "Selbst gemacht!")
            )

            # Ein Spruch von GitHub geht vor, außer bei privaten Figuren
            if datei not in privat.karten():
                spruch = skin_namen.sprueche().get(datei, spruch)

        if datei == v.skin:
            text_zeichnen(
                screen, "AKTIV", self.klein,
                (90, 230, 120), kasten.centerx, kasten.y + 20
            )

        text_zeichnen(
            screen, name, self.mittel,
            (255, 215, 0), kasten.centerx, kasten.y + 215
        )

        for nr, zeile in enumerate(textwrap.wrap(t(spruch), 23)[:2]):
            text_zeichnen(
                screen, zeile, self.klein,
                (255, 255, 255), kasten.centerx, kasten.y + 252 + nr * 20
            )

    # Seite nach dem Plus: Auswahl oder Warten
    def zeichne_neu(self, screen):

        mitte = v.breite // 2

        if self.prozess is not None:
            text_zeichnen(
                screen, "Das Fenster ist offen.", self.schrift,
                (255, 215, 0), mitte, 360
            )
            text_zeichnen(
                screen, "Schließ es, um zum Spiel zurückzukommen.",
                self.schrift, (255, 255, 255), mitte, 410
            )
            return

        text_zeichnen(
            screen, "NEUER SKIN", self.schrift, (255, 215, 0), mitte, 120
        )

        for i, (titel, erklaerung, _) in enumerate(WERKZEUGE):

            kasten = pygame.Rect(0, 0, 420, 300)
            kasten.center = (mitte - 250 + i * 500, 400)
            gewaehlt = i == self.neu_wahl

            pygame.draw.rect(screen, (90, 90, 110), kasten)
            pygame.draw.rect(
                screen,
                (255, 215, 0) if gewaehlt else (170, 180, 210),
                kasten,
                8 if gewaehlt else 2
            )
            text_zeichnen(
                screen, titel, self.schrift,
                (255, 215, 0) if gewaehlt else (255, 255, 255),
                kasten.centerx, kasten.centery - 30
            )
            text_zeichnen(
                screen, erklaerung, self.schrift,
                (200, 205, 225), kasten.centerx, kasten.centery + 30
            )

        text_zeichnen(
            screen, "A/D wählen   ENTER öffnen   ESC zurück",
            self.schrift, (170, 180, 210), mitte, 755
        )
