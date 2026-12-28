# Menü-Reiter "2 Spieler": Figuren wählen, Modus wählen, starten.

import pygame
import menue_grafik
import spielerdaten
import variabel as v

from helfer import lade_bild
from inventar import finde_skins
from zweispieler import (
    FARBEN, GOLD, STEUERUNG, daten_laden, daten_speichern
)
from zweispieler_modi import MINIGAMES, MODI

TASTEN_TEXT = ("A / D laufen, W springen", "Pfeile laufen und springen")


class ZweiReiter:

    titel = "2 Spieler"

    def __init__(self, menue):

        self.menue = menue
        # Gewählter Modus; None = die Minigame-Auswahl ist offen
        self.modus = MODI[0]
        self.minigame = MINIGAMES[0]
        # Zum Starten: die Spielschleife holt sich die Klasse ab
        self.start = None
        self.alle = []
        self.wahl = [None, None]
        self.bilder = {}
        self.rekorde = {}

    def oeffnen(self):

        self.alle = finde_skins(spielerdaten.laden()["skins"])
        daten = daten_laden()
        self.rekorde = daten["rekorde"]
        self.bilder = {name: lade_bild(name) for name in self.alle}

        gemerkt = daten["skins"] + ["", ""]

        for i in range(2):
            wunsch = self.wahl[i] or gemerkt[i]

            if wunsch not in self.alle:

                # P1 wie im Einzelspieler, P2 möglichst eine andere
                andere = [s for s in self.alle if s != self.wahl[0]]
                wunsch = v.skin if i == 0 else (andere or self.alle)[0]

                if wunsch not in self.alle:
                    wunsch = self.alle[0]

            self.wahl[i] = wunsch

    def skins(self):

        return list(self.wahl)

    def blaettern(self, spieler, richtung):

        nummer = self.alle.index(self.wahl[spieler]) + richtung
        self.wahl[spieler] = self.alle[nummer % len(self.alle)]

    def waehle_modus(self, modus):

        self.modus = modus

    def waehle_minigame(self, klasse):

        self.minigame = klasse

    def los(self):

        daten = daten_laden()
        daten["skins"] = self.skins()
        daten_speichern(daten)
        self.start = self.modus or self.minigame

    def zeichnen(self, screen):

        menue = self.menue
        mitte = v.breite // 2

        # ===== Figuren =====

        for i in range(2):
            x = mitte - 300 + i * 600
            kasten = pygame.Rect(0, 0, 250, 262)
            kasten.midtop = (x, 92)
            menue_grafik.klotz(screen, kasten, menue_grafik.STEIN, 6)
            pygame.draw.rect(screen, FARBEN[i], (x - 110, 130, 220, 6))
            menue_grafik.schreiben(
                screen, f"P{i + 1}", menue.schrift, FARBEN[i],
                midtop=(x, 104)
            )
            screen.blit(
                self.bilder[self.wahl[i]],
                self.bilder[self.wahl[i]].get_rect(midtop=(x, 132))
            )
            menue_grafik.schild_text(
                screen, TASTEN_TEXT[i], menue.klein, x, 376, FARBEN[i]
            )

            if len(self.alle) > 1:

                for text, links, richtung in (("<", -186, -1), (">", 132, 1)):
                    menue.knopf(
                        pygame.Rect(x + links, 190, 54, 60), text,
                        lambda i=i, r=richtung: self.blaettern(i, r),
                        farben=menue_grafik.GRUEN
                    )

        for text, y in (("gegen", 190), ("oder mit", 216)):
            menue_grafik.umriss_text(
                screen, text, menue.klein, GOLD, mitte, y
            )

        # ===== Modus =====

        knoepfe = [(m, m.titel) for m in MODI] + [(None, "Minigames")]

        for i, (klasse, titel) in enumerate(knoepfe):
            menue.knopf(
                pygame.Rect(mitte - 490 + i * 340, 420, 300, 56), titel,
                lambda klasse=klasse: self.waehle_modus(klasse),
                gewaehlt=self.modus is klasse
            )

        if self.modus is None:

            x = mitte - len(MINIGAMES) * 170 + 20

            for i, klasse in enumerate(MINIGAMES):
                menue.knopf(
                    pygame.Rect(x + i * 340, 496, 300, 44), klasse.titel,
                    lambda klasse=klasse: self.waehle_minigame(klasse),
                    gewaehlt=self.minigame is klasse
                )

        gewaehlt = self.modus or self.minigame
        y = 570

        for zeile in gewaehlt.ziel[:3]:
            menue_grafik.schild_text(screen, zeile, menue.klein, mitte, y)
            y += 38

        if gewaehlt.rekord and self.rekorde.get(gewaehlt.rekord):
            menue_grafik.umriss_text(
                screen, "Euer Rekord:", menue.klein, GOLD, mitte - 430, 660
            )
            menue_grafik.umriss_text(
                screen, f"{self.rekorde[gewaehlt.rekord]} m", menue.schrift,
                GOLD, mitte - 430, 685
            )

        menue.knopf(
            pygame.Rect(mitte - 180, 672, 360, 42), "Start", self.los,
            farben=menue_grafik.GRUEN
        )
