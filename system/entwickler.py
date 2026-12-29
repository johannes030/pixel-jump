# Entwicklermodus (Code ENT_ON / ENT_OFF): ein zweites Fenster, in dem man
# alle Werte aus variabel.py während des Spiels ändern kann.
# Nichts davon wird gespeichert.

import ast
import copy
import tkinter
from tkinter import ttk

import variabel as v

from sprache import t

# Das sind Zustände des Spiels und keine Einstellungen
NICHT_AENDERN = {"spiel", "game_over", "laeuft", "entwickler"}
ARTEN = (bool, int, float, str, tuple, list, dict)


def namen():

    return sorted(
        n for n, wert in vars(v).items()
        if not n.startswith("_")
        and n not in NICHT_AENDERN
        and isinstance(wert, ARTEN)
    )


# Eingabe in die Art des alten Werts umwandeln; ValueError, wenn es nicht passt
def umwandeln(text, alt):

    if isinstance(alt, str):
        return text

    try:
        neu = ast.literal_eval(text.strip())
    except (SyntaxError, TypeError) as fehler:
        raise ValueError(fehler)

    if isinstance(alt, float) and type(neu) is int:
        neu = float(neu)

    if type(neu) is not type(alt):
        raise ValueError(type(alt).__name__)

    # Paare wie Farben oder (von, bis) müssen gleich lang bleiben
    if isinstance(alt, tuple) and len(neu) != len(alt):
        raise ValueError(len(alt))

    if isinstance(alt, dict) and neu.keys() != alt.keys():
        raise ValueError(list(alt))

    return neu


class EntwicklerFenster:

    def __init__(self):

        self.fenster = None
        # Alter Wert jeder geänderten Variable
        self.original = {}
        # Wird True, wenn im Fenster "Runde neu starten" gedrückt wurde
        self.neustart_gewuenscht = False
        self.bilder = 0

    def oeffnen(self):

        if self.fenster is not None:
            self.fenster.deiconify()
            self.fenster.lift()
            return

        self.fenster = tkinter.Tk()
        self.fenster.title(t("Pixel Jump - Entwicklermodus"))
        self.fenster.geometry("560x720")
        # Das X versteckt das Fenster nur, ENT_ON zeigt es wieder
        self.fenster.protocol("WM_DELETE_WINDOW", self.fenster.withdraw)

        oben = ttk.Frame(self.fenster, padding=6)
        oben.pack(fill="x")
        ttk.Label(oben, text=t("Suchen:")).pack(side="left")
        self.suche = tkinter.StringVar()
        self.suche.trace_add("write", lambda *_: self.fuellen())
        ttk.Entry(oben, textvariable=self.suche).pack(
            side="left", fill="x", expand=True, padx=6
        )

        mitte = ttk.Frame(self.fenster, padding=6)
        mitte.pack(fill="both", expand=True)
        self.liste = ttk.Treeview(mitte, columns=("wert",))
        self.liste.heading("#0", text=t("Variable"))
        self.liste.heading("wert", text=t("Wert"))
        self.liste.column("#0", width=230)
        self.liste.column("wert", width=280)
        rollen = ttk.Scrollbar(mitte, command=self.liste.yview)
        self.liste.configure(yscrollcommand=rollen.set)
        self.liste.pack(side="left", fill="both", expand=True)
        rollen.pack(side="right", fill="y")
        self.liste.bind("<<TreeviewSelect>>", lambda _: self.waehlen())

        unten = ttk.Frame(self.fenster, padding=6)
        unten.pack(fill="x")
        self.name = tkinter.StringVar(value=t("Oben eine Variable anklicken"))
        ttk.Label(unten, textvariable=self.name).pack(anchor="w")
        self.eingabe = tkinter.StringVar()
        feld = ttk.Entry(unten, textvariable=self.eingabe)
        feld.pack(fill="x", pady=4)
        feld.bind("<Return>", lambda _: self.uebernehmen())
        feld.bind("<KP_Enter>", lambda _: self.uebernehmen())
        # ESC versteckt das Fenster wie das X
        self.fenster.bind("<Escape>", lambda _: self.fenster.withdraw())

        knoepfe = ttk.Frame(unten)
        knoepfe.pack(fill="x")

        for text, aktion in (
            ("Übernehmen (Enter)", self.uebernehmen),
            ("Runde neu starten", self.neustart),
            ("Alle Werte zurück", self.zuruecksetzen)
        ):
            ttk.Button(knoepfe, text=t(text), command=aktion).pack(
                side="left", padx=(0, 6)
            )

        self.hinweis = tkinter.StringVar(value=t(
            "Manche Werte wirken erst nach einem Neustart der Runde."
        ))
        ttk.Label(unten, textvariable=self.hinweis, wraplength=540).pack(
            anchor="w", pady=4
        )
        self.gewaehlt = None
        self.fuellen()

    def fuellen(self):

        self.liste.delete(*self.liste.get_children())
        gesucht = self.suche.get().lower()

        for name in namen():

            if gesucht in name.lower():
                self.liste.insert(
                    "", "end", iid=name, text=name,
                    values=(repr(getattr(v, name)),)
                )

    def waehlen(self):

        auswahl = self.liste.selection()

        if not auswahl:
            return

        self.gewaehlt = auswahl[0]
        wert = getattr(v, self.gewaehlt)
        self.name.set(f"{self.gewaehlt}  ({type(wert).__name__})")
        self.eingabe.set(wert if isinstance(wert, str) else repr(wert))

    def uebernehmen(self):

        if self.gewaehlt is None:
            return

        alt = getattr(v, self.gewaehlt)

        try:
            neu = umwandeln(self.eingabe.get(), alt)
        except ValueError:
            self.hinweis.set(t("Das passt nicht zu diesem Wert!"))
            return

        self.original.setdefault(self.gewaehlt, copy.deepcopy(alt))
        setattr(v, self.gewaehlt, neu)
        self.zeige_werte()
        self.hinweis.set(t("Geändert: {}").format(self.gewaehlt))

    def neustart(self):

        self.neustart_gewuenscht = True

    def zuruecksetzen(self):

        for name, wert in self.original.items():
            setattr(v, name, wert)

        self.original = {}

        if self.fenster is not None:
            self.zeige_werte()

    def zeige_werte(self):

        for name in self.liste.get_children():
            self.liste.set(name, "wert", repr(getattr(v, name)))

    # ENT_OFF: alles wie vorher und Fenster weg
    def schliessen(self):

        self.zuruecksetzen()

        if self.fenster is not None:
            self.fenster.destroy()
            self.fenster = None

        self.neustart_gewuenscht = False

    # In jedem Bild: das zweite Fenster am Leben halten
    def aktualisieren(self):

        if self.fenster is None:
            return

        self.bilder += 1

        try:
            # Werte, die das Spiel selbst ändert, ab und zu neu zeigen
            if self.bilder % 30 == 0:
                self.zeige_werte()

            self.fenster.update()

        except tkinter.TclError:
            self.fenster = None
