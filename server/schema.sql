-- Shuihu H5 commercial public beta schema.
-- JSON payload columns use JSONB for PostgreSQL and SQLite-compatible affinity.

CREATE TABLE IF NOT EXISTS migration_runs (
  run_id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  source_summary JSONB NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS players (
  player_id TEXT PRIMARY KEY,
  guest_id TEXT,
  device_id TEXT NOT NULL,
  token_hash TEXT,
  payload JSONB NOT NULL DEFAULT '{}',
  risk_state TEXT NOT NULL DEFAULT 'normal',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  device_id TEXT,
  expires_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS saves (
  player_id TEXT PRIMARY KEY,
  device_id TEXT,
  server_save_version INTEGER NOT NULL DEFAULT 0,
  latest_snapshot JSONB NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS save_history (
  save_history_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  save_version INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_trade_no TEXT,
  status TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  request_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}',
  paid_at INTEGER,
  delivered_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS order_events (
  event_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_data JSONB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS deliveries (
  delivery_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  player_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  rewards JSONB NOT NULL,
  entitlements JSONB NOT NULL,
  status TEXT NOT NULL,
  delivered_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS player_entitlements (
  player_id TEXT PRIMARY KEY,
  entitlements JSONB NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_changes (
  change_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  source TEXT NOT NULL,
  order_id TEXT,
  rewards JSONB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboards (
  leaderboard_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  proof JSONB NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  risk_state TEXT NOT NULL DEFAULT 'normal',
  submitted_at INTEGER NOT NULL,
  PRIMARY KEY (leaderboard_id, player_id)
);

CREATE TABLE IF NOT EXISTS analytics_events (
  event_id TEXT PRIMARY KEY,
  player_id TEXT,
  event_name TEXT NOT NULL,
  event_data JSONB NOT NULL,
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS config_versions (
  config_version TEXT PRIMARY KEY,
  manifest JSONB NOT NULL,
  rollout_percent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mail (
  mail_id TEXT PRIMARY KEY,
  player_id TEXT,
  device_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  attachments JSONB NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS guilds (
  guild_id TEXT PRIMARY KEY,
  guild_name TEXT NOT NULL UNIQUE,
  guild_data JSONB NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  funds INTEGER NOT NULL DEFAULT 0,
  member_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS friends (
  device_id TEXT NOT NULL,
  friend_device_id TEXT NOT NULL,
  friend_data JSONB NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, friend_device_id)
);

CREATE TABLE IF NOT EXISTS runtime_state (
  state_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS player_profiles (
  device_id TEXT PRIMARY KEY,
  player_name TEXT NOT NULL DEFAULT '',
  level INTEGER NOT NULL DEFAULT 1,
  power INTEGER NOT NULL DEFAULT 0,
  profile_data JSONB NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS friend_gifts (
  gift_key TEXT PRIMARY KEY,
  gifted_on TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
  message_id TEXT PRIMARY KEY,
  channel_type TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  player_id TEXT,
  device_id TEXT,
  player_name TEXT,
  message TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_player ON orders(player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mail_device ON mail(device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages(channel_type, channel_id, created_at DESC);
