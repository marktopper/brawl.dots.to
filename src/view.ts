import * as T from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { arena, texture } from "./arena";
import { Game, Fighter, geometry, clamp, type Cue } from "./game";

function actor(asset: GLTF, scene: T.Scene) {
  const group = new T.Group(),
    root = asset.scene.children[0];
  group.add(asset.scene);
  scene.add(group);
  const mixer = new T.AnimationMixer(asset.scene);
  mixer.clipAction(asset.animations[0]).setLoop(T.LoopOnce, 1).play();
  const bones = new Map<string, T.Object3D>();
  asset.scene.traverse((o) => {
    if (o instanceof T.SkinnedMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
      o.material.side = T.FrontSide;
      o.material.fog = false;
    }
    if (o instanceof T.Bone) bones.set(o.name, o);
  });
  const nodes = [root, ...bones.values()].map((o) => ({
    o,
    p: o.position.clone(),
    q: o.quaternion.clone(),
    raw: o.position.clone(),
    rotation: o.quaternion.clone(),
  }));
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.85, 1.6),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: texture(64, (c) => {
        const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
        g.addColorStop(0, "#100703dd");
        g.addColorStop(1, "#0c090000");
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 64);
      }),
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  let last = -1,
    blend = 0;
  return (a: Fighter, alpha: number, dt: number, menu: boolean) => {
    if (last !== a.serial) {
      for (const n of nodes) {
        n.p.copy(n.o.position);
        n.q.copy(n.o.quaternion);
      }
      blend = last < 0 ? 1 : 0;
      last = a.serial;
    }
    for (const n of nodes) {
      n.o.position.copy(n.raw);
      n.o.quaternion.copy(n.rotation);
    }
    mixer.setTime(a.frame / 24);
    for (const n of nodes) {
      n.raw.copy(n.o.position);
      n.rotation.copy(n.o.quaternion);
    }
    root.position.x = 0;
    root.position.z = 0;
    root.position.y += a.lift;
    const s = a.state;
    if (!a.boar) {
      if (["walk", "back", "run"].includes(s)) {
        const running = s === "run";
        root.position.y +=
          Math.abs(Math.cos(a.phase)) * (running ? 0.075 : 0.038);
        for (const side of ["L", "R"]) {
          const phi = a.phase + (side === "R" ? Math.PI : 0),
            dx = Math.sin(phi) * (s === "back" ? -0.32 : 0.32),
            dy = Math.max(0, Math.cos(phi)) * (running ? 0.3 : 0.18);
          for (const [k, amount] of [
            ["Thigh", 0],
            ["Shin", 0.52],
            ["Boot", 1],
          ] as const) {
            const o = bones.get("DEF-" + k + side)!;
            o.position.x += amount * dx + (k === "Shin" ? dy * 0.6 : 0);
            o.position.y += dy * amount;
            o.quaternion.premultiply(
              new T.Quaternion().setFromAxisAngle(
                new T.Vector3(0, 0, 1),
                k === "Thigh"
                  ? dx + dy * 1.6
                  : k === "Shin"
                    ? dx - dy * 1.5
                    : 0,
              ),
            );
          }
        }
      }
      if (s === "block" || s === "dodge") {
        root.position.y -= 0.07;
        for (const [name, b] of bones)
          if (/Shoulder|Elbow|Grip/.test(name)) {
            b.position.y += s === "block" ? 0.19 : -0.1;
            b.position.x -= s === "block" ? 0.08 : 0.2;
          }
      }
    }
    blend = Math.min(
      1,
      blend + dt / (s === "hurt" ? 0.055 : s === "idle" ? 0.15 : 0.095),
    );
    if (blend < 1)
      for (const n of nodes) {
        n.o.position.lerp(n.p, 1 - blend);
        n.o.quaternion.slerp(n.q, 1 - blend);
      }
    group.position.x = menu
      ? (a.boar ? 1 : -1) *
        Math.min(2.05, Math.max(1.46, (innerWidth / innerHeight) * 1.55))
      : T.MathUtils.lerp(a.prev, a.x, alpha);
    group.rotation.y = a.face === (a.boar ? -1 : 1) ? 0 : Math.PI;
    shadow.position.set(group.position.x, 0.014, 0);
    shadow.material.opacity = a.airborne ? 0.27 : 0.84;
  };
}
export async function makeView(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.08, 80);
  const update = arena(scene),
    loader = new GLTFLoader();
  const [d, b] = await Promise.all(
    ["bram", "briar"].map((n) => loader.loadAsync("/" + n + ".glb")),
  );
  const hero = actor(d, scene),
    foe = actor(b, scene);
  let low = matchMedia("(pointer:coarse)").matches,
    time = 0,
    slow = 0;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : 1.75));
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.shadowMap.enabled = !low;
  }
  resize();
  addEventListener("resize", resize);
  const spark = new T.OctahedronGeometry(1),
    mat = [0xffe477, 0xff6829, 0xc3ac83, 0xffefcf].map(
      (color) => new T.MeshBasicMaterial({ color }),
    );
  const pool = Array.from({ length: 88 }, () => {
    let mesh = new T.Mesh(spark, mat[0]);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, v: new T.Vector3(), life: 0 };
  });
  let cursor = 0,
    shake = 0,
    zoom = 0;
  function burst(e: Cue) {
    const hit = ["impact", "guard"].includes(e.kind),
      trail = e.kind === "trail";
    if (!hit && !trail && !["step", "ground", "paw", "charge"].includes(e.kind))
      return;
    const k = Math.abs(e.power);
    if (hit) {
      shake = 0.057 * e.power;
      zoom = 0.31 * k;
    }
    for (
      let i = 0;
      i < (trail ? 1 : hit ? 13 * k : 5 * k) / (low ? 2 : 1);
      i++
    ) {
      const p = pool[cursor++ % pool.length],
        m = p.mesh;
      m.visible = true;
      m.position.set(e.x, e.y + 0.06, trail ? 0.48 : 0.36);
      m.material = mat[trail ? 3 : hit ? i % 2 : 2];
      p.v.set(
        (Math.random() - 0.5) * (hit ? 8 : 3),
        trail ? 0 : Math.random() * (hit ? 6 : 1.7),
        Math.random() * 1.7,
      );
      p.life = trail ? 0.115 : 0.12 + Math.random() * 0.25;
      m.rotation.z = Math.random() * 6;
    }
  }
  camera.position.set(
    0,
    1.42,
    Math.max(5.75, (camera.aspect < 1 ? 8.35 : 6.25) / camera.aspect),
  );
  let aim = 1.3;
  return {
    burst,
    draw(game: Game, alpha: number, dt: number, reduced: boolean) {
      if (game.mode === "pause") dt = 0;
      if (!low && dt > 0.026) {
        slow += dt;
        if (slow > 2.8) {
          low = true;
          resize();
        }
      } else slow = Math.max(0, slow - dt * 0.3);
      time += dt;
      const menu = game.mode === "menu",
        p = game.hero,
        f = game.foe;
      hero(p, alpha, dt, menu);
      foe(f, alpha, dt, menu);
      update(reduced ? 0 : time, low);
      if (
        !reduced &&
        ["heavy", "light"].includes(p.state) &&
        p.frame > 219 &&
        p.frame < 228 &&
        dt > 0
      ) {
        const h = geometry(p, game.tracks);
        burst({ kind: "trail", x: h.x, y: h.y, power: 1 });
      }
      for (const a of pool)
        if (a.mesh.visible) {
          a.life -= dt;
          a.mesh.position.addScaledVector(a.v, dt);
          a.v.y -= dt * 8;
          a.mesh.scale.setScalar(Math.max(0, a.life) * 0.19);
          a.mesh.scale.y *= 1.8;
          if (a.life <= 0) a.mesh.visible = false;
        }
      shake *= Math.exp(-dt * 17);
      zoom *= Math.exp(-dt * 6);
      const aspect = camera.aspect,
        dist = Math.abs(p.x - f.x);
      const center = menu ? 0 : (p.x + f.x) / 2;
      const target = menu
        ? Math.max(
            5.75,
            Math.min(6.6, 3.8 / aspect),
            (aspect < 1 ? 8.35 : 6.25) / aspect,
          )
        : Math.max(
            p.state === "jump" || p.state === "flip" ? 8.7 : 6.65,
            (dist + 3.45) / (aspect * 0.63),
          );
      const z =
        target - (reduced ? 0 : zoom + (p.state === "heavy" ? 0.27 : 0));
      const k = 1 - Math.exp(-dt * 6);
      aim = T.MathUtils.lerp(
        aim,
        menu
          ? 1.13
          : 1.29 + (p.state === "jump" || p.state === "flip" ? 0.71 : 0),
        k,
      );
      camera.position.lerp(new T.Vector3(center, menu ? 1.42 : 2.27, z), k);
      camera.lookAt(
        camera.position.x + (reduced ? 0 : shake * Math.cos(time * 109)),
        aim,
        0,
      );
      // Keep the fog behind the ring even when portrait framing pulls the camera back.
      if (scene.fog instanceof T.FogExp2)
        scene.fog.density = 0.033 * Math.min(1, 7 / camera.position.z);
      renderer.render(scene, camera);
    },
  };
}
