# Ein Lauf im Turm-Duell: die Endlos-Welt aus einem Code, ohne Wind und
# Ballon. Gleicher Code, gleicher Turm. Eigener Rekord und Skins bleiben
# unberührt. Läuft in spiel.py wie ein Level (neustart, schritt, zeichnen).

import bisect
import contextlib
import random

import pygame
import turm_daten
import variabel as v
import zweispieler

from anzeige import Anzeige
from helfer import LAUF_TASTEN, SPRUNG_TASTEN, pfad, text_zeichnen
from himmel import Himmel
from menue_grafik import schreiben, umriss_text
from plattform import PlattformManager
from spieler import Spieler
from sprache import t

# Deckkraft der Geister (0 bis 255)
GEIST_DECKKRAFT = 100
# Nur jedes so vielte Bild wird für den Geist gemerkt
ABSTAND = 4
GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
BLASS = (170, 180, 210)


def eigener_name():

    return (
        turm_daten.lade_name()
        or zweispieler.daten_laden()["namen"][0]
        or t("Ich")
    )


# Wie im Endlosspiel, nur unabhängig davon, wo bewegliche Plattformen gerade
# fahren: Neue Reihen richten sich nach der Mitte ihres Wegs
class TurmPlattformen(PlattformManager):

    def neue_plattform(self):

        fahrend = [
            (p, p.rect.x) for p in self.letzte_reihe if p.typ == "beweglich"
        ]

        for p, _ in fahrend:
            p.rect.x = p.mitte

        super().neue_plattform()

        for p, x in fahrend:
            p.rect.x = x


class TurmLauf:

    def __init__(self, code, effekte):

        self.code = code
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

    # Der Turm hat seinen eigenen Zufall: nichts anderes bringt ihn durcheinander
    @contextlib.contextmanager
    def turm_zufall(self):

        alt = random.getstate()
        random.setstate(self.zufall)

        try:
            yield

        finally:
            self.zufall = random.getstate()
            random.setstate(alt)

    def neustart(self):

        v.game_over = False
        # Plattformen entstehen nur, wenn v.spiel gilt
        v.spiel = True
        self.zufall = random.Random(turm_daten.seed(self.code)).getstate()

        with self.turm_zufall():
            self.manager = TurmPlattformen()
            self.manager.aktualisieren(0, 0, 1 / 60)

        self.spieler = Spieler(v.skin, v.breite)
        self.spieler.sprungtaste = True
        self.kamera = 0
        self.bild_nr = 0
        self.weg = []
        self.platz = 0
        # Mit Entwicklermodus zählt der Lauf nicht
        self.geschummelt = False
        # Zeit-Code: im Ziel angekommen
        self.geschafft = False

        daten = turm_daten.lade(self.code)
        self.beste = turm_daten.rangliste(self.code, daten)
        # [(Beschriftung, Zeiten, Weg)]
        eigene = [(t("Dein Bester"), daten["geist"])] if daten["geist"] else []
        # Ohne Haken in der Rangliste bleibt der Geist weg
        aus = turm_daten.geister_aus()
        self.geister = [
            (name, [p[0] for p in lauf["weg"]], lauf["weg"])
            for name, lauf in
            eigene + [(g["name"], g) for g in daten["fremde"]]
            if lauf["name"].casefold() not in aus
        ]

        self.anzeige.zuruecksetzen()
        self.himmel.zuruecksetzen()
        self.effekte.zuruecksetzen()

    @property
    def vorbei(self):

        return v.game_over

    @property
    def pausierbar(self):

        return not self.vorbei and self.anzeige.laeuft

    def schritt(self, tasten, dt):

        if self.vorbei:
            return

        self.geschummelt = self.geschummelt or v.entwickler
        spieler, manager, anzeige = self.spieler, self.manager, self.anzeige
        effekte = self.effekte
        war_am_boden = spieler.am_boden
        war_platte = spieler.rutsch_platte
        war_challenge = manager.challenge_aktiv
        vorher_challenge = anzeige.challenge_punkte
        vorher_meilenstein = anzeige.meilenstein_punkte

        # Die Zeit läuft ab dem ersten Tastendruck
        if any(tasten[k] for k in LAUF_TASTEN[v.tasten_laufen][1]) \
                or tasten[SPRUNG_TASTEN[v.taste_springen][1]]:
            anzeige.starten()

        spieler.bewegen(
            tasten, manager.plattformen, v.boden_y + self.kamera,
            anzeige, manager
        )

        if spieler.rutsch_platte not in (None, war_platte):
            effekte.spiele("rutschen")

        if war_am_boden and spieler.sprungkraft < 0:
            effekte.spiele("sprung")
            effekte.staub(*spieler.rect.midbottom, 6)
        elif not war_am_boden and spieler.am_boden:
            effekte.spiele("landung")
            effekte.staub(*spieler.rect.midbottom)

        versatz = max(0, v.kamera_hoehe - spieler.rect.top)

        if versatz:
            spieler.verschieben(versatz)
            self.kamera += versatz

        with self.turm_zufall():
            manager.aktualisieren(versatz, anzeige.meter, dt)

        anzeige.aktualisieren(
            max(0, v.boden_y + self.kamera - spieler.rect.bottom)
        )
        manager.challenge_pruefen()

        if anzeige.challenge_punkte > vorher_challenge:
            effekte.spiele("geschafft")
            effekte.konfetti(*spieler.rect.midtop)
            effekte.melden("CHALLENGE GESCHAFFT!", (90, 230, 120))
        elif war_challenge and not manager.challenge_aktiv:
            effekte.spiele("verpasst")
            effekte.melden("ZEIT ABGELAUFEN", (255, 90, 90))
        elif manager.challenge_aktiv and not war_challenge:
            effekte.spiele("start")
            effekte.melden("CHALLENGE! AB ZUM ZIEL", (255, 220, 60))

        if anzeige.meilenstein_punkte > vorher_meilenstein:
            effekte.spiele("meilenstein")
            effekte.sterne(*spieler.rect.midtop)

        # Ohne Kameraversatz merken: [Zeit, Mitte, Füße]
        if anzeige.laeuft and self.bild_nr % ABSTAND == 0:
            self.weg.append(self.stelle())

        self.bild_nr += 1

        if turm_daten.ist_zeit(self.code) and anzeige.meter >= turm_daten.ZIEL:
            self.geschafft = True
            v.game_over = True

        elif spieler.rect.top > v.hoehe:

            if v.entwickler:
                spieler.rect.bottom = v.hoehe
                spieler.y = float(spieler.rect.y)
                spieler.sprungkraft = -30
                spieler.stand_plattform = None
            else:
                v.game_over = True

        effekte.aktualisieren(versatz)
        self.himmel.aktualisieren(versatz, self.kamera)

        if self.vorbei:
            self.ende()

    def stelle(self):

        return [
            self.anzeige.zeit, self.spieler.rect.centerx,
            self.spieler.rect.bottom - self.kamera
        ]

    def ende(self):

        self.anzeige.stoppen()
        self.effekte.musik_stopp()
        self.effekte.spiele("geschafft" if self.geschafft else "ende")

        if not self.geschummelt and self.weg:
            name = eigener_name()
            neuer_bester = turm_daten.melde(
                self.code, name, self.anzeige.meter,
                self.anzeige.punkte, self.weg + [self.stelle()]
            )
            self.beste = turm_daten.rangliste(
                self.code, turm_daten.lade(self.code)
            )

            # Hervorgehoben wird nur eine neue eigene Bestleistung
            if neuer_bester:
                self.platz = next((
                    i + 1 for i, p in enumerate(self.beste)
                    if p["name"].casefold() == name.casefold()
                ), 0)

    # ===== Zeichnen =====

    def zeichne_welt(self, screen):

        self.himmel.zeichnen(screen)

        for p in self.manager.plattformen:
            if -100 < p.rect.bottom and p.rect.top < v.hoehe:
                p.zeichnen(screen)

    # Eine durchsichtige Figur mit Namen; x, y sind Mitte und Füße in der Welt
    def zeichne_figur(self, screen, name, x, y, bild):

        bild = bild.copy()
        bild.set_alpha(GEIST_DECKKRAFT)
        oben = y + self.kamera

        if -50 < oben < v.hoehe + 100:
            screen.blit(bild, bild.get_rect(
                midbottom=(x, oben + self.spieler.fuss_rand)
            ))
            schreiben(
                screen, name, self.anzeige.schrift_dev, WEISS,
                center=(x, oben - 90)
            )

    def zeichne_geister(self, screen):

        if not self.anzeige.laeuft:
            return

        for name, zeiten, weg in self.geister:
            i = max(0, bisect.bisect_right(zeiten, self.anzeige.zeit) - 1)
            zeit, x, y = weg[i]

            # Zwischen zwei gemerkten Stellen gleiten
            if i + 1 < len(weg) and weg[i + 1][0] > zeit:
                z2, x2, y2 = weg[i + 1]
                anteil = max(0, min(1, (self.anzeige.zeit - zeit) / (z2 - zeit)))
                x = int(x + (x2 - x) * anteil)
                y = int(y + (y2 - y) * anteil)

            self.zeichne_figur(screen, name, x, y, self.spieler.bild)

    def zeilen(self):

        zeilen = [
            "Code: " + self.code,
            t("HOEHE: {} m").format(self.anzeige.meter),
            t("PUNKTE: {}").format(self.anzeige.punkte),
            t("ZEIT: {}").format(self.anzeige.zeit_formatieren())
        ]
        if turm_daten.ist_zeit(self.code):
            zeilen.append(t("ZIEL: {} m").format(turm_daten.ZIEL))

        rest = self.manager.restzeit()

        if rest is not None:
            zeilen.append(f"CHALLENGE: {max(0, rest):.1f} s")

        return zeilen

    def zeichne_spiel(self, screen, hinweis):

        self.zeichne_welt(screen)
        self.zeichne_geister(screen)
        self.spieler.zeichnen(screen)
        self.effekte.zeichnen(screen)
        schrift = self.anzeige.schrift

        for i, text in enumerate(self.zeilen()):
            y = v.hud_y + i * (schrift.get_linesize() + v.hud_abstand)
            screen.blit(
                schrift.render(text, True, (20, 20, 20)), (v.hud_x + 2, y + 2)
            )
            screen.blit(schrift.render(text, True, v.farbe_hud), (v.hud_x, y))

        bild = self.anzeige.schrift_dev.render(t(hinweis), True, v.farbe_hud)
        screen.blit(bild, bild.get_rect(topright=(v.breite - 20, 20)))

    def zeichne_liste(self, screen, oben):

        for i, platz in enumerate(self.beste):
            schreiben(
                screen,
                "%d. %s  %s" % (i + 1, platz["name"], turm_daten.wert_text(
                    self.code, platz["meter"], platz["zeit"]
                )),
                self.schrift, GOLD if i + 1 == self.platz else BLASS,
                midtop=(v.breite // 2, oben + i * 40)
            )

    def zeichnen(self, screen):

        if not self.vorbei:
            self.zeichne_spiel(screen, "E: Neustart   ESC: Pause   T: Ton")
            return

        mitte = v.breite // 2
        screen.fill((20, 20, 20))
        if self.geschafft:
            umriss_text(screen, "GESCHAFFT!", self.gross, GOLD, mitte, 90)
        else:
            text_zeichnen(
                screen, v.text_gameover, self.gross, v.farbe_gameover,
                mitte, 90
            )
        text_zeichnen(
            screen,
            "Code: %s   %d m   %s" % (
                self.code, self.anzeige.meter,
                self.anzeige.zeit_formatieren()
            ),
            self.schrift, v.farbe_neustart, mitte, 230
        )
        umriss_text(
            screen, "Beste Läufe mit diesem Code", self.schrift, GOLD,
            mitte, 330
        )
        self.zeichne_liste(screen, 370)
        text_zeichnen(
            screen, v.text_neustart, self.schrift, v.farbe_neustart, mitte, 630
        )
        text_zeichnen(screen, "ESC: Menü", self.schrift, BLASS, mitte, 690)
