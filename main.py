import pygame
import variabel as v
import helfer

from anzeige import Anzeige

pygame.init()

# ===== Fenster =====

screen = pygame.display.set_mode(
    (v.breite, v.hoehe)
)

pygame.display.set_caption("Pixel Jump")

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

anzeige = Anzeige()

(
    spieler,
    schild,
    schild2,
    schild_close,
    manager,
    kamera_gesamt,
    mode
) = helfer.neustart()

# ===== Spielschleife =====

while v.laeuft:

    for event in pygame.event.get():

        if event.type == pygame.QUIT:
            v.laeuft = False

        # Spiel mit E neu starten
        if event.type == pygame.KEYDOWN:
            if event.key == pygame.K_e:

                (
                    spieler,
                    schild,
                    schild2,
                    schild_close,
                    manager,
                    kamera_gesamt,
                    mode
                ) = helfer.neustart()

                anzeige.zuruecksetzen()

    tasten = pygame.key.get_pressed()

    dt = min(
        clock.get_time() / 1000 or 1 / 60,
        0.05
    )

    if not v.game_over:

        spieler.bewegen(
            tasten,
            manager.plattformen,
            v.boden_y + kamera_gesamt,
            anzeige,
            manager
        )

        # ===== Hauptmenü =====

        if not v.spiel:

            mode = schild.pruefe_kollision(
                spieler.rect, mode
            )

            schild2.pruefe_schild3(spieler.rect)

            if schild_close.sichtbar:
                if spieler.rect.colliderect(
                    schild_close.rect
                ):
                    v.laeuft = False

        # ===== Spiel gestartet =====

        if v.spiel and not v.game_over:

            schild.sichtbar = False
            schild2.sichtbar = False
            schild_close.sichtbar = False

            # Kamera bewegt sich nach oben
            versatz = max(
                0,
                v.kamera_hoehe - spieler.rect.top
            )

            if versatz:
                spieler.verschieben(versatz)
                kamera_gesamt += versatz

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

            manager.challenge_pruefen(
                anzeige.meter
            )

            # Game Over beim Herunterfallen
            if spieler.rect.top > v.hoehe:
                v.game_over = True

    # ===== Game Over =====

    if v.game_over:

        anzeige.stoppen()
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
            f"Punkte: {anzeige.punkte}\n"
            f"Hoehe: {anzeige.meter} m\n"
            f"Zeit: {anzeige.zeit_formatieren()}",
            font_neustart,
            v.farbe_neustart,
            v.breite // 2,
            v.hoehe // 2 + 70
        )

    else:

        # ===== Hintergrund =====

        if mode == "dark":
            himmel = v.himmel_farbe_hell
            boden = v.boden_farbe_hell
        else:
            himmel = v.himmel_farbe_dunkel
            boden = v.boden_farbe_dunkel

        screen.fill(himmel)

        pygame.draw.rect(
            screen,
            boden,

                                 
            (
                v.boden_x,
                v.boden_y + kamera_gesamt,
                v.breite,
                v.boden_hoehe
            )
        )

        manager.zeichnen(screen)

        schild.zeichnen(screen, mode)
        schild2.zeichnen(screen, mode)
        schild_close.zeichnen(screen, mode)

        if not v.spiel:

            helfer.text_zeichnen(
                screen,
                v.text_ebene1,
                font_menu,
                v.farbe_ebene1,
                v.text_x,
                v.text_y
            )

        spieler.zeichnen(screen)

        # Höhe, Punkte, Zeit und Challenge
        if v.spiel:
            anzeige.zeichnen(
                screen,
                manager.restzeit()
            )

    pygame.display.flip()
    clock.tick(v.fps)

pygame.quit()