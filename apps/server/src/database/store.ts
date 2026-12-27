import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import type {
  FlightHistoryEntry,
  FlightResultEntry,
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardPeriod,
  VerificationBundle,
} from "@flight404/game-types";
import { config } from "../config.js";

const { Pool } = pg;

interface StoredStats {
  playerId: string;
  displayName: string;
  avatarId: string;
  totalFlights: number;
  totalSurvivals: number;
  currentStreak: number;
  longestStreak: number;
  totalExchanges: number;
  savedByExchange: number;
  tradedAwaySurvival: number;
  windowSeatSurvivals: number;
  achievements: string[];
  recentFlightTimestamps: Array<{ ts: number; survived: boolean; savedByExchange: boolean }>;
}

interface LocalDbShape {
  players: Record<string, StoredStats>;
  flights: Record<string, FlightHistoryEntry>;
  verificationBundles: Record<string, VerificationBundle>;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

export class DataStore {
  public readonly mode: "postgres" | "local";
  private pool: pg.Pool | null = null;
  private localDb: LocalDbShape = {
    players: {},
    flights: {},
    verificationBundles: {},
  };

  constructor() {
    if (config.databaseUrl) {
      this.pool = new Pool({
        connectionString: config.databaseUrl,
        max: 10,
        ssl: config.databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
      });
      this.mode = "postgres";
    } else {
      this.mode = "local";
      this.loadLocal();
    }
  }

  private loadLocal(): void {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        const parsed = JSON.parse(raw) as Partial<LocalDbShape>;
        this.localDb = {
          players: parsed.players ?? {},
          flights: parsed.flights ?? {},
          verificationBundles: parsed.verificationBundles ?? {},
        };
      }
    } catch (err) {
      console.warn("[DataStore] Failed to load local store, starting clean:", err);
    }
  }

  private saveLocal(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(this.localDb, null, 2), "utf8");
    } catch (err) {
      console.warn("[DataStore] Failed to persist local store:", err);
    }
  }

  upsertPlayer(id: string, displayName: string, avatarId: string): void {
    if (this.mode === "postgres" && this.pool) {
      void this.pool
        .query(
          `INSERT INTO players (id, display_name, avatar_id, last_active_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (id) DO UPDATE SET display_name = $2, avatar_id = $3, last_active_at = NOW()`,
          [id, displayName, avatarId]
        )
        .catch(() => undefined);
      void this.pool
        .query(
          `INSERT INTO player_stats (player_id) VALUES ($1) ON CONFLICT (player_id) DO NOTHING`,
          [id]
        )
        .catch(() => undefined);
      return;
    }

    const existing = this.localDb.players[id];
    if (!existing) {
      this.localDb.players[id] = {
        playerId: id,
        displayName,
        avatarId,
        totalFlights: 0,
        totalSurvivals: 0,
        currentStreak: 0,
        longestStreak: 0,
        totalExchanges: 0,
        savedByExchange: 0,
        tradedAwaySurvival: 0,
        windowSeatSurvivals: 0,
        achievements: [],
        recentFlightTimestamps: [],
      };
    } else {
      existing.displayName = displayName;
      existing.avatarId = avatarId;
    }
    this.saveLocal();
  }

  getPlayerStats(id: string) {
    const p = this.localDb.players[id];
    if (!p) return undefined;
    return {
      totalFlights: p.totalFlights,
      totalSurvivals: p.totalSurvivals,
      survivalRate: p.totalFlights > 0 ? Number(((p.totalSurvivals / p.totalFlights) * 100).toFixed(1)) : 0,
      currentStreak: p.currentStreak,
      longestStreak: p.longestStreak,
      totalExchanges: p.totalExchanges,
      savedByExchange: p.savedByExchange,
      tradedAwaySurvival: p.tradedAwaySurvival,
      achievements: p.achievements,
    };
  }

  recordCompletedFlight(params: {
    history: FlightHistoryEntry;
    bundle: VerificationBundle;
    results: FlightResultEntry[];
    exchangeCountsByPlayer: Map<string, number>;
  }): Map<string, string[]> {
    const { history, bundle, results, exchangeCountsByPlayer } = params;
    const newlyUnlockedByPlayer = new Map<string, string[]>();

    for (const r of results) {
      if (r.isBot) {
        newlyUnlockedByPlayer.set(r.playerId, []);
        continue;
      }

      if (!this.localDb.players[r.playerId]) {
        this.localDb.players[r.playerId] = {
          playerId: r.playerId,
          displayName: r.displayName,
          avatarId: r.avatarId,
          totalFlights: 0,
          totalSurvivals: 0,
          currentStreak: 0,
          longestStreak: 0,
          totalExchanges: 0,
          savedByExchange: 0,
          tradedAwaySurvival: 0,
          windowSeatSurvivals: 0,
          achievements: [],
          recentFlightTimestamps: [],
        };
      }

      const st = this.localDb.players[r.playerId];
      st.displayName = r.displayName;
      st.avatarId = r.avatarId;
      st.totalFlights += 1;
      const exchangesThisFlight = exchangeCountsByPlayer.get(r.playerId) ?? 0;
      st.totalExchanges += exchangesThisFlight;

      if (r.survived) {
        st.totalSurvivals += 1;
        st.currentStreak += 1;
        if (st.currentStreak > st.longestStreak) st.longestStreak = st.currentStreak;
        if (r.finalSeat.endsWith("A") || r.finalSeat.endsWith("F")) {
          st.windowSeatSurvivals += 1;
        }
      } else {
        st.currentStreak = 0;
      }

      if (r.savedByExchange) st.savedByExchange += 1;
      if (r.tradedAwaySurvival) st.tradedAwaySurvival += 1;

      st.recentFlightTimestamps.push({
        ts: history.completedAt ?? Date.now(),
        survived: r.survived,
        savedByExchange: r.savedByExchange,
      });
      if (st.recentFlightTimestamps.length > 200) {
        st.recentFlightTimestamps = st.recentFlightTimestamps.slice(-200);
      }

      // Compute achievements
      const candidates: string[] = ["first_flight"];
      const survivalRatio = history.passengerCount > 0 ? history.survivorCount / history.passengerCount : 1;
      if (r.survived) candidates.push("first_survivor");
      if (r.survived && survivalRatio < 0.15) candidates.push("lucky_passenger");
      if (r.survived && exchangesThisFlight > 0) candidates.push("seat_trader");
      if (r.tradedAwaySurvival) candidates.push("worst_trade");
      if (r.survived && history.passengerCount >= 24 && history.survivorCount <= 2) {
        candidates.push("against_all_odds");
      }
      if (st.totalFlights >= 10) candidates.push("frequent_flyer");
      if (st.currentStreak >= 3) candidates.push("streak_3");
      if (st.currentStreak >= 5) candidates.push("untouchable");
      if (r.survived && (r.finalSeat.endsWith("A") || r.finalSeat.endsWith("F"))) {
        candidates.push("window_warrior");
      }

      const unlockedNow: string[] = [];
      for (const aId of candidates) {
        if (!st.achievements.includes(aId)) {
          st.achievements.push(aId);
          unlockedNow.push(aId);
        }
      }
      newlyUnlockedByPlayer.set(r.playerId, unlockedNow);
    }

    this.localDb.flights[history.flightId] = history;
    this.localDb.verificationBundles[history.flightId] = bundle;
    this.saveLocal();

    if (this.mode === "postgres" && this.pool) {
      void this.persistFlightPostgres(history, bundle, results, newlyUnlockedByPlayer);
    }

    return newlyUnlockedByPlayer;
  }

  private async persistFlightPostgres(
    history: FlightHistoryEntry,
    bundle: VerificationBundle,
    results: FlightResultEntry[],
    unlocked: Map<string, string[]>
  ): Promise<void> {
    if (!this.pool) return;
    try {
      await this.pool.query(
        `INSERT INTO flights (
           id, flight_number, room_code, room_name, is_private, host_id, capacity,
           passenger_count, survivor_count, current_phase, flight_duration_sec,
           crash_environment, randomness_mode, blockchain_network, contract_address,
           contract_flight_id, algorithm_version, roster_commitment,
           initial_seat_commitment, final_seat_commitment, winning_seats,
           verification_bundle, created_at, completed_at
         ) VALUES (
           $1,$2,$3,$4,FALSE,(SELECT id FROM players LIMIT 1),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20::jsonb,to_timestamp($21/1000.0),to_timestamp($22/1000.0)
         ) ON CONFLICT (id) DO UPDATE SET
           current_phase = EXCLUDED.current_phase,
           winning_seats = EXCLUDED.winning_seats,
           verification_bundle = EXCLUDED.verification_bundle,
           completed_at = EXCLUDED.completed_at`,
        [
          history.flightId,
          history.flightNumber,
          "PUB",
          history.roomName,
          history.capacity,
          history.passengerCount,
          history.survivorCount,
          history.phase,
          history.flightDurationSec,
          history.crashEnvironment,
          history.randomnessMode,
          bundle.blockchainNetwork,
          bundle.contractAddress,
          bundle.contractFlightId,
          bundle.algorithmVersion,
          bundle.rosterCommitment,
          bundle.initialSeatCommitment,
          bundle.finalSeatCommitment,
          JSON.stringify(history.winningSeats),
          JSON.stringify(bundle),
          history.createdAt,
          history.completedAt ?? Date.now(),
        ]
      );

      for (const r of results) {
        if (r.isBot) continue;
        for (const aId of unlocked.get(r.playerId) ?? []) {
          await this.pool.query(
            `INSERT INTO player_achievements (player_id, achievement_id, flight_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [r.playerId, aId, history.flightId]
          );
        }
      }
    } catch (err) {
      console.warn("[DataStore] Postgres persistence failed:", err);
    }
  }

  getFlightHistory(limit = 30): FlightHistoryEntry[] {
    return Object.values(this.localDb.flights)
      .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt))
      .slice(0, limit);
  }

  getVerificationBundle(flightId: string): VerificationBundle | null {
    return this.localDb.verificationBundles[flightId] ?? null;
  }

  async getArchivedBundle(flightId: string): Promise<VerificationBundle | null> {
    if (!this.pool) return null;
    const result = await this.pool.query<{ verification_bundle: VerificationBundle }>(
      "SELECT verification_bundle FROM flights WHERE id = $1", [flightId]
    );
    return result.rows[0]?.verification_bundle ?? null;
  }

  saveVerificationBundle(bundle: VerificationBundle): void {
    this.localDb.verificationBundles[bundle.flightId] = bundle;
    this.saveLocal();
  }

  getLeaderboard(metric: LeaderboardMetric, period: LeaderboardPeriod, limit = 50): LeaderboardEntry[] {
    const now = Date.now();
    const cutoff =
      period === "daily"
        ? now - 24 * 60 * 60 * 1000
        : period === "weekly"
          ? now - 7 * 24 * 60 * 60 * 1000
          : 0;

    const entries: LeaderboardEntry[] = [];
    for (const p of Object.values(this.localDb.players)) {
      let totalFlights = p.totalFlights;
      let totalSurvivals = p.totalSurvivals;
      let savedByExchange = p.savedByExchange;

      if (cutoff > 0) {
        const filtered = p.recentFlightTimestamps.filter((x) => x.ts >= cutoff);
        totalFlights = filtered.length;
        totalSurvivals = filtered.filter((x) => x.survived).length;
        savedByExchange = filtered.filter((x) => x.savedByExchange).length;
      }

      if (totalFlights === 0) continue;
      if (metric === "survivalRate" && totalFlights < 3) continue;

      entries.push({
        rank: 0,
        playerId: p.playerId,
        displayName: p.displayName,
        avatarId: p.avatarId,
        totalFlights,
        totalSurvivals,
        survivalRate: Number(((totalSurvivals / totalFlights) * 100).toFixed(1)),
        currentStreak: p.currentStreak,
        longestStreak: p.longestStreak,
        totalExchanges: p.totalExchanges,
        savedByExchange,
        tradedAwaySurvival: p.tradedAwaySurvival,
      });
    }

    entries.sort((a, b) => {
      switch (metric) {
        case "survivals":
          return b.totalSurvivals - a.totalSurvivals || b.survivalRate - a.survivalRate;
        case "survivalRate":
          return b.survivalRate - a.survivalRate || b.totalSurvivals - a.totalSurvivals;
        case "longestStreak":
          return b.longestStreak - a.longestStreak || b.totalSurvivals - a.totalSurvivals;
        case "totalFlights":
          return b.totalFlights - a.totalFlights || b.totalSurvivals - a.totalSurvivals;
        case "savedByExchange":
          return b.savedByExchange - a.savedByExchange || b.totalExchanges - a.totalExchanges;
      }
    });

    return entries.slice(0, limit).map((e, i) => ({ ...e, rank: i + 1 }));
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
    }
  }
}
