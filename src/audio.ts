import type { Cue } from "./game";
export class Sound {
  ctx?: AudioContext;
  music?: GainNode;
  effects?: GainNode;
  beat = 0;
  next = 0;
  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      this.music = c.createGain();
      this.effects = c.createGain();
      this.music.connect(c.destination);
      this.effects.connect(c.destination);
    }
    void this.ctx.resume().catch(() => {});
  }
  levels(m: number, e: number) {
    if (this.music && this.effects) {
      this.music.gain.value = m / 100;
      this.effects.gain.value = e / 100;
    }
  }
  tone(
    freq: number,
    end: number,
    len: number,
    amp: number,
    type: OscillatorType = "sine",
    bus = this.effects,
    delay = 0,
  ) {
    const c = this.ctx;
    if (!c || !bus) return;
    const o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(end, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + len);
  }
  noise(freq: number, len: number, amp: number, bus = this.effects) {
    const c = this.ctx;
    if (!c || !bus) return;
    const src = c.createBufferSource(),
      g = c.createGain(),
      filter = c.createBiquadFilter(),
      buf = c.createBuffer(1, Math.ceil(len * c.sampleRate), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    filter.type = "lowpass";
    filter.frequency.value = freq;
    g.gain.setValueAtTime(amp, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + len);
    src.connect(filter).connect(g).connect(bus);
    src.start();
  }
  score() {
    if (!this.ctx || this.ctx.currentTime < this.next) return;
    this.next = this.ctx.currentTime + 0.36;
    const n = this.beat++ % 16,
      hz = [
        147, 220, 294, 220, 196, 165, 147, 110, 131, 196, 262, 220, 196, 175,
        165, 110,
      ][n];
    this.tone(hz, hz * 0.995, 0.87, 0.105, "triangle", this.music);
    if (n % 4 === 0) {
      this.tone(116, 40, 0.44, 0.28, "sine", this.music);
      this.noise(520, 2, 0.07, this.music);
    }
    if (n === 6 || n === 14)
      this.tone(1600, 2200, 0.2, 0.016, "sine", this.music);
  }
  play({ kind, power }: Cue) {
    const k = Math.abs(power);
    if (["win", "lose", "round", "fight"].includes(kind)) {
      const notes =
        kind === "win"
          ? [147, 220, 294, 440]
          : kind === "lose"
            ? [175, 131, 87]
            : [147, 220];
      notes.forEach((f, i) =>
        this.tone(f, f, 0.94, 0.18, "triangle", this.effects, 0.14 * i),
      );
    } else if (["warn", "grunt", "charge"].includes(kind)) {
      this.tone(142, 42, 0.49, 0.11, "sawtooth");
      this.noise(470, 0.57, 0.45);
    } else if (kind === "impact" || kind === "guard") {
      this.tone(172, 33, 0.3, 0.35 * k);
      this.noise(2700, 0.22, 0.46);
      this.tone(kind === "guard" ? 1280 : 680, 490, 0.4, 0.1, "triangle");
    } else if (kind === "swing" || kind === "jump") {
      this.noise(1900, 0.28, 0.21 * k);
    } else {
      this.noise(490, 0.19, 0.3 * k);
      this.tone(96, 44, 0.16, 0.12 * k);
      this.tone(1660, 1340, 0.09, 0.014);
    }
  }
}
