# Flight 404 — Technical Architecture

## Deterministic Algorithm (`flight404-keccak-v2`)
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
   - New flights use `15 + uniform(6)` for a 1/6 probability per integer second from 15 through 20. Historical `flight404-keccak-v1` records use `30 + uniform(31)`. Keeping the original domain tag preserves all other draws.
   - Crash environment: `uniform(5)` → `ocean | desert | snow | island | grassland`.
   - Weather & time-of-day: independent domain-separated samples.
5. **Winner Selection (Purpose C)**
   Partial Fisher-Yates sampling without replacement over the canonically sorted final occupied seat indices, choosing exactly `survivorCount` unique occupied seats.

## Finite State Machine
`LOBBY → BOARDING_CLOSED → SEAT_RANDOMNESS_PENDING → SEAT_ASSIGNMENT → SEAT_EXCHANGE → SEATS_LOCKED → FLIGHT_RANDOMNESS_PENDING → TAKEOFF → IN_FLIGHT → MAYDAY → CRASH → WINNER_RANDOMNESS_PENDING → RESULTS → COMPLETED`

Side states: `CANCELLED`, `ERROR`.

## Lobby and exchanges

Only the connected host can open **Passengers** and confirm a removal. The server authorizes `room:kick-player` against the authenticated socket and current room under the room lock. It permits removal only in `LOBBY`, before the roster is committed. All the passenger's sockets leave the room and receive `room:player-kicked`. The refreshed snapshot drives the character list and count. A removed guest identity cannot rejoin or spectate that room. This restriction covers the existing session. A new guest identity is a separate passenger.

Click the lobby code or **Copy** to copy the code. **Invite** copies a link with `?join=CODE` that fills in the join form. During exchange, select an occupied seat and send a request. The server allows one pending request per passenger and checks both seats, participants and deadline under the lock. Only the recipient can accept or reject. The sender can cancel. Locking seats expires pending exchanges.

The server hides the flight seed, duration and cruise deadline from game clients until results. Chain data remains public. Automatic cameras use the synchronized phase start to show an exterior at 0 s, side tracking at 4 s, a window at 6.25 s, wide framing at 8 s and a tense chase at 12 s. The server starts Mayday at the sampled endpoint. Neither strikes nor impact are sped up.

## Deployment Topology
- **Web Frontend**: Static Vite SPA on Vercel.
- **Game Server**: Persistent Node.js + Socket.IO server on Railway/Fly.io (handles timers, rooms, locks, relayer).
- **Database**: Supabase PostgreSQL (`001_init.sql` with RLS policies).
- **Coordination**: Managed Redis (distributed swap/transition locks + room snapshots).
- **Blockchain**: `Flight404.sol` targets Base Sepolia (`0x41c9e39574F40Ad34c79f1C99B66A45eFB830d4c` Entropy V2).

## Browser scenes and solo practice

The React app uses the Zustand store for navigation and Socket.IO room snapshots. Multiplayer timers, seat exchanges and outcomes remain authoritative on the server. The director converts phase start times to local time using the synchronized clock offset. Camera selections have no effect on seat eligibility. Rooms admit at most 100 passengers, while the 100-passenger layout renders all 102 slots used by the deterministic shuffle.

The practice route owns its snapshot in `apps/web/src/game/practice.ts`. It uses local random draws, automatic consent from eleven bots and a locally sampled 15–20 second cruise. Navigation away ends practice. The app can stay connected to the multiplayer server, but simulation actions do not join a room, create entropy requests, persist results or issue verification links.

Low graphics skips shadows, environment capture and bloom. Medium and high use a single environment capture. The lounge shows up to 16 animated characters, with the local passenger prioritized and the entire manifest available in the scrollable roster. Seat mesh batches scale independently of passenger count. The 2D map remains available for dense cabins and WebGL fallback.

### Local verification

Run `npm run build` before `npm test`. The server tests run compiled output. For local play use the mock server and Vite in separate terminals. Check the development banner, create a private flight and join with another browser profile. Verify both clients see the accepted exchange. Check solo practice separately, including locking seats, automatic and manual cameras, impact, and the absence of verification actions on the practice result.

### Upgrading existing rooms and records
The original game contract hard-codes 30–60 seconds. Changing the frontend or a server environment value cannot update that deployed bytecode.

1. Check `ALGORITHM_VERSION()` on the configured Flight404 contract. Let existing v1 flights finish on the original server and address. Preserve their verification bundles, version, contract address and transaction references.
2. Apply `apps/server/src/database/migrations/002_duration_v2.sql` to existing PostgreSQL databases. It changes the default for new rows and validates each version against its own range. Leave v1 rows intact. Fresh databases use `001_init.sql`.
3. Test the new contract with Foundry. After deployment approval, deploy a new Flight404 instance with the intended Pyth Entropy V2 address and authorized relayer. The Entropy provider and winner algorithm stay the same. Confirm the version and duration constants on the new instance.
4. Point `FLIGHT404_CONTRACT_ADDRESS` at that instance and release the matching server and web app together. The relayer checks the contract version before creating a flight. It finalizes each fulfilled seed, checks the resulting on-chain state and waits for the appropriate game phase before the next request. Budget for these finalization transactions.
5. Verify a test flight, including seat and winner commitments and the earliest winner time. Verify an archived v1 flight separately. Keep the old contract available for historical lookups.
