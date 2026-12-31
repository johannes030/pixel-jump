// SHA-256 ohne crypto.subtle (das gibt es über http im WLAN nicht).
// sha256(text) -> 32 Bytes (Uint8Array), sha256Hex(text) -> Hex-Text

const K = [];
const H0 = [];
for (let n = 2; K.length < 64; n++) {
  let prim = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) { prim = false; break; }
  if (!prim) continue;
  if (H0.length < 8) H0.push((Math.sqrt(n) % 1 * 4294967296) >>> 0);
  K.push((Math.cbrt(n) % 1 * 4294967296) >>> 0);
}

const dreh = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(text) {
  const daten = typeof text === 'string' ? new TextEncoder().encode(text) : text;
  const laenge = ((daten.length + 9 + 63) >> 6) << 6;
  const block = new Uint8Array(laenge);
  block.set(daten);
  block[daten.length] = 0x80;
  const sicht = new DataView(block.buffer);
  sicht.setUint32(laenge - 8, Math.floor(daten.length / 0x20000000));
  sicht.setUint32(laenge - 4, (daten.length << 3) >>> 0);

  const hash = H0.slice();
  const w = new Uint32Array(64);
  for (let start = 0; start < laenge; start += 64) {
    for (let i = 0; i < 16; i++) w[i] = sicht.getUint32(start + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = dreh(w[i - 15], 7) ^ dreh(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = dreh(w[i - 2], 17) ^ dreh(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (dreh(e, 6) ^ dreh(e, 11) ^ dreh(e, 25)) +
        ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((dreh(a, 2) ^ dreh(a, 13) ^ dreh(a, 22)) +
        ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((x, i) => { hash[i] = (hash[i] + x) >>> 0; });
  }

  const aus = new Uint8Array(32);
  const ziel = new DataView(aus.buffer);
  hash.forEach((x, i) => ziel.setUint32(i * 4, x));
  return aus;
}

export const sha256Hex = (text) =>
  [...sha256(text)].map((b) => b.toString(16).padStart(2, '0')).join('');
