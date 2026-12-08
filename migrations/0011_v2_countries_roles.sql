-- v2: countries per region, users and materials by country, custom roles with
-- permissions, invitation links, private materials and language preferences.

CREATE TABLE IF NOT EXISTS regions (
  code TEXT PRIMARY KEY,
  name_es TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS countries (
  code TEXT PRIMARY KEY,           -- ISO 3166-1 alpha-2
  name_es TEXT NOT NULL,
  name_en TEXT NOT NULL,
  region_code TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_countries_region ON countries(region_code);

-- Countries a user covers (a distributor's market, an area manager's zone).
CREATE TABLE IF NOT EXISTS user_countries (
  user_id INTEGER NOT NULL,
  country_code TEXT NOT NULL,
  PRIMARY KEY (user_id, country_code)
);
CREATE INDEX IF NOT EXISTS idx_user_countries_country ON user_countries(country_code);

-- Countries where a material applies ("incluidos"); the rest are excluded.
CREATE TABLE IF NOT EXISTS asset_countries (
  asset_id INTEGER NOT NULL,
  country_code TEXT NOT NULL,
  PRIMARY KEY (asset_id, country_code)
);
CREATE INDEX IF NOT EXISTS idx_asset_countries_country ON asset_countries(country_code);

-- Private materials: only these users (plus staff) can see them.
ALTER TABLE assets ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
CREATE TABLE IF NOT EXISTS asset_audience (
  asset_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  PRIMARY KEY (asset_id, user_id)
);

-- Roles with permissions chosen by checkbox. users.role holds the key.
-- scope 'zone' limits user/metrics permissions to the holder's countries.
CREATE TABLE IF NOT EXISTS roles (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  permissions TEXT NOT NULL DEFAULT '[]',
  scope TEXT NOT NULL DEFAULT 'all',
  system INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 100,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO roles (key, name, description, permissions, scope, system, sort) VALUES
  ('admin', 'Administrador', 'Acceso completo.', '["catalog.all","assets.manage","assets.delete","taxonomy.manage","users.view","users.manage","roles.manage","analytics.view","comms.manage","users.view_as"]', 'all', 1, 1),
  ('marketing', 'Marketing', 'Sube y edita materiales y kits. Ve todo el catálogo.', '["catalog.all","assets.manage","assets.delete"]', 'all', 1, 2),
  ('area_manager', 'Area manager', 'Ve y gestiona los usuarios, accesos y métricas de sus países. Sin subida ni administración.', '["users.view","users.manage","analytics.view","users.view_as"]', 'zone', 1, 3),
  ('distributor', 'Distribuidor', 'Ve el catálogo de sus líneas y países.', '[]', 'all', 1, 4),
  ('agency', 'Agencia', 'Ve el catálogo de sus líneas y países.', '[]', 'all', 1, 5);

-- Shareable invitation links (only a hash of the token is stored).
CREATE TABLE IF NOT EXISTS invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  created_by INTEGER,
  expires_at DATETIME NOT NULL,
  used_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Languages of materials a user sees by default (JSON array, e.g. ["ESP"]).
ALTER TABLE user_state ADD COLUMN material_languages TEXT;

INSERT OR IGNORE INTO regions (code, name_es, name_en, sort) VALUES
  ('EUROPA','Europa','Europe',1), ('LATAM','Latinoamérica','Latin America',2), ('USA','Norteamérica','North America',3), ('MENA','Oriente Medio y África','Middle East & Africa',4), ('ASIA','Asia, Oceanía y CEI','Asia, Oceania & CIS',5);

INSERT OR IGNORE INTO countries (code, name_es, name_en, region_code, sort) VALUES
  ('ES','España','Spain','EUROPA',0),
  ('PT','Portugal','Portugal','EUROPA',1),
  ('FR','Francia','France','EUROPA',2),
  ('IT','Italia','Italy','EUROPA',3),
  ('DE','Alemania','Germany','EUROPA',4),
  ('AT','Austria','Austria','EUROPA',5),
  ('CH','Suiza','Switzerland','EUROPA',6),
  ('BE','Bélgica','Belgium','EUROPA',7),
  ('NL','Países Bajos','Netherlands','EUROPA',8),
  ('LU','Luxemburgo','Luxembourg','EUROPA',9),
  ('IE','Irlanda','Ireland','EUROPA',10),
  ('GB','Reino Unido','United Kingdom','EUROPA',11),
  ('DK','Dinamarca','Denmark','EUROPA',12),
  ('SE','Suecia','Sweden','EUROPA',13),
  ('NO','Noruega','Norway','EUROPA',14),
  ('FI','Finlandia','Finland','EUROPA',15),
  ('IS','Islandia','Iceland','EUROPA',16),
  ('PL','Polonia','Poland','EUROPA',17),
  ('CZ','República Checa','Czech Republic','EUROPA',18),
  ('SK','Eslovaquia','Slovakia','EUROPA',19),
  ('HU','Hungría','Hungary','EUROPA',20),
  ('RO','Rumanía','Romania','EUROPA',21),
  ('BG','Bulgaria','Bulgaria','EUROPA',22),
  ('GR','Grecia','Greece','EUROPA',23),
  ('CY','Chipre','Cyprus','EUROPA',24),
  ('MT','Malta','Malta','EUROPA',25),
  ('SI','Eslovenia','Slovenia','EUROPA',26),
  ('HR','Croacia','Croatia','EUROPA',27),
  ('RS','Serbia','Serbia','EUROPA',28),
  ('BA','Bosnia y Herzegovina','Bosnia and Herzegovina','EUROPA',29),
  ('ME','Montenegro','Montenegro','EUROPA',30),
  ('MK','Macedonia del Norte','North Macedonia','EUROPA',31),
  ('AL','Albania','Albania','EUROPA',32),
  ('XK','Kosovo','Kosovo','EUROPA',33),
  ('LT','Lituania','Lithuania','EUROPA',34),
  ('LV','Letonia','Latvia','EUROPA',35),
  ('EE','Estonia','Estonia','EUROPA',36),
  ('AD','Andorra','Andorra','EUROPA',37),
  ('MC','Mónaco','Monaco','EUROPA',38),
  ('MX','México','Mexico','LATAM',0),
  ('GT','Guatemala','Guatemala','LATAM',1),
  ('SV','El Salvador','El Salvador','LATAM',2),
  ('HN','Honduras','Honduras','LATAM',3),
  ('NI','Nicaragua','Nicaragua','LATAM',4),
  ('CR','Costa Rica','Costa Rica','LATAM',5),
  ('PA','Panamá','Panama','LATAM',6),
  ('CU','Cuba','Cuba','LATAM',7),
  ('DO','República Dominicana','Dominican Republic','LATAM',8),
  ('PR','Puerto Rico','Puerto Rico','LATAM',9),
  ('CO','Colombia','Colombia','LATAM',10),
  ('VE','Venezuela','Venezuela','LATAM',11),
  ('EC','Ecuador','Ecuador','LATAM',12),
  ('PE','Perú','Peru','LATAM',13),
  ('BO','Bolivia','Bolivia','LATAM',14),
  ('CL','Chile','Chile','LATAM',15),
  ('AR','Argentina','Argentina','LATAM',16),
  ('UY','Uruguay','Uruguay','LATAM',17),
  ('PY','Paraguay','Paraguay','LATAM',18),
  ('BR','Brasil','Brazil','LATAM',19),
  ('US','Estados Unidos','United States','USA',0),
  ('CA','Canadá','Canada','USA',1),
  ('MA','Marruecos','Morocco','MENA',0),
  ('DZ','Argelia','Algeria','MENA',1),
  ('TN','Túnez','Tunisia','MENA',2),
  ('LY','Libia','Libya','MENA',3),
  ('EG','Egipto','Egypt','MENA',4),
  ('IL','Israel','Israel','MENA',5),
  ('PS','Palestina','Palestine','MENA',6),
  ('JO','Jordania','Jordan','MENA',7),
  ('LB','Líbano','Lebanon','MENA',8),
  ('SY','Siria','Syria','MENA',9),
  ('IQ','Irak','Iraq','MENA',10),
  ('SA','Arabia Saudí','Saudi Arabia','MENA',11),
  ('AE','Emiratos Árabes Unidos','United Arab Emirates','MENA',12),
  ('KW','Kuwait','Kuwait','MENA',13),
  ('QA','Catar','Qatar','MENA',14),
  ('BH','Baréin','Bahrain','MENA',15),
  ('OM','Omán','Oman','MENA',16),
  ('YE','Yemen','Yemen','MENA',17),
  ('IR','Irán','Iran','MENA',18),
  ('TR','Turquía','Turkey','MENA',19),
  ('ZA','Sudáfrica','South Africa','MENA',20),
  ('NG','Nigeria','Nigeria','MENA',21),
  ('KE','Kenia','Kenya','MENA',22),
  ('GH','Ghana','Ghana','MENA',23),
  ('SN','Senegal','Senegal','MENA',24),
  ('CI','Costa de Marfil','Ivory Coast','MENA',25),
  ('RU','Rusia','Russia','ASIA',0),
  ('UA','Ucrania','Ukraine','ASIA',1),
  ('BY','Bielorrusia','Belarus','ASIA',2),
  ('MD','Moldavia','Moldova','ASIA',3),
  ('GE','Georgia','Georgia','ASIA',4),
  ('AM','Armenia','Armenia','ASIA',5),
  ('AZ','Azerbaiyán','Azerbaijan','ASIA',6),
  ('KZ','Kazajistán','Kazakhstan','ASIA',7),
  ('UZ','Uzbekistán','Uzbekistan','ASIA',8),
  ('KG','Kirguistán','Kyrgyzstan','ASIA',9),
  ('TJ','Tayikistán','Tajikistan','ASIA',10),
  ('TM','Turkmenistán','Turkmenistan','ASIA',11),
  ('MN','Mongolia','Mongolia','ASIA',12),
  ('CN','China','China','ASIA',13),
  ('HK','Hong Kong','Hong Kong','ASIA',14),
  ('TW','Taiwán','Taiwan','ASIA',15),
  ('JP','Japón','Japan','ASIA',16),
  ('KR','Corea del Sur','South Korea','ASIA',17),
  ('IN','India','India','ASIA',18),
  ('PK','Pakistán','Pakistan','ASIA',19),
  ('BD','Bangladés','Bangladesh','ASIA',20),
  ('LK','Sri Lanka','Sri Lanka','ASIA',21),
  ('NP','Nepal','Nepal','ASIA',22),
  ('TH','Tailandia','Thailand','ASIA',23),
  ('VN','Vietnam','Vietnam','ASIA',24),
  ('KH','Camboya','Cambodia','ASIA',25),
  ('MY','Malasia','Malaysia','ASIA',26),
  ('SG','Singapur','Singapore','ASIA',27),
  ('ID','Indonesia','Indonesia','ASIA',28),
  ('PH','Filipinas','Philippines','ASIA',29),
  ('AU','Australia','Australia','ASIA',30),
  ('NZ','Nueva Zelanda','New Zealand','ASIA',31);
