# Private Figuren aus spielerdaten/privat/privat.json: Code, Bild, Karte.
# Ohne diese Datei (z. B. bei einem Download von GitHub) gibt es sie nicht.

import json
import os

import variabel as v

from orte import PRIVAT


# Nur Figuren, deren Bild auch da ist
def figuren():

    try:
        with open(os.path.join(PRIVAT, "privat.json"), encoding="utf-8") as f:
            return [
                e for e in json.load(f)
                if os.path.exists(os.path.join(PRIVAT, e["bild"]))
            ]

    except (OSError, ValueError, KeyError, TypeError):
        return []


# Bild -> (Name, Spruch) in der eingestellten Sprache
def karten():

    spruch = "spruch_en" if v.sprache == "en" else "spruch_de"

    return {
        e["bild"]: (e.get("name", ""), e.get(spruch, ""))
        for e in figuren()
    }
