# Pixel Jump: Hiermit wird das Spiel gestartet.
# Der Code liegt in "system", alles Persönliche in "spielerdaten".

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "system"))

# Die .exe startet so auch Maler und Generator
if sys.argv[1:2] == ["--werkzeug"]:
    import runpy

    name = sys.argv[2]
    sys.argv = [name] + sys.argv[3:]
    runpy.run_module(name, run_name="__main__")

else:
    import spiel
