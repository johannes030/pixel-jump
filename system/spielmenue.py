# Das Menü (Schild "Menü"), aufgeteilt in Reiter.
#
# Ein neuer Reiter ist eine Klasse mit "titel", zeichnen(screen) und bei
# Bedarf oeffnen() und ereignis(event). Knöpfe legt er mit
# self.menue.knopf() an: die gehen dann mit Maus und Tastatur.
# Zum Schluss nur noch in SpielMenue.__init__ in die Liste eintragen.

import os
import subprocess
import sys

import pygame
import bestzeiten
import level_daten
import turm_daten
import vollbild
import menue_grafik
import variabel as v

from anzeige import zeit_text
from codes import CodeFenster
from level_nachladen import Nachladen
from online_level import OnlineReiter
from online_skins import OnlineSkinReiter
from turm_reiter import TurmAnsicht
from helfer import pfad
from himmel import Himmel
from orte import EXE, SYSTEM
from sprache import t
from zweispieler_reiter import ZweiReiter

PRO_SEITE = 5
GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
BLASS = (165, 170, 185)
# Schwierigkeit der eingebauten Level: (bis zu welcher Nummer, Stufe).
# Eine "stufe" in der Level-Datei geht vor, ohne beides gilt "Extrem"
STUFEN = ((3, "Leicht"), (7, "Mittel"), (10, "Schwer"), (16, "Extrem"))


# Datei-Fenster von Windows; "" bei Abbruch
def datei_waehlen():

    import tkinter
    from tkinter import filedialog

    fenster = tkinter.Tk()
    fenster.withdraw()
    fenster.attributes("-topmost", True)

    try:
        return filedialog.askopenfilename(
            parent=fenster,
            title=t("Level-Datei laden"),
            filetypes=[("Level (*.json)", "*.json")]
        ) or ""
    finally:
        fenster.destroy()


# Reiter 1: Endlos oder Level, und welches Level
class SpielenReiter:

    titel = "Spielen"

    def __init__(self, menue):

        self.menue = menue
        # "endlos" oder "level"
        self.modus = "endlos"
        # Datei des gewählten Levels
        self.gewaehlt = None
        self.eingebaute = level_daten.eingebaute()
        # Die .exe holt diese Level erst aus dem Netz
        self.nachladen = Nachladen()
        self.eigene = []
        self.seite = 0
        # Seite der eingebauten Level
        self.seite_eingebaut = 0
        # Level, bei dem gerade "Wirklich?" steht
        self.loesch_frage = None
        # Läuft gerade der Editor?
        self.prozess = None
        # Kleine Level-Bilder, nach Datei gemerkt
        self.bilder = {}
        # Bestzeiten nach Datei
        self.zeiten = {}
        self.szene = menue_grafik.SpringerSzene()

    def oeffnen(self):

        self.menue.turm.oeffnen()

        # Bei jedem Öffnen neu lesen
        self.nachladen.starte()
        self.eingebaute = level_daten.eingebaute()
        self.eigene = level_daten.liste()
        self.loesch_frage = None
        self.bilder = {}
        self.lies_zeiten()

        dateien = [
            d for d, l in self.eingebaute + self.eigene
            if level_daten.spielbar(l)
        ]

        if self.gewaehlt not in dateien:
            self.gewaehlt = dateien[0] if dateien else None

        # Die Seite mit dem gewählten Level zeigen
        fest = [d for d, _ in self.eingebaute]

        if self.gewaehlt in fest:
            self.seite_eingebaut = fest.index(self.gewaehlt) // PRO_SEITE

    def lies_zeiten(self):

        self.zeiten = {
            d: bestzeiten.beste(d, l)
            for d, l in self.eingebaute + self.eigene if l
        }

    # Das gewählte Level frisch von der Platte; None, wenn es nicht geht
    def level(self):

        if self.gewaehlt is None:
            return None

        level = level_daten.laden(self.gewaehlt)

        return level if level_daten.spielbar(level) else None

    def waehle_modus(self, modus):

        self.modus = modus
        self.menue.turm.abbrechen()
        self.menue.turm.eingabe = None
        self.menue.meldung = ""

    # Taste X / Entf: das gewählte eigene Level, wenn man es gerade sieht
    def loeschen_gewaehlt(self):

        if self.modus != "level" or self.gewaehlt is None:
            return

        eigene = [d for d, _ in self.eigene]

        if self.gewaehlt not in eigene:
            self.menue.meldung = "Dieses Level kann man nicht löschen."
        elif eigene.index(self.gewaehlt) // PRO_SEITE == self.seite:
            self.loeschen(self.gewaehlt)

    # Erst beim zweiten Klick wird wirklich gelöscht
    def loeschen(self, datei):

        if self.loesch_frage != datei:
            self.loesch_frage = datei
            return

        geloescht = level_daten.loeschen(datei)
        self.oeffnen()
        self.menue.meldung = "" if geloescht else "Löschen ging nicht."

    def waehle(self, datei, level):

        self.loesch_frage = None

        if level_daten.spielbar(level):
            self.gewaehlt = datei
            self.menue.meldung = ""
        else:
            self.menue.meldung = (
                "Diese Datei ist kaputt." if level is None
                else "Dem Level fehlt Start oder Ziel."
            )

    def laden(self):

        # Sonst läge das Datei-Fenster hinter dem Spiel
        vollbild.setze(False)

        try:
            quelle = datei_waehlen()
        except Exception as fehler:
            # tkinter kann auf manchen Rechnern fehlen oder streiken
            self.menue.meldung = t("Start ging nicht: {}").format(fehler)
            return

        # Was während des Fensters gedrückt wurde, gilt nicht mehr
        pygame.event.clear()

        if not quelle:
            return

        datei, grund = level_daten.importieren(quelle)

        if datei is None:
            self.menue.meldung = grund
            return

        self.oeffnen()
        self.waehle(datei, level_daten.laden(datei))
        self.seite = [d for d, _ in self.eigene].index(datei) // PRO_SEITE

    def starte_editor(self, datei=None):

        umgebung = None

        # Die .exe startet sich selbst noch einmal als Werkzeug
        if EXE:
            befehl = [sys.executable, "--werkzeug", "level_editor"]
            umgebung = dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
        else:
            befehl = [sys.executable, os.path.join(SYSTEM, "level_editor.py")]

        if datei:
            befehl.append(datei)

        try:
            self.prozess = subprocess.Popen(befehl, env=umgebung)
        except OSError as fehler:
            self.menue.meldung = t("Start ging nicht: {}").format(fehler)

    # In jedem Bild: Editor zugemacht, dann Liste neu lesen
    def aktualisieren(self):

        self.menue.turm.aktualisieren()

        if self.nachladen.abholen():
            self.oeffnen()

        if self.prozess is None or self.prozess.poll() is None:
            return

        fehler = self.prozess.returncode != 0
        self.prozess = None
        self.oeffnen()

        if fehler:
            self.menue.meldung = "Das Programm ist mit einem Fehler beendet."

    # Eine Level-Karte: oben das kleine Bild, darunter der Name
    def karte(self, rect, datei, level, name, unter="", blass=False):

        menue = self.menue
        gewaehlt = self.gewaehlt == datei
        menue.knopf(
            rect, "", lambda: self.waehle(datei, level), gewaehlt=gewaehlt
        )

        groesse = (rect.width - 24, rect.height - 68)

        if datei not in self.bilder:
            self.bilder[datei] = menue_grafik.level_bild(
                level, groesse, menue.schrift
            )

        screen = menue.screen
        # Dunkler Rahmen um das Bild
        screen.fill(
            menue_grafik.SCHATTEN,
            (rect.x + 9, rect.y + 9, groesse[0] + 6, groesse[1] + 6)
        )
        screen.blit(self.bilder[datei], (rect.x + 12, rect.y + 12))

        zeit = self.zeiten.get(datei)

        if zeit is not None:
            menue_grafik.schild_text(
                screen, zeit_text(zeit), menue.klein,
                rect.centerx, rect.y + 28, GOLD
            )

        farbe = BLASS if blass else WEISS

        # Lange Namen werden kleiner geschrieben und notfalls gekürzt
        schrift = menue.schrift

        if schrift.size(name)[0] > rect.width - 18:
            schrift = menue.klein

        while name and schrift.size(name)[0] > rect.width - 18:
            name = name[:-1]

        menue_grafik.schreiben(
            screen, name, schrift, farbe,
            midtop=(rect.centerx, rect.bottom - (51 if unter else 40))
        )

        if unter:
            menue_grafik.schreiben(
                screen, unter, menue.klein,
                WEISS if gewaehlt else GOLD,
                midtop=(rect.centerx, rect.bottom - 26)
            )

    # Nur in der .exe und nur, wenn GitHub eine neuere hat
    def zeichne_update(self):

        update = self.menue.update

        if update is None or update.neu is None:
            return

        if update.laedt:
            text = t("Lade ... {} %").format(update.prozent)
        else:
            text = "Neue Version laden"

        self.menue.knopf(
            pygame.Rect(30, 92, 235, 52), text, update.laden,
            farben=menue_grafik.GRUEN
        )

        if update.fehler:
            self.menue.meldung = update.fehler

    def datei_fenster(self, speichern):

        import tkinter
        from tkinter import filedialog

        # Sonst läge das Datei-Fenster hinter dem Spiel
        vollbild.setze(False)
        fenster = None

        try:
            fenster = tkinter.Tk()
            fenster.withdraw()
            fenster.attributes("-topmost", True)
            arten = [("Geister (*.pjgeister)", "*" + bestzeiten.ENDUNG)]

            if speichern:
                return filedialog.asksaveasfilename(
                    parent=fenster, filetypes=arten,
                    initialfile="meine_geister" + bestzeiten.ENDUNG,
                    defaultextension=bestzeiten.ENDUNG
                ) or ""

            return filedialog.askopenfilename(
                parent=fenster, filetypes=arten
            ) or ""

        except Exception as fehler:
            self.menue.meldung = t("Start ging nicht: {}").format(fehler)
            return ""

        finally:
            if fenster:
                fenster.destroy()

            pygame.event.clear()

    def geister_speichern(self):

        ziel = self.datei_fenster(True)

        if not ziel:
            return

        anzahl, fehler = bestzeiten.exportiere(
            ziel, turm_daten.lade_name() or "?",
            [l for _, l in self.eingebaute + self.eigene if l]
        )
        self.menue.meldung = fehler or t("{} Geister gespeichert.").format(
            anzahl
        )

    def geister_laden(self):

        quelle = self.datei_fenster(False)

        if not quelle:
            return

        name, anzahl, fehler = bestzeiten.importiere(quelle)
        self.menue.meldung = fehler or t("{} Geister von {} geladen.").format(
            anzahl, name
        )

    # Haken je Freund, der im gewählten Level einen Geist hat
    def zeichne_freunde(self, screen):

        menue = self.menue
        level = self.level()

        if level is None:
            return

        aus = turm_daten.geister_aus()

        for i, geist in enumerate(bestzeiten.freunde(level)):
            name = geist["name"]
            an = name.casefold() not in aus
            menue.knopf(
                pygame.Rect(v.breite // 2 - 600 + i * 244, 710, 232, 26), "",
                lambda name=name: turm_daten.schalte_geist(name),
                gewaehlt=an
            )
            menue_grafik.schreiben(
                screen,
                t("Geist {}: {}").format(name, t("An" if an else "Aus")),
                menue.klein,
                center=(v.breite // 2 - 484 + i * 244, 723)
            )

    # Fünf eingebaute Level je Seite, mit Pfeilen links und rechts
    def zeichne_eingebaute(self, screen):

        menue = self.menue
        mitte = v.breite // 2
        seiten = max(1, (len(self.eingebaute) + PRO_SEITE - 1) // PRO_SEITE)
        self.seite_eingebaut %= seiten
        start = self.seite_eingebaut * PRO_SEITE
        sichtbar = self.eingebaute[start:start + PRO_SEITE]

        titel = t("Level")

        if seiten > 1:
            titel += f"  {self.seite_eingebaut + 1}/{seiten}"

        menue_grafik.schild_text(
            screen, titel, menue.klein, mitte, 174, GOLD
        )

        if not sichtbar:
            menue_grafik.schild_text(
                screen,
                "Lade Level ..." if self.nachladen.laedt
                else "Für diese Level braucht es einmal Internet.",
                menue.klein, mitte, 290
            )

        # Die letzte, nicht volle Seite steht mittig
        x = mitte - (len(sichtbar) * 262 - 12) // 2

        for i, (datei, level) in enumerate(sichtbar):

            nummer = start + i + 1
            stufe = level.get("stufe") or next(
                (s for bis, s in STUFEN if nummer <= bis), "Extrem"
            )

            self.karte(
                pygame.Rect(x + i * 262, 196, 250, 185), datei, level,
                t(level["name"]), f"{nummer} - {t(stufe)}"
            )

        if seiten > 1:

            def blaettern(richtung):
                self.seite_eingebaut += richtung

            for text, links, richtung in (
                ("<", 30, -1), (">", v.breite - 86, 1)
            ):
                menue.knopf(
                    pygame.Rect(links, 258, 56, 62), text,
                    lambda richtung=richtung: blaettern(richtung),
                    farben=menue_grafik.GRUEN
                )

    def zeichnen(self, screen):

        menue = self.menue
        mitte = v.breite // 2

        for i, (modus, text) in enumerate(
            (("endlos", "Endlos-Modus"), ("level", "Level-Modus"))
        ):
            menue.knopf(
                pygame.Rect(mitte - 465 + i * 320, 92, 290, 52), text,
                lambda modus=modus: self.waehle_modus(modus),
                gewaehlt=self.modus == modus
            )

        menue.knopf(
            pygame.Rect(mitte + 175, 92, 290, 52), "Turm-Duell",
            lambda: self.waehle_modus("turm"), gewaehlt=self.modus == "turm"
        )
        self.zeichne_update()

        if self.modus == "turm":
            menue.turm.zeichnen(screen)
            return

        if self.modus == "endlos":
            menue_grafik.schild_text(
                screen, "Das Start-Schild startet das Endlosspiel.",
                menue.klein, mitte, 188
            )
            self.szene.zeichnen(screen)
            return

        # ===== Eingebaute Level =====

        self.zeichne_eingebaute(screen)

        menue.knopf(
            pygame.Rect(mitte - 465, 152, 290, 38), "Geister speichern",
            self.geister_speichern
        )
        menue.knopf(
            pygame.Rect(mitte + 175, 152, 290, 38), "Geister laden",
            self.geister_laden
        )
        self.zeichne_freunde(screen)

        # ===== Eigene Level =====

        menue_grafik.schild_text(
            screen, "Eigene Level", menue.klein, mitte, 408, GOLD
        )

        seiten = max(1, (len(self.eigene) + PRO_SEITE - 1) // PRO_SEITE)
        self.seite %= seiten
        start = self.seite * PRO_SEITE
        sichtbar = self.eigene[start:start + PRO_SEITE]

        if not sichtbar:
            menue_grafik.schild_text(
                screen, "Noch keine eigenen Level.", menue.klein, mitte, 510
            )

        x = mitte - len(sichtbar) * 120 + 10

        for nr, (datei, level) in enumerate(sichtbar):

            if level is None:
                name = t("{} (kaputt)").format(os.path.basename(datei)[:-5])
            else:
                name = level["name"]

            self.karte(
                pygame.Rect(x + nr * 240, 432, 220, 134), datei, level,
                name, blass=not level_daten.spielbar(level)
            )
            menue.knopf(
                pygame.Rect(x + nr * 240, 574, 220, 34), "Bearbeiten",
                lambda datei=datei: self.starte_editor(datei)
            )

            fragt = self.loesch_frage == datei
            menue.knopf(
                pygame.Rect(x + nr * 240, 616, 220, 34),
                "Wirklich?" if fragt else "Löschen",
                lambda datei=datei: self.loeschen(datei),
                farben=menue_grafik.ROT if fragt else None
            )

        def blaettern():
            self.seite += 1
            self.loesch_frage = None

        menue.knopf(
            pygame.Rect(mitte - 450, 662, 360, 42), "Datei laden ...",
            self.laden, farben=menue_grafik.GRUEN
        )
        menue.knopf(
            pygame.Rect(mitte - 60, 662, 360, 42), "+ Neues Level",
            self.starte_editor, farben=menue_grafik.GRUEN
        )

        if seiten > 1:
            menue.knopf(
                pygame.Rect(mitte + 330, 662, 160, 42),
                f"{self.seite + 1}/{seiten} >", blaettern
            )


# Reiter 2: Codes eingeben
class CodeReiter:

    titel = "Code"

    def __init__(self, menue):

        self.menue = menue
        self.fenster = CodeFenster()

    def oeffnen(self):

        self.fenster.oeffnen()

    def zeichnen(self, screen):

        self.fenster.zeichnen(screen)


class SpielMenue:

    def __init__(self):

        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 18)
        self.klein = pygame.font.Font(pfad(v.schrift_hud), 14)
        # Die Spielschleife setzt das Update ein (im Tutorial bleibt es None)
        self.update = None
        self.turm = TurmAnsicht(self)
        self.spielen = SpielenReiter(self)
        self.code = CodeReiter(self)
        self.code.fenster.turm = self.waehle_turm
        self.online = OnlineReiter(self)
        self.zwei = ZweiReiter(self)
        self.online_skins = OnlineSkinReiter(self)
        # Neue Reiter hinten anhängen: das Tutorial zählt die vorderen ab
        self.reiter = [
            self.spielen, self.zwei, self.online, self.code, self.online_skins
        ]
        self.nummer = 0
        self.offen = False
        self.meldung = ""
        # (Rechteck, Aktion) der Knöpfe im letzten Bild
        self.knoepfe = []
        # Mit der Tastatur gewählter Knopf
        self.wahl = 0
        # Derselbe Himmel mit Boden wie auf der Startoberfläche
        self.himmel = Himmel()

    @property
    def aktuell(self):

        return self.reiter[self.nummer]

    @property
    def codes_offen(self):

        return self.aktuell is self.code

    # Gerade wird Text getippt: Buchstaben sind dann keine Kürzel
    @property
    def tippt(self):

        return (
            self.codes_offen or self.zwei.eingabe is not None
            or self.turm.eingabe is not None
        )

    # Solange der Editor offen ist, wartet das Menü
    @property
    def wartet(self):

        return self.spielen.prozess is not None

    # Ein Turm-Code wurde im Code-Fenster eingegeben
    def waehle_turm(self, code):

        self.turm.waehle(code)
        self.spielen.modus = "turm"

    def oeffnen(self):

        self.offen = True
        self.meldung = ""
        self.zeige(self.nummer)

    def zeige(self, nummer):

        self.turm.abbrechen()
        self.turm.eingabe = None
        self.zwei.abbrechen()
        self.nummer = nummer % len(self.reiter)
        self.meldung = ""
        self.knoepfe = []
        self.wahl = 0
        self.aktuell.oeffnen()

    def aktualisieren(self):

        self.spielen.aktualisieren()
        self.zwei.aktualisieren()

    # Tasten und Maus. True: die Taste gehört dem Code-Feld
    def ereignis(self, event):

        if self.wartet:
            return False

        # Beim Tippen eines Namens gehören alle Tasten dem Namen,
        # ein Klick beendet die Eingabe und zählt dann ganz normal
        if self.zwei.eingabe is not None:

            if event.type == pygame.KEYDOWN:
                self.zwei.taste(event)
                return False

            if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                self.zwei.fertig()

        # Dasselbe für Code und Adresse im Turm-Duell
        if self.turm.eingabe is not None:

            if event.type == pygame.KEYDOWN:
                self.turm.taste(event)
                return False

            if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                self.turm.fertig()

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:

            for rect, aktion in self.knoepfe:
                if rect.collidepoint(event.pos):
                    aktion()
                    break

        elif event.type == pygame.KEYDOWN:

            if event.key == pygame.K_ESCAPE:
                self.offen = False

            elif event.key == pygame.K_TAB:
                self.zeige(self.nummer + 1)

            # Im Code-Feld sind die übrigen Tasten Buchstaben
            elif self.codes_offen:
                return True

            elif event.key in (
                pygame.K_w, pygame.K_a, pygame.K_UP, pygame.K_LEFT
            ):
                self.wahl -= 1

            elif event.key in (
                pygame.K_s, pygame.K_d, pygame.K_DOWN, pygame.K_RIGHT
            ):
                self.wahl += 1

            elif (
                event.key in (pygame.K_x, pygame.K_DELETE)
                and self.aktuell is self.spielen
            ):
                self.spielen.loeschen_gewaehlt()

            elif event.key in (
                pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE
            ):
                if self.knoepfe:
                    self.knoepfe[self.wahl % len(self.knoepfe)][1]()

        return False

    # Knopf als Pixel-Block malen und merken; "\n" macht zwei Zeilen.
    # Ohne "farben" grau, gewählt orange wie die Schilder
    def knopf(self, rect, text, aktion, gewaehlt=False, blass=False,
              farben=None):

        screen = self.screen
        markiert = (
            self.knoepfe_zahl and
            len(self.knoepfe) == self.wahl % self.knoepfe_zahl
        )

        # Weißer Rahmen: dort steht die Tastatur
        if markiert:
            menue_grafik.stufenecken(
                screen, menue_grafik.SCHATTEN, rect.inflate(16, 16), 8
            )
            menue_grafik.stufenecken(screen, WEISS, rect.inflate(10, 10), 6)

        # Schatten, dann der Block (heller unter der Maus)
        menue_grafik.stufenecken(
            screen, menue_grafik.SCHATTEN, rect.move(0, 5), 5
        )

        if gewaehlt:
            farben = menue_grafik.ORANGE

        menue_grafik.klotz(
            screen, rect, farben or menue_grafik.STEIN,
            heller=rect.collidepoint(pygame.mouse.get_pos())
        )

        zeilen = t(text).split("\n") if text else []
        y = rect.centery - (len(zeilen) - 1) * 13

        for zeile in zeilen:
            # Zu lange Texte werden kleiner geschrieben
            passt = self.schrift.size(zeile)[0] <= rect.width - 16
            menue_grafik.schreiben(
                screen, zeile, self.schrift if passt else self.klein,
                BLASS if blass else WEISS, center=(rect.centerx, y)
            )
            y += 26

        self.knoepfe.append((rect, aktion))

    def zeichnen(self, screen):

        self.screen = screen

        # Die Schmetterlinge fliegen auch im Menü
        self.himmel.aktualisieren(0, 0)
        self.himmel.zeichnen(screen)

        if self.wartet:
            tafel = pygame.Rect(0, 0, 940, 160)
            tafel.center = (v.breite // 2, 390)
            menue_grafik.klotz(screen, tafel, menue_grafik.STEIN, 8)

            for text, farbe, y in (
                ("Das Fenster ist offen.", GOLD, 365),
                ("Schließ es, um zum Spiel zurückzukommen.", WEISS, 415)
            ):
                menue_grafik.schreiben(
                    screen, t(text), self.schrift, farbe,
                    center=(v.breite // 2, y)
                )
            return

        self.knoepfe_zahl = len(self.knoepfe)
        self.knoepfe = []
        breite = 290
        x = v.breite // 2 - len(self.reiter) * breite // 2

        for i, reiter in enumerate(self.reiter):
            self.knopf(
                pygame.Rect(x + i * breite + 5, 18, breite - 10, 52),
                reiter.titel, lambda i=i: self.zeige(i),
                gewaehlt=i == self.nummer
            )

        self.aktuell.zeichnen(screen)

        if self.meldung:
            menue_grafik.schild_text(
                screen, self.meldung, self.klein, v.breite // 2, 725,
                farben=menue_grafik.ROT
            )

        menue_grafik.umriss_text(
            screen,
            "TAB Reiter wechseln   ESC zurück" if self.codes_offen
            else "Tippen   ENTER: fertig   ESC: abbrechen"
            if self.zwei.eingabe == "ip"
            else "Name tippen   ENTER oder ESC: fertig"
            if self.zwei.eingabe is not None
            else "Tippen   ENTER: fertig   ESC: abbrechen"
            if self.turm.eingabe is not None
            else "Maus oder WASD/Pfeile + ENTER   TAB Reiter   ESC zurück",
            self.klein, WEISS, v.breite // 2, 760
        )
