# Menü-Reiter "2 Spieler": Namen und Figuren wählen, Modus wählen, starten.

import pygame
import menue_grafik
import netz
import spielerdaten
import variabel as v

from helfer import lade_bild
from sprache import t
from inventar import finde_skins
from zweispieler import (
    BLASS, FARBEN, GOLD, MAX_NAME, STANDARD_TASTEN, STEUERUNG, WEISS, belege,
    daten_laden, daten_speichern, setze_tasten, speichere_tasten, tasten_name
)
from zweispieler_modi import MINIGAMES, MODI
from zweispieler_netz import Gast, Gastgeber

TASTEN_ARTEN = ("Links", "Rechts", "Springen", "Ziehen")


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
        self.namen = ["", ""]
        # Was gerade getippt wird: Name 0 oder 1, "netz" (eigener Name
        # im WLAN), "ip" (Adresse des Gastgebers), sonst None
        self.eingabe = None
        self.text = ""
        # Die Ansicht "Im WLAN spielen"
        self.wlan = False
        self.netzname = ""
        self.netzskin = None
        # Die Ansicht "Tasten ändern" und das Feld, das auf eine Taste wartet
        self.belegen = False
        self.warte = None
        # Offene Verbindung, solange auf den anderen gewartet wird
        self.lobby = None
        # Fertig verbunden: die Spielschleife holt das ab
        self.netz_start = None
        self.adresse = ""

    def oeffnen(self):

        self.alle = finde_skins(spielerdaten.laden()["skins"])
        daten = daten_laden()
        self.rekorde = daten["rekorde"]
        self.namen = daten["namen"]
        self.eingabe = None
        self.belegen = False
        self.warte = None
        self.netzname = daten["netzname"]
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

        if self.netzskin not in self.alle:
            gemerkt = daten["netzskin"]
            self.netzskin = (
                gemerkt if gemerkt in self.alle else self.wahl[0]
            )

    def skins(self):

        return list(self.wahl)

    def blaettern(self, spieler, richtung):

        nummer = self.alle.index(self.wahl[spieler]) + richtung
        self.wahl[spieler] = self.alle[nummer % len(self.alle)]

    def waehle_modus(self, modus):

        self.modus = modus

    def waehle_minigame(self, klasse):

        self.minigame = klasse

    def tippe_name(self, spieler):

        self.eingabe = spieler

    # Eingabe beenden und den Namen merken
    def fertig(self):

        if self.eingabe is None:
            return

        was, self.eingabe = self.eingabe, None

        # Ein Klick bricht das Warten auf eine Taste nur ab
        if was == "taste":
            self.warte = None
            return

        if was == "ip":

            if self.text:
                self.beitreten(self.text)

            return

        if was == "netz":
            self.netzname = self.netzname.strip()
        else:
            self.namen[was] = self.namen[was].strip()

        daten = daten_laden()
        daten["namen"] = list(self.namen)
        daten["netzname"] = self.netzname
        daten_speichern(daten)

    # Tasten beim Tippen eines Namens: keine davon löst sonst etwas aus
    def taste(self, event):

        i = self.eingabe

        if i == "taste":

            if event.key == pygame.K_ESCAPE or belege(*self.warte, event.key):
                self.eingabe = self.warte = None
                self.menue.meldung = ""
            else:
                self.menue.meldung = "Diese Taste geht nicht."

            return

        if i == "ip":

            if event.key == pygame.K_ESCAPE:
                self.eingabe = None
            elif event.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
                self.fertig()
            elif event.key == pygame.K_BACKSPACE:
                self.text = self.text[:-1]
            elif event.unicode and event.unicode in "0123456789.":
                self.text = (self.text + event.unicode)[:15]

            return

        name = self.netzname if i == "netz" else self.namen[i]

        if event.key in (pygame.K_ESCAPE, pygame.K_RETURN, pygame.K_KP_ENTER):
            self.fertig()

        elif event.key == pygame.K_BACKSPACE:
            self._setze_name(i, name[:-1])

        elif (
            len(name) < MAX_NAME
            and self.darstellbar(event.unicode)
            and (name or event.unicode != " ")
        ):
            self._setze_name(i, name + event.unicode)

    def _setze_name(self, i, name):

        if i == "netz":
            self.netzname = name
        else:
            self.namen[i] = name

    # Nur Zeichen, die die Pixel-Schrift auch malen kann
    def darstellbar(self, zeichen):

        if len(zeichen) != 1 or not zeichen.isprintable():
            return False

        if ord(zeichen) > 0xFFFF:
            return False

        return self.menue.schrift.metrics(zeichen)[0] is not None

    def los(self):

        self.fertig()
        daten = daten_laden()
        daten["skins"] = self.skins()
        daten_speichern(daten)
        self.start = self.modus or self.minigame

    # ===== Über WLAN =====

    def zeige_wlan(self, an):

        self.abbrechen()
        self.eingabe = None
        self.wlan = an
        self.menue.meldung = ""
        self.menue.wahl = 0

    def merke_netzskin(self):

        self.fertig()
        daten = daten_laden()
        daten["netzskin"] = self.netzskin
        daten_speichern(daten)

    def eroeffnen(self):

        self.abbrechen()
        self.merke_netzskin()
        self.menue.meldung = ""
        self.lobby = Gastgeber(self.netzname)
        self.adresse = netz.eigene_adresse()

    def beitreten(self, ziel=""):

        self.abbrechen()
        self.merke_netzskin()
        self.menue.meldung = ""
        self.lobby = Gast(self.netzname, self.netzskin, ziel)

    def tippe_adresse(self):

        self.abbrechen()
        self.eingabe = "ip"
        self.text = ""
        self.menue.meldung = ""

    def abbrechen(self):

        if self.lobby:
            self.lobby.schliessen()
            self.lobby = None

    # In jedem Bild, solange das Menü offen ist
    def aktualisieren(self):

        if not self.lobby:
            return

        verbunden = self.lobby.lesen()

        if self.lobby.fehler:
            self.menue.meldung = self.lobby.fehler
            self.abbrechen()

        elif verbunden:
            lobby, self.lobby = self.lobby, None
            modus = self.modus or self.minigame
            skins = [self.netzskin, self.netzskin]
            namen = (self.netzname, lobby.partner_name)

            # Die Figur des Gasts nur, wenn es sie hier auch gibt
            if lobby.gastgeber:
                skins[1] = (
                    lobby.partner_skin if lobby.partner_skin in self.alle
                    else self.wahl[1]
                )

            self.netz_start = (lobby, modus, skins, namen)

    # Eingabefeld für den Namen, anklickbar
    def namensfeld(self, screen, i, x):

        menue = self.menue
        rect = pygame.Rect(x - 112, 100, 224, 36)
        aktiv = self.eingabe == i
        menue.knopf(
            rect, "", lambda: self.tippe_name(i),
            farben=menue_grafik.ORANGE if aktiv else None
        )
        screen.fill(menue_grafik.SCHATTEN, rect.inflate(-10, -10))

        if i == "netz":
            text, farbe, leer = self.netzname, FARBEN[0], "Dein Name"
        else:
            text, farbe, leer = self.namen[i], FARBEN[i], f"P{i + 1}"

        if aktiv:
            # Blinkender Strich hinter dem Text
            if pygame.time.get_ticks() // 500 % 2 == 0:
                text += "_"
            else:
                text += " "
        elif not text:
            text, farbe = t(leer), BLASS

        menue_grafik.schreiben(
            screen, text, menue.schrift, WEISS if aktiv else farbe,
            center=rect.center
        )

    # Die drei Modus-Knöpfe, darunter die Minigames
    def zeichne_modi(self):

        menue = self.menue
        mitte = v.breite // 2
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

    def zeichne_wlan(self, screen):

        menue = self.menue
        mitte = v.breite // 2

        menue.knopf(
            pygame.Rect(30, 92, 235, 46), "< Zurück",
            lambda: self.zeige_wlan(False)
        )

        kasten = pygame.Rect(0, 0, 250, 262)
        kasten.midtop = (mitte, 92)
        menue_grafik.klotz(screen, kasten, menue_grafik.STEIN, 6)
        pygame.draw.rect(screen, FARBEN[0], (mitte - 110, 142, 220, 6))
        self.namensfeld(screen, "netz", mitte)
        bild = self.bilder[self.netzskin]
        screen.blit(bild, bild.get_rect(midtop=(mitte, 148)))

        if len(self.alle) > 1:

            def blaettern(richtung):
                nummer = self.alle.index(self.netzskin) + richtung
                self.netzskin = self.alle[nummer % len(self.alle)]

            for text, links, richtung in (("<", -186, -1), (">", 132, 1)):
                menue.knopf(
                    pygame.Rect(mitte + links, 190, 54, 60), text,
                    lambda r=richtung: blaettern(r),
                    farben=menue_grafik.GRUEN
                )

        for text, x, y, farbe in (
            ("Eröffnen: du bist P1", -440, 200, FARBEN[0]),
            ("Beitreten: du bist P2", -440, 244, FARBEN[1]),
            ("Beide im selben WLAN", 440, 200, GOLD),
            ("Wer eröffnet, wählt den Modus", 440, 244, WEISS)
        ):
            menue_grafik.schild_text(
                screen, text, menue.klein, mitte + x, y, farbe
            )

        menue_grafik.schild_text(
            screen, "Tasten änderst du im 2-Spieler-Menü", menue.klein,
            mitte, 382
        )

        if self.lobby:
            text = (
                t("Warte auf den Mitspieler. Deine Adresse: {}").format(
                    self.adresse
                )
                if self.lobby.gastgeber else t("Suche das Spiel ...")
            )
            menue_grafik.schild_text(
                screen, text, menue.klein, mitte, 600, GOLD
            )

            if self.lobby.gastgeber:
                self.zeichne_modi()

            menue.knopf(
                pygame.Rect(mitte - 160, 672, 320, 42), "Abbrechen",
                self.abbrechen, farben=menue_grafik.ROT
            )
            return

        self.zeichne_modi()

        if self.eingabe == "ip":
            menue_grafik.schild_text(
                screen,
                t("Adresse des Gastgebers: {}").format(self.text + "_"),
                menue.klein, mitte, 692
            )
        else:

            for text, x, aktion in (
                ("Spiel eröffnen", -500, self.eroeffnen),
                ("Spiel suchen", -160, self.beitreten),
                ("Adresse eingeben", 180, self.tippe_adresse)
            ):
                menue.knopf(
                    pygame.Rect(mitte + x, 672, 320, 42), text, aktion,
                    farben=menue_grafik.GRUEN
                )

        y = 570

        for zeile in (self.modus or self.minigame).ziel[:3]:
            menue_grafik.schild_text(screen, zeile, menue.klein, mitte, y)
            y += 38

    # ===== Tasten ändern =====

    def zeige_tasten(self, an):

        self.fertig()
        self.belegen = an
        self.menue.meldung = ""
        self.menue.wahl = 0

    def warte_auf(self, figur, nummer):

        self.fertig()
        self.eingabe = "taste"
        self.warte = (figur, nummer)
        self.menue.meldung = ""

    def standard_tasten(self):

        self.fertig()
        setze_tasten(STANDARD_TASTEN)
        speichere_tasten()

    def zeichne_tasten(self, screen):

        menue = self.menue
        mitte = v.breite // 2

        for i in range(2):
            x = mitte - 330 + i * 660
            menue_grafik.schild_text(
                screen, self.namen[i] or f"P{i + 1}", menue.schrift, x, 130,
                FARBEN[i]
            )

            for n, art in enumerate(TASTEN_ARTEN):
                y = 190 + n * 92
                menue_grafik.schild_text(
                    screen, art, menue.klein, x - 160, y + 26, WEISS
                )
                aktiv = self.warte == (i, n)
                menue.knopf(
                    pygame.Rect(x - 40, y, 270, 54),
                    "Taste drücken" if aktiv else tasten_name(STEUERUNG[i][n]),
                    lambda i=i, n=n: self.warte_auf(i, n),
                    farben=menue_grafik.ORANGE if aktiv else None
                )

        menue_grafik.schild_text(
            screen, "Feld anklicken, dann die neue Taste drücken",
            menue.klein, mitte, 590, GOLD
        )
        menue.knopf(
            pygame.Rect(mitte - 340, 640, 320, 46), "Standard",
            self.standard_tasten
        )
        menue.knopf(
            pygame.Rect(mitte + 20, 640, 320, 46), "Fertig",
            lambda: self.zeige_tasten(False), farben=menue_grafik.GRUEN
        )

    def zeichnen(self, screen):

        menue = self.menue
        mitte = v.breite // 2

        if self.belegen:
            self.zeichne_tasten(screen)
            return

        if self.wlan:
            self.zeichne_wlan(screen)
            return

        # ===== Figuren =====

        for i in range(2):
            x = mitte - 300 + i * 600
            kasten = pygame.Rect(0, 0, 250, 262)
            kasten.midtop = (x, 92)
            menue_grafik.klotz(screen, kasten, menue_grafik.STEIN, 6)
            pygame.draw.rect(screen, FARBEN[i], (x - 110, 142, 220, 6))
            self.namensfeld(screen, i, x)
            screen.blit(
                self.bilder[self.wahl[i]],
                self.bilder[self.wahl[i]].get_rect(midtop=(x, 148))
            )
            menue_grafik.schild_text(
                screen,
                t("{} / {} laufen, {} springen").format(
                    *map(tasten_name, STEUERUNG[i][:3])
                ),
                menue.klein, x, 376, FARBEN[i]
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

        for text, y in (("Namen ändern:", 278), ("oben anklicken", 302)):
            menue_grafik.umriss_text(
                screen, text, menue.klein, WEISS, mitte, y
            )

        # ===== Modus =====

        self.zeichne_modi()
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
        menue.knopf(
            pygame.Rect(mitte - 580, 672, 340, 42), "Tasten ändern",
            lambda: self.zeige_tasten(True)
        )
        menue.knopf(
            pygame.Rect(mitte + 240, 672, 340, 42), "Im WLAN spielen",
            lambda: self.zeige_wlan(True)
        )
