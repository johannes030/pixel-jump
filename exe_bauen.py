# Baut dist/PixelJump.exe.  Start: py -3.13 exe_bauen.py
# Nur "system" kommt hinein, nichts aus "spielerdaten".

import PyInstaller.__main__

PyInstaller.__main__.run([
    "main.py",
    "--name", "PixelJump",
    "--onefile",
    "--windowed",
    "--noconfirm",
    "--paths", "system",
    "--add-data", "system/bilder;system/bilder",
    "--add-data", "system/schrift;system/schrift",
    "--add-data", "system/level;system/level",
    "--hidden-import", "skin_painter",
    "--hidden-import", "skin_generator",
    "--hidden-import", "level_editor",
    "--collect-all", "ai_edge_litert",
])
