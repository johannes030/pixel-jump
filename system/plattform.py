# Plattformen und ihr Manager: Erzeugen der Welt, Schwierigkeit,
# Meilensteine und Challenges.

import os
import random
import pygame
import variabel as v

from orte import finde
from wetter import ist_schnee

# Zwischenspeicher, damit jedes Bild nur einmal geladen wird
BILDER = {}

# Bereich der PNG-Datei, in dem die Plattform liegt
BILD_AUSSCHNITT = (136, 135, 1456, 305)

# So weit ragen die Stacheln über die Plattform
STACHEL_HOEHE = 18


# ==========================================
# TEXTUREN LADEN
# ==========================================

# Bild laden, zuschneiden und auf die gewünschte Größe bringen
def lade_textur(datei, groesse, ausschnitt=None):

    schluessel = (datei, groesse, ausschnitt)

    if schluessel not in BILDER:

        bild = pygame.image.load(
            finde(datei)
        ).convert_alpha()

        if ausschnitt is not None:

            bild = bild.subsurface(
                pygame.Rect(ausschnitt)
            ).copy()

        # Unsichtbare Bildränder entfernen
        sichtbar = bild.get_bounding_rect(min_alpha=20)

        if sichtbar.width > 0 and sichtbar.height > 0:
            bild = bild.subsurface(sichtbar).copy()

        bild = pygame.transform.scale(
            bild, groesse
        )

        BILDER[schluessel] = bild

    return BILDER[schluessel]


# Fertige Statuen, je Skin nur einmal gebaut
_statuen = {}


def statuen_vergessen():
    _statuen.clear()


# Die Statue am Meilenstein ist die gerade getragene Figur aus Stein
def lade_statue():

    if v.skin not in _statuen:

        try:
            _statuen[v.skin] = baue_statue(v.skin)
        except (pygame.error, OSError, ValueError):
            # Kaputtes Skin-Bild: die alte Statue nehmen
            return lade_textur(v.bild_statue, (55, 75))

    return _statuen[v.skin]


def baue_statue(datei):

    bild = pygame.image.load(finde(datei)).convert_alpha()
    figur = bild.subsurface(bild.get_bounding_rect(min_alpha=20)).copy()

    hoehe = 64
    breite = min(55, max(1, figur.get_width() * hoehe // figur.get_height()))
    figur = pygame.transform.scale(figur, (breite, hoehe))

    # Aus jeder Farbe wird ein Grauton
    for x in range(breite):
        for y in range(hoehe):
            r, g, b, a = figur.get_at((x, y))
            grau = 75 + (r * 30 + g * 59 + b * 11) * 60 // 10000
            figur.set_at((x, y), (grau, grau, min(255, grau + 8), a))

    statue = pygame.Surface((55, 75), pygame.SRCALPHA)
    statue.blit(figur, figur.get_rect(midbottom=(27, 66)))

    # Sockel
    pygame.draw.rect(statue, (60, 62, 72), (6, 65, 43, 10))
    pygame.draw.rect(statue, (135, 138, 150), (8, 67, 39, 6))
    pygame.draw.rect(statue, (185, 188, 198), (8, 67, 39, 2))

    return statue


# Eigene Textur, falls Plattform_Eis.png da ist, sonst Platzhalter
def lade_eis(groesse):

    if os.path.exists(finde(v.textur_eis)):
        return lade_textur(v.textur_eis, groesse)

    bild = pygame.Surface(groesse, pygame.SRCALPHA)

    bild.fill((150, 215, 245))
    pygame.draw.rect(bild, (240, 250, 255), (0, 0, groesse[0], 8))

    for x in range(12, groesse[0] - 12, 40):
        pygame.draw.line(bild, (255, 255, 255), (x, 22), (x + 10, 12), 3)

    pygame.draw.rect(bild, (80, 140, 190), bild.get_rect(), 2)

    return bild


# ==========================================
# BEWEGUNGSBEREICH
# ==========================================

# Linker und rechter Wendepunkt einer beweglichen Plattform
def bewegungs_grenzen(mitte, breite):

    links = max(
        20,
        mitte - v.bewegung_weite
    )

    rechts = min(
        v.breite - breite - 20,
        mitte + v.bewegung_weite
    )

    return links, rechts


def bewegungs_bereich(rect, typ, mitte):

    # Gesamte Fläche, die eine Plattform erreichen kann

    if typ != "beweglich":
        return rect.copy()

    links, rechts = bewegungs_grenzen(
        mitte, rect.width
    )

    return pygame.Rect(
        links,
        rect.y,
        rechts - links + rect.width,
        rect.height
    )


# ==========================================
# PLATTFELD
# ==========================================

# Eine einzelne Plattform. Typen: gras, stein, start, ziel,
# stacheln, fallend, beweglich, eis (rutschig, im Schneesturm)
class Plattform:

    def __init__(
        self,
        x,
        y,
        breite,
        hoehe,
        typ="gras",
        meter=0,
        checkpoint=False,
        meilenstein=False,
        event_start=False
    ):

        self.rect = pygame.Rect(
            x, y, breite, hoehe
        )

        self.typ = typ
        self.meter = meter

        self.checkpoint = checkpoint
        self.meilenstein = meilenstein
        self.event_start = event_start

        # Merker, damit es jede Belohnung nur einmal gibt
        self.belohnt = False
        self.meilenstein_belohnt = False
        self.event_belohnt = False
        self.challenge_dauer = 0

        # Genaue Position und Mitte der Hin-und-her-Bewegung
        self.x = float(x)
        self.mitte = x

        self.richtung = random.choice([-1, 1])

        # Bewegung für den Spieler
        self.bewegung_x = 0
        self.bewegung_y = 0

        # Für fallende Plattformen
        self.fall_start = None
        self.fall_speed = 0.0
        self.fall_rest = 0.0

        self.deko = None
        self.fahne = None

        # ==================================
        # TEXTUREN
        # ==================================

        dateien = {
            "gras": v.textur_gras,
            "start": v.textur_start,
            "ziel": v.textur_ziel,
            "stein": v.textur_stein,
            "stacheln": v.textur_stacheln,
            "fallend": v.textur_fallend,
            "beweglich": v.textur_beweglich
        }

        if typ == "stacheln":
            bild_hoehe = hoehe + STACHEL_HOEHE
        else:
            bild_hoehe = hoehe

        if typ == "eis":
            self.bild = lade_eis((breite, hoehe))

        else:
            self.bild = lade_textur(
                dateien[typ],
                (breite, bild_hoehe),
                BILD_AUSSCHNITT
            )

        # ==================================
        # DEKORATION
        # ==================================

        if meilenstein:

            self.deko = lade_statue()

            self.fahne = lade_textur(
                v.bild_fahne,
                (40, 60)
            )

        elif checkpoint:

            self.deko = lade_textur(
                v.bild_fahne,
                (55, 75)
            )

    # ======================================
    # FALLENDE PLATTFORM
    # ======================================

    # Die Figur ist gelandet: eine fallende Plattform startet ihren Timer
    def beruehrt(self):

        if self.typ == "fallend":

            if self.fall_start is None:
                self.fall_start = pygame.time.get_ticks()

    # ======================================
    # AKTUALISIEREN
    # ======================================

    # Kamera, Hin-und-her-Bewegung und Fallen anwenden
    def aktualisieren(self, versatz, meter, dt):

        alt_x = self.rect.x
        alt_y = self.rect.y

        self.rect.y += round(versatz)

        # Bewegliche Plattform

        if self.typ == "beweglich":

            # Höher oben fahren bewegliche Plattformen schneller
            tempo = (
                v.bewegung_geschwindigkeit
                + min(
                    4,
                    min(1, meter / v.schwierigkeit_max_ab)
                    * v.bewegung_zuwachs_schwer
                    + (meter // 100) * v.bewegung_zuwachs
                )
            )

            self.x += (
                self.richtung * tempo * dt * 60
            )

            links, rechts = bewegungs_grenzen(
                self.mitte, self.rect.width
            )

            if self.x < links:

                self.x = links
                self.richtung = 1

            elif self.x > rechts:

                self.x = rechts
                self.richtung = -1

            self.rect.x = round(self.x)

        # Fallende Plattform

        if self.fall_start is not None:

            vergangen = (
                pygame.time.get_ticks()
                - self.fall_start
            )

            # Nach der Verzögerung immer schneller fallen
            if vergangen >= v.fall_verzoegerung * 1000:

                self.fall_speed += v.fall_beschleunigung * dt
                self.fall_rest += self.fall_speed * dt

                bewegung = int(self.fall_rest)

                self.rect.y += bewegung
                self.fall_rest -= bewegung

        # Kamerabewegung nicht doppelt übernehmen
        self.bewegung_x = self.rect.x - alt_x

        self.bewegung_y = (
            self.rect.y - alt_y - round(versatz)
        )

    # ======================================
    # STACHEL-HITBOX
    # ======================================

    # Zurzeit unbenutzt: die Stacheln prüft spieler.py selbst
    def stachel_kollision(self, rect, vorher_unten=None):

        if self.typ != "stacheln":
            return False

        if vorher_unten is None:
            return False

        # Nur beim Landen tödlich
        return (
            rect.right > self.rect.left
            and rect.left < self.rect.right
            and vorher_unten <= self.rect.top
            and rect.bottom >= self.rect.top
        )

    # ======================================
    # ZEICHNEN
    # ======================================

    # Plattform und eventuell Statue oder Fahne zeichnen
    def zeichnen(self, screen):

        if self.typ == "stacheln":

            screen.blit(
                self.bild,
                (
                    self.rect.x,
                    self.rect.y - STACHEL_HOEHE
                )
            )

        else:

            screen.blit(
                self.bild,
                self.rect.topleft
            )

        if self.deko is not None:

            screen.blit(
                self.deko,
                self.deko.get_rect(
                    midbottom=self.rect.midtop
                )
            )

        if self.fahne is not None:

            screen.blit(
                self.fahne,
                self.fahne.get_rect(
                    midbottom=(
                        self.rect.right - 25,
                        self.rect.top
                    )
                )
            )


# ==========================================
# PLATTFORM-MANAGER
# ==========================================

# Verwaltet alle Plattformen und die laufende Challenge
class PlattformManager:

    def __init__(self):

        self.plattformen = []

        self.gestartet = False
        self.letzte = None

        # Oberste Reihe und ihre Höhe in der Welt (Pixel)
        self.letzte_reihe = []
        self.letzte_welt_hoehe = 0

        # Challenges

        self.challenge_aktiv = False
        self.challenge_start = None
        self.challenge_dauer = 0

        # Höhe (in Metern), auf der der nächste Startblock
        # erscheint, und das Ziel der erzeugten Challenge
        self.naechstes_event = random.randint(
            v.challenge_ab,
            v.challenge_ab + 20
        )
        self.ziel_meter = None

        # Verzweigungen

        # Wie viele Reihen noch mehrere Wege haben
        self.zweig_rest = 0

    # ======================================
    # SPIEL STARTEN
    # ======================================

    # Erste Plattform und die ersten 12 Reihen erzeugen
    def starten(self):

        if self.gestartet:
            return

        self.gestartet = True

        self.letzte = Plattform(
            v.plattform_start_x,
            v.plattform_start_y,
            250,
            v.plattform_dicke,
            "stein"
        )

        self.plattformen.append(self.letzte)

        self.letzte_reihe = [self.letzte]

        self.letzte_welt_hoehe = (
            v.boden_y - v.plattform_start_y
        )

        for _ in range(12):
            self.neue_plattform()

    # ======================================
    # MEILENSTEINE
    # ======================================

    # Feste Höhen aus variabel.py, danach alle 500 m
    def ist_meilenstein(self, meter):

        return (
            meter in v.meilensteine
            or (
                meter > 1000
                and meter % 500 == 0
            )
        )

    # ======================================
    # SCHWIERIGKEIT
    # ======================================

    # 0.0 = leicht, 1.0 = maximale Schwierigkeit
    def schwierigkeit(self, meter):

        return max(
            0.0,
            min(
                1.0,
                meter / v.schwierigkeit_max_ab
            )
        )

    # ======================================
    # PLATTFORMTYP AUSWÄHLEN
    # ======================================

    # Zufälliger Typ; je höher, desto gefährlicher
    def typ_auswaehlen(self, meter):

        schwierigkeit = self.schwierigkeit(meter)

        # Im Schneesturm sind viele Plattformen vereist
        if ist_schnee(meter) and random.random() < v.eis_anteil:
            return "eis"

        # Maximale Schwierigkeit: fallende und bewegliche
        # Plattformen, dazu nur wenige normale

        if schwierigkeit >= 1:

            if random.random() < v.gras_anteil_max:
                return "gras"

            return random.choice(["fallend", "beweglich"])

        # Alle Arten können von Anfang an vorkommen.
        # Normale Plattformen werden langsam seltener.

        r = random.random()

        for typ, leicht in v.anteile_leicht.items():

            schwer = v.anteile_schwer[typ]
            r -= leicht + (schwer - leicht) * schwierigkeit

            if r < 0:
                return typ

        return "gras"

    # ======================================
    # ÜBERSCHNEIDUNGEN VERHINDERN
    # ======================================

    # Prüft, ob rund um die neue Plattform genug Platz ist
    def position_frei(self, rect, typ="gras"):

        abstand = v.plattform_sicherheitsabstand

        pruef_rect = bewegungs_bereich(
            rect, typ, rect.x
        ).inflate(
            abstand * 2,
            abstand
        )

        for p in self.plattformen:

            # Stachelbereich ebenfalls beachten

            hitbox = bewegungs_bereich(
                p.rect, p.typ, p.mitte
            )

            if p.typ == "stacheln":

                hitbox.y -= STACHEL_HOEHE
                hitbox.height += STACHEL_HOEHE

            if pruef_rect.colliderect(hitbox):
                return False

        return True

    # ======================================
    # ERREICHBARE POSITION SUCHEN
    # ======================================

    # Sucht bis zu 60-mal eine erreichbare, freie x-Position
    def position_suchen(
        self,
        eltern,
        y,
        breite,
        richtung=None,
        typ="gras"
    ):

        # Nur ein Teil der maximalen Sprungweite
        # wird genutzt, damit Sprünge fair bleiben.

        max_abstand = int(
            v.sprung_max_horizontal * v.sprung_anteil
        )

        for _ in range(60):

            if richtung == -1:

                x = (
                    eltern.rect.left
                    - breite
                    + random.randint(-max_abstand, 30)
                )

            elif richtung == 1:

                x = (
                    eltern.rect.right
                    + random.randint(-30, max_abstand)
                )

            else:

                x = (
                    eltern.rect.centerx
                    - breite // 2
                    + random.randint(
                        -max_abstand,
                        max_abstand
                    )
                )

            x = max(
                20,
                min(v.breite - breite - 20, x)
            )

            rect = pygame.Rect(
                x,
                y,
                breite,
                v.plattform_dicke
            )

            luecke = max(
                0,
                rect.left - eltern.rect.right,
                eltern.rect.left - rect.right
            )

            if luecke > max_abstand:
                continue

            if self.position_frei(rect, typ):
                return x

        return None

    # ======================================
    # NEUE PLATTFORM ERSTELLEN
    # ======================================

    # Erzeugt oben eine neue Reihe (eine oder mehrere Plattformen)
    def neue_plattform(self):

        schwierigkeit = self.schwierigkeit(
            self.letzte_welt_hoehe / v.pixel_pro_meter
        )

        # 1. Abstand zur vorigen Reihe würfeln
        min_hoehe = v.plattform_min_hoehe

        max_hoehe = min(
            v.sprung_max_vertikal,
            v.plattform_max_hoehe
            + int(schwierigkeit * 10)
        )

        max_hoehe = max(min_hoehe, max_hoehe)

        schritt = random.randint(
            min_hoehe,
            max_hoehe
        )

        welt_hoehe = self.letzte_welt_hoehe + schritt

        meter = welt_hoehe / v.pixel_pro_meter

        y = self.letzte_reihe[0].rect.top - schritt

        # Plattformen werden bis zur maximalen
        # Schwierigkeit immer schmaler

        # 2. Breite je nach Schwierigkeit
        leicht_min = v.plattform_min_breite + 20

        min_breite = leicht_min + int(
            schwierigkeit
            * (v.plattform_min_breite_schwer - leicht_min)
        )

        max_breite = v.plattform_max_breite + int(
            schwierigkeit
            * (
                v.plattform_max_breite_schwer
                - v.plattform_max_breite
            )
        )

        max_breite = max(min_breite, max_breite)

        # ==================================
        # MEILENSTEIN
        # ==================================

        # 3. Nächsten Meilenstein finden
        naechster_meilenstein = None

        for m in v.meilensteine:

            if m * v.pixel_pro_meter > self.letzte_welt_hoehe:

                naechster_meilenstein = m
                break

        if naechster_meilenstein is None:

            naechster_meilenstein = (
                int(
                    self.letzte_welt_hoehe
                    / v.pixel_pro_meter
                    / 500
                ) + 1
            ) * 500

        # Nächste feste Höhe: Meilenstein oder Challenge-Ziel
        fest = naechster_meilenstein

        if self.ziel_meter is not None:
            fest = min(fest, self.ziel_meter)

        # Letzte Stufen davor so aufteilen,
        # dass keine winzige Reststufe übrig bleibt
        rest = (
            fest * v.pixel_pro_meter
            - self.letzte_welt_hoehe
        )

        erreicht = rest <= max_hoehe

        if not erreicht and rest < 2 * min_hoehe:

            schritt = rest // 2
            welt_hoehe = self.letzte_welt_hoehe + schritt
            meter = welt_hoehe / v.pixel_pro_meter
            y = self.letzte_reihe[0].rect.top - schritt

        if erreicht:

            welt_hoehe = fest * v.pixel_pro_meter

            meter = fest

            schritt = (
                welt_hoehe - self.letzte_welt_hoehe
            )

            y = self.letzte_reihe[0].rect.top - schritt

        # 4. Ist diese Reihe etwas Besonderes?
        meilenstein = erreicht and fest == naechster_meilenstein
        ziel = erreicht and fest == self.ziel_meter

        # ==================================
        # CHALLENGE-START UND -ZIEL
        # ==================================

        # Startblock nicht direkt neben einem Meilenstein
        start = (
            self.ziel_meter is None
            and not erreicht
            and meter >= self.naechstes_event
            and rest > 3 * v.pixel_pro_meter
        )

        sonder = None
        dauer = 0

        if start:

            sonder = "start"
            laenge, dauer = self.challenge_werte(meter)
            self.ziel_meter = self.ziel_festlegen(meter + laenge)

        elif ziel:

            sonder = "ziel"
            self.ziel_meter = None

            self.naechstes_event = meter + random.randint(
                v.challenge_pause,
                v.challenge_pause_max
            )

        elif meilenstein:

            sonder = "stein"

        # ==================================
        # VERZWEIGUNGEN
        # ==================================

        # 5. Ein Weg oder mehrere Wege
        if self.zweig_rest <= 0:

            if random.random() < v.verzweigung_wahrscheinlichkeit:

                self.zweig_rest = random.randint(
                    v.verzweigung_min_stufen,
                    v.verzweigung_max_stufen
                )

        if self.zweig_rest > 0:

            anzahl = random.choice([2, 2, 3])
            self.zweig_rest -= 1

        else:

            anzahl = 1

        if sonder:
            anzahl = 1

        neue_reihe = []

        # Mindestens ein sicherer Weg muss existieren.
        sichere_eltern = [
            p for p in self.letzte_reihe
            if p.typ not in ("stacheln", "fallend")
        ]

        # Bei maximaler Schwierigkeit darf auch der Hauptweg
        # fallen, aber nie zwei Reihen hintereinander.
        fallend_erlaubt = (
            self.schwierigkeit(meter) >= 1
            and bool(sichere_eltern)
        )

        if not sichere_eltern:
            sichere_eltern = self.letzte_reihe

        # Bei maximaler Schwierigkeit kein zusätzliches Gras,
        # damit es beim eingestellten Anteil bleibt
        if self.schwierigkeit(meter) >= 1:
            sichere_typen = ["beweglich"]
        else:
            sichere_typen = ["gras", "beweglich"]

        if ist_schnee(meter):
            sichere_typen.append("eis")

        # 6. Plattformen der Reihe erzeugen
        for i in range(anzahl):

            breite = random.randint(
                min_breite,
                max_breite
            )

            if sonder:
                breite = 250

            eltern = random.choice(sichere_eltern)

            if anzahl > 1:
                richtung = -1 if i % 2 == 0 else 1
            else:
                richtung = None

            if sonder:

                typ = sonder

            else:

                typ = self.typ_auswaehlen(meter)

                # Der Hauptweg bleibt begehbar.
                # Gefährliche Plattformen sind Alternativen.

                if (
                    not neue_reihe
                    and typ in ("stacheln", "fallend")
                    and not (typ == "fallend" and fallend_erlaubt)
                ):
                    typ = random.choice(sichere_typen)

            x = self.position_suchen(
                eltern,
                y,
                breite,
                richtung,
                typ
            )

            if x is None:
                continue

            p = Plattform(
                x,
                y,
                breite,
                v.plattform_dicke,
                typ,
                meter,
                checkpoint=meilenstein,
                meilenstein=meilenstein
            )

            self.plattformen.append(p)
            neue_reihe.append(p)

        # ==================================
        # SICHERHEITSPLATTFORM
        # ==================================

        # 7. Falls nirgends Platz war, trotzdem eine setzen,
        # damit es immer weitergeht
        if not neue_reihe:

            eltern = random.choice(sichere_eltern)

            breite = 250 if sonder else v.plattform_min_breite

            x = eltern.rect.centerx - breite // 2

            x = max(
                20,
                min(v.breite - breite - 20, x)
            )

            p = Plattform(
                x,
                y,
                breite,
                v.plattform_dicke,
                sonder or sichere_typen[0],
                meter,
                checkpoint=meilenstein,
                meilenstein=meilenstein
            )

            self.plattformen.append(p)
            neue_reihe.append(p)

        if start:
            neue_reihe[0].challenge_dauer = dauer

        self.letzte_reihe = neue_reihe

        self.letzte = neue_reihe[0]
        self.letzte_welt_hoehe = welt_hoehe

    # ======================================
    # ALLE PLATTFORMEN AKTUALISIEREN
    # ======================================

    # Wird in jedem Bild aufgerufen
    def aktualisieren(
        self,
        kamera_versatz,
        meter=0,
        dt=1/60
    ):

        if not v.spiel:
            return

        if not self.gestartet:
            self.starten()

        for p in self.plattformen:

            p.aktualisieren(
                kamera_versatz,
                meter,
                dt
            )

        # Nach oben nachfüllen
        while self.letzte.rect.top > -300:
            self.neue_plattform()

        # Plattformen weit unter dem Bildschirm löschen
        self.plattformen = [
            p for p in self.plattformen
            if p.rect.top < v.hoehe + 150
            or p in self.letzte_reihe
        ]

    # ======================================
    # CHALLENGE-WERTE
    # ======================================

    # Gibt Länge (Meter) und Zeit (Sekunden) einer Challenge zurück
    def challenge_werte(self, meter):

        # Wird mit der Höhe schwerer, auch nach der
        # maximalen Schwierigkeit noch etwas
        s = self.schwierigkeit(meter)

        extra = max(
            0.0,
            min(1.0, (meter - v.schwierigkeit_max_ab) / 200)
        )

        laenge = round(15 + 10 * s + 10 * extra)

        sekunden_pro_meter = 2.0 - 0.6 * s - 0.3 * extra

        return laenge, laenge * sekunden_pro_meter

    # Höhe des Zielblocks
    def ziel_festlegen(self, ziel):

        ziel = round(ziel)

        # Liegt ein Meilenstein ganz nah, ist er das Ziel
        for m in range(ziel - 3, ziel + 4):

            if self.ist_meilenstein(m):
                return m

        return ziel

    # ======================================
    # CHALLENGE STARTEN
    # ======================================

    # Die Zeit beginnt zu laufen
    def challenge_starten(self, dauer):

        self.challenge_aktiv = True
        self.challenge_dauer = dauer
        self.challenge_start = pygame.time.get_ticks()

    # ======================================
    # CHALLENGE RESTZEIT
    # ======================================

    # Übrige Sekunden, oder None ohne Challenge
    def restzeit(self):

        if not self.challenge_aktiv:
            return None

        vergangen = (
            pygame.time.get_ticks()
            - self.challenge_start
        ) / 1000

        return max(
            0.0,
            self.challenge_dauer - vergangen
        )

    # ======================================
    # CHALLENGE BEENDEN
    # ======================================

    # Challenge ist vorbei (geschafft oder nicht)
    def challenge_beenden(self):

        self.challenge_aktiv = False
        self.challenge_start = None

    # ======================================
    # LANDUNG
    # ======================================

    # Wird bei jeder Landung aufgerufen: Meilenstein, Start, Ziel
    def landung(self, p, anzeige):

        if anzeige is None:
            return

        if (
            p.meilenstein
            and not p.meilenstein_belohnt
        ):

            p.meilenstein_belohnt = True

            anzeige.meilenstein_punkte += (
                v.punkte_pro_meilenstein
            )

        # Startblock: die Zeit läuft ab der Landung
        if p.typ == "start" and not p.event_belohnt:

            p.event_belohnt = True
            self.challenge_starten(p.challenge_dauer)

        # Zielblock: Punkte, wenn die Zeit gereicht hat
        elif p.typ == "ziel" and self.challenge_aktiv:

            rest = self.restzeit()

            if rest > 0:

                anzeige.challenge_punkte += (
                    v.challenge_bonus
                    + int(
                        rest
                        * v.challenge_punkte_pro_sekunde
                    )
                )

            self.challenge_beenden()

    # ======================================
    # CHALLENGE ÜBERPRÜFEN
    # ======================================

    # Zeit abgelaufen?
    def challenge_pruefen(self):

        if self.challenge_aktiv and self.restzeit() <= 0:
            self.challenge_beenden()

    # ======================================
    # ZEICHNEN
    # ======================================

    # Nur sichtbare Plattformen zeichnen
    def zeichnen(self, screen):

        if not v.spiel:
            return

        for p in self.plattformen:

            if (
                -100 < p.rect.bottom
                and p.rect.top < v.hoehe
            ):

                p.zeichnen(screen)
