# Level-Editor: eigene Level mit der Maus bauen.
# Start: py -3.13 level_editor.py [level.json]

import os
import sys

import pygame

import level_daten
import level_physik
import spielerdaten
import sprache
import variabel as v

from einstellungen import Einstellungen
from helfer import pfad, text_zeichnen
from inventar import finde_skins
from level_spiel import LevelLauf
from plattform import Plattform, STACHEL_HOEHE
from sprache import t

# Leisten oben und unten; dazwischen wird gebaut
OBEN, UNTEN = 112, 40
# Raster zum Einrasten
RASTER_X, RASTER_Y = 20, 25
MAX_RUECKGAENGIG = 200

NAMEN = {
    "gras": "Gras", "stein": "Stein", "eis": "Eis",
    "beweglich": "Fährt", "fallend": "Fällt", "stacheln": "Stacheln",
    "start": "Start", "ziel": "Ziel"
}

HINTERGRUND = (70, 110, 165)
LEISTE = (25, 30, 60)
KASTEN = (62, 68, 100)
RAHMEN = (150, 160, 200)
GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
ROT = (255, 60, 60)
GELB = (255, 200, 0)
GRUEN = (90, 230, 120)


# Die Einstellungen wollen Effekte, hier gibt es keinen Ton
class OhneTon:

    def einstellen(self, *werte):
        pass


def kopie(platten):

    return [dict(p) for p in platten]


class Editor:

    def __init__(self, screen, datei=None):

        self.screen = screen
        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 14)
        self.klein = pygame.font.Font(pfad(v.schrift_hud), 10)

        self.typ = "gras"
        self.breite = 160
        self.raster = True
        self.meldung = ""
        self.laeuft = True
        # (Frage, [(Beschriftung, Aktion)]) solange etwas gefragt wird
        self.frage = None
        # Liste zum Öffnen, solange sie angezeigt wird
        self.auswahl = None
        self.auswahl_seite = 0
        self.name_tippen = False
        # Mit der Tastatur gewählter Knopf bei Frage und Level-Liste
        self.wahl = 0
        # Gezogene Plattform: (Nummer, Abstand zur Maus, Stand vorher)
        self.ziehen = None
        self.test = None
        self.knoepfe = []
        self.geist_merker = None

        self.neu()

        if datei:
            self.oeffnen(datei)

    # ===== Level laden und speichern =====

    def neu(self):

        self.datei = None
        self.name = ""
        self.platten = [level_daten.plattform("start", 300, 125, 200)]
        self.fertig_geladen()

    def fertig_geladen(self):

        self.gespeichert = (self.name, kopie(self.platten))
        self.verlauf = []
        self.name_tippen = False
        self.ziehen = None
        self.kamera = 0
        start = [p for p in self.platten if p["typ"] == "start"]

        if start:
            self.kamera = max(0, 600 - (v.boden_y - start[0]["hoehe"]))

        self.pruefen()

    @property
    def geaendert(self):

        return (self.name, self.platten) != self.gespeichert

    def oeffnen(self, datei):

        level = level_daten.laden(datei)

        if level is None:
            self.meldung = "Diese Datei ist kaputt."
            return

        self.datei = datei
        self.name = level["name"]
        self.platten = level["plattformen"]
        self.meldung = ""
        self.fertig_geladen()

    # True, wenn gespeichert wurde
    def speichern(self):

        vorher = self.datei
        datei, grund = level_daten.speichern(
            self.name, self.platten, self.datei
        )

        if datei is None:
            self.meldung = grund

            if not level_daten.sauber(self.name):
                self.name_tippen = True

            return False

        self.datei = datei
        self.name = self.name.strip()
        self.gespeichert = (self.name, kopie(self.platten))
        self.meldung = (
            "Als neues Level gespeichert, das alte bleibt."
            if vorher and vorher != datei else "Gespeichert."
        )

        return True

    # Vor Neu, Öffnen und Beenden: nichts Ungespeichertes verlieren
    def sicher(self, weiter):

        if not self.geaendert:
            weiter()
            return

        def erst_speichern():
            if self.speichern():
                weiter()

        self.meldung = ""
        self.knoepfe = []
        self.wahl = 0
        self.frage = ("Änderungen speichern?", [
            ("Speichern", erst_speichern),
            ("Verwerfen", weiter),
            ("Abbrechen", lambda: None)
        ])

    def beenden(self):

        self.laeuft = False

    def neues_level(self):

        self.neu()
        self.meldung = ""

    def liste_zeigen(self):

        self.auswahl = level_daten.liste()
        self.auswahl_seite = 0
        self.knoepfe = []
        self.wahl = 0

    def loeschen_fragen(self, datei):

        def loeschen():

            if not level_daten.loeschen(datei):
                self.meldung = "Löschen ging nicht."

            # Das offene Level bleibt im Editor, ist aber ungespeichert
            elif datei == self.datei:
                self.datei = None
                self.gespeichert = ("", [])

            self.liste_zeigen()

        self.knoepfe = []
        # Vorgewählt ist "Abbrechen", damit ENTER nichts löscht
        self.wahl = 1
        self.frage = (
            t("{} wirklich löschen?").format(os.path.basename(datei)[:-5]),
            [("Löschen", loeschen), ("Abbrechen", lambda: None)]
        )

    # ===== Bauen =====

    # Vor jeder Änderung den alten Stand merken
    def merken(self, stand=None):

        self.verlauf.append(kopie(self.platten) if stand is None else stand)
        del self.verlauf[:-MAX_RUECKGAENGIG]

    def rueckgaengig(self):

        if self.verlauf:
            self.platten = self.verlauf.pop()
            self.ziehen = None
            self.pruefen()

    def pruefen(self):

        self.wege = level_physik.pruefe(self.platten)
        self.geist_merker = None

    def bild_y(self, hoehe):

        return v.boden_y - hoehe + self.kamera

    def rechteck(self, p):

        return pygame.Rect(
            p["x"], self.bild_y(p["hoehe"]), p["breite"], v.plattform_dicke
        )

    # Nummer der Plattform unter der Maus, oder None
    def treffer(self, pos):

        for i in range(len(self.platten) - 1, -1, -1):

            rect = self.rechteck(self.platten[i])

            if self.platten[i]["typ"] == "stacheln":
                rect.y -= STACHEL_HOEHE
                rect.height += STACHEL_HOEHE

            if rect.collidepoint(pos):
                return i

        return None

    # Plattform mit der linken oberen Ecke an dieser Stelle im Fenster
    def an_stelle(self, typ, x, y, breite):

        hoehe = v.boden_y + self.kamera - y

        if self.raster:
            x = round(x / RASTER_X) * RASTER_X
            hoehe = round(hoehe / RASTER_Y) * RASTER_Y

        return level_daten.plattform(typ, x, hoehe, breite)

    def neue_an(self, pos):

        return self.an_stelle(
            self.typ,
            pos[0] - self.breite // 2,
            pos[1] - v.plattform_dicke // 2,
            self.breite
        )

    # Start und Ziel gibt es nur einmal: der alte zählt nicht mit
    def ersetzt(self, neu, p):

        return p["typ"] == neu["typ"] and neu["typ"] in ("start", "ziel")

    def ueberlappt(self, neu, ohne=None):

        rect = self.rechteck(neu)

        return any(
            rect.colliderect(self.rechteck(p))
            for i, p in enumerate(self.platten)
            if i != ohne and not self.ersetzt(neu, p)
        )

    def setzen(self, pos):

        neu = self.neue_an(pos)

        if self.ueberlappt(neu):
            self.meldung = "Da ist schon eine Plattform."
            return

        if len(self.platten) >= level_daten.MAX_PLATTFORMEN:
            return

        self.merken()
        # Start und Ziel ziehen um
        self.platten = [
            p for p in self.platten if not self.ersetzt(neu, p)
        ] + [neu]
        self.meldung = ""
        self.pruefen()

    def entfernen(self, pos):

        i = self.treffer(pos)

        if i is not None:
            self.merken()
            del self.platten[i]
            self.pruefen()

    def scrollen(self, weite):

        # Unten bis zum Boden, oben ohne praktisches Ende
        self.kamera = max(0, min(level_daten.MAX_HOEHE, self.kamera + weite))

    def breite_aendern(self, richtung):

        self.breite = max(
            level_daten.MIN_BREITE,
            min(level_daten.MAX_BREITE, self.breite + richtung * 20)
        )
        self.geist_merker = None

    def waehle_typ(self, typ):

        self.typ = typ
        self.geist_merker = None

    def raster_umschalten(self):

        self.raster = not self.raster

    def testen(self):

        level = {
            "name": self.name or t("Testlauf"),
            "plattformen": kopie(self.platten)
        }

        if not level_daten.spielbar(level):
            self.meldung = "Zum Testen braucht es Start und Ziel."
            return

        self.name_tippen = False
        self.test = LevelLauf(level)

    # ===== Ereignisse =====

    def ereignis(self, e):

        if self.test is not None:

            if e.type == pygame.QUIT:
                self.test = None
                self.sicher(self.beenden)

            elif e.type == pygame.KEYDOWN:

                if e.key == pygame.K_ESCAPE:
                    self.test = None
                elif e.key == pygame.K_e:
                    self.test.neustart()

            return

        if e.type == pygame.QUIT:

            # Steht schon eine Frage da, bleibt sie stehen
            if self.frage is None:
                self.auswahl = None
                self.ziehen = None
                self.sicher(self.beenden)

            return

        if self.frage or self.auswahl is not None:

            if e.type == pygame.KEYDOWN and e.key == pygame.K_ESCAPE:
                if self.frage:
                    self.frage = None
                else:
                    self.auswahl = None

            elif e.type == pygame.KEYDOWN:

                if e.key in (
                    pygame.K_w, pygame.K_a, pygame.K_UP, pygame.K_LEFT
                ):
                    self.wahl -= 1
                elif e.key in (
                    pygame.K_s, pygame.K_d, pygame.K_DOWN, pygame.K_RIGHT
                ):
                    self.wahl += 1
                elif e.key in (
                    pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE
                ) and self.knoepfe:
                    rect = self.knoepfe[self.wahl % len(self.knoepfe)][0]
                    self.knopf_druecken(rect.center)

            elif e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
                self.knopf_druecken(e.pos)

            return

        if e.type == pygame.KEYDOWN:
            # Während des Ziehens wird nichts anderes geändert
            if not self.ziehen:
                self.taste(e)

        elif e.type == pygame.MOUSEWHEEL:

            if pygame.key.get_mods() & pygame.KMOD_CTRL:
                self.breite_aendern(e.y)
            else:
                self.scrollen(e.y * 100)

        elif e.type == pygame.MOUSEBUTTONDOWN and e.button in (1, 3):

            if self.ziehen:
                return

            self.name_tippen = False

            if e.pos[1] < OBEN:
                if e.button == 1:
                    self.knopf_druecken(e.pos)

            elif e.pos[1] >= v.hoehe - UNTEN:
                return

            elif e.button == 3:
                self.entfernen(e.pos)

            elif self.treffer(e.pos) is None:
                self.setzen(e.pos)

            else:
                i = self.treffer(e.pos)
                rect = self.rechteck(self.platten[i])
                self.ziehen = (
                    i,
                    (e.pos[0] - rect.x, e.pos[1] - rect.y),
                    kopie(self.platten)
                )

        elif e.type == pygame.MOUSEMOTION and self.ziehen:

            i, (dx, dy), _ = self.ziehen
            p = self.platten[i]
            neu = self.an_stelle(
                p["typ"], e.pos[0] - dx, e.pos[1] - dy, p["breite"]
            )

            if "richtung" in p:
                neu["richtung"] = p["richtung"]

            if neu != p and not self.ueberlappt(neu, ohne=i):
                self.platten[i] = neu

        elif e.type == pygame.MOUSEBUTTONUP and e.button == 1 and self.ziehen:

            vorher = self.ziehen[2]
            self.ziehen = None

            if vorher != self.platten:
                self.merken(vorher)
                self.pruefen()

    def taste(self, e):

        strg = e.mod & pygame.KMOD_CTRL

        if self.name_tippen:

            if e.key in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_ESCAPE):
                self.name_tippen = False

            elif e.key == pygame.K_BACKSPACE:
                self.name = self.name[:-1]

            elif strg and e.key == pygame.K_s:
                self.speichern()

            elif (
                e.unicode
                and level_daten.erlaubt(e.unicode)
                and len(self.name) < level_daten.MAX_NAME
            ):
                self.name += e.unicode

        elif strg and e.key == pygame.K_s:
            self.speichern()

        elif strg and e.key == pygame.K_z:
            self.rueckgaengig()

        elif pygame.K_1 <= e.key < pygame.K_1 + len(level_daten.TYPEN):
            self.waehle_typ(level_daten.TYPEN[e.key - pygame.K_1])

        elif e.key == pygame.K_g:
            self.raster_umschalten()

        elif e.key == pygame.K_t:
            self.testen()

        elif e.key == pygame.K_a:
            self.breite_aendern(-1)

        elif e.key == pygame.K_d:
            self.breite_aendern(1)

        elif e.key in (pygame.K_PAGEUP, pygame.K_PAGEDOWN):
            self.scrollen(400 if e.key == pygame.K_PAGEUP else -400)

        elif e.key == pygame.K_HOME:
            self.kamera = 0

        # X / Entf löscht wie der Rechtsklick
        elif e.key in (pygame.K_x, pygame.K_DELETE):
            pos = pygame.mouse.get_pos()

            if OBEN <= pos[1] < v.hoehe - UNTEN:
                self.entfernen(pos)

        elif e.key == pygame.K_ESCAPE:
            self.sicher(self.beenden)

    def knopf_druecken(self, pos):

        for rect, aktion in reversed(self.knoepfe):

            if rect.collidepoint(pos):

                # Eine Antwort schließt die Frage
                if self.frage:
                    self.frage = None

                # Bis zum nächsten Bild gelten die alten Knöpfe nicht mehr
                self.knoepfe = []
                aktion()
                return

    # ===== Zeichnen =====

    # Knopf malen und für Mausklicks merken
    def knopf(self, rect, text, aktion, aktiv=False, schrift=None):

        schrift = schrift or self.klein
        pygame.draw.rect(self.screen, KASTEN, rect)
        pygame.draw.rect(
            self.screen, GOLD if aktiv else RAHMEN, rect, 4 if aktiv else 2
        )
        text_zeichnen(
            self.screen, text, schrift, GOLD if aktiv else WEISS,
            rect.centerx, rect.centery - schrift.get_height() // 2
        )
        self.knoepfe.append((rect, aktion))

    def zeichne_plattform(self, p, durchsichtig=False):

        rect = self.rechteck(p)
        bild = Plattform(
            rect.x, rect.y, rect.width, rect.height, p["typ"],
            checkpoint=p["typ"] == "ziel"
        )

        if not durchsichtig:
            bild.zeichnen(self.screen)
            return

        flaeche = bild.bild.copy()
        flaeche.set_alpha(130)
        oben = rect.y - (STACHEL_HOEHE if p["typ"] == "stacheln" else 0)
        self.screen.blit(flaeche, (rect.x, oben))

    def zeichne_welt(self):

        screen = self.screen
        screen.fill(HINTERGRUND)

        # Höhenlinien alle 100 Pixel = 1 Meter
        erste = max(0, (self.kamera - v.hoehe + v.boden_y) // 100)

        for meter in range(erste, erste + 11):
            y = self.bild_y(meter * v.pixel_pro_meter)
            pygame.draw.line(screen, (95, 135, 190), (0, y), (v.breite, y))
            screen.blit(
                self.klein.render(f"{meter} m", True, WEISS), (6, y - 14)
            )

        for i, p in enumerate(self.platten):

            rect = self.rechteck(p)

            if not -100 < rect.y < v.hoehe + 50:
                continue

            # Fahrweg der beweglichen Plattformen
            if p["typ"] == "beweglich":
                links, rechts = level_physik.bereich(p)
                pygame.draw.line(
                    screen, WEISS,
                    (links, rect.centery), (rechts, rect.centery), 2
                )

            self.zeichne_plattform(p)

            if p["typ"] in ("start", "ziel"):
                text_zeichnen(
                    screen, NAMEN[p["typ"]], self.klein, GOLD,
                    rect.centerx, rect.bottom + 6
                )

            # Stacheln muss man nicht erreichen
            if p["typ"] == "stacheln":
                continue

            stufe = self.wege.get(i)
            kasten = rect.inflate(8, 8)

            # Beim Ziehen ist die Prüfung noch nicht neu
            if self.ziehen:
                continue

            if stufe is None:
                pygame.draw.rect(screen, ROT, kasten, 4)
                mitte = (rect.right, rect.top)
                pygame.draw.circle(screen, ROT, mitte, 11)
                for dx in (-5, 5):
                    pygame.draw.line(
                        screen, WEISS, (mitte[0] - dx, mitte[1] - 5),
                        (mitte[0] + dx, mitte[1] + 5), 3
                    )

            elif stufe == level_physik.SCHWER:
                pygame.draw.rect(screen, GELB, kasten, 3)

    # Kommt man von einer erreichbaren Plattform aus dorthin? Geprüft
    # werden nur die in passender Höhe, so bleibt die Vorschau flüssig
    def erreichbar(self, neu):

        platten = self.platten + [neu]

        return any(
            len(platten) - 1 in level_physik.nachbarn(platten, i)
            for i in self.wege
            if self.platten[i]["typ"] != "ziel"
            and -250 <= self.platten[i]["hoehe"] - neu["hoehe"]
            <= level_physik.MAX_FALL
        )

    # Vorschau unter der Maus: rot, wenn man dort nicht hinkäme
    def zeichne_geist(self):

        pos = pygame.mouse.get_pos()

        if (
            not OBEN <= pos[1] < v.hoehe - UNTEN
            or not pygame.mouse.get_focused()
            or self.ziehen
            or self.treffer(pos) is not None
        ):
            return

        neu = self.neue_an(pos)

        if self.ueberlappt(neu):
            return

        schluessel = tuple(neu.values())

        if self.geist_merker is None or self.geist_merker[0] != schluessel:
            gut = neu["typ"] in ("stacheln", "start") or self.erreichbar(neu)
            self.geist_merker = (schluessel, gut)

        self.zeichne_plattform(neu, durchsichtig=True)
        pygame.draw.rect(
            self.screen, GRUEN if self.geist_merker[1] else ROT,
            self.rechteck(neu).inflate(8, 8), 2
        )

    def zeichne_leisten(self):

        screen = self.screen
        screen.fill(LEISTE, (0, 0, v.breite, OBEN))
        screen.fill(LEISTE, (0, v.hoehe - UNTEN, v.breite, UNTEN))

        x = 10

        for nr, typ in enumerate(level_daten.TYPEN):
            self.knopf(
                pygame.Rect(x, 8, 130, 44),
                f"{nr + 1} " + t(NAMEN[typ]),
                lambda typ=typ: self.waehle_typ(typ), self.typ == typ
            )
            x += 136

        self.knopf(pygame.Rect(1110, 8, 44, 44), "-",
                   lambda: self.breite_aendern(-1))
        text_zeichnen(
            screen, t("Breite {}").format(self.breite), self.klein,
            WEISS, 1232, 24
        )
        self.knopf(pygame.Rect(1310, 8, 44, 44), "+",
                   lambda: self.breite_aendern(1))
        self.knopf(
            pygame.Rect(1364, 8, 126, 44),
            "Raster an" if self.raster else "Raster aus",
            self.raster_umschalten
        )

        x = 10

        for text, aktion in (
            ("Neu", lambda: self.sicher(self.neues_level)),
            ("Öffnen", lambda: self.sicher(self.liste_zeigen)),
            ("Speichern", self.speichern),
            ("Zurück", self.rueckgaengig),
            ("Testen (T)", self.testen),
            ("Schließen", lambda: self.sicher(self.beenden))
        ):
            self.knopf(pygame.Rect(x, 62, 130, 42), text, aktion)
            x += 136

        feld = pygame.Rect(930, 62, 370, 42)
        pygame.draw.rect(screen, (10, 10, 20), feld)
        pygame.draw.rect(
            screen, GOLD if self.name_tippen else RAHMEN, feld, 3
        )
        strich = (
            "_" if self.name_tippen and pygame.time.get_ticks() // 500 % 2 == 0
            else ""
        )
        text = self.name + strich
        farbe = WEISS

        if not self.name and not self.name_tippen:
            text, farbe = t("Hier Namen eingeben"), RAHMEN

        screen.blit(
            self.schrift.render(text, True, farbe), (feld.x + 12, feld.y + 14)
        )
        self.knoepfe.append((feld, self.name_beginnen))

        if self.geaendert:
            text_zeichnen(
                screen, "nicht gespeichert", self.klein, GELB, 1400, 78
            )

        ziel = [
            i for i, p in enumerate(self.platten) if p["typ"] == "ziel"
        ]

        if not any(p["typ"] == "start" for p in self.platten):
            warnung, farbe = "Noch kein Start gesetzt.", GELB
        elif not ziel:
            warnung, farbe = "Noch kein Ziel gesetzt.", GELB
        elif ziel[0] not in self.wege:
            warnung, farbe = "ZIEL NICHT ERREICHBAR!", ROT
        elif self.wege[ziel[0]] == level_physik.SCHWER:
            warnung, farbe = "Ziel erreichbar, aber schwer.", GELB
        else:
            warnung, farbe = "Ziel erreichbar.", GRUEN

        unten = v.hoehe - UNTEN + 14

        screen.blit(
            self.klein.render(t(warnung), True, farbe), (10, unten)
        )

        hilfe = self.klein.render(
            t("Links: setzen/ziehen  Rechts/X: löschen  Rad/W/S: scrollen  "
              "A/D: Breite  Strg+S: speichern  Rot: unerreichbar"),
            True, RAHMEN
        )
        screen.blit(hilfe, hilfe.get_rect(topright=(v.breite - 10, unten)))

        # Meldungen über der unteren Leiste
        if self.meldung:
            bild = self.schrift.render(t(self.meldung), True, GOLD)
            kasten = bild.get_rect(midbottom=(v.breite // 2, unten - 24))
            screen.fill(LEISTE, kasten.inflate(20, 12))
            screen.blit(bild, kasten)

    def name_beginnen(self):

        self.name_tippen = True

    # Fenster mit der Liste der Level
    def zeichne_auswahl(self):

        fenster = pygame.Rect(350, 90, 800, 660)
        self.screen.fill(LEISTE, fenster)
        pygame.draw.rect(self.screen, WEISS, fenster, 4)
        text_zeichnen(
            self.screen, "Level öffnen", self.schrift, GOLD,
            fenster.centerx, fenster.y + 25
        )

        seiten = max(1, (len(self.auswahl) + 7) // 8)
        self.auswahl_seite %= seiten
        start = self.auswahl_seite * 8

        if not self.auswahl:
            text_zeichnen(
                self.screen, "Noch keine Level gespeichert.", self.klein,
                WEISS, fenster.centerx, 300
            )

        for nr, (datei, level) in enumerate(self.auswahl[start:start + 8]):

            y = 160 + nr * 62

            if level is None:
                name = t("{} (kaputt)").format(os.path.basename(datei)[:-5])
            else:
                name = level["name"]

            def laden(datei=datei):
                self.auswahl = None
                self.oeffnen(datei)

            self.knopf(
                pygame.Rect(380, y, 580, 50), name[:32], laden,
                schrift=self.schrift
            )
            self.knopf(
                pygame.Rect(975, y, 145, 50), "Löschen",
                lambda datei=datei: self.loeschen_fragen(datei)
            )

        def blaettern():
            self.auswahl_seite += 1

        def zu():
            self.auswahl = None

        if seiten > 1:
            self.knopf(
                pygame.Rect(470, 680, 200, 45),
                t("Seite {}").format(f"{self.auswahl_seite + 1}/{seiten}"),
                blaettern
            )

        self.knopf(pygame.Rect(830, 680, 200, 45), "Abbrechen", zu)

    def zeichne_frage(self):

        text, antworten = self.frage
        # Nur die Antworten sind anklickbar
        self.knoepfe = []

        fenster = pygame.Rect(0, 0, 760, 220)
        fenster.center = (v.breite // 2, v.hoehe // 2)
        self.screen.fill(LEISTE, fenster)
        pygame.draw.rect(self.screen, GOLD, fenster, 4)
        text_zeichnen(
            self.screen, text, self.schrift, WEISS,
            fenster.centerx, fenster.y + 55
        )

        x = fenster.centerx - len(antworten) * 115 + 10

        for beschriftung, aktion in antworten:
            self.knopf(
                pygame.Rect(x, fenster.y + 130, 210, 55),
                beschriftung, aktion
            )
            x += 230

    def bild(self, dt):

        if self.test is not None:
            self.test.schritt(pygame.key.get_pressed(), dt)
            self.test.zeichnen(self.screen, "ESC: zurück zum Editor")
            return

        # Mit W/S oder den Pfeilen weich scrollen
        if not (
            self.name_tippen or self.frage or self.ziehen
            or self.auswahl is not None
        ):
            tasten = pygame.key.get_pressed()
            hoch = tasten[pygame.K_w] or tasten[pygame.K_UP]
            runter = tasten[pygame.K_s] or tasten[pygame.K_DOWN]

            if not pygame.key.get_mods() & pygame.KMOD_CTRL:
                self.scrollen((hoch - runter) * 12)

        self.knoepfe = []
        self.zeichne_welt()

        if not (self.frage or self.auswahl is not None):
            self.zeichne_geist()

        self.zeichne_leisten()

        if self.auswahl is not None:
            self.knoepfe = []
            self.zeichne_auswahl()

        if self.frage:
            self.zeichne_frage()

        # Weißer Rahmen: dort steht die Tastatur
        if (self.frage or self.auswahl is not None) and self.knoepfe:
            rect = self.knoepfe[self.wahl % len(self.knoepfe)][0]
            pygame.draw.rect(self.screen, WEISS, rect.inflate(10, 10), 3)


def main():

    # Sprache, Tasten und Skin wie im Spiel; gespeichert wird hier nichts
    pygame.init()
    screen = pygame.display.set_mode((v.breite, v.hoehe))
    Einstellungen(OhneTon())
    sprache.aus_datei()

    daten = spielerdaten.laden()

    if daten["skin"] in finde_skins(daten["skins"]):
        v.skin = daten["skin"]

    pygame.display.set_caption(t("Pixel Jump - Level-Editor"))

    editor = Editor(screen, sys.argv[1] if len(sys.argv) > 1 else None)
    clock = pygame.time.Clock()

    while editor.laeuft:

        for event in pygame.event.get():
            editor.ereignis(event)

        editor.bild(min(clock.get_time() / 1000 or 1 / 60, 0.05))
        pygame.display.flip()
        clock.tick(v.fps)

    pygame.quit()


if __name__ == "__main__":
    main()
