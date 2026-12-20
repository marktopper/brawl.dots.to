import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Game, geometry, type Tracks } from "../src/game";
const tracks = ["bram", "briar"].map((n) =>
  JSON.parse(readFileSync("public/" + n + ".json", "utf8")),
) as Tracks;
function play() {
  const g = new Game(tracks, () => 0.32);
  g.start();
  g.mode = "play";
  g.hero.x = -0.8;
  g.foe.x = 0.8;
  g.wait = 5;
  return g;
}
function run(g: Game, n: number) {
  while (n-- > 0) g.tick();
}
test("light swings hit once and cost stamina", () => {
  const g = play();
  g.press("light");
  run(g, 7);
  assert.equal(g.foe.hp, 100);
  run(g, 14);
  assert.equal(g.foe.hp, 84);
  assert.equal(g.hero.energy, 85);
  run(g, 16);
  assert.equal(g.foe.hp, 84);
});
test("actual blade misses at range, mirroring works", () => {
  const g = play();
  g.foe.x = -4;
  g.press("heavy");
  run(g, 36);
  assert.equal(g.foe.hp, 100);
  assert.ok(geometry(g.hero, tracks).x < g.hero.x);
  g.foe.x = -2.3;
  run(g, 9);
  assert.equal(g.foe.hp, 66);
});
test("exhaustion and attack buffering", () => {
  const g = play();
  g.hero.energy = 0;
  g.press("heavy");
  run(g, 11);
  assert.equal(g.hero.state, "idle");
  g.release("heavy");
  g.hero.energy = 100;
  g.press("light");
  run(g, 28);
  g.press("heavy");
  run(g, 9);
  assert.equal(g.hero.state, "heavy");
});
test("charge telegraph, guard, knockdown and recovery", () => {
  for (const guard of [true, false]) {
    const g = play();
    g.wait = 0;
    g.foe.x = 3;
    if (guard) g.press("block");
    run(g, 1);
    assert.equal(g.foe.state, "paw");
    run(g, 32);
    assert.equal(g.foe.state, "warn");
    run(g, 70);
    assert.equal(g.hero.hp, guard ? 98 : 74);
    assert.equal(g.hero.state, guard ? "block" : "down");
    g.wait = 5;
    run(g, 125);
    assert.ok(["idle", "block"].includes(g.hero.state));
  }
});
test("flip crosses charge and turns to punish, dodge has limited invulnerability", () => {
  const g = play();
  g.foe.x = 2.7;
  g.foe.enter("charge", 1.22);
  g.press("right");
  g.press("jump");
  run(g, 48);
  g.release("right");
  run(g, 8);
  assert.equal(g.hero.hp, 100);
  assert.ok(g.foe.x < g.hero.x);
  assert.equal(g.hero.face, -1);
  const d = play();
  d.foe.enter("tusk", 0.7);
  d.foe.time = 0.3;
  d.hero.enter("dodge", 0.38);
  d.hero.time = 0.15;
  d.strike(d.foe, d.hero);
  assert.equal(d.hero.hp, 100);
  d.hero.time = 0.36;
  d.strike(d.foe, d.hero);
  assert.equal(d.hero.hp, 87);
});
test("clock pause, two KOs, rematch", () => {
  const g = play();
  g.mode = "pause";
  run(g, 200);
  assert.equal(g.clock, 60);
  g.mode = "play";
  for (let i = 0; i < 2; i++) {
    g.foe.hp = 1;
    g.foe.x = 0.8;
    g.hero.x = -0.8;
    g.wait = 3;
    g.press("heavy");
    run(g, 50);
    assert.equal(g.mode, "ko");
    run(g, 289);
  }
  assert.equal(g.mode, "result");
  assert.equal(g.scores[0], 2);
  g.start();
  assert.equal(g.round, 1);
  assert.equal(g.foe.hp, 100);
  assert.deepEqual(g.scores, [0, 0]);
});
test("idle player loses to every difficulty without scripted hits", () => {
  for (let level = 0; level < 3; level++) {
    const g = play();
    g.difficulty = level;
    g.wait = 0;
    run(g, 60 * 135);
    assert.equal(g.mode, "result");
    assert.equal(g.winner, 1);
  }
});
test("time limit, ties and health advantage", () => {
  const g = play();
  g.clock = 0.01;
  g.tick();
  assert.equal(g.winner, -1);
  run(g, 300);
  g.clock = 0.01;
  g.hero.hp = 55;
  g.tick();
  assert.equal(g.winner, 1);
});
