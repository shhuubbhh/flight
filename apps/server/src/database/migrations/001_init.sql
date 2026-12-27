-- Flight 404 — Supabase PostgreSQL Schema Migration
-- Safe to run idempotently on fresh databases.

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL DEFAULT 'pilot',
  wallet_address TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flights (
  id TEXT PRIMARY KEY,
  flight_number TEXT NOT NULL,
  room_code TEXT NOT NULL,
  room_name TEXT NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  host_id TEXT NOT NULL REFERENCES players(id),
  capacity INTEGER NOT NULL CHECK (capacity IN (12, 24, 36, 60, 100)),
  passenger_count INTEGER NOT NULL DEFAULT 0,
  survivor_count INTEGER NOT NULL CHECK (survivor_count BETWEEN 1 AND 5),
  current_phase TEXT NOT NULL,
  flight_duration_sec INTEGER,
  crash_environment TEXT NOT NULL DEFAULT 'ocean',
  randomness_mode TEXT NOT NULL CHECK (randomness_mode IN ('MOCK', 'PYTH_ENTROPY')),
  blockchain_network TEXT NOT NULL,
  contract_address TEXT,
  contract_flight_id TEXT,
  algorithm_version TEXT NOT NULL DEFAULT 'flight404-keccak-v2',
  CONSTRAINT flights_flight_duration_sec_check CHECK (
    flight_duration_sec IS NULL
    OR (algorithm_version = 'flight404-keccak-v1' AND flight_duration_sec BETWEEN 30 AND 60)
    OR (algorithm_version = 'flight404-keccak-v2' AND flight_duration_sec BETWEEN 15 AND 20)
  ),
  roster_commitment TEXT,
  initial_seat_commitment TEXT,
  final_seat_commitment TEXT,
  winning_seats JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_bundle JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_flights_phase ON flights(current_phase);
CREATE INDEX IF NOT EXISTS idx_flights_completed_at ON flights(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_flights_room_code ON flights(room_code);

CREATE TABLE IF NOT EXISTS flight_passengers (
  flight_id TEXT NOT NULL REFERENCES flights(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  pseudonym_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  original_seat TEXT,
  final_seat TEXT,
  survived BOOLEAN,
  connection_status TEXT NOT NULL DEFAULT 'connected',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (flight_id, player_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_flight_passengers_final_seat
  ON flight_passengers(flight_id, final_seat)
  WHERE final_seat IS NOT NULL;

CREATE TABLE IF NOT EXISTS seat_exchanges (
  id TEXT PRIMARY KEY,
  flight_id TEXT NOT NULL REFERENCES flights(id) ON DELETE CASCADE,
  requester_id TEXT NOT NULL REFERENCES players(id),
  receiver_id TEXT NOT NULL REFERENCES players(id),
  requester_seat TEXT NOT NULL,
  receiver_seat TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_seat_exchanges_flight ON seat_exchanges(flight_id);

CREATE TABLE IF NOT EXISTS entropy_requests (
  id TEXT PRIMARY KEY,
  flight_id TEXT NOT NULL REFERENCES flights(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('SEAT_ASSIGNMENT', 'FLIGHT_CONFIG', 'WINNERS')),
  provider TEXT NOT NULL,
  sequence_number TEXT NOT NULL,
  request_tx_hash TEXT,
  fulfillment_tx_hash TEXT,
  seed TEXT,
  status TEXT NOT NULL,
  is_mock BOOLEAN NOT NULL DEFAULT TRUE,
  error_message TEXT,
  requested_at TIMESTAMPTZ,
  fulfilled_at TIMESTAMPTZ,
  UNIQUE (flight_id, purpose)
);

CREATE TABLE IF NOT EXISTS player_stats (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  total_flights INTEGER NOT NULL DEFAULT 0,
  total_survivals INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  total_exchanges INTEGER NOT NULL DEFAULT 0,
  saved_by_exchange INTEGER NOT NULL DEFAULT 0,
  traded_away_survival INTEGER NOT NULL DEFAULT 0,
  window_seat_survivals INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_achievements (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  flight_id TEXT REFERENCES flights(id) ON DELETE SET NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  flight_id TEXT NOT NULL REFERENCES flights(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  message TEXT NOT NULL,
  reaction TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_flight ON chat_messages(flight_id, created_at);

-- Row-Level Security: deny direct anonymous writes; backend uses service role key.
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE flights ENABLE ROW LEVEL SECURITY;
ALTER TABLE flight_passengers ENABLE ROW LEVEL SECURITY;
ALTER TABLE seat_exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE entropy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_read_flights" ON flights
  FOR SELECT USING (is_private = FALSE OR completed_at IS NOT NULL);

CREATE POLICY "public_read_stats" ON player_stats
  FOR SELECT USING (TRUE);
