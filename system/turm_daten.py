# Turm-Duell: aus einem Code wird immer derselbe Turm. Gemerkt werden je
# Code die besten Läufe, der eigene Geist und der Geist eines Freundes
# (spielerdaten/turm.json). Geist-Dateien von anderen sind fremd und werden
# vollständig geprüft.

import hashlib
import json
import os
import random

import variabel as v

from helfer import pfad

DATEI = "turm.json"
NAME_DATEI = "name.json"
# Namen, deren Geist ausgeschaltet ist
AUS_DATEI = "geister_aus.json"
# So hieß man, bevor man sich einen Namen gegeben hat
OHNE_NAME = ("Ich", "Me")
ENDUNG = ".pjgeist"
# Erhöhen, wenn sich die Erzeugung in plattform.py ändert
VERSION = 1

MAX_CODE = 20
MAX_NAME = 12
MAX_PUNKTE = 30000
MAX_GEIST_DATEI = 1_500_000
PLAETZE = 6
# Zeit-Codes ("ZEIT1234"): wer zuerst so viele Meter schafft
ZIEL = 100
# So viele Geister von Freunden je Code
MAX_GEISTER = 5
# So viele Codes behalten ihre Geister
MAX_CODES = 30
ZEICHEN = "ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789-"


# Werte, die den Turm bestimmen: nur bei gleichen ist er gleich
def welt():

    namen = sorted(
        n for n in dir(v)
        if n.startswith((
            "plattform_", "anteile_", "challenge_", "verzweigung_", "sprung_",
            "meilensteine", "schwierigkeit_", "gras_", "eis_", "schnee",
            "bewegung"
        ))
    )
    text = str(VERSION) + repr([(n, getattr(v, n)) for n in namen])

    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]


def code_sauber(text):

    return "".join(z for z in str(text).upper() if z in ZEICHEN)[:MAX_CODE]


def name_sauber(text):

    return "".join(
        z for z in str(text) if z.isprintable() and ord(z) < 0x2000
    ).strip()[:MAX_NAME]


# Der selbst gewählte Name oder ""
def lade_name():

    try:
        with open(pfad(NAME_DATEI), encoding="utf-8") as f:
            return name_sauber(json.load(f)["name"])

    except (OSError, ValueError, KeyError, TypeError):
        return ""


def speichere_name(name):

    try:
        with open(pfad(NAME_DATEI), "w", encoding="utf-8") as f:
            json.dump({"name": name_sauber(name)}, f)

    except OSError as fehler:
        print("Name nicht gespeichert:", fehler)


def geister_aus():

    try:
        with open(pfad(AUS_DATEI), encoding="utf-8") as f:
            return {str(n) for n in json.load(f)}

    except (OSError, ValueError, TypeError):
        return set()


def schalte_geist(name):

    aus = geister_aus() ^ {name.casefold()}

    try:
        with open(pfad(AUS_DATEI), "w", encoding="utf-8") as f:
            json.dump(sorted(aus), f)

    except OSError as fehler:
        print("Geist-Haken nicht gespeichert:", fehler)


def ist_zeit(code):

    return str(code).startswith("ZEIT")


def neuer_code(zeit=False):

    return "%s%04d" % (
        "ZEIT" if zeit else "TURM", random.SystemRandom().randrange(10000)
    )


# Kleiner ist besser. Zeit-Codes: erst wer im Ziel ist, dann die Zeit
def rang(code, lauf):

    if ist_zeit(code) and lauf["meter"] >= ZIEL:
        return (0, lauf["zeit"], 0)

    return (1, -lauf["meter"], -lauf["punkte"])


# Von jedem Spieler nur der beste Lauf, die besten zuerst
def beste_je_spieler(code, laeufe):

    beste = {}

    for lauf in sorted(laeufe, key=lambda p: rang(code, p)):
        beste.setdefault(lauf["name"].casefold(), lauf)

    return list(beste.values())


# Eigene Läufe und die Geister der Freunde zusammen
def rangliste(code, daten):

    return beste_je_spieler(code, daten["liste"] + daten["fremde"])[:PLAETZE]


# "23.45 s" für einen Lauf im Ziel, sonst die Höhe
def wert_text(code, meter, zeit):

    if ist_zeit(code) and meter >= ZIEL:
        return "%.2f s" % (zeit / 1000)

    return "%d m" % meter


# Der Code des letzten Laufs, sonst ein neuer
def letzter_code():

    codes = [c for c in _alle() if c and c == code_sauber(c)]

    return codes[-1] if codes else neuer_code()


def seed(code):

    return int(hashlib.sha256(code.encode("utf-8")).hexdigest()[:16], 16)


def _alle():

    try:
        with open(pfad(DATEI), encoding="utf-8") as f:
            daten = json.load(f)

        return daten if isinstance(daten, dict) else {}

    except (OSError, ValueError):
        return {}


def _speichere(daten):

    # Die ältesten Codes verlieren ihre Geister
    for alt in list(daten)[:-MAX_CODES]:
        del daten[alt]

    try:
        with open(pfad(DATEI), "w", encoding="utf-8") as f:
            json.dump(daten, f, separators=(",", ":"))

    except OSError as fehler:
        print("Turm nicht gespeichert:", fehler)


# Ein geprüfter Lauf oder None: {"name", "meter", "punkte", "zeit", "weg"}
def _pruefe(lauf):

    try:
        weg = lauf["weg"]

        if not 0 < len(weg) <= MAX_PUNKTE:
            return None

        sauber = []

        for zeit, x, y in weg:
            zeit, x, y = int(zeit), int(x), int(y)

            if not (0 <= zeit < 10 ** 8 and -500 < x < 5000
                    and abs(y) < 10 ** 8):
                return None

            sauber.append([zeit, x, y])

        meter, punkte = int(lauf["meter"]), int(lauf["punkte"])

        if not (0 <= meter < 10 ** 6 and 0 <= punkte < 10 ** 9):
            return None

        return {
            "name": name_sauber(lauf["name"]), "meter": meter,
            "punkte": punkte, "zeit": sauber[-1][0], "weg": sauber
        }

    except (KeyError, TypeError, ValueError, OverflowError):
        return None


# Die besten Läufe, der eigene Geist und die Geister der Freunde zu einem Code
def lade(code):

    eintrag = _alle().get(code)

    if not isinstance(eintrag, dict) or eintrag.get("welt") != welt():
        return {"liste": [], "geist": None, "fremde": []}

    liste = []

    for platz in eintrag.get("liste", []):
        try:
            liste.append({
                "name": name_sauber(platz["name"]),
                "meter": int(platz["meter"]), "punkte": int(platz["punkte"]),
                "zeit": int(platz.get("zeit", 0))
            })
        except (KeyError, TypeError, ValueError):
            pass

    geist = _pruefe(eintrag.get("geist"))
    name = lade_name()

    # Eigene Läufe ohne Namen gehören jetzt zum gewählten Namen
    if name:
        for lauf in liste + ([geist] if geist else []):
            if lauf["name"] in OHNE_NAME:
                lauf["name"] = name

    return {
        "liste": beste_je_spieler(code, liste)[:PLAETZE],
        "geist": geist,
        "fremde": [
            g for g in map(_pruefe, list(eintrag.get("fremde", []))) if g
        ][:MAX_GEISTER]
    }


def _ablegen(code, eintrag):

    daten = _alle()
    daten.pop(code, None)
    daten[code] = dict(eintrag, welt=welt())
    _speichere(daten)


# Einen beendeten Lauf eintragen. Gibt den Platz zurück (1 = bester) oder 0
def melde(code, name, meter, punkte, weg):

    eintrag = lade(code)
    neu = {
        "name": name_sauber(name), "meter": meter, "punkte": punkte,
        "zeit": weg[-1][0] if weg else 0
    }
    eintrag["liste"] = beste_je_spieler(
        code, eintrag["liste"] + [neu]
    )[:PLAETZE]
    platz = next(
        (i + 1 for i, p in enumerate(eintrag["liste"]) if p is neu), 0
    )
    alt = eintrag["geist"]

    if weg and (alt is None or rang(code, neu) < rang(code, alt)):
        eintrag["geist"] = dict(neu, weg=weg[:MAX_PUNKTE])

    _ablegen(code, eintrag)

    return platz


# Den eigenen Geist in eine Datei für Freunde schreiben
def exportiere(code, ziel):

    geist = lade(code)["geist"]

    if geist is None:
        return "Zu diesem Code hast du noch keinen Lauf."

    try:
        with open(ziel, "w", encoding="utf-8") as f:
            json.dump(
                dict(geist, pixeljump_geist=1, code=code, welt=welt()), f,
                separators=(",", ":")
            )

    except OSError:
        return "Speichern ging nicht."

    return None


# Die Datei eines Freundes übernehmen: (Code, Meldung oder None)
def importiere(quelle):

    try:
        if os.path.getsize(quelle) > MAX_GEIST_DATEI:
            return None, "Diese Datei ist zu groß."

        with open(quelle, encoding="utf-8") as f:
            daten = json.load(f)

        code = code_sauber(daten["code"])
        fremd = _pruefe(daten)

        if daten["pixeljump_geist"] != 1 or not code or fremd is None:
            return None, "Das ist keine gültige Geist-Datei."

        if daten["welt"] != welt():
            return None, "Der Geist stammt aus einer anderen Spielversion."

    except (OSError, ValueError, KeyError, TypeError, RecursionError):
        return None, "Das ist keine gültige Geist-Datei."

    eintrag = lade(code)
    # Ein neuer Geist mit demselben Namen ersetzt den alten
    eintrag["fremde"] = (
        [g for g in eintrag["fremde"] if g["name"] != fremd["name"]] + [fremd]
    )[-MAX_GEISTER:]
    _ablegen(code, eintrag)

    return code, None
