# Alles Schöne fürs Menü: Blöcke im Stil der Schilder, lesbare Schrift,
# Level-Bilder und die springende Figur im Endlos-Modus.
# Nur Schmuck, ohne Spiellogik.

import pygame
import variabel as v

from helfer import lade_bild
from himmel import Himmel
from plattform import BILD_AUSSCHNITT, Plattform, lade_textur
from sprache import t

# Blockfarben wie auf den Schildern: (Fläche, helle Kante, dunkle Kante)
STEIN = ((74, 85, 104), (135, 150, 172), (45, 55, 72))
ORANGE = ((236, 150, 14), (255, 218, 70), (180, 100, 12))
GRUEN = ((26, 156, 74), (100, 225, 135), (18, 106, 54))
ROT = ((200, 38, 40), (240, 90, 90), (140, 25, 30))

WEISS = (255, 255, 255)
SCHATTEN = (25, 28, 45)

# Mindestens so breit ist der Ausschnitt eines Levels in einem Level-Bild
AUSSCHNITT_BREITE = 1000
# Diese Plattformen machen einen Ausschnitt sehenswert
BESONDERE = ("eis", "beweglich", "fallend", "stacheln")


# Ein Rechteck mit ausgesparten Ecken, wie die Schilder
def stufenecken(screen, farbe, rect, stufe):

    pygame.draw.rect(screen, farbe, rect.inflate(-2 * stufe, 0))
    pygame.draw.rect(screen, farbe, rect.inflate(0, -2 * stufe))


# Ein Pixel-Block: dunkler Rand, oben und links hell, unten und rechts dunkel
def klotz(screen, rect, farben, stufe=5, heller=False):

    flaeche, hell, dunkel = (
        tuple(min(255, c + 22) for c in f) if heller else f
        for f in farben
    )
    rand = tuple(c // 2 for c in dunkel)

    stufenecken(screen, rand, rect, stufe)
    innen = rect.inflate(-2 * stufe, -2 * stufe)
    screen.fill(dunkel, innen)
    screen.fill(
        hell, (innen.x, innen.y, innen.width - stufe, innen.height - stufe)
    )
    screen.fill(flaeche, innen.inflate(-2 * stufe, -2 * stufe))


# Text mit Schatten; "ort" ist z. B. center=(x, y) oder midtop=(x, y)
def schreiben(screen, text, schrift, farbe=WEISS, **ort):

    bild = schrift.render(text, True, farbe)
    rect = bild.get_rect(**ort)
    screen.blit(schrift.render(text, True, SCHATTEN), rect.move(2, 2))
    screen.blit(bild, rect)


# Text mit dunklem Umriss: lesbar direkt auf Himmel und Erde
def umriss_text(screen, text, schrift, farbe, x, y):

    bild = schrift.render(t(text), True, farbe)
    rand = schrift.render(t(text), True, SCHATTEN)
    rect = bild.get_rect(midtop=(x, y))

    for dx in (-2, 0, 2):
        for dy in (-2, 0, 2):
            screen.blit(rand, rect.move(dx, dy))

    screen.blit(bild, rect)


# Ein kleines Schild mit Text, so breit wie der Text
def schild_text(screen, text, schrift, x, y, farbe=WEISS, farben=STEIN):

    rect = pygame.Rect(0, 0, schrift.size(t(text))[0] + 44, 36)
    rect.center = (x, y)
    klotz(screen, rect, farben, 4)
    schreiben(screen, t(text), schrift, farbe, center=rect.center)


# Nur einmal angelegt: Himmel für die Level-Bilder
_himmel = None


# Der Ausschnitt, der das Level am besten zeigt: (Plattform, auf der die
# Figur steht, linker Rand, untere Kante als Höhe über dem Boden)
def bester_ausschnitt(platten, breite, hoehe):

    # Je häufiger eine besondere Art im Level ist, desto mehr zählt sie:
    # sie ist die Idee des Levels
    typen = [p["typ"] for p in platten]
    gewicht = {
        typ: 1 + 6 * typen.count(typ) / len(typen) if typ in BESONDERE else 1
        for typ in set(typen)
    }

    def wert(kandidat):

        figur, links, unten = kandidat
        drin = [
            p for p in platten
            if links <= p["x"] and p["x"] + p["breite"] <= links + breite
            and unten + 20 <= p["hoehe"] <= unten + hoehe - 40
        ]

        return (
            sum(gewicht[p["typ"]] for p in drin)
            + 3 * len({p["typ"] for p in drin})
        )

    kandidaten = []

    for p in platten:

        if p["typ"] == "stacheln":
            continue

        mitte = p["x"] + p["breite"] // 2

        # Die Figur links, mittig oder rechts, unten oder weiter oben
        for anteil in (0.2, 0.5, 0.8):
            links = max(0, min(v.breite - breite, int(mitte - breite * anteil)))

            for abstand in (60, hoehe // 3):
                unten = p["hoehe"] - abstand

                # Die Figur muss ganz ins Bild passen
                if unten + hoehe >= p["hoehe"] + 140:
                    kandidaten.append((p, links, unten))

    if not kandidaten:
        p = platten[0]
        return p, 0, p["hoehe"] - 60

    return max(kandidaten, key=wert)


# Ein echtes, typisches Stück vom Level, mit den Texturen des Spiels;
# bei None (kaputt) ein Fragezeichen
def level_bild(level, groesse, schrift):

    global _himmel

    if _himmel is None:
        _himmel = Himmel()

    # Ohne Schmetterlinge: die wären verkleinert nur Krümel
    _himmel.zuruecksetzen()
    _himmel.schmetterlinge = []

    platten = [] if level is None else level["plattformen"]

    if not platten:
        welt = pygame.Surface((v.breite, v.hoehe))
        _himmel.zeichnen(welt)
        bild = pygame.transform.smoothscale(
            welt.subsurface((0, 0, v.breite, v.boden_y)), groesse
        )
        schreiben(
            bild, "?", schrift,
            center=(groesse[0] // 2, groesse[1] // 2)
        )
        return bild

    # Bei niedrigen Bildern breiter ausschneiden, damit die Figur ganz
    # zu sehen ist (dafür braucht es etwa 340 Pixel Höhe)
    breite = max(AUSSCHNITT_BREITE, 340 * groesse[0] // groesse[1])
    breite = min(breite, v.breite)
    hoehe = min(breite * groesse[1] // groesse[0], v.boden_y)

    platz, links, unten = bester_ausschnitt(platten, breite, hoehe)

    # Ganz unten: mit Grasboden
    if unten < 120:
        unten = -45

    # So verschieben, dass der Ausschnitt oben im Zeichenbrett liegt
    welt = pygame.Surface((v.breite, v.hoehe))
    kamera = max(0, unten + hoehe - v.boden_y)
    _himmel.kamera = kamera
    _himmel.meter = kamera / v.pixel_pro_meter
    _himmel.zeichnen(welt)

    for p in platten:
        y = v.boden_y - p["hoehe"] + kamera

        if -100 < y < v.hoehe:
            Plattform(
                p["x"], y, p["breite"], v.plattform_dicke, p["typ"],
                checkpoint=p["typ"] == "ziel"
            ).zeichnen(welt)

    stand = v.boden_y - platz["hoehe"] + kamera
    figur = lade_bild(v.skin)
    fuss = figur.get_height() - figur.get_bounding_rect(min_alpha=20).bottom
    welt.blit(figur, figur.get_rect(
        midbottom=(platz["x"] + platz["breite"] // 2, stand + fuss)
    ))

    ausschnitt = pygame.Rect(
        links, v.boden_y + kamera - unten - hoehe, breite, hoehe
    )

    return pygame.transform.smoothscale(
        welt.subsurface(ausschnitt.clamp(welt.get_rect())), groesse
    )


# Endlos-Modus: die Figur springt für immer die Plattformen hinauf und
# wieder hinunter, direkt vor dem Hintergrund
class SpringerSzene:

    # Höhe des Sprungbogens und Dauer eines Sprungs
    BOGEN = 75
    DAUER = 750
    PLATTE = (170, v.plattform_dicke)

    def __init__(self):

        self.skin = None
        self.figur = None
        self.fuss = 0

    def lade(self):

        if self.skin != v.skin:
            self.skin = v.skin
            self.figur = lade_bild(v.skin)
            # Leerer Rand unter den Füßen
            self.fuss = (
                self.figur.get_height()
                - self.figur.get_bounding_rect(min_alpha=20).bottom
            )

    def zeichnen(self, screen):

        self.lade()

        mitte = v.breite // 2
        boden = v.boden_y
        platten = (
            (mitte - 440, boden - 105, v.textur_gras),
            (mitte - 230, boden - 210, v.textur_stein),
            (mitte, boden - 305, v.textur_beweglich),
            (mitte + 230, boden - 210, v.textur_fallend),
            (mitte + 440, boden - 105, v.textur_gras)
        )

        for x, y, textur in platten:
            platte = lade_textur(textur, self.PLATTE, BILD_AUSSCHNITT)
            screen.blit(platte, platte.get_rect(midtop=(x, y)))

        # Stationen vom Boden links bis zum Boden rechts und zurück
        weg = [(mitte - 630, boden)]
        weg += [(x, y) for x, y, _ in platten]
        weg += [(mitte + 630, boden)]
        weg += weg[-2:0:-1]

        nummer, rest = divmod(pygame.time.get_ticks(), self.DAUER)
        f = rest / self.DAUER
        (ax, ay) = weg[nummer % len(weg)]
        (bx, by) = weg[(nummer + 1) % len(weg)]

        x = ax + (bx - ax) * f
        y = ay + (by - ay) * f - 4 * self.BOGEN * f * (1 - f)

        screen.blit(
            self.figur,
            self.figur.get_rect(midbottom=(int(x), int(y) + self.fuss))
        )
