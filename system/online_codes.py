# Codes aus dem öffentlichen Repository (community_codes/codes.json).
# Sie schalten Skins frei. Nur lesen, ohne Konto und ohne Token.
#
# Das Netz läuft in einem eigenen Faden, damit das Spiel nie hängt.
# Die letzte Liste wird gemerkt, so geht sie auch ohne Internet.
#
# code_skins.json merkt sich die Skins, die man über einen Code bekommen
# hat: Die bleiben gesperrt, bis sie (wieder) freigeschaltet sind.

import hashlib
import json
import os
import threading
import urllib.error
import urllib.parse

import code_liste
import skin_namen

from online_level import REPO, hole
from orte import BILDER, DATEN, SKINS

ROH = "https://raw.githubusercontent.com/%s/main/" % REPO
LISTE_URL = ROH + "community_codes/codes.json"
MAX_SKIN = 500_000

LISTE_DATEI = os.path.join(DATEN, "online_codes.json")
GEMERKT_DATEI = os.path.join(DATEN, "code_skins.json")


def fingerabdruck(daten):

    return hashlib.sha256(daten).hexdigest()


def lies_datei(datei):

    try:
        with open(datei, "rb") as f:
            return f.read(MAX_SKIN + 1)
    except OSError:
        return None


def schreibe_datei(datei, daten):

    try:
        with open(datei, "wb") as f:
            f.write(daten)
    except OSError as fehler:
        print("Nicht gespeichert:", fehler)


# Die frische Liste, sonst die gemerkte. (Liste oder None, war online?)
def hole_liste():

    try:
        daten = hole(LISTE_URL, code_liste.MAX_GROESSE)
        liste = code_liste.lese(daten)
        schreibe_datei(LISTE_DATEI, daten)
        return liste, True

    except urllib.error.HTTPError as fehler:
        # Keine Datei heißt: es gibt noch keine Codes
        if fehler.code == 404:
            daten = code_liste.schreibe(code_liste.leer("0" * 32))
            schreibe_datei(LISTE_DATEI, daten)
            return code_liste.lese(daten), True

    except Exception:
        # Offline oder Unsinn: dann gilt die gemerkte Liste
        pass

    try:
        with open(LISTE_DATEI, "rb") as f:
            return code_liste.lese(f.read(code_liste.MAX_GROESSE + 1)), False

    except (OSError, ValueError):
        return None, False


# Nur mitgelieferte Skins und saubere Namen "Spieler_<Name>.png"
def ist_skin_name(datei):

    name = skin_namen.name_von(datei)

    return skin_namen.datei_fuer(name) == datei


# Datei -> {"quelle": Name im Repository, "summe": Fingerabdruck}
def gemerkt():

    try:
        with open(GEMERKT_DATEI, encoding="utf-8") as f:
            return {
                str(d): {"quelle": str(e["quelle"]), "summe": str(e["summe"])}
                for d, e in json.load(f).items()
            }
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {}


# Ist das noch dieselbe Datei wie beim Freischalten?
def unveraendert(datei, eintrag):

    daten = lies_datei(os.path.join(SKINS, datei))

    return daten is not None and fingerabdruck(daten) == eintrag["summe"]


# Diese Skins zeigt das Inventar nur, wenn sie freigeschaltet sind
def gesperrte():

    return {d for d, e in gemerkt().items() if unveraendert(d, e)}


# Schon einmal per Code geholt und noch da?
def schon_geholt(quelle):

    for datei, eintrag in gemerkt().items():
        if eintrag["quelle"] == quelle and unveraendert(datei, eintrag):
            return datei

    return None


# Speichern (nie überschreiben) und als gesperrt merken. Gibt die Datei zurück
def speichere(quelle, daten):

    datei = None

    # Liegt genau dieses Bild schon bei den Skins?
    for name in sorted(os.listdir(SKINS)):
        if lies_datei(os.path.join(SKINS, name)) == daten:
            # Selbst gemachte bleiben frei
            if name in skin_namen.eigene_skins():
                return name

            datei = name
            break

    if datei is None:
        datei = quelle

        if skin_namen.pruefe(skin_namen.name_von(quelle))[0] != quelle:
            datei = skin_namen.datei_fuer(skin_namen.freier_name(quelle))

        with open(os.path.join(SKINS, datei), "xb") as f:
            f.write(daten)

    merkliste = gemerkt()
    merkliste[datei] = {"quelle": quelle, "summe": fingerabdruck(daten)}

    with open(GEMERKT_DATEI, "w", encoding="utf-8") as f:
        json.dump(merkliste, f, ensure_ascii=False, indent=2)

    return datei


class Pruefung:

    def __init__(self):

        self.faden = None
        self.ergebnis = None

    @property
    def laeuft(self):

        return self.faden is not None

    def starte(self, code):

        self.ergebnis = None
        self.faden = threading.Thread(
            target=self.arbeite, args=(code,), daemon=True
        )
        self.faden.start()

    # ===== Läuft im eigenen Faden: kein pygame, kein t() =====

    # Ergebnis: (Art, Skin, Bytes). Art: "ok", "falsch", "offline", "skin"
    def arbeite(self, code):

        try:
            self.ergebnis = self.pruefe(code)
        except Exception:
            self.ergebnis = ("skin", None, None)

    def pruefe(self, code):

        liste, online = hole_liste()

        if liste is None:
            return "offline", None, None

        skin = code_liste.suche(code, liste)

        if skin is None:
            return ("falsch" if online else "offline"), None, None

        if not ist_skin_name(skin):
            return "skin", None, None

        # Mitgelieferte und schon geholte brauchen kein Netz
        if os.path.exists(os.path.join(BILDER, skin)) or schon_geholt(skin):
            return "ok", skin, None

        try:
            daten = hole(ROH + "community_skins/" + urllib.parse.quote(skin),
                         MAX_SKIN)
        except urllib.error.HTTPError:
            return "skin", None, None
        except Exception:
            return "offline_skin", None, None

        return "ok", skin, daten

    # ===== Wieder im Spiel =====

    # None, solange nichts da ist; sonst genau einmal das Ergebnis
    def abholen(self):

        if self.faden is None or self.faden.is_alive():
            return None

        self.faden = None

        return self.ergebnis
