# Die .exe schaut auf GitHub nach einer neueren Version und ersetzt sich auf
# Wunsch selbst. Geladen wird nur die PixelJump.exe aus den Releases dieses
# Repositorys, und nur wenn die Prüfsumme von GitHub stimmt.

import hashlib
import json
import os
import subprocess
import sys
import threading
import urllib.parse
import urllib.request
from datetime import datetime

import variabel as v

from online_level import REPO, hole
from orte import EXE

LISTE_URL = "https://api.github.com/repos/%s/releases/latest" % REPO
LADEN_URL = "https://github.com/%s/releases/download/" % REPO
MAX_LISTE = 500_000
MAX_EXE = 300_000_000
# Das Release entsteht kurz nach dem Bauen: erst danach ist es wirklich neuer
ABSTAND = 1800


def gebaut_am():

    try:
        with open(os.path.join(sys._MEIPASS, "stand.txt")) as f:
            return float(f.read())

    except (AttributeError, OSError, ValueError):
        return None


def pruefsumme(datei):

    summe = hashlib.sha256()

    with open(datei, "rb") as f:
        for stueck in iter(lambda: f.read(1 << 20), b""):
            summe.update(stueck)

    return summe.hexdigest()


# Aus der Antwort von GitHub: (Adresse, Größe, Prüfsumme) einer neueren .exe
def neuere(release, eigene_summe, gebaut):

    try:
        zeit = datetime.fromisoformat(
            release["published_at"].replace("Z", "+00:00")
        ).timestamp()

        for datei in release["assets"]:

            if datei["name"] != "PixelJump.exe":
                continue

            art, summe = datei["digest"].split(":")
            url, groesse = datei["browser_download_url"], int(datei["size"])

            if (art == "sha256" and url.startswith(LADEN_URL)
                    and 0 < groesse <= MAX_EXE
                    and summe != eigene_summe and zeit > gebaut + ABSTAND):
                return url, groesse, summe

    except (KeyError, TypeError, ValueError, AttributeError):
        pass

    return None


# GitHub leitet Downloads auf seinen Dateiserver weiter, sonst nirgends hin
class Weiterleitung(urllib.request.HTTPRedirectHandler):

    def redirect_request(self, req, fp, code, msg, headers, newurl):

        teile = urllib.parse.urlsplit(newurl)

        if teile.scheme != "https" or not (
                teile.netloc == "github.com"
                or teile.netloc.endswith(".githubusercontent.com")):
            raise ValueError("fremde Adresse")

        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Update:

    def __init__(self, exe=None):

        # Nur die .exe kann sich ersetzen
        self.exe = exe or (sys.executable if EXE else None)
        self.neu = None
        self.laedt = False
        self.prozent = 0
        self.fertig = False
        self.fehler = None

    def aufraeumen(self):

        for endung in (".alt", ".neu"):
            try:
                os.remove(self.exe + endung)

            except (OSError, TypeError):
                pass

    def pruefen(self):

        if self.exe and gebaut_am() is not None:
            self.aufraeumen()
            threading.Thread(target=self._pruefen, daemon=True).start()

    def _pruefen(self):

        try:
            release = json.loads(hole(LISTE_URL, MAX_LISTE))
            self.neu = neuere(release, pruefsumme(self.exe), gebaut_am())

        # Ohne Netz gibt es eben keinen Hinweis
        except Exception as fehler:
            print("Update-Suche:", fehler)

    def laden(self):

        if self.neu and not self.laedt and not self.fertig:
            self.laedt = True
            self.fehler = None
            threading.Thread(target=self._laden, daemon=True).start()

    def _laden(self):

        url, groesse, summe = self.neu
        ziel = self.exe + ".neu"

        try:
            oeffner = urllib.request.build_opener(Weiterleitung)
            anfrage = urllib.request.Request(
                url, headers={"User-Agent": "PixelJump"}
            )
            menge = 0

            with oeffner.open(anfrage, timeout=30) as antwort, \
                    open(ziel, "wb") as f:

                for stueck in iter(lambda: antwort.read(1 << 16), b""):
                    menge += len(stueck)

                    if menge > groesse:
                        raise ValueError("zu groß")

                    f.write(stueck)
                    self.prozent = menge * 100 // groesse

            if menge != groesse or pruefsumme(ziel) != summe:
                raise ValueError("Prüfsumme falsch")

            self._tauschen(ziel)
            self.fertig = True

        except Exception as fehler:
            print("Update:", fehler)
            self.fehler = "Das Update hat nicht geklappt."

            try:
                os.remove(ziel)
            except OSError:
                pass

        self.laedt = False

    # Eine laufende .exe darf man umbenennen, nur nicht überschreiben
    def _tauschen(self, neu):

        alt = self.exe + ".alt"
        os.replace(self.exe, alt)

        try:
            os.replace(neu, self.exe)

        except OSError:
            os.replace(alt, self.exe)
            raise

    # In jedem Bild: Ist die neue Version da, startet sie und diese endet
    def neustart_wenn_fertig(self):

        if not self.fertig:
            return

        self.fertig = False

        try:
            subprocess.Popen(
                [self.exe], cwd=os.path.dirname(self.exe),
                env=dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
            )
            v.laeuft = False

        except OSError:
            self.fehler = "Bitte das Spiel selbst neu starten."
