# Pixel Jump: Startpunkt des Spiels.
# Hier laufen Fenster, Spielschleife, Ereignisse und Zeichnen zusammen.

import os
import random

import pygame
import variabel as v
import helfer
import pause
import plattform
import spielerdaten
import vollbild

from anzeige import Anzeige
from ballon import Ballon
from effekte import Effekte
from einstellungen import Einstellungen
from entwickler import EntwicklerFenster
from himmel import Himmel
from inventar import Inventar, finde_skins
from level_spiel import LevelLauf
from menue_grafik import umriss_text
from rennen import Rennen
from sprache import t
from schild import Schild
from spielmenue import SpielMenue
from turm import TurmLauf
from tutorial import Tutorial
from update import Update
from wetter import Wetter
from zweispieler import ZweiSpiel
from zweispieler_netz import GastSpiel, HostSpiel, partie

# Kleiner Puffer, damit Töne ohne Verzögerung kommen
pygame.mixer.pre_init(22050, -16, 1, 512)
pygame.init() 

# ===== Fenster =====

# Fenster in der Größe aus variabel.py öffnen
screen = pygame.display.set_mode(
    (v.breite, v.hoehe), pygame.SCALED
)

pygame.display.set_caption("Pixel Jump")

# Die Uhr begrenzt das Spiel auf 60 Bilder pro Sekunde
clock = pygame.time.Clock()

# ===== Schriftarten =====

font_menu = pygame.font.Font(
    helfer.pfad(v.schrift_ebene1), v.groesse_ebene1
)

font_gameover = pygame.font.Font(
    helfer.pfad(v.schrift_gameover), v.groesse_gameover
)

font_neustart = pygame.font.Font(
    helfer.pfad(v.schrift_neustart), v.groesse_neustart
)

# ===== Anzeige erstellen =====

# Anzeige zählt Höhe, Punkte und Zeit
anzeige = Anzeige()
# Effekte sind Töne, Musik, Partikel und Einblendungen
effekte = Effekte()
einstellungen = Einstellungen(effekte)

# Wind und Schnee, Ballon
wetter = Wetter()
ballon = Ballon()
himmel = Himmel()
entwickler = EntwicklerFenster()

# Vierter Knopf im Menü
schild_einst = Schild(
    v.einstellungen_x,
    v.einstellungen_y,
    v.einstellungen_bild
)

# Fünfter Knopf: Menü mit Reitern (Spielen, Code)
menue = SpielMenue()
# Läuft gerade ein gebautes Level?
level_lauf = None

schild_menue = Schild(
    v.menue_x,
    v.menue_y,
    v.menue_bild if os.path.exists(helfer.pfad(v.menue_bild)) else None,
    "Menü"
)

# Sechster Knopf: Inventar
inventar = Inventar()

schild_inventar = Schild(
    v.inventar_x,
    v.inventar_y,
    v.inventar_bild,
    "Skins"
)

# Spielerdaten laden und Merker für diese Runde
bestwert = spielerdaten.laden()

# Gespeicherten Skin anziehen, falls das Bild noch da ist
if bestwert["skin"] in finde_skins(bestwert["skins"]):
    v.skin = bestwert["skin"]
rekord_gemeldet = False
ende_behandelt = False
neuer_rekord = False
# Runde mit Entwicklermodus: dann wird kein Rekord gespeichert
lauf_getrickst = False

# Alle Spielobjekte für die erste Runde erzeugen
(
    spieler,
    schild2,
    schild_close,
    manager,
    kamera_gesamt
) = helfer.neustart()

# Beim allerersten Start führt das Tutorial durch das Spiel
tutorial = None

if not bestwert.get("tutorial"):
    tutorial = Tutorial(effekte, einstellungen, bestwert)

# Pause im laufenden Spiel
pause_bild = pause.Pause()
# Neue Version auf GitHub? (nur die .exe)
menue.update = Update()
menue.update.pruefen()


# Läuft gerade eine Runde, die man anhalten kann?
def pausierbar():

    if menue.offen or einstellungen.offen or inventar.offen:
        return False

    if level_lauf is None:
        return v.spiel and not v.game_over

    return level_lauf.pausierbar


# ===== Spielschleife =====

# Ein Durchlauf der Schleife ist ein Bild
while v.laeuft:

    # Das Entwickler-Fenster läuft nebenher mit
    entwickler.aktualisieren()

    if v.entwickler:
        lauf_getrickst = True

    if entwickler.neustart_gewuenscht:
        entwickler.neustart_gewuenscht = False
        pygame.event.post(pygame.event.Event(
            pygame.KEYDOWN, key=pygame.K_e, mod=0, unicode="e"
        ))

    # Während Maler oder Editor offen sind, zurück ins Fenster,
    # sonst lägen sie hinter dem Spiel
    vollbild.setze(
        v.vollbild
        and inventar.prozess is None
        and menue.reiter[0].prozess is None
    )

    # Antwort auf einen Online-Code, auch wenn das Menü schon zu ist
    if menue.code.fenster.abholen(bestwert):
        spielerdaten.speichern(bestwert)

    if menue.online_skins.abholen(bestwert):
        spielerdaten.speichern(bestwert)

    # 2 Spieler über WLAN: Verbindung weg, also zurück in den Reiter
    if isinstance(level_lauf, (HostSpiel, GastSpiel)) and (
        level_lauf.ende is not None
    ):
        pause_bild.schliessen()
        pygame.event.post(pygame.event.Event(pygame.USEREVENT))

    # Einmalige Ereignisse: Fenster schließen und Tastendrücke
    for event in pygame.event.get():

        # Im Tutorial gehören ihm alle Eingaben
        if tutorial is not None and event.type != pygame.QUIT:
            tutorial.ereignis(event)
            continue

        # M: Vollbild und T: Ton gehen überall,
        # außer beim Tippen eines Codes oder Namens
        if (
            event.type == pygame.KEYDOWN
            and event.key in (pygame.K_m, pygame.K_t)
            and not (menue.offen and menue.tippt)
        ):
            if event.key == pygame.K_m:
                v.vollbild = not v.vollbild
            else:
                v.ton_an = not v.ton_an
                einstellungen.anwenden()

            einstellungen.speichern()
            continue

        if event.type == pygame.QUIT:
            v.laeuft = False

        # ESC oder P hält eine laufende Runde an
        if pause_bild.offen and event.type != pygame.QUIT:
            aktion = pause_bild.ereignis(event)

            if aktion == "ton":
                v.ton_an = not v.ton_an
                einstellungen.anwenden()
                einstellungen.speichern()

            if aktion not in ("neustart", "menue"):
                continue

            # Weiter wie mit den Tasten E und ESC
            pause_bild.schliessen()
            event = pygame.event.Event(
                pygame.KEYDOWN,
                key=pygame.K_e if aktion == "neustart" else pygame.K_ESCAPE
            )

        elif pausierbar() and (
            event.type == pygame.KEYDOWN
            and event.key in (pygame.K_ESCAPE, pygame.K_p)
            or event.type == pygame.WINDOWFOCUSLOST and not v.entwickler
        ):
            pause_bild.oeffnen(screen, level_lauf is not None)
            continue
        # Im Menü gelten nur dessen Tasten und die Maus
        if menue.offen and event.type != pygame.QUIT:

            # Beim Tippen eines Codes dürfen E und M nichts auslösen
            if not menue.ereignis(event):
                continue

            # Eingelöster Code: speichern und Skin neu anziehen
            sprache_vorher = v.sprache
            entwickler_vorher = v.entwickler

            if menue.code.fenster.taste(event, bestwert):
                spielerdaten.speichern(bestwert)

                # RESET stellt die Sprache zurück: auch so speichern
                if v.sprache != sprache_vorher:
                    einstellungen.speichern()
                spieler.setze_skin(v.skin)

                if v.entwickler:
                    entwickler.oeffnen()

                # ENT_OFF: alte Werte zurück und frische Runde
                elif entwickler_vorher:
                    entwickler.schliessen()
                    einstellungen.speichern()
                    menue.offen = False
                    pygame.event.post(pygame.event.Event(
                        pygame.KEYDOWN, key=pygame.K_e, mod=0, unicode="e"
                    ))

            continue

        # Im Inventar gelten nur dessen Tasten
        if event.type == pygame.KEYDOWN and inventar.offen:

            vorher_wahl = inventar.wahl
            angezogen = inventar.taste(event.key)

            # Beim Blättern raschelt die Figuren-Karte
            if inventar.wahl != vorher_wahl:
                effekte.spiele("karte")

            if angezogen:
                spieler.setze_skin(v.skin)
                bestwert["skin"] = v.skin
                spielerdaten.speichern(bestwert)

            continue

        # Im Level: E neu, ESC zurück ins Menü
        if level_lauf is not None and event.type != pygame.QUIT:

            # Im 2-Spieler-Ergebnis: Knöpfe, "Menü" führt in den Reiter
            zum_reiter = (
                isinstance(level_lauf, (ZweiSpiel, GastSpiel))
                and level_lauf.ereignis(event) == "menue"
            )

            # Beim Gast entscheidet allein ereignis(), auch über ESC
            if isinstance(level_lauf, GastSpiel) and not zum_reiter:
                continue

            # Im Rennen: erst beim zweiten ESC raus, E gibt es nicht
            if isinstance(level_lauf, Rennen) and level_lauf.behaelt(event):
                continue

            if isinstance(level_lauf, Rennen):
                level_lauf.schliessen()
                menue.zeige(0)
                menue.offen = True

            elif zum_reiter:
                menue.zeige(menue.reiter.index(menue.zwei))
                menue.offen = True

                if isinstance(level_lauf, (HostSpiel, GastSpiel)):
                    menue.meldung = level_lauf.ende or ""
                    level_lauf.schliessen()

            else:
                if event.type != pygame.KEYDOWN:
                    continue

                if event.key == pygame.K_e:
                    level_lauf.neustart()

                if event.key != pygame.K_ESCAPE:
                    continue

            # Zurück ins Hauptmenü: wie E im Endlosspiel
            level_lauf = None
            event = pygame.event.Event(pygame.KEYDOWN, key=pygame.K_e)

        # ESC: aus der Runde oder vom Game Over zurück ins Menü, wie E
        if (
            event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE
            and (v.spiel or v.game_over) and not einstellungen.offen
        ):
            event = pygame.event.Event(pygame.KEYDOWN, key=pygame.K_e)

        # Spiel mit E neu starten
        if event.type == pygame.KEYDOWN:

            # In den Einstellungen nicht: die Änderungen gingen verloren
            if event.key == pygame.K_e and not einstellungen.offen:

                (
                    spieler,
                    schild2,
                    schild_close,
                    manager,
                    kamera_gesamt
                ) = helfer.neustart()

                anzeige.zuruecksetzen()
                effekte.zuruecksetzen()
                wetter.zuruecksetzen()
                ballon.zuruecksetzen()
                himmel.zuruecksetzen()

                rekord_gemeldet = False
                ende_behandelt = False
                neuer_rekord = False
                lauf_getrickst = v.entwickler

                schild_einst.sichtbar = True
                schild_menue.sichtbar = True
                schild_inventar.sichtbar = True

            # Tasten im Einstellungsmenü
            if einstellungen.offen:
                einstellungen.taste(event.key)

    # Im Reiter "2 Spieler" wurde gestartet. Die Partie läuft wie ein
    # Level (E, ESC, T), ändert also auch keinen Rekord
    if menue.zwei.start is not None:
        level_lauf = ZweiSpiel(
            menue.zwei.start, menue.zwei.skins(), effekte,
            tuple(menue.zwei.namen)
        )
        menue.zwei.start = None
        menue.offen = False

    # Dasselbe übers WLAN, sobald beide verbunden sind
    if menue.zwei.netz_start is not None:
        level_lauf = partie(*menue.zwei.netz_start, effekte)
        menue.zwei.netz_start = None
        menue.offen = False

    # Verbunden: das Live-Rennen beginnt
    if menue.turm.start is not None:
        level_lauf = Rennen(menue.turm.start, effekte)
        menue.turm.start = None
        menue.offen = False

    # Wer das Menü schließt, wartet nicht mehr auf Mitspieler
    elif not menue.offen:
        menue.turm.abbrechen()

    if not menue.offen:
        menue.zwei.abbrechen()

    menue.update.neustart_wenn_fertig()

    # Gehaltene Tasten (Laufen und Springen)
    tasten = pygame.key.get_pressed()

    # Zeit seit dem letzten Bild in Sekunden, höchstens 0.05,
    # damit bei einem Ruckler nichts durch die Gegend springt
    dt = min(
        clock.get_time() / 1000 or 1 / 60,
        0.05
    )

    # In der Pause steht alles
    if pause_bild.offen:
        pause_bild.zeichnen(screen)

        if isinstance(level_lauf, HostSpiel):
            level_lauf.sende_bild(screen, pause=True)

        pygame.display.flip()
        clock.tick(v.fps)
        continue

    # Aus den Einstellungen erneut gestartet
    if einstellungen.tutorial_gewuenscht:
        einstellungen.tutorial_gewuenscht = False
        tutorial = Tutorial(effekte, einstellungen, bestwert)

    if tutorial is not None:
        tutorial.schritt(tasten, dt)
        tutorial.zeichnen(screen)

        # Fertig oder übersprungen: wie E in eine frische Runde
        if tutorial.ende:
            tutorial.beenden()
            tutorial = None
            pygame.event.post(pygame.event.Event(
                pygame.KEYDOWN, key=pygame.K_e, mod=0, unicode="e"
            ))

        pygame.display.flip()
        clock.tick(v.fps)
        continue

    # Im Einstellungsmenü steht das Spiel still
    if einstellungen.offen:
        einstellungen.zeichnen(screen)
        pygame.display.flip()
        clock.tick(v.fps)
        continue

    # Auch im Menü steht das Spiel still
    if menue.offen:
        menue.aktualisieren()
        menue.zeichnen(screen)
        pygame.display.flip()
        clock.tick(v.fps)
        continue

    # Auch im Inventar steht das Spiel still
    if inventar.offen:

        # Maler oder Generator zugemacht: Skin neu laden
        if inventar.aktualisieren(bestwert["skins"]):
            # Die Statue soll den geänderten Skin zeigen
            plattform.statuen_vergessen()
            spieler.setze_skin(v.skin)

        inventar.zeichnen(screen)
        pygame.display.flip()
        clock.tick(v.fps)
        continue

    # Ein gebautes Level läuft getrennt: kein Rekord, keine Punkte
    if level_lauf is not None:
        level_lauf.schritt(tasten, dt)
        level_lauf.zeichnen(screen)

        if isinstance(level_lauf, HostSpiel):
            level_lauf.sende_bild(screen)

        pygame.display.flip()
        clock.tick(v.fps)
        continue

    # Spiellogik läuft nur, solange man noch lebt
    if not v.game_over:

        # Stand vorher merken, um Ereignisse zu erkennen
        war_am_boden = spieler.am_boden
        war_challenge = manager.challenge_aktiv
        vorher_challenge = anzeige.challenge_punkte
        vorher_meilenstein = anzeige.meilenstein_punkte
        versatz = 0

        # Im Ballon fliegt man mit, sonst bewegt man sich selbst
        if ballon.traegt:
            ballon.tragen(spieler, anzeige.meter)

            if not ballon.traegt:
                effekte.spiele("absetzen")

        else:
            war_platte = spieler.rutsch_platte

            spieler.bewegen(
                tasten,
                manager.plattformen,
                v.boden_y + kamera_gesamt,
                anzeige,
                manager,
                wetter.wind
            )

            # Neu auf einer Eisplattform
            if spieler.rutsch_platte not in (None, war_platte):
                effekte.spiele("rutschen")

        # ===== Effekte beim Springen und Landen =====

        if war_am_boden and spieler.sprungkraft < 0:
            effekte.spiele("sprung")
            effekte.staub(*spieler.rect.midbottom, 6)

        elif not war_am_boden and spieler.am_boden:
            effekte.spiele("landung")
            effekte.staub(*spieler.rect.midbottom)

        # ===== Hauptmenü =====

        if not v.spiel:

            # Start-Schild: startet, was im Menü gewählt ist
            if menue.spielen.modus == "endlos":
                schild2.pruefe_schild3(spieler.rect)

            elif spieler.rect.colliderect(schild2.rect):

                if menue.spielen.modus == "turm":
                    level_lauf = TurmLauf(menue.turm.code, effekte)
                    continue

                level = menue.spielen.level()

                if level is not None:
                    level_lauf = LevelLauf(level, effekte, menue.spielen.gewaehlt)
                    continue

                # Gelöscht oder kaputt: im Menü neu wählen
                if not schild2.beruehrt:
                    menue.zeige(0)
                    menue.offen = True
                    menue.meldung = "Dieses Level geht nicht mehr."

            schild2.beruehrt = spieler.rect.colliderect(schild2.rect)

            # Knopf berührt: Einstellungen öffnen (einmal pro Berührung)
            beruehrt = spieler.rect.colliderect(schild_einst.rect)

            if beruehrt and not schild_einst.beruehrt:
                einstellungen.offen = True

            schild_einst.beruehrt = beruehrt

            beruehrt = spieler.rect.colliderect(schild_menue.rect)

            if beruehrt and not schild_menue.beruehrt:
                menue.oeffnen()

            schild_menue.beruehrt = beruehrt

            beruehrt = spieler.rect.colliderect(schild_inventar.rect)

            if beruehrt and not schild_inventar.beruehrt:
                inventar.oeffnen(bestwert["skins"])

            schild_inventar.beruehrt = beruehrt

            if schild_close.sichtbar:
                if spieler.rect.colliderect(
                    schild_close.rect
                ):
                    v.laeuft = False

        # ===== Spiel gestartet =====

        if v.spiel and not v.game_over:

            # Die Menüschilder verschwinden
            schild2.sichtbar = False
            schild_close.sichtbar = False
            schild_einst.sichtbar = False
            schild_menue.sichtbar = False
            schild_inventar.sichtbar = False

            # Kamera bewegt sich nach oben
            # Ist die Figur über der Kamerahöhe, rutscht die ganze Welt nach unten
            versatz = max(
                0,
                v.kamera_hoehe - spieler.rect.top
            )

            if versatz:
                spieler.verschieben(versatz)
                kamera_gesamt += versatz

            # Plattformen bewegen und oben neue erzeugen
            manager.aktualisieren(
                versatz,
                anzeige.meter,
                dt
            )

            # Stoppuhr starten
            if not anzeige.laeuft:
                anzeige.starten()

            # Höhe und Punkte aktualisieren
            anzeige.aktualisieren(
                max(
                    0,
                    v.boden_y
                    + kamera_gesamt
                    - spieler.rect.bottom
                )
            )

            wetter.aktualisieren(anzeige.meter, effekte)
            ballon.aktualisieren(
                versatz, anzeige.meter, spieler, manager, effekte
            )

            # Challenge abbrechen, wenn die Zeit um ist
            manager.challenge_pruefen()

            # ===== Effekte zu Ereignissen =====

            if anzeige.challenge_punkte > vorher_challenge:
                effekte.spiele("geschafft")
                effekte.konfetti(*spieler.rect.midtop)
                effekte.melden("CHALLENGE GESCHAFFT!", (90, 230, 120))

            elif war_challenge and not manager.challenge_aktiv:
                effekte.spiele("verpasst")
                effekte.melden("ZEIT ABGELAUFEN", (255, 90, 90))

            elif manager.challenge_aktiv and not war_challenge:
                effekte.spiele("start")
                effekte.melden("CHALLENGE! AB ZUM ZIEL", (255, 220, 60))

            if anzeige.meilenstein_punkte > vorher_meilenstein:
                effekte.spiele("meilenstein")
                effekte.sterne(*spieler.rect.midtop)

            if (
                not rekord_gemeldet
                and not lauf_getrickst
                and 0 < bestwert["hoehe"] < anzeige.hoehe_max
            ):
                rekord_gemeldet = True
                effekte.spiele("rekord")
                effekte.funken(*spieler.rect.midtop)
                effekte.melden("NEUER REKORD!", (255, 215, 0))

            # Game Over beim Herunterfallen
            if spieler.rect.top > v.hoehe:

                if v.entwickler:
                    # Nicht sterben: von unten wieder hochschleudern
                    spieler.rect.bottom = v.hoehe
                    spieler.y = float(spieler.rect.y)
                    spieler.sprungkraft = -30
                    spieler.stand_plattform = None
                else:
                    v.game_over = True

        # Partikel weiterbewegen
        effekte.aktualisieren(versatz)
        himmel.aktualisieren(versatz, kamera_gesamt)

    # ===== Game Over =====

    if v.game_over:

        anzeige.stoppen()

        # Einmal pro Runde: Rekord speichern, Wackeln starten
        if not ende_behandelt:

            ende_behandelt = True
            neuer_rekord = (
                not lauf_getrickst and anzeige.punkte > bestwert["punkte"]
            )

            if not lauf_getrickst:
                bestwert["punkte"] = max(bestwert["punkte"], anzeige.punkte)
                bestwert["hoehe"] = max(bestwert["hoehe"], anzeige.hoehe_max)
                spielerdaten.speichern(bestwert)

            effekte.musik_stopp()
            effekte.spiele("ende")
            effekte.wackeln_rest = 30
            effekte.letztes_bild = screen.copy()

    if v.game_over and effekte.wackeln_rest > 0:

        # Letztes Spielbild wackelt kurz und wird rot
        staerke = effekte.wackeln_rest // 2
        effekte.wackeln_rest -= 1

        screen.fill((120, 0, 0))
        effekte.letztes_bild.set_alpha(190)
        screen.blit(
            effekte.letztes_bild,
            (
                random.randint(-staerke, staerke),
                random.randint(-staerke, staerke)
            )
        )

    elif v.game_over:

        screen.fill((20, 20, 20))

        helfer.text_zeichnen(
            screen,
            v.text_gameover,
            font_gameover,
            v.farbe_gameover,
            v.breite // 2,
            v.hoehe // 2 - 100
        )

        helfer.text_zeichnen(
            screen,
            v.text_neustart,
            font_neustart,
            v.farbe_neustart,
            v.breite // 2,
            v.hoehe // 2
        )

        helfer.text_zeichnen(
            screen,
            t("Punkte: {}\nHoehe: {} m\nZeit: {}").format(
                anzeige.punkte, anzeige.meter, anzeige.zeit_formatieren()
            ),
            font_neustart,
            v.farbe_neustart,
            v.breite // 2,
            v.hoehe // 2 + 70
        )

        helfer.text_zeichnen(
            screen,
            "NEUER REKORD!" if neuer_rekord
            else t("Rekord: {}").format(bestwert['punkte']),
            font_neustart,
            (255, 215, 0),
            v.breite // 2,
            v.hoehe // 2 + 200
        )

        helfer.text_zeichnen(
            screen,
            "ESC: Menü",
            font_neustart,
            (170, 180, 210),
            v.breite // 2,
            v.hoehe // 2 + 260
        )

    # Sonst das normale Spielbild zeichnen
    else:

        # ===== Hintergrund =====

        # Himmel, Boden und alles, was nur Schmuck ist
        himmel.zeichnen(screen)

        manager.zeichnen(screen)

        if v.spiel and bestwert["hoehe"] > 0:
            effekte.rekordlinie(
                screen,
                v.boden_y + kamera_gesamt - bestwert["hoehe"]
            )

        schild2.zeichnen(screen)
        schild_close.zeichnen(screen)
        schild_einst.zeichnen(screen)
        schild_menue.zeichnen(screen)
        schild_inventar.zeichnen(screen)

        if not v.spiel:

            helfer.text_zeichnen(
                screen,
                helfer.anleitung(),
                font_menu,
                v.farbe_ebene1,
                v.text_x,
                v.text_y
            )

            umriss_text(
                screen, "T: Ton   M: Vollbild", anzeige.schrift_dev,
                (255, 255, 255), v.breite // 2, v.hoehe - 30
            )

            # Unter dem Start-Schild: welches Level gewählt ist
            level = (
                menue.spielen.level()
                if menue.spielen.modus == "level" else None
            )

            if menue.spielen.modus == "turm":
                umriss_text(
                    screen, menue.turm.code, anzeige.schrift_dev,
                    (255, 215, 0), schild2.rect.centerx,
                    schild2.rect.bottom + 28
                )

            if menue.update.neu:
                umriss_text(
                    screen, "Neue Version! Im Menü laden.",
                    anzeige.schrift_dev, (90, 230, 120), v.breite // 2, 30
                )

            if level is not None:
                helfer.text_zeichnen(
                    screen,
                    t(level["name"])[:16],
                    anzeige.schrift_dev,
                    (255, 215, 0),
                    schild2.rect.centerx,
                    schild2.rect.bottom + 20
                )

        # Ballon hinter die Figur, der Korb davor
        if v.spiel:
            ballon.zeichnen(screen)

        spieler.zeichnen(screen)

        if v.spiel:
            ballon.zeichne_korb(screen)
            wetter.zeichnen(screen)

        effekte.zeichnen(screen)

        # Höhe, Punkte, Zeit und Challenge
        if v.spiel:
            anzeige.zeichnen(
                screen,
                manager.restzeit()
            )

            # Oben rechts dieselben Tasten wie im Level
            hinweis = anzeige.schrift_dev.render(
                t("E: Neustart   ESC: Pause   T: Ton"), True, v.farbe_hud
            )
            screen.blit(
                hinweis, hinweis.get_rect(topright=(v.breite - 20, 20))
            )

        if v.entwickler:
            helfer.text_zeichnen(
                screen, "ENTWICKLERMODUS", anzeige.schrift_dev,
                (255, 80, 80), v.breite - 170, 50
            )

    # Fertiges Bild anzeigen und auf den nächsten Takt warten
    pygame.display.flip()
    clock.tick(v.fps)

if isinstance(level_lauf, (HostSpiel, GastSpiel)):
    level_lauf.schliessen()

pygame.quit()