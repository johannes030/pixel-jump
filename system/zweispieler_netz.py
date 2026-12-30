# 2 Spieler über WLAN. Der Gastgeber (P1) rechnet die ganze Partie und
# schickt sein fertiges Bild als JPEG samt den Namen der Töne. Der Gast (P2)
# schickt nur seine Tasten und zeigt das Bild.
# Gesucht wird per UDP, gespielt per TCP (Port PORT, nicht der vom
# Live-Rennen). Alles Empfangene ist fremd und wird geprüft.
# Kein Faden: in jedem Bild wird einmal gelesen und geschrieben.

import io
import ipaddress
import json
import select
import socket
import struct
import time

import pygame
import variabel as v

from helfer import pfad
from menue_grafik import umriss_text
from netz import eigene_adresse
from zweispieler import (
    BESTAETIGEN, GOLD, LOS_TASTEN, MAX_NAME, STEUERUNG, WEISS, ZweiSpiel
)

PORT = 47816
VERSION = 1
# So lange darf Stille sein, so oft meldet man sich mindestens
STILLE = 8.0
PULS = 1.0
NACHFRAGE = 0.5
VERBINDEN = 4.0

# Größen des verschickten Bilds. Jedes Bild geht in STREIFEN auf ebenso
# viele Spielbilder verteilt (20 Bilder je Sekunde): in einem Stück zu
# kodieren dauert zu lange für 60 FPS. Die kleine Größe ist für langsame PCs
GROESSEN = ((1000, 534), (750, 399))
STREIFEN = 3
# Dauert ein Schritt im Schnitt länger (Sekunden), wird das Bild kleiner
ZU_LANGSAM = 0.011
# So viele Bilder dürfen unterwegs sein, sonst staut sich Verzögerung an
UNTERWEGS = 3

# Nachrichten: Art (1 Byte) und Länge, dann die Daten
KOPF = struct.Struct("!cI")
# Höchste Länge je Art
HALLO, WILLKOMMEN, NEIN, TASTEN, KNOPF, DA, TON, BILD, PULSART, TSCHUESS = (
    b"H", b"W", b"N", b"K", b"E", b"A", b"T", b"B", b"P", b"X"
)
LAENGEN = {
    HALLO: 512, WILLKOMMEN: 512, NEIN: 0, TASTEN: 1, KNOPF: 5, DA: 0,
    TON: 400, BILD: 600000, PULSART: 0, TSCHUESS: 0
}
# Knöpfe, die der Gast drücken kann
BESTAETIGT, NEUSTART, ZURUECK, VOR, KLICK = 1, 2, 3, 4, 5
PUNKT = struct.Struct("!BHH")

VERLASSEN = "Der Mitspieler hat das Spiel verlassen."
ABGERISSEN = "Die Verbindung ist abgerissen."


def name_sauber(text):

    if not isinstance(text, str):
        return ""

    zeichen = (z for z in text[:64] if z.isprintable() and ord(z) <= 0xFFFF)

    return "".join(zeichen).strip()[:MAX_NAME]


def lies_json(daten):

    try:
        gelesen = json.loads(daten.decode("utf-8"))
    except (ValueError, RecursionError):
        return None

    return gelesen


# (Breite, Höhe) eines JPEG laut seinem Kopf, ohne es zu entpacken
def jpeg_masse(daten):

    if daten[:2] != b"\xff\xd8":
        return None

    i = 2

    while i + 9 <= len(daten) and daten[i] == 0xFF:
        art = daten[i + 1]

        if art in (0xC0, 0xC1, 0xC2):
            return (
                int.from_bytes(daten[i + 7:i + 9], "big"),
                int.from_bytes(daten[i + 5:i + 7], "big")
            )

        if art == 0xFF:
            i += 1
            continue

        laenge = int.from_bytes(daten[i + 2:i + 4], "big")

        if laenge < 2:
            return None

        i += 2 + laenge

    return None


# Eine stehende TCP-Verbindung mit Nachrichten
class Kanal:

    def __init__(self, sock):

        sock.setblocking(False)

        try:
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, 1 << 20)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 1 << 20)
        except OSError:
            pass

        self.sock = sock
        # Schon gelesen, aber noch nicht abgeholt
        self.vorrat = []
        self.rein = bytearray()
        self.raus = bytearray()
        self.gehoert = self.gesagt = time.monotonic()
        # Warum die Verbindung zu Ende ist, sonst None
        self.fehler = None

    def sende(self, art, daten=b""):

        if self.fehler is None:
            self.raus += KOPF.pack(art, len(daten)) + daten
            self.gesagt = time.monotonic()

    def _schreibe(self):

        try:
            while self.raus:
                weg = self.sock.send(self.raus)
                del self.raus[:weg]

        except BlockingIOError:
            pass

        except OSError:
            self.fehler = self.fehler or ABGERISSEN

    # Nur schreiben, was noch wartet
    def pumpe_raus(self):

        if not self.fehler:
            self._schreibe()

    # Liest und schreibt, was gerade geht. Gibt [(Art, Daten)] zurück
    def pumpe(self):

        if self.fehler:
            return []

        jetzt = time.monotonic()
        ende = None

        # Gedeckelt, damit eine Datenflut das Spiel nicht festhält
        for _ in range(32):

            try:
                stueck = self.sock.recv(65536)

            except BlockingIOError:
                break

            except OSError:
                ende = ABGERISSEN
                break

            if not stueck:
                ende = ABGERISSEN
                break

            self.rein += stueck
            self.gehoert = jetzt

        nachrichten, self.vorrat = self.vorrat, []

        while len(self.rein) >= KOPF.size:
            art, laenge = KOPF.unpack_from(self.rein)

            if laenge > LAENGEN.get(art, -1):
                ende = ABGERISSEN
                break

            if len(self.rein) < KOPF.size + laenge:
                break

            daten = bytes(self.rein[KOPF.size:KOPF.size + laenge])
            del self.rein[:KOPF.size + laenge]

            if art == TSCHUESS:
                ende = VERLASSEN
                break

            if art != PULSART:
                nachrichten.append((art, daten))

        if ende is None:

            if jetzt - self.gesagt > PULS:
                self.sende(PULSART)

            self._schreibe()

            # Die Gegenseite nimmt nichts mehr an
            if len(self.raus) > 4_000_000 or jetzt - self.gehoert > STILLE:
                ende = ABGERISSEN

        self.fehler = self.fehler or ende

        return nachrichten

    # Verabschieden und zumachen; wartet höchstens kurz
    def schliessen(self):

        try:
            if self.fehler is None:
                self.sock.settimeout(0.2)
                self.sock.sendall(self.raus + KOPF.pack(TSCHUESS, 0))
                self.sock.shutdown(socket.SHUT_WR)

                # Liegt beim Zumachen noch Ungelesenes da, bricht Windows
                # die Verbindung ab und der Abschied geht verloren
                bis = time.monotonic() + 0.2

                while time.monotonic() < bis and self.sock.recv(65536):
                    pass

        except OSError:
            pass

        self.sock.close()
        self.fehler = self.fehler or VERLASSEN


def _udp(port):

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setblocking(False)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    sock.bind(("", port))

    return sock


# Alle wartenden UDP-Pakete (höchstens 50)
def _pakete(sock):

    for _ in range(50):

        try:
            yield sock.recvfrom(64)

        except BlockingIOError:
            return

        except OSError:
            # Windows meldet so ein Ziel, das nicht (mehr) zuhört
            continue


SUCHE = b"PJ2 suche"
HIER = b"PJ2 hier"


# Wartet auf genau einen Gast. lesen() gibt nach der Begrüßung True zurück
class Gastgeber:

    gastgeber = True

    def __init__(self, name, port=PORT):

        self.name = name_sauber(name)
        self.fehler = None
        self.kanal = None
        self.partner_name = ""
        self.partner_skin = ""
        self.seit = 0.0
        self.udp = self.tuer = None

        try:
            self.udp = _udp(port)
            self.tuer = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self.tuer.setblocking(False)
            self.tuer.bind(("", port))
            self.tuer.listen(1)

        except OSError:
            self.fehler = "Der Anschluss ist belegt. Läuft schon ein Spiel?"
            self.schliessen()

    def lesen(self):

        if self.fehler or self.tuer is None:
            return False

        for daten, absender in _pakete(self.udp):

            if daten == SUCHE:

                try:
                    self.udp.sendto(HIER, absender)
                except OSError:
                    pass

        try:
            sock = self.tuer.accept()[0]
        except OSError:
            sock = None

        if sock is not None:

            if self.kanal is None:
                self.kanal = Kanal(sock)
                self.seit = time.monotonic()
            else:
                # Nur ein Gast
                sock.close()

        if self.kanal is None:
            return False

        for art, daten in self.kanal.pumpe():

            if art != HALLO:
                continue

            hallo = lies_json(daten)

            if not isinstance(hallo, dict) or hallo.get("v") != VERSION:
                self.kanal.sende(NEIN)
                self.kanal.pumpe()
                break

            self.partner_name = name_sauber(hallo.get("name"))
            skin = hallo.get("skin")
            self.partner_skin = skin if isinstance(skin, str) else ""
            self.kanal.sende(WILLKOMMEN, json.dumps(
                {"v": VERSION, "name": self.name}
            ).encode("utf-8"))
            self.kanal.pumpe()

            # Ab jetzt gehört die Verbindung der Partie
            kanal, self.kanal = self.kanal, None
            self.schliessen()
            self.kanal = kanal

            return True

        # Wer sich nicht richtig meldet, macht den Platz wieder frei
        if self.kanal and (
            self.kanal.fehler or time.monotonic() - self.seit > VERBINDEN
        ):
            self.kanal.sock.close()
            self.kanal = None

        return False

    def schliessen(self):

        for sock in (self.udp, self.tuer):

            if sock is not None:
                sock.close()

        self.udp = self.tuer = None

        if self.kanal is not None:
            self.kanal.schliessen()
            self.kanal = None


# Sucht einen Gastgeber (ziel = "") oder verbindet zu seiner Adresse
class Gast:

    gastgeber = False

    def __init__(self, name, skin, ziel="", port=PORT):

        self.name = name_sauber(name)
        self.skin = skin
        self.port = port
        self.fehler = None
        self.kanal = None
        self.sock = None
        self.udp = None
        self.partner_name = ""
        self.gefragt = 0.0
        self.seit = 0.0
        self.adresse = None

        if ziel:

            try:
                self.adresse = str(ipaddress.IPv4Address(ziel.strip()))
            except ValueError:
                self.fehler = "Diese Adresse gibt es nicht."

        else:

            try:
                self.udp = _udp(0)
            except OSError:
                self.fehler = "Die Suche geht gerade nicht."

        self.fest = self.adresse

    def _suche(self):

        for daten, absender in _pakete(self.udp):

            # Die erste Antwort gilt
            if daten == HIER and self.adresse is None:
                self.adresse = absender[0]

        jetzt = time.monotonic()

        if self.adresse is None and jetzt - self.gefragt > NACHFRAGE:
            self.gefragt = jetzt
            netz = eigene_adresse().rsplit(".", 1)[0] + ".255"

            for ziel in ("255.255.255.255", netz, "127.0.0.1"):

                try:
                    self.udp.sendto(SUCHE, (ziel, self.port))
                except OSError:
                    pass

    # Verbindungsaufbau ohne zu warten
    def _verbinde(self):

        jetzt = time.monotonic()

        if self.sock is None:

            if jetzt - self.gefragt < NACHFRAGE:
                return

            self.gefragt = self.seit = jetzt
            self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self.sock.setblocking(False)
            self.sock.connect_ex((self.adresse, self.port))
            return

        _, offen, kaputt = select.select([], [self.sock], [self.sock], 0)

        if offen and not self.sock.getsockopt(
            socket.SOL_SOCKET, socket.SO_ERROR
        ):
            self.kanal = Kanal(self.sock)
            self.sock = None
            self.seit = jetzt
            self.kanal.sende(HALLO, json.dumps(
                {"v": VERSION, "name": self.name, "skin": self.skin}
            ).encode("utf-8"))

        elif offen or kaputt or jetzt - self.seit > VERBINDEN:
            self._nochmal()

    def _nochmal(self):

        if self.sock is not None:
            self.sock.close()
            self.sock = None

        if self.kanal is not None:
            self.kanal.sock.close()
            self.kanal = None

        self.gefragt = time.monotonic()
        # Beim Suchen kann der Gastgeber inzwischen ein anderer sein
        self.adresse = self.fest

    def lesen(self):

        if self.fehler:
            return False

        if self.kanal is None:

            if self.adresse is None:
                self._suche()
            else:
                self._verbinde()

            return False

        nachrichten = self.kanal.pumpe()

        for i, (art, daten) in enumerate(nachrichten):

            if art == NEIN:
                self.fehler = "Der andere hat eine andere Spielversion."
                return False

            if art == WILLKOMMEN:
                antwort = lies_json(daten)

                if isinstance(antwort, dict):
                    self.partner_name = name_sauber(antwort.get("name"))

                if self.udp is not None:
                    self.udp.close()
                    self.udp = None

                # Was danach kam, gehört schon der Partie
                self.kanal.vorrat = nachrichten[i + 1:]

                return True

        if self.kanal.fehler or time.monotonic() - self.seit > VERBINDEN:
            self._nochmal()

        return False

    def schliessen(self):

        for sock in (self.udp, self.sock):

            if sock is not None:
                sock.close()

        self.udp = self.sock = None

        if self.kanal is not None:
            self.kanal.schliessen()
            self.kanal = None


# Gehaltene Tasten beider Spieler, so wie ZweiSpiel sie abfragt
class NetzTasten:

    def __init__(self, tasten, bits_gast):

        self.tasten = tasten
        self.werte = {}

        # Der Gastgeber darf WASD oder die Pfeile nehmen
        for i in range(4):
            eigen = any(tasten[satz[i]] for satz in STEUERUNG)
            self.werte[STEUERUNG[0][i]] = eigen
            self.werte[STEUERUNG[1][i]] = bool(bits_gast >> i & 1)

    def __getitem__(self, taste):

        # Enter und Leertaste (LOS_TASTEN) kommen direkt vom Gastgeber
        if taste in self.werte and taste not in LOS_TASTEN:
            return self.werte[taste]

        return self.tasten[taste]


# Die Partie beim Gastgeber
class HostSpiel(ZweiSpiel):

    netz = True

    def __init__(self, kanal, modus, skins, effekte, namen):

        self.kanal = kanal
        # Warum die Partie endet ("" = ohne Meldung), sonst None
        self.ende = None
        super().__init__(modus, skins, effekte, namen)
        effekte.mithoeren = []

        # Tasten des Gasts: zuletzt gehalten, seit dem letzten Bild gedrückt
        self.gehalten = 0
        self.getippt = 0
        self.knoepfe_gast = []
        self.unterwegs = 0
        self.groesse = 0
        self.dauer = 0.0
        # Verkleinertes Bild, von dem noch Streifen fehlen, und der nächste
        self.rest = None
        self.nummer = 0

    def lies(self):

        for art, daten in self.kanal.pumpe():

            if art == TASTEN and len(daten) == 1:
                self.gehalten = daten[0] & 15
                # Auch ein ganz kurzer Tipper zählt
                self.getippt |= self.gehalten

            elif art == KNOPF and daten and len(self.knoepfe_gast) < 8:
                self.knoepfe_gast.append(daten)

            elif art == DA:
                self.unterwegs = max(0, self.unterwegs - 1)

        if self.kanal.fehler and self.ende is None:
            self.ende = self.kanal.fehler

    def druecke_gast(self, daten):

        knopf = daten[0]

        if knopf == NEUSTART:
            self.neustart()
            return

        if knopf == BESTAETIGT and self.zustand == "erklaerung":
            self.neustart()
            return

        if knopf == KLICK and len(daten) == PUNKT.size:
            event = pygame.event.Event(
                pygame.MOUSEBUTTONDOWN, button=1,
                pos=PUNKT.unpack(daten)[1:]
            )
        else:
            taste = {
                BESTAETIGT: BESTAETIGEN[0], ZURUECK: pygame.K_a,
                VOR: pygame.K_d
            }.get(knopf)

            if taste is None:
                return

            event = pygame.event.Event(pygame.KEYDOWN, key=taste)

        if ZweiSpiel.ereignis(self, event) == "menue":
            self.ende = "Der Mitspieler ist ins Menü gegangen."

    def ereignis(self, event):

        if self.ende is not None:
            return "menue"

        return super().ereignis(event)

    def schritt(self, tasten, dt):

        self.lies()

        for daten in self.knoepfe_gast:
            self.druecke_gast(daten)

        self.knoepfe_gast = []
        bits = self.gehalten | self.getippt
        self.getippt = 0
        super().schritt(NetzTasten(tasten, bits), dt)

    # Nach dem Zeichnen: Töne und einen Bildstreifen verschicken.
    # In der Pause sieht der Gast das Pausenbild, seine Tasten zählen nicht
    def sende_bild(self, screen, pause=False):

        self.lies()

        if pause:
            self.knoepfe_gast = []
            self.getippt = 0

        toene = self.effekte.mithoeren

        if toene:
            self.kanal.sende(TON, json.dumps(toene[:8]).encode("utf-8"))
            toene.clear()

        beginn = time.perf_counter()

        # Ein neues Bild nur, wenn die Leitung nachkommt
        if self.rest is None:

            if self.unterwegs >= UNTERWEGS or self.kanal.raus:
                self.kanal.pumpe_raus()
                return

            self.rest = pygame.transform.scale(screen, GROESSEN[self.groesse])
            self.nummer = 0
            self.unterwegs += 1

        self._sende_streifen(self.nummer, self.rest)
        self.nummer += 1

        if self.nummer == STREIFEN:
            self.rest = None

        self.dauer = self.dauer * 0.95 + (time.perf_counter() - beginn) * 0.05

        if self.dauer > ZU_LANGSAM and self.rest is None and not self.groesse:
            self.groesse = 1

        self.kanal.pumpe_raus()

    def _sende_streifen(self, nummer, bild):

        breite, hoehe = bild.get_size()
        teil = hoehe // STREIFEN
        puffer = io.BytesIO()
        pygame.image.save(
            bild.subsurface((0, nummer * teil, breite, teil)), puffer, "x.jpg"
        )
        self.kanal.sende(
            BILD,
            bytes((nummer, GROESSEN.index((breite, hoehe))))
            + puffer.getvalue()
        )

    def schliessen(self):

        self.effekte.mithoeren = None
        self.kanal.schliessen()


# Die Partie beim Gast: nur Tasten hin, Bild und Töne zurück
class GastSpiel:

    pausierbar = False

    def __init__(self, kanal, effekte):

        self.kanal = kanal
        self.effekte = effekte
        self.ende = None
        self.bild = None
        # Die schon angekommenen Streifen und ihre Größe
        self.streifen = []
        self.streifen_groesse = 0
        self.gesendet = None
        # Zeitpunkt des ersten ESC
        self.esc = -10.0
        self.schrift = pygame.font.Font(pfad(v.schrift_hud), 14)

    def _knopf(self, nummer):

        self.kanal.sende(KNOPF, bytes((nummer,)))

    # "menue": zurück in den Reiter
    def ereignis(self, event):

        if self.ende is not None:
            return "menue"

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            x, y = (max(0, min(65535, int(w))) for w in event.pos)
            self.kanal.sende(KNOPF, PUNKT.pack(KLICK, x, y))

        if event.type != pygame.KEYDOWN:
            return None

        taste = event.key

        if taste == pygame.K_ESCAPE:

            # Erst beim zweiten Mal wird wirklich verlassen
            if time.monotonic() - self.esc < 3:
                return "menue"

            self.esc = time.monotonic()

        elif taste == pygame.K_e:
            self._knopf(NEUSTART)

        elif taste in BESTAETIGEN:
            self._knopf(BESTAETIGT)

        elif taste in (pygame.K_a, pygame.K_w, pygame.K_LEFT, pygame.K_UP):
            self._knopf(ZURUECK)

        elif taste in (pygame.K_d, pygame.K_s, pygame.K_RIGHT, pygame.K_DOWN):
            self._knopf(VOR)

        return None

    def schritt(self, tasten, dt):

        bits = 0

        for i in range(4):

            if any(tasten[satz[i]] for satz in STEUERUNG):
                bits |= 1 << i

        if bits != self.gesendet:
            self.gesendet = bits
            self.kanal.sende(TASTEN, bytes((bits,)))

        neu = None

        for art, daten in self.kanal.pumpe():

            if art == BILD and len(daten) > 2 and daten[1] < len(GROESSEN):
                nummer, groesse = daten[0], daten[1]

                if nummer == 0:
                    self.streifen = []
                    self.streifen_groesse = groesse

                # Nur der Reihe nach und alle in derselben Größe
                if (
                    nummer == len(self.streifen)
                    and groesse == self.streifen_groesse
                ):
                    self.streifen.append(daten[2:])

                    if len(self.streifen) == STREIFEN:
                        # Nur das neueste ganze Bild wird entpackt
                        neu = (self.streifen, groesse)
                        self.streifen = []
                        self.kanal.sende(DA)

            elif art == TON:
                self._toene(daten)

        if neu:
            self._entpacke(*neu)

        if self.kanal.fehler and self.ende is None:
            self.ende = self.kanal.fehler

    def _toene(self, daten):

        namen = lies_json(daten)

        if not isinstance(namen, list):
            return

        for name in namen[:8]:

            if isinstance(name, str) and name in self.effekte.toene:
                self.effekte.spiele(name)

    def _entpacke(self, streifen, groesse):

        breite, hoehe = GROESSEN[groesse]
        ganz = pygame.Surface((breite, hoehe))

        for nummer, daten in enumerate(streifen):

            # Nur genau die erwartete Größe wird entpackt
            if jpeg_masse(daten) != (breite, hoehe // STREIFEN):
                return

            try:
                teil = pygame.image.load(io.BytesIO(daten), "x.jpg")
            except pygame.error:
                return

            ganz.blit(teil, (0, nummer * hoehe // STREIFEN))

        self.bild = pygame.transform.smoothscale(ganz, (v.breite, v.hoehe))

    def neustart(self):

        self._knopf(NEUSTART)

    def zeichnen(self, screen):

        mitte = v.breite // 2

        if self.bild is None:
            screen.fill((20, 20, 30))
            umriss_text(
                screen, "Warte auf den Gastgeber ...", self.schrift, WEISS,
                mitte, v.hoehe // 2
            )
        else:
            screen.blit(self.bild, (0, 0))

        if time.monotonic() - self.esc < 3:
            umriss_text(
                screen, "Nochmal ESC: Verlassen", self.schrift, GOLD,
                mitte, 120
            )

    def schliessen(self):

        self.kanal.schliessen()


# Aus der fertigen Verbindung (Gastgeber oder Gast) die Partie machen
def partie(lobby, modus, skins, namen, effekte):

    if lobby.gastgeber:
        return HostSpiel(lobby.kanal, modus, skins, effekte, namen)

    return GastSpiel(lobby.kanal, effekte)
