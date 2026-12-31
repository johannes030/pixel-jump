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
from menue_grafik import (
    ORANGE, SCHATTEN, STEIN, klotz, schreiben, stufenecken, umriss_text
)
from plattform import PlattformManager
from spieler import Spieler
from sprache import t

# Eigene Datei in spielerdaten: Rekorde, gewählte Figuren und Namen
DATEI = "zweispieler.json"

# Tasten je Figur: (links, rechts, springen, ziehen). Im Reiter "2 Spieler"
# änderbar; die Listen werden dabei nur umgefüllt, nie ersetzt
STANDARD_TASTEN = (
    (pygame.K_a, pygame.K_d, pygame.K_w, pygame.K_s),
    (pygame.K_LEFT, pygame.K_RIGHT, pygame.K_UP, pygame.K_DOWN)
)
STEUERUNG = [list(satz) for satz in STANDARD_TASTEN]
# Diese Tasten bedienen schon etwas anderes
VERBOTEN = (
    pygame.K_ESCAPE, pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE,
    pygame.K_TAB, pygame.K_e, pygame.K_m, pygame.K_t, pygame.K_p
)
TASTEN_NAMEN = {
    pygame.K_LEFT: "Pfeil links", pygame.K_RIGHT: "Pfeil rechts",
    pygame.K_UP: "Pfeil hoch", pygame.K_DOWN: "Pfeil runter"
}


def tasten_name(taste):

    if taste in TASTEN_NAMEN:
        return t(TASTEN_NAMEN[taste])

    return (pygame.key.name(taste) or "?").upper()


def _gueltig(saetze):

    try:
        alle = [int(k) for satz in saetze for k in satz]
    except (TypeError, ValueError):
        return False

    return (
        [len(s) for s in saetze] == [4, 4] and len(set(alle)) == 8
        and not set(alle) & set(VERBOTEN)
    )


def setze_tasten(saetze):

    if not _gueltig(saetze):
        saetze = STANDARD_TASTEN

    for ziel, satz in zip(STEUERUNG, saetze):
        ziel[:] = [int(k) for k in satz]


# Eine Taste neu belegen und merken. Lag sie schon woanders, wird getauscht
def belege(figur, nummer, taste):

    if taste in VERBOTEN:
        return False

    alt = STEUERUNG[figur][nummer]

    for satz in STEUERUNG:
        if taste in satz:
            satz[satz.index(taste)] = alt

    STEUERUNG[figur][nummer] = taste
    speichere_tasten()

    return True


def speichere_tasten():

    daten_speichern(daten_laden())
FARBEN = ((70, 170, 255), (255, 105, 80))

# Mit diesen Tasten geht es vom Erklärbild los
LOS_TASTEN = (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE)

GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
BLASS = (185, 190, 210)

ROT = (255, 110, 90)

# So viele Runden hat ein Duell. Unentschieden zählt nicht, darum gibt es
# bei einer ungeraden Zahl am Ende immer einen Sieger
RUNDEN = 3
# So viele Bilder lang geht nach einer Runde noch kein Knopf
SPERRE = 60
# Höchstens so lang ist ein Spielername
MAX_NAME = 10

# Knöpfe im Ergebnis: Bestätigen geht bewusst nicht mit den Spieltasten
BESTAETIGEN = (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE)
# Bilder für "3, 2, 1" vor jeder Runde
ANLAUF = 90


def daten_laden():

    daten = {
        "rekorde": {}, "skins": [], "namen": ["", ""],
        # Eigener Name und Figur beim Spielen über WLAN
        "netzname": "", "netzskin": "",
        "tasten": [list(satz) for satz in STEUERUNG]
    }

    try:
        with open(pfad(DATEI), encoding="utf-8") as datei:
            gelesen = json.load(datei)

        daten["rekorde"] = {
            str(k): int(w) for k, w in gelesen.get("rekorde", {}).items()
        }
        daten["skins"] = [str(s) for s in gelesen.get("skins", [])]
        namen = [str(n)[:MAX_NAME] for n in gelesen.get("namen", [])]
        daten["namen"] = (namen + ["", ""])[:2]
        daten["netzname"] = str(gelesen.get("netzname", ""))[:MAX_NAME]
        daten["netzskin"] = str(gelesen.get("netzskin", ""))

    except (OSError, ValueError, TypeError, AttributeError):
        pass

    return daten


# Beim Start die gemerkte Belegung holen
def lade_tasten():

    try:
        with open(pfad(DATEI), encoding="utf-8") as datei:
            setze_tasten(json.load(datei)["tasten"])

    except (OSError, ValueError, KeyError, TypeError):
        pass


def daten_speichern(daten):

    try:
        with open(pfad(DATEI), "w", encoding="utf-8") as datei:
            json.dump(daten, datei)

    except OSError as fehler:
        print("2-Spieler-Daten nicht gespeichert:", fehler)


lade_tasten()


# Eine Figur mit eigenen Tasten. Die Physik ist die von Spieler
class Figur(Spieler):

    def __init__(self, nummer, skin, name=""):

        super().__init__(skin, v.breite)

        self.nummer = nummer
        self.name = name or f"P{nummer + 1}"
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

        kasten = pygame.Rect(0, 0, max(36, schrift.size(self.name)[0] + 12), 20)
        kasten.midbottom = (x, y - 11)
        # Auch am Rand ganz lesbar
        kasten.clamp_ip((2, -100, v.breite - 4, v.hoehe + 200))
        pygame.draw.rect(screen, (20, 20, 30), kasten.inflate(4, 4))
        pygame.draw.rect(screen, self.farbe, kasten)

        bild = schrift.render(self.name, True, WEISS)
        screen.blit(bild, bild.get_rect(
            center=(kasten.centerx + 1, kasten.centery + 1)
        ))


# Basis aller Spielmodi
class Modus:

    titel = ""
    # Zeilen auf dem Erklärbild
    ziel = ()
    # Zusätzliche Tasten dieses Modus, als Text
    extra = ""
    # True: gegeneinander, 3 Runden mit Punktestand
    duell = False
    # Schlüssel für den gemeinsamen Rekord (kooperative Modi)
    rekord = None

    def __init__(self, spiel):

        self.spiel = spiel
        self.figuren = spiel.figuren
        self.effekte = spiel.effekte
        # None, solange die Runde läuft, sonst (Sieger oder None, Grund).
        # Der Grund ist schon übersetzt oder ein Schlüssel für t()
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


# Text mit Umriss, ohne Übersetzung: für Namen (wer "Start" heißt,
# soll auch auf Englisch so heißen) und schon übersetzte Sätze
def klartext(screen, text, schrift, farbe, x, y):

    bild = schrift.render(text, True, farbe)
    rand = schrift.render(text, True, SCHATTEN)
    rect = bild.get_rect(midtop=(x, y))

    for dx in (-2, 0, 2):
        for dy in (-2, 0, 2):
            screen.blit(rand, rect.move(dx, dy))

    screen.blit(bild, rect)


# Eine Partie: Erklärbild, Runden, Ergebnis
class ZweiSpiel:

    # True beim Gastgeber übers WLAN (zweispieler_netz.HostSpiel)
    netz = False

    def __init__(self, modus, skins, effekte, namen=("", "")):

        self.modus_klasse = modus
        self.skins = skins
        self.namen = namen
        self.effekte = effekte
        self.himmel = Himmel()
        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)
        self.mittel = pygame.font.Font(pfad(v.schrift_hud), 14)
        self.klein = pygame.font.Font(pfad(v.schrift_hud), 10)
        self.gross = pygame.font.Font(pfad(v.schrift_hud), 36)
        # Gewonnene Runden je Spieler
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
        self.figuren = [
            Figur(i, skin, self.namen[i]) for i, skin in enumerate(self.skins)
        ]
        self.modus = self.modus_klasse(self)
        self.zustand = "anlauf"
        self.anlauf = ANLAUF
        self.neuer_rekord = False
        self.sperre = 0
        # Gewählter Knopf im Ergebnis: 0 = nochmal/weiter, 1 = Menü
        self.wahl = 0

    @property
    def pausierbar(self):

        return self.zustand in ("anlauf", "lauf")

    @property
    def gespielt(self):

        return sum(self.punkte)

    @property
    def partie_vorbei(self):

        return self.gespielt >= RUNDEN

    # Endet die Partie hier (und nicht nur eine Runde)?
    @property
    def endbild(self):

        return not self.modus.duell or self.partie_vorbei

    def neue_partie(self):

        self.punkte = [0, 0]
        self.neue_runde()

    # Nach der Runde: nächste Runde oder neue Partie
    def weiter(self):

        if self.endbild:
            self.neue_partie()
        else:
            self.neue_runde()

    # Taste E: nach der Runde weiter, sonst die Runde von vorn
    def neustart(self):

        if self.zustand == "erklaerung":
            self.zustand = "anlauf"

        elif self.zustand != "ergebnis":
            self.neue_runde()

        elif not self.sperre:
            self.weiter()

    # Die Knöpfe des Ergebnisbilds als Rechtecke
    def knopf_rects(self):

        if not self.endbild:
            rect = pygame.Rect(0, 0, 460, 62)
            rect.midtop = (v.breite // 2, 492)
            return [rect]

        return [
            pygame.Rect(v.breite // 2 + x, 588, 400, 62) for x in (-420, 20)
        ]

    def druecke(self, nummer):

        if nummer == 1:
            return "menue"

        self.weiter()

        return None

    # Maus und Tasten im Ergebnisbild. "menue": zurück in den Reiter
    def ereignis(self, event):

        # ESC geht in jedem Zustand zurück in den Reiter "2 Spieler"
        if event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
            return "menue"

        if self.zustand != "ergebnis":
            return None

        if event.type == pygame.MOUSEMOTION:

            for i, rect in enumerate(self.knopf_rects()):
                if rect.collidepoint(event.pos):
                    self.wahl = i

        # Kurz warten: wer gerade noch wild drückt, überspringt nichts
        if self.sperre:
            return None

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:

            for i, rect in enumerate(self.knopf_rects()):
                if rect.collidepoint(event.pos):
                    return self.druecke(i)

        elif event.type == pygame.KEYDOWN:

            if event.key in BESTAETIGEN:
                return self.druecke(self.wahl)

            if self.endbild:

                if event.key in (
                    pygame.K_a, pygame.K_w, pygame.K_LEFT, pygame.K_UP
                ):
                    self.wahl = 0

                elif event.key in (
                    pygame.K_d, pygame.K_s, pygame.K_RIGHT, pygame.K_DOWN
                ):
                    self.wahl = 1

                elif event.key == pygame.K_TAB:
                    self.wahl = 1 - self.wahl

        return None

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
            self.sperre = max(0, self.sperre - 1)
            self.effekte.aktualisieren()

    def beenden(self):

        self.zustand = "ergebnis"
        self.sperre = SPERRE
        self.wahl = 0
        # Die Meldung eines Items läge sonst quer über dem Ergebnis
        self.effekte.meldung_rest = 0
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

        if self.zustand == "erklaerung":
            self.zeichne_erklaerung(screen)
            return

        if self.zustand == "ergebnis":

            if not self.modus.duell:
                self.zeichne_zusammen(screen)
            elif self.partie_vorbei:
                self.zeichne_gesamtsieger(screen)
            else:
                self.zeichne_runde(screen)

            return

        if self.modus.duell:
            self.zeichne_kopf(screen)

        if self.zustand == "anlauf":
            umriss_text(
                screen, str((self.anlauf - 1) // 30 + 1), self.gross,
                GOLD, v.breite // 2, 190
            )

        umriss_text(
            screen,
            "E: Neustart   ESC: Pause (Gast: verlassen)   T: Ton"
            if self.netz else "E: Neustart   ESC: Pause   T: Ton", self.klein,
            WEISS, v.breite // 2, v.hoehe - 18
        )

    def runden_text(self):

        nummer = min(self.gespielt + 1, RUNDEN)

        return t("Runde {} von {}").format(nummer, RUNDEN)

    # Spielstand "Name 1 : 0 Name", die Namen in ihren Farben
    def punktestand(self, screen, schrift, y):

        stand = f"  {self.punkte[0]} : {self.punkte[1]}  "
        teile = (
            (self.figuren[0].name, self.figuren[0].farbe),
            (stand, WEISS),
            (self.figuren[1].name, self.figuren[1].farbe)
        )
        # Der Stand steht immer genau in der Mitte
        halb = schrift.size(stand)[0] // 2
        x = v.breite // 2 - halb - schrift.size(teile[0][0])[0]

        for text, farbe in teile:
            schreiben(screen, text, schrift, farbe, topleft=(x, y))
            x += schrift.size(text)[0]

    # Während der Runde: oben Rundenzahl und Spielstand
    def zeichne_kopf(self, screen):

        namen = max(self.mittel.size(f.name)[0] for f in self.figuren)
        breite = max(280, 2 * namen + self.mittel.size("  0 : 0  ")[0] + 40)
        rect = pygame.Rect(0, 0, breite, 62)
        rect.midtop = (v.breite // 2, 6)
        klotz(screen, rect, STEIN, 5)

        schreiben(
            screen, self.runden_text(), self.mittel, GOLD,
            midtop=(rect.centerx, rect.y + 12)
        )
        self.punktestand(screen, self.mittel, rect.y + 36)

    def tafel(self, screen, breite, hoehe, oben=None):

        dunkel = pygame.Surface((v.breite, v.hoehe), pygame.SRCALPHA)
        dunkel.fill((0, 0, 0, 130))
        screen.blit(dunkel, (0, 0))

        rect = pygame.Rect(0, 0, breite, hoehe)
        rect.center = (v.breite // 2, v.hoehe // 2)

        if oben is not None:
            rect.top = oben

        stufenecken(screen, SCHATTEN, rect.move(0, 8), 10)
        klotz(screen, rect, STEIN, 8)

        return rect

    # Große Überschrift; passt sie nicht in die Tafel, wird sie kleiner
    def titel(self, screen, text, farbe, y):

        schrift = self.gross

        if schrift.size(text)[0] > 940:
            schrift = self.schrift

        klartext(screen, text, schrift, farbe, v.breite // 2, y)

    def zeichne_knoepfe(self, screen, texte):

        for i, (rect, text) in enumerate(zip(self.knopf_rects(), texte)):
            gewaehlt = i == self.wahl and not self.sperre

            if gewaehlt:
                stufenecken(screen, SCHATTEN, rect.inflate(16, 16), 8)
                stufenecken(screen, WEISS, rect.inflate(10, 10), 6)

            stufenecken(screen, SCHATTEN, rect.move(0, 5), 5)
            klotz(screen, rect, ORANGE if gewaehlt else STEIN)
            schreiben(
                screen, text, self.schrift, BLASS if self.sperre else WEISS,
                center=rect.center
            )

    def figur_bild(self, screen, figur, x, y):

        # Farbiger Sockel in der Spielerfarbe unter der Figur
        sockel = pygame.Rect(0, 0, 150, 18)
        sockel.midtop = (x, y)
        stufenecken(screen, SCHATTEN, sockel.inflate(6, 6), 4)
        stufenecken(screen, figur.farbe, sockel, 4)

        bild = figur.bild
        fuss = bild.get_bounding_rect(min_alpha=20).bottom
        screen.blit(bild, (x - bild.get_width() // 2, y - fuss))

    # Zwischenbild nach einer Runde im Duell
    def zeichne_runde(self, screen):

        rect = self.tafel(screen, 1000, 510, 125)
        mitte = v.breite // 2
        sieger, grund = self.modus.ergebnis

        if sieger is None:
            kopf = t("Unentschieden!")
            farbe = WEISS
            stand = t("Die Runde zählt nicht und wird wiederholt.")
            knopf = t("Runde {} wiederholen").format(self.gespielt + 1)
        else:
            figur = self.figuren[sieger]
            kopf = t("Runde an {}!").format(figur.name)
            farbe = figur.farbe
            rest = RUNDEN - self.gespielt
            stand = (
                t("Noch 1 Runde") if rest == 1
                else t("Noch {} Runden").format(rest)
            )
            knopf = t("Weiter: Runde {}").format(self.gespielt + 1)

            klartext(
                screen,
                t("Runde {} von {}").format(self.gespielt, RUNDEN),
                self.mittel, GOLD, mitte, rect.y + 30
            )

        self.titel(screen, kopf, farbe, rect.y + 70)
        klartext(screen, t(grund), self.mittel, WEISS, mitte, rect.y + 145)

        pygame.draw.rect(screen, SCHATTEN, (rect.x + 60, rect.y + 190, 880, 4))
        klartext(
            screen, t("Spielstand"), self.mittel, BLASS, mitte, rect.y + 215
        )
        self.punktestand(screen, self.schrift, rect.y + 250)
        klartext(screen, stand, self.mittel, GOLD, mitte, rect.y + 310)

        self.zeichne_knoepfe(screen, (knopf,))
        klartext(
            screen, t("ENTER: weiter   ESC: Menü"), self.klein, BLASS,
            mitte, rect.bottom - 40
        )

    # Nach der letzten Runde: der Gesamtsieger
    def zeichne_gesamtsieger(self, screen):

        rect = self.tafel(screen, 1000, 640)
        mitte = v.breite // 2
        figur = self.figuren[0 if self.punkte[0] > self.punkte[1] else 1]

        # Farbiger Rahmen: man sieht sofort, wessen Sieg es ist
        pygame.draw.rect(screen, figur.farbe, rect.inflate(-32, -32), 6)

        klartext(
            screen, t("GESAMTSIEGER"), self.schrift, GOLD, mitte, rect.y + 40
        )
        self.titel(
            screen, t("{} GEWINNT!").format(figur.name), figur.farbe,
            rect.y + 80
        )
        self.figur_bild(screen, figur, mitte, rect.y + 315)
        self.punktestand(screen, self.schrift, rect.y + 360)

        klartext(
            screen,
            t("Letzte Runde: {}").format(t(self.modus.ergebnis[1])),
            self.mittel, WEISS, mitte, rect.y + 415
        )
        self.zeichne_knoepfe(screen, (t("Nochmal spielen"), t("Menü")))
        klartext(
            screen, t("Maus oder WASD/Pfeile + ENTER"), self.klein, BLASS,
            mitte, rect.bottom - 56
        )

    # Ende der Modi, in denen man zusammen spielt
    def zeichne_zusammen(self, screen):

        rect = self.tafel(screen, 1000, 640)
        mitte = v.breite // 2

        self.titel(screen, t("Spiel vorbei!"), ROT, rect.y + 40)
        klartext(
            screen, t(self.modus.ergebnis[1]), self.mittel, WEISS,
            mitte, rect.y + 105
        )

        for figur, x in zip(self.figuren, (mitte - 180, mitte + 180)):
            self.figur_bild(screen, figur, x, rect.y + 298)
            klartext(
                screen, figur.name, self.schrift, figur.farbe,
                x, rect.y + 328
            )

        self.titel(
            screen, t("Höhe: {} m").format(self.modus.meter), WEISS,
            rect.y + 372
        )

        if self.neuer_rekord:
            klartext(
                screen, t("NEUER REKORD!"), self.schrift, GOLD,
                mitte, rect.y + 438
            )
        else:
            klartext(
                screen, t("Rekord: {} m").format(self.rekord), self.mittel,
                GOLD, mitte, rect.y + 440
            )

        self.zeichne_knoepfe(screen, (t("Nochmal spielen"), t("Menü")))
        klartext(
            screen, t("Maus oder WASD/Pfeile + ENTER"), self.klein, BLASS,
            mitte, rect.bottom - 56
        )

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

        tasten = [
            t("{} / {} laufen\n{} springen").format(
                *map(tasten_name, satz[:3])
            )
            for satz in STEUERUNG
        ]

        # Übers WLAN hat jeder seine eigene Tastatur
        if self.netz:
            tasten = ("Deine Tasten aus\ndem 2-Spieler-Menü",) * 2

        for i, text in enumerate(tasten):
            x = mitte - 260 + i * 520
            figur = self.figuren[i]
            screen.blit(figur.bild, figur.bild.get_rect(
                midtop=(x, rect.y + 225)
            ))
            klartext(
                screen, figur.name, self.schrift, figur.farbe,
                x, rect.y + 225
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


# Zufällige Zahl der Sekunden in Bildern
def bilder(von, bis):

    return random.randint(int(von * v.fps), int(bis * v.fps))
