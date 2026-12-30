# Baut dist/PixelJump.exe.  Start: py -3.13 exe_bauen.py
# Nur "system" kommt hinein, nichts aus "spielerdaten". Die Level aus
# system/level fehlen mit Absicht: die .exe lädt sie von GitHub.

import os
import time

import PyInstaller.__main__

# Wann gebaut wurde: daran erkennt die .exe neuere Releases (update.py)
os.makedirs("build", exist_ok=True)

with open(os.path.join("build", "stand.txt"), "w") as f:
    f.write(str(time.time()))

PyInstaller.__main__.run([
    "main.py",
    "--name", "PixelJump",
    "--onefile",
    "--windowed",
    "--noconfirm",
    "--paths", "system",
    "--add-data", "system/bilder;system/bilder",
    "--add-data", "system/schrift;system/schrift",
    "--add-data", "build/stand.txt;.",
    "--hidden-import", "skin_painter",
    "--hidden-import", "skin_generator",
    "--hidden-import", "level_editor",
    "--collect-all", "ai_edge_litert",
])
