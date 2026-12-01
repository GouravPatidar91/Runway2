CREATE TABLE IF NOT EXISTS base_models (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image_key TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS looks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  base_model_id TEXT,
  render_image_key TEXT NOT NULL,
  bundle_discount_pct REAL NOT NULL DEFAULT 10,
  is_published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  vendor TEXT NOT NULL,
  price REAL NOT NULL,
  image_key TEXT NOT NULL,
  sizes_json TEXT NOT NULL,
  product_url TEXT NOT NULL,
  is_shoe INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS look_items (
  id TEXT PRIMARY KEY,
  look_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  slot TEXT NOT NULL,
  position INTEGER NOT NULL,
  pin_x REAL NOT NULL,
  pin_y REAL NOT NULL,
  is_new INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (look_id) REFERENCES looks(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_looks_published ON looks(is_published, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_look_items_look ON look_items(look_id, position);

