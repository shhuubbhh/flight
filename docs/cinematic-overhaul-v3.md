# Flight 404 · Pythenians II

## Local studio

Run `npm run dev:web` from the repository root and open `http://localhost:5173/?cinematic`. The entry point in `apps/web/src/main.tsx` loads the studio only in Vite development mode. It uses a local practice roster. No server, wallet, passenger connections or Entropy calls are required.

1. Select **Sound** to unlock Web Audio. Select **Complete sequence**. The first five seconds stand in for the lobby and seat exchange. The studio then plays the real takeoff, cruise, Mayday, crash and a short results view.
2. Select a 15–20 second cruise, playback speed and graphics quality. Restart for a fresh run. Drag the scrubber to pause on a frame. Sound resumes at the selected timeline position. Slower preview speeds also slow the recorded radio call.
3. Choose the two artwork views, both tail faces, engine or 360° inspection to check the paint. Use **Free camera** and the orbit, height and distance sliders to inspect the exterior. Press **H** to hide or restore the studio panel.
4. Select either lightning cue or the announcement with Sound enabled. Test impact and spray separately with **Ocean impact** and **Water splash**. The meter counts frames and Three.js draw calls, including additional render passes.
5. Use **Orbit aircraft** in the multiplayer lounge to inspect the parked jet. **Lounge** returns to the passengers.

## Rendering and timing

- The supplied PNG and WebP files must stay in the root `Pythenians-II` directory. Vite resolves all six source imports at build time. The preview PNGs are excluded. Paint uses the model's local Y and Z coordinates, with X selecting the side. The projection preserves broadside proportions, with natural foreshortening on the curved surface. Only the port character graphics are reversed. Independent shader masks control the spear, ring, orb and accents.
- The renderer uses sRGB, alpha compositing, trilinear mipmaps, hardware-limited anisotropy and clamp wrapping. Coarse-pointer devices decode smaller GPU textures. Compressed source downloads are unchanged. Graphics presets scale ray steps, ocean tessellation, spray pools, shadows and postprocessing. The renderer warms hidden geometry on the first airport frame, which increases initial load cost.
- Live cruise duration stays private. The camera spline covers both sides in the guaranteed first 15 seconds, then keeps tracking until the server changes phase. The studio can normalize over the exact selected duration. Flight movement, weather and audio use the server-adjusted phase epoch. Separate interior sets dissolve over the continuing render. Manual cockpit and passenger cameras remain available.
- Mayday contacts occur at 1.20 and 3.36 seconds with the radio starting at 1.54 seconds. A distant descent flash precedes its thunder by 0.49 seconds. Water contact occurs at 4.90 seconds of the seven-second crash. The winner request can extend the view without replaying contact.
- The water is a real-time approximation. Procedural normals, Fresnel reflection and decaying swell run on the displaced ocean mesh. Two curved sheets, instanced spray, mist and foam share the contact epoch. Spray fades against the analytic water height. The system does not simulate fluid dynamics or optical refraction through a submerged aircraft.
- Development previews never change room timings, seat assignments, survivor selection or Pyth verification.

See [asset notes](assets-and-licenses.md) for attribution.

## Local review

Open [the comparison gallery](../test-results/v3/index.html) in a browser from the working directory. The gallery and recordings are local test artifacts excluded from Git. The WebM contains the 3D canvas and Web Audio mix. HTML controls, results text and browser speech outside the mix are excluded.

I compared the two broadside renders with the supplied previews, checked both tail faces and inspected sampled frames across the timeline at 1× and 0.5×. The wings can occlude paint from oblique angles. The clouds show some grain at lower sampling rates. The coarse splash mesh previously undersampled the ripples around the crown, and bright subpixel droplets made the edges shimmer. The new sheets have more subdivisions and smoother breakup. The reviewed splash had no obvious square particles.

In local Chromium on the RTX 3050 Laptop GPU, a 1280 × 720 Medium run with adaptive resolution gave these average frame rates before the last change to keep splash resources mounted through results.

| Lobby | Takeoff | Cruise | Mayday | Descent and impact |
| --- | --- | --- | --- | --- |
| 48 FPS | 57 FPS | 58 FPS | 77 FPS | 81 FPS |

These are phase averages. Individual frames exceeded 200 ms. The later 1152 × 648 recording had a takeoff frame gap of about 806 ms and a results gap of 159 ms. Recording adds overhead. Stable 60 FPS and physical low-end device performance remain unverified. The original artwork downloads total about 12 MB. Mobile downsampling reduces GPU use after download.

## Changed files

The following paths are relative to `apps/web/src` unless otherwise indicated.

| Area | Files |
| --- | --- |
| Airframe and paint | `aircraft/AircraftExterior.tsx`, `aircraft/Paint.tsx`, `aircraft/airframe.ts`, `aircraft/aircraftTextures.ts`, `aircraft/CabinInterior.tsx` |
| Direction and timing | `scenes/Director.ts`, `scenes/FlightScene3D.tsx`, `scenes/timeline.ts` |
| Environment | `scenes/Atmosphere.tsx`, `scenes/Environments.tsx`, `scenes/Storm.tsx`, `scenes/Ocean.tsx`, `scenes/Optics.tsx` |
| Sound | `audio/SoundEngine.ts`, `audio/captain.wav` |
| Lounge and studio | `pages/PlayPage.tsx`, `pages/CinematicPreview.tsx` |
| Tests and documentation from the repository root | `apps/web/tests/cinematic.test.ts`, `docs/assets-and-licenses.md`, `docs/cinematic-overhaul-v3.md` |
