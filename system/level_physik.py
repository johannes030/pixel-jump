# Welche Plattformen eines Levels kann man erreichen?
# Gerechnet wird Bild für Bild genau wie in Spieler.bewegen: Statt einer
# Figur verfolgt man alle Stellen gleichzeitig, an denen sie sein kann.

import variabel as v

from plattform import bewegungs_grenzen

# Schwer: ein Sprung über den Grenzen, die das Endlosspiel einhält
LEICHT, SCHWER = "leicht", "schwer"

# So tief unter dem Absprung ist die Figur sicher aus dem Fenster,
# denn die Kamera geht nie wieder nach unten
MAX_FALL = 440


# Breite und Höhe der Hitbox der Figur
def figur():

    return (
        v.bild_breite + v.spieler_hitbox_breite,
        v.bild_hoehe + v.hitbox_hoehe
    )


# Linker und rechter Rand der Fläche, die eine Plattform erreicht
def bereich(p, ganzer_weg=True):

    links, rechts = p["x"], p["x"]

    if ganzer_weg and p["typ"] == "beweglich":
        links, rechts = bewegungs_grenzen(p["x"], p["breite"])

    return links, rechts + p["breite"]


# Stellen (linke Kante der Figur), an denen sie auf der Plattform steht
def stand(p, ganzer_weg=True):

    breite = figur()[0]
    links, rechts = bereich(p, ganzer_weg)

    return max(0, links - breite + 1), min(v.breite - breite, rechts - 1)


# Alle Plattformen, die man von platten[start] mit einem Sprung
# (oder durch Herunterlaufen) erreicht
def nachbarn(platten, start):

    breite, hoehe = figur()
    ganz = v.breite - breite
    quelle = platten[start]
    oben = -quelle["hoehe"]

    # Nur Plattformen in passender Höhe, die oberste zuerst
    ziele = sorted(
        (
            (-p["hoehe"], i, p)
            for i, p in enumerate(platten)
            if i != start
            and -250 <= -p["hoehe"] - oben <= MAX_FALL
        ),
        key=lambda z: z[0]
    )
    gefunden = set()

    # Laufen zwei bewegliche Plattformen in dieselbe Richtung, bleibt ihr
    # Abstand gleich: dann zählt nur die Lage, wie sie gebaut ist
    def flaeche(p):
        return stand(
            p,
            not (
                quelle["typ"] == "beweglich" and p["typ"] == "beweglich"
                and quelle.get("richtung", 1) == p.get("richtung", 1)
            )
        )

    # Auf einer fallenden Plattform kann man nicht warten: eine
    # bewegliche muss man von dort aus an beiden Wendepunkten erreichen
    def pflicht(p):
        if quelle["typ"] != "fallend" or p["typ"] != "beweglich":
            return (flaeche(p),)

        links, rechts = bereich(p)

        return (
            stand(dict(p, x=links), False),
            stand(dict(p, x=rechts - p["breite"]), False)
        )

    links, rechts = bereich(quelle)

    # (Stellen, Tempo beim Start, darf schon im ersten Bild lenken)
    versuche = [([stand(quelle)], v.sprungkraft, True)]

    # Ohne Sprung links oder rechts von der Kante laufen
    for x in (links - breite, rechts):
        if 0 <= x <= ganz:
            versuche.append(([(x, x)], 0, False))

    for stellen, tempo, lenken in versuche:

        y = float(oben - hoehe)
        unten = oben

        while stellen and unten - oben <= MAX_FALL:

            if lenken:
                stellen = verbinden(
                    (max(0, a - v.bewegung), min(ganz, b + v.bewegung))
                    for a, b in stellen
                )

            lenken = True
            vorher = unten
            y += tempo
            unten = round(y) + hoehe
            tempo += v.sprungmultiplikator

            if tempo < 0:
                continue

            for top, i, p in ziele:

                if not vorher <= top <= unten:
                    continue

                a, b = flaeche(p)

                if not all(
                    any(x <= bis and y2 >= von for x, y2 in stellen)
                    for von, bis in pflicht(p)
                ):
                    continue

                gefunden.add(i)

                # Hier landet man und fällt nicht weiter. Einer
                # beweglichen Plattform kann man dagegen ausweichen
                if p["typ"] != "beweglich":
                    stellen = abziehen(stellen, a, b)

    return gefunden


# Überlappende Abschnitte zusammenfassen
def verbinden(abschnitte):

    ergebnis = []

    for a, b in sorted(abschnitte):

        if ergebnis and a <= ergebnis[-1][1] + 1:
            ergebnis[-1] = (ergebnis[-1][0], max(b, ergebnis[-1][1]))
        else:
            ergebnis.append((a, b))

    return ergebnis


def abziehen(abschnitte, von, bis):

    ergebnis = []

    for a, b in abschnitte:

        if a < von:
            ergebnis.append((a, min(b, von - 1)))

        if b > bis:
            ergebnis.append((max(a, bis + 1), b))

    return ergebnis


# Liegt der Sprung innerhalb der Grenzen des Endlosspiels?
def ist_leicht(a, b):

    al, ar = bereich(a)
    bl, br = bereich(b)

    return (
        b["hoehe"] - a["hoehe"] <= v.sprung_max_vertikal
        and max(0, bl - ar, al - br) <= v.sprung_max_horizontal
    )


# Nummer der Plattform -> LEICHT oder SCHWER, ab dem Start gerechnet.
# Was fehlt, ist nicht erreichbar.
def pruefe(platten):

    starts = [i for i, p in enumerate(platten) if p["typ"] == "start"]
    wege = {}

    def folgen(i):
        # Auf Stacheln steht man nie, am Ziel ist Schluss
        if platten[i]["typ"] in ("stacheln", "ziel"):
            return ()

        if i not in wege:
            wege[i] = nachbarn(platten, i)

        return wege[i]

    ergebnis = {}

    # Erst nur leichte Sprünge, dann alle
    for stufe in (LEICHT, SCHWER):

        offen = list(starts)
        besucht = set(starts)

        while offen:

            i = offen.pop()
            ergebnis.setdefault(i, stufe)

            for j in folgen(i):

                if j in besucht or platten[j]["typ"] == "stacheln":
                    continue

                if stufe == SCHWER or ist_leicht(platten[i], platten[j]):
                    besucht.add(j)
                    offen.append(j)

    return ergebnis
