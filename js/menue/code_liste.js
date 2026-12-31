// community_codes/codes.json wie code_liste.py: Codes stehen dort nur als
// PBKDF2-Prüfsumme (SHA-256) mit Salz. Die Datei ist fremd und wird geprüft.

export const MAX_RUNDEN = 1000000, MAX_GROESSE = 200000, MAX_CODES = 500, MAX_LAENGE = 20;

export const leer = () => ({ salz: '0'.repeat(32), runden: 200000, codes: [] });

// Text -> Liste; wirft, wenn sie nicht taugt
export function lese(text) {
  if (text.length > MAX_GROESSE) throw new Error('zu groß');
  const { salz, runden, codes } = JSON.parse(text);
  if (typeof salz !== 'string' || !/^[0-9a-f]{16,64}$/.test(salz) || salz.length % 2 ||
      !Number.isInteger(runden) || runden < 1 || runden > MAX_RUNDEN || !Array.isArray(codes)) {
    throw new Error('falscher Aufbau');
  }
  return {
    salz, runden,
    codes: codes.slice(0, MAX_CODES).filter((e) => e && typeof e.summe === 'string' &&
      /^[0-9a-f]{64}$/.test(e.summe) && typeof e.skin === 'string' && e.skin.length <= 40)
      .map((e) => ({ summe: e.summe, skin: e.skin }))
  };
}

export async function summe(code, liste) {
  const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const salz = Uint8Array.from(liste.salz.match(/../g), (h) => parseInt(h, 16));
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: liste.runden }, roh, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Skin-Datei zum Code oder null
export async function suche(code, liste) {
  if (!liste.codes.length) return null;
  const gesucht = await summe(code, liste);
  return liste.codes.find((e) => e.summe === gesucht)?.skin ?? null;
}
