# Pause im laufenden Spiel: ESC oder P, und von selbst, wenn das Fenster
# nicht mehr vorne ist. Danach zählt ein Countdown von 3 herunter.
#
# Während der Pause steht die Spieluhr: pygame.time.get_ticks() lässt die
# Pausen weg. So halten Stoppuhr, Challenges und fallende Plattformen an.

import pygame
import menue_grafik
import variabel as v

from helfer import pfad
from sprache import t

COUNTDOWN = 3000
GOLD = (255, 215, 0)
WEISS = (255, 255, 255)

_echte_zeit = pygame.time.get_ticks
_pausiert = 0
# Seit wann die Uhr gerade steht, sonst None
_steht = None


def _spielzeit():

    jetzt = _echte_zeit() if _steht is None else _steht

    return jetzt - _pausiert


pygame.time.get_ticks = _spielzeit


class Pause:

    def __init__(self):

        self.offen = False
        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 20)
        self.gross = pygame.font.Font(pfad(v.schrift_hud), 48)

    def oeffnen(self, screen, mit_neustart):

        global _steht

        self.offen = True
        self.bild = screen.copy()
        dunkel = pygame.Surface((v.breite, v.hoehe))
        dunkel.fill((0, 0, 0))
        dunkel.set_alpha(130)
        self.dunkel = dunkel
        _steht = _echte_zeit()
        # Ab wann der Countdown läuft; None: das Pausenbild ist offen
        self.countdown = None
        self.wahl = 0
        self.aktionen = ["weiter", "neustart", "ton", "menue"]

        if not mit_neustart:
            self.aktionen.remove("neustart")

        pygame.mixer.pause()

    def schliessen(self):

        global _pausiert, _steht

        if self.offen:
            self.offen = False
            _pausiert += _echte_zeit() - _steht
            _steht = None
            pygame.mixer.unpause()

    def rects(self):

        return [
            pygame.Rect(v.breite // 2 - 210, 270 + i * 80, 420, 60)
            for i in range(len(self.aktionen))
        ]

    def _waehle(self, aktion):

        if aktion == "weiter":
            self.countdown = _echte_zeit()
            return None

        return aktion

    # Gibt "neustart", "menue", "ton" oder None zurück
    def ereignis(self, event):

        taste = event.key if event.type == pygame.KEYDOWN else None

        if event.type == pygame.WINDOWFOCUSLOST:
            self.countdown = None

        if self.countdown is not None:

            if taste in (pygame.K_ESCAPE, pygame.K_p):
                self.countdown = None

            return None

        if taste in (pygame.K_ESCAPE, pygame.K_p):
            return self._waehle("weiter")

        if taste in (pygame.K_w, pygame.K_UP, pygame.K_a, pygame.K_LEFT):
            self.wahl = (self.wahl - 1) % len(self.aktionen)

        elif taste in (pygame.K_s, pygame.K_DOWN, pygame.K_d, pygame.K_RIGHT):
            self.wahl = (self.wahl + 1) % len(self.aktionen)

        elif taste in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE):
            return self._waehle(self.aktionen[self.wahl])

        elif taste == pygame.K_e and "neustart" in self.aktionen:
            return "neustart"

        elif event.type in (pygame.MOUSEMOTION, pygame.MOUSEBUTTONDOWN):

            for i, rect in enumerate(self.rects()):
                if rect.collidepoint(event.pos):
                    self.wahl = i

                    if (event.type == pygame.MOUSEBUTTONDOWN
                            and event.button == 1):
                        return self._waehle(self.aktionen[i])

        return None

    def zeichnen(self, screen):

        screen.blit(self.bild, (0, 0))
        mitte = v.breite // 2

        if self.countdown is not None:
            rest = COUNTDOWN - (_echte_zeit() - self.countdown)

            if rest <= 0:
                self.schliessen()
                return

            menue_grafik.umriss_text(
                screen, str(rest // 1000 + 1), self.gross, GOLD,
                mitte, v.hoehe // 2
            )
            return

        screen.blit(self.dunkel, (0, 0))
        menue_grafik.umriss_text(
            screen, "PAUSE", self.gross, GOLD, mitte, 180
        )
        namen = {
            "weiter": "Weiter", "neustart": "Neustart", "menue": "Zum Menü",
            "ton": "Ton: an" if v.ton_an else "Ton: aus"
        }

        for i, (aktion, rect) in enumerate(zip(self.aktionen, self.rects())):
            menue_grafik.klotz(
                screen, rect,
                menue_grafik.ORANGE if i == self.wahl else menue_grafik.STEIN, 6
            )
            menue_grafik.schreiben(
                screen, t(namen[aktion]), self.schrift, WEISS,
                center=rect.center
            )

        menue_grafik.umriss_text(
            screen, "W/S wählen   ENTER bestätigen   ESC weiter",
            self.schrift, WEISS, mitte, 730
        )
