# Skin-Maler: eigene Skins für Pixel Jump pixelweise malen.
# Start: py -3.13 skin_painter.py

import colorsys
import json
import os
import sys

import pygame

import skin_namen
import sprache
from orte import BILDER, DATEN, SCHRIFT, SKINS, finde
from sprache import t

VORLAGE_DATEI = os.path.join(BILDER, "Spieler1.png")
PALETTE_DATEI = os.path.join(DATEN, "skin_painter_palette.json")
SCHRIFT_DATEI = os.path.join(SCHRIFT, "PressStart2P-Regular.ttf")

# Spieler1 ist auf einem Raster von 24 x 24 Kunstpixeln gemalt
RASTER = 24
# So weit darf man über die Figur hinaus malen
UEBERHANG = 0.2

FENSTER = (1200, 760)
LEINWAND = pygame.Rect(10, 60, 660, 660)
ZOOM_STUFEN = [27, 36, 48, 64, 88, 120]
MAX_RUECKGAENGIG = 200
# Kästchen der Farbpaletten
FELD = 30
SPALTEN = 16
EIGENE_REIHEN = 3
# Mischen: die drei großen Felder
FELD_1 = pygame.Rect(700, 428, 60, 46)
FELD_2 = pygame.Rect(810, 428, 60, 46)
ERGEBNIS = pygame.Rect(920, 428, 60, 46)

HINTERGRUND = (32, 36, 56)
KASTEN = (62, 68, 100)
RAHMEN = (150, 160, 200)
GOLD = (255, 215, 0)
WEISS = (255, 255, 255)


def farbe_zu_hex(farbe):
    return "#%02X%02X%02X" % tuple(farbe[:3])


# "#A0B0C0", "a0b0c0" oder "#ABC"; None bei ungültiger Eingabe
def hex_zu_farbe(text):
    text = text.strip().lstrip("#")
    if len(text) == 3:
        text = "".join(z * 2 for z in text)
    if len(text) != 6 or any(z not in "0123456789abcdefABCDEF" for z in text):
        return None
    return tuple(int(text[i:i + 2], 16) for i in (0, 2, 4))


# anteil = Prozent von Farbe A, der Rest ist Farbe B
def mischen(a, b, anteil):
    return tuple(
        int((x * anteil + y * (100 - anteil)) / 100 + 0.5)
        for x, y in zip(a, b)
    )


def baue_palette():
    farben = []
    # Grautöne
    for i in range(SPALTEN):
        wert = round(255 * i / (SPALTEN - 1))
        farben.append((wert, wert, wert))
    # Haut- und Haarfarben
    for code in (
        "FFE5CC FFCFA9 F1B48A C9977C A8724F 8D5524 5C3A21 3B2314 "
        "1C0000 2A1A12 5A3310 8B5A2B B5651D D9A441 F2D16B FFF0B0"
    ).split():
        farben.append(hex_zu_farbe(code))
    # Bunte Farben: 16 Farbtöne in 6 Helligkeiten
    for saettigung, helligkeit in (
        (0.30, 1.0), (0.60, 1.0), (0.90, 1.0),
        (0.90, 0.75), (0.90, 0.50), (0.80, 0.30)
    ):
        for i in range(SPALTEN):
            r, g, b = colorsys.hsv_to_rgb(i / SPALTEN, saettigung, helligkeit)
            farben.append((round(r * 255), round(g * 255), round(b * 255)))
    return farben


# Ein Bild auf das Kunstraster lesen (Mitte jedes Kästchens)
def lese_raster(bild, raster=RASTER):
    breite, hoehe = bild.get_size()
    pixel = {}
    for y in range(raster):
        for x in range(raster):
            farbe = bild.get_at((
                int((x + 0.5) * breite / raster),
                int((y + 0.5) * hoehe / raster)
            ))
            if farbe.a >= 128:
                pixel[(x, y)] = (farbe.r, farbe.g, farbe.b)
    return pixel


# Reicht das normale Raster, oder ist das Bild feiner gezeichnet?
def passendes_raster(bild):
    breite, hoehe = bild.get_size()
    klein = pygame.Surface((RASTER, RASTER), pygame.SRCALPHA)
    for ort, farbe in lese_raster(bild).items():
        klein.set_at(ort, farbe)
    nach = pygame.transform.scale(klein, (breite, hoehe))
    falsch = gesamt = 0
    for y in range(2, hoehe, 5):
        for x in range(2, breite, 5):
            a, b = bild.get_at((x, y)), nach.get_at((x, y))
            if a.a < 128 and b.a < 128:
                continue
            gesamt += 1
            falsch += (a.a < 128) != (b.a < 128) or sum(
                abs(a[i] - b[i]) for i in range(3)
            ) > 45
    return RASTER if falsch <= gesamt * 0.03 else 2 * RASTER


def grenzen(pixel):
    xs = [x for x, _ in pixel]
    ys = [y for _, y in pixel]
    return pygame.Rect(
        min(xs), min(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    )


# Anti-Schummel: Die Füße stehen immer auf der Höhe von Spieler1,
# ein zu schmales Bild wird zusätzlich in die Mitte gerückt
def ausrichten(pixel, figur):
    kasten = grenzen(pixel)
    dy = figur.bottom - kasten.bottom
    dx = 0
    if kasten.width < figur.width:
        dx = figur.centerx - kasten.centerx
    return {(x + dx, y + dy): farbe for (x, y), farbe in pixel.items()}


# Alle Kästchen zwischen zwei Mauspositionen, damit beim
# schnellen Ziehen keine Lücken entstehen
def strich(start, ende):
    schritte = max(abs(ende[0] - start[0]), abs(ende[1] - start[1]), 1)
    return [
        (
            round(start[0] + (ende[0] - start[0]) * i / schritte),
            round(start[1] + (ende[1] - start[1]) * i / schritte)
        )
        for i in range(schritte + 1)
    ]


class Maler:

    def __init__(self):

        sprache.aus_datei()
        pygame.init()
        pygame.display.set_caption(t("Pixel Jump - Skin-Maler"))
        self.screen = pygame.display.set_mode(FENSTER)

        vorlage = pygame.image.load(VORLAGE_DATEI).convert_alpha()
        self.groesse = vorlage.get_size()
        self.vorlage = vorlage
        self.raster = RASTER
        # Bei einem geöffneten Skin: das Bild selbst und was davon im
        # Raster steht. Gespeichert wird nur, was man daran ändert.
        self.basis = None
        self.basis_pixel = {}
        self.basis_gross = None
        self.silhouette = set(lese_raster(vorlage))
        self.figur = grenzen(self.silhouette)
        self.leinwand = pygame.Rect(0, 0, RASTER, RASTER)

        # Malbereich: Figur plus 20 % nach links, rechts und oben.
        # Nach unten nicht, sonst stünde die Figur im Spiel zu hoch.
        rand_x = int(self.figur.width * UEBERHANG)
        rand_y = int(self.figur.height * UEBERHANG)
        self.bereich = pygame.Rect(
            self.figur.x - rand_x,
            self.figur.y - rand_y,
            self.figur.width + 2 * rand_x,
            self.figur.height + rand_y
        ).clip(self.leinwand)
        self.grundbereich = self.bereich.copy()

        self.schrift = self.lade_schrift(10)
        self.klein = self.lade_schrift(8)

        self.pixel = {}
        self.zurueck = []
        self.vor = []
        self.vor_strich = None
        self.letzte_zelle = None
        self.ungespeichert = False
        self.frage = None
        self.meldung = "Viel Spass beim Malen!"

        self.werkzeug = "pinsel"
        self.farbe = (0, 0, 0)
        # Die beiden Farben zum Mischen, None = noch leer
        self.farbe_a = None
        self.farbe_b = None
        # 1 oder 2: dieses Feld wartet auf eine Farbe
        self.warte = None
        self.anteil = 50
        self.palette = baue_palette()
        self.eigene = self.lade_palette()
        self.eigene_scroll = 0

        self.eingabe = None
        self.texte = {"hex": "", "name": "", "skin": ""}
        # Datei des Skins, der gerade bearbeitet wird
        self.datei = None
        # Liste zum Öffnen: (Datei, Bild, Rechteck) oder None
        self.auswahl = None
        # Mit der Tastatur gewählter Skin in dieser Liste
        self.auswahl_wahl = 0

        self.zoom = 0
        self.ecke = [0, 0]
        self.ziehen = None
        self.mitte_ansicht()

        self.baue_knoepfe()
        self.laeuft = True

    def lade_schrift(self, groesse):
        try:
            return pygame.font.Font(SCHRIFT_DATEI, groesse)
        except OSError:
            return pygame.font.Font(None, groesse * 2)

    # ======================================
    # OBERFLÄCHE
    # ======================================

    def baue_knoepfe(self):

        self.knoepfe = []
        x = 10
        for name, text, breite, aktion in (
            ("pinsel", "Pinsel", 90, lambda: self.waehle("pinsel")),
            ("radierer", "Radierer", 108, lambda: self.waehle("radierer")),
            ("pipette", "Pipette", 100, lambda: self.waehle("pipette")),
            ("undo", "Zurück", 90, self.rueckgaengig),
            ("redo", "Vor", 60, self.wiederholen),
            ("minus", "-", 40, lambda: self.zoomen(-1)),
            ("plus", "+", 40, lambda: self.zoomen(1)),
        ):
            self.knoepfe.append(
                (name, text, pygame.Rect(x, 12, breite, 36), aktion)
            )
            x += breite + 8

        for name, text, rect, aktion in (
            ("speichern", "Skin speichern", (940, 12, 244, 36), self.speichern),
            ("oeffnen", "Öffnen", (596, 12, 86, 36), self.zeige_auswahl),
            ("nehmen", "Damit malen", (1000, 436, 180, 32), self.nimm_mischung),
            ("merken", "Behalten", (1070, 560, 110, 32), self.merken),
        ):
            self.knoepfe.append((name, text, pygame.Rect(rect), aktion))

        self.hex_feld = pygame.Rect(760, 64, 130, 32)
        self.skin_feld = pygame.Rect(690, 12, 242, 36)
        self.name_feld = pygame.Rect(700, 560, 360, 32)
        self.regler = pygame.Rect(700, 512, 480, 16)
        self.palette_ort = pygame.Rect(
            700, 108, SPALTEN * FELD, (len(self.palette) // SPALTEN) * FELD
        )
        self.eigene_ort = pygame.Rect(
            700, 626, SPALTEN * FELD, EIGENE_REIHEN * FELD
        )

    def text(self, inhalt, x, y, farbe=WEISS, schrift=None, mitte=False):
        bild = (schrift or self.schrift).render(t(inhalt), True, farbe)
        rect = bild.get_rect(center=(x, y)) if mitte else bild.get_rect(topleft=(x, y))
        self.screen.blit(bild, rect)

    def zelle_groesse(self):
        return ZOOM_STUFEN[self.zoom] * RASTER // self.raster

    # Ansicht so schieben, dass der Malbereich in der Mitte ist
    def mitte_ansicht(self):
        g = self.zelle_groesse()
        self.ecke = [
            LEINWAND.width // 2 - self.bereich.centerx * g - (self.bereich.width % 2) * g // 2,
            LEINWAND.height // 2 - self.bereich.centery * g - (self.bereich.height % 2) * g // 2
        ]
        self.begrenze_ansicht()

    # Man kann die Leinwand nicht aus dem Fenster schieben
    def begrenze_ansicht(self):
        gesamt = self.raster * self.zelle_groesse()
        for i, sicht in enumerate(LEINWAND.size):
            if gesamt <= sicht:
                self.ecke[i] = (sicht - gesamt) // 2
            else:
                self.ecke[i] = max(sicht - gesamt, min(0, self.ecke[i]))

    def zoomen(self, richtung, punkt=None):
        neu = max(0, min(len(ZOOM_STUFEN) - 1, self.zoom + richtung))
        if neu == self.zoom:
            return
        punkt = punkt or LEINWAND.center
        alt = self.zelle_groesse()
        lokal = (punkt[0] - LEINWAND.x, punkt[1] - LEINWAND.y)
        welt = [(lokal[i] - self.ecke[i]) / alt for i in (0, 1)]
        self.zoom = neu
        self.ecke = [
            round(lokal[i] - welt[i] * self.zelle_groesse()) for i in (0, 1)
        ]
        self.begrenze_ansicht()

    def zelle_rect(self, x, y):
        g = self.zelle_groesse()
        return pygame.Rect(
            LEINWAND.x + self.ecke[0] + x * g,
            LEINWAND.y + self.ecke[1] + y * g,
            g, g
        )

    def zelle_bei(self, pos):
        g = self.zelle_groesse()
        return (
            (pos[0] - LEINWAND.x - self.ecke[0]) // g,
            (pos[1] - LEINWAND.y - self.ecke[1]) // g
        )

    # ======================================
    # AKTIONEN
    # ======================================

    def waehle(self, werkzeug):
        self.werkzeug = werkzeug

    def setze_farbe(self, farbe):
        self.farbe = tuple(farbe)
        if self.werkzeug == "radierer":
            self.werkzeug = "pinsel"
        # Wartet ein Mischfeld, landet die Farbe auch dort
        if self.warte == 1:
            self.farbe_a = self.farbe
            self.warte = 2 if self.farbe_b is None else None
        elif self.warte == 2:
            self.farbe_b = self.farbe
            self.warte = 1 if self.farbe_a is None else None

    # None, solange noch eine der beiden Farben fehlt
    def mischfarbe(self):
        if self.farbe_a is None or self.farbe_b is None:
            return None
        return mischen(self.farbe_a, self.farbe_b, self.anteil)

    def nimm_mischung(self):
        if self.mischfarbe() is None:
            self.meldung = "Erst zwei Farben mischen!"
            return
        self.warte = None
        self.setze_farbe(self.mischfarbe())
        self.meldung = t("Mischfarbe {} genommen.").format(farbe_zu_hex(self.farbe))

    def lade_palette(self):
        try:
            with open(PALETTE_DATEI, encoding="utf-8") as datei:
                daten = json.load(datei)
            return [
                (str(e["name"]), hex_zu_farbe(e["farbe"]))
                for e in daten if hex_zu_farbe(e["farbe"])
            ]
        except FileNotFoundError:
            return []
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            # Kaputte Datei nicht einfach überschreiben
            try:
                os.replace(PALETTE_DATEI, PALETTE_DATEI + ".kaputt")
            except OSError:
                pass
            return []

    def speichere_palette(self):
        daten = [{"name": n, "farbe": farbe_zu_hex(f)} for n, f in self.eigene]
        try:
            with open(PALETTE_DATEI, "w", encoding="utf-8") as datei:
                json.dump(daten, datei, ensure_ascii=False, indent=2)
            return True
        except OSError:
            self.meldung = "Palette konnte nicht gespeichert werden!"
            return False

    # Die Mischfarbe mit Namen in die eigene Palette legen
    def merken(self):
        farbe = self.mischfarbe()
        if farbe is None:
            self.meldung = "Erst zwei Farben mischen!"
            return
        name = self.texte["name"].strip() or t("Farbe {}").format(len(self.eigene) + 1)
        self.eigene.append((name, farbe))
        self.texte["name"] = ""
        self.eingabe = None
        self.eigene_scroll = self.max_scroll()
        if self.speichere_palette():
            self.meldung = t('"{}" gemerkt.').format(name)

    def max_scroll(self):
        reihen = (len(self.eigene) + SPALTEN - 1) // SPALTEN
        return max(0, reihen - EIGENE_REIHEN)

    def male(self, zelle):
        if not self.bereich.collidepoint(zelle):
            return
        if self.werkzeug == "radierer":
            self.pixel.pop(zelle, None)
        else:
            self.pixel[zelle] = self.farbe

    def pipette(self, zelle):
        if zelle in self.pixel:
            self.setze_farbe(self.pixel[zelle])
            self.werkzeug = "pinsel"
            self.meldung = t("Farbe {} übernommen.").format(farbe_zu_hex(self.farbe))

    def beende_strich(self):
        if self.vor_strich is not None and self.vor_strich != self.pixel:
            self.zurueck = self.zurueck[-MAX_RUECKGAENGIG + 1:] + [self.vor_strich]
            self.vor = []
            self.ungespeichert = True
        self.vor_strich = None
        self.letzte_zelle = None

    def rueckgaengig(self):
        self.beende_strich()
        if self.zurueck:
            self.vor.append(self.pixel)
            self.pixel = self.zurueck.pop()
            self.ungespeichert = True

    def wiederholen(self):
        self.beende_strich()
        if self.vor:
            self.zurueck.append(self.pixel)
            self.pixel = self.vor.pop()
            self.ungespeichert = True

    # Das fertige Bild in der Größe von Spieler1.png
    def skin_bild(self):
        if self.basis is not None:
            return self.mit_aenderungen()

        klein = pygame.Surface((RASTER, RASTER), pygame.SRCALPHA)
        for ort, farbe in self.pixel.items():
            klein.set_at(ort, farbe)
        return pygame.transform.scale(klein, self.groesse)

    def geaendert(self):
        return [
            ort for ort in set(self.pixel) | set(self.basis_pixel)
            if self.pixel.get(ort) != self.basis_pixel.get(ort)
        ]

    def mit_aenderungen(self):
        bild = self.basis.copy()
        breite, hoehe = bild.get_size()
        for x, y in self.geaendert():
            links, oben = x * breite // self.raster, y * hoehe // self.raster
            kasten = (
                links, oben,
                (x + 1) * breite // self.raster - links,
                (y + 1) * hoehe // self.raster - oben
            )
            bild.fill(self.pixel.get((x, y), (0, 0, 0, 0)), kasten)
        return bild

    def speichern(self):
        self.beende_strich()
        if not self.pixel:
            self.meldung = "Leeres Bild wird nicht gespeichert!"
            return
        # Jeder Name ist eine eigene Datei, fremde bleiben unberührt
        datei, grund = skin_namen.pruefe(self.texte["skin"], self.datei)
        if datei is None:
            self.meldung = grund
            self.eingabe = "skin"
            return
        self.frage = None
        self.eingabe = None

        # Ein geöffneter Skin steht schon richtig
        neu = self.pixel if self.basis else ausrichten(self.pixel, self.figur)
        if neu != self.pixel:
            self.zurueck.append(self.pixel)
            self.vor = []
            self.pixel = neu

        zwischen = os.path.join(SKINS, "_skin_painter_tmp.png")
        try:
            pygame.image.save(self.skin_bild(), zwischen)
            os.replace(zwischen, os.path.join(SKINS, datei))
        except (OSError, pygame.error):
            self.meldung = "Speichern fehlgeschlagen!"
            return
        self.ungespeichert = False
        self.datei = datei
        skin_namen.merke(datei)
        self.meldung = t("Gespeichert: {}").format(datei)

    # Liste der eigenen Skins zum Weiterbearbeiten
    def zeige_auswahl(self):
        self.beende_strich()
        liste = []
        for i, datei in enumerate(skin_namen.eigene_skins()[-28:]):
            try:
                bild = pygame.image.load(os.path.join(SKINS, datei))
            except pygame.error:
                continue
            rect = pygame.Rect(40 + i % 7 * 160, 90 + i // 7 * 160, 150, 150)
            liste.append((datei, bild, rect))
        if liste:
            self.auswahl = liste
            self.auswahl_wahl = 0
        else:
            self.meldung = "Noch keine eigenen Skins gespeichert."

    def oeffne(self, datei, bild):
        self.basis = bild.copy()
        self.basis_gross = None
        self.raster = passendes_raster(bild)
        self.pixel = lese_raster(bild, self.raster)
        self.basis_pixel = dict(self.pixel)
        self.zurueck = []
        self.vor = []

        f = self.raster // RASTER
        self.silhouette = set(lese_raster(self.vorlage, self.raster))
        self.figur = grenzen(self.silhouette)
        self.leinwand = pygame.Rect(0, 0, self.raster, self.raster)

        # Ragt der Skin weiter hinaus (lange Haare, Mütze), wächst der
        # Malbereich mit, damit man alles bearbeiten kann
        g = self.grundbereich
        self.bereich = pygame.Rect(g.x * f, g.y * f, g.w * f, g.h * f)

        if self.pixel:
            self.bereich.union_ip(grenzen(self.pixel))

        self.mitte_ansicht()
        self.datei = datei
        self.texte["skin"] = skin_namen.name_von(datei)
        self.ungespeichert = False
        self.meldung = t("{} geöffnet.").format(datei)

    # Aus dem Inventar: eigene Skins werden geändert, alle anderen als
    # Kopie geöffnet, damit das Original bleibt
    def bearbeite(self, datei):

        try:
            bild = pygame.image.load(finde(datei)).convert_alpha()
        except (OSError, pygame.error):
            self.meldung = "Diese Datei ist kaputt."
            return

        self.oeffne(datei, bild)
        self.zurueck = []

        if datei in skin_namen.eigene_skins():
            return

        self.datei = None
        self.texte["skin"] = skin_namen.freier_name(datei)
        self.ungespeichert = True
        self.meldung = "Kopie: Original bleibt. Speichern!"

    def beenden(self):
        self.beende_strich()
        if self.ungespeichert and self.frage != "ende":
            self.frage = "ende"
            self.meldung = "Nicht gespeichert! Nochmal schließen = weg."
            return
        self.laeuft = False

    # ======================================
    # EINGABEN
    # ======================================

    def ereignis(self, e):

        if e.type == pygame.QUIT:
            self.beenden()
        elif e.type == pygame.MOUSEBUTTONDOWN:
            self.klick(e.pos, e.button)
        elif e.type == pygame.MOUSEMOTION:
            self.bewegung(e)
        elif e.type == pygame.MOUSEBUTTONUP:
            if e.button == 1:
                self.beende_strich()
            if self.ziehen == "regler" and e.button == 1:
                self.ziehen = None
            if self.ziehen == "ansicht" and e.button == 2:
                self.ziehen = None
        elif e.type == pygame.MOUSEWHEEL:
            pos = pygame.mouse.get_pos()
            if LEINWAND.collidepoint(pos):
                self.zoomen(1 if e.y > 0 else -1, pos)
            elif self.eigene_ort.collidepoint(pos):
                self.eigene_scroll = max(
                    0, min(self.max_scroll(), self.eigene_scroll - e.y)
                )
            elif self.regler.inflate(0, 30).collidepoint(pos):
                self.anteil = max(0, min(100, self.anteil + e.y))
        elif e.type == pygame.TEXTINPUT and self.eingabe:
            self.tippe(e.text)
        elif e.type == pygame.KEYDOWN:
            self.taste(e)

    def klick(self, pos, knopf):

        if knopf not in (1, 2, 3):
            return

        if self.auswahl is not None:
            for datei, bild, rect in self.auswahl:
                if knopf == 1 and rect.collidepoint(pos):
                    self.oeffne(datei, bild)
            self.auswahl = None
            return

        self.eingabe = None

        if LEINWAND.collidepoint(pos):
            zelle = self.zelle_bei(pos)
            if knopf == 2:
                self.ziehen = "ansicht"
            elif knopf == 3 or self.werkzeug == "pipette":
                self.pipette(zelle)
            else:
                self.frage = None
                self.vor_strich = dict(self.pixel)
                self.letzte_zelle = zelle
                self.male(zelle)
            return

        for name, _, rect, aktion in self.knoepfe:
            if knopf == 1 and rect.collidepoint(pos):
                if name != "speichern":
                    self.frage = None
                aktion()
                return

        self.frage = None

        if self.hex_feld.collidepoint(pos):
            self.eingabe = "hex"
            self.texte["hex"] = ""
        elif self.skin_feld.collidepoint(pos):
            self.eingabe = "skin"
        elif self.name_feld.collidepoint(pos):
            self.eingabe = "name"
        elif knopf == 1 and self.regler.inflate(16, 16).collidepoint(pos):
            self.ziehen = "regler"
            self.schiebe(pos[0])
        elif self.palette_ort.collidepoint(pos):
            self.setze_farbe(self.palette[self.index_bei(self.palette_ort, pos)])
        elif self.eigene_ort.collidepoint(pos):
            i = self.index_bei(self.eigene_ort, pos) + self.eigene_scroll * SPALTEN
            if i < len(self.eigene):
                if knopf == 1:
                    self.setze_farbe(self.eigene[i][1])
                elif knopf == 3:
                    name = self.eigene.pop(i)[0]
                    self.eigene_scroll = min(self.eigene_scroll, self.max_scroll())
                    if self.speichere_palette():
                        self.meldung = t('"{}" gelöscht.').format(name)
        # Mischen: leeres Feld anklicken, dann eine Farbe wählen
        elif FELD_1.collidepoint(pos):
            self.warte = 1
        elif FELD_2.collidepoint(pos):
            self.warte = 2
        elif ERGEBNIS.collidepoint(pos):
            self.nimm_mischung()

    def index_bei(self, ort, pos):
        return (pos[1] - ort.y) // FELD * SPALTEN + (pos[0] - ort.x) // FELD

    def schiebe(self, x):
        anteil = (x - self.regler.x) / self.regler.width
        # Ganz links nur Farbe 1, ganz rechts nur Farbe 2
        self.anteil = max(0, min(100, 100 - round(anteil * 100)))

    def bewegung(self, e):
        if self.ziehen == "regler":
            self.schiebe(e.pos[0])
        elif self.ziehen == "ansicht":
            self.ecke[0] += e.rel[0]
            self.ecke[1] += e.rel[1]
            self.begrenze_ansicht()
        elif self.vor_strich is not None:
            zelle = self.zelle_bei(e.pos)
            if LEINWAND.collidepoint(e.pos):
                for punkt in strich(self.letzte_zelle or zelle, zelle):
                    self.male(punkt)
                self.letzte_zelle = zelle
            else:
                self.letzte_zelle = None

    def tippe(self, zeichen):
        grenze = {"hex": 7, "name": 30, "skin": skin_namen.MAX_LAENGE}[self.eingabe]
        if self.eingabe == "skin":
            zeichen = "".join(z for z in zeichen if skin_namen.erlaubt(z))
        self.texte[self.eingabe] = (self.texte[self.eingabe] + zeichen)[:grenze]
        # Vollständiger Hex-Code gilt sofort
        if self.eingabe == "hex":
            text = self.texte["hex"].lstrip("#")
            if len(text) == 6 and hex_zu_farbe(text):
                self.setze_farbe(hex_zu_farbe(text))

    def taste(self, e):

        strg = e.mod & pygame.KMOD_CTRL

        if self.eingabe:
            if e.key == pygame.K_ESCAPE:
                self.eingabe = None
            elif e.key == pygame.K_BACKSPACE:
                self.texte[self.eingabe] = self.texte[self.eingabe][:-1]
            elif e.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
                if self.eingabe == "name":
                    self.merken()
                elif self.eingabe == "skin":
                    self.speichern()
                else:
                    farbe = hex_zu_farbe(self.texte["hex"])
                    if farbe:
                        self.setze_farbe(farbe)
                        self.eingabe = None
                    else:
                        self.meldung = "Ungültiger Hex-Code!"
            elif strg and e.key == pygame.K_v:
                try:
                    self.tippe(pygame.scrap.get_text().strip())
                except (pygame.error, AttributeError):
                    pass
            return

        if self.auswahl is not None:
            # Schritte in der Liste: 7 Skins je Reihe
            schritt = {
                pygame.K_a: -1, pygame.K_LEFT: -1,
                pygame.K_d: 1, pygame.K_RIGHT: 1,
                pygame.K_w: -7, pygame.K_UP: -7,
                pygame.K_s: 7, pygame.K_DOWN: 7
            }.get(e.key)

            if e.key == pygame.K_ESCAPE:
                self.auswahl = None
            elif schritt:
                neu = self.auswahl_wahl + schritt
                if 0 <= neu < len(self.auswahl):
                    self.auswahl_wahl = neu
            elif e.key in (
                pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE
            ):
                datei, bild, _ = self.auswahl[self.auswahl_wahl]
                self.oeffne(datei, bild)
                self.auswahl = None
            return

        # ESC schließt wie das X, mit derselben Nachfrage
        if e.key == pygame.K_ESCAPE:
            self.beenden()
            return

        if strg and e.key == pygame.K_s:
            self.speichern()
            return

        self.frage = None

        if strg and e.key == pygame.K_z:
            if e.mod & pygame.KMOD_SHIFT:
                self.wiederholen()
            else:
                self.rueckgaengig()
        elif strg and e.key == pygame.K_y:
            self.wiederholen()
        elif e.key == pygame.K_b:
            self.waehle("pinsel")
        elif e.key in (pygame.K_e, pygame.K_r):
            self.waehle("radierer")
        elif e.key in (pygame.K_i, pygame.K_p):
            self.waehle("pipette")
        elif e.key in (pygame.K_PLUS, pygame.K_KP_PLUS):
            self.zoomen(1)
        elif e.key in (pygame.K_MINUS, pygame.K_KP_MINUS):
            self.zoomen(-1)
        elif e.key in (pygame.K_0, pygame.K_KP0):
            self.zoom = 0
            self.mitte_ansicht()
        elif e.key in (pygame.K_LEFT, pygame.K_RIGHT, pygame.K_UP, pygame.K_DOWN):
            schritt = self.zelle_groesse()
            self.ecke[0] += schritt * ((e.key == pygame.K_LEFT) - (e.key == pygame.K_RIGHT))
            self.ecke[1] += schritt * ((e.key == pygame.K_UP) - (e.key == pygame.K_DOWN))
            self.begrenze_ansicht()

    # ======================================
    # ZEICHNEN
    # ======================================

    # Farbe eines leeren Kästchens
    def hintergrund(self, x, y):
        schach = (x + y) % 2
        if not self.bereich.collidepoint((x, y)):
            return (58, 58, 70) if schach else (64, 64, 76)
        if (x, y) in self.silhouette:
            # Helle Vorlage von Spieler1
            return (170, 200, 245) if schach else (182, 210, 250)
        return (226, 226, 230) if schach else (240, 240, 244)

    def zeichne_leinwand(self):

        self.screen.set_clip(LEINWAND)
        self.screen.fill((20, 22, 36), LEINWAND)

        geaendert = set(self.geaendert()) if self.basis else set()

        for y in range(self.raster):
            for x in range(self.raster):
                rect = self.zelle_rect(x, y)
                if not rect.colliderect(LEINWAND):
                    continue
                if self.basis is None and (x, y) in self.pixel:
                    farbe = self.pixel[(x, y)]
                else:
                    farbe = self.hintergrund(x, y)
                self.screen.fill(farbe, rect)

        if self.basis is not None:
            seite = self.raster * self.zelle_groesse()
            if not self.basis_gross or self.basis_gross.get_width() != seite:
                self.basis_gross = pygame.transform.scale(
                    self.basis, (seite, seite)
                )
            self.screen.blit(self.basis_gross, self.zelle_rect(0, 0).topleft)

            for ort in geaendert:
                self.screen.fill(
                    self.pixel.get(ort) or self.hintergrund(*ort),
                    self.zelle_rect(*ort)
                )

        # Pixel-Raster
        links, oben = self.zelle_rect(0, 0).topleft
        rechts, unten = self.zelle_rect(self.raster, self.raster).topleft
        for i in range(self.raster + 1):
            x, y = self.zelle_rect(i, i).topleft
            pygame.draw.line(self.screen, (128, 128, 144), (x, oben), (x, unten))
            pygame.draw.line(self.screen, (128, 128, 144), (links, y), (rechts, y))

        # Grenze des Malbereichs und Bodenlinie
        a = self.zelle_rect(*self.bereich.topleft).topleft
        b = self.zelle_rect(*self.bereich.bottomright).topleft
        pygame.draw.rect(
            self.screen, GOLD, (a[0], a[1], b[0] - a[0] + 1, b[1] - a[1] + 1), 2
        )
        pygame.draw.line(self.screen, (90, 220, 110), (a[0], b[1]), (b[0], b[1]), 4)

        # Kästchen unter der Maus
        maus = pygame.mouse.get_pos()
        if LEINWAND.collidepoint(maus):
            zelle = self.zelle_bei(maus)
            if self.bereich.collidepoint(zelle):
                pygame.draw.rect(self.screen, (255, 80, 80), self.zelle_rect(*zelle), 2)

        self.screen.set_clip(None)
        pygame.draw.rect(self.screen, RAHMEN, LEINWAND, 2)

    def farbfeld(self, rect, farbe):
        pygame.draw.rect(self.screen, farbe, rect)
        pygame.draw.rect(self.screen, RAHMEN, rect, 1)

    def eingabefeld(self, rect, name, leer):
        aktiv = self.eingabe == name
        pygame.draw.rect(self.screen, (15, 17, 28), rect)
        pygame.draw.rect(self.screen, GOLD if aktiv else RAHMEN, rect, 2)
        inhalt = self.texte[name]
        if aktiv:
            inhalt += "_"
        farbe = WEISS
        if not inhalt:
            inhalt, farbe = t(leer), (130, 135, 165)
        # Bei langen Namen das Ende zeigen
        while len(inhalt) > 1 and self.schrift.size(inhalt)[0] > rect.width - 16:
            inhalt = inhalt[1:]
        self.text(inhalt, rect.x + 8, rect.y + 11, farbe)

    def zeichne_mischen(self):

        self.text("FARBEN MISCHEN", 700, 392, GOLD)

        # Immer sagen, was als Nächstes zu tun ist
        if self.warte:
            hinweis = t("Klick jetzt oben auf eine Farbe! (Feld {})").format(self.warte)
        elif self.mischfarbe() is None:
            hinweis = "Start: Klick auf ein Feld mit ?"
        else:
            hinweis = "Regler schieben, dann 'Damit malen'"
        self.text(hinweis, 700, 412, (120, 235, 150), self.klein)

        blinken = pygame.time.get_ticks() // 350 % 2
        for nummer, rect, farbe, titel in (
            (1, FELD_1, self.farbe_a, "Farbe 1"),
            (2, FELD_2, self.farbe_b, "Farbe 2"),
            (0, ERGEBNIS, self.mischfarbe(), "Ergebnis")
        ):
            self.farbfeld(rect, farbe or KASTEN)
            if farbe is None:
                self.text("?", rect.centerx, rect.centery, mitte=True)
            if self.warte == nummer and blinken:
                pygame.draw.rect(self.screen, GOLD, rect.inflate(8, 8), 4)
            self.text(titel, rect.centerx, 486, schrift=self.klein, mitte=True)

        self.text("+", 785, 451, mitte=True)
        self.text("=", 895, 451, mitte=True)

        # Regler: links Farbe 1, rechts Farbe 2
        a = self.farbe_a or (110, 110, 120)
        b = self.farbe_b or (110, 110, 120)
        for i in range(self.regler.width):
            pygame.draw.line(
                self.screen,
                mischen(a, b, 100 - i * 100 / self.regler.width),
                (self.regler.x + i, self.regler.y),
                (self.regler.x + i, self.regler.bottom - 1)
            )
        griff = self.regler.x + round(self.regler.width * (100 - self.anteil) / 100)
        pygame.draw.rect(self.screen, WEISS, (griff - 5, self.regler.y - 6, 10, 28))
        pygame.draw.rect(self.screen, (0, 0, 0), (griff - 5, self.regler.y - 6, 10, 28), 2)
        self.text(
            t("{}% Farbe 1 + {}% Farbe 2").format(self.anteil, 100 - self.anteil),
            940, 544, mitte=True, schrift=self.klein
        )
        self.eingabefeld(self.name_feld, "name", "Name der Farbe")

    def zeichne_auswahl(self):

        self.screen.fill(HINTERGRUND)
        self.text("Welchen Skin öffnen?  (ENTER: öffnen   ESC: zurück)", 40, 40, GOLD)
        for datei, bild, rect in self.auswahl:
            pygame.draw.rect(self.screen, (150, 200, 240), rect)
            self.screen.blit(pygame.transform.scale(bild, (130, 130)), (rect.x + 10, rect.y))
            self.text(
                skin_namen.name_von(datei), rect.centerx, rect.bottom - 10,
                (0, 0, 0), self.klein, mitte=True
            )

        rect = self.auswahl[self.auswahl_wahl][2]
        pygame.draw.rect(self.screen, GOLD, rect.inflate(6, 6), 4)

    def zeichnen(self):

        self.screen.fill(HINTERGRUND)
        self.zeichne_leinwand()

        for name, text, rect, _ in self.knoepfe:
            aktiv = name == self.werkzeug
            pygame.draw.rect(self.screen, GOLD if aktiv else KASTEN, rect)
            pygame.draw.rect(self.screen, RAHMEN, rect, 2)
            self.text(
                text, rect.centerx, rect.centery,
                (0, 0, 0) if aktiv else WEISS, mitte=True
            )

        # Aktuelle Farbe und Hex-Eingabe
        self.farbfeld(pygame.Rect(700, 60, 44, 40), self.farbe)
        self.eingabefeld(self.hex_feld, "hex", farbe_zu_hex(self.farbe))
        self.text("Hex-Code", 902, 76, schrift=self.klein)

        for i, farbe in enumerate(self.palette):
            rect = pygame.Rect(
                self.palette_ort.x + i % SPALTEN * FELD,
                self.palette_ort.y + i // SPALTEN * FELD,
                FELD - 2, FELD - 2
            )
            pygame.draw.rect(self.screen, farbe, rect)
            if farbe == self.farbe:
                pygame.draw.rect(self.screen, GOLD, rect.inflate(4, 4), 3)

        self.zeichne_mischen()

        # Eigene Palette
        self.text("MEINE PALETTE", 700, 606, GOLD)
        maus = pygame.mouse.get_pos()
        start = self.eigene_scroll * SPALTEN
        hinweis = "Rechtsklick löscht"
        for i in range(SPALTEN * EIGENE_REIHEN):
            rect = pygame.Rect(
                self.eigene_ort.x + i % SPALTEN * FELD,
                self.eigene_ort.y + i // SPALTEN * FELD,
                FELD - 2, FELD - 2
            )
            if start + i < len(self.eigene):
                name, farbe = self.eigene[start + i]
                self.farbfeld(rect, farbe)
                if rect.collidepoint(maus):
                    hinweis = name[:18] + " " + farbe_zu_hex(farbe)
            else:
                pygame.draw.rect(self.screen, KASTEN, rect, 1)
        self.text(hinweis, 860, 607, schrift=self.klein)

        self.eingabefeld(self.skin_feld, "skin", "Skin-Name")
        self.text(self.meldung, 700, 730, (120, 235, 150), self.klein)
        self.text(
            "Rad: Zoom   Mitte ziehen: schieben   Rechts: Pipette   ESC: schließen",
            10, 735, RAHMEN, self.klein
        )

        if self.auswahl is not None:
            self.zeichne_auswahl()

        pygame.display.flip()

    def starten(self):
        uhr = pygame.time.Clock()
        pygame.key.start_text_input()
        while self.laeuft:
            for e in pygame.event.get():
                self.ereignis(e)
            self.zeichnen()
            uhr.tick(60)
        pygame.quit()


if __name__ == "__main__":
    maler = Maler()

    if len(sys.argv) > 1:
        maler.bearbeite(os.path.basename(sys.argv[1]))

    maler.starten()
