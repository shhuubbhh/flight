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
