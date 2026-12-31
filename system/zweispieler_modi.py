# Die Spielmodi zu zweit. Ein neues Minigame ist eine Klasse von Modus
# (siehe zweispieler.py), die zum Schluss in MINIGAMES eingetragen wird.

import math
import os
import random

import pygame
import variabel as v

from helfer import pfad
from menue_grafik import umriss_text
from plattform import Plattform
from sprache import t
from zweispieler import (
    FARBEN, GOLD, WEISS, KletterModus, Modus, bilder, daten_laden, klartext
)


_lava = []
_bombe = []
_blase = []
_items = {}


# Dunkler Kreis dahinter, damit man das Item vor dem Himmel sieht
def male_item_bild(screen, art, kasten):

    if art not in _items:
        bild = pygame.image.load(pfad(v.item_bilder[art])).convert_alpha()
        flaeche = pygame.Surface((52, 52), pygame.SRCALPHA)
        pygame.draw.circle(flaeche, (35, 55, 110, 190), (26, 26), 26)
        flaeche.blit(pygame.transform.smoothscale(bild, (46, 46)), (3, 3))
        _items[art] = flaeche

    screen.blit(_items[art], _items[art].get_rect(center=kasten.center))


# Leicht in der Spielerfarbe getönt, damit man sieht, wer darin steckt
def male_blase_bild(screen, kasten, farbe, fertig):

    if not _blase:
        _blase.append(pygame.transform.smoothscale(
            pygame.image.load(pfad(v.blase_bild)).convert_alpha(),
            kasten.size
        ))

    toenung = pygame.Surface(kasten.size, pygame.SRCALPHA)
    mitte = kasten.width // 2
    pygame.draw.circle(toenung, (*farbe, 60), (mitte, mitte), mitte - 3)
    screen.blit(toenung, kasten)

    _blase[0].set_alpha(255 if fertig else 100)
    screen.blit(_blase[0], kasten)


# Die Kugel liegt mit ihrer Mitte auf (x, y)
def male_bombe_bild(screen, x, y, eilig):

    if not _bombe:
        bild = pygame.image.load(pfad(v.bombe_bild)).convert_alpha()
        hoehe = 72
        breite = bild.get_width() * hoehe // bild.get_height()
        normal = pygame.transform.smoothscale(bild, (breite, hoehe))
        # Rote Fassung zum Blinken kurz vor dem Knall
        rot = normal.copy()
        rot.fill((150, 0, 0, 0), special_flags=pygame.BLEND_RGBA_ADD)
        _bombe.extend((normal, rot))

    bild = _bombe[1 if eilig else 0]
    links = x - round(bild.get_width() * 0.45)
    oben = y - round(bild.get_height() * 0.69)
    screen.blit(bild, (links, oben))

    # Die Zündschnur funkelt
    pygame.draw.circle(
        screen, random.choice(((255, 255, 210), (255, 210, 60))),
        (
            links + round(bild.get_width() * 0.77),
            oben + round(bild.get_height() * 0.16)
        ),
        random.randint(2, 4)
    )


# Das Lava-Bild wird nur einmal geladen
def lava_textur():

    if not _lava:
        _lava.append(pygame.image.load(pfad(v.lava_bild)).convert_alpha())

    return _lava[0]


# ==========================================
# AM SEIL (zusammen, endlos)
# ==========================================

class Seil(KletterModus):

    titel = "Am Seil"
    ziel = (
        "Ihr seid mit einem Seil verbunden. Klettert zusammen!",
        "Reißt das Seil, habt ihr verloren. Weiß, gelb, rot!",
        "Wer hängt, holt mit links/rechts Schwung."
    )
    extra = "Auf festem Boden die Zieh-Taste halten: Seil einholen"
    rekord = "seil"

    # Bis hier locker, ab RISS reißt es
    LAENGE = 220
    RISS = 430
    GELB = 260
    ROT = 340

    def __init__(self, spiel):

        super().__init__(spiel)

        for figur in self.figuren:
            figur.haengt = False
            figur.zug_x = 0.0
            figur.vx = 0.0
            figur.seil = self.LAENGE

        self.bestwert = daten_laden()["rekorde"].get(self.rekord, 0)

    def abstand(self):

        a, b = self.figuren

        return math.dist(a.rect.center, b.rect.center)

    def verlieren(self, grund):

        self.ergebnis = (None, grund)

    def schritt(self, tasten, dt):

        eingaben = [f.eingabe(tasten) for f in self.figuren]

        for figur, eingabe in zip(self.figuren, eingaben):
            partner = self.figuren[1 - figur.nummer]

            if figur.haengt:
                stacheln = self.pendeln(
                    figur, partner, eingabe, eingaben[partner.nummer]
                )
            else:
                stacheln = self.bewege(figur, eingabe)
                figur.schiebe(figur.zug_x)
                figur.zug_x = 0 if figur.am_boden else figur.zug_x * 0.9

            if stacheln:
                self.verlieren("In die Stacheln gesprungen!")

        self.spannen()

        oben, unten = sorted(self.figuren, key=lambda f: f.rect.top)
        self.meter = max(self.meter, self.hoehe_von(oben))

        # Die Kamera folgt dem Oberen, lässt den Unteren aber im Bild
        versatz = max(0, min(
            v.kamera_hoehe - oben.rect.top,
            v.hoehe - 20 - unten.rect.bottom
        ))
        self.welt_weiter(versatz, dt)

        if self.abstand() > self.RISS:
            self.effekte.spiele("verpasst")
            self.verlieren("Das Seil ist gerissen!")

        elif oben.rect.top > v.hoehe or unten.rect.top > v.hoehe + 200:
            self.verlieren("Abgestürzt!")

    # Seilzug: wer in der Luft ist, wird zum anderen gezogen
    def spannen(self):

        for figur in self.figuren:
            partner = self.figuren[1 - figur.nummer]
            weite = self.abstand()

            # Fängt der Partner den Fall auf, hängt man am Seil
            if (
                not figur.haengt
                and not figur.am_boden
                and partner.am_boden
                and weite > self.LAENGE
                and figur.sprungkraft >= 0
                and figur.rect.centery > partner.rect.centery + 60
            ):
                figur.haengt = True
                figur.vx = figur.tempo_x + figur.zug_x
                figur.seil = self.LAENGE
                figur.zug_x = 0

        dehnung = self.abstand() - self.LAENGE

        if dehnung <= 0 or any(f.haengt for f in self.figuren):
            return

        for figur in self.figuren:
            partner = self.figuren[1 - figur.nummer]
            weite = self.abstand() or 1
            ux = (partner.rect.centerx - figur.rect.centerx) / weite
            uy = (partner.rect.centery - figur.rect.centery) / weite

            if not figur.am_boden:
                figur.zug_x += ux * dehnung * 0.006
                figur.sprungkraft += uy * dehnung * 0.006

            # Beide am Boden: sie ziehen sich gegenseitig
            elif partner.am_boden:
                figur.schiebe(ux * dehnung * 0.02)

    # Schwingen am Seil, der Partner steht fest
    def pendeln(self, figur, partner, eingabe, ziehen):

        # Steht der Partner nicht mehr, fällt man normal weiter
        if not partner.am_boden:
            figur.haengt = False
            figur.zug_x = figur.vx
            return False

        figur.vx += (eingabe[1] - eingabe[0]) * 0.35
        figur.vx *= 0.992
        figur.sprungkraft = (figur.sprungkraft + v.sprungmultiplikator) * 0.995

        # Einholen mit der Zieh-Taste
        if ziehen[3]:
            figur.seil = max(50, figur.seil - 3)

        vorher_unten = figur.rect.bottom
        figur.schiebe(figur.vx)

        if figur.x in (0, v.breite - figur.rect.width):
            figur.vx = 0

        figur.y += figur.sprungkraft
        figur.rect.y = round(figur.y)

        # Das Seil federt zurück und bremst die Bewegung nach außen
        dx = figur.rect.centerx - partner.rect.centerx
        dy = figur.rect.centery - partner.rect.centery
        weite = math.hypot(dx, dy)

        if weite > figur.seil:
            nx, ny = dx / weite, dy / weite
            aussen = figur.vx * nx + figur.sprungkraft * ny
            zurueck = (weite - figur.seil) * 0.03 + max(0, aussen) * 0.12
            figur.vx -= nx * zurueck
            figur.sprungkraft -= ny * zurueck

        # Ganz eingeholt: hochklettern
        if figur.seil <= 60 and weite < 110:
            figur.haengt = False
            figur.setze_platz(partner.rect.centerx, partner.rect.bottom)
            figur.sprungkraft = -6
            figur.am_boden = False
            figur.stand_plattform = None
            self.effekte.spiele("absetzen")
            return False

        # Auf einer Plattform (oder dem Boden) gelandet?
        if figur.sprungkraft >= 0:

            for p in self.manager.plattformen:

                if (
                    figur.rect.right > p.rect.left
                    and figur.rect.left < p.rect.right
                    and vorher_unten <= p.rect.top <= figur.rect.bottom
                ):
                    self.aufsetzen(figur, p.rect.top)
                    figur.stand_plattform = p
                    p.beruehrt()
                    return p.typ == "stacheln" and not v.entwickler

            if vorher_unten <= self.boden <= figur.rect.bottom:
                self.aufsetzen(figur, self.boden)

        return False

    def aufsetzen(self, figur, unten):

        figur.rect.bottom = unten
        figur.y = float(figur.rect.y)
        figur.sprungkraft = 0
        figur.am_boden = True
        figur.haengt = False
        figur.tempo_x = 0
        self.effekte.spiele("landung")

    def zeichnen(self, screen):

        self.zeichne_welt(screen)
        a, b = self.figuren
        weite = self.abstand()

        if weite > self.ROT:
            farbe = (255, 60, 50)
        elif weite > self.GELB:
            farbe = (255, 220, 50)
        else:
            farbe = WEISS

        # Ein lockeres Seil hängt durch
        durchhang = max(0, self.LAENGE - weite) * 0.4
        punkte = []

        for i in range(17):
            f = i / 16
            punkte.append((
                a.rect.centerx + (b.rect.centerx - a.rect.centerx) * f,
                a.rect.centery + (b.rect.centery - a.rect.centery) * f
                + 30 + durchhang * 4 * f * (1 - f)
            ))

        for figur in self.figuren:
            figur.zeichnen(screen)

        pygame.draw.lines(screen, (40, 25, 15), False, punkte, 8)
        pygame.draw.lines(screen, farbe, False, punkte, 4)

        for figur in self.figuren:
            figur.zeichne_marke(screen, self.spiel.klein)

        umriss_text(
            screen,
            t("Höhe: {} m   Rekord: {} m").format(
                self.meter, max(self.meter, self.bestwert)
            ),
            self.spiel.mittel, GOLD, v.breite // 2, 25
        )


# ==========================================
# WETTRENNEN (gegeneinander, endlos)
# ==========================================

# Items: Art -> (Farbe, Dauer in Bildern, Meldung)
ITEMS = {
    "frost": ((150, 220, 255), 60, "{} friert {} ein!"),
    "tausch": ((200, 120, 255), 300, "{} verdreht {} die Steuerung!"),
    # Zählt keine Zeit, sondern Sprünge
    "sprung": ((120, 230, 110), 3, "{} springt höher!")
}
ITEM_NAMEN = {"frost": "EIS", "tausch": "VERTAUSCHT", "sprung": "HOCH"}


class Wettrennen(KletterModus):

    titel = "Wettrennen"
    ziel = (
        "Wer unten rausfällt oder in Stacheln landet, verliert.",
        "Kopfsprung drückt den anderen runter. Items helfen!",
        "Ihr spielt 3 Runden. Wer mehr gewinnt, siegt."
    )
    duell = True

    def __init__(self, spiel):

        super().__init__(spiel)

        for figur in self.figuren:
            figur.effekte_rest = dict.fromkeys(ITEMS, 0)
            # Nach einem Kopfsprung fällt man durch diese Plattform
            figur.durchfall = None
            figur.durchfall_rest = 0
            figur.benommen = 0

        # Liste aus [Art, Plattform]
        self.items = []
        self.naechstes_item = bilder(2, 4)
        self.kopfsprung_pause = 0

    def schritt(self, tasten, dt):

        # Je Figur: warum sie raus ist, sonst None
        raus = [None, None]
        vorher_unten = [f.rect.bottom for f in self.figuren]

        for figur in self.figuren:
            links, rechts, sprung, _ = figur.eingabe(tasten)
            rest = figur.effekte_rest

            if rest["tausch"]:
                links, rechts = rechts, links

            if rest["frost"]:
                links = rechts = sprung = False
                figur.tempo_x = 0

            if figur.benommen:
                sprung = False

            platten = self.manager.plattformen

            if figur.durchfall_rest:
                platten = [p for p in platten if p is not figur.durchfall]

            war = figur.am_boden

            if self.bewege(figur, (links, rechts, sprung), platten):
                raus[figur.nummer] = "{} ist in den Stacheln gelandet."

            if rest["sprung"] and war and figur.sprungkraft < 0:
                figur.sprungkraft *= 1.3
                rest["sprung"] -= 1

            for art in ("frost", "tausch"):
                rest[art] = max(0, rest[art] - 1)

            figur.durchfall_rest = max(0, figur.durchfall_rest - 1)
            figur.benommen = max(0, figur.benommen - 1)

        self.kopfsprung(vorher_unten)

        oben = min(self.figuren, key=lambda f: f.rect.top)
        self.meter = max(self.meter, self.hoehe_von(oben))
        self.welt_weiter(max(0, v.kamera_hoehe - oben.rect.top), dt)
        self.items_bewegen()

        for figur in self.figuren:
            if figur.rect.top > v.hoehe:
                raus[figur.nummer] = "{} ist unten rausgefallen."

        if all(raus):
            self.ergebnis = (None, "Beide sind gleichzeitig rausgeflogen.")
        elif any(raus):
            verlierer = 0 if raus[0] else 1
            self.ergebnis = (
                1 - verlierer,
                t(raus[verlierer]).format(self.figuren[verlierer].name)
            )

    def kopfsprung(self, vorher_unten):

        self.kopfsprung_pause = max(0, self.kopfsprung_pause - 1)

        for oben in self.figuren:
            unten = self.figuren[1 - oben.nummer]

            if (
                self.kopfsprung_pause == 0
                and oben.sprungkraft > 1
                and oben.rect.right > unten.rect.left + 10
                and oben.rect.left < unten.rect.right - 10
                # Vorher darüber, jetzt im Kopf des anderen
                and vorher_unten[oben.nummer] <= unten.rect.top + 20
                and unten.rect.top <= oben.rect.bottom <= unten.rect.centery
            ):
                unten.durchfall = unten.stand_plattform
                unten.durchfall_rest = 30
                unten.stand_plattform = None
                unten.am_boden = False
                unten.sprungkraft = 9
                unten.benommen = 30
                oben.sprungkraft = -11
                self.kopfsprung_pause = 30
                self.effekte.spiele("einsteigen")
                self.effekte.sterne(*unten.rect.midtop)
                return

    def items_bewegen(self):

        # Verschwundene Plattformen nehmen ihr Item mit
        self.items = [
            item for item in self.items
            if item[1] in self.manager.plattformen
            and item[1].rect.top < v.hoehe
        ]
        self.naechstes_item -= 1

        if self.naechstes_item <= 0 and len(self.items) < 2:
            belegt = [p for _, p in self.items]
            frei = [
                p for p in self.manager.plattformen
                if p.typ in ("gras", "stein", "beweglich", "eis")
                and 60 < p.rect.top < 420
                and not p.meilenstein
                and p not in belegt
            ]

            if frei:
                self.items.append(
                    [random.choice(list(ITEMS)), random.choice(frei)]
                )
                self.naechstes_item = bilder(3, 6)

        for item in list(self.items):
            art, platte = item
            kasten = self.item_rect(platte)

            for figur in self.figuren:

                if figur.rect.colliderect(kasten):
                    self.nimm(figur, art)
                    self.items.remove(item)
                    break

    def nimm(self, figur, art):

        gegner = self.figuren[1 - figur.nummer]
        farbe, dauer, meldung = ITEMS[art]
        ziel = figur if art == "sprung" else gegner
        ziel.effekte_rest[art] = dauer
        self.effekte.spiele("karte")
        self.effekte.staub(*figur.rect.center, 20, farbe)
        self.effekte.melden(
            t(meldung).format(figur.name, gegner.name), farbe
        )

    def item_rect(self, platte):

        kasten = pygame.Rect(0, 0, 36, 36)
        kasten.midbottom = (platte.rect.centerx, platte.rect.top - 8)

        return kasten

    def zeichne_item(self, screen, art, kasten):

        kasten = kasten.move(0, round(math.sin(
            pygame.time.get_ticks() / 200
        ) * 3))

        if os.path.exists(pfad(v.item_bilder[art])):
            male_item_bild(screen, art, kasten)
            return

        pygame.draw.rect(screen, (25, 25, 40), kasten.inflate(6, 6))
        pygame.draw.rect(screen, ITEMS[art][0], kasten)
        x, y = kasten.center
        dunkel = (30, 30, 60)

        if art == "frost":
            for dx, dy in ((12, 0), (0, 12), (9, 9), (9, -9)):
                pygame.draw.line(
                    screen, WEISS, (x - dx, y - dy), (x + dx, y + dy), 3
                )

        elif art == "tausch":
            for dy, r in ((-6, 1), (6, -1)):
                pygame.draw.line(
                    screen, dunkel, (x - 11, y + dy), (x + 11, y + dy), 4
                )
                pygame.draw.polygon(screen, dunkel, (
                    (x + r * 15, y + dy),
                    (x + r * 6, y + dy - 7),
                    (x + r * 6, y + dy + 7)
                ))

        else:
            pygame.draw.polygon(
                screen, dunkel, ((x, y - 13), (x - 12, y), (x + 12, y))
            )
            pygame.draw.rect(screen, dunkel, (x - 4, y, 9, 13))

    def zeichnen(self, screen):

        self.zeichne_welt(screen)

        for art, platte in self.items:
            self.zeichne_item(screen, art, self.item_rect(platte))

        for figur in self.figuren:
            figur.zeichnen(screen)

            if figur.effekte_rest["frost"]:
                eis = pygame.Surface(figur.rect.size, pygame.SRCALPHA)
                eis.fill((150, 220, 255, 120))
                screen.blit(eis, figur.rect)
                pygame.draw.rect(screen, WEISS, figur.rect, 3)

            figur.zeichne_marke(screen, self.spiel.klein)

        # Laufende Effekte mit Restzeit, P1 links und P2 rechts
        for figur in self.figuren:
            x = 160 if figur.nummer == 0 else v.breite - 160
            y = 25
            klartext(
                screen, figur.name, self.spiel.schrift, figur.farbe, x, y
            )

            for art, rest in figur.effekte_rest.items():

                if rest:
                    y += 32
                    umriss_text(
                        screen,
                        f"{t(ITEM_NAMEN[art])} "
                        f"{rest if art == 'sprung' else rest // v.fps + 1}",
                        self.spiel.mittel, ITEMS[art][0], x, y
                    )


# ==========================================
# LAVA-FLUCHT (zusammen)
# ==========================================

class Lava(KletterModus):

    titel = "Lava-Flucht"
    ziel = (
        "Von unten steigt Lava, immer schneller.",
        "Wer reinfällt, wird zur Blase.",
        "Blase berühren befreit. Beide Blase = verloren."
    )
    rekord = "lava"

    # Tempo in Pixeln pro Bild: am Anfang, am Ende, Bilder bis dahin
    TEMPO = (0.45, 1.6)
    ANSTIEG = 150 * 60
    # So lange kann eine neue Blase noch nicht geholt werden
    BLASE_SPERRE = 90

    def __init__(self, spiel):

        super().__init__(spiel)

        # Höhe der Lava über dem Boden in Pixeln
        self.lava = -250.0
        self.bildzahl = 0

        for figur in self.figuren:
            figur.blase = None
            figur.blase_alter = 0
            figur.schutz = 0

        self.bestwert = daten_laden()["rekorde"].get(self.rekord, 0)

    @property
    def lava_y(self):

        return self.boden - self.lava

    def schritt(self, tasten, dt):

        self.bildzahl += 1
        tempo = self.TEMPO[0] + (self.TEMPO[1] - self.TEMPO[0]) * min(
            1, self.bildzahl / self.ANSTIEG
        )
        self.lava += tempo
        # Wer schnell klettert, hängt sie nie ganz ab
        self.lava = max(self.lava, self.boden - v.hoehe - 220)

        for figur in self.figuren:

            if figur.blase is not None:
                continue

            figur.schutz = max(0, figur.schutz - 1)
            stacheln = self.bewege(figur, figur.eingabe(tasten))

            if (
                not figur.schutz
                and not v.entwickler
                and (
                    stacheln
                    or figur.rect.bottom > self.lava_y + 10
                    or figur.rect.top > v.hoehe
                )
            ):
                self.zur_blase(figur)

        lebende = [f for f in self.figuren if f.blase is None]

        if not lebende:
            self.ergebnis = (None, "Beide sind in der Lava gelandet!")
            return

        oben = min(lebende, key=lambda f: f.rect.top)
        self.meter = max(self.meter, self.hoehe_von(oben))
        versatz = max(0, v.kamera_hoehe - oben.rect.top)
        self.welt_weiter(versatz, dt)

        for figur in self.figuren:

            if figur.blase is not None:
                self.blase_bewegen(figur, lebende[0], versatz)

    def zur_blase(self, figur):

        figur.blase = pygame.math.Vector2(
            figur.rect.centerx,
            min(figur.rect.centery, self.lava_y - 60, v.hoehe - 60)
        )
        figur.blase_alter = 0
        figur.stand_plattform = None
        self.effekte.spiele("verpasst")
        self.effekte.staub(*figur.rect.midbottom, 20, (255, 140, 40))

    def blase_rect(self, figur):

        kasten = pygame.Rect(0, 0, 76, 76)
        kasten.center = (round(figur.blase.x), round(figur.blase.y))

        return kasten

    # Die Blase schwebt zum Lebenden und wartet kurz vor ihm
    def blase_bewegen(self, figur, retter, versatz):

        figur.blase_alter += 1
        figur.blase.y += versatz
        weg = pygame.math.Vector2(retter.rect.center) - figur.blase
        weite = weg.length()

        if weite > 130:
            figur.blase += weg * (max(2.5, weite * 0.02) / weite)

        # Immer im Bild und über der Lava
        figur.blase.x = max(40, min(v.breite - 40, figur.blase.x))
        figur.blase.y = max(
            40, min(figur.blase.y, self.lava_y - 45, v.hoehe - 40)
        )

        if (
            figur.blase_alter > self.BLASE_SPERRE
            and retter.rect.colliderect(self.blase_rect(figur))
        ):
            # Zurück an der Stelle des Retters, mit einem kleinen Hüpfer
            figur.blase = None
            figur.setze_platz(retter.rect.centerx, retter.rect.bottom)
            figur.sprungkraft = -9
            figur.am_boden = False
            figur.tempo_x = 0
            figur.schutz = 60
            self.effekte.spiele("einsteigen")
            self.effekte.sterne(*figur.rect.center)

    def zeichnen(self, screen):

        self.zeichne_welt(screen)

        for figur in self.figuren:

            if figur.blase is None:
                figur.zeichnen(screen)
                figur.zeichne_marke(screen, self.spiel.klein)

        self.zeichne_lava(screen)

        for figur in self.figuren:

            if figur.blase is not None:
                self.zeichne_blase(screen, figur)

        umriss_text(
            screen,
            t("Höhe: {} m   Rekord: {} m").format(
                self.meter, max(self.meter, self.bestwert)
            ),
            self.spiel.mittel, GOLD, v.breite // 2, 25
        )

    def zeichne_lava(self, screen):

        oben = round(self.lava_y)

        if oben >= v.hoehe:
            # Noch nicht zu sehen: am unteren Rand glühen
            screen.fill((255, 110, 30), (0, v.hoehe - 5, v.breite, 5))
            return

        zeit = pygame.time.get_ticks() / 260

        if os.path.exists(pfad(v.lava_bild)):
            self.male_lava_bild(screen, oben, zeit)
            return

        wellen = [
            (x, oben + math.sin(zeit + x / 70) * 6)
            for x in range(0, v.breite + 25, 25)
        ]
        flaeche = pygame.Surface(
            (v.breite, v.hoehe - oben + 12), pygame.SRCALPHA
        )
        pygame.draw.polygon(
            flaeche, (225, 65, 15, 225),
            [(x, y - oben + 8) for x, y in wellen]
            + [(v.breite, flaeche.get_height()), (0, flaeche.get_height())]
        )
        screen.blit(flaeche, (0, oben - 8))
        pygame.draw.lines(screen, (255, 210, 60), False, wellen, 6)

        for i in range(14):
            x = (i * 233 + 60) % v.breite
            y = oben + 30 + (i * 67) % 130
            pygame.draw.circle(
                screen, (255, 160, 30), (x, y),
                int(6 + 4 * math.sin(zeit + i))
            )

    # Das Bild wird nebeneinander gelegt, fließt zur Seite und wogt
    def male_lava_bild(self, screen, oben, zeit):

        bild = lava_textur()
        breite, hoehe = bild.get_size()
        schub = int(pygame.time.get_ticks() / 25) % breite
        # 14 px im Bild über "oben" liegt die Welle im Mittel richtig
        y = oben - 14 + round(math.sin(zeit) * 4)

        for x in range(-schub, v.breite, breite):
            screen.blit(bild, (x, y))

        # Steht die Lava sehr hoch, geht es unten dunkel weiter
        if y + hoehe < v.hoehe:
            screen.fill(
                bild.get_at((0, hoehe - 1)),
                (0, y + hoehe, v.breite, v.hoehe - y - hoehe)
            )

        # Aufsteigende Funken
        for i in range(14):
            x = (i * 233 + 60) % v.breite
            funke_y = y + 70 + (i * 67) % 130
            pygame.draw.circle(
                screen, (255, 190, 40), (x, funke_y),
                max(0, int(2 + 4 * math.sin(zeit + i)))
            )

    def zeichne_blase(self, screen, figur):

        kasten = self.blase_rect(figur)
        bild = figur.bild.subsurface(
            figur.bild.get_bounding_rect(min_alpha=20)
        )
        hoehe = 48
        breite = max(1, bild.get_width() * hoehe // bild.get_height())
        screen.blit(
            pygame.transform.scale(bild, (breite, hoehe)),
            (kasten.centerx - breite // 2, kasten.centery - hoehe // 2)
        )

        # Blass, solange man sie noch nicht holen kann
        fertig = figur.blase_alter > self.BLASE_SPERRE

        if os.path.exists(pfad(v.blase_bild)):
            male_blase_bild(screen, kasten, figur.farbe, fertig)

        else:
            huelle = pygame.Surface(kasten.size, pygame.SRCALPHA)
            pygame.draw.circle(huelle, (*figur.farbe, 80), (38, 38), 38)
            pygame.draw.circle(
                huelle, (255, 255, 255, 230 if fertig else 90), (38, 38), 38, 4
            )
            pygame.draw.circle(huelle, (255, 255, 255, 200), (24, 22), 7)
            screen.blit(huelle, kasten)

        klartext(
            screen, figur.name, self.spiel.klein, WEISS,
            kasten.centerx, kasten.top - 16
        )


# ==========================================
# HEISSE BOMBE (gegeneinander, ein Bildschirm)
# ==========================================

# (x, y, Breite, Typ): Stufen von etwa 115 Pixeln über dem Boden
ARENA = (
    (130, 560, 250, "gras"),
    (625, 560, 250, "beweglich"),
    (1120, 560, 250, "gras"),
    (390, 445, 220, "stein"),
    (890, 445, 220, "stein"),
    (90, 330, 220, "gras"),
    (640, 330, 220, "gras"),
    (1190, 330, 220, "gras"),
    (370, 215, 220, "stein"),
    (910, 215, 220, "stein")
)


class Bombe(Modus):

    titel = "Heiße Bombe"
    ziel = (
        "Einer trägt die Bombe. Berühren gibt sie weiter!",
        "Wer sie beim Knall hat (dann läuft man schneller), verliert.",
        "Ihr spielt 3 Runden. Wer mehr gewinnt, siegt."
    )
    duell = True

    # Nach der Übergabe kurz nichts zurückgeben, der Neue ist kurz starr
    SPERRE = 60
    STARR = 30

    def __init__(self, spiel):

        super().__init__(spiel)

        self.platten = [
            Plattform(x, y, breite, v.plattform_dicke, typ)
            for x, y, breite, typ in ARENA
        ]
        self.figuren[0].setze_platz(250, v.boden_y)
        self.figuren[1].setze_platz(v.breite - 250, v.boden_y)
        self.traeger = random.randrange(2)
        self.zeit = bilder(12, 18)
        self.sperre = 0
        self.starr = 0
        self.knall = None

    def schritt(self, tasten, dt):

        for p in self.platten:
            p.aktualisieren(0, 0, dt)

        for figur in self.figuren:
            eingabe = figur.eingabe(tasten)
            traegt = figur.nummer == self.traeger

            if traegt and self.starr:
                eingabe = (False, False, False)

            war = figur.am_boden
            figur.lauf(eingabe, self.platten, v.boden_y)

            if traegt:
                figur.schiebe(figur.tempo_x * 0.2)

            self.spiel.sprung_effekte(figur, war)

        self.sperre = max(0, self.sperre - 1)
        self.starr = max(0, self.starr - 1)
        a, b = (f.rect.inflate(-10, -20) for f in self.figuren)

        if not self.sperre and a.colliderect(b):
            self.traeger = 1 - self.traeger
            self.sperre = self.SPERRE
            self.starr = self.STARR
            self.effekte.spiele("karte")
            self.effekte.funken(*self.figuren[self.traeger].rect.midtop)

        self.zeit -= 1

        # In den letzten Sekunden piept es
        if 0 < self.zeit <= 5 * v.fps and self.zeit % v.fps == 0:
            self.effekte.spiele("start")

        self.spiel.himmel.aktualisieren(0, 0)
        self.effekte.aktualisieren()

        if self.zeit <= 0:
            figur = self.figuren[self.traeger]
            self.knall = figur.rect.center
            self.effekte.spiele("geschafft")
            self.effekte.konfetti(*self.knall)
            self.ergebnis = (
                1 - self.traeger,
                t("Die Bombe ist bei {} explodiert!").format(figur.name)
            )

    def zeichne_bombe(self, screen, x, y, eilig=False):

        if os.path.exists(pfad(v.bombe_bild)):
            male_bombe_bild(screen, x, y, eilig)
            return

        pygame.draw.circle(
            screen, (200, 30, 30) if eilig else (25, 25, 35), (x, y), 20
        )
        pygame.draw.circle(screen, WEISS, (x - 7, y - 7), 5)
        pygame.draw.line(
            screen, (190, 150, 90), (x + 10, y - 17), (x + 20, y - 28), 4
        )
        pygame.draw.circle(
            screen, random.choice(((255, 230, 80), (255, 130, 40))),
            (x + 21, y - 30), 6
        )

    def zeichnen(self, screen):

        self.spiel.himmel.zeichnen(screen)

        for p in self.platten:
            p.zeichnen(screen)

        for figur in self.figuren:
            figur.zeichnen(screen)
            figur.zeichne_marke(screen, self.spiel.klein)

        if self.knall is not None:
            for radius, farbe in (
                (90, (255, 90, 30)), (60, (255, 170, 40)),
                (32, (255, 240, 160))
            ):
                pygame.draw.circle(screen, farbe, self.knall, radius)
            return

        figur = self.figuren[self.traeger]
        x, y = figur.rect.centerx, figur.rect.top - 62
        sekunden = self.zeit // v.fps + 1
        eilig = sekunden <= 5 and (self.zeit // 8) % 2

        self.zeichne_bombe(screen, x, y, eilig)
        umriss_text(
            screen, str(sekunden), self.spiel.mittel, WEISS, x + 2, y - 6
        )
        umriss_text(
            screen, str(sekunden), self.spiel.gross,
            FARBEN[self.traeger], v.breite // 2, 88
        )


# Die Modi im Menü; MINIGAMES stehen dort unter "Minigames"
MODI = (Seil, Wettrennen)
MINIGAMES = [Lava, Bombe]
