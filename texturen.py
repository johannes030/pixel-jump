# Zeigt alle Bilder des Spiels an.  Start: py -3.13 texturen.py
# Mausrad / Pfeile: scrollen, Klick: groß ansehen, F5: neu laden, ESC: zurück

import os
import sys
from types import SimpleNamespace

import pygame

ORDNER = os.path.dirname(os.path.abspath(__file__))
QUELLEN = [
    os.path.join(ORDNER, "system", "bilder"),
    os.path.join(ORDNER, "spielerdaten", "skins"),
    os.path.join(ORDNER, "spielerdaten", "privat")
]
ENDUNGEN = (".png", ".webp", ".jpg", ".jpeg")

# Fehlt eins davon, malt das Spiel dafür eine einfache Form
GEPLANT = [
    "Bombe.png", "Lava.png", "Blase.png", "Item_Eis.png",
    "Item_Verdreht.png", "Item_Sprung.png", "Wolke.png"
]

BREITE, HOEHE = 1200, 800
KACHEL_B, KACHEL_H = 200, 230
SPALTEN = BREITE // KACHEL_B


# So malt das Spiel die fehlenden Sachen gerade selbst (mit dem Code
# aus dem Spiel). Was hier nicht steht, gibt es im Spiel noch gar nicht.
def gemalt():

    sys.path.insert(0, os.path.join(ORDNER, "system"))

    import variabel as v
    import zweispieler_modi as modi
    from helfer import lade_bild

    def leer(breite, hoehe):
        return pygame.Surface((breite, hoehe), pygame.SRCALPHA)

    ergebnis = {}

    for name, art in (
        ("Item_Eis.png", "frost"),
        ("Item_Verdreht.png", "tausch"),
        ("Item_Sprung.png", "sprung")
    ):
        bild = leer(44, 44)
        modi.Wettrennen.zeichne_item(
            None, bild, art, pygame.Rect(4, 4, 36, 36)
        )
        ergebnis[name] = bild

    bild = leer(64, 64)
    modi.Bombe.zeichne_bombe(None, bild, 26, 38)
    ergebnis["Bombe.png"] = bild

    bild = leer(v.breite, v.hoehe)
    lava = SimpleNamespace(lava_y=v.hoehe - 170)
    lava.male_lava_bild = lambda *werte: modi.Lava.male_lava_bild(lava, *werte)
    modi.Lava.zeichne_lava(lava, bild)
    ergebnis["Lava.png"] = bild.subsurface(
        (0, v.hoehe - 200, 240, 200)
    ).copy()

    schrift = pygame.font.SysFont("consolas", 14)
    spiel = SimpleNamespace(
        spiel=SimpleNamespace(klein=schrift),
        BLASE_SPERRE=0,
        blase_rect=lambda figur: pygame.Rect(7, 28, 76, 76)
    )
    figur = SimpleNamespace(
        bild=lade_bild("Spieler1.png"), farbe=modi.FARBEN[0],
        name="P1", blase_alter=1
    )
    bild = leer(90, 108)
    modi.Lava.zeichne_blase(spiel, bild, figur)
    ergebnis["Blase.png"] = bild

    return ergebnis


# Liste aus (Name, Bild); Bild ist None, wenn es fehlt oder kaputt ist
def laden():

    bilder = []

    for ordner in QUELLEN:

        if not os.path.isdir(ordner):
            continue

        for name in sorted(os.listdir(ordner), key=str.lower):

            if not name.lower().endswith(ENDUNGEN):
                continue

            try:
                bild = pygame.image.load(
                    os.path.join(ordner, name)
                ).convert_alpha()
            except pygame.error:
                bild = None

            bilder.append((name, bild))

    da = {name.lower() for name, _ in bilder}

    try:
        # Die Vorschau nur bauen, wenn wirklich ein Bild fehlt
        fehlt_eins = any(n.lower() not in da for n in GEPLANT)
        jetzt = gemalt() if fehlt_eins else {}
    except Exception as fehler:
        print("Vorschau ging nicht:", fehler)
        jetzt = {}

    bilder += [(n, jetzt.get(n)) for n in GEPLANT if n.lower() not in da]

    return bilder


# Namen der Bild-Dateien, die es wirklich gibt
def echte_dateien():

    return {
        name.lower()
        for ordner in QUELLEN if os.path.isdir(ordner)
        for name in os.listdir(ordner)
    }


# Schachbrett, damit man durchsichtige Stellen sieht
def schachbrett(screen, rect):

    screen.set_clip(rect)

    for y in range(rect.top, rect.bottom, 15):
        for x in range(rect.left, rect.right, 15):
            hell = ((x - rect.left) // 15 + (y - rect.top) // 15) % 2
            farbe = (200, 200, 205) if hell else (160, 160, 168)
            screen.fill(farbe, (x, y, 15, 15))

    screen.set_clip(None)


# Bild in die Fläche einpassen, ohne es zu verzerren
def einpassen(screen, bild, rect):

    faktor = min(rect.w / bild.get_width(), rect.h / bild.get_height())
    groesse = (
        max(1, int(bild.get_width() * faktor)),
        max(1, int(bild.get_height() * faktor))
    )
    klein = pygame.transform.scale(bild, groesse)
    screen.blit(klein, klein.get_rect(center=rect.center))


def main():

    pygame.init()
    screen = pygame.display.set_mode((BREITE, HOEHE))
    pygame.display.set_caption("Pixel Jump - Texturen")
    schrift = pygame.font.SysFont("consolas", 16)
    uhr = pygame.time.Clock()

    bilder = laden()
    scroll = 0
    gross = None

    while True:

        zeilen = (len(bilder) + SPALTEN - 1) // SPALTEN
        ende = max(0, zeilen * KACHEL_H - HOEHE)

        for event in pygame.event.get():

            if event.type == pygame.QUIT:
                pygame.quit()
                return

            if event.type == pygame.MOUSEWHEEL:
                scroll -= event.y * 60

            if event.type == pygame.KEYDOWN:

                if event.key == pygame.K_ESCAPE:
                    gross = None
                elif event.key == pygame.K_F5:
                    bilder, gross = laden(), None
                elif event.key == pygame.K_DOWN:
                    scroll += 60
                elif event.key == pygame.K_UP:
                    scroll -= 60

            if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:

                if gross is not None:
                    gross = None
                    continue

                spalte = event.pos[0] // KACHEL_B
                zeile = (event.pos[1] + scroll) // KACHEL_H
                nummer = zeile * SPALTEN + spalte

                if nummer < len(bilder) and bilder[nummer][1] is not None:
                    gross = nummer

        scroll = max(0, min(ende, scroll))
        screen.fill((35, 40, 60))
        vorhanden = echte_dateien()

        if gross is not None:

            name, bild = bilder[gross]
            flaeche = pygame.Rect(0, 0, 720, 720)
            flaeche.center = (BREITE // 2, HOEHE // 2 - 15)
            schachbrett(screen, flaeche)
            einpassen(screen, bild, flaeche)

            text = schrift.render(
                "%s  %d x %d   (Klick oder ESC: zurück)"
                % (name, bild.get_width(), bild.get_height()),
                True, (255, 255, 255)
            )
            screen.blit(text, text.get_rect(center=(BREITE // 2, HOEHE - 18)))

        else:

            for nummer, (name, bild) in enumerate(bilder):

                x = nummer % SPALTEN * KACHEL_B
                y = nummer // SPALTEN * KACHEL_H - scroll

                if y > HOEHE or y + KACHEL_H < 0:
                    continue

                flaeche = pygame.Rect(x + 10, y + 10, 180, 180)

                fehlt = name in GEPLANT and name.lower() not in vorhanden

                if bild is None:
                    pygame.draw.rect(screen, (150, 60, 60), flaeche, 3)
                    text = schrift.render(
                        "GIBT ES NOCH NICHT" if fehlt else "KAPUTT",
                        True, (255, 130, 130)
                    )
                    screen.blit(text, text.get_rect(center=flaeche.center))
                else:
                    schachbrett(screen, flaeche)
                    einpassen(screen, bild, flaeche.inflate(-20, -20))

                    if fehlt:
                        pygame.draw.rect(screen, (230, 70, 70), flaeche, 4)
                        text = schrift.render(
                            "FEHLT - so gemalt", True, (255, 255, 255),
                            (180, 40, 40)
                        )
                        screen.blit(text, text.get_rect(
                            midtop=(flaeche.centerx, flaeche.top + 4)
                        ))

                text = schrift.render(name[:22], True, (255, 255, 255))
                screen.blit(
                    text,
                    text.get_rect(center=(flaeche.centerx, flaeche.bottom + 18))
                )

        pygame.display.flip()
        uhr.tick(30)


if __name__ == "__main__":
    main()
