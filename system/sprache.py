# Deutsch und Englisch. Im Code stehen die Texte auf Deutsch,
# t() liefert bei englischer Einstellung die Übersetzung.

import json
import os

import variabel as v

from orte import DATEN

ENGLISCH = {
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
    "Noch keine eigenen Level.": "No own levels yet.",
    "Datei laden ...": "Load file ...",
    "+ Neues Level": "+ New level",
    "Level-Datei laden": "Load level file",
    "Dieses Level geht nicht mehr.": "This level no longer works.",
    "TAB Reiter wechseln   ESC zurück": "TAB switch tabs   ESC back",
    "Maus oder W/S + ENTER   TAB Reiter   ESC zurück": "Mouse or W/S + ENTER   TAB tabs   ESC back",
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
    "Links: setzen/ziehen  Rechts: löschen  Rad: scrollen  Rot: unerreichbar": "Left: place/drag  Right: delete  Wheel: scroll  Red: unreachable",
    "Level öffnen": "Open level",
    "Noch keine Level gespeichert.": "No levels saved yet.",
    "Seite {}": "Page {}",
    # Online-Level
    "Online-Level": "Online levels",
    "Level von anderen: anklicken zum Herunterladen":
        "Levels by others: click to download",
    "Herunterladen": "Download",
    "Schon da": "Downloaded",
    "Neu laden": "Reload",
    "Lade Level ...": "Loading levels ...",
    "Bitte kurz warten.": "Please wait a moment.",
    "Noch keine Online-Level vorhanden.": "No online levels yet.",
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
    # Menü, Anzeige und Meldungen im Spiel
    "Drücke E für einen Neustart": "Press E to restart",
    "Du bist im Menü\nMit {} springst du\nMit {} läufst du":
        "You are in the menu\nJump with {}\nWalk with {}",
    "den Pfeiltasten": "the arrow keys",
    "HOEHE: {} m": "HEIGHT: {} m",
    "PUNKTE: {}": "SCORE: {}",
    "ZEIT: {}": "TIME: {}",
    "Punkte: {}\nHoehe: {} m\nZeit: {}": "Score: {}\nHeight: {} m\nTime: {}",
    "Rekord: {}": "Best: {}",
    "REKORD": "RECORD",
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
    "W/S wählen   A/D ändern   ESC zurück":
        "W/S select   A/D change   ESC back",

    # Code-Fenster
    "CODE EINGEBEN": "ENTER CODE",
    "ENTER bestätigen   ESC zurück": "ENTER confirm   ESC back",
    "Unbekannter Code": "Unknown code",
    "Weihnachtsmann im Inventar!": "Santa is in your inventory!",
    "Alles zurückgesetzt": "Everything was reset",

    # Inventar und Karten
    "INVENTAR": "INVENTORY",
    "AKTIV": "ACTIVE",
    "A/D wählen   ENTER anziehen   ESC zurück":
        "A/D select   ENTER wear   ESC back",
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
    "Welchen Skin öffnen?  (ESC = zurück)": "Open which skin?  (ESC = back)",
    "Hex-Code": "Hex code",
    "MEINE PALETTE": "MY PALETTE",
    "Rechtsklick löscht": "Right-click deletes",
    "Skin-Name": "Skin name",
    "Rad: Zoom   Mitte ziehen: schieben   Rechts: Pipette":
        "Wheel: zoom   Middle drag: move   Right: picker",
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
