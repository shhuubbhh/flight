# Flight 404 — Asset & License Documentation

## 3D Geometry & Models
All 3D models in Flight 404 are **original procedural Three.js geometries** authored directly for this repository under the **MIT License**:
- `apps/web/src/aircraft/AircraftExterior.tsx` — Commercial twin-engine jetliner exterior (fuselage, wings, winglets, turbofans, stabilizers, landing gear, lights, smoke trail).
- `apps/web/src/aircraft/CabinInterior.tsx` — Modular A–F cabin interior, overhead bins, cockpit bulkhead, lighting strips, seats, and stylized passenger avatars.
- `apps/web/src/scenes/Environments.tsx` — Airport terminal, jet bridge, ATC tower, runway, ground tug, clouds, and crash terrain environments (ocean, desert, snow, island, grassland).

Zero third-party copyrighted GLB/GLTF models are bundled.

## Audio
All audio cues are **original procedurally synthesized WAV buffers and Web Audio tones** generated at runtime in `apps/web/src/audio/SoundEngine.ts` (MIT License) with optional browser `speechSynthesis` for fictional captain announcements and captions.

## Fonts & Icons
- **Fonts**: Chakra Petch, Inter, JetBrains Mono (Google Fonts, SIL Open Font License).
- **Icons**: `lucide-react` (ISC License).

## Blockchain Attribution
Pyth Network Entropy V2 is integrated via its documented public interfaces (`IEntropyV2`, `IEntropyConsumer`). Attribution in the UI ("Randomness powered by Pyth Entropy") does not imply official endorsement or partnership.
