# Flight 404 · Cinematic graphics V2

The original graphics update described here predates the [15–20 second gameplay update](architecture.md). It keeps the existing React, React Three Fiber, Three.js and multiplayer application. The server, room protocol, contracts, seat allocation, exchanges, Pyth Entropy, flight duration and winner selection are unchanged. The only shared type change extends the camera choices. The scenes read the room clock and passenger data. They cannot advance a live phase or submit a result.

## Local preview

Run `npm run dev:web` from the repository root and append `/?cinematic` to the Vite URL, usually `http://localhost:5173/?cinematic`. The local review server uses `http://127.0.0.1:5184/?cinematic`. The preview creates a practice roster in memory. No room, wallet, server or transaction is needed. The production bundle excludes the preview.

The lobby opens paused. Press **Play** or choose a sequence to play it. **Restart** returns to that clip's cue. Drag the timeline to pause and inspect any phase time in 0.01 s increments. Choose **Sound** to enable audio, then restart to hear a cue from its beginning. **H** toggles the controls. Use **Quality** for Low, Medium and High. **Orbit**, **Height** and **Distance** adjust the inspection camera. Choosing a new sequence resets them. **Flight camera** offers Auto and twelve manual views during Aircraft model and Normal flight. Free inspection can deliberately move inside geometry.

| Sequence menu | What to inspect |
| --- | --- |
| Airport lobby | Entrance, names, gate display, aircraft and apron activity |
| Aircraft model | Orbit the pearl hull, tail, doors, windows and fan assemblies |
| Cabin | Seat layout and passenger presentation |
| Takeoff | Establishing view, fan at 1.95 s, ground roll at 3.82 s, rotation at 6.14 s and climb to 10 s |
| Normal flight | A 20 s inspection window. Switch between the exterior, window, wing, cockpit and cabin views |
| Purple sunset | Landing page aircraft and sky without the page copy |
| Storm transformation | Full 4.5 s emergency, including both strikes |
| First lightning | Starts at 0.84 s. First contact at 1.20 s |
| Second lightning | Starts at 2.94 s. Second contact at 3.36 s |
| Mayday announcement | Starts at 1.30 s. Voice cue at 1.54 s and cabin reaction from 1.87 to 2.74 s with full effects |
| Descent | Full 7 s approach, impact and aftermath |
| Ocean impact | Starts at 4.36 s for the wide view before contact |
| Water splash | Starts at 4.90 s. Scrub through 5.50, 6.05 and 6.94 s for the crown, spray and foam |
| Survivor reveal | Practice results and winning seats |

## Rendering changes and design decisions

1. **Baseline and palette.** The original aircraft already used custom generated meshes. The old camera, lightweight cloud layers, single impact plume and capped lounge animation were the main constraints. The nine requested tokens in `palette.json` feed Tailwind, CSS and scene lighting. Purple is concentrated in the coatings, signs, sky and reflections. Warm sunset light, skin tones and pearl paint keep their own colors.
2. **Aircraft.** Extended the original procedural airframe with a shaped hull, cockpit glazing, individual windows, swept airfoils, winglets, engine interiors, rotating fans, gear, wheel and door assemblies, light cues and flex. Canvas-generated paint carries the wordmark, twin-feather emblem, panel details and violet stripes. Physical materials use roughness, clearcoat, normal and occlusion detail and generated environment lighting.
3. **Lounge and cabin.** Glass, tiled floor, gate, departure board, ceiling strips, seating, suitcases, plants, a tug and the waiting aircraft frame the gathering area. Passenger body parts share instanced geometry. Appearance, gestures, entry, breathing and contact shadows vary per passenger. A single atlas holds names and crown marks. Above 18 passengers the host and local labels stay visible and other names appear on hover or tap. Facial detail is reduced beyond the first 36 characters in a crowd. The cabin set retains seat pick targets and adds emergency lighting and passenger reactions.
4. **Sky and direction.** GLSL sky scattering, procedural low banks, cloud noise, shafts and a near cloud layer supply parallax. A Catmull–Rom path, timed takeoff acceleration, banking, damped quaternion camera orientation and lens changes drive the shots. The live 15–20 s duration stays hidden. Automatic cruise framing moves from front to side, window, wide and chase at 0, 4, 6.25, 8 and 12 s. The takeoff and emergency use deliberate shot cuts. Players can override the cruise camera.
5. **Emergency.** Flight ID seeds cosmetic branching paths. Two separate bolts use a bright core, violet sheath, sparks, local light and timed thunder. The HUD and speech share the callout time. Reduced flashing softens the bolts and suppresses flash lighting and sparks. Motion, shake and reduced crash settings limit movement. The active game suppresses a duplicate socket toast and closes the boarding pass when seats lock or the cinematic is underway.
6. **Descent and impact.** Rain, smoke, fog, a wide camera and a fading horizon reveal the water. The old effect updated 260 large points on the CPU, each with the same 256 px radial mask, size 3.7, shared opacity and no wave interaction. The old texture already had alpha. Overlapping, identically sized sprites were the most evident limitation. No separate low-resolution splash target was found. The replacement uses a center-weighted displaced grid, directional Gerstner waves, layered noise-derived normal slopes, Fresnel sky lighting, foam, glints and an expanding disturbance. A tessellated translucent sheet curls and breaks up. GPU-instanced droplets and noise-shaped mist fade against the analytic wave height. The remaining 2.1 s show the aftermath before results. Pending winner snapshots continue past contact. Ocean effects follow the existing ocean selection. Island, desert, grassland and snow keep their own terrain and dust.
7. **Audio and frame budget.** Original Web Audio layers cover the terminal, crowd murmur, turbines, roll, wind, hum, crackle, thunder, alarm, impact, spray and submerged tail. Envelopes, stereo placement, channel gain and a limiter control the mix. Announcement voices use browser speech with captions. The ending leaves a brief quiet interval. Hidden storm and impact meshes are prepared during cruise. Shader warm-up uses Three.js compile without keeping a readiness poll alive after a scene switch. Frame state, materials, meshes and particle attributes are reused. Adaptive DPR responds to measured frame time.

| Rendering budget | Low | Medium | High |
| --- | ---: | ---: | ---: |
| Cloud samples per volume | Layered noise | 5 | 10 |
| Shadow map where enabled | Contact only | 1024 | 2048 |
| Ocean grid per axis | 100 | 196 | 320 |
| Directional waves | 2 | 4 | 4 |
| Droplets / mist instances | 980 / 45 | 4200 / 108 | 8600 / 178 |
| Rain streak budget | 280 | 950 | 1950 |
| Optics | Direct AA | Direct AA, environment lighting | Up to 2× MSAA, depth-aware close focus, pan blur, heat shimmer, restrained bloom and vignette |

ACES filmic mapping is used across presets. High adds floor reflections and more branching detail. The sky reflection is analytical, the spray intersections approximate the wave surface and the water uses a scripted splash model. These choices keep the effects deterministic and bounded. No general fluid simulation or aircraft failure model is included.

## Files and licensing

All paths below are relative to `apps/web/src` unless marked as repository paths.

| Area | Files |
| --- | --- |
| Theme and entry | `palette.json`, `index.css`, `main.tsx`, `App.tsx`, repository paths `apps/web/index.html` and `apps/web/tailwind.config.js` |
| Aircraft and lounge | `aircraft/airframe.ts`, `aircraft/aircraftTextures.ts`, `aircraft/AircraftExterior.tsx`, `aircraft/AirportLounge3D.tsx`, `aircraft/TerminalDetails.tsx`, `aircraft/PassengerCharacter.tsx`, `aircraft/CabinInterior.tsx` |
| Scenes | `scenes/FlightScene3D.tsx`, `scenes/Director.ts`, `scenes/timeline.ts`, `scenes/Atmosphere.tsx`, `scenes/Environments.tsx`, `scenes/Storm.tsx`, `scenes/Ocean.tsx`, `scenes/Effects.tsx`, `scenes/Optics.tsx` |
| Pages and UI | `pages/CinematicPreview.tsx`, `pages/LandingPage.tsx`, `pages/PlayPage.tsx`, `pages/VerifyPage.tsx`, `pages/HelpPages.tsx`, `components/BoardingPassModal.tsx`, `components/ChatDrawer.tsx`, `components/Navbar.tsx`, `components/ResultRevealOverlay.tsx`, `components/SeatMap2D.tsx`, `game/resultCard.ts` |
| Audio and presentation state | `audio/SoundEngine.ts`, `stores/useGameStore.ts`, `multiplayer/socketClient.ts` |
| Repository paths | `packages/game-types/src/index.ts`, `package.json`, `apps/web/tests/cinematic.test.ts`, `docs/assets-and-licenses.md`, `docs/cinematic-overhaul-v2.md` |

No new project dependencies or external art were added. Playwright and Prettier were used locally under ignored test output. Geometry, textures, sound effects and shaders are original project sources under the [MIT asset license](./geometry-LICENSE.txt). See [asset notes](./assets-and-licenses.md) for existing font and icon licenses. The runtime mesh and texture generators avoid downloadable GLB, HDRI or bitmap packages. There is no mesh or texture payload to encode with Draco, Meshopt or KTX2.

## Verification and measurements

- `npm run build` passed for all workspaces, including TypeScript and Vite. The production output had no studio entry strings. The production URL with the preview query opened the normal game in the two-client tests.
- `npm test` passed all 14 tests. Six cover randomness, three server behavior, two practice and three cinematic timing and seed behavior. The latter exercise clock offsets, phase-relative cues, skipped time, pending results and deterministic visuals. `git diff --check` passed.
- Real Chromium WebGL 2 ran through ANGLE D3D11. The gallery at `test-results/v2/comparison.html` contains 26 paired 1280 × 720 captures from the previous and updated game. The local archive `test-results/flight-404-v2-comparison.zip` includes the gallery and report. Extract it before opening. The comparison harness mounts the game scenes with practice data at matching phase times. Results can vary. Contact moved from 5.40 to 4.90 s inside the same 7 s phase, so the paired spray frames show different ages. The studio and multiplayer checks exercised the actual page routes separately.
- Checked all three presets, manual camera selection, seeking, restart, announcement captions, a 100-avatar lounge, alternate terrain and portrait layouts at 390 × 844. Fixed excess rain and spark buffers, a readiness poll racing disposed materials on rapid camera changes, duplicate warning UI, a boarding modal covering takeoff, name spacing and hard water and cloud edges. Repeated checks returned WebGL error code 0.
- Across three Medium studio cycles from cabin through results and back to lobby, tracked live WebGL buffers stayed at 665, textures at 20, framebuffers at 9 and renderbuffers at 7. Programs settled at 24 and vertex arrays at 256 after warm-up. These counts sample explicit create/delete calls. They do not establish a bound on all CPU or driver memory.

### Local frame cadence

Chromium on an RTX 3050 Laptop GPU, 1280 × 720, moving normal-flight preview, about 1.9 s warm-up and 3.7 s of requestAnimationFrame intervals per preset. The display capped the samples near 144 Hz.

| Preset | Frames/s | 95th percentile frame interval |
| --- | ---: | ---: |
| Low | 144 | 7.9 ms |
| Medium | 144 | 8.1 ms |
| High | 144 | 8.5 ms |

An earlier High run measured 132 FPS. For an integrated-GPU comparison the following short 50-frame checks used Intel UHD Graphics, 1280 × 720, Medium, with phase time held fixed. The renderer still draws each frame. These numbers describe browser callback cadence and include scheduling variation.

| View | Before, FPS | V2, FPS |
| --- | ---: | ---: |
| Lounge | 15 | 72 |
| Cruise | 144 | 105 |
| Ocean spray | 112 | 63 |
| 100-passenger lounge | 36 | 63 |

The previous lounge used a render cap. Higher lounge cadence can increase power use. The new sky and ocean cost more on integrated graphics. Short samples exclude cold shader and scene setup, which can hitch when jumping directly to a new set. No sustained 1080p, thermal, battery or physical mobile measurements were taken. Portrait screenshots on desktop cannot establish 30 FPS on a phone.

### Multiplayer and remaining limits

Historical checks before the duration change used two Chromium clients on Medium and Low, four test passengers and the existing mock randomness provider, with normal server phase lengths. Both clients displayed the authoritative winning seats for a 46 s ocean flight, a 36 s desert flight and a 59 s grassland flight. The duration stayed hidden in flight. The final grassland run confirmed the unobstructed takeoff and timed Mayday HUD on the production build. No live Pyth transaction, contract deployment, chain request or WAN latency test was performed. Forge was unavailable for separate Solidity testing. The browser checks verified sound controls, cue timing and captions. Audible mix and device speech latency still need listening checks. The installed speech engine determines voice availability and pronunciation. Dense names can be small in portrait. The aircraft and people are stylized procedural models. Manual inspection and a finite set of frames cannot exclude every clipping or transparency issue.
