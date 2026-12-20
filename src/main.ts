import "./style.css";
import { Game, step, levels, type Tracks } from "./game";
import { makeView } from "./view";
import { Sound } from "./audio";
import { inputs } from "./input";
const $ = (id: string) => document.getElementById(id)!;
const panel = $("panel") as HTMLDialogElement;
const prefs = {
  music: 32,
  effects: 72,
  mute: false,
  level: 1,
  reduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
  rumble: true,
  wins: 0,
  losses: 0,
};
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem("wildwood-v1") || "{}"));
} catch {}
const sound = new Sound();
function save() {
  try {
    localStorage.setItem("wildwood-v1", JSON.stringify(prefs));
  } catch {}
  $("sound").textContent = prefs.mute ? "×" : "♫";
  $("sound").setAttribute("aria-pressed", String(!prefs.mute));
  $("record").textContent =
    prefs.wins + " Wins　/　" + prefs.losses + " Losses";
  $("level").textContent = levels[prefs.level];
  sound.levels(prefs.mute ? 0 : prefs.music, prefs.mute ? 0 : prefs.effects);
}
async function boot() {
  const canvas = $("arena") as HTMLCanvasElement;
  if (
    !canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    })
  )
    throw Error(
      "WebGL 2 is unavailable. Enable hardware acceleration or try another browser.",
    );
  const [view, tracks] = await Promise.all([
    makeView(canvas),
    Promise.all(
      ["bram", "briar"].map(async (n) =>
        (await fetch("/" + n + ".json")).json(),
      ),
    ),
  ]);
  const game = new Game(tracks as Tracks);
  if (import.meta.env.DEV) Object.assign(window, { game, sound });
  for (const id of ["music", "effects", "reduce", "rumble"] as const) {
    const el = $(id) as HTMLInputElement;
    if (id === "music" || id === "effects") {
      el.value = String(prefs[id]);
      el.oninput = () => {
        prefs[id] = +el.value;
        save();
      };
    } else {
      el.checked = prefs[id];
      el.onchange = () => {
        prefs[id] = el.checked;
        save();
      };
    }
  }
  let paused: "play" | "intro" | "ko" = "play";
  function modal(title: string, action: string, part = "") {
    $("heading").textContent = title;
    $("confirm").textContent = action;
    for (const name of ["instructions", "options", "summary"])
      $(name).hidden = name !== part;
    $("home").hidden = game.mode === "menu";
    panel.showModal();
    $("confirm").focus();
  }
  function start() {
    panel.close();
    sound.unlock();
    save();
    game.difficulty = prefs.level;
    game.start();
  }
  function back() {
    panel.close();
    if (game.mode === "result") start();
    else if (game.mode === "pause") {
      game.mode = paused;
      game.clear();
    }
  }
  function pause() {
    if (game.mode === "pause") {
      back();
      return;
    }
    if (game.mode !== "play" && game.mode !== "intro" && game.mode !== "ko")
      return;
    paused = game.mode;
    game.mode = "pause";
    game.clear();
    modal("Paused", "Resume", "options");
  }
  $("home").onclick = () => {
    panel.close();
    game.reset();
    game.mode = "menu";
    game.events = [];
  };
  panel.oncancel = (e) => {
    e.preventDefault();
    if (game.mode !== "result") back();
  };
  $("confirm").onclick = back;
  $("pause").onclick = pause;
  $("play").onclick = start;
  $("controls").onclick = () => modal("Controls", "Back", "instructions");
  $("settings").onclick = () => modal("Settings", "Back", "options");
  $("sound").onclick = () => {
    prefs.mute = !prefs.mute;
    save();
  };
  $("prev").onclick = () => {
    prefs.level = (prefs.level + 2) % 3;
    save();
  };
  $("next").onclick = () => {
    prefs.level = (prefs.level + 1) % 3;
    save();
  };
  $("screen").hidden = !document.fullscreenEnabled;
  $("screen").onclick = () => {
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => {});
  };
  document.addEventListener(
    "pointerdown",
    () => {
      sound.unlock();
      save();
    },
    { once: true },
  );
  const poll = inputs(game, pause, start);
  const bars = ["bram", "briar"].map((name, i) => {
    const el = $(name);
    el.innerHTML =
      '<div class="portrait" style="background-image:url(/' +
      name +
      '.webp)"></div><strong>' +
      (i ? "Briarback" : "Bram Copperfell") +
      '</strong><span class="wins"></span><div class="hp"><b></b><i></i></div><div class="energy"><i></i></div>';
    return {
      hp: el.querySelector("i")!,
      lag: el.querySelector("b")!,
      energy: el.querySelector<HTMLElement>(".energy i")!,
      wins: el.querySelector(".wins")!,
    };
  });
  let oldMode = "",
    last = performance.now(),
    acc = 0;
  function label(el: Element, s: string) {
    if (el.textContent !== s) el.textContent = s;
  }
  function drawUI() {
    const m = game.mode;
    if (oldMode !== m) {
      document.body.dataset.mode = m;
      $("menu").hidden = m !== "menu";
      $("battle").hidden = m === "menu";
      oldMode = m;
      if (m === "result") {
        const won = game.winner === 0;
        if (won) prefs.wins++;
        else prefs.losses++;
        save();
        $("summary").textContent = game.scores.join("　—　");
        modal(won ? "Victory" : "Defeat", "Rematch", "summary");
      }
    }
    if (m === "menu") return;
    [game.hero, game.foe].forEach((a, i) => {
      const bar = bars[i];
      bar.hp.style.transform = bar.lag.style.transform =
        "scaleX(" + a.hp / 100 + ")";
      bar.energy.style.transform = "scaleX(" + a.energy / 100 + ")";
      label(
        bar.wins,
        "◆".repeat(game.scores[i]) + "◇".repeat(2 - game.scores[i]),
      );
    });
    label($("clock"), String(Math.ceil(game.clock)));
    label($("round"), "Round " + game.round);
    label(
      $("banner"),
      m === "intro"
        ? "Round " + game.round
        : m === "play" && game.timer > -0.45
          ? "Fight!"
          : m === "ko"
            ? game.winner < 0
              ? "Draw"
              : game.clock === 0
                ? "Time!"
                : "K.O."
            : "",
    );
    label(
      $("warning"),
      m === "play"
        ? game.foe.state === "warn"
          ? "⚠ Charge"
          : game.foe.hp < 30
            ? "Enraged"
            : ""
        : "",
    );
  }
  function animate(now: number) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    acc += dt;
    const pad = poll();
    while (acc >= step) {
      game.tick();
      acc -= step;
    }
    for (const e of game.events) {
      sound.play(e);
      if (!prefs.reduce) view.burst(e);
      if (
        e.kind === "impact" &&
        prefs.rumble &&
        pad?.vibrationActuator?.playEffect
      )
        void pad.vibrationActuator
          .playEffect("dual-rumble", {
            duration: 85,
            weakMagnitude: 0.35,
            strongMagnitude: 0.35 * Math.abs(e.power),
          })
          .catch(() => {});
    }
    game.events.length = 0;
    if (game.mode !== "pause") sound.score();
    drawUI();
    view.draw(game, acc / step, dt, prefs.reduce);
    requestAnimationFrame(animate);
  }
  save();
  $("ui").hidden = false;
  $("loading").hidden = true;
  requestAnimationFrame(animate);
}
boot().catch((err) => {
  $("loading").textContent = String(
    err.message || "Arena failed to load. Please refresh.",
  );
  console.error(err);
});
