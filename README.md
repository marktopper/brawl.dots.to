# BRAWL · Wildwood Arena

A single-player WebGL 2 duel. Bram Copperfell and his axe Embercleft face Briarback in a woodland ring. First to two rounds wins. A round lasts 60 seconds. A tie replays the round without a point.

## Running locally

Use Node 24 or 26 and npm. The original Blender project and generator weights are private. The game expects bram.glb, briar.glb and their matching JSON collision tracks in public/. If those are missing, prepare the licensed assets as described below before starting.

```sh
npm ci
npm test
npm run dev -- --host 127.0.0.1 --port 5182
```

Open http://127.0.0.1:5182. WebGL 2 and a user gesture for audio are required. The client stores settings and the win/loss tally locally. It uses no remote API.

| Action | Keyboard | Standard controller |
| --- | --- | --- |
| Move | A / D or arrows | Left stick or D-pad |
| Jump | Space | A |
| Front flip | Forward + Space | Forward + A |
| Strike / chop | J / K | X / Y |
| Block | Hold L | LB |
| Dodge | Shift | B |
| Pause | Esc | Start |
| Rematch | R on results | A |

Touch supports simultaneous movement and actions. Landscape is recommended. Wait for the lowered head, then flip over the charge and attack during recovery. Heavy swings consume 32 stamina. Guarding a charge costs 22. Regenerate by moving or resting.

## Asset pipeline

With private, cleared Second Wind sources, run Blender 5.2 in background mode. The script edits the in-memory scene only and replaces the four game files under public/. Keep a copy of custom runtime edits before rebuilding.

```sh
blender -b /path/to/Second-Wind.blend --python-exit-code 1 -P scripts/prepare.py
```

The exporter simplifies each mesh before deformation, normalizes four skin influences, retains the Paint layer and exports selected deform bones. Collision tracks sample the blade or snout and projected character bounds at 24 Hz. The runtime interpolates those samples, strips horizontal root travel, and uses independent pose ranges plus procedural layers on a 60 Hz simulation. The GLBs retain the shared source timeline. Gameplay actions are selected in src/game.ts and blended in src/view.ts.

| Mesh | Triangles |
| --- | ---: |
| Bram | 47,958 |
| Embercleft | 10,973 |
| Briarback | 37,953 |

## Verification

Run the development server and use a second terminal with Chrome installed. The optional recording requires Playwright's FFmpeg package. Output stays in test-results/.

```sh
npm run qa
npx playwright install ffmpeg
RECORD=1 npm run qa
npm run build
npm run preview -- --host 127.0.0.1 --port 4182
URL=http://127.0.0.1:4182 npm run qa
```

The default QA checks keyboard, menus, pause, recovery, loss, rematch and a two-touch flip. Recording drives keyboard events against a repeatable opponent, and saves browser video and the Web Audio mix separately. The URL smoke test uses only public UI controls. Use the same command against each deployed URL.

## Release

Review redistribution rights before publishing any art. Link the GitHub main branch to a Vercel Vite project with npm run build and dist. Verify the generated deployment URL before attaching brawl.dots.to. Use the exact Vercel target for a DNS-only brawl CNAME in the dots.to Cloudflare zone after checking for conflicts. Verify HTTPS, both model responses and controls again on the final host. Hashed assets use immutable caching and stable GLB names revalidate. Sound is synthesized in the browser.

## Credits and scope

- Original ImageGen concepts and portraits, custom Blender rigs and Second Wind choreography. Meshes were reconstructed with [FLiTo](https://huggingface.co/apple/FLiTo). The ML model is research-licensed. No weights or Apple implementation are included. No third-party commercial license is granted here.
- Boar gait, sniff and idle reference motion from [Grab3D Wild Boar](https://grab3d.com/models/animals/wild-boar/) under CC0.
- Three.js under MIT. Cinzel and Barlow Condensed under SIL OFL 1.1. License texts are in public/.
- Arena geometry, controls, effects and synthesized sound are specific to this game.

Movement uses a projected combat lane. Hit volumes approximate the visible surface. Foot planting during transitions is approximate. Controller vibration, fullscreen and WebGL performance depend on the browser and device.

