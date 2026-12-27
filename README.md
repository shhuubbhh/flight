# Flight 404 — Your Seat. Your Fate.

A free-to-play, real-time multiplayer 3D aviation survival game powered by **Pyth Network Entropy V2**.

> **Philosophy:** "Your seat is your choice. Your fate is decided by verifiable randomness."

---

## Architecture Overview

```
flight404/
  apps/
    web/         React 18 + Vite + TypeScript + Tailwind + Three.js (R3F/Drei/Postprocessing) + Zustand + Howler + Socket.IO Client
    server/      Node.js + Express + Socket.IO + Zod + Viem + PostgreSQL/Supabase + Redis (with local dev adapters)
  packages/
    game-types/  Shared finite state machine, socket payloads, domain models
    randomness/  Deterministic keccak256 PRNG (rejection sampling, Fisher-Yates, commitments, verifier)
    shared/      A–F seat layouts (12/24/36/60/100), avatars, achievements, sanitization
  contracts/     Foundry project: Flight404.sol (IEntropyV2 + IEntropyConsumer), MockEntropyV2.sol, deploy script, tests
  docs/          Architecture, trust assumptions, asset licenses
```

---

## Quick Start (Local Development — MOCK Mode)

```bash
# 1. Install all workspace dependencies
npm install

# 2. Build shared packages, server, and frontend
npm run build

# 3. Run unit, integration, and statistical fairness tests
npm test
npm run test:fairness

# 4. Copy environment template
cp .env.example .env

# 5. Start the authoritative multiplayer server (port 3001)
npm run dev:server

# 6. In a second terminal, start the frontend dev server (port 5173)
npm run dev:web
```

Open `http://localhost:5173`, click **Board a Flight**, enter a name, create a flight, click **Add Test Passengers (Dev)** (visible strictly in `MOCK` dev mode), and click **Close Boarding & Depart**!

> **Note:** In `MOCK` mode, the UI displays a persistent amber banner: `MOCK RANDOMNESS — DEVELOPMENT MODE (NOT BLOCKCHAIN-VERIFIED)`. Never treat mock results as blockchain-verified.

---

## Switching to Pyth Entropy V2 (`Base Sepolia`)

Verified official Pyth Entropy V2 deployment on Base Sepolia (`chainId: 84532`):
- **Entropy V2 Contract:** `0x41c9e39574F40Ad34c79f1C99B66A45eFB830d4c`
- **Default Provider:** `0x6CC14824Ea2918f5De5C2f75A9Da968ad4BD6344`
- **Default Callback Gas Limit:** `500,000`
- **Reveal Delay:** `1 block`

New flights require the **v2 Flight404 game contract** for uniform 15–20 second cruises. An existing v1 game contract enforces 30–60 seconds. Read the [migration steps](docs/architecture.md#upgrading-existing-rooms-and-records) before switching a running service. Historical verification uses the stored version and original contract address.

### 1. Deploy `Flight404.sol` with Foundry

```bash
cd contracts
forge install foundry-rs/forge-std --no-commit
# Optional: use official npm package or remapping for @pythnetwork/entropy-sdk-solidity
forge test -vvv
forge script script/DeployFlight404.s.sol:DeployFlight404 \
  --rpc-url https://sepolia.base.org \
  --broadcast --verify
```

### 2. Fund the Backend Relayer Wallet
Send Base Sepolia test ETH to the relayer wallet address (minimum `0.01 ETH` recommended to cover `getFeeV2()` and gas across dozens of flights). Monitor `/api/health` for `relayer.balanceEth`.

### 3. Configure `.env` for Production / Testnet

```env
NODE_ENV=production
RANDOMNESS_MODE=PYTH_ENTROPY
ALLOW_DEV_BOTS=false
SESSION_SECRET=<64-char-random-hex>

DATABASE_URL=postgresql://...    # Supabase Postgres connection string
REDIS_URL=redis://...            # Managed Redis for distributed locks & room snapshots

CHAIN_NAME=base-sepolia
CHAIN_ID=84532
RPC_URL=https://sepolia.base.org
EXPLORER_URL=https://sepolia.basescan.org
PYTH_ENTROPY_ADDRESS=0x41c9e39574F40Ad34c79f1C99B66A45eFB830d4c
PYTH_ENTROPY_PROVIDER=0x6CC14824Ea2918f5De5C2f75A9Da968ad4BD6344
FLIGHT404_CONTRACT_ADDRESS=0x<your_deployed_Flight404>
RELAYER_PRIVATE_KEY=0x<dedicated_relayer_key_never_commit>
```

### 4. Apply Supabase Database Migration
Use `apps/server/src/database/migrations/001_init.sql` for a new database. For an existing v1 database, run `psql $DATABASE_URL -f apps/server/src/database/migrations/002_duration_v2.sql` before starting v2 rooms.

### 5. Deploy Services
- **Frontend (`apps/web`)**: Deploy to Vercel (build command `npm run build --workspace=@flight404/web`, output `apps/web/dist`). Set `VITE_API_URL` and `VITE_WS_URL` to your backend URL.
- **Backend (`apps/server`)**: Deploy to Railway / Fly.io / Render (persistent WebSocket Node.js service — **never** serverless functions).

---

## Trust Assumptions & Security Notes

- **Three-Stage Randomness**: Seat Assignment (`Seed A`), Flight Config (`Seed B`), and Winners (`Seed C`) are completely separated. Winner randomness is locked behind `earliestWinnerRequestTime` on-chain so it cannot be requested early.
- **Public On-Chain Visibility**: While the game UI never displays remaining flight duration during `IN_FLIGHT`, Seed B is public on-chain once fulfilled; technically sophisticated observers inspecting the chain could compute the duration.
- **Off-Chain Coordination**: Lobby creation, chat, and seat exchange negotiations run on the authoritative server. The server commits canonical roster and final seat mapping hashes on-chain so any tampering is publicly detectable via **Verify Flight**.
- **No Silent Fallback**: In `PYTH_ENTROPY` mode, failed Entropy requests cancel the flight cleanly and never fall back to local randomness.
- **Free-To-Play**: No wagering, tokens, purchases, or monetary rewards exist in this release.

---

## Testing Summary

- `npm test`: Runs deterministic randomness unit tests (`@flight404/randomness`) and full authoritative server integration tests (FSM lifecycle, host removal, blocked rejoin, consent and swap conflicts, disconnect eligibility, reconnection, duplicate Entropy callback rejection, failure cancellation without fake seeds, room isolation).
- `npm run test:fairness`: Runs a 10,000-flight statistical chi-square simulation checking seat survival rates and all six duration buckets from 15 through 20 seconds.
- `contracts/test/Flight404.t.sol`: Foundry unit & fuzz tests covering authorization, duplicate callbacks, v2 duration, earliest winner time, timeout cancellation, and invalid configuration rejection.
