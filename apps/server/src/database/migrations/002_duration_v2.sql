BEGIN;
ALTER TABLE flights DROP CONSTRAINT IF EXISTS flights_flight_duration_sec_check;
ALTER TABLE flights ALTER COLUMN algorithm_version SET DEFAULT 'flight404-keccak-v2';
ALTER TABLE flights ADD CONSTRAINT flights_flight_duration_sec_check CHECK (
    flight_duration_sec IS NULL
    OR (algorithm_version = 'flight404-keccak-v1' AND flight_duration_sec BETWEEN 30 AND 60)
    OR (algorithm_version = 'flight404-keccak-v2' AND flight_duration_sec BETWEEN 15 AND 20)
  );
COMMIT;
