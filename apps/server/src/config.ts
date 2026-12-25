import dotenv from "dotenv";
import crypto from "node:crypto";
import type { RandomnessMode } from "@flight404/game-types";

dotenv.config({ path: "../../.env" });
dotenv.config();

const rawMode = (process.env.RANDOMNESS_MODE ?? "MOCK").toUpperCase();
const nodeEnv = process.env.NODE_ENV ?? "development";

if (rawMode !== "MOCK" && rawMode !== "PYTH_ENTROPY") {
  throw new Error(`Invalid RANDOMNESS_MODE "${rawMode}". Must be MOCK or PYTH_ENTROPY.`);
}

if (nodeEnv === "production" && rawMode === "MOCK") {
  // Explicitly warn loudly rather than silently claiming blockchain verification
  console.warn(
    "[Flight404] WARNING: Running in MOCK randomness mode while NODE_ENV=production. Mock results are NEVER blockchain-verified."
  );
}

const sessionSecret =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString("hex");

export const config = {
  nodeEnv,
  port: Number(process.env.PORT ?? 3001),
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  sessionSecret,
  randomnessMode: rawMode as RandomnessMode,
  allowDevBots:
    rawMode === "MOCK" && (process.env.ALLOW_DEV_BOTS ?? "true").toLowerCase() === "true",
  maxRooms: Number(process.env.MAX_ROOMS ?? 50),
  defaultBoardingCountdownSec: Number(process.env.DEFAULT_BOARDING_COUNTDOWN_SEC ?? 45),
  confirmationsRequired: Number(process.env.CONFIRMATIONS_REQUIRED ?? 1),
  databaseUrl: process.env.DATABASE_URL ?? "",
  redisUrl: process.env.REDIS_URL ?? "",
  chainName: process.env.CHAIN_NAME ?? "base-sepolia",
  chainId: Number(process.env.CHAIN_ID ?? 84532),
  rpcUrl: process.env.RPC_URL ?? "https://sepolia.base.org",
  explorerUrl: process.env.EXPLORER_URL ?? "https://sepolia.basescan.org",
  pythEntropyAddress:
    process.env.PYTH_ENTROPY_ADDRESS ?? "0x41c9e39574F40Ad34c79f1C99B66A45eFB830d4c",
  pythEntropyProvider:
    process.env.PYTH_ENTROPY_PROVIDER ?? "0x6CC14824Ea2918f5De5C2f75A9Da968ad4BD6344",
  flight404ContractAddress: process.env.FLIGHT404_CONTRACT_ADDRESS ?? "",
  relayerPrivateKey: process.env.RELAYER_PRIVATE_KEY ?? "",
  relayerMinBalanceEth: Number(process.env.RELAYER_MIN_BALANCE_ETH ?? 0.005),
};
