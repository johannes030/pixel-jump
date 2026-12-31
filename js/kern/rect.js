// Rechteck mit ganzen Zahlen, das sich wie pygame.Rect verhält.

// Wie round() in Python: genau in der Mitte zur geraden Zahl
export function pyRound(x) {
  const u = Math.floor(x);
  const rest = x - u;
  if (rest < 0.5) return u;
  if (rest > 0.5) return u + 1;
  return u % 2 === 0 ? u : u + 1;
}

const h = (n) => Math.trunc(n / 2);

export class Rect {
  constructor(x, y, w, hoehe) {
    this.x = x; this.y = y; this.w = w; this.h = hoehe;
  }
  get left() { return this.x; }
  set left(w) { this.x = w; }
  get right() { return this.x + this.w; }
  set right(w) { this.x = w - this.w; }
  get top() { return this.y; }
  set top(w) { this.y = w; }
  get bottom() { return this.y + this.h; }
  set bottom(w) { this.y = w - this.h; }
  get width() { return this.w; }
  get height() { return this.h; }
  get centerx() { return this.x + h(this.w); }
  set centerx(w) { this.x = w - h(this.w); }
  get centery() { return this.y + h(this.h); }
  set centery(w) { this.y = w - h(this.h); }
  get midtop() { return [this.centerx, this.y]; }
  get midbottom() { return [this.centerx, this.bottom]; }
  set midbottom([x, y]) { this.centerx = x; this.bottom = y; }
  get center() { return [this.centerx, this.centery]; }
  set center([x, y]) { this.centerx = x; this.centery = y; }

  copy() { return new Rect(this.x, this.y, this.w, this.h); }

  inflate(dx, dy) {
    return new Rect(this.x - h(dx), this.y - h(dy), this.w + dx, this.h + dy);
  }

  colliderect(r) {
    return this.w > 0 && this.h > 0 && r.w > 0 && r.h > 0 &&
      this.x < r.x + r.w && r.x < this.x + this.w &&
      this.y < r.y + r.h && r.y < this.y + this.h;
  }

  contains(x, y) {
    return x >= this.x && x < this.x + this.w && y >= this.y && y < this.y + this.h;
  }
}
