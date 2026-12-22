# Wrong-Universe Simulator & Meridian Bay 3D

A two-mode interactive physics & intuition lab built with Next.js 15, TypeScript, React Three Fiber, and strict zero-`eval()` Zod rule schemas:

1. **Precision 2D Lab (`/`)** — Side-by-side dual-universe physics simulator (**Actual Reality** vs. **Your Wrong Rule**), fixed-timestep `1/120 s` engine, timeline scrubbing, Overlay mode, and randomized Blind Guess challenge.
2. **Meridian Bay 3D (`/world`)** — Playable `180 × 180 m` coastal open-world district where physics anomalies fracture the city live around you.

## Getting Started

```bash
npm install
npm run dev
```

- **2D Lab:** `http://localhost:3000`
- **3D World:** `http://localhost:3000/world` (or click **`Enter 3D World →`** in the top bar)

### Optional Gemini AI Setup

Copy `.env.example` to `.env.local` and configure:

```bash
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
```

- Authentication uses the `x-goog-api-key` header (never query params).
- `thinkingConfig: { thinkingBudget: 0 }` is only sent for `gemini-2.5*` models so newer models (e.g. `gemini-3.5-flash-lite`) work without HTTP 400 errors.
- When `GEMINI_API_KEY` is missing, rate-limited, or returns invalid output, `/api/parse` transparently returns `{ ok, rule, source: "fallback", warning }` using the deterministic offline parser (`src/engine/parserFallback.ts`). Unrecognized gibberish returns `{ ok: false, error }` instead of silently loading a preset.

## 3D World Controls (`/world`)

| Key | Action |
| --- | --- |
| `WASD` / Arrows | Move Explorer / Drive Coastal Cruiser |
| `Shift` | Sprint / Nitro Boost |
| `Space` | Jump / Handbrake |
| `F` | Enter / Exit Coastal Cruiser |
| `E` | Interact (Twin Pendulum Predict, Observatory Sun Vanishes, Pier Cannon) |
| **Hold `V`** | **Reality Lens** (cyan scan-wave + live `Δ` readout) |
| `Tab` | Toggle **In-World Phone** (Fast Travel Map, Journal, Settings, Open in 2D Lab) |
| `M` | Mute / Unmute Procedural Web Audio |
| `R` | Reset Active Anomaly, Props & Daylight |
| `P` | Toggle FPS / Draw-Call Dev Overlay |

## Architecture & Hero Setpieces

- **Zero External Asset Downloads:** 100% of textures (asphalt, travertine, concrete, lit-window facades, diegetic signs, live LED billboard) are generated via procedural offscreen `<canvas>` PBR maps (`src/world/textures.ts`). Sky dome and ocean use custom GLSL shaders (`src/world/shaders.ts`).
- **Zero-`eval()` Safety Guarantee:** Every custom rule compiles strictly into the bounded, Zod-validated discriminated union `UniverseRuleSchema` (`src/schema/ruleSchema.ts`).
- **Zero WASM Physics Bottlenecks:** Custom fixed-timestep (`1/120 s`, clamped `<= 0.05 s`) solver in `src/world/physics.ts` with RK4 integration for orbits and double pendulums.
- **Hero Setpieces (`src/world/scene/WorldAnomalies.tsx`):**
  - **Butterfly Effect:** Twin 14 m articulated steel double pendulums (RK4, `0.05° / 0.2° / 2.0°` offset, `0.2×` slow-mo Predict prompt).
  - **Free-Fall Crane Gantry:** Iron anvil vs. hollow polymer sphere drop pad.
  - **Giant Sky Orrery & *The Sun Vanishes*:** RK4 planets overhead + 12 s light-travel countdown blackout with expanding photon/gravity ring.
  - **Meridian Research Lab LED Billboard:** Live exponential vs. linear compounding screen.
- **Procedural Web Audio:** Surf/wind bed, electric car RPM, cannon thump, anvil clang, blackout sub-bass drop, and Reality Lens sweep (`src/world/audio.ts`, zero audio files).

## Verification

```bash
npm run typecheck
npm run build
```
