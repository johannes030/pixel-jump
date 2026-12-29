# Aufbau von community_codes/codes.json. Die Codes stehen dort nicht im
# Klartext, sondern nur als Prüfsumme mit Salz (PBKDF2).
#
# Nur Standard-Bibliothek: Das Spiel und das Hochlade-Programm benutzen
# diese Datei beide.

import hashlib
import json
import re

RUNDEN = 200_000
# Mehr rechnet das Spiel nicht, auch wenn die Datei es verlangt
MAX_RUNDEN = 1_000_000
MAX_GROESSE = 200_000
MAX_CODES = 500
MAX_LAENGE = 20
HEX_SALZ = re.compile(r"[0-9a-f]{16,64}")
HEX_SUMME = re.compile(r"[0-9a-f]{64}")


def leer(salz):

    return {"version": 1, "salz": salz, "runden": RUNDEN, "codes": []}


def summe(code, liste):

    return hashlib.pbkdf2_hmac(
        "sha256", code.encode("utf-8"),
        bytes.fromhex(liste["salz"]), liste["runden"]
    ).hex()


# Die Datei ist fremd: alles wird geprüft. ValueError, wenn sie nicht taugt
def lese(daten):

    if len(daten) > MAX_GROESSE:
        raise ValueError("zu groß")

    try:
        liste = json.loads(daten.decode("utf-8"))
        salz, runden, codes = liste["salz"], liste["runden"], liste["codes"]

        if not (HEX_SALZ.fullmatch(salz) and len(salz) % 2 == 0
                and type(runden) is int and 1 <= runden <= MAX_RUNDEN
                and isinstance(codes, list)):
            raise ValueError("falscher Aufbau")

        return {
            "version": 1, "salz": salz, "runden": runden,
            "codes": [
                {"summe": e["summe"], "skin": e["skin"]}
                for e in codes[:MAX_CODES]
                if HEX_SUMME.fullmatch(e["summe"])
                and isinstance(e["skin"], str) and len(e["skin"]) <= 40
            ]
        }

    except (KeyError, TypeError, UnicodeError, RecursionError) as fehler:
        raise ValueError("falscher Aufbau") from fehler


def schreibe(liste):

    return (json.dumps(liste, ensure_ascii=False, indent=2) + "\n").encode()


# Skin-Datei zum Code oder None
def suche(code, liste):

    if not liste["codes"]:
        return None

    gesucht = summe(code, liste)

    return next(
        (e["skin"] for e in liste["codes"] if e["summe"] == gesucht), None
    )


# Alle Skins, die an einem Code hängen (klein geschrieben)
def skins(liste):

    return {e["skin"].lower() for e in liste["codes"]}
