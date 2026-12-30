# Verbindung für das Live-Rennen: zwei PCs im selben Netz, direkt per UDP.
# Kein Server, kein Konto. Alles Empfangene ist fremd und wird geprüft.
# Kein Faden: lesen() wird in jedem Bild aufgerufen.

import json
import socket
import time

import turm_daten

PORT = 47815
MAX_PAKET = 1024
# So oft wird beim Verbinden nachgefragt, so lange darf Stille sein
NACHFRAGE = 0.5
STILLE = 6.0


def eigene_adresse():

    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    try:
        # Sendet nichts, verrät nur die Adresse im eigenen Netz
        probe.connect(("10.255.255.255", 1))
        return probe.getsockname()[0]

    except OSError:
        return "127.0.0.1"

    finally:
        probe.close()


class Verbindung:

    # code: nur der Gastgeber. ziel: Adresse beim Beitreten, "" = suchen
    def __init__(self, name, code=None, ziel="", port=PORT):

        self.gastgeber = code is not None
        self.name = turm_daten.name_sauber(name) or "Spieler"
        self.code = code
        self.runde = 1
        self.partner = None
        self.partner_name = ""
        self.fehler = None
        self.verbunden = False
        self.gefunden = None
        self.ziel = ziel.strip()
        self.port = port
        self.gefragt = 0.0
        self.gehoert = time.monotonic()

        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

        try:
            self.sock.setblocking(False)
            self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            self.sock.bind(("", port if self.gastgeber else 0))

        except OSError:
            self.fehler = (
                "Der Anschluss ist belegt. Läuft schon ein Rennen?"
            )

    def schliessen(self):

        if self.partner and self.verbunden:
            self.sende("tschuess")

        self.sock.close()

    @property
    def weg(self):

        return self.verbunden and time.monotonic() - self.gehoert > STILLE

    def _an(self, adresse, art, **werte):

        daten = dict(werte, pj=1, art=art)

        try:
            self.sock.sendto(json.dumps(daten).encode("utf-8"), adresse)

        except OSError:
            pass

    def sende(self, art, **werte):

        if self.partner:
            self._an(self.partner, art, **werte)

    def _ziele(self):

        if self.ziel:
            return [self.ziel]

        netz = eigene_adresse().rsplit(".", 1)[0] + ".255"

        return ["255.255.255.255", netz, "127.0.0.1"]

    def _frage(self):

        jetzt = time.monotonic()

        if self.gastgeber or self.verbunden or jetzt - self.gefragt < NACHFRAGE:
            return

        self.gefragt = jetzt

        if self.gefunden:
            self._an(
                self.gefunden, "bei", name=self.name, welt=turm_daten.welt()
            )
            return

        for ziel in self._ziele():
            self._an((ziel, self.port), "suche")

    # Gibt die Nachrichten des Partners zurück ("pos", "los")
    def lesen(self):

        if self.fehler:
            return []

        self._frage()
        nachrichten = []

        for _ in range(100):

            try:
                roh, absender = self.sock.recvfrom(MAX_PAKET)

            except BlockingIOError:
                break

            except OSError:
                # Windows meldet so ein Ziel, das nicht (mehr) zuhört
                continue

            try:
                daten = json.loads(roh.decode("utf-8"))

                if daten["pj"] == 1:
                    nachricht = self._verarbeite(daten, absender)

                    if nachricht:
                        nachrichten.append(nachricht)

            except (ValueError, KeyError, TypeError, OverflowError,
                    RecursionError):
                pass

        return nachrichten

    def _verarbeite(self, daten, absender):

        art = daten["art"]

        if self.partner and absender != self.partner:
            return None

        if self.gastgeber:

            if art == "suche":
                self._an(absender, "hier")

            elif art == "bei":

                if daten["welt"] != turm_daten.welt():
                    self._an(absender, "nein")
                    return None

                if not self.partner:
                    self.partner = absender
                    self.partner_name = turm_daten.name_sauber(daten["name"])
                    self.verbunden = True
                    self.gehoert = time.monotonic()

                self.sende(
                    "los", code=self.code, runde=self.runde, name=self.name
                )

        elif not self.verbunden:

            # Die erste Antwort gilt: derselbe PC kann unter mehreren
            # Adressen antworten
            if art == "hier" and not self.gefunden:
                self.gefunden = absender
                self.gefragt = 0.0

            elif art == "nein":
                self.fehler = "Der andere hat eine andere Spielversion."

            elif art == "los" and absender == self.gefunden:
                self.partner = absender
                self.partner_name = turm_daten.name_sauber(daten["name"])
                self.code = turm_daten.code_sauber(daten["code"])
                self.runde = int(daten["runde"])
                self.verbunden = True
                self.gehoert = time.monotonic()

        if not (self.partner and absender == self.partner):
            return None

        self.gehoert = time.monotonic()

        if art == "pos":
            return {
                "art": "pos",
                "runde": int(daten["runde"]),
                "x": max(-500, min(5000, int(daten["x"]))),
                "y": int(daten["y"]),
                "m": max(0, int(daten["m"])),
                "tot": bool(daten["tot"]),
                "t": max(0, int(daten["t"]))
            }

        if art == "los" and not self.gastgeber:
            return {
                "art": "los",
                "runde": int(daten["runde"]),
                "code": turm_daten.code_sauber(daten["code"])
            }

        if art == "tschuess":
            self.gehoert = -STILLE

        return None
