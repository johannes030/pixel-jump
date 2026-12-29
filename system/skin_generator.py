# Foto zu Skin: macht aus einem Foto einen Pixel-Skin im Format von Spieler1.png.
# Start:  py -3.13 skin_generator.py  (oder mit Foto-Pfad dahinter)
# Alles läuft auf diesem Rechner, das Foto wird nirgends hingeschickt.
# Nur beim ersten Mal wird das Erkennungs-Modell heruntergeladen.

import hashlib
import os
import sys
import textwrap
import urllib.request

import sprache
from sprache import t

sprache.aus_datei()


# Verständliche Meldung, wenn etwas fehlt
def fehler_beenden(text):

    print(text)

    try:
        import tkinter
        from tkinter import messagebox

        fenster = tkinter.Tk()
        fenster.withdraw()
        messagebox.showerror("Skin-Generator", text)
        fenster.destroy()
    except Exception:
        pass

    sys.exit(1)


try:
    import numpy as np
    import pygame
    from ai_edge_litert.interpreter import Interpreter
except ImportError as fehler:
    fehler_beenden(
        t("Es fehlt ein Paket: {}\n\nBitte installieren mit:\n").format(
            fehler.name
        ) +
        "py -3.13 -m pip install pygame numpy ai-edge-litert"
    )

from helfer import pfad
from orte import SKINS
import skin_namen

VORLAGE = "Spieler1.png"

MODELL_URL = (
    "https://storage.googleapis.com/mediapipe-models/image_segmenter/"
    "selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"
)
MODELL_PRUEFSUMME = (
    "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0"
)
MODELL_DATEI = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "PixelJump",
    "selfie_multiclass.tflite"
)

# Klassen, die das Modell unterscheidet
HINTERGRUND, HAARE, KOERPERHAUT, GESICHT, KLEIDUNG, SONSTIGES = range(6)

# Die Figur aus Spieler1.png als Raster von 24 x 24 Kästchen.
# Nur die Form, keine Farben. "." ist durchsichtig.
# H/h Haare   S/s Haut   E Auge   T/t Oberteil   A/a Ärmel unten
# M Hand      P Hose     L Bein unten            B Schuh
RASTER = 24
FORM_ZEILE = 6      # erste Zeile der Figur
FORM_SPALTE = 7     # erste Spalte der Figur
FORM = [
    "...HHHHH..",
    ".HHHHHHHH.",
    "HHHhhhhhHH",
    "HHhhssshhh",
    "hHhsSSSsh.",
    ".hsSESSE..",
    "..sSSSSS..",
    "..sSSSSS..",
    "..ttTTTt..",
    ".tTTTTTTt.",
    ".aTTTTTTa.",
    ".aTTTTTTa.",
    ".MPPPPPPM.",
    "...P..P...",
    "...L..L...",
    "...B..B...",
]


# ---------- Foto laden ----------

# Handyfotos merken sich die Drehung nur als Zahl in der Datei
def exif_drehung(datei):

    with open(datei, "rb") as f:
        daten = f.read(131072)

    start = daten.find(b"Exif\x00\x00")

    if not daten.startswith(b"\xff\xd8") or start < 0:
        return 1

    tiff = daten[start + 6:]
    ordnung = "little" if tiff[:2] == b"II" else "big"

    def zahl(ab, laenge):
        return int.from_bytes(tiff[ab:ab + laenge], ordnung)

    ifd = zahl(4, 4)

    for i in range(zahl(ifd, 2)):
        eintrag = ifd + 2 + i * 12

        if zahl(eintrag, 2) == 0x0112:
            return zahl(eintrag + 8, 2)

    return 1


# Keine echte Bilddatei darf an pygame gehen: das kann abstürzen
def pruefe_bilddatei(datei):

    with open(datei, "rb") as f:
        anfang = f.read(12)

    echt = (
        anfang.startswith((b"\x89PNG", b"\xff\xd8\xff", b"BM"))
        or (anfang[:4] == b"RIFF" and anfang[8:12] == b"WEBP")
    )

    if not echt:
        raise ValueError(
            "Das ist kein lesbares Bild. Bitte JPG, PNG, BMP oder WEBP."
        )


def foto_laden(datei):

    pruefe_bilddatei(datei)
    bild = pygame.image.load(datei)

    # Verkleinern reicht für die Erkennung und geht schneller
    breite, hoehe = bild.get_size()
    faktor = min(1, 1200 / max(breite, hoehe))
    flaeche = pygame.Surface((breite, hoehe), 0, 32)
    flaeche.fill((255, 255, 255))
    flaeche.blit(bild, (0, 0))
    flaeche = pygame.transform.smoothscale(
        flaeche,
        (max(1, int(breite * faktor)), max(1, int(hoehe * faktor)))
    )

    drehung = exif_drehung(datei)
    winkel = {3: 180, 4: 180, 5: 270, 6: 270, 7: 90, 8: 90}

    if drehung in (2, 4, 5, 7):
        flaeche = pygame.transform.flip(flaeche, True, False)

    if drehung in winkel:
        flaeche = pygame.transform.rotate(flaeche, winkel[drehung])

    return flaeche


# ---------- Person erkennen ----------

def modell_laden():

    if not os.path.exists(MODELL_DATEI):
        print("Lade das Erkennungs-Modell (einmalig, 16 MB) ...")
        os.makedirs(os.path.dirname(MODELL_DATEI), exist_ok=True)

        with urllib.request.urlopen(MODELL_URL, timeout=60) as antwort:
            daten = antwort.read()

        if hashlib.sha256(daten).hexdigest() != MODELL_PRUEFSUMME:
            raise ValueError("Das heruntergeladene Modell ist fehlerhaft.")

        with open(MODELL_DATEI + ".teil", "wb") as f:
            f.write(daten)

        os.replace(MODELL_DATEI + ".teil", MODELL_DATEI)

    with open(MODELL_DATEI, "rb") as f:
        modell = Interpreter(model_content=f.read())

    modell.allocate_tensors()
    return modell


# Gibt für jeden Bildpunkt an, wie sicher jede Klasse ist (Feld [y, x, 6])
def klassen_werte(modell, bild):

    breite, hoehe = bild.get_size()
    seite = max(breite, hoehe)

    # Quadratisch auffüllen, damit nichts verzerrt wird
    quadrat = pygame.Surface((seite, seite), 0, 32)
    quadrat.fill((127, 127, 127))
    links = (seite - breite) // 2
    oben = (seite - hoehe) // 2
    quadrat.blit(bild, (links, oben))
    klein = pygame.transform.smoothscale(quadrat, (256, 256))

    eingabe = pygame.surfarray.array3d(klein).swapaxes(0, 1)
    eingabe = eingabe.astype(np.float32)[None] / 255

    modell.set_tensor(modell.get_input_details()[0]["index"], eingabe)
    modell.invoke()
    ausgabe = modell.get_tensor(modell.get_output_details()[0]["index"])[0]

    werte = np.exp(ausgabe - ausgabe.max(axis=2, keepdims=True))
    werte /= werte.sum(axis=2, keepdims=True)

    ys = (np.arange(hoehe) + oben) * 256 // seite
    xs = (np.arange(breite) + links) * 256 // seite
    return werte[ys][:, xs]


def klassen_bestimmen(modell, bild):

    return klassen_werte(modell, bild).argmax(axis=2)


# Hohe Bilder zusätzlich in Stücken ansehen: Beine werden viel genauer
def klassen_genau(modell, bild):

    werte = klassen_werte(modell, bild)
    breite, hoehe = bild.get_size()

    if hoehe > breite * 1.4:
        stueck = max(int(hoehe * 0.55), breite)
        summe = np.zeros_like(werte)
        anzahl = np.zeros((hoehe, 1, 1), np.float32)

        for oben in (0, (hoehe - stueck) // 2, hoehe - stueck):
            teil = bild.subsurface((0, oben, breite, stueck)).copy()
            summe[oben:oben + stueck] += klassen_werte(modell, teil)
            anzahl[oben:oben + stueck] += 1

        werte = (werte + summe / np.maximum(anzahl, 1)) / 2

    return werte.argmax(axis=2)


# Maske am Rand um "schritte" Bildpunkte schrumpfen
def schrumpfen(maske, schritte):

    for _ in range(schritte):
        neu = maske.copy()
        neu[1:] &= maske[:-1]
        neu[:-1] &= maske[1:]
        neu[:, 1:] &= maske[:, :-1]
        neu[:, :-1] &= maske[:, 1:]
        maske = neu

    return maske


# Wandreste und Schatten am Rand entfernen: Punkte, die viel eher wie der
# Hintergrund daneben aussehen als wie das Innere der Person
def rand_saeubern(ausschnitt, klassen):

    punkte = pygame.surfarray.array3d(ausschnitt).swapaxes(0, 1).astype(np.float32)
    maske = klassen != HINTERGRUND
    hoehe, breite = maske.shape
    zelle = max(16, max(hoehe, breite) // 12)
    tiefe = max(3, max(hoehe, breite) // 45)
    rand = maske & ~schrumpfen(maske, tiefe)
    weg = np.zeros(maske.shape, bool)

    for y in range(0, hoehe, zelle):
        for x in range(0, breite, zelle):
            hier = (slice(y, y + zelle), slice(x, x + zelle))
            drumherum = (slice(max(0, y - zelle), y + 2 * zelle),
                         slice(max(0, x - zelle), x + 2 * zelle))
            hinten = ~maske[drumherum]

            if hinten.sum() < 20 or not rand[hier].any():
                continue

            farbe_hinten = np.median(punkte[drumherum][hinten], axis=0)
            abstand_hinten = np.abs(punkte[hier] - farbe_hinten).sum(axis=2)

            # Haare und Gesicht bleiben, wie sie sind
            for klasse in (KOERPERHAUT, KLEIDUNG, SONSTIGES):
                gleiche = klassen[drumherum] == klasse
                innen = gleiche & ~rand[drumherum]

                if innen.sum() < 20:
                    innen = gleiche

                if not innen.any():
                    continue

                farbe_innen = np.median(punkte[drumherum][innen], axis=0)
                abstand_innen = np.abs(punkte[hier] - farbe_innen).sum(axis=2)

                weg[hier] |= (
                    rand[hier]
                    & (klassen[hier] == klasse)
                    & (abstand_hinten < 60)
                    & (abstand_hinten < abstand_innen * 0.6)
                )

    return np.where(weg, HINTERGRUND, klassen)


# Bei mehreren Leuten zählt nur die größte Fläche
def groesste_person(maske):

    schritt = max(1, max(maske.shape) // 200)
    klein = maske[::schritt, ::schritt]
    besucht = np.zeros(klein.shape, bool)
    beste = []

    for start in zip(*np.nonzero(klein)):

        if besucht[start]:
            continue

        besucht[start] = True
        teil = [start]

        for y, x in teil:  # die Liste wächst beim Durchlaufen
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if (0 <= ny < klein.shape[0] and 0 <= nx < klein.shape[1]
                        and klein[ny, nx] and not besucht[ny, nx]):
                    besucht[ny, nx] = True
                    teil.append((ny, nx))

        if len(teil) > len(beste):
            beste = teil

    ergebnis = np.zeros(klein.shape, bool)

    for punkt in beste:
        ergebnis[punkt] = True

    gross = ergebnis.repeat(schritt, 0).repeat(schritt, 1)
    return maske & gross[:maske.shape[0], :maske.shape[1]]


# Sucht die Person und gibt (Ausschnitt, Klassen) zurück
def person_erkennen(modell, bild):

    klassen = klassen_bestimmen(modell, bild)
    maske = groesste_person(klassen != HINTERGRUND)

    if maske.sum() < maske.size * 0.01:
        raise ValueError("Keine Person auf dem Foto erkannt.")

    # Zweiter Durchgang nur mit dem Ausschnitt ist viel genauer
    ys, xs = np.nonzero(maske)
    rand = int(max(np.ptp(ys), np.ptp(xs)) * 0.08) + 2
    kasten = pygame.Rect(
        xs.min() - rand, ys.min() - rand,
        np.ptp(xs) + 2 * rand, np.ptp(ys) + 2 * rand
    ).clip(bild.get_rect())

    ausschnitt = bild.subsurface(kasten).copy()
    klassen = rand_saeubern(ausschnitt, klassen_genau(modell, ausschnitt))
    maske = groesste_person(klassen != HINTERGRUND)
    klassen = np.where(maske, klassen, HINTERGRUND)

    return ausschnitt, klassen


# ---------- Farben ----------

# Die häufigste Farbe, damit Muster keinen Farbmatsch ergeben
def haupt_farbe(punkte):

    grob = punkte // 32
    nummern = grob[:, 0] * 64 + grob[:, 1] * 8 + grob[:, 2]
    haeufig = np.bincount(nummern.astype(int)).argmax()
    mitte = np.median(punkte[nummern == haeufig], axis=0)
    nah = punkte[np.abs(punkte - mitte).sum(axis=1) < 60]

    if len(nah) == 0:
        nah = punkte

    return tuple(int(w) for w in np.median(nah, axis=0))


# Farbe von Kleidung: Schatten in den Falten zählen nicht mit
def stoff_farbe(punkte):

    licht = punkte @ np.array([0.3, 0.6, 0.1])
    hell = punkte[licht >= np.percentile(licht, 35)]
    return haupt_farbe(hell)


def helligkeit(farbe):

    return 0.3 * farbe[0] + 0.6 * farbe[1] + 0.1 * farbe[2]


def mischen(farbe, faktor, plus=0):

    return tuple(max(0, min(255, int(w * faktor + plus))) for w in farbe)


# Schattenfarbe; bei fast Schwarz wird stattdessen aufgehellt
def schatten(farbe, faktor=0.78):

    if helligkeit(farbe) < 40:
        return mischen(farbe, 1, 18)

    return mischen(farbe, faktor)


# Dunkle Jeans sollen im kleinen Bild blau bleiben und nicht schwarz wirken
def jeans_aufhellen(farbe):

    rot, gruen, blau = farbe

    # Nur echtes Blau: sonst würde fast Schwarz plötzlich lila
    if blau - rot >= 12 and blau > gruen >= rot and helligkeit(farbe) < 65:
        faktor = min(1.7, 65 / max(1, helligkeit(farbe)))
        return mischen(farbe, faktor)

    return farbe


# Oberkante und Seiten des Kopfes (Zeile, Spalte)
KAPPE = (
    [(1, x) for x in range(2, 9)] + [(2, x) for x in range(1, 9)]
    + [(3, 1), (3, 2), (4, 1)]
)

# Die Haarform vom Foto auf das Raster der Figur übertragen. Maßstab ist
# das Gesicht, dadurch bleiben lange Haare lang und kurze kurz.
# Gibt Kästchen (Zeile, Spalte) -> "H" (dunkel) oder "h" (hell) zurück
def haare_uebertragen(punkte, klassen):

    haare = klassen == HAARE
    gesicht_y, gesicht_x = np.nonzero(klassen == GESICHT)
    oben, unten = np.percentile(gesicht_y, (2, 98))
    links, rechts = np.percentile(gesicht_x, (2, 98))

    # Zu wenig Haar: Glatze
    if haare.sum() < 0.08 * len(gesicht_y):
        return {}

    # So viele Bildpunkte entsprechen einem Kästchen
    hoch = max(8, unten - oben) / 5      # Gesicht: Zeile 3 bis 8
    breit = max(6, rechts - links) / 6   # Gesicht: Spalte 2 bis 8
    mitte = (links + rechts) / 2

    licht = punkte @ np.array([0.3, 0.6, 0.1])
    mittel = np.median(licht[haare])
    zellen = {}

    # Nur so weit, wie man auch im Skin-Maler zeichnen kann
    for y in range(-3, 15):
        for x in range(-2, 12):
            y1 = int(unten + (y - 8) * hoch)
            x1 = int(mitte + (x - 5) * breit)
            ys = slice(max(0, y1), max(0, int(y1 + hoch) + 1))
            xs = slice(max(0, x1), max(0, int(x1 + breit) + 1))
            feld = haare[ys, xs]

            if feld.size and feld.mean() >= 0.35:
                hell = np.median(licht[ys, xs][feld]) > mittel
                zellen[y, x] = "h" if hell else "H"

    # Auch ganz kurze Haare bedecken den Kopf oben
    for ort in KAPPE:
        zellen.setdefault(ort, "H")

    # Einzelne verirrte Kästchen weglassen
    zellen = {
        (y, x): z for (y, x), z in zellen.items()
        if any(n in zellen for n in
               ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    }

    # Dunkler Rand wie bei den anderen Figuren
    for (y, x) in zellen:
        if any(n not in zellen for n in ((y - 1, x), (y, x - 1), (y, x + 1))):
            zellen[y, x] = "H"

    return zellen


# Langes Kleid oder Rock: unten durchgehend Stoff, keine Lücke zwischen Beinen
def ist_kleid(klassen, unten, f):

    reihen = 0
    ohne_luecke = 0

    for y in range(int(unten + 3.3 * f), int(unten + 4.6 * f)):

        if y >= klassen.shape[0]:
            break

        stoff = np.nonzero(klassen[y] == KLEIDUNG)[0]

        if len(stoff) < 0.6 * f:
            continue

        reihen += 1
        ohne_luecke += len(stoff) > 0.93 * (stoff[-1] - stoff[0] + 1)

    return reihen > f * 0.6 and ohne_luecke > 0.85 * reihen


# Liest die Farben und ein paar Merkmale der Person aus
def farben_lesen(ausschnitt, klassen):

    punkte = pygame.surfarray.array3d(ausschnitt).swapaxes(0, 1).astype(int)
    hoehe = klassen.shape[0]
    zeile = np.arange(hoehe)[:, None]
    hinweise = []

    gesicht = klassen == GESICHT

    if gesicht.sum() < 60:
        raise ValueError(
            "Kein Gesicht erkannt. Bitte ein Foto nehmen, auf dem man "
            "das Gesicht gut sieht."
        )

    gesicht_ys = np.nonzero(gesicht)[0]
    oben, unten = np.percentile(gesicht_ys, (2, 98))
    f = max(8, unten - oben)    # Höhe des Gesichts als Maßstab
    genug = max(20, f * f * 0.06)

    innen = schrumpfen(klassen != HINTERGRUND, max(2, int(f * 0.08)))

    # Klasse in einem Höhenbereich (gemessen in Gesichtshöhen ab Kinn)
    def bereich(klasse, von, bis):
        return ((klassen == klasse) & innen
                & (zeile >= unten + von * f) & (zeile < unten + bis * f))

    farben = {}
    # Schatten, Augen und Bart sollen die Haut nicht dunkler machen
    licht = punkte[gesicht] @ np.array([0.3, 0.6, 0.1])
    unten_grenze, oben_grenze = np.percentile(licht, (50, 92))
    heller = punkte[gesicht][(licht >= unten_grenze) & (licht <= oben_grenze)]
    haut = tuple(int(w) for w in np.median(heller, axis=0))
    farben["haut"] = haut

    # Sonnenbrillen teilen ein Gesicht: erst weit auseinander zählt doppelt
    erstes = groesste_person(gesicht)
    rest = gesicht & ~erstes

    if rest.sum() > max(genug, erstes.sum() * 0.4):
        zweites = groesste_person(rest)
        abstand = np.hypot(*(
            np.mean(np.nonzero(erstes), axis=1)
            - np.mean(np.nonzero(zweites), axis=1)
        ))
    else:
        abstand = 0

    if abstand > 1.8 * np.sqrt(erstes.sum()):
        hinweise.append("Mehrere Gesichter: bitte nur eine Person aufs Foto")

    # Haare, sonst Mütze, sonst Glatze
    haare = klassen == HAARE
    kopfbedeckung = (klassen == SONSTIGES) & (zeile < oben + 0.2 * f)

    if haare.sum() >= genug:
        farben["haare"] = haupt_farbe(punkte[haare])
    elif kopfbedeckung.sum() >= genug:
        farben["haare"] = haupt_farbe(punkte[kopfbedeckung])
        hinweise.append("Kopfbedeckung statt Haare übernommen")
    else:
        farben["haare"] = mischen(haut, 0.9)
        hinweise.append("Kaum Haare gefunden")

    # Oberteil
    oberteil = bereich(KLEIDUNG, 0.2, 1.8)

    if oberteil.sum() < genug:
        oberteil = klassen == KLEIDUNG

    if oberteil.sum() >= genug:
        farben["oberteil"] = stoff_farbe(punkte[oberteil])
    else:
        farben["oberteil"] = (120, 120, 130)
        hinweise.append("Oberteil nicht sichtbar: Grau genommen")

    arm_haut = bereich(KOERPERHAUT, 0.7, 2.2).sum()
    kurze_aermel = arm_haut > 0.15 * bereich(KLEIDUNG, 0.7, 2.2).sum() + genug

    # Hose
    hose = bereich(KLEIDUNG, 3.1, 4.8)
    bein_haut = bereich(KOERPERHAUT, 3.6, 5.5)
    kurze_hose = False

    if hose.sum() >= genug:
        farben["hose"] = jeans_aufhellen(stoff_farbe(punkte[hose]))
        kurze_hose = bein_haut.sum() > max(genug, hose.sum() * 0.4)
    else:
        farben["hose"] = (50, 55, 75)
        hinweise.append("Hose nicht sichtbar: Dunkelblau genommen")

    # Schuhe nur, wenn die Person ganz im Bild ist
    person_ys = np.nonzero(klassen != HINTERGRUND)[0]
    fuss = person_ys.max()
    schuhe = (klassen != HINTERGRUND) & (zeile > fuss - 0.25 * f)

    if fuss < hoehe - 3 and fuss - unten > 5 * f and schuhe.sum() >= 10:
        farben["schuhe"] = haupt_farbe(punkte[schuhe])
    else:
        farben["schuhe"] = (25, 22, 22)
        hinweise.append("Schuhe nicht sichtbar: Schwarz genommen")

    merkmale = {
        "kurze_aermel": bool(kurze_aermel),
        "kurze_hose": bool(kurze_hose),
        "haare": haare_uebertragen(punkte, klassen),
        "kleid": (
            bool(ist_kleid(klassen, unten, f))
            and not kurze_hose
            and sum(abs(a - b) for a, b in
                    zip(farben["oberteil"], farben["hose"])) < 90
        )
    }
    return farben, merkmale, hinweise


# ---------- Skin bauen ----------

def skin_bauen(farben, merkmale, groesse):

    haare = farben["haare"]
    haut = farben["haut"]
    oberteil = farben["oberteil"]
    hose = farben["hose"]

    if helligkeit(haare) < 40:
        haare_dunkel, haare_hell = haare, mischen(haare, 1, 18)
    else:
        haare_dunkel, haare_hell = mischen(haare, 0.7), haare

    palette = {
        "H": haare_dunkel,
        "h": haare_hell,
        "S": haut,
        "s": schatten(haut),
        "M": haut,
        "E": (38, 24, 22) if helligkeit(haut) > 70 else (8, 4, 4),
        "T": oberteil,
        "t": schatten(oberteil),
        "A": oberteil,
        "a": haut if merkmale["kurze_aermel"] else schatten(oberteil),
        "P": hose,
        "L": haut if merkmale["kurze_hose"] else hose,
        "B": farben["schuhe"]
    }

    # Feld (Zeile, Spalte) -> Zeichen; die Figur schaut nach rechts
    form = {
        (y, x): zeichen
        for y, zeile in enumerate(FORM)
        for x, zeichen in enumerate(zeile)
        if zeichen != "."
    }
    # Erst ein runder kahler Kopf, darauf kommen die Haare vom Foto
    for ort, zeichen in list(form.items()):
        if zeichen in "Hh":
            del form[ort]

    for y, von, bis in ((1, 2, 9), (2, 1, 9), (3, 1, 9), (4, 1, 9),
                        (5, 2, 8), (6, 2, 8), (7, 2, 8)):
        for x in range(von, bis):
            if (y, x) not in form:
                form[y, x] = "S"

    if merkmale["kleid"]:
        for y, spalten in ((12, range(2, 8)), (13, range(2, 8)),
                           (14, range(2, 8))):
            for x in spalten:
                form[y, x] = "P"

    for (y, x), zeichen in merkmale["haare"].items():
        # Augen und untere Gesichtshälfte bleiben frei
        if not (4 <= y <= 7 and 3 <= x <= 7):
            form[y, x] = zeichen

    breite, hoehe = groesse
    skin = pygame.Surface(groesse, pygame.SRCALPHA)

    for (y, x), zeichen in form.items():
        x1 = round((FORM_SPALTE + x) * breite / RASTER)
        x2 = round((FORM_SPALTE + x + 1) * breite / RASTER)
        y1 = round((FORM_ZEILE + y) * hoehe / RASTER)
        y2 = round((FORM_ZEILE + y + 1) * hoehe / RASTER)
        skin.fill(palette[zeichen], (x1, y1, x2 - x1, y2 - y1))

    return skin


# Alles zusammen: Foto-Datei -> (Foto, Skin, Hinweise)
def skin_aus_foto(modell, datei):

    foto = foto_laden(datei)
    ausschnitt, klassen = person_erkennen(modell, foto)
    farben, merkmale, hinweise = farben_lesen(ausschnitt, klassen)
    groesse = pygame.image.load(pfad(VORLAGE)).get_size()

    return foto, skin_bauen(farben, merkmale, groesse), hinweise


# ---------- Fenster ----------

def foto_waehlen():

    import tkinter
    from tkinter import filedialog

    fenster = tkinter.Tk()
    fenster.withdraw()
    fenster.attributes("-topmost", True)
    datei = filedialog.askopenfilename(
        parent=fenster,
        title=t("Foto wählen"),
        filetypes=[
            (t("Bilder"), "*.jpg *.jpeg *.png *.bmp *.webp"),
            (t("Alle Dateien"), "*.*")
        ]
    )
    fenster.destroy()
    return datei


# Kariertes Feld mit einem Bild darin
def feld_zeichnen(screen, rect, bild):

    for y in range(rect.top, rect.bottom, 20):
        for x in range(rect.left, rect.right, 20):
            hell = (x - rect.left + y - rect.top) // 20 % 2
            screen.fill(
                (200, 200, 205) if hell else (170, 170, 178),
                pygame.Rect(x, y, 20, 20).clip(rect)
            )

    if bild is None:
        return

    breite, hoehe = bild.get_size()
    faktor = min(rect.width / breite, rect.height / hoehe)
    klein = pygame.transform.scale(
        bild,
        (max(1, int(breite * faktor)), max(1, int(hoehe * faktor)))
    )
    screen.blit(klein, klein.get_rect(center=rect.center))


def main():

    pygame.init()
    screen = pygame.display.set_mode((1000, 700))
    pygame.display.set_caption(t("Pixel Jump - Foto zu Skin"))
    schrift = pygame.font.SysFont("segoeui", 20)
    uhr = pygame.time.Clock()

    knopf_foto = pygame.Rect(30, 630, 220, 46)
    feld_name = pygame.Rect(270, 630, 360, 46)
    knopf_speichern = pygame.Rect(650, 630, 220, 46)
    name = ""
    tippt = False
    # Skin erzeugt, aber noch nicht gespeichert; schon einmal gewarnt?
    ungespeichert = False
    gewarnt = False

    modell = None
    foto = None
    skin = None
    meldung = ["Wähle ein Foto, am besten von vorne und mit ganzem Körper."]
    datei = sys.argv[1] if len(sys.argv) > 1 else ""

    def text(inhalt, x, y, farbe=(255, 255, 255)):
        screen.blit(schrift.render(t(inhalt), True, farbe), (x, y))

    def zeichnen():

        screen.fill((25, 30, 60))

        # Die Figur ohne den leeren Rand zeigen, damit sie groß ist
        figur = None

        if skin is not None:
            kasten = skin.get_bounding_rect()
            seite = int(max(kasten.size) * 1.1)
            figur = pygame.Surface((seite, seite), pygame.SRCALPHA)
            figur.blit(skin, ((seite - kasten.width) // 2,
                              (seite - kasten.height) // 2), kasten)

        for x, titel, bild in ((30, "Dein Foto", foto),
                               (510, "Deine Figur", figur)):
            text(titel, x, 12, (255, 215, 0))
            feld_zeichnen(screen, pygame.Rect(x, 45, 460, 500), bild)

        # Lange Meldungen umbrechen
        zeilen = [z for m in meldung for z in textwrap.wrap(t(m), 90)]

        for i, zeile in enumerate(zeilen[:3]):
            text(zeile, 30, 550 + i * 25)

        pygame.draw.rect(screen, (70, 110, 200), knopf_foto, border_radius=8)
        pygame.draw.rect(
            screen,
            (60, 150, 80) if skin else (90, 90, 100),
            knopf_speichern,
            border_radius=8
        )
        text("Foto wählen (F)", knopf_foto.x + 40, knopf_foto.y + 9)
        pygame.draw.rect(screen, (15, 17, 28), feld_name)
        pygame.draw.rect(
            screen, (255, 215, 0) if tippt else (150, 160, 200), feld_name, 2
        )
        inhalt = name + ("_" if tippt else "")
        text(
            inhalt or "Name für den Skin", feld_name.x + 10, feld_name.y + 9,
            (255, 255, 255) if inhalt else (130, 135, 165)
        )
        text("Speichern (Enter)", knopf_speichern.x + 30, knopf_speichern.y + 9)
        text("ESC: schließen", 830, 12, (150, 160, 200))
        pygame.display.flip()

    while True:

        waehlen = False
        speichern = False
        schliessen = False

        for event in pygame.event.get():

            if event.type == pygame.QUIT:
                schliessen = True

            if event.type == pygame.KEYDOWN:
                if event.key in (pygame.K_RETURN, pygame.K_KP_ENTER) or (
                    event.key == pygame.K_s and event.mod & pygame.KMOD_CTRL
                ):
                    speichern = True
                elif tippt:
                    if event.key == pygame.K_BACKSPACE:
                        name = name[:-1]
                    elif event.key == pygame.K_ESCAPE:
                        tippt = False
                elif event.key == pygame.K_ESCAPE:
                    schliessen = True
                else:
                    waehlen |= event.key == pygame.K_f

            if event.type == pygame.TEXTINPUT and tippt:
                neu = "".join(z for z in event.text if skin_namen.erlaubt(z))
                name = (name + neu)[:skin_namen.MAX_LAENGE]

            if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                waehlen |= knopf_foto.collidepoint(event.pos)
                speichern |= knopf_speichern.collidepoint(event.pos)
                tippt = feld_name.collidepoint(event.pos)

        # Wie im Maler: Ungespeichertes geht erst beim zweiten Mal verloren
        if schliessen:

            if not ungespeichert or gewarnt:
                pygame.quit()
                return

            gewarnt = True
            meldung = ["Nicht gespeichert! Nochmal schließen = weg."]

        if waehlen:
            datei = foto_waehlen()

        if datei:
            meldung = ["Erkenne Person ..."]
            zeichnen()

            try:
                if modell is None:
                    modell = modell_laden()

                foto, skin, hinweise = skin_aus_foto(modell, datei)
                meldung = ["Fertig! Gib dem Skin unten einen Namen."] + hinweise
                ungespeichert = True
                gewarnt = False
                # Neues Foto, neuer Name
                name = ""
                tippt = True
            except Exception as fehler:
                foto = skin = None
                ungespeichert = False
                meldung = [t("Fehler: {}").format(t(str(fehler)))]
                print(meldung[0])

            datei = ""

        if speichern and skin is not None:
            datei_neu, grund = skin_namen.pruefe(name)

            if datei_neu is None:
                meldung = [grund]
                tippt = True
            else:
                try:
                    pygame.image.save(skin, os.path.join(SKINS, datei_neu))
                    skin_namen.merke(datei_neu)
                    meldung = [t("Gespeichert: {}").format(datei_neu)]
                    tippt = False
                    ungespeichert = False
                except (pygame.error, OSError) as fehler:
                    meldung = [t("Speichern ging nicht: {}").format(fehler)]

        zeichnen()
        uhr.tick(30)


if __name__ == "__main__":
    main()
