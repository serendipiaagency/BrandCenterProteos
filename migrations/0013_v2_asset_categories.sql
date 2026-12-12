-- v2: a material can belong to several categories, like it can to several
-- product lines. assets.material_type_id stays as the main category (first
-- one) so older code and reports keep working.

CREATE TABLE IF NOT EXISTS asset_material_types (
  asset_id INTEGER NOT NULL,
  material_type_id INTEGER NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (asset_id, material_type_id)
);
CREATE INDEX IF NOT EXISTS idx_asset_material_types_type ON asset_material_types(material_type_id);

INSERT OR IGNORE INTO asset_material_types (asset_id, material_type_id, position)
  SELECT id, material_type_id, 0 FROM assets WHERE material_type_id IS NOT NULL;
