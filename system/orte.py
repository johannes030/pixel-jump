# Wo liegt was? "system" gehört zum Spiel, "spielerdaten" dem Spieler.
# Fehlt der Spielerordner, wird er hier neu angelegt.

import os

SYSTEM = os.path.dirname(os.path.abspath(__file__))
BILDER = os.path.join(SYSTEM, "bilder")
SCHRIFT = os.path.join(SYSTEM, "schrift")
DATEN = os.path.join(os.path.dirname(SYSTEM), "spielerdaten")
# Private Figuren (nicht auf GitHub) und selbst gemachte Skins
PRIVAT = os.path.join(DATEN, "privat")
SKINS = os.path.join(DATEN, "skins")

for _ordner in (PRIVAT, SKINS):
    os.makedirs(_ordner, exist_ok=True)


# Voller Pfad zu einer Datei, passend zu ihrer Art
def finde(datei):

    if datei.endswith(".json"):
        return os.path.join(DATEN, datei)

    if datei.endswith(".ttf"):
        return os.path.join(SCHRIFT, datei)

    for ordner in (BILDER, PRIVAT, SKINS):
        voll = os.path.join(ordner, datei)

        if os.path.exists(voll):
            return voll

    return os.path.join(BILDER, datei)
