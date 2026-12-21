-- Neon Lap — D1 migration 0003 (sector times per verified run)
-- Four sector durations per run (ms), derived deterministically by the server
-- replay from the 25/50/75% progress checkpoints. Existing runs stay NULL.
ALTER TABLE runs ADD COLUMN sector1_ms INTEGER;
ALTER TABLE runs ADD COLUMN sector2_ms INTEGER;
ALTER TABLE runs ADD COLUMN sector3_ms INTEGER;
ALTER TABLE runs ADD COLUMN sector4_ms INTEGER;

CREATE INDEX IF NOT EXISTS idx_runs_day_sector1 ON runs(day, status, sector1_ms);
CREATE INDEX IF NOT EXISTS idx_runs_day_sector2 ON runs(day, status, sector2_ms);
CREATE INDEX IF NOT EXISTS idx_runs_day_sector3 ON runs(day, status, sector3_ms);
CREATE INDEX IF NOT EXISTS idx_runs_day_sector4 ON runs(day, status, sector4_ms);
