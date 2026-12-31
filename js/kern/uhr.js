// Spieluhr in Millisekunden. Sie läuft nur mit den Spielschritten: in der
// Pause und im unsichtbaren Tab steht sie. Für echte Fristen (Netz)
// performance.now() nehmen.

let schritte = 0;

export const uhr = {
  jetzt: () => Math.round(schritte * 1000 / 60),
  weiter() { schritte++; }
};
