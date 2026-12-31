// Hier melden sich Module an, ohne fremde Dateien zu ändern.
// Gleicher Name/gleiche id noch einmal: ersetzt den alten Eintrag.

export const szenenPlaene = new Map();
export const reiter = new Map();
export const registry = { menueSchicht: null, turmErweiterung: null };

// erzeuge(daten) -> Szene (siehe ARCHITEKTUR.md)
export function registriereSzene(name, erzeuge) {
  szenenPlaene.set(name, erzeuge);
}

// {id, titel, reihenfolge, erzeuge(menue) -> Reiter}
export function registriereReiter(plan) {
  reiter.set(plan.id, plan);
}

// Schilder und Texte im spielbaren Hauptmenü (siehe ARCHITEKTUR.md)
export function registriereMenueSchicht(schicht) {
  registry.menueSchicht = schicht;
}

// Zusatz unten in der Turm-Ansicht (Live-Rennen)
export function registriereTurmErweiterung(erweiterung) {
  registry.turmErweiterung = erweiterung;
}
