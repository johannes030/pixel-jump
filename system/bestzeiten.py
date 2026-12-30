# Beste Zeit je Level in Millisekunden (spielerdaten/bestzeiten.json) und
# der Weg dieses Laufs für den Geist (spielerdaten/geister.json).
# Wird ein Level umgebaut, gelten beide nicht mehr.

import hashlib
import json
import os

from helfer import pfad

DATEI = "bestzeiten.json"
GEISTER = "geister.json"


# Erkennt, ob es noch dasselbe Level ist
def _abdruck(level):

    text = json.dumps(level["plattformen"], sort_keys=True)

    return hashlib.md5(text.encode("utf-8")).hexdigest()


def _alle(name=DATEI):

    try:
        with open(pfad(name), encoding="utf-8") as f:
            daten = json.load(f)

        return daten if isinstance(daten, dict) else {}

    except (OSError, ValueError):
        return {}


def _speichere(name, datei, level, werte):

    daten = _alle(name)
    daten[os.path.basename(datei)] = dict(werte, level=_abdruck(level))

    try:
        with open(pfad(name), "w", encoding="utf-8") as f:
            json.dump(daten, f, separators=(",", ":"))

    except OSError as fehler:
        print("Bestzeit nicht gespeichert:", fehler)


# Die Bestzeit, oder None, wenn es noch keine gibt
def beste(datei, level, name=DATEI):

    try:
        eintrag = _alle(name)[os.path.basename(datei)]

        if eintrag["level"] == _abdruck(level):
            return int(eintrag["zeit"])

    except (KeyError, TypeError, ValueError):
        pass

    return None


# Der Weg des schnellsten aufgezeichneten Laufs: [[zeit, x, y], ...]
def geist(datei, level):

    if beste(datei, level, GEISTER) is None:
        return []

    try:
        weg = _alle(GEISTER)[os.path.basename(datei)]["weg"]
        return [[int(t), int(x), int(y)] for t, x, y in weg]

    except (KeyError, TypeError, ValueError):
        return []


# Speichert die Zeit, wenn sie besser ist. True bei neuer Bestzeit.
def melde(datei, level, zeit, weg):

    # Der Geist hat seine eigene Zeit: so entsteht er auch dann, wenn es
    # schon eine Bestzeit ohne Weg gibt
    schnellster = beste(datei, level, GEISTER)

    if schnellster is None or zeit < schnellster:
        _speichere(GEISTER, datei, level, {"zeit": zeit, "weg": weg})

    alt = beste(datei, level)

    if alt is not None and zeit >= alt:
        return False

    _speichere(DATEI, datei, level, {"zeit": zeit})

    return True


# Für den Code RESET
def loeschen():

    for name in (DATEI, GEISTER, "turm.json"):
        try:
            os.remove(pfad(name))

        except OSError:
            pass
