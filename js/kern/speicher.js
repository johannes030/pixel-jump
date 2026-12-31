// Speichern im Browser (localStorage). Geht das nicht (privates Fenster,
// Speicher voll), bleibt alles bis zum Schließen im Arbeitsspeicher.

const VORSATZ = 'pixeljump.';
const ersatz = new Map();

export const speicher = {
  // Gibt immer eine eigene Kopie zurück, oder "standard"
  lese(name, standard = null) {
    let text = ersatz.get(name);
    if (text === undefined) {
      try { text = localStorage.getItem(VORSATZ + name); } catch { text = null; }
    }
    if (text === null || text === undefined) return standard;
    try { return JSON.parse(text); } catch { return standard; }
  },

  // false, wenn es nur bis zum Schließen gemerkt wird
  schreibe(name, wert) {
    const text = JSON.stringify(wert);
    try {
      localStorage.setItem(VORSATZ + name, text);
      ersatz.delete(name);
      return true;
    } catch {
      ersatz.set(name, text);
      return false;
    }
  },

  loesche(name) {
    ersatz.delete(name);
    try { localStorage.removeItem(VORSATZ + name); } catch { /* egal */ }
  }
};
