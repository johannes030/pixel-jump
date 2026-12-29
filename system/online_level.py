# Menü-Reiter "Online-Level": Level aus dem Ordner community_level/ des
# öffentlichen GitHub-Repositorys ansehen und herunterladen.
# Nur lesen, ohne Konto und ohne Token.
#
# Das Netz läuft in einem eigenen Faden, damit das Spiel nie hängt.
# Alles Heruntergeladene ist fremd: Es wird mit level_daten.laden geprüft,
# und Dateinamen aus dem Netz werden nirgends benutzt.

import http.client
import json
import os
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import pygame
import level_daten
import menue_grafik
import variabel as v

from sprache import t

REPO = "johannes030/pixel-jump"
LISTE_URL = "https://api.github.com/repos/%s/contents/community_level" % REPO
# Nur von hier wird etwas geholt
HOSTS = ("api.github.com", "raw.githubusercontent.com")

# Sekunden, die eine Anfrage höchstens dauern darf
ZEITLIMIT = 8
MAX_LISTE = 2_000_000
MAX_DATEI = 200_000
MAX_LEVEL = 40

# GitHub erlaubt ohne Konto nur 60 Anfragen pro Stunde: So lange gilt die
# Liste, so lange wird nach einem Fehler und beim "Neu laden" gewartet
GUELTIG = 600
NACH_FEHLER = 60
MINDESTABSTAND = 30

PRO_SEITE = 8
GOLD = (255, 215, 0)
GRAU = (205, 214, 230)


# Eine Meldung für den Spieler, dazu die Wartezeit in Sekunden
class Problem(Exception):

    def __init__(self, text, wert="", warten=NACH_FEHLER, sperre=False):

        super().__init__(text)
        self.text = text
        self.wert = wert
        self.warten = warten
        # Bei "sperre" hilft auch "Neu laden" nicht früher
        self.sperre = sperre


# Nur https und nur die erwarteten Adressen
def erlaubte_adresse(url):

    try:
        teile = urllib.parse.urlsplit(url)
    except (ValueError, TypeError, AttributeError):
        return False

    if teile.scheme != "https" or teile.netloc not in HOSTS:
        return False

    anfang = "/repos/%s/" if teile.netloc == HOSTS[0] else "/%s/"

    return teile.path.startswith(anfang % REPO)


# Auch Weiterleitungen dürfen nicht woandershin führen
class Weiterleitung(urllib.request.HTTPRedirectHandler):

    def redirect_request(self, req, fp, code, msg, headers, newurl):

        if not erlaubte_adresse(newurl):
            raise urllib.error.URLError("fremde Adresse")

        return super().redirect_request(req, fp, code, msg, headers, newurl)


# Inhalt einer Adresse, höchstens "grenze" Bytes
def hole(url, grenze):

    if not erlaubte_adresse(url):
        raise ValueError("fremde Adresse")

    anfrage = urllib.request.Request(url, headers={
        "User-Agent": "PixelJump",
        "Accept": "application/vnd.github+json"
    })
    oeffner = urllib.request.build_opener(Weiterleitung)
    ende = time.monotonic() + ZEITLIMIT
    teile, menge = [], 0

    with oeffner.open(anfrage, timeout=ZEITLIMIT) as antwort:

        while True:

            stueck = antwort.read1(65536)

            if not stueck:
                return b"".join(teile)

            menge += len(stueck)

            if menge > grenze:
                raise ValueError("zu groß")

            # Auch eine tröpfelnde Verbindung hört irgendwann auf
            if time.monotonic() > ende:
                raise TimeoutError

            teile.append(stueck)


# GitHub hat abgelehnt: warum?
def http_problem(fehler):

    kopf = fehler.headers

    if fehler.code == 429 or (
        fehler.code == 403 and kopf.get("X-RateLimit-Remaining") == "0"
    ):
        try:
            warten = int(kopf.get("X-RateLimit-Reset")) - time.time()
        except (TypeError, ValueError):
            warten = 600

        warten = max(NACH_FEHLER, min(3600, warten))

        return Problem(
            "Zu viele Anfragen an GitHub.\nBitte in {} Minuten nochmal.",
            int(warten + 59) // 60, warten, sperre=True
        )

    return Problem("GitHub meldet einen Fehler ({}).", fehler.code)


# Level aus rohen Bytes, geprüft von level_daten; None, wenn es nicht taugt.
# "aktion" bekommt die Datei, solange es sie gibt.
def mit_datei(daten, aktion):

    nummer, datei = tempfile.mkstemp(suffix=".json")

    try:
        with os.fdopen(nummer, "wb") as f:
            f.write(daten)

        return aktion(datei)

    finally:
        try:
            os.remove(datei)
        except OSError:
            pass


# Gleiche Plattformen = gleiches Level, egal wie es heißt
def abdruck(level):

    return tuple(sorted(
        (p["typ"], p["x"], p["hoehe"], p["breite"])
        for p in level["plattformen"]
    ))


class OnlineReiter:

    titel = "Community Level"
    kopf = "Level von anderen: anklicken zum Herunterladen"
    laedt_text = "Lade Level ..."
    leer_text = "Noch keine Community Level vorhanden."

    def __init__(self, menue):

        self.menue = menue
        # (Kennung, Level, Bytes) der angezeigten Level
        self.level = []
        # Kennung -> (Level, Bytes), so wird nichts doppelt geholt
        self.vorrat = {}
        self.faden = None
        # Ergebnis des Fadens, abgeholt wird es beim Zeichnen
        self.ergebnis = None
        # (Text, Wert) zum letzten Laden
        self.fehler = None
        self.hinweis = ""
        # Zeitpunkte: nächstes Laden von selbst bzw. per Knopf
        self.von_selbst = 0
        self.per_knopf = 0
        self.seite = 0
        self.bilder = {}
        # Abdruck -> Datei der Level, die schon da sind
        self.vorhanden = {}

    def oeffnen(self):

        self.hinweis = ""
        self.bilder = {}
        self.lies_vorhandene()

        if time.monotonic() >= self.von_selbst:
            self.lade()

    def lies_vorhandene(self):

        self.vorhanden = {
            abdruck(level): datei
            for datei, level in
            level_daten.eingebaute() + level_daten.liste()
            if level_daten.spielbar(level)
        }

    @property
    def laedt(self):

        return self.faden is not None and self.faden.is_alive()

    def lade(self):

        if self.laedt or time.monotonic() < self.per_knopf:
            return

        self.fehler = None
        self.hinweis = ""
        self.faden = threading.Thread(target=self.arbeite, daemon=True)
        self.faden.start()

    def neu_laden(self):

        self.menue.meldung = ""

        if time.monotonic() < self.per_knopf:
            self.menue.meldung = "Bitte kurz warten."
            return

        self.lade()

    # ===== Läuft im eigenen Faden: kein pygame, kein t() =====

    def arbeite(self):

        level, fehler, sperre = None, None, 0
        warten = GUELTIG

        try:
            level, fehler = self.hole_alle()

            if fehler:
                warten = NACH_FEHLER

        except Problem as problem:
            fehler = (problem.text, problem.wert)
            warten = problem.warten
            sperre = warten if problem.sperre else 0

        except (OSError, http.client.HTTPException):
            fehler = ("Keine Verbindung zu GitHub. Bist du online?", "")
            warten = NACH_FEHLER

        except Exception:
            # Egal was GitHub schickt: das Spiel läuft weiter
            fehler = ("GitHub hat etwas Unlesbares geschickt.", "")
            warten = NACH_FEHLER

        jetzt = time.monotonic()
        self.von_selbst = jetzt + warten
        self.per_knopf = jetzt + max(MINDESTABSTAND, sperre)
        self.ergebnis = (level, fehler)

    # (Liste der Level, Fehler oder None)
    def hole_alle(self):

        try:
            eintraege = json.loads(hole(LISTE_URL, MAX_LISTE))
        except urllib.error.HTTPError as fehler:
            # Kein Ordner heißt: es gibt noch keine Level
            if fehler.code == 404:
                return [], None

            raise http_problem(fehler)

        dateien = [
            e for e in eintraege
            if e["type"] == "file"
            and str(e["name"]).lower().endswith(".json")
            and isinstance(e["size"], int) and e["size"] <= MAX_DATEI
        ][:MAX_LEVEL]

        level, vorrat, verpasst = [], {}, 0

        for eintrag in dateien:

            kennung = str(eintrag["sha"])
            fund = self.vorrat.get(kennung)

            if fund is None:
                try:
                    daten = hole(eintrag["download_url"], MAX_DATEI)
                    fund = (mit_datei(daten, level_daten.laden), daten)

                except (OSError, ValueError, http.client.HTTPException):
                    verpasst += 1

                    # Offline: nicht für jede Datei einzeln warten
                    if verpasst >= 3:
                        break

                    continue

            # Unbrauchbares nicht merken, vielleicht kam es nur halb an
            if level_daten.spielbar(fund[0]):
                vorrat[kennung] = fund
                level.append((kennung,) + fund)

        self.vorrat = vorrat

        if verpasst:
            return level, ("Nicht alle Level konnten geladen werden.", "")

        return level, None

    # ===== Wieder im Spiel =====

    def uebernehmen(self):

        if self.ergebnis is None:
            return

        level, self.fehler = self.ergebnis
        self.ergebnis = None

        # Bei einem Fehler bleibt die alte Liste stehen
        if level is not None and (level or not self.fehler):
            self.level = level

    # Herunterladen (falls nötig) und unter "Spielen" auswählen
    def waehle(self, level, daten):

        menue = self.menue
        menue.meldung = ""
        self.hinweis = ""
        self.lies_vorhandene()
        datei = self.vorhanden.get(abdruck(level))
        text = "{} ist schon da und jetzt ausgewählt."

        if datei is None:

            try:
                datei, grund = mit_datei(daten, level_daten.importieren)
            except OSError:
                datei, grund = None, "Speichern fehlgeschlagen!"

            if datei is None:
                menue.meldung = grund
                return

            text = "{} heruntergeladen und ausgewählt!"
            self.lies_vorhandene()
            level = level_daten.laden(datei) or level

        spielen = menue.spielen
        spielen.oeffnen()
        spielen.waehle_modus("level")
        spielen.waehle(datei, level)

        # Bei eigenen Leveln auf die richtige Seite blättern
        eigene = [d for d, _ in spielen.eigene]

        if datei in eigene:
            je_seite = getattr(
                sys.modules.get(type(spielen).__module__), "PRO_SEITE", 5
            )
            spielen.seite = eigene.index(datei) // je_seite

        self.hinweis = t(text).format(level["name"])

    def karte(self, rect, kennung, level, daten):

        menue = self.menue
        screen = menue.screen
        datei = self.vorhanden.get(abdruck(level))

        gewaehlt = datei is not None and datei == menue.spielen.gewaehlt
        menue.knopf(
            rect, "", lambda: self.waehle(level, daten), gewaehlt=gewaehlt
        )

        groesse = (rect.width - 24, rect.height - 68)

        if kennung not in self.bilder:
            self.bilder[kennung] = menue_grafik.level_bild(
                level, groesse, menue.schrift
            )

        # Dunkler Rahmen um das Bild
        screen.fill(
            menue_grafik.SCHATTEN,
            (rect.x + 9, rect.y + 9, groesse[0] + 6, groesse[1] + 6)
        )
        screen.blit(self.bilder[kennung], (rect.x + 12, rect.y + 12))

        # Lange Namen werden kleiner geschrieben
        schrift = menue.schrift

        if schrift.size(level["name"])[0] > rect.width - 24:
            schrift = menue.klein

        menue_grafik.schreiben(
            screen, level["name"], schrift,
            midtop=(rect.centerx, rect.bottom - 51)
        )

        if gewaehlt:
            farbe = menue_grafik.WEISS
        else:
            farbe = GOLD if datei else GRAU

        menue_grafik.schreiben(
            screen, t("Schon da") if datei else t("Herunterladen"),
            menue.klein, farbe, midtop=(rect.centerx, rect.bottom - 27)
        )

    def zeichnen(self, screen):

        menue = self.menue
        mitte = v.breite // 2
        self.uebernehmen()

        menue_grafik.schild_text(
            screen, self.kopf,
            menue.klein, mitte, 110, GOLD
        )

        seiten = max(1, (len(self.level) + PRO_SEITE - 1) // PRO_SEITE)
        self.seite %= seiten
        start = self.seite * PRO_SEITE

        for nr, eintrag in enumerate(self.level[start:start + PRO_SEITE]):
            self.karte(
                pygame.Rect(
                    mitte - 570 + nr % 4 * 290, 145 + nr // 4 * 215, 270, 200
                ),
                *eintrag
            )

        farben = menue_grafik.STEIN

        if self.laedt:
            status = t(self.laedt_text)
        elif self.hinweis:
            # Die Bestätigung nach dem Klick geht vor
            status, farben = self.hinweis, menue_grafik.GRUEN
        elif self.fehler:
            status = t(self.fehler[0]).format(self.fehler[1])
            farben = menue_grafik.ROT
        elif not self.level:
            status = t(self.leer_text)
        else:
            status = ""

        # Ohne Level steht die Meldung in der Mitte, sonst darunter
        y = 600 if self.level else 340

        for zeile in status.split("\n") if status else []:
            menue_grafik.schild_text(
                screen, zeile, menue.klein, mitte, y, farben=farben
            )
            y += 40

        def blaettern():
            self.seite += 1

        menue.knopf(
            pygame.Rect(mitte - 180, 650, 360, 48), "Neu laden",
            self.neu_laden, blass=self.laedt
        )

        if seiten > 1:
            menue.knopf(
                pygame.Rect(1080, 650, 160, 48),
                f"{self.seite + 1}/{seiten} >", blaettern
            )
