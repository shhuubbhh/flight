# Flight 404 — Asset & License Documentation

## 3D Geometry & Models
The passenger aircraft is an original, runtime-generated Three.js model. Its source is the asset. No external GLB, airline logo, texture pack or HDRI is downloaded. The airframe source, aircraft materials, lounge, cabin and scenes follow this project's MIT asset license. See [the asset license](./geometry-LICENSE.txt).

- `apps/web/src/aircraft/airframe.ts` contains the lofted hull, glazing, cambered airfoils, turbofan nacelles and rotor geometry. The aircraft points along positive Z, with Y up. One unit represents roughly two metres.
- `AircraftExterior.tsx` combines the shared geometry, moving landing gear, fan rotors, lights and paint. `aircraftTextures.ts` generates the livery, panel detail, terminal tiles and signage in canvas textures.
- `AirportLounge3D.tsx`, `TerminalDetails.tsx` and `PassengerCharacter.tsx` build the glass gate lounge and animated passengers. The passenger meshes, name atlas, signage and the Flight 404 tail emblem are generated locally.
- `CabinInterior.tsx` uses instanced upholstery, trim, passengers and pick targets. The cutaway and enclosed cabin use the same row coordinates, with forward along negative Z. The cabin is a separate set scaled for gameplay.
- The original shaders and effects in `apps/web/src/scenes/` include `Atmosphere.tsx`, `Ocean.tsx`, `Storm.tsx`, `Optics.tsx`, `Environments.tsx` and `Effects.tsx`. They use procedural noise and generated geometry. No stock weather, water, lighting or particle assets were added.

## Audio
The original effects and ambience in `apps/web/src/audio/SoundEngine.ts` use Web Audio oscillators, filtered noise buffers, envelopes and stereo panning at runtime (MIT). The browser provides optional `speechSynthesis` for boarding and captain lines. Voices remain platform managed. No voice models, recordings, samples or music are bundled.

## Fonts & Icons
- **Fonts**: Chakra Petch, Inter, JetBrains Mono (Google Fonts, SIL Open Font License).
- **Icons**: `lucide-react` (ISC License).

## Blockchain Attribution
Pyth Network Entropy V2 is integrated via its documented public interfaces (`IEntropyV2`, `IEntropyConsumer`). Attribution in the UI ("Randomness powered by Pyth Entropy") does not imply official endorsement or partnership.
