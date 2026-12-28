# Namen für selbst gemachte Skins (Skin-Maler und Skin-Generator).
# Jeder Name bekommt eine eigene Datei Spieler_<Name>.png, damit sie im
# Inventar erscheint und nichts anderes überschrieben wird.

import json
import os

from orte import DATEN, SKINS, finde

# Liste der selbst gemachten Skins: nur die darf man wieder öffnen
LISTE_DATEI = os.path.join(DATEN, "eigene_skins.json")
MAX_LAENGE = 16


# Nur Zeichen, die in einem Dateinamen sicher sind
def erlaubt(zeichen):
    return zeichen.isalnum() or zeichen in " -_"


# "Max" -> "Spieler_Max.png"; None, wenn nichts Brauchbares übrig bleibt
def datei_fuer(name):
    name = "".join(z for z in name if erlaubt(z)).strip()[:MAX_LAENGE]
    return "Spieler_%s.png" % name if name else None


def name_von(datei):
    return datei[len("Spieler_"):-len(".png")]


def eigene_skins():
    try:
        with open(LISTE_DATEI, encoding="utf-8") as f:
            liste = json.load(f)
        return [
            d for d in liste
            if os.path.exists(os.path.join(SKINS, d))
        ]
    except (OSError, ValueError, TypeError):
        return []


# Gibt (Datei, "") zurück oder (None, Grund).
# "aktuell" ist der Skin, der gerade bearbeitet wird: den darf man ersetzen.
def pruefe(name, aktuell=None):
    datei = datei_fuer(name)

    if datei is None:
        return None, "Gib dem Skin erst einen Namen!"

    # Groß und klein ist unter Windows dieselbe Datei
    if aktuell and datei.lower() == aktuell.lower():
        return aktuell, ""

    if os.path.exists(finde(datei)):
        return None, "Den Namen gibt es schon!"

    return datei, ""


# Name für die Kopie eines Skins: "Spieler_Max.png" -> "Max 2"
def freier_name(datei):
    grund = datei[len("Spieler"):-len(".png")].lstrip("_")

    if not grund or grund.isdigit():
        grund = "Springer"

    nummer = 2

    while True:
        anhang = " %d" % nummer
        name = grund[:MAX_LAENGE - len(anhang)] + anhang

        if pruefe(name)[0]:
            return name

        nummer += 1


# Gelöschten Skin aus der Liste nehmen
def vergiss(datei):
    liste = [d for d in eigene_skins() if d != datei]

    try:
        with open(LISTE_DATEI, "w", encoding="utf-8") as f:
            json.dump(liste, f, ensure_ascii=False, indent=2)
    except OSError as fehler:
        print("Skin-Liste nicht gespeichert:", fehler)


def merke(datei):
    liste = eigene_skins()

    if datei not in liste:
        liste.append(datei)

    try:
        with open(LISTE_DATEI, "w", encoding="utf-8") as f:
            json.dump(liste, f, ensure_ascii=False, indent=2)
    except OSError as fehler:
        print("Skin-Liste nicht gespeichert:", fehler)
