# Deutsch und Englisch. Im Code stehen die Texte auf Deutsch,
# t() liefert bei englischer Einstellung die Übersetzung.

import json
import os

import variabel as v

from orte import DATEN

ENGLISCH = {
    # 2 Spieler über WLAN
    "Im WLAN spielen": "Play over Wi-Fi",
    "< Zurück": "< Back",
    "Dein Name": "Your name",
    "Eröffnen: du bist P1": "Host: you are P1",
    "Beitreten: du bist P2": "Join: you are P2",
    "Beide im selben WLAN": "Both on the same Wi-Fi",
    "Wer eröffnet, wählt den Modus": "The host picks the mode",
    "Tasten änderst du im 2-Spieler-Menü": "Change keys in the 2 player menu",
    "Tasten ändern": "Change keys",
    "Links": "Left",
    "Rechts": "Right",
    "Ziehen": "Pull",
    "Standard": "Default",
    "Fertig": "Done",
    "Taste drücken": "Press a key",
    "Feld anklicken, dann die neue Taste drücken":
        "Click a box, then press the new key",
    "Diese Taste geht nicht.": "You cannot use that key.",
    "Pfeil links": "Left arrow",
    "Pfeil rechts": "Right arrow",
    "Pfeil runter": "Down arrow",
    "{} / {} laufen, {} springen": "{} / {} move, {} jump",
    "{} / {} laufen\n{} springen": "{} / {} move\n{} jump",
    "Deine Tasten aus\ndem 2-Spieler-Menü": "Your keys from\nthe 2 player menu",
    "Auf festem Boden die Zieh-Taste halten: Seil einholen":
        "Standing? Hold the pull key: reel in the rope",
    "Geister speichern": "Save ghosts",
    "Geister laden": "Load ghosts",
    "{} Geister gespeichert.": "Saved {} ghosts.",
    "{} Geister von {} geladen.": "Loaded {} ghosts from {}.",
    "Du hast noch keinen Level-Geist.": "You have no level ghost yet.",
    "Geist {}: {}": "Ghost {}: {}",
    "Wähle deine Steuerung": "Choose your controls",
    "Laufen:  < {} >": "Move:  < {} >",
    "Springen:  < {} >": "Jump:  < {} >",
    "Weiter": "Next",
    "W/S wählen, A/D ändern, ENTER weiter": "W/S pick, A/D change, ENTER next",
    'Zu zweit an einer Tastatur, Tasten frei wählbar. Am Seil, Wettrennen, Lava-Flucht und Heiße Bombe.':
        'Two players on one keyboard, keys of your choice. On the rope, race, lava escape and hot bomb.',
    "WASD oder Pfeile\nlaufen und springen": "WASD or arrows\nmove and jump",
    "Spiel eröffnen": "Host game",
    "Spiel suchen": "Find game",
    "Suche das Spiel ...": "Looking for the game ...",
    "Warte auf den Gastgeber ...": "Waiting for the host ...",
    "Nochmal ESC: Verlassen": "ESC again: Leave",
    "E: Neustart   ESC: Pause (Gast: verlassen)   T: Ton":
        "E: Restart   ESC: Pause (guest: leave)   T: Sound",
    "Der Anschluss ist belegt. Läuft schon ein Spiel?":
        "The port is busy. Is a game already running?",
    "Diese Adresse gibt es nicht.": "That address is not valid.",
    "Die Suche geht gerade nicht.": "Searching does not work right now.",
    "Der Mitspieler hat das Spiel verlassen.": "The other player left.",
    "Die Verbindung ist abgerissen.": "The connection was lost.",
    "Der Mitspieler ist ins Menü gegangen.":
        "The other player went to the menu.",
    # Pause, Turm-Duell, Live-Rennen, Update
    "Weiter": "Continue",
    "Neustart": "Restart",
    "Zum Menü": "To menu",
    "Ton: an": "Sound: on",
    "Ton: aus": "Sound: off",
    "W/S wählen   ENTER bestätigen   ESC weiter":
        "W/S choose   ENTER confirm   ESC continue",
    "E: Neustart   ESC: Pause   T: Ton": "E: Restart   ESC: Pause   T: Sound",
    "ESC: Rennen verlassen": "ESC: Leave race",
    "Ich": "Me",
    "Dein Bester": "Your best",
    "Beste Läufe mit diesem Code": "Best runs with this code",
    "Zu diesem Code hast du noch keinen Lauf.": "No run with this code yet.",
    "Speichern ging nicht.": "Saving failed.",
    "Diese Datei ist zu groß.": "This file is too big.",
    "Das ist keine gültige Geist-Datei.": "Not a valid ghost file.",
    "Der Geist stammt aus einer anderen Spielversion.":
        "This ghost is from another game version.",
    "Turm-Duell": "Tower duel",
    "Gleicher Code, gleicher Turm. Das Start-Schild startet ihn.":
        "Same code, same tower. The start sign starts it.",
    "Neuer Code": "New code",
    "Code eingeben": "Enter code",
    "Noch kein Lauf mit diesem Code.": "No run with this code yet.",
    "Geist zum Jagen: {} ({} m)": "Ghost to chase: {} ({} m)",
    "Geist verschicken": "Send my ghost",
    "Geist laden": "Load a ghost",
    "Live-Rennen im selben WLAN": "Live race on the same Wi-Fi",
    "Warte auf den Mitspieler. Deine Adresse: {}":
        "Waiting for the other player. Your address: {}",
    "Suche das Rennen ...": "Looking for the race ...",
    "Abbrechen": "Cancel",
    "Adresse des Gastgebers: {}": "Host's address: {}",
    "Rennen eröffnen": "Host a race",
    "Rennen suchen": "Find a race",
    "Adresse eingeben": "Enter address",
    "Gespeichert. Schick die Datei an deine Freunde.":
        "Saved. Send the file to your friends.",
    "Geist geladen. Spring gegen Start!": "Ghost loaded. Jump into Start!",
    "Tippen   ENTER: fertig   ESC: abbrechen":
        "Type   ENTER: done   ESC: cancel",
    "Der Anschluss ist belegt. Läuft schon ein Rennen?":
        "The port is busy. Is a race already running?",
    "Der andere hat eine andere Spielversion.":
        "The other one has a different game version.",
    "{} klettert noch: {} m": "{} is still climbing: {} m",
    "Du bist unten.": "You're out.",
    "GEWONNEN!": "YOU WIN!",
    "Verloren.": "You lose.",
    "Unentschieden!": "Draw!",
    "Du: {} m": "You: {} m",
    "ENTER: nächstes Rennen": "ENTER: next race",
    "Der Gastgeber startet das nächste Rennen.":
        "The host starts the next race.",
    "Verbindung getrennt. ESC: Menü": "Connection lost. ESC: Menu",
    "Nochmal ESC: Rennen verlassen": "ESC again: leave race",
    "Neue Version! Im Menü laden.": "New version! Get it in the menu.",
    "Lade ... {} %": "Loading ... {} %",
    "Neue Version laden": "Get new version",
    "Das Update hat nicht geklappt.": "The update failed.",
    "Bitte das Spiel selbst neu starten.": "Please restart the game yourself.",
    # Tutorial
    'Lauf mit {laufen} zu beiden Sternen.':
        'Walk to both stars with {laufen}.',
    'Spring mit {springen} auf die Plattform mit der Fahne.':
        'Press {springen} to jump onto the platform with the flag.',
    'Klettere die Plattformen hoch bis zur Fahne.':
        'Climb the platforms up to the flag.',
    'Bewegliche Plattformen nehmen dich mit. Fahr mit und spring zur Fahne.':
        'Moving platforms carry you. Ride along and jump to the flag.',
    'Diese Plattform fällt, sobald du landest. Spring sofort weiter zur Fahne!':
        'This platform falls once you land. Jump on to the flag right away!',
    'Stacheln bedeuten sonst Game Over. Spring darüber zur Fahne. Hier darfst du es nochmal versuchen.':
        'Spikes normally mean game over. Jump over them to the flag. Here you can try again.',
    'Oben links stehen Höhe, Punkte und Zeit. Klettere auf 5 m, über die goldene Rekord-Linie.':
        'Height, score and time are top left. Climb to 5 m, past the golden record line.',
    'Höher ist besser. Dein Rekord wird gespeichert und als Linie gezeigt. Statuen markieren Meilensteine.':
        'Higher is better. Your record is saved and shown as a line. Statues mark milestones.',
    'Challenge: Lande auf dem Start, dann läuft die Zeit. Erreiche rechtzeitig das Ziel!':
        'Challenge: land on the start and the clock runs. Reach the goal in time!',
    'Im Spiel tauchen Challenges zufällig auf und geben Bonuspunkte.':
        'In the game, challenges appear at random and give bonus points.',
    'Schneesturm: Eis ist rutschig. Rutsch darüber und spring zur Fahne.':
        'Snowstorm: ice is slippery. Slide across it and jump to the flag.',
    'Wind schiebt dich in der Luft zur Seite. Klettere trotzdem zur Fahne.':
        'Wind pushes you sideways in the air. Climb to the flag anyway.',
    'Ein Ballon kommt! Bleib in seiner Bahn und steig in den Korb.':
        'A balloon is coming! Stay in its path and get into the basket.',
    'Der Ballon trägt dich gratis ein Stück nach oben.':
        'The balloon gives you a free ride up.',
    'Im Startmenü springst du gegen Schilder. Berühre das linke (Start) und das rechte (Beenden).':
        'In the start menu you jump into signs. Touch the left one (Start) and the right one (Quit).',
    'Start beginnt das Spiel, Beenden schließt es. Im Tutorial passiert dabei nichts.':
        'Start begins the game, Quit closes it. In the tutorial nothing happens.',
    'Spring jetzt gegen das Menü-Schild.':
        'Now jump into the Menu sign.',
    'Das Menü hat Reiter. Klicke auf "Level-Modus" (oder mit WASD/Pfeile wählen und ENTER).':
        'The menu has tabs. Click "Level mode" (or pick it with WASD/arrows and ENTER).',
    'Oben die fertigen Level mit Bestzeit, unten deine eigenen. Gewähltes Level: Start-Schild springen. "+ Neues Level" öffnet den Level-Editor, "Datei laden" holt ein Level.':
        'Built-in levels with best times on top, yours below. Play the chosen one with the Start sign. "+ New level" opens the level editor, "Load file" imports a level.',
    'Öffne den Reiter "2 Spieler" (TAB oder Klick).':
        'Open the "2 Players" tab (TAB or click).',
    'Zu zweit an einer Tastatur: A/D und W gegen die Pfeiltasten. Am Seil, Wettrennen, Lava-Flucht und Heiße Bombe.':
        'Two players, one keyboard: A/D and W against the arrow keys. Roped Together, Race, Lava Escape and Hot Bomb.',
    'Öffne den Reiter "Community Level" (TAB oder Klick).':
        'Open the "Community levels" tab (TAB or click).',
    'Level von anderen: anklicken, herunterladen und unter "Spielen" starten.':
        'Levels by others: click to download, then start them from "Play".',
    'Öffne den Reiter "Code" (TAB oder Klick).':
        'Open the "Code" tab (TAB or click).',
    'Hier tippst du Codes ein. Sie schalten zum Beispiel neue Figuren frei.':
        'Type codes here. For example, they unlock new characters.',
    'Schließe das Menü mit ESC.':
        'Close the menu with ESC.',
    'Spring jetzt gegen das Skins-Schild.':
        'Now jump into the Skins sign.',
    'Das Inventar: Wähle eine Figur mit WASD/Pfeile und zieh sie mit ENTER an.':
        'The inventory: pick a character with WASD/arrows and wear it with ENTER.',
    'Angezogen! Nach dem Tutorial trägst du wieder deine alte Figur.':
        'Done! After the tutorial you wear your old character again.',
    'Gehe auf das Plus-Feld und drücke ENTER.':
        'Go to the plus card and press ENTER.',
    'Eigene Skins: "Zeichnen" öffnet den Maler, "Generieren" macht aus einem Foto eine Figur. B bearbeitet einen Skin, X löscht eigene.':
        'Your own skins: "Draw" opens the painter, "Generate" turns a photo into a character. B edits a skin, X deletes your own.',
    'Verlasse das Inventar mit ESC.':
        'Leave the inventory with ESC.',
    'Spring jetzt gegen das Einstellungs-Schild.':
        'Now jump into the Settings sign.',
    'Wähle eine Zeile mit W/S und ändere sie mit A/D.':
        'Pick a row with W/S and change it with A/D.',
    'Ton, Vollbild, Design, Tasten und Sprache. Ganz unten startest du dieses Tutorial erneut. Deine alten Werte kommen gleich zurück.':
        'Sound, fullscreen, theme, keys and language. The bottom row restarts this tutorial. Your old values come back in a moment.',
    'Verlasse die Einstellungen mit ESC.':
        'Leave the settings with ESC.',
    'T schaltet den Ton aus und an. Drücke T zweimal.':
        'T turns the sound off and on. Press T twice.',
    'M schaltet das Vollbild um. Drücke M zweimal.':
        'M toggles fullscreen. Press M twice.',
    'Lauf ein Stück zur Seite und drücke E: Das startet neu.':
        'Walk a little to the side and press E: it restarts.',
    'ESC bringt dich zurück ins Menü. Tippe ESC einmal kurz.':
        'ESC takes you back to the menu. Tap ESC once.',
    'Willkommen bei Pixel Jump! Hier probierst du alles selbst aus. Nichts davon zählt für deinen Rekord.':
        'Welcome to Pixel Jump! Try everything yourself here. None of it counts for your record.',
    'Geschafft, du kennst alles! Viel Spaß beim Springen.':
        'Done, you know it all! Have fun jumping.',
    'Im Tutorial nur anschauen.':
        'Look only in the tutorial.',
    'Kein Problem, gleich nochmal!':
        'No problem, try again!',
    'ESC halten: überspringen':
        'Hold ESC: skip',
    'Schritt {} von {}':
        'Step {} of {}',
    'Super!':
        'Great!',
    'ENTER: weiter':
        'ENTER: continue',
    "ENTER: los geht's":
        "ENTER: let's go",
    'Tutorial starten (ENTER)':
        'Start tutorial (ENTER)',
    # 2-Spieler-Modus
    'Kopfsprung drückt den anderen runter. Items helfen!': 'Stomp to push the other one down. Use items!',
    'Ihr spielt 3 Runden. Wer mehr gewinnt, siegt.': 'You play 3 rounds. Win more to take the match.',
    'Blase berühren befreit. Beide Blase = verloren.': 'Touch the bubble to free it. Two bubbles = lost.',
    'Wer sie beim Knall hat (dann läuft man schneller), verliert.': 'Hold it at the blast and you lose. Carriers run faster.',
    '{} ist in den Stacheln gelandet.': '{} landed in the spikes.',
    '{} ist unten rausgefallen.': '{} fell out at the bottom.',
    'Runde {} von {}': 'Round {} of {}',
    'Unentschieden!': 'Draw!',
    'Die Runde zählt nicht und wird wiederholt.': 'This round does not count and is replayed.',
    'Runde {} wiederholen': 'Replay round {}',
    'Runde an {}!': '{} wins the round!',
    'Noch 1 Runde': '1 round to go',
    'Noch {} Runden': '{} rounds to go',
    'Weiter: Runde {}': 'Next: round {}',
    'Spielstand': 'Score',
    'ENTER: weiter   ESC: Menü': 'ENTER: continue   ESC: Menu',
    'GESAMTSIEGER': 'MATCH WINNER',
    '{} GEWINNT!': '{} WINS!',
    'Letzte Runde: {}': 'Last round: {}',
    'Nochmal spielen': 'Play again',
    'Maus oder WASD/Pfeile + ENTER': 'Mouse or WASD/arrows + ENTER',
    'Spiel vorbei!': 'Game over!',
    'Namen ändern:': 'To rename,',
    'oben anklicken': 'click above',
    'Name tippen   ENTER oder ESC: fertig': 'Type a name   ENTER or ESC: done',
    '2 Spieler': '2 Players',
    'Am Seil': 'Roped Together',
    'Wettrennen': 'Race',
    'Minigames': 'Minigames',
    'Lava-Flucht': 'Lava Escape',
    'Heiße Bombe': 'Hot Bomb',
    'Start': 'Start',
    'A / D laufen, W springen': 'A / D move, W jump',
    'Pfeile laufen und springen': 'Arrows move and jump',
    'gegen': 'versus',
    'oder mit': 'or with',
    'Euer Rekord:': 'Your record:',
    'A / D laufen\nW springen': 'A / D move\nW jump',
    'Pfeile laufen\nPfeil hoch springen': 'Arrows move\nArrow up jump',
    "ENTER: Los geht's   ESC: Menü": "ENTER: Let's go   ESC: Menu",
    'E: Neustart   ESC: Menü   T: Ton': 'E: Restart   ESC: Menu   T: Sound',
    'Höhe: {} m': 'Height: {} m',
    'Rekord: {} m': 'Record: {} m',
    'Höhe: {} m   Rekord: {} m': 'Height: {} m   Record: {} m',
    'Ihr seid mit einem Seil verbunden. Klettert zusammen!': 'You are tied by a rope. Climb together!',
    'Reißt das Seil, habt ihr verloren. Weiß, gelb, rot!': 'If it snaps, you lose. White, yellow, red!',
    'Wer hängt, holt mit links/rechts Schwung.': 'Hanging? Swing with left/right.',
    'Auf festem Boden S / Pfeil runter halten: Seil einholen': 'Standing? Hold S / arrow down: reel in the rope',
    'In die Stacheln gesprungen!': 'Landed in the spikes!',
    'Das Seil ist gerissen!': 'The rope snapped!',
    'Abgestürzt!': 'You fell!',
    'Wer unten rausfällt oder in Stacheln landet, verliert.': 'Fall out below or hit spikes and you lose.',
    '{} friert {} ein!': '{} freezes {}!',
    '{} verdreht {} die Steuerung!': '{} swaps the keys of {}!',
    '{} springt höher!': '{} jumps higher!',
    'EIS': 'ICE',
    'VERTAUSCHT': 'SWAPPED',
    'HOCH': 'HIGH',
    'Beide sind gleichzeitig rausgeflogen.': 'Both fell out at the same time.',
    'Von unten steigt Lava, immer schneller.': 'Lava rises from below, faster and faster.',
    'Wer reinfällt, wird zur Blase.': 'Fall in and you become a bubble.',
    'Beide sind in der Lava gelandet!': 'Both ended up in the lava!',
    'Einer trägt die Bombe. Berühren gibt sie weiter!': 'One carries the bomb. Touch to pass it on!',
    'Die Bombe ist bei {} explodiert!': 'The bomb blew up on {}!',
    "{} im Inventar!": "{} is in your inventory!",
    # Menü, Level und Level-Editor
    "Menü": "Menu",
    "Spielen": "Play",
    "Code": "Code",
    "Endlos-Modus": "Endless mode",
    "Level-Modus": "Level mode",
    "Das Start-Schild startet das Endlosspiel.": "The start sign starts the endless game.",
    "Level": "Levels",
    "Eigene Level": "My levels",
    "Leicht": "Easy",
    "Mittel": "Medium",
    "Schwer": "Hard",
    "Wiese": "Meadow",
    "Baumkronen": "Treetops",
    "Wolkenturm": "Cloud Tower",
    "Steinbruch": "Quarry",
    "Eisgrotte": "Ice Cave",
    "Dornenfeld": "Thorn Field",
    "Uhrwerk": "Clockwork",
    "Morsche Brücken": "Rotten Bridges",
    "Polarnacht": "Polar Night",
    "Gipfelsturm": "Summit Rush",
    "Labyrinth": "Maze",
    "Fahrstuhl": "Elevator",
    "Eisrutsche": "Ice Slide",
    "Domino": "Dominoes",
    "Nadelöhr": "Needle's Eye",
    "Der Köder": "The Bait",
    "Extrem": "Extreme",
    "Noch keine eigenen Level.": "No own levels yet.",
    "Datei laden ...": "Load file ...",
    "+ Neues Level": "+ New level",
    "Level-Datei laden": "Load level file",
    "Dieses Level geht nicht mehr.": "This level no longer works.",
    "TAB Reiter wechseln   ESC zurück": "TAB switch tabs   ESC back",
    "Maus oder WASD/Pfeile + ENTER   TAB Reiter   ESC zurück":
        "Mouse or WASD/arrows + ENTER   TAB tabs   ESC back",
    "Dieses Level kann man nicht löschen.": "This level cannot be deleted.",
    "T: Ton   M: Vollbild": "T: Sound   M: Fullscreen",
    "ESC: schließen": "ESC: close",
    "Neustart": "Restart",
    "ESC: Menü": "ESC: Menu",
    "ESC: zurück zum Editor": "ESC: back to editor",
    "GESCHAFFT!": "YOU MADE IT!",
    "{} (kaputt)": "{} (broken)",
    "Bearbeiten": "Edit",
    "Diese Datei ist kaputt.": "This file is broken.",
    "Dem Level fehlt Start oder Ziel.": "The level has no start or no goal.",
    "Pixel Jump - Level-Editor": "Pixel Jump - Level Editor",
    "Gras": "Grass",
    "Stein": "Stone",
    "Eis": "Ice",
    "Fährt": "Moving",
    "Fällt": "Falling",
    "Stacheln": "Spikes",
    "Ziel": "Goal",
    "Gib dem Level erst einen Namen!": "Give the level a name first!",
    "Diesen Level-Namen gibt es schon!": "That level name already exists!",
    "Gespeichert.": "Saved.",
    "Als neues Level gespeichert, das alte bleibt.": "Saved as a new level, the old one is kept.",
    "Änderungen speichern?": "Save changes?",
    "Speichern": "Save",
    "Verwerfen": "Discard",
    "Abbrechen": "Cancel",
    "{} wirklich löschen?": "Really delete {}?",
    "Löschen": "Delete",
    "Wirklich?": "Sure?",
    "Löschen ging nicht.": "Could not delete.",
    "Da ist schon eine Plattform.": "There is already a platform there.",
    "Testlauf": "Test run",
    "Zum Testen braucht es Start und Ziel.": "Testing needs a start and a goal.",
    "Breite {}": "Width {}",
    "Raster an": "Grid on",
    "Raster aus": "Grid off",
    "Neu": "New",
    "Testen (T)": "Test (T)",
    "Schließen": "Close",
    "Hier Namen eingeben": "Type a name here",
    "nicht gespeichert": "not saved",
    "Noch kein Ziel gesetzt.": "No goal set yet.",
    "Noch kein Start gesetzt.": "No start set yet.",
    "ZIEL NICHT ERREICHBAR!": "GOAL CANNOT BE REACHED!",
    "Ziel erreichbar, aber schwer.": "Goal reachable, but hard.",
    "Ziel erreichbar.": "Goal reachable.",
    "Links: setzen/ziehen  Rechts/X: löschen  Rad/W/S: scrollen  A/D: Breite  Strg+S: speichern  Rot: unerreichbar":
        "Left: place/drag  Right/X: delete  Wheel/W/S: scroll  A/D: width  Ctrl+S: save  Red: unreachable",
    "Level öffnen": "Open level",
    "Noch keine Level gespeichert.": "No levels saved yet.",
    "Seite {}": "Page {}",
    # Online-Level
    "Community Level": "Community levels",
    "Level von anderen: anklicken zum Herunterladen":
        "Levels by others: click to download",
    "Herunterladen": "Download",
    "Schon da": "Downloaded",
    "Neu laden": "Reload",
    "Lade Level ...": "Loading levels ...",
    "Bitte kurz warten.": "Please wait a moment.",
    "Noch keine Community Level vorhanden.": "No community levels yet.",
    "Für diese Level braucht es einmal Internet.":
        "These levels need the internet once.",
    "Keine Verbindung zu GitHub. Bist du online?":
        "Cannot reach GitHub. Are you online?",
    "Zu viele Anfragen an GitHub.\nBitte in {} Minuten nochmal.":
        "Too many requests to GitHub.\nPlease try again in {} minutes.",
    "GitHub meldet einen Fehler ({}).": "GitHub reports an error ({}).",
    "GitHub hat etwas Unlesbares geschickt.":
        "GitHub sent something unreadable.",
    "Nicht alle Level konnten geladen werden.": "Not all levels could be loaded.",
    "{} ist schon da und jetzt ausgewählt.":
        "{} is already there and now selected.",
    "{} heruntergeladen und ausgewählt!": "{} downloaded and selected!",
    "Online-Skins": "Online skins",
    "Figuren von anderen: anklicken zum Herunterladen":
        "Characters by others: click to download",
    "Lade Skins ...": "Loading skins ...",
    "Noch keine Online-Skins vorhanden.": "No online skins yet.",
    "Nicht alle Skins konnten geladen werden.":
        "Not all skins could be loaded.",
    "{} ist schon da. Schau ins Inventar.":
        "You already have {}. Look in the inventory.",
    "{} heruntergeladen. Du findest es im Inventar.":
        "{} downloaded. You find it in the inventory.",
    # Menü, Anzeige und Meldungen im Spiel
    "Drücke E für einen Neustart": "Press E to restart",
    "Hallo, schön dass du da bist!\nSpring gegen Start und los geht's\n"
    "Laufen: {}   Springen: {}":
        "Hi, great to see you!\nJump into Start and off you go\n"
        "Walk: {}   Jump: {}",
    "den Pfeiltasten": "the arrow keys",
    "HOEHE: {} m": "HEIGHT: {} m",
    "PUNKTE: {}": "SCORE: {}",
    "ZEIT: {}": "TIME: {}",
    "Punkte: {}\nHoehe: {} m\nZeit: {}": "Score: {}\nHeight: {} m\nTime: {}",
    "Rekord: {}": "Best: {}",
    "REKORD": "RECORD",
    "BESTZEIT: {}": "BEST TIME: {}",
    "NEUE BESTZEIT!": "NEW BEST TIME!",
    "NEUER REKORD!": "NEW RECORD!",
    "CHALLENGE GESCHAFFT!": "CHALLENGE COMPLETE!",
    "ZEIT ABGELAUFEN": "TIME IS UP",
    "CHALLENGE! AB ZUM ZIEL": "CHALLENGE! GO TO THE GOAL",
    "EIN BALLON!": "A BALLOON!",
    "GRATIS-FAHRT!": "FREE RIDE!",
    "SCHNEESTURM!": "SNOWSTORM!",

    # Entwicklermodus
    "Entwicklermodus an": "Developer mode on",
    "Entwicklermodus aus": "Developer mode off",
    "ENTWICKLERMODUS": "DEVELOPER MODE",
    "Pixel Jump - Entwicklermodus": "Pixel Jump - Developer mode",
    "Suchen:": "Search:",
    "Variable": "Variable",
    "Wert": "Value",
    "Oben eine Variable anklicken": "Click a variable above",
    "Übernehmen (Enter)": "Apply (Enter)",
    "Runde neu starten": "Restart round",
    "Alle Werte zurück": "Reset all values",
    "Manche Werte wirken erst nach einem Neustart der Runde.":
        "Some values only apply after restarting the round.",
    "Das passt nicht zu diesem Wert!": "That does not fit this value!",
    "Geändert: {}": "Changed: {}",

    # Einstellungen
    "EINSTELLUNGEN": "SETTINGS",
    "Musik": "Music",
    "Effekte": "Effects",
    "Ton": "Sound",
    "Vollbild": "Fullscreen",
    "Design": "Theme",
    "Laufen": "Walk",
    "Springen": "Jump",
    "Sprache": "Language",
    "An": "On",
    "Aus": "Off",
    "Hell": "Light",
    "Dunkel": "Dark",
    "Pfeile": "Arrows",
    "Pfeil hoch": "Up arrow",
    "Alles zurücksetzen (ENTER)": "Reset all (ENTER)",
    "WASD/Pfeile wählen und ändern   ESC zurück":
        "WASD/arrows select and change   ESC back",

    # Code-Fenster
    "CODE EINGEBEN": "ENTER CODE",
    "ENTER bestätigen   ESC zurück": "ENTER confirm   ESC back",
    "Unbekannter Code": "Unknown code",
    "Neu: Höhe": "New: height",
    "Neu: Zeit": "New: time",
    "Höhen-Turm: Wer kommt am höchsten? Start-Schild startet.":
        "Height tower: who climbs highest? Jump into Start.",
    "Zeit-Turm: Wer ist zuerst auf {} m? Start-Schild startet.":
        "Time tower: who reaches {} m first? Jump into Start.",
    "ZIEL: {} m": "GOAL: {} m",
    "GESCHAFFT!": "DONE!",
    "Schlag meine {} bei Pixel Jump! Code: {}":
        "Beat my {} in Pixel Jump! Code: {}",
    "Turm-Duell bei Pixel Jump! Code: {}":
        "Tower duel in Pixel Jump! Code: {}",
    "Kopiert. Füge es in den Chat ein.": "Copied. Paste it into the chat.",

    "{} klettert noch: {}": "{} is still climbing: {}",
    "Du: {}": "You: {}",
    "Turnier: Runde {} von {}   Stand {} : {}":
        "Tournament: round {} of {}   score {} : {}",
    "TURNIER GEWONNEN!": "TOURNAMENT WON!",
    "Turnier verloren.": "Tournament lost.",
    "Turnier unentschieden.": "Tournament drawn.",
    "ENTER: neues Turnier": "ENTER: new tournament",
    "ENTER: nächste Runde": "ENTER: next round",
    "Code erstellen": "Create code",
    "Code teilen": "Share code",
    "Code kopiert. Schick ihn deinen Freunden.": "Code copied. Send it to your friends.",
    "Kopieren ging nicht. Schreib den Code ab.": "Copying failed. Write the code down.",
    "Turm gewählt! Spring gegen Start.": "Tower selected! Jump into Start.",
    "Prüfe Code ...": "Checking code ...",
    "Keine Verbindung: Code nicht prüfbar.":
        "No connection: cannot check the code.",
    "Keine Verbindung: Skin nicht geladen.":
        "No connection: skin not downloaded.",
    "Der Skin zum Code ging nicht.": "The skin for this code did not work.",
    "Weihnachtsmann im Inventar!": "Santa is in your inventory!",
    "Alles zurückgesetzt": "Everything was reset",

    # Inventar und Karten
    "INVENTAR": "INVENTORY",
    "AKTIV": "ACTIVE",
    "WASD/Pfeile wählen  ENTER anziehen  B bearbeiten  X löschen  ESC zurück":
        "WASD/arrows select  ENTER wear  B edit  X delete  ESC back",
    "Diesen Skin kann man nicht löschen.":
        "This skin cannot be deleted.",
    "Nochmal X: wirklich löschen?": "Press X again: really delete?",
    "Skin gelöscht.": "Skin deleted.",
    "Kopie: Original bleibt. Speichern!":
        "Copy: original stays. Save!",
    "A/D wählen   ENTER öffnen   ESC zurück":
        "A/D select   ENTER open   ESC back",
    "NEUER SKIN": "NEW SKIN",
    "Neuer Skin": "New skin",
    "Zeichnen": "Draw",
    "Generieren": "Generate",
    "Pixel für Pixel": "Pixel by pixel",
    "Aus einem Foto": "From a photo",
    "Zeichnen oder Foto": "Draw or photo",
    "Das Fenster ist offen.": "The window is open.",
    "Schließ es, um zum Spiel zurückzukommen.":
        "Close it to get back to the game.",
    "Start ging nicht: {}": "Could not start: {}",
    "Das Programm ist mit einem Fehler beendet.":
        "The program stopped with an error.",
    "Der Springer": "The Jumper",
    "Weihnachtsmann": "Santa",
    "Einer geht noch!": "One more!",
    "Ho ho hoch hinaus!": "Ho ho, sky high!",
    "Selbst gemacht!": "Homemade!",

    # Skin-Maler
    "Pixel Jump - Skin-Maler": "Pixel Jump - Skin Painter",
    "Viel Spass beim Malen!": "Have fun painting!",
    "Pinsel": "Brush",
    "Radierer": "Eraser",
    "Pipette": "Picker",
    "Zurück": "Undo",
    "Vor": "Redo",
    "Öffnen": "Open",
    "Skin speichern": "Save skin",
    "Damit malen": "Use color",
    "Behalten": "Keep",
    "Erst zwei Farben mischen!": "Mix two colors first!",
    "Mischfarbe {} genommen.": "Using mixed color {}.",
    "Palette konnte nicht gespeichert werden!": "Could not save palette!",
    "Farbe {}": "Color {}",
    "\"{}\" gemerkt.": "\"{}\" saved.",
    "\"{}\" gelöscht.": "\"{}\" deleted.",
    "Farbe {} übernommen.": "Picked color {}.",
    "Leeres Bild wird nicht gespeichert!": "Empty picture is not saved!",
    "Speichern fehlgeschlagen!": "Saving failed!",
    "Gespeichert: {}": "Saved: {}",
    "Noch keine eigenen Skins gespeichert.": "No own skins saved yet.",
    "{} geöffnet.": "{} opened.",
    "Nicht gespeichert! Nochmal schließen = weg.":
        "Not saved! Close again to discard.",
    "Ungültiger Hex-Code!": "Invalid hex code!",
    "FARBEN MISCHEN": "MIX COLORS",
    "Klick jetzt oben auf eine Farbe! (Feld {})":
        "Now click a color above! (box {})",
    "Start: Klick auf ein Feld mit ?": "Start: click a box with ?",
    "Regler schieben, dann 'Damit malen'": "Move slider, then 'Use color'",
    "Farbe 1": "Color 1",
    "Farbe 2": "Color 2",
    "Ergebnis": "Result",
    "{}% Farbe 1 + {}% Farbe 2": "{}% color 1 + {}% color 2",
    "Name der Farbe": "Color name",
    "Welchen Skin öffnen?  (ENTER: öffnen   ESC: zurück)":
        "Open which skin?  (ENTER: open   ESC: back)",
    "Hex-Code": "Hex code",
    "MEINE PALETTE": "MY PALETTE",
    "Rechtsklick löscht": "Right-click deletes",
    "Skin-Name": "Skin name",
    "Rad: Zoom   Mitte ziehen: schieben   Rechts: Pipette   ESC: schließen":
        "Wheel: zoom   Middle drag: move   Right: picker   ESC: close",
    "Gib dem Skin erst einen Namen!": "Give the skin a name first!",
    "Den Namen gibt es schon!": "That name already exists!",

    # Skin-Generator
    "Es fehlt ein Paket: {}\n\nBitte installieren mit:\n":
        "A package is missing: {}\n\nPlease install with:\n",
    "Das ist kein lesbares Bild. Bitte JPG, PNG, BMP oder WEBP.":
        "This is not a readable image. Please use JPG, PNG, BMP or WEBP.",
    "Das heruntergeladene Modell ist fehlerhaft.":
        "The downloaded model is broken.",
    "Keine Person auf dem Foto erkannt.": "No person found in the photo.",
    "Kein Gesicht erkannt. Bitte ein Foto nehmen, auf dem man "
    "das Gesicht gut sieht.":
        "No face found. Please use a photo that shows the face clearly.",
    "Mehrere Gesichter: bitte nur eine Person aufs Foto":
        "Several faces: please only one person in the photo",
    "Kopfbedeckung statt Haare übernommen": "Used headwear instead of hair",
    "Kaum Haare gefunden": "Hardly any hair found",
    "Oberteil nicht sichtbar: Grau genommen": "Top not visible: using gray",
    "Hose nicht sichtbar: Dunkelblau genommen":
        "Pants not visible: using dark blue",
    "Schuhe nicht sichtbar: Schwarz genommen":
        "Shoes not visible: using black",
    "Foto wählen": "Choose photo",
    "Bilder": "Images",
    "Alle Dateien": "All files",
    "Pixel Jump - Foto zu Skin": "Pixel Jump - Photo to Skin",
    "Wähle ein Foto, am besten von vorne und mit ganzem Körper.":
        "Choose a photo, ideally from the front and full body.",
    "Dein Foto": "Your photo",
    "Deine Figur": "Your character",
    "Foto wählen (F)": "Choose photo (F)",
    "Name für den Skin": "Name for the skin",
    "Speichern (Enter)": "Save (Enter)",
    "Erkenne Person ...": "Finding person ...",
    "Fertig! Gib dem Skin unten einen Namen.":
        "Done! Name your skin below.",
    "Fehler: {}": "Error: {}",
    "Speichern ging nicht: {}": "Saving failed: {}"
}


def t(text):

    if v.sprache == "en":
        return ENGLISCH.get(text, text)

    return text


# Für Maler und Generator: die Sprache aus den Spiel-Einstellungen lesen
def aus_datei():

    try:
        with open(os.path.join(DATEN, "einstellungen.json"),
                  encoding="utf-8") as datei:
            sprache = json.load(datei).get("sprache")

    except (OSError, ValueError, AttributeError):
        return

    if sprache in ("de", "en"):
        v.sprache = sprache
