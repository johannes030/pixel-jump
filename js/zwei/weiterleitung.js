// Server für die Verbindung zwischen zwei Geräten.
// STUN hilft, sich direkt zu finden (reicht meist nur im selben WLAN).
// Über verschiedene Netze oder mobile Daten braucht es zusätzlich einen
// Weiterleitungs-Server (TURN) mit eigenem Konto. Seine Zugangsdaten sind auf
// der Seite für jeden lesbar, also nur ein kostenloses Konto ohne Zahlungsart.
// Eintrag:  { urls: 'turn:ADRESSE:3478', username: '...', credential: '...' }

export const SERVER = [
  { urls: 'stun:stun.l.google.com:19302' }
];
