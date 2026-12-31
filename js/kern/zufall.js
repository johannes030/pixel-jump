// Zufall. "Zufall" hat die Methoden random(), randint(a, b), choice(liste)
// und uniform(a, b). TurmZufall rechnet genau wie random.Random in Python
// (Mersenne Twister): derselbe Code gibt hier und in der .exe denselben Turm.

export class Zufall {
  random() { return Math.random(); }
  randint(a, b) { return a + Math.floor(this.random() * (b - a + 1)); }
  choice(liste) { return liste[Math.floor(this.random() * liste.length)]; }
  uniform(a, b) { return a + (b - a) * this.random(); }
}

export const zufall = new Zufall();

export class TurmZufall extends Zufall {
  // worte: der Seed als 32-Bit-Zahlen, niederwertigste zuerst
  constructor(worte) {
    super();
    const key = [...worte];
    while (key.length > 1 && key[key.length - 1] === 0) key.pop();
    const mt = this.mt = new Uint32Array(624);
    mt[0] = 19650218;
    for (let i = 1; i < 624; i++) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = (Math.imul(1812433253, p) + i) >>> 0;
    }
    let i = 1, j = 0;
    for (let k = Math.max(624, key.length); k; k--) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(p, 1664525)) + key[j] + j) >>> 0;
      i++; j++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (let k = 623; k; k--) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(p, 1566083941)) - i) >>> 0;
      i++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
    }
    mt[0] = 0x80000000;
    this.index = 624;
  }

  u32() {
    const mt = this.mt;
    if (this.index >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
        mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      this.index = 0;
    }
    let y = mt[this.index++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  random() {
    const a = this.u32() >>> 5, b = this.u32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  // Zahl von 0 bis n-1, wie _randbelow
  unter(n) {
    const k = 32 - Math.clz32(n);
    let r = this.u32() >>> (32 - k);
    while (r >= n) r = this.u32() >>> (32 - k);
    return r;
  }

  randint(a, b) { return a + this.unter(b - a + 1); }
  choice(liste) { return liste[this.unter(liste.length)]; }
}
