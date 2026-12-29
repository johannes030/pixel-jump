# Die Level des Level-Modus stecken nicht in der .exe: Sie werden aus
# system/level/ des GitHub-Repositorys geholt und in
# spielerdaten/level_online gemerkt, danach gehen sie auch ohne Internet.
# Aus dem Quelltext gestartet liegen sie schon da, dann passiert nichts.
# Was es auf GitHub nicht mehr gibt, wird auch aus dem Merker gelöscht.

import hashlib
import http.client
import json
import os
import re
import threading
import time

import level_daten

from online_level import MAX_DATEI, MAX_LISTE, REPO, hole
from orte import EINGEBAUT, EXE

URL = "https://api.github.com/repos/%s/contents/system/level" % REPO
# "01_wiese.json": nur solche Namen werden geschrieben
NAME = re.compile(r"\d\d_[a-z0-9_]{1,40}\.json")
MAX_ANZAHL = 40

# Sekunden bis zum nächsten Versuch
NACH_ERFOLG = 600
NACH_FEHLER = 60


# So berechnet GitHub die Kennung "sha" einer Datei
def kennung(daten):

    return hashlib.sha1(b"blob %d\0" % len(daten) + daten).hexdigest()


def schon_aktuell(datei, sha):

    try:
        with open(datei, "rb") as f:
            return kennung(f.read()) == sha
    except OSError:
        return False


class Nachladen:

    def __init__(self):

        self.faden = None
        self.naechstes = 0
        # Neue Dateien sind da und noch nicht gelesen
        self.neu = False
        self.fehler = False

    @property
    def laedt(self):

        return self.faden is not None and self.faden.is_alive()

    def starte(self):

        if not EXE or self.laedt or time.monotonic() < self.naechstes:
            return

        self.faden = threading.Thread(target=self.arbeite, daemon=True)
        self.faden.start()

    # ===== Läuft im eigenen Faden: kein pygame =====

    def arbeite(self):

        try:
            self.hole_alle()
            self.fehler = False
            self.naechstes = time.monotonic() + NACH_ERFOLG

        except Exception:
            # Offline oder Unsinn von GitHub: das Spiel läuft weiter
            self.fehler = True
            self.naechstes = time.monotonic() + NACH_FEHLER

    def hole_alle(self):

        os.makedirs(EINGEBAUT, exist_ok=True)
        eintraege = json.loads(hole(URL, MAX_LISTE))
        self.raeume_auf(eintraege)

        for eintrag in eintraege[:MAX_ANZAHL]:

            name = str(eintrag["name"])

            if not NAME.fullmatch(name):
                continue

            ziel = os.path.join(EINGEBAUT, name)

            if schon_aktuell(ziel, eintrag["sha"]):
                continue

            daten = hole(eintrag["download_url"], MAX_DATEI)
            # Erst daneben schreiben und prüfen, dann ersetzen
            teil = ziel + ".teil"

            with open(teil, "wb") as f:
                f.write(daten)

            if level_daten.spielbar(level_daten.laden(teil)):
                os.replace(teil, ziel)
                self.neu = True
            else:
                os.remove(teil)

    # Zurückgenommene Level aus dem Merker löschen
    def raeume_auf(self, eintraege):

        oben = {str(e["name"]) for e in eintraege}

        # Nur im Merker der .exe, nie in system/level. Und nie alles auf
        # einmal, wenn GitHub eine leere Liste schickt
        if not EXE or not any(NAME.fullmatch(n) for n in oben):
            return

        for name in os.listdir(EINGEBAUT):

            if NAME.fullmatch(name) and name not in oben:
                os.remove(os.path.join(EINGEBAUT, name))
                self.neu = True

    # True genau einmal, wenn die Liste neu gelesen werden muss
    def abholen(self):

        if not self.neu or self.laedt:
            return False

        self.neu = False

        return True
