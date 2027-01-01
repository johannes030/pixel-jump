# Pixel Jump

Ein vertikaler Plattformer im Pixel-Stil für Windows: Spring so hoch du kannst, tritt gegen
Freunde an, spiele 16 Level oder baue deine eigenen. Geschrieben in Python mit pygame.

*A pixel-art vertical platformer with an endless mode, tower duels with friends, 16 levels,
two-player modes and a level editor. The game is in English by default; German can be
selected in the settings.*

![Startbildschirm](docs/start.png)

## Im Browser spielen (PC und Handy)

**[johannes030.github.io/pixel-jump](https://johannes030.github.io/pixel-jump/)**

Ohne Herunterladen, auch auf dem Handy: links den Finger zur Seite ziehen zum Laufen, rechts
tippen zum Springen. Zu zweit können Handys als Controller dienen.

Nur in der Browser-Version gibt es:

| Neu | Darum geht es |
|---|---|
| Bröckelboden | Die Steine bröckeln unter den Füßen, dazu Federn, Meteore und Lava |
| König der Plattform | Allein auf dem Gold stehen. Mit Boxhandschuh, Eis und verdrehter Steuerung |
| Schalter und Tor | Zusammen durch einen Zufallsturm: Knöpfe, Hebel, Sackgassen, getrennte Wege |
| Schatten-Parkour | Weg merken, dann werden die Plattformen unsichtbar |
| Emotes | `B` am PC, ein kleiner Knopf am Handy. Fünf wählt man im Inventar aus |
| „So geht’s“ | Beim ersten Spielen erklärt jeder Modus sich mit Bildern |

## Herunterladen und spielen (Windows)

**[PixelJump.exe herunterladen](https://github.com/johannes030/pixel-jump/releases/latest/download/PixelJump.exe)**

Herunterladen, starten, fertig. Python wird dafür nicht gebraucht.

> Die Datei ist nicht signiert, deshalb kann Windows beim ersten Start warnen.
> Dann auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken.

- **Updates:** Gibt es eine neue Version, meldet sich das Spiel. Im Menü auf „Neue Version
  laden“ klicken, den Rest macht es selbst.
- **Deine Daten:** Neben der `.exe` legt das Spiel den Ordner `spielerdaten` an (Rekord,
  Einstellungen, eigene Skins und Level). Wer die `.exe` verschiebt, nimmt ihn mit.

Beim ersten Start führt ein Tutorial durch das Spiel. ESC gedrückt halten überspringt es;
in den Einstellungen (letzte Zeile) startet man es erneut.

## Das Hauptmenü

Es ist selbst spielbar: Spring gegen ein Schild, um es auszulösen.

| Schild | Wirkung |
|---|---|
| Start | los geht's (Endlos, das gewählte Level oder Turm-Duell) |
| Menü | „Spielen“, „2 Spieler“, „Community Level“, „Code“ und „Online-Skins“ |
| Rucksack | Inventar mit deinen Figuren |
| Zahnrad | Einstellungen |
| X | Spiel beenden |

## Steuerung

| Taste | Wirkung |
|---|---|
| `A` / `D` | laufen (in den Einstellungen auf Pfeiltasten änderbar) |
| `Leertaste` | springen (auch auf `W` oder Pfeil hoch änderbar) |
| `E` | neu starten |
| `ESC` / `P` | Pause in einer laufenden Runde |
| `ESC` | sonst: eine Ebene zurück |
| `T` | Ton an / aus |
| `M` | Vollbild an / aus |

In Menüs wählt man mit `WASD` oder den Pfeiltasten, bestätigt mit `ENTER` oder `Leertaste`
und löscht mit `X` oder `Entf`.

## Spielarten

### Endlos

- Plattformen aus Gras, Stein und Eis, dazu fahrende, fallende und Stachel-Plattformen
- Je höher, desto schwerer, und der Himmel wird dunkler
- Zeit-Challenges, Meilensteine und eine Linie bei deinem Rekord
- Windböen, Schneezonen und ein Heißluftballon, der dich nach oben tragen kann

### Turm-Duell

Aus einem Code wird immer derselbe Turm. So spielen alle unter gleichen Bedingungen.

1. Im Menü unter „Spielen“ auf „Turm-Duell“ klicken
2. Deinen Namen eintragen (Knopf „Name“)
3. „Neu: Höhe“ (wer kommt am höchsten?) oder „Neu: Zeit“ (wer ist zuerst auf 100 m?)
4. „Code teilen“ und an Freunde schicken. Sie tippen ihn bei „Code eingeben“ ein
5. Gegen das Start-Schild springen und klettern

Die Rangliste zeigt von jedem Spieler den besten Lauf. Weil das Spiel ohne Server auskommt,
kommen die Läufe deiner Freunde als **Geist-Datei** zu dir: Sie klicken „Geist verschicken“,
du „Geist laden“. Dann kletterst du neben ihren Geistern und sie stehen in deiner Rangliste.
Mit dem Haken hinter einem Namen schaltest du diesen Geist ein oder aus, auch deinen eigenen.

### Live-Rennen

Zwei PCs im selben WLAN spielen denselben Turm gleichzeitig. Drei Runden sind ein Turnier.
Einer klickt „Rennen eröffnen“, der andere „Rennen suchen“ (findet er nichts: „Adresse
eingeben“). Fragt Windows nach der Firewall, „Zugriff zulassen“ für private Netzwerke wählen.

### Level

- 16 Level mit verzweigten Wegen, von leicht bis extrem (die `.exe` lädt sie beim ersten
  Öffnen aus dem Internet, danach gehen sie auch offline)
- Bestzeit für jedes Level, und ein Geist zeigt deinen schnellsten Lauf
- Level-Editor: mit der Maus eigene Level bauen, als Datei speichern und teilen
- Community Level direkt im Spiel herunterladen

![Level-Auswahl](docs/level.png)

### 2 Spieler an einer Tastatur

| Modus | Darum geht es |
|---|---|
| Am Seil | Zusammen klettern, ohne dass das Seil reißt |
| Wettrennen | Wer unten rausfällt, verliert. Mit Items und Kopfsprung |
| Lava-Flucht | Zusammen vor der Lava fliehen und den anderen aus der Blase befreien |
| Heiße Bombe | Die Bombe durch Berühren weitergeben |

| Wirkung | Spieler 1 | Spieler 2 |
|---|---|---|
| laufen | `A` / `D` | Pfeil links / rechts |
| springen | `W` | Pfeil hoch |
| Seil einholen | `S` | Pfeil runter |

Die Namen tippt man direkt im Reiter „2 Spieler“ ein. Wettrennen und Heiße Bombe gehen
über 3 Runden, ein Unentschieden wird wiederholt.

### 2 Spieler im WLAN

Alle vier Modi gehen auch mit zwei PCs im selben WLAN.

1. Auf beiden PCs im Reiter „2 Spieler“ auf „Im WLAN spielen“ und den eigenen Namen eintragen
2. Einer wählt den Modus und klickt „Spiel eröffnen“ (Spieler 1)
3. Der andere klickt „Spiel suchen“ (Spieler 2). Findet er nichts: „Adresse eingeben“ und die
   Adresse abtippen, die beim ersten PC steht

Beide steuern mit `WASD` oder den Pfeiltasten. Die Partie läuft auf dem PC, der sie eröffnet
hat, der andere sieht dessen Bild (in dessen Sprache). Dort pausiert `ESC` für beide, beim
zweiten PC verlässt zweimal `ESC` die Partie. Fragt Windows nach der Firewall, „Zugriff
zulassen“ für private Netzwerke wählen. Nur in einem Netz spielen, dem du vertraust: Die
Verbindung ist nicht verschlüsselt.

## Figuren

- Verschiedene Skins im Inventar, die Statue im Spiel trägt immer deinen
- Eigene Skins malen oder aus einem Foto erzeugen (Plus-Feld). Für die Foto-Funktion lädt
  das Spiel beim ersten Mal ein Erkennungs-Modell von Google herunter
- `B` bearbeitet einen Skin (mitgelieferte werden als Kopie gespeichert), zweimal `X`
  löscht einen selbst gemachten
- Weitere Skins unter „Online-Skins“
- Geheime Codes (Reiter „Code“) schalten Extras frei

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
| `community_level/` | Level für den Reiter „Community Level“ |
| `community_skins/` | Figuren für den Reiter „Online-Skins“ |
| `community_codes/` | Freischalt-Codes (nur als Prüfsumme) |
| `spielerdaten/` | wird beim Start angelegt und nicht hochgeladen |

## Eigenes Level einreichen

Wie dein Level in die Online-Liste kommt, steht in
[community_level/README.md](community_level/README.md).
