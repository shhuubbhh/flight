import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  formatEther,
  http,
  parseAbi,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import type { EntropyRequestRecord, RandomnessMode, RandomnessPurpose } from "@flight404/game-types";
import { ALGORITHM_VERSION } from "@flight404/game-types";
import { deriveMockSeed } from "@flight404/randomness";
import { config } from "../config.js";

const FLIGHT404_ABI = parseAbi([
  "function ALGORITHM_VERSION() view returns (string)",
  "function getVerificationData(bytes32 flightId) view returns (uint8,uint16,uint16,uint16,bytes32,bytes32,bytes32,uint64,uint64,uint16[],uint16[],string)",
  "function createFlight(bytes32 flightId, uint16 capacity, uint16 survivorCount)",
  "function commitPassengerRoster(bytes32 flightId, bytes32[] sortedPseudonyms)",
  "function requestSeatRandomness(bytes32 flightId) payable returns (uint64)",
  "function finalizeSeatAssignment(bytes32 flightId, bytes32[] sortedPseudonyms, uint16[] seatIndices)",
  "function commitFinalSeatMapping(bytes32 flightId, bytes32[] pseudonymsSortedBySeat, uint16[] sortedSeatIndices)",
  "function requestFlightRandomness(bytes32 flightId) payable returns (uint64)",
  "function finalizeFlightConfiguration(bytes32 flightId, uint64 takeoffDelaySec)",
  "function requestWinnerRandomness(bytes32 flightId) payable returns (uint64)",
  "function finalizeWinners(bytes32 flightId)",
  "function getFlightRandomness(bytes32 flightId) view returns (uint64,bytes32,uint64,bytes32,uint64,bytes32)",
  "function entropy() view returns (address)",
]);

const ENTROPY_ABI = parseAbi([
  "function getFeeV2() view returns (uint128)",
  "function getDefaultProvider() view returns (address)",
]);

export interface EntropyCallbackPayload {
  flightId: string;
  purpose: RandomnessPurpose;
  sequenceNumber: string;
  provider: string;
  seed: Hex;
  fulfillmentTxHash: string | null;
  isMock: boolean;
}

export interface EntropyRequestInitResult {
  record: EntropyRequestRecord;
  triggerFulfillLater?: () => void;
}

export interface MockFaultOptions {
  delayMs?: number;
  forceFail?: boolean;
  injectDuplicateCallback?: boolean;
}

/**
 * Dual-mode Entropy Service:
 * - MOCK mode: strictly labeled development-only deterministic async simulator.
 *   Never claims blockchain verification.
 * - PYTH_ENTROPY mode: real Viem backend relayer interacting with Flight404.sol on Base Sepolia
 *   (or any configured EVM network). NEVER silently falls back to MOCK.
 */
export class EntropyService {
  public readonly mode: RandomnessMode;
  private mockSeqCounter = 1000;
  private mockNonceCounter = 1;
  private txMutex: Promise<void> = Promise.resolve();
  private publicClient = createPublicClient({
    chain: baseSepolia,
    transport: http(config.rpcUrl),
  });
  private walletClient: ReturnType<typeof createWalletClient> | null = null;
  private relayerAddress: string | null = null;
  private submittedKeys = new Set<string>();
  public mockFaults: MockFaultOptions = {};

  constructor(private readonly onCallback: (payload: EntropyCallbackPayload) => Promise<void> | void) {
    this.mode = config.randomnessMode;
    if (this.mode === "PYTH_ENTROPY") {
      if (!config.flight404ContractAddress || !config.relayerPrivateKey) {
        console.error(
          "[EntropyService] PYTH_ENTROPY mode requires FLIGHT404_CONTRACT_ADDRESS and RELAYER_PRIVATE_KEY. " +
            "Requests will fail cleanly instead of silently falling back to MOCK."
        );
      } else {
        const account = privateKeyToAccount(config.relayerPrivateKey as Hex);
        this.relayerAddress = account.address;
        this.walletClient = createWalletClient({
          account,
          chain: baseSepolia,
          transport: http(config.rpcUrl),
        });
      }
    }
  }

  async getRelayerHealth(): Promise<{
    ready: boolean;
    address: string | null;
    balanceEth: string | null;
    warning?: string;
  }> {
    if (this.mode === "MOCK") {
      return { ready: true, address: null, balanceEth: null, warning: "MOCK mode active (dev only)" };
    }
    if (!this.relayerAddress || !config.flight404ContractAddress) {
      return {
        ready: false,
        address: this.relayerAddress,
        balanceEth: null,
        warning: "Relayer private key or contract address missing",
      };
    }
    try {
      const bal = await this.publicClient.getBalance({ address: this.relayerAddress as Hex });
      const eth = formatEther(bal);
      const low = Number(eth) < config.relayerMinBalanceEth;
      return {
        ready: !low,
        address: this.relayerAddress,
        balanceEth: eth,
        warning: low ? `Relayer balance low (${eth} ETH)` : undefined,
      };
    } catch (err) {
      return {
        ready: false,
        address: this.relayerAddress,
        balanceEth: null,
        warning: `Balance check failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  private async serializeRelayerTx<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.txMutex;
    let release!: () => void;
    this.txMutex = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async submitRosterOnChain(params: {
    flightIdBytes32: Hex;
    capacity: number;
    survivorCount: number;
    sortedPseudonyms: Hex[];
  }): Promise<string | null> {
    if (this.mode === "MOCK") return null;
    if (!this.walletClient || !config.flight404ContractAddress) {
      throw new Error("Pyth Entropy relayer is not configured");
    }
    const contractAddr = config.flight404ContractAddress as Hex;
    const version = await this.publicClient.readContract({
      address: contractAddr,
      abi: FLIGHT404_ABI,
      functionName: "ALGORITHM_VERSION",
    });
    if (version !== ALGORITHM_VERSION)
      throw new Error("Flight contract requires migration to " + ALGORITHM_VERSION);
    return this.serializeRelayerTx(async () => {
      const tx1 = await this.walletClient!.writeContract({
        address: contractAddr,
        abi: FLIGHT404_ABI,
        functionName: "createFlight",
        args: [params.flightIdBytes32, params.capacity, params.survivorCount],
        chain: baseSepolia,
        account: this.walletClient!.account!,
      });
      await this.publicClient.waitForTransactionReceipt({
        hash: tx1,
        confirmations: config.confirmationsRequired,
      });

      const tx2 = await this.walletClient!.writeContract({
        address: contractAddr,
        abi: FLIGHT404_ABI,
        functionName: "commitPassengerRoster",
        args: [params.flightIdBytes32, params.sortedPseudonyms],
        chain: baseSepolia,
        account: this.walletClient!.account!,
      });
      await this.publicClient.waitForTransactionReceipt({
        hash: tx2,
        confirmations: config.confirmationsRequired,
      });
      return tx2;
    });
  }

  // The contract requires each fulfilled seed to be finalized before the next stage.
  // A permissionless caller can win the race, so check the resulting state in either case.
  async finalizeSeed(
    flightId: Hex,
    stage:
      | { purpose: "SEAT_ASSIGNMENT"; roster: Hex[]; indices: number[]; commitment: Hex }
      | { purpose: "FLIGHT_CONFIG"; delay: bigint; duration: number }
      | { purpose: "WINNERS"; indices: number[] }
  ): Promise<void> {
    if (this.mode === "MOCK") return;
    const wallet = this.walletClient;
    if (!wallet || !config.flight404ContractAddress) throw new Error("Relayer not configured");
    const address = config.flight404ContractAddress as Hex;
    const abi = FLIGHT404_ABI;
    const data =
      stage.purpose === "SEAT_ASSIGNMENT"
        ? encodeFunctionData({
            abi,
            functionName: "finalizeSeatAssignment",
            args: [flightId, stage.roster, stage.indices],
          })
        : stage.purpose === "FLIGHT_CONFIG"
          ? encodeFunctionData({
              abi,
              functionName: "finalizeFlightConfiguration",
              args: [flightId, stage.delay],
            })
          : encodeFunctionData({ abi, functionName: "finalizeWinners", args: [flightId] });
    const matches = async () => {
      const record = await this.publicClient.readContract({
        address,
        abi,
        functionName: "getVerificationData",
        args: [flightId],
      });
      // FlightStatus.SEATS_ASSIGNED, FLIGHT_CONFIGURED and COMPLETED respectively.
      if (stage.purpose === "SEAT_ASSIGNMENT") return record[0] === 5 && record[5] === stage.commitment;
      if (stage.purpose === "FLIGHT_CONFIG") return record[0] === 9 && record[7] === BigInt(stage.duration);
      return (
        record[0] === 12 &&
        record[10].length === stage.indices.length &&
        record[10].every((seat, i) => seat === stage.indices[i])
      );
    };
    await this.serializeRelayerTx(async () => {
      if (await matches()) return;
      try {
        const hash = await wallet.sendTransaction({
          account: wallet.account!,
          chain: baseSepolia,
          to: address,
          data,
        });
        await this.publicClient.waitForTransactionReceipt({
          hash,
          confirmations: config.confirmationsRequired,
        });
      } catch (error) {
        if (await matches()) return;
        throw error;
      }
      if (!(await matches())) throw new Error("On-chain finalization mismatch");
    });
  }

  async commitFinalSeatsOnChain(params: {
    flightIdBytes32: Hex;
    pseudonymsSortedBySeat: Hex[];
    sortedSeatIndices: number[];
  }): Promise<string | null> {
    if (this.mode === "MOCK") return null;
    if (!this.walletClient || !config.flight404ContractAddress) {
      throw new Error("Pyth Entropy relayer is not configured");
    }
    const contractAddr = config.flight404ContractAddress as Hex;
    return this.serializeRelayerTx(async () => {
      const tx = await this.walletClient!.writeContract({
        address: contractAddr,
        abi: FLIGHT404_ABI,
        functionName: "commitFinalSeatMapping",
        args: [params.flightIdBytes32, params.pseudonymsSortedBySeat, params.sortedSeatIndices],
        chain: baseSepolia,
        account: this.walletClient!.account!,
      });
      await this.publicClient.waitForTransactionReceipt({
        hash: tx,
        confirmations: config.confirmationsRequired,
      });
      return tx;
    });
  }

  async requestRandomness(params: {
    flightId: string;
    flightIdBytes32: Hex;
    purpose: RandomnessPurpose;
  }): Promise<EntropyRequestRecord> {
    const idempotencyKey = `${params.flightId}:${params.purpose}`;
    if (this.submittedKeys.has(idempotencyKey)) {
      throw new Error(`Duplicate randomness request prevented for ${idempotencyKey}`);
    }
    this.submittedKeys.add(idempotencyKey);

    if (this.mode === "MOCK") {
      const seq = String(this.mockSeqCounter++);
      const nonce = this.mockNonceCounter++;
      const provider = "MOCK_LOCAL_DEV_PROVIDER";
      const record: EntropyRequestRecord = {
        purpose: params.purpose,
        provider,
        sequenceNumber: seq,
        requestTxHash: null, // Never fabricate fake blockchain tx hashes
        fulfillmentTxHash: null,
        seed: null,
        status: "REQUESTED",
        requestedAt: Date.now(),
        fulfilledAt: null,
        isMock: true,
      };

      const delayMs = this.mockFaults.delayMs ?? 900;
      const shouldFail = Boolean(this.mockFaults.forceFail);
      const injectDup = Boolean(this.mockFaults.injectDuplicateCallback);

      if (shouldFail) {
        this.submittedKeys.delete(idempotencyKey);
        return {
          ...record,
          status: "FAILED",
          errorMessage: "Simulated Entropy request failure (MOCK test mode)",
        };
      }

      setTimeout(() => {
        const seed = deriveMockSeed(params.purpose, params.flightId, nonce);
        void this.onCallback({
          flightId: params.flightId,
          purpose: params.purpose,
          sequenceNumber: seq,
          provider,
          seed,
          fulfillmentTxHash: null,
          isMock: true,
        });
        if (injectDup) {
          setTimeout(() => {
            const conflictingSeed = deriveMockSeed(`${params.purpose}_DUP`, params.flightId, nonce + 999);
            void this.onCallback({
              flightId: params.flightId,
              purpose: params.purpose,
              sequenceNumber: seq,
              provider,
              seed: conflictingSeed,
              fulfillmentTxHash: null,
              isMock: true,
            });
          }, 150);
        }
      }, delayMs);

      return record;
    }

    // Real Pyth Entropy V2 execution (NO silent fallback to MOCK!)
    if (!this.walletClient || !config.flight404ContractAddress) {
      this.submittedKeys.delete(idempotencyKey);
      return {
        purpose: params.purpose,
        provider: config.pythEntropyProvider,
        sequenceNumber: "0",
        requestTxHash: null,
        fulfillmentTxHash: null,
        seed: null,
        status: "FAILED",
        requestedAt: Date.now(),
        fulfilledAt: null,
        isMock: false,
        errorMessage: "PYTH_ENTROPY relayer or contract address not configured",
      };
    }

    const contractAddr = config.flight404ContractAddress as Hex;
    const entropyAddr = config.pythEntropyAddress as Hex;

    try {
      const fee = await this.publicClient.readContract({
        address: entropyAddr,
        abi: ENTROPY_ABI,
        functionName: "getFeeV2",
      });
      const provider = await this.publicClient.readContract({
        address: entropyAddr,
        abi: ENTROPY_ABI,
        functionName: "getDefaultProvider",
      });

      const fnName =
        params.purpose === "SEAT_ASSIGNMENT"
          ? "requestSeatRandomness"
          : params.purpose === "FLIGHT_CONFIG"
            ? "requestFlightRandomness"
            : "requestWinnerRandomness";

      const txHash = await this.serializeRelayerTx(async () => {
        const hash = await this.walletClient!.writeContract({
          address: contractAddr,
          abi: FLIGHT404_ABI,
          functionName: fnName,
          args: [params.flightIdBytes32],
          value: fee,
          chain: baseSepolia,
          account: this.walletClient!.account!,
        });
        await this.publicClient.waitForTransactionReceipt({
          hash,
          confirmations: config.confirmationsRequired,
        });
        return hash;
      });

      // Poll on-chain getFlightRandomness for Pyth callback fulfillment
      this.pollOnChainFulfillment(params.flightId, params.flightIdBytes32, params.purpose, provider);

      return {
        purpose: params.purpose,
        provider,
        sequenceNumber: "pending",
        requestTxHash: txHash,
        fulfillmentTxHash: null,
        seed: null,
        status: "REQUESTED",
        requestedAt: Date.now(),
        fulfilledAt: null,
        isMock: false,
      };
    } catch (err) {
      this.submittedKeys.delete(idempotencyKey);
      return {
        purpose: params.purpose,
        provider: config.pythEntropyProvider,
        sequenceNumber: "0",
        requestTxHash: null,
        fulfillmentTxHash: null,
        seed: null,
        status: "FAILED",
        requestedAt: Date.now(),
        fulfilledAt: null,
        isMock: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private pollOnChainFulfillment(
    flightId: string,
    flightIdBytes32: Hex,
    purpose: RandomnessPurpose,
    provider: string
  ): void {
    const contractAddr = config.flight404ContractAddress as Hex;
    const ZERO_HASH = "0x0000000000000000000000000000000000000000000000000000000000000000";
    let attempts = 0;

    const timer = setInterval(async () => {
      attempts++;
      try {
        const res = await this.publicClient.readContract({
          address: contractAddr,
          abi: FLIGHT404_ABI,
          functionName: "getFlightRandomness",
          args: [flightIdBytes32],
        });
        const [seatSeq, seatSeed, flightSeq, flightSeed, winnerSeq, winnerSeed] = res;
        const seq =
          purpose === "SEAT_ASSIGNMENT" ? seatSeq : purpose === "FLIGHT_CONFIG" ? flightSeq : winnerSeq;
        const seed =
          purpose === "SEAT_ASSIGNMENT" ? seatSeed : purpose === "FLIGHT_CONFIG" ? flightSeed : winnerSeed;

        if (seed && seed !== ZERO_HASH) {
          clearInterval(timer);
          await this.onCallback({
            flightId,
            purpose,
            sequenceNumber: String(seq),
            provider,
            seed,
            fulfillmentTxHash: null,
            isMock: false,
          });
        } else if (attempts > 120) {
          clearInterval(timer);
        }
      } catch {
        if (attempts > 120) clearInterval(timer);
      }
    }, 2500);
  }
}
