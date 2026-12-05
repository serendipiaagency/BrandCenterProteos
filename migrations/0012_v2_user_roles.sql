-- v2: a user's role key from the roles table (area_manager, custom roles).
-- users.role keeps one of the four classic values (production's CHECK
-- constraint): legacy_role below says which one each role maps to.
CREATE TABLE IF NOT EXISTS user_roles (
  user_id INTEGER PRIMARY KEY,
  role_key TEXT NOT NULL
);
ALTER TABLE roles ADD COLUMN legacy_role TEXT NOT NULL DEFAULT 'distributor';
UPDATE roles SET legacy_role = key WHERE key IN ('admin', 'marketing', 'distributor', 'agency');
