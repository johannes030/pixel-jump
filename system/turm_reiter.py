# Ansicht "Turm-Duell" im Reiter "Spielen": Code wählen, Bestenliste, Geist
# verschicken und laden, Live-Rennen eröffnen oder beitreten.

import pygame
import menue_grafik
import netz
import turm_daten
import variabel as v
import vollbild

from sprache import t
from turm import eigener_name

GOLD = (255, 215, 0)
WEISS = (255, 255, 255)
BLASS = (165, 170, 185)


# Datei-Fenster von Windows; "" bei Abbruch
def frage_datei(speichern, vorschlag=""):

    import tkinter
    from tkinter import filedialog

    fenster = tkinter.Tk()
    fenster.withdraw()
    fenster.attributes("-topmost", True)
    arten = [("Geist", "*" + turm_daten.ENDUNG)]

    try:
        if speichern:
            return filedialog.asksaveasfilename(
                parent=fenster, filetypes=arten, initialfile=vorschlag,
                defaultextension=turm_daten.ENDUNG
            ) or ""

        return filedialog.askopenfilename(
            parent=fenster, filetypes=arten
        ) or ""

    finally:
        fenster.destroy()


# Text in die Zwischenablage von Windows
def kopiere(text):

    import ctypes
    from ctypes import wintypes

    user = ctypes.WinDLL("user32", use_last_error=True)
    kern = ctypes.WinDLL("kernel32", use_last_error=True)
    kern.GlobalAlloc.restype = wintypes.HGLOBAL
    kern.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
    kern.GlobalLock.restype = ctypes.c_void_p
    kern.GlobalLock.argtypes = [wintypes.HGLOBAL]
    kern.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
    kern.GlobalFree.argtypes = [wintypes.HGLOBAL]
    user.OpenClipboard.argtypes = [wintypes.HWND]
    user.SetClipboardData.restype = wintypes.HANDLE
    user.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]

    daten = (text + "\0").encode("utf-16-le")
    fenster = pygame.display.get_wm_info().get("window")

    if not user.OpenClipboard(fenster):
        raise OSError("Zwischenablage belegt")

    try:
        user.EmptyClipboard()
        # 2: verschiebbarer Speicher, 13: Unicode-Text
        speicher = kern.GlobalAlloc(2, len(daten))
        ziel = kern.GlobalLock(speicher)

        if not ziel:
            raise OSError("Kein Speicher")

        ctypes.memmove(ziel, daten, len(daten))
        kern.GlobalUnlock(speicher)

        if not user.SetClipboardData(13, speicher):
            kern.GlobalFree(speicher)
            raise OSError("Kopieren ging nicht")

    finally:
        user.CloseClipboard()



class TurmAnsicht:

    def __init__(self, menue):

        self.menue = menue
        self.code = turm_daten.letzter_code()
        self.daten = {"liste": [], "geist": None, "fremde": []}
        # Was gerade getippt wird: None, "code", "name" oder "ip"
        self.eingabe = None
        self.text = ""
        # Offene Verbindung, solange auf den anderen gewartet wird
        self.lobby = None
        # Fertige Verbindung: die Spielschleife holt sie ab
        self.start = None
        self.adresse = ""

    def oeffnen(self):

        self.eingabe = None
        self.waehle(self.code)

    def waehle(self, code):

        self.code = code
        self.daten = turm_daten.lade(code)

    # ===== Eingabe =====

    def tippe(self, was):

        self.abbrechen()
        self.eingabe = was
        self.text = ""
        self.menue.meldung = ""

    def fertig(self):

        was, self.eingabe = self.eingabe, None

        if was == "code" and turm_daten.code_sauber(self.text):
            self.waehle(turm_daten.code_sauber(self.text))

        elif was == "name" and turm_daten.name_sauber(self.text):
            turm_daten.speichere_name(self.text)
            self.waehle(self.code)

        elif was == "ip" and self.text:
            self.beitreten(self.text)

    def taste(self, event):

        if event.key == pygame.K_ESCAPE:
            self.eingabe = None

        elif event.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
            self.fertig()

        elif event.key == pygame.K_BACKSPACE:
            self.text = self.text[:-1]

        elif (self.eingabe == "code"
              and event.key in (pygame.K_MINUS, pygame.K_KP_MINUS)):
            self.text = turm_daten.code_sauber(self.text + "-")

        elif self.eingabe == "code":
            self.text = turm_daten.code_sauber(self.text + event.unicode)

        elif self.eingabe == "name":
            z = event.unicode

            if z.isprintable() and len(self.text) < turm_daten.MAX_NAME:
                self.text += z

        elif event.unicode and event.unicode in "0123456789.":
            self.text = (self.text + event.unicode)[:15]

    # Code in die Zwischenablage, zum Einfügen in einen Chat
    def teile(self):

        # Mit eigenem Lauf gleich als Herausforderung
        bester = self.daten["geist"]
        text = (
            t("Schlag meine {} bei Pixel Jump! Code: {}").format(
                turm_daten.wert_text(
                    self.code, bester["meter"], bester["zeit"]
                ), self.code
            )
            if bester
            else t("Turm-Duell bei Pixel Jump! Code: {}").format(self.code)
        )

        try:
            kopiere(text)
        except Exception:
            self.menue.meldung = "Kopieren ging nicht. Schreib den Code ab."
            return

        self.menue.meldung = "Kopiert. Füge es in den Chat ein."

    # ===== Geist-Dateien =====

    def verschicke(self):

        if self.daten["geist"] is None:
            self.menue.meldung = "Zu diesem Code hast du noch keinen Lauf."
            return

        ziel = self.datei_fenster(True, "Geist_" + self.code)

        if ziel:
            self.menue.meldung = (
                turm_daten.exportiere(self.code, ziel)
                or "Gespeichert. Schick die Datei an deine Freunde."
            )

    def lade_geist(self):

        quelle = self.datei_fenster(False)

        if not quelle:
            return

        code, grund = turm_daten.importiere(quelle)

        if code:
            self.waehle(code)

        self.menue.meldung = grund or "Geist geladen. Spring gegen Start!"

    def datei_fenster(self, speichern, vorschlag=""):

        vollbild.setze(False)

        try:
            datei = frage_datei(speichern, vorschlag)
        except Exception as fehler:
            self.menue.meldung = t("Start ging nicht: {}").format(fehler)
            return ""

        # Was während des Fensters gedrückt wurde, gilt nicht mehr
        pygame.event.clear()

        return datei

    # ===== Live-Rennen =====

    def eroeffnen(self):

        self.abbrechen()
        self.lobby = netz.Verbindung(eigener_name(), code=self.code)
        self.adresse = netz.eigene_adresse()

    def beitreten(self, ziel=""):

        self.abbrechen()
        self.lobby = netz.Verbindung(eigener_name(), ziel=ziel)

    def abbrechen(self):

        if self.lobby:
            self.lobby.schliessen()
            self.lobby = None

    # In jedem Bild, solange das Menü offen ist
    def aktualisieren(self):

        if not self.lobby:
            return

        self.lobby.lesen()

        if self.lobby.fehler:
            self.menue.meldung = self.lobby.fehler
            self.abbrechen()

        elif self.lobby.verbunden:
            self.start, self.lobby = self.lobby, None

    # ===== Zeichnen =====

    def haken(self, screen, x, y, name, an):

        rect = pygame.Rect(0, 0, 18, 16)
        rect.center = (x, y)
        self.menue.knopf(
            rect, "", lambda: turm_daten.schalte_geist(name)
        )

        if an:
            pygame.draw.lines(screen, (90, 230, 120), False, [
                (rect.x + 4, rect.centery), (rect.centerx - 1, rect.bottom - 4),
                (rect.right - 4, rect.y + 3)
            ], 4)

    def zeichnen(self, screen):

        menue = self.menue
        mitte = v.breite // 2

        def knopf(x, y, breite, text, aktion, farben=None):
            menue.knopf(
                pygame.Rect(x, y, breite, 46), text, aktion, farben=farben
            )

        menue_grafik.schild_text(
            screen,
            t("Zeit-Turm: Wer ist zuerst auf {} m? Start-Schild startet.")
            .format(turm_daten.ZIEL)
            if turm_daten.ist_zeit(self.code)
            else "Höhen-Turm: Wer kommt am höchsten? Start-Schild startet.",
            menue.klein, mitte, 180
        )
        code = (
            self.text + "_" if self.eingabe == "code" else self.code
        )
        menue_grafik.schild_text(
            screen, "Code: " + code, menue.schrift, mitte, 236, GOLD
        )
        name = (
            self.text + "_" if self.eingabe == "name" else eigener_name()
        )
        knopf(mitte + 300, 213, 270, t("Name: {}").format(name),
              lambda: self.tippe("name"))
        knopf(mitte - 570, 442, 270, "Neu: Höhe",
              lambda: self.waehle(turm_daten.neuer_code()))
        knopf(mitte - 280, 442, 270, "Neu: Zeit",
              lambda: self.waehle(turm_daten.neuer_code(zeit=True)))
        knopf(mitte + 10, 442, 270, "Code teilen", self.teile)
        knopf(mitte + 300, 442, 270, "Code eingeben",
              lambda: self.tippe("code"))

        # Bestenliste
        liste = turm_daten.rangliste(self.code, self.daten)

        if not liste:
            menue_grafik.schild_text(
                screen, "Noch kein Lauf mit diesem Code.", menue.klein,
                mitte, 340
            )

        # Hinter jedem Namen mit Geist ein Haken zum Ein- und Ausschalten
        mit_geist = {g["name"].casefold() for g in self.daten["fremde"]}

        if self.daten["geist"]:
            mit_geist.add(self.daten["geist"]["name"].casefold())

        aus = turm_daten.geister_aus()

        for i, platz in enumerate(liste):
            y = 272 + i * 29
            menue_grafik.umriss_text(
                screen,
                "%d. %s  %s" % (i + 1, platz["name"], turm_daten.wert_text(
                    self.code, platz["meter"], platz["zeit"]
                )),
                menue.klein, WEISS, mitte, y
            )

            if platz["name"].casefold() in mit_geist:
                self.haken(screen, mitte + 200, y, platz["name"],
                           platz["name"].casefold() not in aus)

        knopf(mitte - 340, 515, 320, "Geist verschicken", self.verschicke,
              menue_grafik.GRUEN)
        knopf(mitte + 20, 515, 320, "Geist laden", self.lade_geist,
              menue_grafik.GRUEN)

        # Live-Rennen
        menue_grafik.schild_text(
            screen, "Live-Rennen im selben WLAN", menue.klein, mitte, 595, GOLD
        )

        if self.lobby:
            text = (
                t("Warte auf den Mitspieler. Deine Adresse: {}").format(
                    self.adresse
                )
                if self.lobby.gastgeber else t("Suche das Rennen ...")
            )
            menue_grafik.umriss_text(
                screen, text, menue.klein, WEISS, mitte, 625
            )
            knopf(mitte - 160, 650, 320, "Abbrechen", self.abbrechen,
                  menue_grafik.ROT)
            return

        if self.eingabe == "ip":
            menue_grafik.umriss_text(
                screen,
                t("Adresse des Gastgebers: {}").format(self.text + "_"),
                menue.klein, WEISS, mitte, 660
            )
            return

        knopf(mitte - 500, 640, 320, "Rennen eröffnen", self.eroeffnen)
        knopf(mitte - 160, 640, 320, "Rennen suchen", self.beitreten)
        knopf(mitte + 180, 640, 320, "Adresse eingeben",
              lambda: self.tippe("ip"))
