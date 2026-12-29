# Level-Dateien lesen, prüfen, speichern und löschen. Eingebaute Level liegen
# in system/level, eigene in spielerdaten/level.
# Eine kaputte Datei darf nie etwas abstürzen lassen.
#
# Ein Level: {"name": "...", "plattformen": [{"typ", "x", "hoehe", "breite"}]}
# "x" ist der linke Rand, "hoehe" die Oberkante in Pixeln über dem Boden.
# Optional "richtung": -1 lässt eine bewegliche zuerst nach links fahren.
# Optional "stufe": Schwierigkeit für die Anzeige (siehe STUFEN_NAMEN).

import json
import os

import variabel as v

from orte import EINGEBAUT, LEVEL

TYPEN = (
    "gras", "stein", "eis", "beweglich", "fallend", "stacheln",
    "start", "ziel"
)

STUFEN_NAMEN = ("Leicht", "Mittel", "Schwer", "Extrem")

MIN_BREITE, MAX_BREITE = 80, 250
MAX_HOEHE = 30000
MAX_PLATTFORMEN = 1000
MAX_NAME = 20
# Abstand zum Fensterrand, wie bei den erzeugten Plattformen
RAND = 20


# Eine Plattform mit erlaubten Werten. "richtung" -1: eine bewegliche
# fährt zuerst nach links statt nach rechts
def plattform(typ, x, hoehe, breite, richtung=1):

    breite = max(MIN_BREITE, min(MAX_BREITE, int(breite)))

    daten = {
        "typ": typ,
        "x": max(RAND, min(v.breite - breite - RAND, int(x))),
        "hoehe": max(0, min(MAX_HOEHE, int(hoehe))),
        "breite": breite
    }

    if richtung == -1:
        daten["richtung"] = -1

    return daten


# Gibt das Level zurück, oder None, wenn die Datei nicht taugt
def laden(datei):

    try:
        if os.path.getsize(datei) > 1_000_000:
            return None

        with open(datei, encoding="utf-8-sig") as f:
            daten = json.load(f)

        liste = daten["plattformen"]

        if not isinstance(liste, list) or len(liste) > MAX_PLATTFORMEN:
            return None

        platten = []

        for p in liste:

            if p["typ"] not in TYPEN:
                return None

            platten.append(
                plattform(
                    p["typ"], p["x"], p["hoehe"], p["breite"],
                    p.get("richtung", 1)
                )
            )

        # Nur druckbare Zeichen: andere kann die Schrift nicht zeichnen
        name = "".join(z for z in str(daten["name"]) if z.isprintable())

        level = {"name": name[:MAX_NAME], "plattformen": platten}

        if daten.get("stufe") in STUFEN_NAMEN:
            level["stufe"] = daten["stufe"]

        return level

    except (OSError, ValueError, TypeError, KeyError,
            ArithmeticError, RecursionError):
        return None


# Spielen kann man nur mit genau einem Start und einem Ziel
def spielbar(level):

    if level is None:
        return False

    typen = [p["typ"] for p in level["plattformen"]]

    return typen.count("start") == 1 and typen.count("ziel") == 1


# Alle Level eines Ordners als (Datei, Level oder None bei kaputter Datei)
def liste(ordner=LEVEL):

    try:
        namen = sorted(os.listdir(ordner), key=str.lower)
    except OSError:
        return []

    return [
        (os.path.join(ordner, n), laden(os.path.join(ordner, n)))
        for n in namen
        if n.lower().endswith(".json")
    ]


def eingebaute():

    return [(d, l) for d, l in liste(EINGEBAUT) if spielbar(l)]


# Nur Zeichen, die in einem Dateinamen sicher sind
def erlaubt(zeichen):
    return zeichen.isalnum() or zeichen in " -_"


def sauber(name):

    return "".join(z for z in name if erlaubt(z)).strip()[:MAX_NAME].strip()


# "Turm" -> ".../Level_Turm.json"; None, wenn nichts Brauchbares bleibt
def datei_fuer(name):

    name = sauber(name)

    return os.path.join(LEVEL, "Level_%s.json" % name) if name else None


# Speichert und gibt (Datei, "") zurück oder (None, Grund).
# "eigene" ist die gerade geöffnete Datei: nur die darf ersetzt werden.
def speichern(name, platten, eigene=None):

    datei = datei_fuer(name)

    if datei is None:
        return None, "Gib dem Level erst einen Namen!"

    # Groß und klein ist unter Windows dieselbe Datei
    if eigene and os.path.basename(datei).lower() == \
            os.path.basename(eigene).lower():
        datei = eigene

    elif os.path.exists(datei):
        return None, "Diesen Level-Namen gibt es schon!"

    try:
        os.makedirs(LEVEL, exist_ok=True)

        # Erst daneben schreiben, so geht bei einem Fehler nichts kaputt
        with open(datei + ".neu", "w", encoding="utf-8") as f:
            json.dump(
                {"name": name.strip(), "plattformen": platten},
                f, ensure_ascii=False, indent=1
            )

        os.replace(datei + ".neu", datei)

    except OSError:
        return None, "Speichern fehlgeschlagen!"

    return datei, ""


# Kopiert eine Level-Datei von woanders zu den eigenen Leveln.
# Ist der Name vergeben, bekommt die Kopie eine Zahl dahinter.
def importieren(quelle):

    level = laden(quelle)

    if level is None:
        return None, "Diese Datei ist kaputt."

    grund_name = sauber(level["name"]) or "Import"
    name = grund_name
    nummer = 2

    while os.path.exists(datei_fuer(name)):
        anhang = " %d" % nummer
        name = grund_name[:MAX_NAME - len(anhang)] + anhang
        nummer += 1

    return speichern(name, level["plattformen"])


def loeschen(datei):

    try:
        os.remove(datei)
        return True

    except OSError:
        return False
