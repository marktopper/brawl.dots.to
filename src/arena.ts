import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function texture(
  size: number,
  draw: (c: CanvasRenderingContext2D, s: number) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
export function arena(scene: T.Scene) {
  let seed = 341;
  const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    tau = Math.PI * 2;
  const sky = texture(1024, (c, s) => {
    const grad = c.createLinearGradient(0, 0, 0, s);
    for (const [p, col] of [
      [0, "#25424b"],
      [0.32, "#d08757"],
      [0.58, "#ffcb78"],
      [1, "#fff2bd"],
    ] as const)
      grad.addColorStop(p, col);
    c.fillStyle = grad;
    c.fillRect(0, 0, s, s);
    const glow = c.createRadialGradient(660, 526, 22, 660, 526, 390);
    glow.addColorStop(0, "#fff7cf");
    glow.addColorStop(0.14, "#ffe7a7bb");
    glow.addColorStop(1, "#ffc77900");
    c.fillStyle = glow;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 100; i++) {
      c.fillStyle = "rgba(255,235,172,.075)";
      c.beginPath();
      c.ellipse(
        rand() * s,
        rand() * 600,
        30 + rand() * 200,
        rand() * 11,
        0,
        0,
        tau,
      );
      c.fill();
    }
  });
  scene.background = sky;
  scene.fog = new T.FogExp2(0xffce88, 0.033);
  scene.add(new T.HemisphereLight(0xfff7f0, 0x998686, 1.78));
  const key = new T.DirectionalLight(0xfff2d6, 2.45);
  key.position.set(-5, 9, 5);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -8,
    right: 8,
    bottom: -6,
    top: 6,
    far: 30,
  });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.0002;
  scene.add(key);
  const rim = new T.DirectionalLight(0xffc473, 4.7);
  rim.position.set(3, 4, -5);
  scene.add(rim);
  const chunks: T.BufferGeometry[] = [];
  const put = (
    g: T.BufferGeometry,
    col: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rz = 0,
    ry = 0,
  ) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute("uv");
    g.scale(sx, sy, sz);
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    const a = new Float32Array(g.attributes.position.count * 3),
      color = new T.Color(col);
    for (let i = 0; i < a.length; i += 9) {
      let shade = 0.78 + rand() * 0.36;
      for (let j = 0; j < 9; j += 3) {
        a[i + j] = color.r * shade;
        a[i + j + 1] = color.g * shade;
        a[i + j + 2] = color.b * shade;
      }
    }
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    chunks.push(g);
  };
  const rock = () => new T.DodecahedronGeometry(1, 0),
    box = () => new T.BoxGeometry(),
    log = () => new T.CylinderGeometry(0.8, 1, 1, 7);
  for (let i = 0; i < 38; i++) {
    const x = rand() * 65 - 32,
      z = -19 - rand() * 12;
    put(
      rock(),
      "#495651",
      x,
      0,
      z,
      4,
      Math.abs(x) < 8 ? 1.6 : 4 + rand() * 9,
      5,
      rand() - 0.5,
    );
  }
  for (let i = 0; i < 172; i++) {
    const x = rand() * 42 - 21,
      z = -6.7 - rand() * 15,
      h =
        (3 + rand() * 8) *
        (Math.abs(x) < 4 ? 0.18 : Math.abs(x) < 6 ? 0.49 : 1);
    put(log(), "#36291f", x, h * 0.45, z, h * 0.026, h, h * 0.026);
    for (let j = 0; j < 5; j++) {
      const w = h * (0.21 - j * 0.028);
      put(
        new T.ConeGeometry(1, 1, 7),
        ["#0c3025", "#0c382c", "#15462c", "#235531", "#416a36"][j],
        x,
        h * (0.35 + 0.142 * j),
        z,
        w,
        h * 0.45,
        w,
        rand() * 0.14 - 0.07,
        rand() * 4,
      );
    }
  }
  for (let i = 0; i < 80; i++) {
    const x = rand() * 24 - 12,
      z = -6 - rand() * 4;
    put(
      rock(),
      i % 3 ? "#3d4536" : "#6a684d",
      x,
      0,
      z,
      0.45 + rand() * 1.5,
      0.4 + rand() * 1.65,
      1,
      rand(),
    );
  }
  put(new T.CylinderGeometry(11, 11, 0.4, 48), "#46472b", 0, -0.39, 0, 1, 1, 1);
  // Individual stone courses and engraved bronze seams
  const stone = texture(1024, (c, s) => {
    c.fillStyle = "#79766c";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 45000; i++) {
      c.fillStyle =
        rand() < 0.5 ? "rgba(26,22,15,.07)" : "rgba(255,239,199,.065)";
      c.fillRect(rand() * s, rand() * s, rand() * 8, rand() * 6);
    }
    c.translate(512, 512);
    for (let j = 1; j <= 7; j++) {
      const r = j * 72;
      c.strokeStyle = "#403831";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.stroke();
      c.strokeStyle = "#b9a17c";
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(0, 0, r - 2, 0, tau);
      c.stroke();
      for (let i = 0; i < j * 5; i++) {
        c.rotate(tau / (j * 5));
        c.beginPath();
        c.arc(0, 0, r - 3, 0, tau / (j * 5));
        c.arc(0, 0, r - 71, tau / (j * 5), 0, true);
        c.closePath();
        c.fillStyle = "rgba(20,25,22," + rand() * 0.26 + ")";
        c.fill();
        c.beginPath();
        c.moveTo(r - 71, 0);
        c.lineTo(r - 30, rand() * 5);
        c.lineTo(r, 0);
        c.strokeStyle = "#43372a";
        c.lineWidth = 2;
        c.stroke();
      }
      c.rotate(0.28);
    }
    c.strokeStyle = "#d5a856";
    c.lineWidth = 3;
    for (const r of [109, 121, 425, 443]) {
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.stroke();
    }
    for (let i = 0; i < 32; i++) {
      c.rotate(tau / 32);
      c.beginPath();
      c.moveTo(427, -9);
      c.lineTo(440, 0);
      c.lineTo(427, 9);
      c.stroke();
      if (i % 4 === 0) {
        c.beginPath();
        c.moveTo(101, 0);
        c.lineTo(0, 38);
        c.lineTo(0, -38);
        c.closePath();
        c.stroke();
      }
    }
  });
  stone.anisotropy = 8;
  const pit = new T.Mesh(
    new T.CircleGeometry(6.6, 80),
    new T.MeshStandardMaterial({ map: stone, roughness: 1 }),
  );
  pit.rotation.x = -Math.PI / 2;
  pit.receiveShadow = true;
  scene.add(pit);
  for (let i = 0; i < 46; i++) {
    let a = (i * tau) / 46;
    put(
      box(),
      "#6b604c",
      6.82 * Math.sin(a),
      -0.08,
      6.82 * Math.cos(a),
      0.89,
      0.34,
      0.54,
      rand() * 0.12 - 0.06,
      a,
    );
  }
  for (let i = 0; i < 520; i++) {
    let a = rand() * tau,
      r = 5.1 + rand() * 3;
    let x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (z > -0.7 && Math.abs(x) < 5.7) continue;
    if (i % 5 === 0) put(rock(), "#56602a", x, 0.01, z, 0.31, 0.095, 0.34);
    for (let b = 0; b < 4; b++)
      put(
        new T.ConeGeometry(1, 1, 3),
        ["#87833c", "#525d27", "#b99e44"][b % 3],
        x + rand() * 0.15,
        0.1,
        z,
        0.042,
        0.14 + rand() * 0.37,
        0.04,
        rand() - 0.5,
        rand(),
      );
  }
  const cloth = texture(256, (c, s) => {
    c.fillStyle = "#ab2013";
    c.fillRect(0, 0, s, s);
    c.strokeStyle = "#df9f45";
    c.lineWidth = 6;
    c.strokeRect(12, 5, 232, 245);
    c.beginPath();
    c.moveTo(128, 47);
    c.lineTo(195, 126);
    c.lineTo(128, 207);
    c.lineTo(61, 126);
    c.closePath();
    c.stroke();
    c.fillStyle = "#ffcb70";
    c.beginPath();
    c.moveTo(128, 67);
    c.lineTo(148, 130);
    c.lineTo(128, 188);
    c.lineTo(108, 130);
    c.fill();
    c.globalCompositeOperation = "destination-out";
    c.beginPath();
    c.moveTo(0, s);
    c.lineTo(128, 214);
    c.lineTo(s, s);
    c.fill();
  });
  const flags: T.Mesh[] = [],
    flames: T.Sprite[] = [];
  const glow = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, "#fffecf");
    g.addColorStop(0.19, "#ffbe36");
    g.addColorStop(0.44, "#ff6d1077");
    g.addColorStop(1, "#da310000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  for (let i = -6; i <= 6; i++) {
    const x = i * 1.35,
      z = -5 + 0.035 * x * x;
    put(log(), "#412718", x, 0.6, z, 0.11, 1.55, 0.11, rand() * 0.24 - 0.12);
    if (i < 6 && i !== -1)
      for (let y of [0.44, 0.92])
        put(
          box(),
          "#674028",
          x + 0.66,
          y,
          z,
          1.55,
          0.17,
          0.13,
          rand() * 0.2 - 0.1,
          -x * 0.07,
        );
    if (Math.abs(i) === 3 || Math.abs(i) === 6) {
      put(log(), "#54321e", x, 2, z, 0.085, 4.4, 0.085);
      put(box(), "#664228", x, 4, z, 1.55, 0.1, 0.1);
      const flag = new T.Mesh(
        new T.PlaneGeometry(1.17, 2.33, 8, 12),
        new T.MeshStandardMaterial({
          map: cloth,
          side: T.DoubleSide,
          alphaTest: 0.5,
        }),
      );
      flag.position.set(x, 2.81, z + 0.14);
      scene.add(flag);
      flags.push(flag);
    }
    if (Math.abs(i) % 3 === 2) {
      put(log(), "#37251c", x, 1, z + 0.13, 0.09, 2, 0.09);
      put(
        new T.CylinderGeometry(0.21, 0.1, 0.42, 7),
        "#372e2a",
        x,
        1.88,
        z + 0.13,
        1,
        1,
        1,
      );
      const sprite = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.position.set(x, 2.28, z + 0.13);
      scene.add(sprite);
      flames.push(sprite);
      const lamp = new T.PointLight(0xff7926, 5, 3);
      lamp.position.copy(sprite.position);
      scene.add(lamp);
    }
  }
  // A continuous forest floor keeps the edge of the arena grounded in tall views.
  put(new T.CylinderGeometry(62, 62, 1, 48), "#20271a", 0, -0.8, 0, 1, 1, 1);
  for (let i = 0; i < 180; i++) {
    const x = rand() * 24 - 12,
      z = 7 + rand() * 39;
    put(
      rock(),
      i % 3 ? "#30391c" : "#34312a",
      x,
      -0.21,
      z,
      0.24 + rand() * 0.45,
      0.09 + rand() * 0.19,
      0.28 + rand() * 0.31,
    );
  }
  const batch = new T.Mesh(
    mergeGeometries(chunks),
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  scene.add(batch);
  const motes = new Float32Array(420);
  for (let i = 0; i < motes.length; i += 3) {
    motes[i] = rand() * 18 - 9;
    motes[i + 1] = rand() * 6;
    motes[i + 2] = rand() * 7 - 5;
  }
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.BufferAttribute(motes, 3),
    ),
    new T.PointsMaterial({
      color: 0xffd26b,
      size: 0.046,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  );
  scene.add(dust);
  return (time: number, low: boolean) => {
    flags.forEach((flag) => {
      const p = flag.geometry.attributes.position;
      for (let i = 0; i < p.count; i++)
        p.setZ(
          i,
          0.085 *
            (1.17 - p.getY(i)) *
            Math.sin(time * 2.7 + p.getY(i) * 3 + p.getX(i) * 3),
        );
      p.needsUpdate = true;
    });
    flames.forEach((s, i) =>
      s.scale.set(
        0.92,
        1.45 + 0.22 * Math.sin(19 * time + i) + 0.1 * Math.sin(time * 32),
        1,
      ),
    );
    dust.geometry.setDrawRange(0, low ? 48 : 140);
    dust.position.x = 0.6 * Math.sin(time * 0.6);
    dust.position.y = 0.36 * Math.sin(time);
  };
}
