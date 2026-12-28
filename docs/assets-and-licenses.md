# Flight 404 — Asset & License Documentation

## 3D Geometry & Models
The passenger aircraft is an original, runtime-generated Three.js model. Its source is the asset. No external GLB, airline logo, texture pack or HDRI is downloaded. The original airframe source, material code, lounge, cabin and scenes follow this project's MIT asset license. See [the asset license](./geometry-LICENSE.txt).

- `apps/web/src/aircraft/airframe.ts` contains the lofted hull, glazing, cambered airfoils, turbofan nacelles and rotor geometry. The aircraft points along positive Z, with Y up. One unit represents roughly two metres.
- `AircraftExterior.tsx` combines the shared geometry, moving landing gear, fan rotors, lights and paint. `Paint.tsx` projects each transparent source onto the appropriate side of the airframe. `aircraftTextures.ts` generates panel detail, terminal tiles and signage.
- `AirportLounge3D.tsx`, `TerminalDetails.tsx` and `PassengerCharacter.tsx` build the glass gate lounge and animated passengers. The passenger meshes, name atlas, and signage are generated locally.
- `CabinInterior.tsx` uses instanced upholstery, trim, passengers and pick targets. The cutaway and enclosed cabin use the same row coordinates, with forward along negative Z. The cabin is a separate set scaled for gameplay.
- The original shaders and effects in `apps/web/src/scenes/` include `Atmosphere.tsx`, `Ocean.tsx`, `Storm.tsx`, `Optics.tsx`, `Environments.tsx` and `Effects.tsx`. They use procedural noise and generated geometry. No stock weather, water, lighting or particle assets were added.

## Pythenians II artwork

The four character pairs, Winged P-II crest and wordmark are project-supplied assets in `Pythenians-II/Decals` and `Pythenians-II/Brand`. Their rights remain with their respective owners. The MIT geometry license covers the original geometry and code only. The two aircraft previews and placement guide are visual references and are excluded from the runtime imports.

## Audio
The original effects and ambience in `apps/web/src/audio/SoundEngine.ts` use Web Audio oscillators, filtered noise buffers, envelopes and stereo panning at runtime (MIT). The bundled `captain.wav` renders the existing Mayday line using the installed Windows Microsoft David Desktop voice. The spaces between calls were shortened for the 1.54–3.36 second radio slot. Web Audio filters and mixes it in real time. Browser speech synthesis handles boarding and provides a Mayday fallback if decoding fails. No music or voice model is bundled.

## Fonts & Icons
- **Fonts**: Chakra Petch, Inter, JetBrains Mono (Google Fonts, SIL Open Font License).
- **Icons**: `lucide-react` (ISC License).

## Blockchain Attribution
Pyth Network Entropy V2 is integrated via its documented public interfaces (`IEntropyV2`, `IEntropyConsumer`). Attribution in the UI ("Randomness powered by Pyth Entropy") does not imply official endorsement or partnership.
