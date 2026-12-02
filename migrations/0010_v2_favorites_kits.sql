-- v2: server-side favorites, "new since your last visit", curated kits.
-- New tables only (users is left untouched so the prod -> v2 resync keeps working).

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id INTEGER NOT NULL,
  asset_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, asset_id)
);
CREATE INDEX IF NOT EXISTS idx_user_favorites_asset ON user_favorites(asset_id);

-- Per-user catalog state: previous visit (for "new since your last visit")
-- and whether they want the new-materials email digest.
CREATE TABLE IF NOT EXISTS user_state (
  user_id INTEGER PRIMARY KEY,
  last_seen_at DATETIME,
  digest_opt_in INTEGER NOT NULL DEFAULT 1,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Kits: a named selection of assets curated by marketing, shareable by link.
CREATE TABLE IF NOT EXISTS kits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_en TEXT,
  description TEXT,
  description_en TEXT,
  created_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS kit_assets (
  kit_id INTEGER NOT NULL,
  asset_id INTEGER NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kit_id, asset_id)
);
CREATE INDEX IF NOT EXISTS idx_kit_assets_asset ON kit_assets(asset_id);
