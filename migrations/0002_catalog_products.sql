CREATE TABLE IF NOT EXISTS catalog_products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  vendor TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL,
  image_key TEXT NOT NULL,
  sizes_json TEXT NOT NULL,
  product_url TEXT NOT NULL,
  is_new INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_catalog_cat ON catalog_products(is_published, category, created_at);

