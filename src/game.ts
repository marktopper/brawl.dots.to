export type Keys =
  "left" | "right" | "jump" | "light" | "heavy" | "block" | "dodge";
export const step = 1 / 60;
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, n));
export const levels = ["Easy", "Normal", "Hard"];
export type Sample = number[]; // attack X,Y, hurtbox left,right,top,bottom (root relative)
export type Tracks = [Sample[], Sample[]];
export type Cue = { kind: string; x: number; y: number; power: number };
export class Fighter {
  x: number;
  prev: number;
  face: number;
  hp = 100;
  energy = 100;
  time = 0;
  duration = 0;
  state = "idle";
  hit = false;
  velocity = 0;
  phase = 0;
  serial = 0;
  constructor(public boar = false) {
    this.x = this.prev = boar ? 2.45 : -2.45;
    this.face = boar ? -1 : 1;
  }
  enter(state: string, duration = 0, velocity = 0) {
    this.state = state;
    this.duration = duration;
    this.time = 0;
    this.hit = false;
    this.velocity = velocity;
    this.serial++;
  }
  get u() {
    return clamp(this.time / (this.duration || 1), 0, 1);
  }
  get lift() {
    if (this.state === "jump") return 1.96 * 4 * this.u * (1 - this.u);
    if (this.state === "flip") return 1.04 * 4 * this.u * (1 - this.u);
    return 0;
  }
  get airborne() {
    return (
      ["flip", "jump"].includes(this.state) && this.u > 0.16 && this.u < 0.84
    );
  }
  get frame() {
    const t = this.u,
      wave = Math.sin(this.phase),
      loop = (this.phase / (2 * Math.PI)) % 1;
    if (this.boar) {
      switch (this.state) {
        case "sniff":
          return 30 + 21 * wave;
        case "walk":
        case "retreat":
          return 194 + 13 * (this.state === "walk" ? loop : 1 - loop);
        case "run":
        case "charge":
          return 79 + 9 * loop;
        case "paw":
          return 53 + 10 * t;
        case "warn":
          return 63 + 9 * t;
        case "tusk":
          return 91 + 16 * t;
        case "recover":
          return 100 + 13 * t;
        case "hurt":
          return 225 + 9 * t;
        case "stagger":
          return 224 + 15 * t;
        case "down":
          return 224 + 22 * Math.sin(t * Math.PI);
        case "dead":
          return 224 + 56 * t;
        case "victory":
          return 98 + 5 * wave;
        default:
          return 167 + 17 * wave;
      }
    }
    switch (this.state) {
      case "flip":
        return 11 + 29 * t;
      case "jump":
        return t < 0.5 ? 11 + 5 * t * 2 : 34 + 9 * (t - 0.5) * 2;
      case "dodge":
        return 76 + 16 * Math.sin(t * Math.PI);
      case "light":
        return 218 + 14 * t;
      case "heavy":
        return 198 + 46 * t;
      case "block":
        return 88 + wave * 2;
      case "hurt":
        return 92 + 6 * Math.sin(t * Math.PI);
      case "stagger":
        return 92 + 9 * Math.sin(t * Math.PI);
      case "down":
      case "dead":
        return 94 + 26 * t;
      case "rise":
        return 120 + 56 * t;
      case "victory":
        return 211 + 4 * wave;
      case "run":
      case "walk":
      case "back":
        return 61 + 3 * wave;
      default:
        return 62 + 14 * wave;
    }
  }
}
export function geometry(f: Fighter, tracks: Tracks) {
  const a = tracks[+f.boar],
    i = f.frame - 1,
    l = Math.floor(i),
    r = Math.ceil(i);
  const at = (k: number) => a[l][k] + (a[r][k] - a[l][k]) * (i - l);
  const dir = f.face * (f.boar ? -1 : 1);
  return {
    x: f.x + at(0) * dir,
    y: at(1) + f.lift,
    left: f.x + Math.min(at(2) * dir, at(3) * dir),
    right: f.x + Math.max(at(2) * dir, at(3) * dir),
    bottom: at(5) + f.lift,
    top: f.lift + at(4),
  };
}
export class Game {
  hero = new Fighter();
  foe = new Fighter(true);
  mode: "menu" | "intro" | "play" | "pause" | "ko" | "result" = "menu";
  held = new Set<Keys>();
  buffer = new Map<Keys, number>();
  scores = [0, 0];
  clock = 60;
  timer = 0;
  freeze = 0;
  winner = -1;
  difficulty = 1;
  wait = 0;
  moving = 0;
  round = 1;
  events: Cue[] = [];
  constructor(
    public tracks: Tracks,
    public random = Math.random,
  ) {}
  reset() {
    this.hero = new Fighter();
    this.foe = new Fighter(true);
    this.mode = "intro";
    this.timer = 1.65;
    this.clock = 60;
    this.wait = 0.38;
    this.freeze = this.moving = 0;
    this.winner = -1;
    this.clear();
    this.events = [];
    this.cue("round");
  }
  start() {
    this.scores = [0, 0];
    this.round = 1;
    this.reset();
  }
  clear() {
    this.held.clear();
    this.buffer.clear();
  }
  press(k: Keys) {
    if (this.mode === "play" && !this.held.has(k)) this.buffer.set(k, 0.16);
    this.held.add(k);
  }
  release(k: Keys) {
    this.held.delete(k);
  }
  cue(kind: string, x = 0, y = 0, power = 1) {
    this.events.push({ kind, x, y, power });
  }
  player() {
    const p = this.hero,
      h = this.held,
      b = this.buffer,
      dir = +h.has("right") - +h.has("left");
    if (p.duration) return;
    p.face = Math.sign(this.foe.x - p.x) || p.face;
    const forward = dir === p.face;
    const action = (
      key: Keys,
      cost: number,
      state: string,
      time: number,
      v = 0,
    ) => {
      if (!b.has(key) || p.energy < cost) return false;
      b.delete(key);
      p.energy -= cost;
      p.enter(state, time, v);
      this.moving = 0;
      return true;
    };
    if (
      action("dodge", 20, "dodge", 0.38, -p.face * 5) ||
      action(
        "jump",
        forward ? 20 : 12,
        forward ? "flip" : "jump",
        0.79,
        dir * (forward ? 3.7 : 2.4),
      )
    ) {
      this.cue("jump", p.x);
      return;
    }
    if (
      action("heavy", 32, "heavy", 0.94) ||
      action("light", 15, "light", 0.46)
    )
      return;
    const block = h.has("block") && p.energy >= 2;
    this.moving = dir && !block ? this.moving + step : 0;
    const run = this.moving > 0.42 && forward;
    const state = block
      ? "block"
      : !dir
        ? "idle"
        : !forward
          ? "back"
          : run
            ? "run"
            : "walk";
    if (p.state !== state) p.enter(state);
    p.velocity = block ? 0 : dir * (run ? 4 : forward ? 2.35 : 1.9);
  }
  ai() {
    const f = this.foe,
      dist = Math.abs(this.hero.x - f.x),
      rage = f.hp < 30,
      d = this.difficulty;
    if (f.duration) return;
    f.face = Math.sign(this.hero.x - f.x) || f.face;
    this.wait -= step;
    if (
      this.wait > 0 ||
      this.hero.state === "down" ||
      this.hero.state === "rise"
    )
      return;
    const roll = this.random(),
      speed = (rage ? 1.27 : 1) * (0.87 + d * 0.13);
    this.wait = (0.12 + this.random() * 0.38) / speed;
    if (dist < 1.88 && f.energy >= 14 && roll < 0.74) {
      f.energy -= 14;
      f.enter("tusk", 0.71 / speed);
      this.cue("grunt", f.x);
    } else if (dist < 2.1 && Math.abs(f.x - f.face * 1.8) < 5) {
      f.enter("retreat", 0.67, -f.face * 2.7);
    } else if (dist > 3.32 && f.energy >= 30 && roll < (rage ? 0.88 : 0.63)) {
      f.enter("paw", 0.43 / speed);
      this.cue("paw", f.x);
    } else if (roll > 0.88 || f.energy < 14) f.enter("sniff", 0.68 / speed);
    else if (dist > 1.65)
      f.enter(
        dist > 5 ? "run" : "walk",
        Math.min(0.64, (dist - 1.42) / (dist > 5 ? 3 : 1.55)),
        f.face * (dist > 5 ? 3 : 1.55),
      );
    else {
      f.energy -= 14;
      f.enter("tusk", 0.86 / speed);
    }
  }
  finish(a: Fighter) {
    switch (a.state) {
      case "paw":
        a.enter(
          "warn",
          (0.68 - 0.09 * this.difficulty) * (a.hp < 30 ? 0.8 : 1),
        );
        this.cue("warn", a.x);
        return;
      case "warn":
        a.energy -= 30;
        a.enter("charge", 1.22);
        this.cue("charge", a.x);
        return;
      case "charge":
        a.enter("recover", 1.06 - 0.1 * this.difficulty);
        this.cue("ground", a.x);
        return;
      case "down":
        if (!a.boar) {
          a.enter("rise", 0.93);
          return;
        }
        break;
      case "jump":
      case "flip":
        this.cue("ground", a.x);
        break;
    }
    a.enter("idle");
  }
  strike(a: Fighter, b: Fighter) {
    const s = a.state,
      t = a.u;
    if (
      a.hit ||
      ["down", "rise", "dead"].includes(b.state) ||
      (b.state === "dodge" && b.u > 0.06 && b.u < 0.8)
    )
      return;
    if (!(
      (s === "light" && t >= 0.32 && t < 0.78) ||
      (s === "heavy" && t >= 0.53 && t < 0.72) ||
      (s === "charge" && t > 0.08) ||
      (s === "tusk" && t > 0.26 && t < 0.69)
    ))
      return;
    const hit = geometry(a, this.tracks),
      body = geometry(b, this.tracks),
      r = a.boar ? 0.36 : 0.29;
    if (
      hit.x + r < body.left ||
      hit.x - r > body.right ||
      hit.y + r < body.bottom ||
      hit.y - r > body.top
    )
      return;
    a.hit = true;
    const strong = s === "heavy" || s === "charge",
      power = strong ? 2 : 1,
      guard = b.state === "block" && b.energy >= power * 11;
    const damage =
      s === "heavy"
        ? 34
        : s === "light"
          ? 16
          : (s === "charge" ? 26 : 13) * (0.8 + 0.2 * this.difficulty);
    b.hp = Math.max(0, b.hp - (guard ? 2 : Math.round(damage)));
    this.freeze = guard ? 0.045 : 0.046 * power;
    this.cue(guard ? "guard" : "impact", hit.x, hit.y, power * a.face);
    if (!b.hp) {
      this.end(+a.boar);
      return;
    }
    if (guard) {
      b.energy -= 11 * power;
      b.x = clamp(b.x + 0.2 * a.face, -5, 5);
    } else {
      const down = s === "charge" || (s === "heavy" && b.hp < 31);
      b.enter(
        down ? "down" : strong || b.state === "block" ? "stagger" : "hurt",
        down ? 0.67 : strong ? 0.46 : 0.23,
        a.face * (strong ? 2.5 : 1.6),
      );
      if (b.boar) this.wait = 0.17;
    }
    if (s === "charge") a.enter("recover", 0.8);
  }
  end(w: number) {
    this.mode = "ko";
    this.winner = w;
    this.timer = 3.1;
    this.clear();
    if (w >= 0) this.scores[w]++;
    const fighters = [this.hero, this.foe];
    fighters.forEach((f, i) =>
      f.enter(i === w ? "victory" : w < 0 ? "idle" : "dead", f.boar ? 1.5 : 1),
    );
    this.cue(w === 0 ? "win" : w === 1 ? "lose" : "round");
  }
  tick() {
    if (this.mode === "pause" || this.mode === "result") return;
    const p = this.hero,
      f = this.foe;
    for (const a of [p, f]) a.prev = a.x;
    if (this.freeze > 0) {
      this.freeze -= step;
      return;
    }
    this.timer -= step;
    if (this.mode === "ko") {
      for (const a of [p, f]) {
        a.time += step * (this.timer > 2.5 ? 0.45 : 1);
        a.phase += step * 3;
      }
      if (this.timer <= 0) {
        if (Math.max(...this.scores) >= 2) this.mode = "result";
        else {
          this.round++;
          this.reset();
        }
      }
      return;
    }
    if (this.mode !== "play") {
      p.phase += step * 1.65;
      f.phase += step * 1.21;
      if (this.mode === "intro" && this.timer <= 0) {
        this.mode = "play";
        this.cue("fight");
      }
      return;
    }
    this.clock -= step;
    if (this.clock <= 0) {
      this.clock = 0;
      this.end(p.hp === f.hp ? -1 : p.hp > f.hp ? 0 : 1);
      return;
    }
    for (const a of [p, f]) {
      a.time += step;
      if (a.duration && a.time >= a.duration) this.finish(a);
    }
    this.player();
    this.ai();
    for (const [k, v] of this.buffer)
      if (v <= step) this.buffer.delete(k);
      else this.buffer.set(k, v - step);
    for (const a of [p, f]) {
      const s = a.state;
      if (s === "charge") a.velocity = a.face * Math.min(9, 3 + 16 * a.time);
      if (["down", "hurt", "stagger"].includes(s)) a.velocity *= 0.935;
      if (
        ["idle", "walk", "back", "sniff", "retreat", "recover", "run"].includes(
          s,
        )
      )
        a.energy = Math.min(100, a.energy + step * (a.boar ? 24 : 29));
      const speed = Math.abs(a.velocity);
      const phase = a.phase;
      a.phase += step * (speed > 0.1 ? speed * (a.boar ? 3 : 4.7) : 2);
      if (
        speed > 1 &&
        Math.floor(phase / Math.PI) !== Math.floor(a.phase / Math.PI) &&
        !a.airborne
      )
        this.cue("step", a.x, 0, s === "charge" ? 2 : 1);
      a.x = clamp(a.x + step * a.velocity, -5, 5);
      if (
        s === "charge" &&
        ((Math.abs(a.x) === 5 && Math.sign(a.x) === a.face) ||
          (p.x - a.x) * a.face < -0.64)
      )
        this.finish(a);
      const sw = s === "light" ? 0.108 : s === "heavy" ? 0.435 : 0;
      if (sw && a.time >= sw && a.time - step < sw)
        this.cue("swing", a.x, 1, s === "heavy" ? 2 : 1);
      if (s === "down" && a.time >= 0.32 && a.time - step < 0.32)
        this.cue("ground", a.x, 0, 2);
    }
    const sep = Math.abs(p.x - f.x);
    if (sep < 1.12 && !p.airborne && p.state !== "down" && p.state !== "rise") {
      const sign = Math.sign(f.x - p.x) || p.face;
      let m = clamp((p.x + f.x) / 2, -4.44, 4.44);
      p.x = m - sign * 0.56;
      f.x = m + sign * 0.56;
    }
    this.strike(p, f);
    if (this.mode === "play") this.strike(f, p);
  }
}
