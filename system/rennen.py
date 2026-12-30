# Live-Rennen: beide klettern denselben Turm auf dem eigenen PC und sehen
# den anderen als durchsichtige Figur. Kein Anhalten, keine Pause. Gewonnen
# hat, wer höher kommt, bei Zeit-Codes wer schneller im Ziel ist. Drei Runden
# sind ein Turnier.

import pygame
import turm_daten
import variabel as v

from menue_grafik import schreiben, umriss_text
from sprache import t
from turm import BLASS, GOLD, WEISS, TurmLauf

COUNTDOWN = 3000
# Nur jedes so vielte Bild wird gesendet
ABSTAND = 3
# So viele Runden hat ein Turnier
RUNDEN = 3
ROT = (255, 90, 90)


class Rennen(TurmLauf):

    pausierbar = False

    def __init__(self, verbindung, effekte):

        self.netz = verbindung
        self.takt = 0
        # Gewonnene Runden im Turnier: [ich, der andere]
        self.stand = [0, 0]
        super().__init__(verbindung.code, effekte)

    def neustart(self):

        super().neustart()
        # Im Rennen zählt nur der andere, keine alten Geister
        self.geister = []
        self.gegner = None
        self.gewertet = False

        if self.runde_im_turnier == 1:
            self.stand = [0, 0]

        self.start = pygame.time.get_ticks() + COUNTDOWN
        # Wann ESC zum ersten Mal gedrückt wurde
        self.esc = -10 ** 9

    @property
    def runde_im_turnier(self):

        return (self.netz.runde - 1) % RUNDEN + 1

    # 1: ich bin vorn, -1: der andere, 0: gleich
    def vergleich(self):

        ich = turm_daten.rang(self.code, {
            "meter": self.anzeige.meter, "punkte": 0,
            "zeit": self.anzeige.zeit
        })
        er = turm_daten.rang(self.code, {
            "meter": self.gegner["m"], "punkte": 0, "zeit": self.gegner["t"]
        })

        return (ich < er) - (ich > er)

    def schliessen(self):

        self.netz.schliessen()

    # Tasten im Rennen. True: hier bleiben, False: zurück ins Menü
    def behaelt(self, event):

        if event.type != pygame.KEYDOWN:
            return True

        if event.key == pygame.K_ESCAPE:
            jetzt = pygame.time.get_ticks()

            # Fertig oder allein: ein ESC reicht
            if self.beide_fertig or self.netz.weg or jetzt - self.esc < 2500:
                return False

            self.esc = jetzt

        elif (
            event.key in (pygame.K_RETURN, pygame.K_KP_ENTER)
            and self.beide_fertig and self.netz.gastgeber
        ):
            self.netz.runde += 1
            self.netz.code = self.code = turm_daten.neuer_code(
                turm_daten.ist_zeit(self.code)
            )
            self.neustart()

        return True

    @property
    def beide_fertig(self):

        return bool(
            self.vorbei and self.gegner and self.gegner["tot"]
        )

    def schritt(self, tasten, dt):

        for nachricht in self.netz.lesen():

            if nachricht["art"] == "pos":
                if nachricht["runde"] == self.netz.runde:
                    self.gegner = nachricht

            # Der Gastgeber hat die nächste Runde gestartet
            elif nachricht["runde"] > self.netz.runde:
                self.netz.runde = nachricht["runde"]
                self.netz.code = self.code = nachricht["code"]
                self.neustart()

        if pygame.time.get_ticks() >= self.start:

            # Beide Uhren laufen ab demselben Augenblick
            if not self.vorbei:
                self.anzeige.starten()

            super().schritt(tasten, dt)

        if self.beide_fertig and not self.gewertet:
            self.gewertet = True
            ergebnis = self.vergleich()

            if ergebnis:
                self.stand[0 if ergebnis > 0 else 1] += 1

        self.takt += 1

        if self.takt % ABSTAND == 0:
            _, x, y = self.stelle()
            self.netz.sende(
                "pos", runde=self.netz.runde, x=x, y=y,
                m=self.anzeige.meter, t=self.anzeige.zeit, tot=self.vorbei
            )

            # Bis der Gast die neue Runde bemerkt, wird sie wiederholt
            if self.netz.gastgeber and self.netz.runde > 1 \
                    and self.gegner is None:
                self.netz.sende("los", code=self.code, runde=self.netz.runde)

    def zeilen(self):

        zeilen = super().zeilen()
        meter = self.gegner["m"] if self.gegner else 0
        zeilen.insert(1, "%s: %d m" % (self.netz.partner_name, meter))

        return zeilen

    def zeichnen(self, screen):

        mitte = v.breite // 2

        if not self.vorbei:
            self.zeichne_spiel(screen, "ESC: Rennen verlassen")

            if self.gegner and not self.gegner["tot"]:
                self.zeichne_figur(
                    screen, self.netz.partner_name, self.gegner["x"],
                    self.gegner["y"], self.spieler.bild
                )

            rest = self.start - pygame.time.get_ticks()

            if rest > 0:
                umriss_text(
                    screen, str(rest // 1000 + 1), self.gross, GOLD,
                    mitte, 300
                )

        else:
            screen.fill((20, 20, 20))
            self.zeichne_ergebnis(screen, mitte)

        if self.netz.weg:
            umriss_text(
                screen, "Verbindung getrennt. ESC: Menü", self.schrift, ROT,
                mitte, 700
            )
        elif pygame.time.get_ticks() - self.esc < 2500:
            umriss_text(
                screen, "Nochmal ESC: Rennen verlassen", self.schrift, ROT,
                mitte, 700
            )

    def zeichne_ergebnis(self, screen, mitte):

        meine = turm_daten.wert_text(
            self.code, self.anzeige.meter, self.anzeige.zeit
        )
        seine = turm_daten.wert_text(
            self.code, self.gegner["m"], self.gegner["t"]
        ) if self.gegner else "0 m"

        if not self.beide_fertig:
            if self.geschafft:
                titel, farbe = "GESCHAFFT!", GOLD
            else:
                titel, farbe = "Du bist unten.", ROT

            unter = t("{} klettert noch: {}").format(
                self.netz.partner_name, seine
            )
        else:
            titel, farbe = {
                1: ("GEWONNEN!", GOLD), -1: ("Verloren.", ROT),
                0: ("Unentschieden!", WEISS)
            }[self.vergleich()]
            unter = "%s: %s" % (self.netz.partner_name, seine)

        umriss_text(screen, titel, self.gross, farbe, mitte, 180)
        schreiben(
            screen, t("Du: {}").format(meine), self.schrift, WEISS,
            midtop=(mitte, 290)
        )
        schreiben(screen, unter, self.schrift, WEISS, midtop=(mitte, 340))
        schreiben(
            screen,
            t("Turnier: Runde {} von {}   Stand {} : {}").format(
                self.runde_im_turnier, RUNDEN, *self.stand
            ),
            self.schrift, GOLD, midtop=(mitte, 420)
        )

        if not self.beide_fertig:
            return

        letzte = self.runde_im_turnier == RUNDEN

        if letzte:
            ich, er = self.stand
            umriss_text(
                screen,
                "TURNIER GEWONNEN!" if ich > er
                else "Turnier verloren." if ich < er
                else "Turnier unentschieden.",
                self.schrift, GOLD if ich >= er else ROT, mitte, 490
            )

        if not self.netz.gastgeber:
            weiter = "Der Gastgeber startet das nächste Rennen."
        elif letzte:
            weiter = "ENTER: neues Turnier"
        else:
            weiter = "ENTER: nächste Runde"

        umriss_text(screen, weiter, self.schrift, BLASS, mitte, 560)
        umriss_text(screen, "ESC: Menü", self.schrift, BLASS, mitte, 610)
