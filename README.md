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
| `ESC` / `P` | Pause in einer laufenden Runde (auch von selbst, wenn das Fenster nicht mehr vorne ist) |
| `ESC` | sonst: eine Ebene zurück |

In allen Menüs: mit `WASD` oder den Pfeiltasten wählen, `ENTER` oder `Leertaste` bestätigen,
`X` oder `Entf` löschen (Inventar, eigene Level, Level-Editor). `T` und `M` gehen überall im Spiel,
nur nicht beim Tippen eines Codes oder Namens.

Das Hauptmenü ist selbst spielbar: Spring gegen ein Schild, um es auszulösen.

| Schild | Wirkung |
|---|---|
| Start | los geht's (Endlos-Modus oder das gewählte Level) |
| Menü | Reiter „Spielen“, „2 Spieler“, „Community Level“, „Code“ und „Online-Skins“ |
| Rucksack | Inventar mit deinen Figuren |
| Zahnrad | Einstellungen |
| X | Spiel beenden |

Beim ersten Start führt ein Tutorial durch das ganze Spiel. ESC gedrückt halten überspringt es; in den Einstellungen (letzte Zeile) startet man es erneut.

## Was drin ist

**Endlos-Modus**
- Plattformen aus Gras, Stein und Eis, dazu fahrende, fallende und Stachel-Plattformen
- Je höher, desto schwerer
- Zeit-Challenges, Meilensteine und eine Linie bei deinem Rekord
- Windböen, Schneezonen und ein Heißluftballon, der dich nach oben tragen kann
- Der Himmel wird mit der Höhe dunkler

**Level-Modus**
- 16 Level mit verzweigten Wegen, von leicht bis extrem (die `.exe` lädt sie
  beim ersten Öffnen aus dem Internet, danach gehen sie auch offline)
- Bestzeit für jedes Level, und ein Geist zeigt deinen schnellsten Lauf
- Level-Editor: mit der Maus eigene Level bauen und wieder löschen
- Level als Datei laden und teilen
- Community Level und Skins direkt im Spiel herunterladen

![Level-Auswahl](docs/level.png)

**Turm-Duell** (Menü, Reiter „Spielen“)
- Aus einem Code wird immer derselbe Turm: Code erstellen, teilen, der Freund gibt ihn ein
- Höhen-Turm (`TURM1234`): Wer kommt am höchsten? Zeit-Turm (`ZEIT1234`): Wer ist zuerst
  auf 100 m?
- Rangliste je Code mit dem besten Lauf jedes Spielers, deinen Namen wählst du selbst
- Ein Geist zeigt deinen besten Lauf
- Geist als Datei verschicken und gegen die Geister mehrerer Freunde klettern
- **Live-Rennen:** zwei PCs im selben WLAN, drei Runden sind ein Turnier. Einer klickt
  „Rennen eröffnen“, der andere „Rennen suchen“. Fragt Windows beim ersten Mal nach
  der Firewall, „Zugriff zulassen“ für private Netzwerke wählen

**Updates:** Die `.exe` meldet neue Versionen und lädt sie im Menü mit einem Klick.

**2 Spieler** (an einer Tastatur)

| Modus | Darum geht es |
|---|---|
| Am Seil | Zusammen klettern, ohne dass das Seil reißt |
| Wettrennen | Wer unten rausfällt, verliert. Mit Items und Kopfsprung, 3 Runden |
| Lava-Flucht | Zusammen vor der Lava fliehen und den anderen aus der Blase befreien |
| Heiße Bombe | Die Bombe durch Berühren weitergeben, 3 Runden |

- Im Reiter „2 Spieler“ aufs Namensfeld klicken und den eigenen Namen tippen (bis 10 Zeichen)
- Wettrennen und Heiße Bombe gehen immer über 3 Runden. Unentschieden zählt nicht und wird
  wiederholt, so gibt es immer einen Gesamtsieger
- Am Ende: „Nochmal spielen“ oder „Menü“ (Maus, oder `A`/`D` bzw. Pfeile und `ENTER`)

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
- Geheime Codes schalten Extras frei, auch neue Codes aus dem Internet (Reiter „Code“).
  Ein Skin mit Code erscheint nicht unter „Online-Skins“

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
