# Das Tutorial: läuft beim allerersten Start und später aus den
# Einstellungen. Jeder Schritt geht erst weiter, wenn man ihn selbst
# gemacht hat. Gespeichert wird nur die am Anfang gewählte Sprache und
# der Merker "tutorial"; alles andere wird am Ende zurückgestellt.

import textwrap

import pygame
import menue_grafik
import spielerdaten
import variabel as v

from anzeige import Anzeige
from ballon import Ballon
from einstellungen import PUNKTE
from helfer import LAUF_TASTEN, SPRUNG_TASTEN, pfad
from himmel import Himmel
from inventar import Inventar
from plattform import Plattform
from schild import Schild
from spieler import Spieler
from spielmenue import SpielMenue
from sprache import t
from wetter import WARTEN, WEHT, Wetter

# So lange muss man ESC halten, um zu überspringen (Bilder)
HALTEN = 90
# Pause nach einem geschafften Schritt ohne Erklärung (Bilder)
PAUSE = 75
# So viel Platz bleibt unter verkleinerten Menüs für die Texttafel
TAFEL_PLATZ = 165
# Kein Boden: wer herunterfällt, beginnt den Schritt neu
KEIN_BODEN = 10 ** 9
# Sekunden für die Übungs-Challenge
CHALLENGE_ZEIT = 15

GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
GRUEN = (130, 245, 160)
GRAU = (170, 180, 210)

ENTER = (pygame.K_RETURN, pygame.K_KP_ENTER)
BESTAETIGEN = ENTER + (pygame.K_SPACE,)
NAVIGATION = (
    pygame.K_w, pygame.K_a, pygame.K_s, pygame.K_d,
    pygame.K_UP, pygame.K_LEFT, pygame.K_DOWN, pygame.K_RIGHT
)

# Übungsfelder: (x, y, Breite, Art). Der Boden liegt bei y = 674
FELDER = {
    "laufen": [],
    "springen": [(750, 564, 250, "ziel")],
    "klettern": [
        (300, 564, 200, "gras"), (590, 454, 200, "stein"),
        (880, 344, 220, "ziel")
    ],
    "beweglich": [
        (250, 564, 200, "gras"), (600, 454, 200, "beweglich"),
        (960, 344, 220, "ziel")
    ],
    "fallend": [
        (250, 564, 200, "gras"), (560, 500, 200, "fallend"),
        (820, 454, 220, "ziel")
    ],
    # Ohne Boden: zu kurz gesprungen landet man in den Stacheln
    "stacheln": [
        (250, 564, 250, "stein"), (540, 660, 180, "stacheln"),
        (710, 564, 250, "ziel")
    ],
    "hoehe": [
        (480, 564, 220, "gras"), (760, 454, 220, "gras"),
        (480, 344, 220, "stein"), (760, 234, 220, "gras"),
        (480, 124, 220, "ziel")
    ],
    "challenge": [
        (250, 564, 220, "start"), (580, 454, 220, "gras"),
        (900, 344, 220, "ziel")
    ],
    "eis": [(350, 564, 600, "eis"), (1050, 454, 220, "ziel")],
    "wind": [
        (250, 564, 200, "gras"), (560, 454, 200, "gras"),
        (880, 344, 240, "ziel")
    ],
    "ballon": [(1050, 300, 250, "ziel")],
    "schilder": [],
    "frei": []
}

# Wo die Figur auf einem Feld beginnt (x der Mitte), sonst 150
STARTPLATZ = {"laufen": 750, "ballon": 750, "stacheln": 320, "frei": 750}


# Ein Schritt. "art": welt, menue, inventar oder einstellungen.
# "text" ist die Aufgabe, "danach" die Erklärung, die auf ENTER wartet.
# "fertig" prüft, ob die Aufgabe erledigt ist (None: nur lesen).
class Schritt:

    def __init__(self, art, text="", fertig=None, danach="", feld=None):

        self.art = art
        self.text = text
        self.fertig = fertig
        self.danach = danach
        self.feld = feld


# Steht für den PlattformManager: Spieler und Ballon fragen ihn
class Uebungsfeld:

    def __init__(self, platten):

        self.vorlage = platten
        self.plattformen = [self.baue(*p) for p in platten]
        self.besucht = set()
        self.challenge_start = None

    def baue(self, x, y, breite, typ):

        p = Plattform(
            x, y, breite, v.plattform_dicke, typ, checkpoint=typ == "ziel"
        )
        p.richtung = 1
        return p

    @property
    def challenge_aktiv(self):

        return self.challenge_start is not None

    def restzeit(self):

        if self.challenge_start is None:
            return None

        vergangen = pygame.time.get_ticks() - self.challenge_start

        return CHALLENGE_ZEIT - vergangen / 1000

    def landung(self, p, anzeige):

        if p.typ == "start" and self.challenge_start is None:
            self.challenge_start = pygame.time.get_ticks()

        # Ein Ziel nach einer Challenge zählt nur innerhalb der Zeit
        self.besucht.add(p.typ)


class Tutorial:

    def __init__(self, effekte, einstellungen, bestwert):

        self.effekte = effekte
        self.einstellungen = einstellungen
        self.bestwert = bestwert

        # Alles merken, was am Ende wieder so sein soll wie jetzt
        self.vorher = {p[0]: getattr(v, p[0]) for p in PUNKTE}
        self.skin = v.skin
        self.entwickler = v.entwickler
        v.entwickler = False
        v.game_over = False
        v.spiel = False

        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 14)
        self.gross = pygame.font.Font(pfad(v.schrift_hud), 30)
        self.himmel = Himmel()
        self.anzeige = Anzeige()
        self.wetter = Wetter()
        self.ballon = Ballon()

        # Eigene Exemplare: nichts davon bleibt im Spiel hängen
        self.menue = SpielMenue()
        self.menue.oeffnen()
        self.inventar = Inventar()
        self.blatt = pygame.Surface((v.breite, v.hoehe))

        self.schilder = {
            "start": Schild(v.start_x, v.start_y, v.start_bild),
            "menue": Schild(
                v.menue_x, v.menue_y, v.menue_bild, "Menü"
            ),
            "skins": Schild(
                v.inventar_x, v.inventar_y, v.inventar_bild, "Skins"
            ),
            "einstellungen": Schild(
                v.einstellungen_x, v.einstellungen_y, v.einstellungen_bild
            ),
            "beenden": Schild(v.close_x, v.close_y, v.close_bild)
        }

        self.ende = False
        # Zuerst die Sprache, sie zählt nicht als Schritt
        self.sprachwahl = True
        self.sprache = v.sprache
        # Danach die Steuerung: 0 = Laufen, 1 = Springen, 2 = Weiter
        self.tastenwahl = False
        self.wahlzeile = 0
        self.knoepfe = []
        self.esc_bilder = 0

        self.schritte = self.plane()
        self.nummer = 0

        effekte.zuruecksetzen()
        self.beginne()

    # ======================================
    # DIE SCHRITTE
    # ======================================

    def plane(self):

        def auf_ziel():
            return "ziel" in self.uebung.besucht

        def ueber(typ):
            return lambda: {typ, "ziel"} <= self.uebung.besucht

        def reiter(nummer):
            return lambda: self.menue.nummer == nummer

        def beruehrt(*namen):
            return lambda: set(namen) <= self.beruehrt

        def welt(feld, text, fertig=None, danach=""):
            return Schritt("welt", text, fertig, danach, feld)

        return [
            welt(
                "frei", "", danach="Willkommen bei Pixel Jump! Hier "
                "probierst du alles selbst aus. Nichts davon zählt für "
                "deinen Rekord."
            ),
            welt(
                "laufen", "Lauf mit {laufen} zu beiden Sternen.",
                lambda: len(self.sterne) == 2
            ),
            welt(
                "springen",
                "Spring mit {springen} auf die Plattform mit der Fahne.",
                auf_ziel
            ),
            welt(
                "klettern", "Klettere die Plattformen hoch bis zur Fahne.",
                auf_ziel
            ),
            welt(
                "beweglich",
                "Bewegliche Plattformen nehmen dich mit. Fahr mit und "
                "spring zur Fahne.",
                ueber("beweglich")
            ),
            welt(
                "fallend",
                "Diese Plattform fällt, sobald du landest. Spring sofort "
                "weiter zur Fahne!",
                ueber("fallend")
            ),
            welt(
                "stacheln",
                "Stacheln bedeuten sonst Game Over. Spring darüber zur "
                "Fahne. Hier darfst du es nochmal versuchen.",
                auf_ziel
            ),
            welt(
                "hoehe",
                "Oben links stehen Höhe, Punkte und Zeit. Klettere auf "
                "5 m, über die goldene Rekord-Linie.",
                lambda: self.anzeige.meter >= 5,
                "Höher ist besser. Dein Rekord wird gespeichert und als "
                "Linie gezeigt. Statuen markieren Meilensteine."
            ),
            welt(
                "challenge",
                "Challenge: Lande auf dem Start, dann läuft die Zeit. "
                "Erreiche rechtzeitig das Ziel!",
                auf_ziel,
                "Im Spiel tauchen Challenges zufällig auf und geben "
                "Bonuspunkte."
            ),
            welt(
                "eis",
                "Schneesturm: Eis ist rutschig. Rutsch darüber und spring "
                "zur Fahne.",
                ueber("eis")
            ),
            welt(
                "wind",
                "Wind schiebt dich in der Luft zur Seite. Klettere trotzdem "
                "zur Fahne.",
                auf_ziel
            ),
            welt(
                "ballon",
                "Ein Ballon kommt! Bleib in seiner Bahn und steig in den "
                "Korb.",
                lambda: self.geflogen and auf_ziel(),
                "Der Ballon trägt dich gratis ein Stück nach oben."
            ),
            welt(
                "schilder",
                "Im Startmenü springst du gegen Schilder. Berühre das linke "
                "(Start) und das rechte (Beenden).",
                beruehrt("start", "beenden"),
                "Start beginnt das Spiel, Beenden schließt es. Im Tutorial "
                "passiert dabei nichts."
            ),
            welt(
                "schilder", "Spring jetzt gegen das Menü-Schild.",
                beruehrt("menue")
            ),
            Schritt(
                "menue",
                "Das Menü hat Reiter. Klicke auf \"Level-Modus\" (oder mit "
                "WASD/Pfeile wählen und ENTER).",
                lambda: self.menue.spielen.modus == "level",
                "Oben die fertigen Level mit Bestzeit, unten deine eigenen. "
                "Gewähltes Level: Start-Schild springen. \"+ Neues Level\" "
                "öffnet den Level-Editor, \"Datei laden\" holt ein Level."
            ),
            Schritt(
                "menue", "Öffne den Reiter \"2 Spieler\" (TAB oder Klick).",
                reiter(1),
                "Zu zweit an einer Tastatur, Tasten frei wählbar. Am Seil, "
                "Wettrennen, Lava-Flucht und Heiße Bombe."
            ),
            Schritt(
                "menue",
                "Öffne den Reiter \"Community Level\" (TAB oder Klick).",
                reiter(2),
                "Level von anderen: anklicken, herunterladen und unter "
                "\"Spielen\" starten."
            ),
            Schritt(
                "menue", "Öffne den Reiter \"Code\" (TAB oder Klick).",
                reiter(3),
                "Hier tippst du Codes ein. Sie schalten zum Beispiel neue "
                "Figuren frei."
            ),
            Schritt(
                "menue", "Schließe das Menü mit ESC.",
                lambda: self.esc_getippt
            ),
            welt(
                "schilder", "Spring jetzt gegen das Skins-Schild.",
                beruehrt("skins")
            ),
            Schritt(
                "inventar",
                "Das Inventar: Wähle eine Figur mit WASD/Pfeile und zieh "
                "sie mit ENTER an.",
                lambda: self.angezogen,
                "Angezogen! Nach dem Tutorial trägst du wieder deine alte "
                "Figur."
            ),
            Schritt(
                "inventar", "Gehe auf das Plus-Feld und drücke ENTER.",
                lambda: self.inventar.neu_wahl is not None,
                "Eigene Skins: \"Zeichnen\" öffnet den Maler, \"Generieren\" "
                "macht aus einem Foto eine Figur. B bearbeitet einen Skin, "
                "X löscht eigene."
            ),
            Schritt(
                "inventar", "Verlasse das Inventar mit ESC.",
                lambda: self.esc_getippt
            ),
            welt(
                "schilder", "Spring jetzt gegen das Einstellungs-Schild.",
                beruehrt("einstellungen")
            ),
            Schritt(
                "einstellungen",
                "Wähle eine Zeile mit W/S und ändere sie mit A/D.",
                lambda: self.geaendert,
                "Ton, Vollbild, Design, Tasten und Sprache. Ganz unten "
                "startest du dieses Tutorial erneut. Deine alten Werte "
                "kommen gleich zurück."
            ),
            Schritt(
                "einstellungen", "Verlasse die Einstellungen mit ESC.",
                lambda: self.esc_getippt
            ),
            welt(
                "frei", "T schaltet den Ton aus und an. Drücke T zweimal.",
                lambda: self.tasten_t >= 2
            ),
            welt(
                "frei", "M schaltet das Vollbild um. Drücke M zweimal.",
                lambda: self.tasten_m >= 2
            ),
            welt(
                "frei",
                "Lauf ein Stück zur Seite und drücke E: Das startet neu.",
                lambda: self.neu_gestartet
            ),
            welt(
                "frei",
                "ESC bringt dich zurück ins Menü. Tippe ESC einmal kurz.",
                lambda: self.esc_getippt
            ),
            welt(
                "schilder", "",
                danach="Geschafft, du kennst alles! Viel Spaß beim Springen."
            )
        ]

    @property
    def aktuell(self):

        return self.schritte[self.nummer]

    # Merker und Übungsfeld für den neuen Schritt
    def beginne(self):

        schritt = self.aktuell

        # Nach Inventar und Einstellungen alte Werte zurückholen
        if schritt.art == "welt":
            self.stelle_zurueck()

        if schritt.art == "inventar" and self.schritte[
            self.nummer - 1
        ].art != "inventar":
            self.inventar.oeffnen(self.bestwert["skins"])

        if schritt.art == "einstellungen" and self.schritte[
            self.nummer - 1
        ].art != "einstellungen":
            self.einstellungen.zeile = 0

        # Nichts vom vorigen Schritt stehen lassen
        self.effekte.meldung_rest = 0
        self.inventar.neu_wahl = None

        self.erledigt = False
        self.pause = 0
        self.beruehrt = set()
        self.sterne = set()
        self.esc_getippt = False
        self.angezogen = False
        self.geaendert = False
        self.neu_gestartet = False
        self.tasten_t = 0
        self.tasten_m = 0
        self.hinweis = ""
        self.hinweis_rest = 0

        if schritt.art == "welt":
            self.baue_feld()

    def baue_feld(self):

        name = self.aktuell.feld
        self.uebung = Uebungsfeld(FELDER[name])
        self.boden = KEIN_BODEN if name == "stacheln" else v.boden_y
        self.kamera = 0
        self.geflogen = False
        v.game_over = False

        self.spieler = Spieler(v.skin, v.breite)
        mitte = STARTPLATZ.get(name, 150)
        unten = v.boden_y

        if name == "stacheln":
            unten = FELDER[name][0][1]

        self.spieler.rect.midbottom = (mitte, unten)
        self.spieler.x = float(self.spieler.rect.x)
        self.spieler.y = float(self.spieler.rect.y)
        self.spieler.am_boden = True
        # Eine noch gehaltene Sprungtaste zählt nicht
        self.spieler.sprungtaste = True

        if name == "stacheln":
            self.spieler.stand_plattform = self.uebung.plattformen[0]

        # Schilder, die man schon berührt, lösen nicht sofort aus
        for schild in self.schilder.values():
            schild.beruehrt = self.spieler.rect.colliderect(schild.rect)

        self.himmel.zuruecksetzen()
        self.anzeige.zuruecksetzen()
        self.ballon.zuruecksetzen()
        self.wetter.zuruecksetzen()
        self.wetter.rest = KEIN_BODEN

        if name == "wind":
            self.wetter.phase = WEHT
            self.wetter.richtung = 1
        else:
            self.wetter.phase = WARTEN

    def weiter(self):

        if self.nummer + 1 >= len(self.schritte):
            self.ende = True
            return

        self.nummer += 1
        self.beginne()

    def zeige_hinweis(self, text):

        self.hinweis = text
        self.hinweis_rest = 120

    def stelle_zurueck(self):

        for name, wert in self.vorher.items():
            setattr(v, name, wert)

        v.skin = self.skin
        self.einstellungen.anwenden()

    # Fertig oder übersprungen: alles zurück, nur der Merker bleibt
    def beenden(self):

        self.stelle_zurueck()
        v.entwickler = self.entwickler
        v.game_over = False
        v.spiel = False
        self.einstellungen.zeile = 0
        self.effekte.zuruecksetzen()

        self.bestwert["tutorial"] = True
        spielerdaten.speichern(self.bestwert)

    # ======================================
    # EINGABEN
    # ======================================

    # Die gewählte Sprache ist das Einzige, was gespeichert wird
    def waehle_sprache(self, sprache):

        v.sprache = sprache
        self.vorher["sprache"] = sprache
        self.einstellungen.speichern()
        self.sprachwahl = False
        self.tastenwahl = True
        self.wahlzeile = 0

    # Die nächste Möglichkeit für Laufen oder Springen
    def wechsle_taste(self, zeile, richtung=1):

        name, werte = (
            ("tasten_laufen", tuple(LAUF_TASTEN)),
            ("taste_springen", tuple(SPRUNG_TASTEN))
        )[zeile]
        neu = werte[(werte.index(getattr(v, name)) + richtung) % len(werte)]
        setattr(v, name, neu)

    # Die Wahl bleibt auch nach dem Tutorial
    def tasten_fertig(self):

        for name in ("tasten_laufen", "taste_springen"):
            self.vorher[name] = getattr(v, name)

        self.einstellungen.speichern()
        self.tastenwahl = False

    def ereignis_tasten(self, event):

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:

            for rect, zeile in self.knoepfe:
                if rect.collidepoint(event.pos):

                    if zeile == 2:
                        self.tasten_fertig()
                    else:
                        self.wechsle_taste(zeile)

        elif event.type == pygame.KEYDOWN:

            if event.key in (pygame.K_w, pygame.K_UP):
                self.wahlzeile = (self.wahlzeile - 1) % 3

            elif event.key in (pygame.K_s, pygame.K_DOWN):
                self.wahlzeile = (self.wahlzeile + 1) % 3

            elif event.key in (pygame.K_a, pygame.K_LEFT) \
                    and self.wahlzeile < 2:
                self.wechsle_taste(self.wahlzeile, -1)

            elif event.key in (pygame.K_d, pygame.K_RIGHT) \
                    and self.wahlzeile < 2:
                self.wechsle_taste(self.wahlzeile)

            elif event.key in BESTAETIGEN:
                self.tasten_fertig()

    def zeichne_tasten(self, screen):

        mitte = v.breite // 2
        self.himmel.aktualisieren(0, 0)
        self.himmel.zeichnen(screen)

        tafel = pygame.Rect(0, 0, 900, 460)
        tafel.center = (mitte, 350)
        menue_grafik.klotz(screen, tafel, menue_grafik.STEIN, 10)
        menue_grafik.schreiben(
            screen, t("Wähle deine Steuerung"), self.gross, GOLD,
            midtop=(mitte, tafel.y + 36)
        )

        zeilen = (
            t("Laufen:  < {} >").format(t(LAUF_TASTEN[v.tasten_laufen][0])),
            t("Springen:  < {} >").format(
                t(SPRUNG_TASTEN[v.taste_springen][0])
            ),
            t("Weiter")
        )
        self.knoepfe = []

        for i, text in enumerate(zeilen):
            rect = pygame.Rect(mitte - 300, tafel.y + 115 + i * 90, 600, 66)
            menue_grafik.klotz(
                screen, rect,
                menue_grafik.ORANGE if i == self.wahlzeile
                else menue_grafik.STEIN
            )
            menue_grafik.schreiben(
                screen, text, self.schrift, center=rect.center
            )
            self.knoepfe.append((rect, i))

        menue_grafik.schreiben(
            screen, t("W/S wählen, A/D ändern, ENTER weiter"), self.schrift,
            GRAU, midtop=(mitte, tafel.y + 395)
        )
        self.zeichne_ueberspringen(screen, tafel.right - 30, tafel.y + 428)

    def ereignis(self, event):

        if self.sprachwahl:
            self.ereignis_sprache(event)
            return

        if self.tastenwahl:
            self.ereignis_tasten(event)
            return

        art = self.aktuell.art

        if event.type == pygame.MOUSEBUTTONDOWN:
            if event.button == 1 and art == "menue" and not self.erledigt:
                self.klick_menue(event.pos)
            return

        if event.type != pygame.KEYDOWN:
            return

        taste = event.key

        if taste == pygame.K_t:
            v.ton_an = not v.ton_an
            self.tasten_t += 1
            self.einstellungen.anwenden()

        elif taste == pygame.K_m:
            v.vollbild = not v.vollbild
            self.tasten_m += 1

        # Erklärung gelesen (Leertaste nicht: sie ist oft zum Springen)
        elif self.erledigt and self.aktuell.danach:
            if taste in ENTER:
                self.weiter()

        elif self.erledigt:
            return

        elif taste == pygame.K_ESCAPE:

            # Im Plus-Feld führt ESC erst eine Seite zurück
            if art == "inventar" and self.inventar.neu_wahl is not None:
                self.inventar.neu_wahl = None
            else:
                self.esc_getippt = True

        elif art == "welt":

            if taste == pygame.K_e and self.aktuell.feld == "frei":
                self.baue_feld()
                self.neu_gestartet = True

        elif art == "menue":
            self.taste_menue(taste)

        elif art == "inventar":
            self.taste_inventar(taste)

        elif art == "einstellungen":
            self.taste_einstellungen(taste)

    def ereignis_sprache(self, event):

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:

            for rect, sprache in self.knoepfe:
                if rect.collidepoint(event.pos):
                    self.waehle_sprache(sprache)

        elif event.type == pygame.KEYDOWN:

            if event.key in (
                pygame.K_a, pygame.K_d, pygame.K_LEFT, pygame.K_RIGHT
            ):
                self.sprache = "en" if self.sprache == "de" else "de"

            elif event.key in BESTAETIGEN:
                self.waehle_sprache(self.sprache)

    # Wo liegt das verkleinerte Menü im Fenster?
    def blatt_rect(self):

        hoehe = v.hoehe - TAFEL_PLATZ
        rect = pygame.Rect(0, 0, v.breite * hoehe // v.hoehe, hoehe)
        rect.midtop = (v.breite // 2, 0)

        return rect

    # Fensterpunkt in Punkt auf dem unverkleinerten Menü
    def auf_blatt(self, pos):

        rect = self.blatt_rect()

        return (
            (pos[0] - rect.x) * v.breite // rect.width,
            (pos[1] - rect.y) * v.hoehe // rect.height
        )

    # Nur Reiter, Modus-Knöpfe und eingebaute Level: alles andere würde
    # Dateien ändern oder Programme öffnen
    def druecke(self, rect, aktion):

        reiter = rect.y < 80

        if reiter or (
            self.menue.aktuell is self.menue.spielen and rect.bottom <= 400
        ):
            aktion()
        else:
            self.zeige_hinweis("Im Tutorial nur anschauen.")

    def klick_menue(self, pos):

        punkt = self.auf_blatt(pos)

        for rect, aktion in self.menue.knoepfe:
            if rect.collidepoint(punkt):
                self.druecke(rect, aktion)
                return

    def taste_menue(self, taste):

        menue = self.menue

        if taste == pygame.K_TAB:
            menue.zeige(menue.nummer + 1)

        elif taste in (pygame.K_w, pygame.K_a, pygame.K_UP, pygame.K_LEFT):
            menue.wahl -= 1

        elif taste in (
            pygame.K_s, pygame.K_d, pygame.K_DOWN, pygame.K_RIGHT
        ):
            menue.wahl += 1

        elif taste in BESTAETIGEN and menue.knoepfe:
            self.druecke(*menue.knoepfe[menue.wahl % len(menue.knoepfe)])

    # Blättern, anziehen und das Plus. Nie Löschen oder ein Programm
    def taste_inventar(self, taste):

        inventar = self.inventar

        if inventar.neu_wahl is not None:

            if taste in BESTAETIGEN:
                self.zeige_hinweis("Im Tutorial nur anschauen.")
            elif taste in NAVIGATION:
                inventar.taste(taste)

        elif taste in NAVIGATION:
            inventar.taste(taste)

        elif taste in BESTAETIGEN:
            if inventar.taste(taste):
                self.angezogen = True
                self.effekte.spiele("karte")

        elif taste in (pygame.K_b, pygame.K_x, pygame.K_DELETE):
            self.zeige_hinweis("Im Tutorial nur anschauen.")

    def taste_einstellungen(self, taste):

        einstellungen = self.einstellungen
        # Zwei Zeilen mehr als Werte: Zurücksetzen und Tutorial
        anzahl = len(PUNKTE) + 2

        if taste in (pygame.K_w, pygame.K_UP):
            einstellungen.zeile = (einstellungen.zeile - 1) % anzahl

        elif taste in (pygame.K_s, pygame.K_DOWN):
            einstellungen.zeile = (einstellungen.zeile + 1) % anzahl

        elif einstellungen.zeile >= len(PUNKTE):
            if taste in BESTAETIGEN:
                self.zeige_hinweis("Im Tutorial nur anschauen.")

        elif taste in (pygame.K_a, pygame.K_LEFT):
            einstellungen.aendern(-1)
            self.geaendert = True

        elif taste in (pygame.K_d, pygame.K_RIGHT):
            einstellungen.aendern(1)
            self.geaendert = True

    # ======================================
    # EIN BILD WEITERRECHNEN
    # ======================================

    def schritt(self, tasten, dt):

        # ESC halten: überspringen
        if tasten[pygame.K_ESCAPE]:
            self.esc_bilder += 1

            if self.esc_bilder >= HALTEN:
                self.ende = True
                return

        else:
            self.esc_bilder = 0

        if self.sprachwahl or self.tastenwahl:
            return

        if self.hinweis_rest > 0:
            self.hinweis_rest -= 1

        if self.aktuell.art == "welt":
            self.schritt_welt(tasten, dt)
        else:
            self.effekte.aktualisieren()

        schritt = self.aktuell

        if not self.erledigt:

            # Schritte ohne Aufgabe sind sofort bereit für ENTER
            if schritt.fertig is None:
                self.erledigt = True

            elif schritt.fertig():
                self.erledigt = True
                self.effekte.spiele("meilenstein")

        elif not schritt.danach:
            self.pause += 1

            if self.pause >= PAUSE:
                self.weiter()

    def schritt_welt(self, tasten, dt):

        feld = self.aktuell.feld
        spieler = self.spieler
        uebung = self.uebung
        war_am_boden = spieler.am_boden

        if self.ballon.traegt:
            self.ballon.tragen(spieler, 100)
            self.geflogen = True

        else:
            spieler.bewegen(
                tasten, uebung.plattformen, self.boden + self.kamera,
                self.anzeige, uebung, self.wetter.wind
            )

        if war_am_boden and spieler.sprungkraft < 0:
            self.effekte.spiele("sprung")
            self.effekte.staub(*spieler.rect.midbottom, 6)

        elif not war_am_boden and spieler.am_boden:
            self.effekte.spiele("landung")
            self.effekte.staub(*spieler.rect.midbottom)

        versatz = 0

        if feld == "hoehe":
            versatz = max(0, v.kamera_hoehe - spieler.rect.top)

            if versatz:
                spieler.verschieben(versatz)
                self.kamera += versatz

        for i, p in enumerate(uebung.plattformen):
            p.aktualisieren(versatz, 0, dt)

            # Eine heruntergefallene Plattform kommt wieder
            if p.typ == "fallend" and p.rect.top > v.hoehe:
                uebung.plattformen[i] = uebung.baue(*uebung.vorlage[i])

        if feld == "hoehe":
            self.anzeige.starten()
            self.anzeige.aktualisieren(
                max(0, v.boden_y + self.kamera - spieler.rect.bottom)
            )

        if feld == "laufen":
            for nummer, stern in enumerate(self.stern_rects()):
                if nummer not in self.sterne and spieler.rect.colliderect(
                    stern
                ):
                    self.sterne.add(nummer)
                    self.effekte.sterne(*stern.center)
                    self.effekte.spiele("meilenstein")

        if feld == "schilder":
            for name, schild in self.schilder.items():
                beruehrt = spieler.rect.colliderect(schild.rect)

                if beruehrt and not schild.beruehrt:
                    self.beruehrt.add(name)
                    self.effekte.sterne(*schild.rect.midtop)

                schild.beruehrt = beruehrt

        if feld == "ballon":

            # Verpasst? Dann kommt sofort der nächste
            if not (self.ballon.fliegt or self.ballon.steigt):
                self.ballon.naechster = 0

            self.ballon.aktualisieren(
                versatz, 100, spieler, uebung, self.effekte
            )

        if feld in ("eis", "wind"):
            meter = v.schnee_ab if feld == "eis" else v.wind_ab
            self.wetter.aktualisieren(meter, self.effekte)

        self.effekte.aktualisieren(versatz)
        self.himmel.aktualisieren(versatz, self.kamera)

        if self.erledigt:
            v.game_over = False
            return

        rest = uebung.restzeit()

        # Stacheln, Absturz oder Zeit um: Schritt neu aufbauen
        if v.game_over or spieler.rect.top > v.hoehe or (
            rest is not None and rest <= 0 and "ziel" not in uebung.besucht
        ):
            self.effekte.spiele("verpasst")
            self.baue_feld()
            self.zeige_hinweis("Kein Problem, gleich nochmal!")

    def stern_rects(self):

        return [
            pygame.Rect(x - 25, v.boden_y - 70, 50, 60)
            for x in (250, 1250)
        ]

    # ======================================
    # ZEICHNEN
    # ======================================

    def zeichnen(self, screen):

        if self.sprachwahl:
            self.zeichne_sprache(screen)
            return

        if self.tastenwahl:
            self.zeichne_tasten(screen)
            return

        art = self.aktuell.art

        if art == "welt":
            self.zeichne_welt(screen)
            self.zeichne_tafel(screen, 8)
            return

        # Menüs kleiner zeichnen, damit die Tafel nichts verdeckt
        if art == "menue":
            self.zeichne_menue()
        elif art == "inventar":
            self.inventar.zeichnen(self.blatt)
        else:
            self.einstellungen.zeichnen(self.blatt)

        rect = self.blatt_rect()
        screen.fill(menue_grafik.SCHATTEN)
        screen.blit(
            pygame.transform.smoothscale(self.blatt, rect.size), rect
        )
        self.zeichne_tafel(screen, rect.bottom + 4)

    def zeichne_menue(self):

        # Die Maus für das Aufleuchten der Knöpfe umrechnen
        echt = pygame.mouse.get_pos
        punkt = self.auf_blatt(echt())
        pygame.mouse.get_pos = lambda: punkt

        try:
            self.menue.zeichnen(self.blatt)
        finally:
            pygame.mouse.get_pos = echt

    def zeichne_welt(self, screen):

        feld = self.aktuell.feld
        self.himmel.zeichnen(screen, boden=feld != "stacheln")

        for p in self.uebung.plattformen:
            if -100 < p.rect.bottom and p.rect.top < v.hoehe + 50:
                p.zeichnen(screen)

        if feld == "hoehe":
            self.effekte.rekordlinie(
                screen, v.boden_y + self.kamera - 400
            )

        if feld == "laufen":
            for nummer, stern in enumerate(self.stern_rects()):
                if nummer not in self.sterne:
                    self.zeichne_stern(screen, *stern.center)

        if feld == "schilder":
            for schild in self.schilder.values():
                schild.zeichnen(screen)

        if feld == "ballon":
            self.ballon.zeichnen(screen)

        self.spieler.zeichnen(screen)

        if feld == "ballon":
            self.ballon.zeichne_korb(screen)

        if feld in ("eis", "wind"):
            self.wetter.zeichnen(screen)

        self.effekte.zeichnen(screen)

        if feld in ("hoehe", "challenge"):
            # Unter die Texttafel
            oben = v.hud_y
            v.hud_y = 185
            self.anzeige.zeichnen(screen, self.uebung.restzeit())
            v.hud_y = oben

    def zeichne_stern(self, screen, x, y):

        # Sanft auf und ab
        y += pygame.time.get_ticks() // 250 % 2 * 4
        punkte = [
            (0, -28), (7, -9), (27, -9), (11, 4), (17, 23),
            (0, 11), (-17, 23), (-11, 4), (-27, -9), (-7, -9)
        ]
        ecken = [(x + a, y + b) for a, b in punkte]

        pygame.draw.polygon(screen, GOLD, ecken)
        pygame.draw.polygon(screen, menue_grafik.SCHATTEN, ecken, 3)

    # Der Text mit eingesetzten Tasten aus den Einstellungen
    def tafel_text(self, text):

        if v.tasten_laufen == "ad":
            laufen = "A / D"
        else:
            laufen = t("den Pfeiltasten")

        return t(text).format(
            laufen=laufen,
            springen=t(SPRUNG_TASTEN[v.taste_springen][0])
        )

    # Die Tafel: Fortschritt, Aufgabe oder Erklärung, Überspringen
    def zeichne_tafel(self, screen, oben):

        schritt = self.aktuell
        lesen = self.erledigt and schritt.danach

        if lesen:
            text, farbe = self.tafel_text(schritt.danach), WEISS
        else:
            text, farbe = self.tafel_text(schritt.text), WEISS

        zeilen = [(z, farbe) for z in textwrap.wrap(text, 80)]

        if lesen:
            letzter = self.nummer + 1 == len(self.schritte)
            zeilen.append((
                t("ENTER: los geht's" if letzter else "ENTER: weiter"), GRUEN
            ))

        elif self.erledigt:
            zeilen.append((t("Super!"), GRUEN))

        elif self.hinweis_rest > 0:
            zeilen.append((t(self.hinweis), GOLD))

        tafel = pygame.Rect(0, 0, 1200, 50 + 23 * max(3, len(zeilen)))
        tafel.midtop = (v.breite // 2, oben)
        menue_grafik.klotz(screen, tafel, menue_grafik.STEIN, 6)

        menue_grafik.schreiben(
            screen,
            t("Schritt {} von {}").format(
                self.nummer + 1, len(self.schritte)
            ),
            self.schrift, GOLD, topleft=(tafel.x + 24, tafel.y + 16)
        )
        self.zeichne_ueberspringen(screen, tafel.right - 24, tafel.y + 16)

        for i, (zeile, farbe) in enumerate(zeilen):
            menue_grafik.schreiben(
                screen, zeile, self.schrift, farbe,
                midtop=(tafel.centerx, tafel.y + 42 + i * 23)
            )

    # Hinweis mit Balken, der sich beim Halten füllt
    def zeichne_ueberspringen(self, screen, rechts, oben):

        bild = self.schrift.render(
            t("ESC halten: überspringen"), True, GRAU
        )
        rect = bild.get_rect(topright=(rechts, oben))
        screen.blit(bild, rect)

        if self.esc_bilder:
            breite = rect.width * min(self.esc_bilder, HALTEN) // HALTEN
            screen.fill(GOLD, (rect.x, rect.bottom + 2, breite, 4))

    def zeichne_sprache(self, screen):

        mitte = v.breite // 2
        self.himmel.aktualisieren(0, 0)
        self.himmel.zeichnen(screen)

        tafel = pygame.Rect(0, 0, 900, 360)
        tafel.center = (mitte, 330)
        menue_grafik.klotz(screen, tafel, menue_grafik.STEIN, 10)

        menue_grafik.schreiben(
            screen, "PIXEL JUMP", self.gross, GOLD,
            midtop=(mitte, tafel.y + 40)
        )
        menue_grafik.schreiben(
            screen, "Sprache wählen / Choose language", self.schrift,
            midtop=(mitte, tafel.y + 110)
        )

        self.knoepfe = []

        for i, (sprache, name) in enumerate(
            (("de", "Deutsch"), ("en", "English"))
        ):
            rect = pygame.Rect(mitte - 330 + i * 360, tafel.y + 170, 300, 70)
            menue_grafik.klotz(
                screen, rect,
                menue_grafik.ORANGE if sprache == self.sprache
                else menue_grafik.STEIN
            )
            menue_grafik.schreiben(
                screen, name, self.schrift, center=rect.center
            )
            self.knoepfe.append((rect, sprache))

        menue_grafik.schreiben(
            screen, "A/D + ENTER", self.schrift, GRAU,
            midtop=(mitte, tafel.y + 285)
        )

        alte = v.sprache
        v.sprache = self.sprache
        self.zeichne_ueberspringen(screen, tafel.right - 30, tafel.y + 320)
        v.sprache = alte
