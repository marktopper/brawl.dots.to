import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

for (const name of ["bram", "briar"]) {
  for (const ext of ["glb", "json", "webp"]) {
    const file = "public/" + name + "." + ext;
    const bytes = readFileSync(file);
    if (ext === "glb") {
      assert.equal(bytes.toString("ascii", 0, 4), "glTF");
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const gltf = JSON.parse(
        bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
      );
      assert.equal(gltf.skins[0].joints.length, name === "bram" ? 15 : 10);
      assert.ok(gltf.animations[0].channels.length > 0);
      for (const mesh of gltf.meshes)
        for (const prim of mesh.primitives) {
          for (const attribute of [
            "POSITION",
            "NORMAL",
            "WEIGHTS_0",
            "JOINTS_0",
            "COLOR_0",
          ])
            assert.ok(attribute in prim.attributes);
        }
    } else if (ext === "json") {
      const frames = JSON.parse(bytes.toString());
      assert.equal(frames.length, 288);
      for (const frame of frames)
        assert.ok(frame.length === 6 && frame.every(Number.isFinite));
    } else assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
}
