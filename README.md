# Pixel Jump

Ein vertikaler Plattformer im Pixel-Stil: Spring so hoch du kannst, spiele 16 Level
oder baue deine eigenen. Geschrieben in Python mit pygame.

*A pixel-art vertical platformer with an endless mode, 16 levels and a level editor.
The game is in English by default; German can be selected in the settings.*

![Startbildschirm](docs/start.png)

## Spielen

**[PixelJump.exe herunterladen](https://github.com/johannes030/pixel-jump/releases/latest/download/PixelJump.exe)** (Windows)

Herunterladen, starten, fertig. Python wird dafür nicht gebraucht.

> Die Datei ist nicht signiert, deshalb kann Windows beim ersten Start warnen.
> Dann auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken.

Neben der `.exe` legt das Spiel den Ordner `spielerdaten` an. Dort liegen Rekord,
Einstellungen, eigene Skins und eigene Level. Wer die `.exe` verschiebt, nimmt
diesen Ordner mit.

## Steuerung

| Taste | Wirkung |
|---|---|
| `A` / `D` | laufen (in den Einstellungen auf Pfeiltasten änderbar) |
| `Leertaste` | springen (auch auf `W` oder Pfeil hoch änderbar) |
| `E` | neu starten |
| `T` | Ton an / aus |
| `M` | Vollbild an / aus (auch in den Einstellungen) |
| `ESC` | im Level zurück ins Hauptmenü |

Das Hauptmenü ist selbst spielbar: Spring gegen ein Schild, um es auszulösen.

| Schild | Wirkung |
|---|---|
| Start | los geht's (Endlos-Modus oder das gewählte Level) |
| Menü | Reiter „Spielen“, „2 Spieler“, „Online-Level“ und „Code“ |
| Rucksack | Inventar mit deinen Figuren |
| Zahnrad | Einstellungen |
| X | Spiel beenden |

## Was drin ist

**Endlos-Modus**
- Plattformen aus Gras, Stein und Eis, dazu fahrende, fallende und Stachel-Plattformen
- Je höher, desto schwerer
- Zeit-Challenges, Meilensteine und eine Linie bei deinem Rekord
- Windböen, Schneezonen und ein Heißluftballon, der dich nach oben tragen kann
- Der Himmel wird mit der Höhe dunkler

**Level-Modus**
- 16 Level mit verzweigten Wegen, von leicht bis extrem
- Level-Editor: mit der Maus eigene Level bauen und wieder löschen
- Level als Datei laden und teilen
- Online-Level direkt im Spiel herunterladen

![Level-Auswahl](docs/level.png)

**2 Spieler** (an einer Tastatur)

| Modus | Darum geht es |
|---|---|
| Am Seil | Zusammen klettern, ohne dass das Seil reißt |
| Wettrennen | Wer unten rausfällt, verliert. Mit Items und Kopfsprung, Best of 3 |
| Lava-Flucht | Zusammen vor der Lava fliehen und den anderen aus der Blase befreien |
| Heiße Bombe | Die Bombe durch Berühren weitergeben, Best of 3 |

| Wirkung | Spieler 1 | Spieler 2 |
|---|---|---|
| laufen | `A` / `D` | Pfeil links / rechts |
| springen | `W` | Pfeil hoch |
| Seil einholen | `S` | Pfeil runter |

**Figuren**
- Inventar mit verschiedenen Skins, die Statue im Spiel trägt immer deinen Skin
- Eigene Skins malen oder aus einem Foto erzeugen (Plus-Feld im Inventar). Für die
  Foto-Funktion lädt das Spiel beim ersten Mal ein Erkennungs-Modell von Google herunter.
- Im Inventar: `B` bearbeitet einen Skin (mitgelieferte werden als Kopie gespeichert),
  zweimal `X` löscht einen selbst gemachten
- Geheime Codes schalten Extras frei

## Aus dem Quellcode starten

Gebraucht wird Python 3.13.

```powershell
py -3.13 -m pip install pygame==2.6.1
py -3.13 main.py
```

Für Skins aus Fotos zusätzlich:

```powershell
py -3.13 -m pip install numpy ai-edge-litert
```

`.exe` selbst bauen (Ergebnis in `dist/`):

```powershell
py -3.13 -m pip install pyinstaller numpy ai-edge-litert
py -3.13 exe_bauen.py
```

## Aufbau

| Pfad | Inhalt |
|---|---|
| `main.py` | startet das Spiel |
| `system/` | Code, Bilder, Schrift und die eingebauten Level |
| `community_level/` | Level für den Online-Reiter |
| `spielerdaten/` | wird beim Start angelegt und nicht hochgeladen |

## Eigenes Level einreichen

Wie dein Level in die Online-Liste kommt, steht in
[community_level/README.md](community_level/README.md).
