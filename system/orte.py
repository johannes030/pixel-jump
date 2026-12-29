# Wo liegt was? "system" gehört zum Spiel, "spielerdaten" dem Spieler.
# Fehlt der Spielerordner, wird er hier neu angelegt.

import os
import sys

# Als .exe liegen Bilder und Schrift im Programm selbst (sys._MEIPASS),
# der Spielerordner liegt dann neben der .exe
EXE = getattr(sys, "frozen", False)

if EXE:
    SYSTEM = os.path.join(sys._MEIPASS, "system")
    SPIELORDNER = os.path.dirname(sys.executable)
else:
    SYSTEM = os.path.dirname(os.path.abspath(__file__))
    SPIELORDNER = os.path.dirname(SYSTEM)

BILDER = os.path.join(SYSTEM, "bilder")
SCHRIFT = os.path.join(SYSTEM, "schrift")
DATEN = os.path.join(SPIELORDNER, "spielerdaten")
# Level des Level-Modus. Nicht in der .exe: die holt sie von GitHub
# (level_nachladen.py) und merkt sie sich hier
EINGEBAUT = os.path.join(
    DATEN if EXE else SYSTEM, "level_online" if EXE else "level"
)
# Private Figuren (nicht auf GitHub) und selbst gemachte Skins
PRIVAT = os.path.join(DATEN, "privat")
SKINS = os.path.join(DATEN, "skins")
# Selbst gebaute Level
LEVEL = os.path.join(DATEN, "level")

for _ordner in (PRIVAT, SKINS, LEVEL):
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
