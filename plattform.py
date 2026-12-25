
import os
import random
import pygame
import variabel as v

ORDNER = os.path.dirname(os.path.abspath(__file__))

BILDER = {}

BILD_AUSSCHNITT = (136, 135, 1456, 305)

STACHEL_HOEHE = 18


# ==========================================
# TEXTUREN LADEN
# ==========================================

def lade_textur(datei, groesse, ausschnitt=None):

    schluessel = (datei, groesse, ausschnitt)

    if schluessel not in BILDER:

        bild = pygame.image.load(
            os.path.join(ORDNER, datei)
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


# ==========================================
# BEWEGUNGSBEREICH
# ==========================================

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

        self.belohnt = False
        self.meilenstein_belohnt = False
        self.event_belohnt = False

        self.x = float(x)
        self.mitte = x

        self.richtung = random.choice([-1, 1])

        # Bewegung für den Spieler
        self.bewegung_x = 0
        self.bewegung_y = 0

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

        self.bild = lade_textur(
            dateien[typ],
            (breite, bild_hoehe),
            BILD_AUSSCHNITT
        )

        # ==================================
        # DEKORATION
        # ==================================

        if meilenstein:

            self.deko = lade_textur(
                v.bild_statue,
                (55, 75)
            )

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

    def beruehrt(self):

        if self.typ == "fallend":

            if self.fall_start is None:
                self.fall_start = pygame.time.get_ticks()

    # ======================================
    # AKTUALISIEREN
    # ======================================

    def aktualisieren(self, versatz, meter, dt):

        alt_x = self.rect.x
        alt_y = self.rect.y

        self.rect.y += round(versatz)

        # Bewegliche Plattform

        if self.typ == "beweglich":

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

            if vergangen >= v.fall_verzoegerung * 1000:

                self.fall_speed += 900 * dt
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

class PlattformManager:

    def __init__(self):

        self.plattformen = []

        self.gestartet = False
        self.letzte = None

        self.letzte_reihe = []
        self.letzte_welt_hoehe = 0

        self.naechster_checkpoint = v.checkpoint_abstand

        # Challenges

        self.challenge_aktiv = False
        self.challenge_start = None
        self.challenge_dauer = v.challenge_zeit_start

        self.challenge_ziel = None
        self.naechstes_event = v.challenge_ab

        # Verzweigungen

        self.zweig_rest = 0

    # ======================================
    # SPIEL STARTEN
    # ======================================

    def starten(self):

        if self.gestartet:
            return

        self.gestartet = True

        self.letzte = Plattform(
            v.plattform_start_x,
            v.plattform_start_y,
            250,
            v.plattform_dicke,
            "start"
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

    def typ_auswaehlen(self, meter):

        schwierigkeit = self.schwierigkeit(meter)

        # Maximale Schwierigkeit: fallende und bewegliche
        # Plattformen, dazu nur wenige normale

        if schwierigkeit >= 1:

            if random.random() < v.gras_anteil_max:
                return "gras"

            return random.choice(["fallend", "beweglich"])

        # Alle Arten können von Anfang an vorkommen.
        # Normale Plattformen werden langsam seltener.

        p_gras = 0.72 - schwierigkeit * 0.57

        p_beweglich = 0.14 + schwierigkeit * 0.16

        p_stacheln = 0.07 + schwierigkeit * 0.20

        p_fallend = 0.07 + schwierigkeit * 0.21

        r = random.random()

        if r < p_gras:
            return "gras"

        r -= p_gras

        if r < p_beweglich:
            return "beweglich"

        r -= p_beweglich

        if r < p_stacheln:
            return "stacheln"

        return "fallend"

    # ======================================
    # ÜBERSCHNEIDUNGEN VERHINDERN
    # ======================================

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
            v.sprung_max_horizontal * 0.65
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

    def neue_plattform(self):

        schwierigkeit = self.schwierigkeit(
            self.letzte_welt_hoehe / v.pixel_pro_meter
        )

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

        # Letzte Stufen vor dem Meilenstein so aufteilen,
        # dass keine winzige Reststufe übrig bleibt
        rest = (
            naechster_meilenstein * v.pixel_pro_meter
            - self.letzte_welt_hoehe
        )

        meilenstein = rest <= max_hoehe

        if not meilenstein and rest < 2 * min_hoehe:

            schritt = rest // 2
            welt_hoehe = self.letzte_welt_hoehe + schritt
            meter = welt_hoehe / v.pixel_pro_meter
            y = self.letzte_reihe[0].rect.top - schritt

        if meilenstein:

            welt_hoehe = (
                naechster_meilenstein * v.pixel_pro_meter
            )

            meter = naechster_meilenstein

            schritt = (
                welt_hoehe - self.letzte_welt_hoehe
            )

            y = self.letzte_reihe[0].rect.top - schritt

        # ==================================
        # VERZWEIGUNGEN
        # ==================================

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

        if meilenstein:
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

        for i in range(anzahl):

            breite = random.randint(
                min_breite,
                max_breite
            )

            if meilenstein:
                breite = 250

            eltern = random.choice(sichere_eltern)

            if anzahl > 1:
                richtung = -1 if i % 2 == 0 else 1
            else:
                richtung = None

            if meilenstein:

                typ = "stein"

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

        if not neue_reihe:

            eltern = random.choice(sichere_eltern)

            breite = v.plattform_min_breite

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
                "stein" if meilenstein else sichere_typen[0],
                meter,
                checkpoint=meilenstein,
                meilenstein=meilenstein
            )

            self.plattformen.append(p)
            neue_reihe.append(p)

        self.letzte_reihe = neue_reihe

        self.letzte = neue_reihe[0]
        self.letzte_welt_hoehe = welt_hoehe

    # ======================================
    # ALLE PLATTFORMEN AKTUALISIEREN
    # ======================================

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

        while self.letzte.rect.top > -300:
            self.neue_plattform()

        self.plattformen = [
            p for p in self.plattformen
            if p.rect.top < v.hoehe + 150
            or p in self.letzte_reihe
        ]

    # ======================================
    # CHALLENGE STARTEN
    # ======================================

    def challenge_starten(self, meter):

        self.challenge_aktiv = True

        self.challenge_start = pygame.time.get_ticks()

        self.challenge_ziel = (
            meter + v.checkpoint_abstand
        )

    # ======================================
    # CHALLENGE RESTZEIT
    # ======================================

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

    def challenge_beenden(self, meter):

        self.challenge_aktiv = False
        self.challenge_start = None

        self.naechstes_event = (
            meter
            + v.challenge_pause
            + random.randint(0, 50)
        )

        self.challenge_dauer = max(
            v.challenge_zeit_min,
            self.challenge_dauer
            - v.challenge_zeit_abzug
        )

    # ======================================
    # LANDUNG
    # ======================================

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

        if (
            self.challenge_aktiv
            and p.meter >= self.challenge_ziel
        ):

            rest = self.restzeit()

            if rest is not None and rest > 0:

                anzeige.challenge_punkte += (
                    v.challenge_bonus
                    + int(
                        rest
                        * v.challenge_punkte_pro_sekunde
                    )
                )

            self.challenge_beenden(
                anzeige.meter
            )

    # ======================================
    # CHALLENGE ÜBERPRÜFEN
    # ======================================

    def challenge_pruefen(self, meter):

        if self.challenge_aktiv:

            if self.restzeit() <= 0:
                self.challenge_beenden(meter)

            return

        if meter >= self.naechstes_event:

            if random.random() < v.challenge_wahrscheinlichkeit:

                self.challenge_starten(meter)

            else:

                self.naechstes_event = (
                    meter + v.challenge_pause
                )

    # ======================================
    # ZEICHNEN
    # ======================================

    def zeichnen(self, screen):

        if not v.spiel:
            return

        for p in self.plattformen:

            if (
                -100 < p.rect.bottom
                and p.rect.top < v.hoehe
            ):

                p.zeichnen(screen)
