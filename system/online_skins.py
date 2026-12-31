# Menü-Reiter "Online-Skins": Figuren aus dem Ordner community_skins/ des
# öffentlichen GitHub-Repositorys ansehen und herunterladen.
# Netz, Wartezeiten und Aufbau kommen vom Reiter "Online-Level".
#
# Alles Heruntergeladene ist fremd: Es wird als kleines PNG geprüft, und aus
# dem Dateinamen bleiben nur sichere Zeichen übrig.

import http.client
import io
import json
import os
import struct
import urllib.error

import pygame
import code_liste
import menue_grafik
import online_codes
import skin_namen

from inventar import GESPERRT
from online_level import (
    GOLD, GRAU, MAX_LISTE, REPO, OnlineReiter, hole, http_problem
)
from orte import BILDER, PRIVAT, SKINS
from sprache import t

SKIN_URL = "https://api.github.com/repos/%s/contents/community_skins" % REPO

MAX_SKIN = 500_000
MAX_SKINS = 40
# Größere Bilder werden gar nicht erst entpackt
MAX_KANTE = 2048


# Nur PNG mit vernünftiger Größe, gelesen aus dem Dateikopf
def ist_skin(daten):

    if len(daten) < 24 or daten[:8] != b"\x89PNG\r\n\x1a\n":
        return False

    breite, hoehe = struct.unpack(">II", daten[16:24])

    return 8 <= breite <= MAX_KANTE and 8 <= hoehe <= MAX_KANTE


def bild_von(daten):

    return pygame.image.load(io.BytesIO(daten), "skin.png")


# Dateiname mit genau diesem Inhalt, der schon da ist; sonst None
def schon_da(daten):

    for ordner in (BILDER, PRIVAT, SKINS):

        try:
            namen = os.listdir(ordner)
        except OSError:
            continue

        for name in namen:
            pfad = os.path.join(ordner, name)

            if not name.startswith("Spieler") or not name.endswith(".png"):
                continue

            try:
                if os.path.getsize(pfad) != len(daten):
                    continue

                with open(pfad, "rb") as f:
                    if f.read() == daten:
                        return name

            except OSError:
                continue

    return None


# Nie etwas überschreiben: notfalls "Name 2", "Name 3" ...
def speichere(name, daten):

    datei = skin_namen.pruefe(name)[0]

    if datei is None:
        datei = skin_namen.datei_fuer(
            skin_namen.freier_name("Spieler_%s.png" % name)
        )

    with open(os.path.join(SKINS, datei), "xb") as f:
        f.write(daten)

    return datei


class OnlineSkinReiter(OnlineReiter):

    titel = "Online-Skins"
    kopf = "Figuren von anderen: anklicken zum Herunterladen"
    laedt_text = "Lade Skins ..."
    leer_text = "Noch keine Online-Skins vorhanden."
    # Freigeschaltete Skins und ein hier angeklickter gesperrter Skin
    freigeschaltet = ()
    neu_frei = None

    # {Datei: Spruch} von GitHub; None, solange unbekannt
    sprueche = None

    def lies_vorhandene(self):

        # Kennung -> Dateiname, gefüllt beim Zeichnen
        self.vorhanden = {}

    # In jedem Bild aufrufen. True, wenn hier ein gesperrter Skin
    # freigeschaltet wurde (dann müssen die Spielerdaten gespeichert werden)
    def abholen(self, daten):

        datei, self.neu_frei = self.neu_frei, None
        neu = datei is not None and datei not in daten["skins"]

        if neu:
            daten["skins"].append(datei)

        self.freigeschaltet = daten["skins"]

        return neu

    # Mitgeliefert, aber noch gesperrt: hier wird er nur freigeschaltet
    def gesperrt(self, datei):

        return datei in GESPERRT and datei not in self.freigeschaltet

    # ===== Läuft im eigenen Faden: kein pygame, kein t() =====

    def hole_alle(self):

        try:
            eintraege = json.loads(hole(SKIN_URL, MAX_LISTE))
        except urllib.error.HTTPError as fehler:
            # Kein Ordner heißt: es gibt noch keine Skins
            if fehler.code == 404:
                return [], None

            raise http_problem(fehler)

        # Skins, die an einem Code hängen, werden nicht angeboten
        liste = online_codes.hole_liste()[0]

        if liste is None:
            return [], ("Keine Verbindung zu GitHub. Bist du online?", "")

        mit_code = code_liste.skins(liste)

        dateien = [
            e for e in eintraege
            if e["type"] == "file"
            and str(e["name"]).lower().endswith(".png")
            and isinstance(e["size"], int) and e["size"] <= MAX_SKIN
            and str(e["name"]).lower() not in mit_code
        ][:MAX_SKINS]

        self.sprueche = self.hole_sprueche(eintraege)
        skins, vorrat, verpasst = [], {}, 0

        for eintrag in dateien:

            kennung = str(eintrag["sha"])
            fund = self.vorrat.get(kennung)

            if fund is None:

                # "Spieler_Max.png" und "Max.png" heißen beide "Max"
                name = str(eintrag["name"])[:-4]

                if name.startswith("Spieler_"):
                    name = name[len("Spieler_"):]

                datei = skin_namen.datei_fuer(name)

                if datei is None:
                    continue

                try:
                    daten = hole(eintrag["download_url"], MAX_SKIN)

                except (OSError, ValueError, http.client.HTTPException):
                    verpasst += 1

                    # Offline: nicht für jede Datei einzeln warten
                    if verpasst >= 3:
                        break

                    continue

                fund = (skin_namen.name_von(datei), daten)

            if ist_skin(fund[1]):
                vorrat[kennung] = fund
                skins.append((kennung,) + fund)

        self.vorrat = vorrat

        if verpasst:
            return skins, ("Nicht alle Skins konnten geladen werden.", "")

        return skins, None

    # community_skins/sprueche.json; None, wenn sie nicht zu lesen war
    def hole_sprueche(self, eintraege):

        eintrag = next(
            (e for e in eintraege if e.get("name") == "sprueche.json"), None
        )

        if eintrag is None:
            return {}

        try:
            roh = json.loads(hole(eintrag["download_url"], 20_000))
            sprueche = {}

            for name, spruch in roh.items():
                stamm = str(name)[:-4]

                if stamm.startswith("Spieler_"):
                    stamm = stamm[len("Spieler_"):]

                datei = skin_namen.datei_fuer(stamm)

                if datei:
                    sprueche[datei] = skin_namen.spruch_sauber(spruch)

            return sprueche

        except (OSError, ValueError, KeyError, TypeError, AttributeError,
                http.client.HTTPException):
            return None

    # ===== Wieder im Spiel =====

    def waehle(self, kennung, name, daten):

        self.menue.meldung = ""
        self.hinweis = ""

        datei = schon_da(daten)

        if datei:
            if self.gesperrt(datei):
                self.neu_frei = datei
                self.hinweis = t(
                    "{} heruntergeladen. Du findest es im Inventar."
                ).format(name)
            else:
                self.hinweis = t(
                    "{} ist schon da. Schau ins Inventar."
                ).format(name)
            return

        try:
            # Erst prüfen, ob sich das Bild wirklich öffnen lässt
            bild_von(daten)
            datei = speichere(name, daten)
        except (pygame.error, OSError, ValueError):
            self.menue.meldung = "Speichern fehlgeschlagen!"
            return

        self.vorhanden[kennung] = datei
        self.hinweis = t("{} heruntergeladen. Du findest es im Inventar.").format(
            skin_namen.name_von(datei)
        )

    def karte(self, rect, kennung, name, daten):

        menue = self.menue
        screen = menue.screen

        if kennung not in self.vorhanden:
            self.vorhanden[kennung] = schon_da(daten)

        datei = self.vorhanden[kennung]

        if datei and self.gesperrt(datei):
            datei = None

        # Geänderte Sprüche kommen auch bei schon geladenen Skins an
        if datei and self.sprueche is not None:
            skin_namen.merke_spruch(
                datei, self.sprueche.get(skin_namen.datei_fuer(name), "")
            )

        menue.knopf(rect, "", lambda: self.waehle(kennung, name, daten))

        if kennung not in self.bilder:

            try:
                self.bilder[kennung] = pygame.transform.scale(
                    bild_von(daten), (136, 136)
                )
            except (pygame.error, ValueError):
                self.bilder[kennung] = None

        if self.bilder[kennung] is not None:
            screen.blit(
                self.bilder[kennung],
                self.bilder[kennung].get_rect(
                    midtop=(rect.centerx, rect.y + 10)
                )
            )

        menue_grafik.schreiben(
            screen, name, menue.klein,
            midtop=(rect.centerx, rect.bottom - 48)
        )
        menue_grafik.schreiben(
            screen, t("Schon da") if datei else t("Herunterladen"),
            menue.klein, GOLD if datei else GRAU,
            midtop=(rect.centerx, rect.bottom - 27)
        )
