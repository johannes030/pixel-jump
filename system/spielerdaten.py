# Speichert und lädt die Spielerdaten (spielerdaten.json):
# beste Punkte, beste Höhe, gewählter und freigeschaltete Skins.

import json

from helfer import pfad

DATEI = "spielerdaten.json"
STANDARD_SKIN = "Spieler1.png"


# Frischer Spielstand
def neu():

    return {
        "punkte": 0,
        "hoehe": 0.0,
        "skin": STANDARD_SKIN,
        "skins": []
    }


def laden():

    # Ohne oder mit kaputter Datei wird von vorn begonnen
    daten = neu()

    try:
        with open(pfad(DATEI), encoding="utf-8") as datei:
            gelesen = json.load(datei)

        daten["punkte"] = int(gelesen.get("punkte", 0))
        daten["hoehe"] = float(gelesen.get("hoehe", 0))
        daten["skin"] = str(gelesen.get("skin", STANDARD_SKIN))
        daten["skins"] = [str(s) for s in gelesen.get("skins", [])]

        # Fehlt in neu(), damit der Code RESET den Merker behält
        if gelesen.get("tutorial"):
            daten["tutorial"] = True

    except (OSError, ValueError, TypeError, AttributeError):
        pass

    return daten


# Wird beim Game Over und beim Skin-Wechsel aufgerufen
def speichern(daten):

    try:
        with open(pfad(DATEI), "w", encoding="utf-8") as datei:
            json.dump(daten, datei)

    except OSError as fehler:
        print("Spielerdaten nicht gespeichert:", fehler)
