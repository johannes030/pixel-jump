# Das Einstellungsmenü: Werte ändern, anwenden und speichern.
# Gespeichert wird nur, was vom Standard abweicht (einstellungen.json).

import json

import pygame
import variabel as v
from sprache import t

from helfer import pfad, text_zeichnen, LAUF_TASTEN, SPRUNG_TASTEN

DATEI = "einstellungen.json"

# Absichtlich nichts, was das Spiel leichter oder schwerer macht.
# Name in variabel.py, Beschriftung, kleinster Wert, größter Wert, Schritt
PUNKTE = [
    ("musik_lautstaerke", "Musik", 0, 100, 10),
    ("effekt_lautstaerke", "Effekte", 0, 100, 10),
    ("ton_an", "Ton", False, True, None),
    ("vollbild", "Vollbild", False, True, None),
    ("mode", "Design", None, None, None),
    ("tasten_laufen", "Laufen", None, None, None),
    ("taste_springen", "Springen", None, None, None),
    ("sprache", "Sprache", None, None, None)
]

# Werte, bei denen man aus einer Liste wählt
AUSWAHL = {
    "mode": ("light", "dark"),
    "tasten_laufen": tuple(LAUF_TASTEN),
    "taste_springen": tuple(SPRUNG_TASTEN),
    "sprache": ("en", "de")
}


class Einstellungen:

    def __init__(self, effekte):

        self.effekte = effekte
        self.offen = False
        self.zeile = 0
        # Die Spielschleife startet dann das Tutorial
        self.tutorial_gewuenscht = False

        # Werte aus variabel.py merken, bevor etwas geändert wird
        self.standard = {p[0]: getattr(v, p[0]) for p in PUNKTE}

        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)

        self.laden()
        self.anwenden()

    def laden(self):

        try:
            with open(pfad(DATEI), encoding="utf-8") as datei:
                daten = json.load(datei)

        except (OSError, ValueError):
            return

        for name, standard in self.standard.items():

            # Nur Werte mit passender Art übernehmen
            if (
                name in daten
                and type(daten[name]) is type(standard)
                and (name not in AUSWAHL or daten[name] in AUSWAHL[name])
            ):
                setattr(v, name, daten[name])

    def speichern(self):

        geaendert = {
            name: getattr(v, name)
            for name, standard in self.standard.items()
            if getattr(v, name) != standard
        }

        try:
            with open(pfad(DATEI), "w", encoding="utf-8") as datei:
                json.dump(geaendert, datei)

        except OSError as fehler:
            print("Einstellungen nicht gespeichert:", fehler)

    def anwenden(self):

        self.effekte.einstellen(
            v.musik_lautstaerke / 100,
            v.effekt_lautstaerke / 100,
            v.ton_an
        )

    def aendern(self, richtung):

        name, _, klein, gross, schritt = PUNKTE[self.zeile]

        if name in AUSWAHL:
            werte = AUSWAHL[name]
            neu = (werte.index(getattr(v, name)) + richtung) % len(werte)
            setattr(v, name, werte[neu])

        elif name in ("ton_an", "vollbild"):
            setattr(v, name, not getattr(v, name))

        else:
            wert = getattr(v, name) + richtung * schritt
            wert = max(klein, min(gross, wert))
            setattr(v, name, round(wert, 2))

        self.anwenden()

    def taste(self, taste):

        # Zwei Zeilen mehr als Werte: "Alles zurücksetzen" und Tutorial
        anzahl = len(PUNKTE) + 2

        if taste in (pygame.K_ESCAPE, pygame.K_q):
            self.schliessen()

        elif taste in (pygame.K_w, pygame.K_UP):
            self.zeile = (self.zeile - 1) % anzahl

        elif taste in (pygame.K_s, pygame.K_DOWN):
            self.zeile = (self.zeile + 1) % anzahl

        elif self.zeile == len(PUNKTE):

            if taste in (
                pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE
            ):

                for name, standard in self.standard.items():
                    setattr(v, name, standard)

                self.anwenden()

        elif self.zeile == len(PUNKTE) + 1:

            if taste in (
                pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE
            ):
                self.tutorial_gewuenscht = True
                self.schliessen()

        elif taste in (pygame.K_a, pygame.K_LEFT):
            self.aendern(-1)

        elif taste in (pygame.K_d, pygame.K_RIGHT):
            self.aendern(1)

    def schliessen(self):

        self.offen = False
        self.speichern()

    def wert_text(self, name):

        wert = getattr(v, name)

        if name in ("ton_an", "vollbild"):
            return t("An" if wert else "Aus")

        if name == "mode":
            return t("Hell" if wert == "light" else "Dunkel")

        if name == "sprache":
            return "English" if wert == "en" else "Deutsch"

        if name == "tasten_laufen":
            return t(LAUF_TASTEN[wert][0])

        if name == "taste_springen":
            return t(SPRUNG_TASTEN[wert][0])

        if name.endswith("lautstaerke"):
            return f"{wert} %"

        return str(wert)

    def zeichnen(self, screen):

        screen.fill((25, 30, 60))

        text_zeichnen(
            screen, "EINSTELLUNGEN", self.schrift,
            (255, 215, 0), v.breite // 2, 80
        )

        zeilen = [
            f"{t(beschriftung)}:  < {self.wert_text(name)} >"
            for name, beschriftung, *_ in PUNKTE
        ]
        zeilen.append("Alles zurücksetzen (ENTER)")
        zeilen.append("Tutorial starten (ENTER)")

        for i, zeile in enumerate(zeilen):

            farbe = (255, 215, 0) if i == self.zeile else (255, 255, 255)

            text_zeichnen(
                screen, zeile, self.schrift,
                farbe, v.breite // 2, 170 + i * 55
            )

        text_zeichnen(
            screen,
            "WASD/Pfeile wählen und ändern   ESC zurück",
            self.schrift, (170, 180, 210), v.breite // 2, 720
        )
