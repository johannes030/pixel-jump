# Ein gebautes Level spielen: nur die gebauten Plattformen,
# keine Zufallswelt, kein Wetter, kein Ballon, kein Höhen-Rekord.
# Gemerkt wird nur die Bestzeit je Level, samt Weg für den Geist.

import bisect

import pygame
import bestzeiten
import turm_daten
import variabel as v

from anzeige import Anzeige, zeit_text
from helfer import LAUF_TASTEN, SPRUNG_TASTEN, pfad, text_zeichnen
from himmel import Himmel
from plattform import Plattform
from spieler import Spieler
from sprache import t

# Kein Boden: wer herunterfällt, ist raus
KEIN_BODEN = 10 ** 9
# Dort erscheint der Start im Fenster, wenn er weit oben liegt
START_BILD_Y = 550
# Deckkraft des Geists (0 bis 255)
GEIST_DECKKRAFT = 100


# Steht für den PlattformManager: Spieler.bewegen meldet hier Landungen
class LevelPlattformen:

    def __init__(self, platten, kamera):

        self.plattformen = []
        self.geschafft = False
        self.start = None

        for daten in platten:

            p = Plattform(
                daten["x"],
                v.boden_y - daten["hoehe"] + kamera,
                daten["breite"],
                v.plattform_dicke,
                daten["typ"],
                checkpoint=daten["typ"] == "ziel"
            )
            # Feste Richtung: jeder Versuch läuft gleich ab
            p.richtung = daten.get("richtung", 1)
            self.plattformen.append(p)

            if daten["typ"] == "start":
                self.start = p

    def landung(self, p, anzeige):

        if p.typ == "ziel":
            self.geschafft = True


class LevelLauf:

    # effekte darf fehlen (Testen im Editor: ohne Ton)
    # Ohne datei (Testen im Editor) wird keine Bestzeit gemerkt
    def __init__(self, level, effekte=None, datei=None):

        self.level = level
        self.datei = datei
        self.effekte = effekte
        self.himmel = Himmel()
        self.anzeige = Anzeige()
        self.gross = pygame.font.Font(
            pfad(v.schrift_gameover), v.groesse_gameover
        )
        self.schrift = pygame.font.Font(
            pfad(v.schrift_neustart), v.groesse_neustart
        )
        self.neustart()

    def neustart(self):

        v.game_over = False
        self.bestzeit = (
            bestzeiten.beste(self.datei, self.level) if self.datei else None
        )
        self.neue_bestzeit = False
        # Der schnellste Lauf zum Nachsehen und der jetzige zum Merken
        self.geist = (
            bestzeiten.geist(self.datei, self.level) if self.datei else []
        )
        self.geist_zeiten = [punkt[0] for punkt in self.geist]
        # Die Geister der Freunde, ohne die ausgeschalteten
        aus = turm_daten.geister_aus()
        self.freunde = [
            (g["name"], g["weg"], [p[0] for p in g["weg"]])
            for g in (bestzeiten.freunde(self.level) if self.datei else [])
            if g["name"].casefold() not in aus
        ]
        self.name_schrift = pygame.font.Font(pfad(v.schrift_hud), 12)
        self.weg = []
        # Zeiten mit Entwicklermodus zählen nicht
        self.geschummelt = False

        start = next(
            p for p in self.level["plattformen"] if p["typ"] == "start"
        )
        self.kamera = max(0, START_BILD_Y - (v.boden_y - start["hoehe"]))
        self.welt = LevelPlattformen(self.level["plattformen"], self.kamera)

        # Die Figur steht zu Beginn mitten auf dem Start
        self.spieler = Spieler(v.skin, v.breite)
        self.spieler.rect.midbottom = self.welt.start.rect.midtop
        self.spieler.x = float(self.spieler.rect.x)
        self.spieler.y = float(self.spieler.rect.y)
        self.spieler.stand_plattform = self.welt.start
        self.spieler.am_boden = True
        # Die vom Start-Schild noch gehaltene Sprungtaste zählt nicht
        self.spieler.sprungtaste = True

        self.anzeige.zuruecksetzen()
        self.himmel.zuruecksetzen()

        if self.effekte:
            self.effekte.zuruecksetzen()

    @property
    def pausierbar(self):

        return not self.vorbei and self.anzeige.laeuft

    @property
    def vorbei(self):

        return v.game_over or self.welt.geschafft

    def spiele(self, name):

        if self.effekte:
            self.effekte.spiele(name)

    # Ein Bild weiterrechnen
    def schritt(self, tasten, dt):

        if self.vorbei:
            return

        self.geschummelt = self.geschummelt or v.entwickler
        spieler = self.spieler
        war_am_boden = spieler.am_boden
        war_platte = spieler.rutsch_platte

        # Die Zeit läuft ab dem ersten Tastendruck
        if any(tasten[k] for k in LAUF_TASTEN[v.tasten_laufen][1]) \
                or tasten[SPRUNG_TASTEN[v.taste_springen][1]]:
            self.anzeige.starten()

        spieler.bewegen(
            tasten, self.welt.plattformen, KEIN_BODEN,
            manager=self.welt, anzeige=self.anzeige
        )

        if spieler.rutsch_platte not in (None, war_platte):
            self.spiele("rutschen")

        if war_am_boden and spieler.sprungkraft < 0:
            self.spiele("sprung")
        elif not war_am_boden and spieler.am_boden:
            self.spiele("landung")

        versatz = max(0, v.kamera_hoehe - spieler.rect.top)

        if versatz:
            spieler.verschieben(versatz)
            self.kamera += versatz

        for p in self.welt.plattformen:
            p.aktualisieren(versatz, 0, dt)

        self.anzeige.aktualisieren(0)

        # Ohne Kameraversatz merken: [Zeit, Mitte, Füße]
        if self.anzeige.laeuft:
            self.weg.append([
                self.anzeige.zeit, spieler.rect.centerx,
                spieler.rect.bottom - self.kamera
            ])

        if spieler.rect.top > v.hoehe and not self.welt.geschafft:

            if v.entwickler:
                # Wie im Endlosspiel: wieder hochschleudern
                spieler.rect.bottom = v.hoehe
                spieler.y = float(spieler.rect.y)
                spieler.sprungkraft = -30
                spieler.stand_plattform = None
            else:
                v.game_over = True

        if self.effekte:
            self.effekte.aktualisieren(versatz)

        self.himmel.aktualisieren(versatz, self.kamera)

        if self.vorbei:
            self.anzeige.stoppen()

            if self.effekte:
                self.effekte.musik_stopp()

            if self.welt.geschafft and self.datei and not self.geschummelt:
                zeit = self.anzeige.zeit

                if bestzeiten.melde(
                    self.datei, self.level, zeit, self.weg
                ):
                    self.bestzeit = zeit
                    self.neue_bestzeit = True

            self.spiele("geschafft" if self.welt.geschafft else "ende")

    def zeichnen(self, screen, zurueck="ESC: Menü"):

        if self.vorbei:
            self.zeichne_ende(screen, zurueck)
            return

        self.himmel.zeichnen(screen, boden=False)

        for p in self.welt.plattformen:
            if -100 < p.rect.bottom and p.rect.top < v.hoehe + 50:
                p.zeichnen(screen)

        self.zeichne_geist(screen)
        self.zeichne_freunde(screen)
        self.spieler.zeichnen(screen)

        if self.effekte:
            self.effekte.zeichnen(screen)

        schrift = self.anzeige.schrift

        zeilen = [
            t(self.level["name"]),
            t("ZEIT: {}").format(self.anzeige.zeit_formatieren())
        ]

        if self.bestzeit is not None:
            zeilen.append(t("BESTZEIT: {}").format(zeit_text(self.bestzeit)))

        for i, text in enumerate(zeilen):
            y = v.hud_y + i * (schrift.get_linesize() + v.hud_abstand)
            screen.blit(
                schrift.render(text, True, (20, 20, 20)), (v.hud_x + 2, y + 2)
            )
            screen.blit(
                schrift.render(text, True, v.farbe_hud), (v.hud_x, y)
            )

        # Ton gibt es nur im Spiel, nicht beim Testen im Editor
        hinweis = self.anzeige.schrift_dev.render(
            "E: " + t("Neustart") + "   " + t("ESC: Pause" if zurueck == "ESC: Menü" else zurueck)
            + ("   T: " + t("Ton") if self.effekte else ""),
            True, v.farbe_hud
        )
        screen.blit(hinweis, hinweis.get_rect(topright=(v.breite - 20, 20)))

        if v.entwickler:
            text_zeichnen(
                screen, "ENTWICKLERMODUS", self.anzeige.schrift_dev,
                (255, 80, 80), v.breite - 170, 50
            )

    # Durchsichtige Figur an der Stelle, wo der beste Lauf jetzt war
    def zeichne_geist(self, screen):

        if not self.geist or not self.anzeige.laeuft:
            return

        i = bisect.bisect_right(self.geist_zeiten, self.anzeige.zeit) - 1
        _, x, y = self.geist[max(0, i)]

        bild = self.spieler.bild.copy()
        bild.set_alpha(GEIST_DECKKRAFT)
        screen.blit(bild, bild.get_rect(
            midbottom=(x, y + self.kamera + self.spieler.fuss_rand)
        ))

    def zeichne_freunde(self, screen):

        if not self.freunde or not self.anzeige.laeuft:
            return

        bild = self.spieler.bild.copy()
        bild.set_alpha(GEIST_DECKKRAFT)

        for name, weg, zeiten in self.freunde:
            i = bisect.bisect_right(zeiten, self.anzeige.zeit) - 1
            _, x, y = weg[max(0, i)]
            stelle = bild.get_rect(
                midbottom=(x, y + self.kamera + self.spieler.fuss_rand)
            )
            screen.blit(bild, stelle)
            text = self.name_schrift.render(name, True, (255, 255, 255))
            screen.blit(text, text.get_rect(
                midbottom=(x, y + self.kamera - self.spieler.rect.height - 4)
            ))

    # Sieg oder Game Over
    def zeichne_ende(self, screen, zurueck):

        mitte, hoehe = v.breite // 2, v.hoehe // 2
        geschafft = self.welt.geschafft

        screen.fill((20, 60, 35) if geschafft else (20, 20, 20))

        text_zeichnen(
            screen, "GESCHAFFT!" if geschafft else v.text_gameover,
            self.gross,
            (255, 215, 0) if geschafft else v.farbe_gameover,
            mitte, hoehe - 160
        )
        text_zeichnen(
            screen, self.level["name"], self.schrift,
            v.farbe_neustart, mitte, hoehe - 50
        )
        text_zeichnen(
            screen, t("ZEIT: {}").format(self.anzeige.zeit_formatieren()),
            self.schrift, v.farbe_neustart, mitte, hoehe
        )

        if self.neue_bestzeit:
            text_zeichnen(
                screen, "NEUE BESTZEIT!", self.schrift,
                (255, 215, 0), mitte, hoehe + 50
            )
        elif self.bestzeit is not None:
            text_zeichnen(
                screen,
                t("BESTZEIT: {}").format(zeit_text(self.bestzeit)),
                self.schrift, (170, 180, 210), mitte, hoehe + 50
            )

        text_zeichnen(
            screen, v.text_neustart, self.schrift,
            v.farbe_neustart, mitte, hoehe + 100
        )
        text_zeichnen(
            screen, zurueck, self.schrift,
            (170, 180, 210), mitte, hoehe + 160
        )
