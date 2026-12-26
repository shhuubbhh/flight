# Flight 404 — Technical Architecture

## Deterministic Algorithm (`flight404-keccak-v1`)
Both TypeScript (`packages/randomness/src/index.ts`) and Solidity (`contracts/src/Flight404.sol`) compute identical results using:

1. **Domain-Separated Word Derivation**
   ```
   keccak256(abi.encodePacked("FLIGHT404_V1", uint8(purpose), bytes32(flightId), bytes32(seed), uint256(counter)))
   ```
2. **Unbiased Rejection Sampling**
   Accepts values strictly below `2^256 - (2^256 mod N)` and returns `value mod N`.
3. **Seat Assignment (Purpose A)**
   Full Fisher-Yates shuffle over padded seat slots `[0, ceil(capacity/6)*6)`. First `passengerCount` slots map to canonically sorted passenger pseudonym hashes.
4. **Flight Configuration (Purpose B)**
   - Duration: `30 + uniform(31)` → strictly `[30, 60]` seconds.
   - Crash environment: `uniform(5)` → `ocean | desert | snow | island | grassland`.
   - Weather & time-of-day: independent domain-separated samples.
5. **Winner Selection (Purpose C)**
   Partial Fisher-Yates sampling without replacement over the canonically sorted final occupied seat indices, choosing exactly `survivorCount` unique occupied seats.

## Finite State Machine
`LOBBY → BOARDING_CLOSED → SEAT_RANDOMNESS_PENDING → SEAT_ASSIGNMENT → SEAT_EXCHANGE → SEATS_LOCKED → FLIGHT_RANDOMNESS_PENDING → TAKEOFF → IN_FLIGHT → MAYDAY → CRASH → WINNER_RANDOMNESS_PENDING → RESULTS → COMPLETED`

Side states: `CANCELLED`, `ERROR`.

## Deployment Topology
- **Web Frontend**: Static Vite SPA on Vercel.
- **Game Server**: Persistent Node.js + Socket.IO server on Railway/Fly.io (handles timers, rooms, locks, relayer).
- **Database**: Supabase PostgreSQL (`001_init.sql` with RLS policies).
- **Coordination**: Managed Redis (distributed swap/transition locks + room snapshots).
- **Blockchain**: `Flight404.sol` deployed to Base Sepolia (`0x41c9e39574F40Ad34c79f1C99B66A45eFB830d4c` Entropy V2).

## Browser scenes and solo practice

The React app uses the Zustand store for navigation and Socket.IO room snapshots. Multiplayer timers, seat exchanges and outcomes remain authoritative on the server. The director converts phase start times to local time using the synchronized clock offset. Camera selections have no effect on seat eligibility. Rooms admit at most 100 passengers, while the 100-passenger layout renders all 102 slots used by the deterministic shuffle.

The practice route owns its snapshot in `apps/web/src/game/practice.ts`. It uses local random draws, automatic consent from eleven bots and a 30-second cruise. Navigation away ends practice. The app can stay connected to the multiplayer server, but simulation actions do not join a room, create entropy requests, persist results or issue verification links.

Low graphics skips shadows, environment capture and bloom. Medium and high use a single environment capture. The lounge shows up to 16 animated characters, with the local passenger prioritized and the entire manifest available in the scrollable roster. Seat mesh batches scale independently of passenger count. The 2D map remains available for dense cabins and WebGL fallback.

### Local verification

Run `npm run build` before `npm test`. The server tests run compiled output. For local play use the mock server and Vite in separate terminals. Check the development banner, create a private flight and join with another browser profile. Verify both clients see the accepted exchange. Check solo practice separately, including locking seats, all seven camera settings, impact, and the absence of verification actions on the practice result.

### Existing live integration caveat

The server relayer submits requests and polls for the three seeds. Its ABI declares `finalizeSeatAssignment`, `finalizeFlightConfiguration` and `finalizeWinners`. No corresponding write calls were found in the checked-in server. The Solidity state machine requires finalization for progress. Confirm whether an external operator performs those steps before relying on an end-to-end live flight. Mock tests do not exercise that path.
