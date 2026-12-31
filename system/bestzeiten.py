# Beste Zeit je Level in Millisekunden (spielerdaten/bestzeiten.json) und
# der Weg dieses Laufs für den Geist (spielerdaten/geister.json).
# Wird ein Level umgebaut, gelten beide nicht mehr.

import hashlib
import json
import os

import turm_daten

from helfer import pfad

DATEI = "bestzeiten.json"
GEISTER = "geister.json"
# Geister von Freunden: {Abdruck: {Name: {"name", "zeit", "weg"}}}
FREUNDE = "freundgeister.json"

ENDUNG = ".pjgeister"
ART = "pixeljump-levelgeister"
MAX_GEISTER_DATEI = 20_000_000
MAX_LEVEL = 200
MAX_PUNKTE = 40_000
# So viele Freunde je Level
MAX_FREUNDE = 5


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


# Ein geprüfter Weg oder ValueError
def _weg(roh):

    if not isinstance(roh, list) or not 0 < len(roh) <= MAX_PUNKTE:
        raise ValueError

    sauber = []

    for zeit, x, y in roh:
        zeit, x, y = int(zeit), int(x), int(y)

        if not (0 <= zeit < 10 ** 8 and -500 < x < 5000 and abs(y) < 10 ** 8):
            raise ValueError

        sauber.append([zeit, x, y])

    return sauber


# Die Geister der Freunde zu diesem Level, der schnellste zuerst
def freunde(level):

    liste = []

    for eintrag in _alle(FREUNDE).get(_abdruck(level), {}).values():
        try:
            liste.append({
                "name": turm_daten.name_sauber(eintrag["name"]),
                "zeit": int(eintrag["zeit"]), "weg": _weg(eintrag["weg"])
            })
        except (KeyError, TypeError, ValueError, OverflowError):
            pass

    return sorted(liste, key=lambda g: g["zeit"])[:MAX_FREUNDE]


# Alle eigenen Level-Geister in eine Datei schreiben: (Anzahl, Fehler)
def exportiere(ziel, name, levels):

    namen = {_abdruck(l): l["name"] for l in levels}
    geister = []

    for eintrag in _alle(GEISTER).values():
        try:
            geister.append({
                "level": eintrag["level"],
                "levelname": namen.get(eintrag["level"], ""),
                "zeit": int(eintrag["zeit"]), "weg": _weg(eintrag["weg"])
            })
        except (KeyError, TypeError, ValueError, OverflowError):
            pass

    if not geister:
        return 0, "Du hast noch keinen Level-Geist."

    try:
        with open(ziel, "w", encoding="utf-8") as f:
            json.dump(
                {"art": ART, "version": 1, "name": name, "geister": geister},
                f, separators=(",", ":")
            )

    except OSError:
        return 0, "Speichern ging nicht."

    return len(geister), None


# Die Datei eines Freundes übernehmen: (Name, Anzahl, Fehler)
def importiere(quelle):

    try:
        if os.path.getsize(quelle) > MAX_GEISTER_DATEI:
            return "", 0, "Diese Datei ist zu groß."

        with open(quelle, encoding="utf-8") as f:
            daten = json.load(f)

        if daten["art"] != ART or daten["version"] != 1:
            raise ValueError

        name = turm_daten.name_sauber(daten["name"]) or "?"
        neu = []

        for g in daten["geister"][:MAX_LEVEL]:
            stand = g["level"]

            if not (isinstance(stand, str) and len(stand) == 32):
                raise ValueError

            neu.append((stand, int(g["zeit"]), _weg(g["weg"])))

    except (OSError, ValueError, KeyError, TypeError, OverflowError,
            RecursionError):
        return "", 0, "Das ist keine gültige Geist-Datei."

    alle = _alle(FREUNDE)

    for stand, zeit, weg in neu:
        je_level = alle.get(stand)

        if not isinstance(je_level, dict):
            je_level = alle[stand] = {}

        # Ein neuer Geist mit demselben Namen ersetzt den alten
        je_level.pop(name.casefold(), None)
        je_level[name.casefold()] = {"name": name, "zeit": zeit, "weg": weg}

        for alt in list(je_level)[:-MAX_FREUNDE]:
            del je_level[alt]

    for alt in list(alle)[:-MAX_LEVEL]:
        del alle[alt]

    try:
        with open(pfad(FREUNDE), "w", encoding="utf-8") as f:
            json.dump(alle, f, separators=(",", ":"))

    except OSError:
        return "", 0, "Speichern ging nicht."

    return name, len(neu), None


# Für den Code RESET
def loeschen():

    for name in (DATEI, GEISTER, FREUNDE, "turm.json"):
        try:
            os.remove(pfad(name))

        except OSError:
            pass
