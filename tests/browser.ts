import { chromium, type Page } from "playwright";
import assert from "node:assert/strict";
import type { Game } from "../src/game";
import type { Sound } from "../src/audio";
import { mkdirSync, writeFileSync } from "node:fs";

declare global {
  interface Window {
    game: Game;
    sound: Sound;
    audioStop: () => Promise<number[]>;
  }
}
const base = process.env.URL || "http://127.0.0.1:5182";
const output = "test-results";
mkdirSync(output, { recursive: true });
const errors: string[] = [];
const browser = await chromium.launch({ channel: "chrome" });
async function open(mobile = false, record = false) {
  const viewport = mobile
    ? { width: 844, height: 390 }
    : { width: 1280, height: 720 };
  const page = await browser.newPage({
    viewport,
    hasTouch: mobile,
    isMobile: mobile,
    recordVideo: record ? { dir: output, size: viewport } : undefined,
  });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push(res.url());
  });
  if (!record)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "getGamepads", {
        configurable: true,
        value: () => {
          throw new DOMException("Denied", "SecurityError");
        },
      });
    });
  await page.goto(base);
  await page.locator("#play").waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.waitForTimeout(720);
  return page;
}
async function shot(p: Page, name: string) {
  await p.screenshot({ path: output + "/" + name + ".jpg", quality: 94 });
}
async function mobile() {
  const p = await open(true);
  await shot(p, "landscape");
  await p.tap("#play");
  await p.waitForFunction(() => document.body.dataset.mode === "play");
  await p.tap("[data-key=light]");
  await shot(p, "mobile");
  if (!process.env.URL) {
    await p.waitForTimeout(420);
    const session = await p.context().newCDPSession(p);
    const points = await Promise.all(
      ["right", "jump"].map(async (key, id) => {
        const box = (await p.locator("[data-key=" + key + "]").boundingBox())!;
        return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }),
    );
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points,
    });
    await p.waitForFunction(() => window.game.hero.state === "flip", null, {
      timeout: 1500,
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  await p.tap("#pause");
  await p.tap("#home");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(600);
  await shot(p, "portrait");
  await p.tap("#play");
  await p.waitForFunction(() => document.body.dataset.mode === "play");
  if (!process.env.URL) {
    await p.evaluate(() => {
      window.game.hero.x = -5;
      window.game.foe.x = 5;
      window.game.wait = 4;
    });
    await p.waitForTimeout(800);
  }
  await shot(p, "portrait-fight");
  await p.close();
  console.log("Touch and layout checks passed");
}
async function controls() {
  const p = await open();
  await shot(p, "menu");
  await p.click("#settings");
  await p.locator("#effects").press("ArrowLeft");
  await p.click("#reduce");
  await p.click("#confirm");
  await p.click("#controls");
  await p.click("#confirm");
  await p.click("#prev");
  await p.click("#next");
  await p.click("#play");
  await p.waitForFunction(() => document.body.dataset.mode === "play");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("#heading").innerText(), "Paused");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.body.dataset.mode === "play");
  if (!process.env.URL) {
    await p.evaluate(() => {
      window.game.foe.enter("idle");
      window.game.wait = 20;
    });
    await p.evaluate(() => {
      Object.defineProperty(navigator, "getGamepads", {
        configurable: true,
        value: () => [{ axes: [-1], buttons: [] }],
      });
    });
    await p.waitForFunction(() => window.game.hero.state === "back");
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => window.game.mode === "pause");
    await p.keyboard.press("Escape");
    await p.waitForFunction(
      () => window.game.mode === "play" && window.game.hero.state === "back",
    );
    await p.evaluate(
      () =>
        Object.defineProperty(navigator, "getGamepads", {
          configurable: true,
          value: () => [],
        }) && true,
    );
    await p.waitForFunction(() => window.game.hero.state === "idle");
    for (const [code, state] of [
      ["a", "back"],
      ["d", "walk"],
      ["l", "block"],
      ["Shift", "dodge"],
      ["Space", "jump"],
      ["j", "light"],
      ["k", "heavy"],
    ]) {
      await p.keyboard.down(code);
      await p.waitForFunction((s) => window.game.hero.state === s, state, {
        timeout: 2500,
      });
      await p.keyboard.up(code);
      await p.waitForFunction(() => window.game.hero.state === "idle");
    }
    await p.evaluate(() => {
      window.game.wait = 0;
      window.game.random = () => 0.32;
    });
    await p.waitForFunction(() => window.game.hero.state === "down");
    await p.waitForFunction(() => window.game.hero.state === "rise");
    await p.waitForFunction(() => window.game.mode === "ko", null, {
      timeout: 30000,
    });
    const afterBlur = await p.evaluate(() => {
      const g = window.game;
      const clock = g.timer;
      window.dispatchEvent(new Event("blur"));
      for (let i = 0; i < 620; i++) g.tick();
      return [g.mode, g.round, g.timer === clock];
    });
    assert.deepEqual(afterBlur, ["pause", 1, true]);
    await p.click("#confirm");
    // Fast forward only the unattended loss with ordinary simulation steps.
    await p.evaluate(() => {
      for (let i = 0; i < 8000 && window.game.mode !== "result"; i++)
        window.game.tick();
      window.game.events.length = 0;
    });
    await p.locator("#confirm").waitFor();
    assert.equal(await p.locator("#heading").textContent(), "Defeat");
    await p.keyboard.press("r");
    await p.waitForFunction(() => window.game.mode === "intro");
  }
  await p.close();
  console.log("Desktop checks passed");
}
async function fight() {
  const p = await open(false, true);
  await p.evaluate(() => {
    document.addEventListener(
      "pointerdown",
      () => {
        const audio = window.sound;
        const stream = audio.ctx!.createMediaStreamDestination();
        audio.effects!.connect(stream);
        audio.music!.connect(stream);
        const recorder = new MediaRecorder(stream.stream);
        const parts: Blob[] = [];
        recorder.ondataavailable = (e) => parts.push(e.data);
        recorder.start();
        window.audioStop = () =>
          new Promise((resolve) => {
            recorder.onstop = async () =>
              resolve(
                Array.from(new Uint8Array(await new Blob(parts).arrayBuffer())),
              );
            recorder.stop();
          });
      },
      { once: true },
    );
  });
  await p.waitForTimeout(550);
  await p.click("#play");
  await p.waitForFunction(() => document.body.dataset.mode === "play");
  await p.evaluate(() => {
    const g = window.game;
    g.random = () => 0.32;
    const keys = new Set<string>();
    let last = performance.now(),
      frames = 0,
      total = 0;
    function key(code: string, on: boolean) {
      if (on === keys.has(code)) return;
      if (on) keys.add(code);
      else keys.delete(code);
      window.dispatchEvent(
        new KeyboardEvent(on ? "keydown" : "keyup", { code }),
      );
    }
    function play(now: number) {
      const h = g.hero,
        b = g.foe,
        dist = Math.abs(b.x - h.x),
        ready = g.mode === "play" && !h.duration;
      const flip = b.state === "charge" && dist > 2.65 && dist < 4.2;
      const forward =
        ready &&
        (flip ||
          (dist > 1.92 &&
            b.state !== "warn" &&
            b.state !== "paw" &&
            b.state !== "charge"));
      key("KeyD", forward && b.x > h.x);
      key("KeyA", forward && b.x < h.x);
      key("Space", ready && flip);
      key("KeyK", ready && dist <= 1.92 && h.energy >= 32);
      key("KeyJ", ready && dist <= 1.92 && h.energy < 32 && h.energy >= 15);
      key("KeyL", ready && dist < 1.92 && h.energy < 15 && b.state === "tusk");
      if (g.mode === "play") {
        frames++;
        total += now - last;
      }
      last = now;
      if (g.mode !== "result") requestAnimationFrame(play);
      else
        document.body.dataset.fps = String(Math.round((frames * 1000) / total));
    }
    requestAnimationFrame(play);
  });
  await p.waitForFunction(() => window.game.foe.state === "warn");
  await shot(p, "fight");
  await p.waitForFunction(
    () => window.game.hero.state === "flip" && window.game.hero.u > 0.35,
  );
  await shot(p, "flip");
  await p.waitForFunction(() => window.game.foe.hp < 100);
  await shot(p, "hit");
  await p.waitForFunction(() => document.body.dataset.fps, null, {
    timeout: 100000,
  });
  console.log(
    "Recorded match",
    await p.evaluate(() => [
      window.game.scores,
      document.body.dataset.fps + " fps",
    ]),
  );
  await shot(p, "result");
  await p.waitForTimeout(700);
  const audio = await p.evaluate(() => window.audioStop());
  writeFileSync(output + "/sound.webm", Buffer.from(audio));
  const path = await p.video()!.path();
  await p.close();
  console.log(path);
}
try {
  if (process.env.RECORD) await fight();
  else {
    await controls();
    await mobile();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
