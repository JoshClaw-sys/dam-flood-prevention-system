import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS dams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  controller_url TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 0,
  connection_state TEXT NOT NULL DEFAULT 'unknown',
  last_success_at TEXT,
  last_failure_at TEXT,
  last_error TEXT,
  last_status_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dam_id TEXT NOT NULL REFERENCES dams(id) ON DELETE CASCADE,
  water_level REAL NOT NULL,
  gate_state TEXT NOT NULL,
  mode TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  received_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS samples_dam_received_idx ON samples(dam_id, received_at);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dam_id TEXT NOT NULL REFERENCES dams(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  threshold INTEGER,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS events_dam_occurred_idx ON events(dam_id, occurred_at);
CREATE TABLE IF NOT EXISTS commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dam_id TEXT NOT NULL REFERENCES dams(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  transport_status TEXT NOT NULL,
  confirmation_status TEXT NOT NULL,
  message TEXT NOT NULL,
  verified_at TEXT,
  follow_up_status_json TEXT
);
CREATE INDEX IF NOT EXISTS commands_dam_requested_idx ON commands(dam_id, requested_at);
CREATE TABLE IF NOT EXISTS aggregates (
  dam_id TEXT NOT NULL REFERENCES dams(id) ON DELETE CASCADE,
  bucket_start TEXT NOT NULL,
  sample_count INTEGER NOT NULL,
  average_level REAL NOT NULL,
  minimum_level REAL NOT NULL,
  maximum_level REAL NOT NULL,
  PRIMARY KEY (dam_id, bucket_start)
);
CREATE TABLE IF NOT EXISTS worker_heartbeats (
  worker_id TEXT PRIMARY KEY,
  started_at TEXT,
  heartbeat_at TEXT,
  phase TEXT NOT NULL,
  last_poll_at TEXT,
  last_error TEXT
);
`;

export function openDatabase(databasePath = process.env.DATABASE_PATH || './data/damwatch.db'): Database.Database {
  const absolutePath = path.resolve(databasePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  const database = new Database(absolutePath);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  database.pragma('busy_timeout = 5000');
  database.exec(SCHEMA_SQL);
  return database;
}

export function closeDatabase(database: Database.Database): void {
  if (database.open) database.close();
}
