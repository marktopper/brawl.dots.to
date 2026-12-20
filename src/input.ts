import { Game, type Keys } from "./game";
export function inputs(g: Game, pause: () => void, start: () => void) {
  const map: Record<string, Keys> = {
    KeyA: "left",
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
    Space: "jump",
    KeyJ: "light",
    KeyK: "heavy",
    KeyL: "block",
    ShiftLeft: "dodge",
    ShiftRight: "dodge",
  };
  const held = new Map<string, Keys>();
  function input(id: string, k?: Keys) {
    const old = held.get(id);
    if (old === k) return;
    held.delete(id);
    if (old && ![...held.values()].includes(old)) g.release(old);
    if (k) {
      held.set(id, k);
      g.press(k);
    }
  }
  addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Escape" && ["intro", "play", "ko"].includes(g.mode)) {
      e.preventDefault();
      pause();
      return;
    }
    if (e.code === "KeyR" && g.mode === "result") {
      start();
      return;
    }
    if (!["intro", "play"].includes(g.mode)) return;
    if (map[e.code]) {
      e.preventDefault();
      input(e.code, map[e.code]);
    }
  });
  addEventListener("keyup", (e) => input(e.code));
  addEventListener("blur", () => {
    held.clear();
    g.clear();
    if (["intro", "play", "ko"].includes(g.mode)) pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && ["intro", "play", "ko"].includes(g.mode)) pause();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-key]").forEach((el) => {
    el.onpointerdown = (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      input(String(e.pointerId), el.dataset.key as Keys);
    };
    el.onlostpointercapture =
      el.onpointercancel =
      el.onpointerup =
        (e) => input(String(e.pointerId));
  });
  let menu = false;
  return () => {
    let pad: Gamepad | null | undefined;
    try {
      pad = navigator.getGamepads?.().find(Boolean);
    } catch {
      // Permissions Policy can disable polling without removing the API.
      pad = undefined;
    }
    const pressed = (i: number) => !!pad?.buttons[i]?.pressed;
    const down =
      pressed(9) || (["menu", "result"].includes(g.mode) && pressed(0));
    if (down && !menu) {
      if (["menu", "result"].includes(g.mode)) {
        if (g.mode === "result" || !document.querySelector("dialog[open]"))
          start();
      } else pause();
    }
    menu = down;
    const axis = pad?.axes[0] || 0;
    const keys: Keys[] = [
      "left",
      "right",
      "jump",
      "dodge",
      "light",
      "heavy",
      "block",
    ];
    const values = [
      axis < -0.35 || pressed(14),
      axis > 0.35 || pressed(15),
      pressed(0),
      pressed(1),
      pressed(2),
      pressed(3),
      pressed(4),
    ];
    keys.forEach((k, i) => input("pad" + i, values[i] ? k : undefined));
    // Restore continuous inputs cleared by a pause or new round. Never retrigger attacks.
    if (g.mode === "play" || g.mode === "intro") {
      for (const k of held.values())
        if (k === "left" || k === "right" || k === "block") g.held.add(k);
    }
    return pad;
  };
}
